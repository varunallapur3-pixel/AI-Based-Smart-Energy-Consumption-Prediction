#ifndef VOLTIX_CONFIG_EXAMPLE_H
#define VOLTIX_CONFIG_EXAMPLE_H

// ============================================================================
// VOLTIX ESP32 + INA219 Configuration Template
// Copy this file to `config.h` and fill in your local network credentials.
// NEVER commit `config.h` with real Wi-Fi passwords or tokens to Git.
// ============================================================================

// Wi-Fi Credentials
#define WIFI_SSID               "YOUR_WIFI_SSID"
#define WIFI_PASSWORD           "YOUR_WIFI_PASSWORD"

// Device Identity (must match the Device ID registered in VOLTIX)
#define DEVICE_ID               "ESP32_INA219_01"
#define FIRMWARE_VERSION        "2.5.0-ina219"

// Optional Gateway/Auth Token (leave empty "" for local dev without token)
#define DEVICE_AUTH_TOKEN       ""

// I2C Pin Configuration (adjust if your ESP32 board uses different pins)
// Standard ESP32 DevKit v1: SDA = 21, SCL = 22
#define INA219_SDA_PIN          21
#define INA219_SCL_PIN          22
#define INA219_I2C_ADDR         0x40

// WebSocket Server Port (ESP32 listens on ws://<ESP32_IP>:81)
#define WS_SERVER_PORT          81

// Telemetry Interval (milliseconds)
#define TELEMETRY_INTERVAL_MS   1000

// Optional Relay/Load Control GPIO (-1 if no relay attached)
#define RELAY_GPIO_PIN          -1

#endif // VOLTIX_CONFIG_EXAMPLE_H
