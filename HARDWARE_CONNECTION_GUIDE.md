# VOLTIX Hardware Connection Guide (ESP32 + INA219)

> **Safety Warning:** The INA219 is a low-voltage DC sensor (max 26V–32V). **NEVER** connect it to 230V AC mains.

## 1. I2C Wiring (ESP32 DevKit v1 <-> INA219)
| INA219 Pin | ESP32 Pin | Notes |
|---|---|---|
| VCC | 3V3 | Power sensor from 3.3V |
| GND | GND | Common ground |
| SDA | GPIO 21 | I2C Data |
| SCL | GPIO 22 | I2C Clock |

- Default I2C Address: `0x40` (A0 and A1 jumpers open).

## 2. DC Load Wiring (High-Side)
`5V DC Supply (+)` -> `INA219 VIN+` -> `INA219 VIN-` -> `Load (+)` -> `Load (-)` -> `5V DC Supply GND` (tie GND to ESP32 GND).

## 3. Physical Verification Checklist
1. Connect ESP32 via USB-C and identify COM port (`Device Manager` -> `Ports (COM & LPT)`).
2. Flash `firmware/esp32_ina219/esp32_ina219.ino`.
3. Open Serial Monitor at `115200` baud and confirm `handshake_ack` with `"sensor_detected": true`.
4. Start backend (`uvicorn app.main:app --host 0.0.0.0 --port 8000`) and frontend (`npm run dev`).
5. Register `ESP32_INA219_01` as `PHYSICAL` and run `voltix_gateway.py`.
6. Confirm `REAL HARDWARE DATA` appears on the dashboard.
