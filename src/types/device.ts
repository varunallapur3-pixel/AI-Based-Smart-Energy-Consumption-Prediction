export type DeviceStatus = 'ONLINE' | 'STANDBY' | 'FAULT' | 'OFFLINE' | 'UNKNOWN';

export type SensorInterfaceType = 'ina219' | 'pzem' | 'ct-ads1115' | 'modbus-rs485' | 'ade7758';

export interface DeviceNode {
  id: string;                    // e.g. "ESP32_INA219_01"
  name: string;                  // e.g. "5V DC Bench Prototype"
  mac: string;                   // e.g. "A4:CF:12:88:51:02" or "--"
  ip?: string;                   // e.g. "192.168.1.142"
  hwModel: string;               // e.g. "ESP32-WROOM-32"
  sensorInterface: string;       // e.g. "INA219 I2C DC Sensor"
  sensorTypeKey: SensorInterfaceType;
  measurementType?: 'DC' | 'AC';
  location: string;              // e.g. "Lab Bench A"
  subLocation: string;           // e.g. "5V DC Prototype"
  phase: 'DC' | 'PH-A' | 'PH-B' | 'PH-C' | 'PH-A/B/C' | 'PH-3P' | 'PH-1P' | 'STANDBY';
  status: DeviceStatus;
  isSimulated: boolean;
  powerWatts: number;
  voltageV: number;
  currentA: number;
  powerFactor: number | null;
  rssiDbm: number;
  relayClosed: boolean;          // true = CLOSED (ON), false = OPEN (TRIPPED/OFF)
  lastSeenSecAgo: number;
  firmwareVersion: string;
}

export interface ProvisionFormInput {
  friendlyName: string;
  hwId: string;
  sensorType: SensorInterfaceType;
  phase: string;
  location: string;
  securityToken: string;
  heartbeatSec: number;
  fallbackToDemo: boolean;
}

export interface DiscoveredNode {
  mac: string;
  ip: string;
  model: string;
  sensorType: SensorInterfaceType;
  rssiDbm: number;
  hostType: string;
}
