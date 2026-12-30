# VOLTIX Software Architecture

## 1. End-to-End Telemetry Pipeline
```
ESP32 + INA219  --(WebSocket / USB Serial)-->  voltix_gateway.py (or Web Serial)
       |
       v  (HTTPS POST /api/telemetry + X-Device-Token / X-Gateway-Token)
FastAPI Backend (Validation, Auth, Deduplication, Lifecycle)
       |
       v
SQLite / PostgreSQL (devices, telemetry, device_connection_history, anomaly_records, prediction_results)
       |
       v
ML Engine (RandomForestRegressor Forecasting + IsolationForest Anomaly + Rule-Based Thresholds)
       |
       v
React + TypeScript Dashboard (9 Modules via REST Polling / Web Serial / WebSocket)
```

## 2. Core Components
- **Frontend (`src/`)**: React 18, TypeScript, Vite, Tailwind CSS, Recharts. 9 modules under `src/pages/` backed by `TelemetryContext` and typed API clients in `src/services/api/`.
- **Backend (`backend/app/`)**: FastAPI with SQLAlchemy 2.0 ORM, Pydantic v2 validation, structured logging (`core/logging.py`), and environment-based config (`core/config.py`).
- **ML Pipeline (`backend/app/ml/`)**: Leakage-free chronological feature engineering, `RandomForestRegressor` forecasting, `IsolationForest` anomaly detection, and `joblib` artifact registry (`backend/model_artifacts/`).
- **Gateway & Firmware (`firmware/esp32_ina219/`, `gateway/`)**: ESP32 Arduino/PlatformIO firmware for INA219 I2C DC sensing and Python bridge (`voltix_gateway.py`) with retry and heartbeat support.

## 3. Device & Sensor Separation
- **Device Lifecycle (`DeviceStatus`)**: `UNREGISTERED` -> `REGISTERED` -> `ONLINE` -> `OFFLINE` (automatic transition after `DEVICE_OFFLINE_TIMEOUT_SECONDS`).
- **Sensor Lifecycle (`SensorStatus`)**: `UNKNOWN`, `OK`, `SENSOR_ERROR`, `DISCONNECTED` — tracked independently so an online ESP32 with a disconnected INA219 is never misreported as healthy.
