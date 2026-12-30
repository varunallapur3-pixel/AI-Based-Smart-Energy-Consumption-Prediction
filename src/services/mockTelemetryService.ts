/**
 * VOLTIX Simulated Telemetry Service
 * 
 * Generates high-fidelity physics-accurate electrical energy readings
 * for development, testing, algorithm evaluation, and UI simulation.
 * 
 * NOTE: Used while physical ESP32 hardware is disconnected.
 */

import {
  TelemetryReading,
  TelemetryPacket,
  OscilloscopeBufferPoint,
  SubPanelDistribution,
  DailyTrendPoint,
} from '../types/telemetry';
import { DeviceNode } from '../types/device';
import { calculateElectricalVectors, generateSensorNoise } from '../utils/math';

export const INITIAL_DEVICES: DeviceNode[] = [
  {
    id: 'ESP32_INA219_01',
    name: '5V DC Bench Prototype',
    mac: '--:--:--:--:--:--',
    ip: '--',
    hwModel: 'ESP32 + INA219',
    sensorInterface: 'INA219 I2C DC Sensor',
    sensorTypeKey: 'ina219',
    measurementType: 'DC',
    location: 'Lab Bench A',
    subLocation: '5V DC Prototype',
    phase: 'DC',
    status: 'OFFLINE',
    isSimulated: false,
    powerWatts: 0,
    voltageV: 0,
    currentA: 0,
    powerFactor: null,
    rssiDbm: 0,
    relayClosed: false,
    lastSeenSecAgo: 0,
    firmwareVersion: '--',
  },
];

export const INITIAL_SUBPANEL_DISTRIBUTION: SubPanelDistribution[] = [
  { id: 'hvac', name: 'HVAC & Climate', watts: 0, percentage: 0, color: '#4cd7f6', colorClass: 'text-primary bg-primary' },
  { id: 'lab', name: 'Equipment', watts: 0, percentage: 0, color: '#4edea3', colorClass: 'text-secondary bg-secondary' },
  { id: 'lighting', name: 'Lighting & Plugs', watts: 0, percentage: 0, color: '#ffb95f', colorClass: 'text-tertiary bg-tertiary' },
  { id: 'standby', name: 'Standby', watts: 0, percentage: 0, color: '#869397', colorClass: 'text-outline bg-outline' },
];

export const INITIAL_DAILY_TRENDS: DailyTrendPoint[] = [
  { day: 'MON', label: 'Mon', offPeakKwh: 0, stdKwh: 0, peakKwh: 0, totalKwh: 0 },
  { day: 'TUE', label: 'Tue', offPeakKwh: 0, stdKwh: 0, peakKwh: 0, totalKwh: 0 },
  { day: 'WED', label: 'Wed', offPeakKwh: 0, stdKwh: 0, peakKwh: 0, totalKwh: 0 },
  { day: 'THU', label: 'Thu', offPeakKwh: 0, stdKwh: 0, peakKwh: 0, totalKwh: 0 },
  { day: 'FRI', label: 'Fri', offPeakKwh: 0, stdKwh: 0, peakKwh: 0, totalKwh: 0 },
  { day: 'SAT', label: 'Sat', offPeakKwh: 0, stdKwh: 0, peakKwh: 0, totalKwh: 0 },
  { day: 'SUN', label: 'Today', offPeakKwh: 0, stdKwh: 0, peakKwh: 0, totalKwh: 0, isToday: true },
];

export function createInitialOscilloscopeBuffer(count: number = 60): OscilloscopeBufferPoint[] {
  const points: OscilloscopeBufferPoint[] = [];
  for (let i = 0; i < count; i++) {
    const timeOffset = -(count - 1 - i);
    points.push({ timeOffset, power: 0, voltage: 0 });
  }
  return points;
}

export function createInitialTelemetryPackets(): TelemetryPacket[] {
  return [];
}

export function generateNextReading(
  previous: TelemetryReading,
  isSimulation: boolean,
  isPaused: boolean
): TelemetryReading {
  if (isPaused) {
    return previous;
  }

  // Generate realistic sensor noise for simulated profile
  const noiseScale = isSimulation ? 35 : 12;
  const pNoise = generateSensorNoise(noiseScale);
  const vNoise = generateSensorNoise(0.5);
  const iNoise = generateSensorNoise(0.04);

  const voltage = +(230.1 + vNoise).toFixed(2);
  const current = +(2.502 + iNoise).toFixed(3);
  const pf = 0.95;

  const { apparent, active, reactive } = calculateElectricalVectors(voltage, current, pf);
  const power = +(active + pNoise).toFixed(1);
  const freq = +(50.0 + (Math.random() * 0.06 - 0.03)).toFixed(2);
  const energyDelta = power / (3600 * 1000); // W-seconds to kWh

  return {
    deviceId: previous.deviceId || 'SIM_VIRTUAL_01',
    sensorModel: 'SIMULATED_AC_METER',
    measurementType: 'AC',
    sourceType: 'SIMULATED',
    voltage,
    current,
    power: Math.max(0, power),
    apparentPower: apparent,
    reactivePower: reactive,
    powerFactor: pf,
    frequency: freq,
    energyToday: +(previous.energyToday + energyDelta).toFixed(4),
    totalRunKwh: +(previous.totalRunKwh + energyDelta).toFixed(4),
    temperatureC: +(34.2 + (Math.random() * 0.2 - 0.1)).toFixed(1),
    rssiDbm: Math.round(-54 + (Math.random() * 2 - 1)),
    lastUpdated: new Date().toISOString(),
    isSimulated: true, // Marked as simulated
  };
}
