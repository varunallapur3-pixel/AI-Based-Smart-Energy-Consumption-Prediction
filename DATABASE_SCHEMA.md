# VOLTIX Database Schema

Default engine: SQLite (`backend/voltix.db`) with `PRAGMA foreign_keys=ON`. PostgreSQL-compatible via `DATABASE_URL`.

## Tables

1. **`devices`**
   - `id` (PK), `device_id` (UNIQUE, indexed), `name`, `device_type` (`SIMULATED|PHYSICAL`), `location`
   - `status` (`UNREGISTERED|REGISTERED|ONLINE|OFFLINE|UNKNOWN`)
   - `sensor_status` (`UNKNOWN|OK|SENSOR_ERROR|DISCONNECTED`)
   - `firmware_version`, `device_token_hash` (SHA-256), `config_json`
   - `created_at`, `updated_at`, `last_seen` (UTC)

2. **`telemetry`**
   - `id` (PK), `device_id` (FK -> `devices.device_id` `ON DELETE CASCADE`, indexed)
   - `voltage_v`, `shunt_voltage_mv`, `current_a`, `power_w`, `power_factor`, `frequency_hz`, `energy_kwh`
   - `sensor_model`, `sensor_status`, `measurement_type` (`DC|AC`), `sequence_id`, `rssi_dbm`
   - `source_type` (`SIMULATED|PHYSICAL`), `timestamp` (UTC, indexed)
   - Composite index: `ix_telemetry_device_timestamp(device_id, timestamp)`
   - Check constraints: non-negative `voltage_v`, `current_a`, `power_w`; `power_factor` in `[0, 1]`.

3. **`device_connection_history`**
   - `id` (PK), `device_id` (FK -> `devices.device_id` `ON DELETE CASCADE`), `event_type`, `status`, `sensor_status`, `detail`, `timestamp` (UTC)

4. **`anomaly_records`**
   - `id` (PK), `device_id` (FK -> `devices.device_id` `ON DELETE CASCADE`), `telemetry_id` (FK -> `telemetry.id` `ON DELETE CASCADE`)
   - `timestamp`, `anomaly_score`, `is_anomaly`, `detection_source` (`ML_ISOLATION_FOREST|RULE_BASED_THRESHOLD`), `contributing_factors`, `voltage_v`, `current_a`, `power_w`, `created_at`

5. **`prediction_results`**
   - `id` (PK), `device_id` (FK -> `devices.device_id` `ON DELETE CASCADE`), `model_name`, `model_version`, `horizon_steps`, `predicted_power_w`, `forecast_json`, `is_experimental`, `created_at`

6. **`incidents`**
   - `id` (PK), `severity`, `badge_label`, `title`, `circuit_tag`, `timestamp`, `description`, `measured_watts`, `baseline_watts`, `power_factor`, `auto_action_text`, `action_button_label`, `action_button_type`, `acknowledged`
