"""
VOLTIX Development-Only ESP32 + INA219 Telemetry Simulator.

Sends realistic DC INA219 telemetry (normal, high_consumption, anomaly, sensor_error)
through the exact same backend ingestion & validation pipeline used by real devices.

Safety guarantees:
- Refuses to run when ENVIRONMENT=production.
- Strictly uses device_type="SIMULATED" and source_type="SIMULATED".
- Never marks simulated devices or readings as PHYSICAL.
- Easy to stop with Ctrl+C or --count.
"""

import argparse
import os
import random
import sys
import time
from datetime import datetime, timezone
import httpx


def main() -> None:
    if os.getenv("ENVIRONMENT", "development").strip().lower() == "production":
        print("[BLOCKED] Simulator is disabled in production environment.", file=sys.stderr)
        sys.exit(1)

    parser = argparse.ArgumentParser(description="VOLTIX Dev-Only INA219 Telemetry Simulator")
    parser.add_argument("--api", default="http://localhost:8000/api", help="Backend API base URL")
    parser.add_argument("--device-id", default="SIM-ESP32-INA219-01", help="Simulated device ID")
    parser.add_argument(
        "--scenario",
        choices=["normal", "high_consumption", "anomaly", "sensor_error"],
        default="normal",
        help="Simulation scenario",
    )
    parser.add_argument("--count", type=int, default=10, help="Number of frames to send (0 = infinite until Ctrl+C)")
    parser.add_argument("--interval", type=float, default=1.0, help="Interval between frames in seconds")
    args = parser.parse_args()

    base = args.api.rstrip("/")
    with httpx.Client(timeout=5.0) as client:
        # Ensure simulated device is registered
        reg_payload = {
            "device_id": args.device_id,
            "name": f"Simulated INA219 Node ({args.device_id})",
            "device_type": "SIMULATED",
            "location": "Dev Simulation Lab",
            "status": "REGISTERED",
            "firmware_version": "2.5.0-sim",
        }
        reg_resp = client.post(f"{base}/devices", json=reg_payload)
        if reg_resp.status_code == 201:
            print(f"[SIM] Registered SIMULATED device '{args.device_id}'")
        elif reg_resp.status_code == 409:
            dev = client.get(f"{base}/devices/{args.device_id}").json()
            if dev.get("device_type") == "PHYSICAL":
                print(f"[BLOCKED] Device '{args.device_id}' is PHYSICAL. Simulator cannot target physical devices.", file=sys.stderr)
                sys.exit(1)
            print(f"[SIM] Using existing SIMULATED device '{args.device_id}'")
        else:
            print(f"[ERROR] Registration failed ({reg_resp.status_code}): {reg_resp.text}", file=sys.stderr)
            sys.exit(1)

        seq = 0
        try:
            while args.count == 0 or seq < args.count:
                seq += 1
                if args.scenario == "sensor_error":
                    payload = {
                        "device_id": args.device_id,
                        "bus_voltage_v": 0.0,
                        "shunt_voltage_mv": 0.0,
                        "current_ma": 0.0,
                        "power_mw": 0.0,
                        "sensor_model": "INA219",
                        "sensor_status": "SENSOR_ERROR",
                        "measurement_type": "DC",
                        "sequence_id": seq,
                        "source_type": "SIMULATED",
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    }
                else:
                    bus_v = round(random.gauss(5.05, 0.04), 3)
                    if args.scenario == "normal":
                        current_ma = round(random.gauss(220.0, 15.0), 2)
                    elif args.scenario == "high_consumption":
                        current_ma = round(random.gauss(1650.0, 80.0), 2)
                    else:  # anomaly spike
                        current_ma = round(random.uniform(2800.0, 3400.0), 2) if seq % 3 == 0 else round(random.gauss(220.0, 15.0), 2)

                    shunt_mv = round(current_ma * 0.1, 3)  # 0.1 Ohm shunt
                    power_mw = round(bus_v * current_ma, 2)
                    payload = {
                        "device_id": args.device_id,
                        "bus_voltage_v": bus_v,
                        "shunt_voltage_mv": shunt_mv,
                        "current_ma": current_ma,
                        "power_mw": power_mw,
                        "sensor_model": "INA219",
                        "sensor_status": "OK",
                        "measurement_type": "DC",
                        "sequence_id": seq,
                        "rssi_dbm": random.randint(-62, -45),
                        "source_type": "SIMULATED",
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    }

                resp = client.post(f"{base}/telemetry", json=payload)
                print(
                    f"[SIM #{seq}] scenario={args.scenario} status={resp.status_code} "
                    f"V={payload['bus_voltage_v']}V I={payload['current_ma']}mA P={payload['power_mw']}mW"
                )
                if args.count == 0 or seq < args.count:
                    time.sleep(args.interval)
        except KeyboardInterrupt:
            print("\n[SIM] Stopped by user.")


if __name__ == "__main__":
    main()
