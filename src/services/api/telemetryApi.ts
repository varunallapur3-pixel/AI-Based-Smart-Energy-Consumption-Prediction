/**
 * VOLTIX Telemetry API Service.
 * Connects frontend to:
 * - POST /api/telemetry
 * - GET  /api/telemetry
 * - GET  /api/telemetry/summary
 * - POST /api/telemetry/simulate/{device_id}
 * - GET  /api/devices/{device_id}/energy
 */

import { apiClient } from './apiClient';
import {
  BackendSourceType,
  EnergyCalculationResponse,
  SimulationResponse,
  TelemetryCreate,
  TelemetryResponse,
  TelemetrySummaryResponse,
} from './types';

export interface TelemetryQueryParams {
  device_id?: string;
  source_type?: BackendSourceType;
  start_time?: string;
  end_time?: string;
  skip?: number;
  limit?: number;
  order?: 'asc' | 'desc';
}

export const telemetryApi = {
  async ingestTelemetry(
    payload: TelemetryCreate,
    gatewayToken?: string,
    signal?: AbortSignal
  ): Promise<TelemetryResponse> {
    const headers: Record<string, string> = {};
    if (gatewayToken) {
      headers['X-Gateway-Token'] = gatewayToken;
    }
    return apiClient.post<TelemetryResponse>('/telemetry', payload, { headers, signal });
  },

  async listTelemetry(
    params?: TelemetryQueryParams,
    signal?: AbortSignal
  ): Promise<TelemetryResponse[]> {
    return apiClient.get<TelemetryResponse[]>('/telemetry', {
      params: params as Record<string, string | number | boolean | null | undefined>,
      signal,
    });
  },

  async getSummary(
    params?: Omit<TelemetryQueryParams, 'skip' | 'limit' | 'order'>,
    signal?: AbortSignal
  ): Promise<TelemetrySummaryResponse> {
    return apiClient.get<TelemetrySummaryResponse>('/telemetry/summary', {
      params: params as Record<string, string | number | boolean | null | undefined>,
      signal,
    });
  },

  async simulateReadings(
    deviceId: string,
    count = 1,
    intervalSeconds = 5.0,
    signal?: AbortSignal
  ): Promise<SimulationResponse> {
    return apiClient.post<SimulationResponse>(
      `/telemetry/simulate/${encodeURIComponent(deviceId)}`,
      undefined,
      {
        params: { count, interval_seconds: intervalSeconds },
        signal,
      }
    );
  },

  async getLatest(deviceId?: string, signal?: AbortSignal): Promise<TelemetryResponse> {
    return apiClient.get<TelemetryResponse>('/telemetry/latest', {
      params: deviceId ? { device_id: deviceId } : undefined,
      signal,
    });
  },

  async getDeviceEnergy(
    deviceId: string,
    params?: { start_time?: string; end_time?: string; max_gap_seconds?: number },
    signal?: AbortSignal
  ): Promise<EnergyCalculationResponse> {
    return apiClient.get<EnergyCalculationResponse>(
      `/devices/${encodeURIComponent(deviceId)}/energy`,
      { params, signal }
    );
  },
};
