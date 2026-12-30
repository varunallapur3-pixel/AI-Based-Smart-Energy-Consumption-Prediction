"""
VOLTIX Local Hardware Gateway Bridge

Bridges a physical ESP32 + INA219 on your local network (or USB Serial)
to the VOLTIX FastAPI backend (local or cloud HTTPS).

Why this exists:
- A Vercel-hosted HTTPS website cannot directly open `ws://192.168.x.x:81`
  due to browser Mixed Content restrictions and private LAN routing.
- This lightweight gateway runs on your laptop, reads genuine ESP32 telemetry,
  validates the payload, and forwards it securely via HTTPS POST /api/telemetry.

Usage:
  python voltix_gateway.py --ws ws://192.168.1.50:81 --api http://localhost:8000/api
  python voltix_gateway.py --serial COM5 --api https://your-backend.example.com/api
"""

import argparse
import asyncio
import json
import math
import os
import sys
import time
from typing import Any, Dict, Optional

import httpx


def validate_telemetry_frame(raw_obj: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Validate and normalize an ESP32 INA219 JSON telemetry frame."""
    msg_type = str(raw_obj.get("type", "")).lower()
    if msg_type in ("handshake_ack", "pong", "command_ack"):
        return None
    if msg_type == "error":
        print(f"[ESP32 ERROR] {raw_obj.get('code')}: {raw_obj.get('message')}", file=sys.stderr)
        return None

    payload = raw_obj.get("payload") if isinstance(raw_obj.get("payload"), dict) else raw_obj

    device_id = str(payload.get("device_id") or payload.get("node_id") or "").strip()
    if not device_id:
        return None

    try:
        voltage = float(payload.get("voltage_v", payload.get("v_rms")))
        current = float(payload.get("current_a", payload.get("i_rms")))
        power = float(payload.get("power_w", payload.get("p_active", voltage * current)))
    except (TypeError, ValueError):
        return None

    if not (math.isfinite(voltage) and math.isfinite(current) and math.isfinite(power)):
        return None
    if voltage < 0 or current < 0 or power < 0:
        return None

    energy = payload.get("energy_kwh")
    energy_val = float(energy) if energy is not None and math.isfinite(float(energy)) and float(energy) >= 0 else None

    seq = payload.get("sequence_id")
    seq_val = int(seq) if seq is not None else None

    rssi = payload.get("wifi_rssi")
    rssi_val = int(rssi) if rssi is not None and -127 <= int(rssi) <= 0 else None

    sensor_model = str(payload.get("sensor_model") or "INA219")
    measurement_type = str(payload.get("measurement_type") or ("DC" if "INA219" in sensor_model.upper() else "AC")).upper()

    out: Dict[str, Any] = {
        "device_id": device_id,
        "voltage_v": round(voltage, 4),
        "current_a": round(current, 4),
        "power_w": round(power, 4),
        "energy_kwh": energy_val,
        "sensor_model": sensor_model,
        "measurement_type": measurement_type if measurement_type in ("DC", "AC") else "DC",
        "sequence_id": seq_val,
        "rssi_dbm": rssi_val,
        "source_type": "PHYSICAL",
    }
    return out


async def post_to_backend(
    client: httpx.AsyncClient,
    api_base: str,
    gateway_token: str,
    telemetry: Dict[str, Any],
) -> None:
    url = f"{api_base.rstrip('/')}/telemetry"
    headers = {"Content-Type": "application/json"}
    if gateway_token:
        headers["X-Gateway-Token"] = gateway_token

    try:
        resp = await client.post(url, json=telemetry, headers=headers, timeout=5.0)
        if resp.status_code in (200, 201):
            print(
                f"[OK] {telemetry['device_id']} | "
                f"{telemetry['voltage_v']:.2f}V | {telemetry['current_a']:.3f}A | "
                f"{telemetry['power_w']:.3f}W ({telemetry['measurement_type']})"
            )
        else:
            print(f"[BACKEND {resp.status_code}] {resp.text}", file=sys.stderr)
    except Exception as exc:
        print(f"[HTTP ERROR] Failed to reach {url}: {exc}", file=sys.stderr)


async def run_websocket_bridge(ws_url: str, api_base: str, gateway_token: str) -> None:
    import websockets

    backoff = 1.0
    async with httpx.AsyncClient() as http_client:
        while True:
            try:
                print(f"[GATEWAY] Connecting to ESP32 at {ws_url} ...")
                async with websockets.connect(ws_url, ping_interval=15, ping_timeout=10) as ws:
                    backoff = 1.0
                    await ws.send(json.dumps({"type": "handshake", "client": "VOLTIX_GATEWAY"}))
                    print(f"[GATEWAY] Connected to {ws_url}. Forwarding to {api_base}/telemetry")

                    async for raw in ws:
                        if not isinstance(raw, str):
                            continue
                        try:
                            obj = json.loads(raw)
                        except json.JSONDecodeError:
                            continue

                        if obj.get("type") == "handshake_ack":
                            print(
                                f"[HANDSHAKE] device_id={obj.get('device_id')} "
                                f"sensor={obj.get('sensor_model')} "
                                f"detected={obj.get('sensor_detected')}"
                            )
                            continue

                        telemetry = validate_telemetry_frame(obj)
                        if telemetry:
                            await post_to_backend(http_client, api_base, gateway_token, telemetry)
            except Exception as exc:
                print(f"[WS DISCONNECTED] {exc}. Reconnecting in {backoff:.0f}s...", file=sys.stderr)
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2.0, 30.0)


async def run_serial_bridge(port: str, baud: int, api_base: str, gateway_token: str) -> None:
    import serial

    print(f"[GATEWAY] Opening USB Serial {port} @ {baud} baud...")
    async with httpx.AsyncClient() as http_client:
        while True:
            try:
                with serial.Serial(port, baud, timeout=1.0) as ser:
                    print(f"[GATEWAY] Serial {port} open. Forwarding to {api_base}/telemetry")
                    while True:
                        line = ser.readline().decode("utf-8", errors="ignore").strip()
                        if not line or not line.startswith("{"):
                            await asyncio.sleep(0.05)
                            continue
                        try:
                            obj = json.loads(line)
                        except json.JSONDecodeError:
                            continue
                        telemetry = validate_telemetry_frame(obj)
                        if telemetry:
                            await post_to_backend(http_client, api_base, gateway_token, telemetry)
            except Exception as exc:
                print(f"[SERIAL ERROR] {exc}. Retrying in 3s...", file=sys.stderr)
                await asyncio.sleep(3.0)


def main() -> None:
    parser = argparse.ArgumentParser(description="VOLTIX ESP32 + INA219 Hardware Gateway")
    parser.add_argument("--ws", default=os.getenv("ESP32_WS_URL", ""), help="ESP32 WebSocket URL (e.g. ws://192.168.1.50:81)")
    parser.add_argument("--serial", default=os.getenv("ESP32_SERIAL_PORT", ""), help="USB Serial port (e.g. COM5 or /dev/ttyUSB0)")
    parser.add_argument("--baud", type=int, default=115200, help="Serial baud rate (default: 115200)")
    parser.add_argument("--api", default=os.getenv("VOLTIX_API_URL", "http://localhost:8000/api"), help="VOLTIX Backend API base URL")
    parser.add_argument("--token", default=os.getenv("VOLTIX_GATEWAY_TOKEN", ""), help="Optional X-Gateway-Token")
    args = parser.parse_args()

    if not args.ws and not args.serial:
        parser.error("Provide either --ws ws://<ESP32_IP>:81 or --serial <COM_PORT>")

    if args.ws:
        asyncio.run(run_websocket_bridge(args.ws, args.api, args.token))
    else:
        asyncio.run(run_serial_bridge(args.serial, args.baud, args.api, args.token))


if __name__ == "__main__":
    main()
