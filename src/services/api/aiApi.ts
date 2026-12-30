/**
 * VOLTIX AI Engine API Service.
 * Connects frontend to:
 * - POST /api/ai/train/{device_id}
 * - GET  /api/ai/forecast/{device_id}
 * - GET  /api/ai/anomalies/{device_id}
 * - GET  /api/ai/model/status/{device_id}
 */

import { apiClient } from './apiClient';
import {
  AnomalyResponse,
  ForecastResponse,
  ModelStatusResponse,
  TrainResponse,
} from './types';

export const aiApi = {
  async getModelStatus(deviceId: string, signal?: AbortSignal): Promise<ModelStatusResponse> {
    return apiClient.get<ModelStatusResponse>(
      `/ai/model/status/${encodeURIComponent(deviceId)}`,
      { signal }
    );
  },

  async trainModels(
    deviceId: string,
    minSamples = 15,
    signal?: AbortSignal
  ): Promise<TrainResponse> {
    return apiClient.post<TrainResponse>(
      `/ai/train/${encodeURIComponent(deviceId)}`,
      undefined,
      { params: { min_samples: minSamples }, signal }
    );
  },

  async getForecast(
    deviceId: string,
    horizonSteps = 6,
    signal?: AbortSignal
  ): Promise<ForecastResponse> {
    return apiClient.get<ForecastResponse>(
      `/ai/forecast/${encodeURIComponent(deviceId)}`,
      { params: { horizon_steps: horizonSteps }, signal }
    );
  },

  async getAnomalies(
    deviceId: string,
    params?: { threshold?: number; limit?: number; skip?: number },
    signal?: AbortSignal
  ): Promise<AnomalyResponse> {
    return apiClient.get<AnomalyResponse>(
      `/ai/anomalies/${encodeURIComponent(deviceId)}`,
      { params, signal }
    );
  },
};
