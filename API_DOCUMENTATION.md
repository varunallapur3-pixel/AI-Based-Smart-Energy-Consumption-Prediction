# VOLTIX API Documentation

Base URL: `/api` (Interactive Swagger UI at `/docs`, ReDoc at `/redoc`).

## Health
- `GET /api/health` — Backend and database connectivity probe (`200` healthy, `503` unhealthy).

## Devices
- `POST /api/devices` — Register a device (`device_id`, `name`, `device_type`: `SIMULATED|PHYSICAL`, `location`, `firmware_version`).
- `GET /api/devices` — List devices (filters: `device_type`, `status`, `location`).
- `GET /api/devices/stats` — Fleet counts by type and status.
- `GET /api/devices/{device_id}` — Get device details (also evaluates offline timeout).
- `PUT /api/devices/{device_id}` — Update device metadata/status.
- `DELETE /api/devices/{device_id}` — Delete device and cascade telemetry/artifacts.
- `POST /api/devices/{device_id}/token` — Generate/rotate per-device `X-Device-Token` (returned once; stored as SHA-256 hash).
- `POST /api/devices/{device_id}/heartbeat` — Record heartbeat (`sensor_status`, `firmware_version`, `rssi_dbm`). Transitions device to `ONLINE`.
- `POST /api/devices/{device_id}/disconnect` — Explicitly mark device `OFFLINE`.
- `GET /api/devices/{device_id}/config` & `PUT /api/devices/{device_id}/config` — Read/update sampling interval, offline timeout, calibration, and safety thresholds.
- `GET /api/devices/{device_id}/history` — Connection & sensor status transition history.
- `GET /api/devices/{device_id}/latest` — Latest telemetry sample for device.
- `GET /api/devices/{device_id}/telemetry` — Historical telemetry for device.
- `GET /api/devices/{device_id}/energy` — Trapezoidal integrated energy (kWh).

## Telemetry
- `POST /api/telemetry` — Ingest telemetry. Requires `X-Device-Token` (or `Authorization: Bearer <token>`) when device token is issued, and `X-Gateway-Token` when `GATEWAY_TOKEN` is configured.
  Accepts standard (`voltage_v`, `current_a`, `power_w`) or INA219 native (`bus_voltage_v`, `shunt_voltage_mv`, `current_ma`, `power_mw`, `sensor_status`).
- `GET /api/telemetry` — Query telemetry (`device_id`, `source_type`, `start_time`, `end_time`, `skip`, `limit`, `order`).
- `GET /api/telemetry/latest` — Most recent telemetry reading.
- `GET /api/telemetry/summary` — Aggregated statistics from stored readings.
- `POST /api/telemetry/simulate/{device_id}` — Generate synthetic readings for `SIMULATED` devices only (returns `403` when `ENVIRONMENT=production`).

## AI & ML
- `POST /api/ai/train/{device_id}` — Train RandomForest + IsolationForest models (requires `>= 15` valid samples).
- `GET /api/ai/forecast/{device_id}` — Multi-step power forecast (experimental; persists to `prediction_results`).
- `GET /api/ai/anomalies/{device_id}` — IsolationForest statistical anomalies (persists to `anomaly_records`).
- `GET /api/ai/alerts/{device_id}` — Deterministic rule-based threshold alerts (`RULE_BASED_THRESHOLD`).
- `GET /api/ai/predictions/history/{device_id}` — Persisted forecast history.
- `GET /api/ai/model/status/{device_id}` — Model readiness and evaluation metrics.
