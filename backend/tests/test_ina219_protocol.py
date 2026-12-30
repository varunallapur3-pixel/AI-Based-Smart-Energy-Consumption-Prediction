"""
Integration tests for ESP32 + INA219 DC telemetry protocol,
deduplication, summary aggregation, and optional gateway token auth.
"""

from fastapi.testclient import TestClient
from app.core.config import settings


def _create_physical_ina219(client: TestClient, device_id: str = "ESP32_INA219_01"):
    resp = client.post(
        "/api/devices",
        json={
            "device_id": device_id,
            "name": "5V DC Bench Prototype",
            "device_type": "PHYSICAL",
            "location": "Lab Bench A",
            "status": "UNKNOWN",
            "firmware_version": "2.5.0-ina219",
        },
    )
    assert resp.status_code == 201
    return resp.json()


def test_ina219_dc_telemetry_ingestion_and_persistence(client: TestClient):
    _create_physical_ina219(client, "ESP32_INA219_01")

    payload = {
        "device_id": "ESP32_INA219_01",
        "voltage_v": 5.02,
        "current_a": 0.018,
        "power_w": 0.09036,
        "energy_kwh": 0.000012,
        "sensor_model": "INA219",
        "measurement_type": "DC",
        "sequence_id": 101,
        "rssi_dbm": -54,
        "source_type": "PHYSICAL",
    }
    resp = client.post("/api/telemetry", json=payload)
    assert resp.status_code == 201
    data = resp.json()
    assert data["device_id"] == "ESP32_INA219_01"
    assert data["sensor_model"] == "INA219"
    assert data["measurement_type"] == "DC"
    assert data["power_factor"] is None
    assert data["frequency_hz"] is None
    assert data["sequence_id"] == 101
    assert data["rssi_dbm"] == -54
    assert data["source_type"] == "PHYSICAL"

    # Device should now be ONLINE
    dev = client.get("/api/devices/ESP32_INA219_01").json()
    assert dev["status"] == "ONLINE"


def test_ina219_duplicate_sequence_id_idempotent(client: TestClient):
    _create_physical_ina219(client, "ESP32_INA219_DUP")

    payload = {
        "device_id": "ESP32_INA219_DUP",
        "voltage_v": 5.0,
        "current_a": 0.02,
        "power_w": 0.1,
        "sensor_model": "INA219",
        "measurement_type": "DC",
        "sequence_id": 7,
        "source_type": "PHYSICAL",
    }
    r1 = client.post("/api/telemetry", json=payload)
    r2 = client.post("/api/telemetry", json=payload)
    assert r1.status_code == 201
    assert r2.status_code == 201
    assert r1.json()["id"] == r2.json()["id"]

    rows = client.get("/api/telemetry?device_id=ESP32_INA219_DUP").json()
    assert len(rows) == 1


def test_ina219_rejects_invalid_measurement_type_and_negatives(client: TestClient):
    _create_physical_ina219(client, "ESP32_INA219_VAL")

    bad_type = client.post(
        "/api/telemetry",
        json={
            "device_id": "ESP32_INA219_VAL",
            "voltage_v": 5.0,
            "current_a": 0.1,
            "power_w": 0.5,
            "measurement_type": "THREE_PHASE",
            "source_type": "PHYSICAL",
        },
    )
    assert bad_type.status_code == 422

    bad_neg = client.post(
        "/api/telemetry",
        json={
            "device_id": "ESP32_INA219_VAL",
            "voltage_v": -5.0,
            "current_a": 0.1,
            "power_w": 0.5,
            "source_type": "PHYSICAL",
        },
    )
    assert bad_neg.status_code == 422


def test_telemetry_summary_endpoint(client: TestClient):
    _create_physical_ina219(client, "ESP32_INA219_SUM")
    for seq, p in enumerate([0.1, 0.2, 0.3], start=1):
        client.post(
            "/api/telemetry",
            json={
                "device_id": "ESP32_INA219_SUM",
                "voltage_v": 5.0,
                "current_a": p / 5.0,
                "power_w": p,
                "sensor_model": "INA219",
                "measurement_type": "DC",
                "sequence_id": seq,
                "source_type": "PHYSICAL",
            },
        )

    resp = client.get("/api/telemetry/summary?device_id=ESP32_INA219_SUM")
    assert resp.status_code == 200
    s = resp.json()
    assert s["total_readings"] == 3
    assert s["physical_readings"] == 3
    assert s["simulated_readings"] == 0
    assert s["peak_power_w"] == 0.3
    assert s["min_power_w"] == 0.1
    assert abs(s["avg_power_w"] - 0.2) < 1e-6


def test_gateway_token_enforced_when_configured(client: TestClient, monkeypatch):
    _create_physical_ina219(client, "ESP32_INA219_AUTH")
    monkeypatch.setattr(settings, "GATEWAY_TOKEN", "test-secret-token")

    payload = {
        "device_id": "ESP32_INA219_AUTH",
        "voltage_v": 5.0,
        "current_a": 0.02,
        "power_w": 0.1,
        "source_type": "PHYSICAL",
    }

    unauth = client.post("/api/telemetry", json=payload)
    assert unauth.status_code == 401

    auth = client.post(
        "/api/telemetry",
        json=payload,
        headers={"X-Gateway-Token": "test-secret-token"},
    )
    assert auth.status_code == 201
