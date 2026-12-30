from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.device import Device


def test_lifecycle_registration_heartbeat_disconnect_reconnect(client: TestClient, db_session: Session):
    """Covers C (registration), I (heartbeat), J (timeout->OFFLINE), K (reconnection), T (freshness)."""
    res = client.post(
        "/api/devices",
        json={
            "device_id": "ESP32-LIFE-01",
            "name": "Lab Bench Node",
            "device_type": "PHYSICAL",
            "location": "Bench 1",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["status"] == "REGISTERED"
    assert data["sensor_status"] == "UNKNOWN"

    # Heartbeat -> ONLINE + sensor_status OK
    hb = client.post(
        "/api/devices/ESP32-LIFE-01/heartbeat",
        json={"sensor_status": "OK", "firmware_version": "2.5.0-ina219", "rssi_dbm": -52},
    )
    assert hb.status_code == 200
    assert hb.json()["status"] == "ONLINE"
    assert hb.json()["sensor_status"] == "OK"

    # Simulate timeout by backdating last_seen beyond DEVICE_OFFLINE_TIMEOUT_SECONDS
    dev = db_session.query(Device).filter(Device.device_id == "ESP32-LIFE-01").first()
    dev.last_seen = datetime.now(timezone.utc) - timedelta(seconds=settings.DEVICE_OFFLINE_TIMEOUT_SECONDS + 15)
    db_session.commit()

    # Fetching device triggers timeout evaluation -> OFFLINE
    dev_resp = client.get("/api/devices/ESP32-LIFE-01")
    assert dev_resp.status_code == 200
    assert dev_resp.json()["status"] == "OFFLINE"

    # Reconnect via heartbeat -> ONLINE again
    hb2 = client.post("/api/devices/ESP32-LIFE-01/heartbeat", json={"sensor_status": "OK"})
    assert hb2.status_code == 200
    assert hb2.json()["status"] == "ONLINE"

    # Explicit disconnect -> OFFLINE
    disc = client.post("/api/devices/ESP32-LIFE-01/disconnect")
    assert disc.status_code == 200
    assert disc.json()["status"] == "OFFLINE"

    # Connection history recorded
    hist = client.get("/api/devices/ESP32-LIFE-01/history")
    assert hist.status_code == 200
    events = [h["event_type"] for h in hist.json()]
    assert "REGISTERED" in events
    assert "OFFLINE_TIMEOUT" in events
    assert "DISCONNECTED" in events


def test_per_device_token_authentication(client: TestClient):
    """Covers D (valid device auth) and E (invalid device auth)."""
    client.post(
        "/api/devices",
        json={
            "device_id": "ESP32-AUTH-01",
            "name": "Auth Node",
            "device_type": "PHYSICAL",
            "location": "Panel A",
        },
    )
    tok_resp = client.post("/api/devices/ESP32-AUTH-01/token")
    assert tok_resp.status_code == 200
    token = tok_resp.json()["device_token"]
    assert token.startswith("vtx_")

    payload = {
        "device_id": "ESP32-AUTH-01",
        "bus_voltage_v": 5.02,
        "shunt_voltage_mv": 14.5,
        "current_ma": 250.0,
        "power_mw": 1255.0,
        "sensor_model": "INA219",
        "sensor_status": "OK",
        "measurement_type": "DC",
        "source_type": "PHYSICAL",
    }

    # Missing token -> 401
    r_missing = client.post("/api/telemetry", json=payload)
    assert r_missing.status_code == 401

    # Wrong token -> 401
    r_wrong = client.post("/api/telemetry", json=payload, headers={"X-Device-Token": "wrong-token"})
    assert r_wrong.status_code == 401

    # Valid X-Device-Token -> 201 and unit normalization
    r_ok = client.post("/api/telemetry", json=payload, headers={"X-Device-Token": token})
    assert r_ok.status_code == 201
    body = r_ok.json()
    assert body["voltage_v"] == 5.02
    assert body["shunt_voltage_mv"] == 14.5
    assert abs(body["current_a"] - 0.25) < 1e-6
    assert abs(body["power_w"] - 1.255) < 1e-6


def test_ina219_sensor_error_and_latest_and_config(client: TestClient):
    """Covers F, G, H, L (sensor error), M (historical/latest), S (multi-device)."""
    client.post(
        "/api/devices",
        json={
            "device_id": "ESP32-ERR-01",
            "name": "Error Test Node",
            "device_type": "PHYSICAL",
            "location": "Bench 2",
        },
    )

    # Sensor error should NOT store fake telemetry, but should mark device ONLINE + sensor_status SENSOR_ERROR
    err_res = client.post(
        "/api/telemetry",
        json={
            "device_id": "ESP32-ERR-01",
            "voltage_v": 0.0,
            "current_a": 0.0,
            "power_w": 0.0,
            "sensor_model": "INA219",
            "sensor_status": "SENSOR_ERROR",
            "source_type": "PHYSICAL",
        },
    )
    assert err_res.status_code == 422

    dev = client.get("/api/devices/ESP32-ERR-01").json()
    assert dev["status"] == "ONLINE"
    assert dev["sensor_status"] == "SENSOR_ERROR"

    # Latest telemetry for device with no valid readings -> 404
    assert client.get("/api/devices/ESP32-ERR-01/latest").status_code == 404

    # Missing required fields -> 422
    assert client.post("/api/telemetry", json={"device_id": "ESP32-ERR-01"}).status_code == 422

    # Config get/update
    cfg = client.get("/api/devices/ESP32-ERR-01/config")
    assert cfg.status_code == 200
    assert cfg.json()["ina219_calibration"] == "32V_2A"

    upd = client.put(
        "/api/devices/ESP32-ERR-01/config",
        json={
            "telemetry_interval_ms": 2000,
            "offline_timeout_seconds": 45,
            "ina219_calibration": "16V_400mA",
            "over_voltage_threshold_v": 16.0,
            "over_current_threshold_a": 0.4,
            "over_power_threshold_w": 6.0,
        },
    )
    assert upd.status_code == 200
    assert upd.json()["ina219_calibration"] == "16V_400mA"


def test_production_simulation_protection(client: TestClient, monkeypatch):
    """Covers P (simulator isolation) and Q (production simulation protection)."""
    client.post(
        "/api/devices",
        json={
            "device_id": "SIM-PROD-01",
            "name": "Sim Node",
            "device_type": "SIMULATED",
            "location": "Lab",
        },
    )
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "ENABLE_SIMULATION", None)

    res = client.post("/api/telemetry/simulate/SIM-PROD-01?count=5")
    assert res.status_code == 403


def test_ml_rule_alerts_and_prediction_history(client: TestClient):
    """Covers N (ML anomaly detection, rule-based alerts, prediction history)."""
    client.post(
        "/api/devices",
        json={
            "device_id": "ESP32-ML-01",
            "name": "ML Test Node",
            "device_type": "PHYSICAL",
            "location": "Lab",
        },
    )
    base_ts = datetime.now(timezone.utc) - timedelta(minutes=5)
    for i in range(20):
        power_w = 1.2 if i < 19 else 65.0  # Last sample exceeds default 50W rule threshold
        client.post(
            "/api/telemetry",
            json={
                "device_id": "ESP32-ML-01",
                "voltage_v": 5.0,
                "current_a": power_w / 5.0,
                "power_w": power_w,
                "sensor_model": "INA219",
                "measurement_type": "DC",
                "source_type": "PHYSICAL",
                "timestamp": (base_ts + timedelta(seconds=i * 5)).isoformat(),
            },
        )

    # Rule-based alerts
    alerts = client.get("/api/ai/alerts/ESP32-ML-01")
    assert alerts.status_code == 200
    assert alerts.json()["alert_count"] >= 1
    assert alerts.json()["detection_source"] == "RULE_BASED_THRESHOLD"

    # Train ML models & run forecast -> persists prediction history
    train = client.post("/api/ai/train/ESP32-ML-01?min_samples=15")
    assert train.status_code == 200

    fc = client.get("/api/ai/forecast/ESP32-ML-01?horizon_steps=3")
    assert fc.status_code == 200

    hist = client.get("/api/ai/predictions/history/ESP32-ML-01")
    assert hist.status_code == 200
    assert len(hist.json()) >= 1
