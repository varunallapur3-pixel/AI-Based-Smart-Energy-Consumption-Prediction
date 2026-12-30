export type PowerState = 'NOMINAL' | 'WARNING' | 'CRITICAL' | 'OFFLINE';

export type StreamMode = 'SIMULATION' | 'LIVE';

export type HardwareConnectionState = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'CONNECTION_LOST';

export type MeasurementType = 'DC' | 'AC';

export type DataSourceType = 'PHYSICAL' | 'SIMULATED';

export interface TelemetryReading {
  deviceId: string;
  sensorModel: string;
  measurementType: MeasurementType;
  sourceType: DataSourceType;
  voltage: number;       // Bus voltage in V (DC for INA219, RMS for AC)
  current: number;       // Current in A (DC for INA219, RMS for AC)
  power: number;         // Active Power P in Watts
  apparentPower: number | null; // AC only (VA), null for DC sensors like INA219
  reactivePower: number | null; // AC only (VAR), null for DC sensors like INA219
  powerFactor: number | null;   // AC only (cos phi), null for DC sensors like INA219
  frequency: number | null;     // AC only (Hz), null for DC sensors like INA219
  energyToday: number;   // kWh accumulated today
  totalRunKwh: number;   // Accumulated session/lifetime kWh
  temperatureC: number | null;  // Sensor / MCU temp (°C) if supported
  rssiDbm: number | null;       // Wi-Fi RF RSSI (dBm) when available
  sequenceId?: number;
  lastUpdated: string;   // ISO string
  isSimulated: boolean;  // Explicit flag ensuring simulated vs physical is distinguished
}

export interface TelemetryPacket {
  id: string;
  deviceId: string;
  sensorModel: string;
  measurementType: MeasurementType;
  timestamp: string;
  voltage: number;
  current: number;
  power: number;
  energyKwh?: number;
  pf: number | null;
  freq: number | null;
  rssiDbm?: number | null;
  sequenceId?: number;
  status: 'VALID' | 'WARNING' | 'INVALID';
  source: 'SIMULATED' | 'HARDWARE';
}

export interface OscilloscopeBufferPoint {
  timeOffset: number; // in seconds relative to current time (-60s to 0s)
  power: number;
  voltage: number;
}

export interface SubPanelDistribution {
  id: string;
  name: string;
  watts: number;
  percentage: number;
  color: string;
  colorClass: string;
}

export interface DailyTrendPoint {
  day: string;
  label: string;
  offPeakKwh: number;
  stdKwh: number;
  peakKwh: number;
  totalKwh: number;
  isToday?: boolean;
}

// ==========================================
// MQTT & WebSocket Real ESP32 Hardware Types
// ==========================================

export interface ESP32HardwareInfo {
  chipModel: string;        // e.g. "ESP32-D0WD-V3" / "ESP32-S3"
  macAddress: string;       // e.g. "24:6F:28:B1:09:A4"
  ipAddress: string;        // e.g. "192.168.1.101"
  firmwareVersion: string;  // e.g. "v2.1.4_STABLE"
  freeHeapBytes: number;    // e.g. 184320
  sensorModel: string;      // e.g. "PZEM-004T-v3.0" | "ADS1115_CT"
}

export interface ESP32MqttTelemetryPayload {
  node_id: string;
  sensor_model: string;
  measurement_type: MeasurementType;
  timestamp: number;
  sequence_id: number;
  v_rms: number;          // Bus voltage (DC for INA219, RMS for AC)
  i_rms: number;          // Current (DC for INA219, RMS for AC)
  p_active: number;       // Power in Watts
  p_apparent?: number | null;
  p_reactive?: number | null;
  pf: number | null;
  frequency: number | null;
  energy_kwh: number;
  temp_c: number | null;
  wifi_rssi: number | null;
  relay_state: boolean;
  firmware_version?: string;
  hmac_signature?: string;
}

export interface ESP32WsFrame {
  type: 'telemetry' | 'heartbeat' | 'handshake' | 'status' | 'command_ack';
  nodeId: string;
  payload: ESP32MqttTelemetryPayload | Record<string, unknown>;
}

export interface ESP32CommandPayload {
  nodeId: string;
  command: 'ZERO_CALIBRATE' | 'TRIP_RELAY' | 'CLOSE_RELAY' | 'REBOOT' | 'SET_REPORT_RATE';
  parameters?: Record<string, unknown>;
  issuedAt: string;
}
