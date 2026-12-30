/**
 * VOLTIX Fleet Metric Calculation Utilities.
 * Strictly separates physical hardware from simulated demo devices
 * and never labels a registered physical device as connected when offline.
 */

import { DeviceStatsResponse } from './types';
import { DeviceNode } from '../../types/device';

export interface FleetMetrics {
  total: number;
  simulated: number;
  physical: number;
  physicalOnline: number;
  physicalOffline: number;
  online: number;
  offline: number;
  unknown: number;
  inactiveTotal: number;
}

export function computeFleetMetrics(
  backendStats: DeviceStatsResponse | null,
  devices: DeviceNode[] = []
): FleetMetrics {
  const physicalDevices = devices.filter((d) => !d.isSimulated);
  const simulatedDevices = devices.filter((d) => d.isSimulated);

  const physicalOnline = physicalDevices.filter((d) => d.status === 'ONLINE').length;
  const physicalOffline = physicalDevices.length - physicalOnline;

  if (devices.length > 0) {
    const online = devices.filter((d) => d.status === 'ONLINE' || d.status === 'STANDBY').length;
    const offline = devices.filter((d) => d.status === 'OFFLINE' || d.status === 'FAULT').length;
    const unknown = devices.filter((d) => d.status === 'UNKNOWN').length;

    return {
      total: physicalDevices.length,
      simulated: simulatedDevices.length,
      physical: physicalDevices.length,
      physicalOnline,
      physicalOffline,
      online,
      offline,
      unknown,
      inactiveTotal: offline + unknown,
    };
  }

  if (backendStats) {
    const simulated = backendStats.by_type?.['SIMULATED'] ?? 0;
    const physical = backendStats.by_type?.['PHYSICAL'] ?? 0;
    const online = backendStats.by_status?.['ONLINE'] ?? 0;
    const offline = backendStats.by_status?.['OFFLINE'] ?? 0;
    const unknown = backendStats.by_status?.['UNKNOWN'] ?? 0;

    return {
      total: physical,
      simulated,
      physical,
      physicalOnline: 0,
      physicalOffline: physical,
      online,
      offline,
      unknown,
      inactiveTotal: offline + unknown,
    };
  }

  return {
    total: 0,
    simulated: 0,
    physical: 0,
    physicalOnline: 0,
    physicalOffline: 0,
    online: 0,
    offline: 0,
    unknown: 0,
    inactiveTotal: 0,
  };
}
