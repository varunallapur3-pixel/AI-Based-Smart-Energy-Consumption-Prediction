import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  Play,
  RefreshCw,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTelemetry } from '../contexts/TelemetryContext';
import { useToast } from '../contexts/ToastContext';
import {
  aiApi,
  AnomalyResponse,
  ForecastResponse,
  ModelStatusResponse,
  telemetryApi,
  TelemetryResponse,
} from '../services/api';
import { EmptyState, FriendlyErrorBanner } from '../components/common/StateViews';
import { PageHeader, SkeletonCard, StatusPill } from '../components/common/UiPrimitives';

export const AiPredictionsPage: React.FC = () => {
  const { devices, selectedDeviceId, setSelectedDeviceId } = useTelemetry();
  const { showToast } = useToast();

  const [horizon, setHorizon] = useState<number>(6);
  const [modelStatus, setModelStatus] = useState<ModelStatusResponse | null>(null);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [anomalies, setAnomalies] = useState<AnomalyResponse | null>(null);
  const [recentHistory, setRecentHistory] = useState<TelemetryResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [training, setTraining] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedDev = devices.find((d) => d.id === selectedDeviceId);

  const loadAiData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [status, history] = await Promise.all([
        aiApi.getModelStatus(selectedDeviceId),
        telemetryApi.listTelemetry({ device_id: selectedDeviceId, limit: 15, order: 'desc' }).catch(() => []),
      ]);
      setModelStatus(status);
      setRecentHistory([...history].reverse());

      if (status.forecast_model_status === 'ready') {
        const [fc, anom] = await Promise.all([
          aiApi.getForecast(selectedDeviceId, horizon),
          aiApi.getAnomalies(selectedDeviceId, { limit: 20 }),
        ]);
        setForecast(fc);
        setAnomalies(anom);
      } else {
        setForecast(null);
        setAnomalies(null);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI Engine API.';
      setErrorMsg(msg);
      setModelStatus(null);
      setForecast(null);
      setAnomalies(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAiData();
  }, [selectedDeviceId, horizon]);

  const handleTrain = async () => {
    setTraining(true);
    try {
      const res = await aiApi.trainModels(selectedDeviceId, 15);
      showToast(`Trained models on ${res.samples_count} samples for ${selectedDeviceId}`, 'check_circle', 'success');
      await loadAiData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Training failed';
      showToast(msg, 'error', 'error');
    } finally {
      setTraining(false);
    }
  };

  // Combine historical measurements and forecasted values into one continuous comparison chart
  const comparisonChartData = useMemo(() => {
    const histPoints = recentHistory.map((r) => ({
      time: new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      historical: +r.power_w.toFixed(3),
      predicted: null as number | null,
    }));

    const fcPoints =
      forecast?.forecast.map((pt) => ({
        time: new Date(pt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        historical: null as number | null,
        predicted: +pt.predicted_power_w.toFixed(3),
      })) || [];

    return [...histPoints, ...fcPoints];
  }, [recentHistory, forecast]);

  const isTrained = modelStatus?.forecast_model_status === 'ready';

  return (
    <div className="max-w-7xl mx-auto w-full px-4 lg:px-8 py-6 space-y-6">
      <PageHeader
        eyebrow="SMART FORECASTING"
        title="Energy Forecasts & Anomalies"
        description="Predictions are learned directly from your device's stored readings (requires at least 15 samples)."
        actions={
          <>
            <select
              aria-label="Target device"
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#111C29] border border-white/10 text-xs font-mono text-[#F3F7F0]"
            >
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.id} ({d.isSimulated ? 'SIMULATED' : 'PHYSICAL'})
                </option>
              ))}
            </select>

            <select
              aria-label="Forecast horizon"
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
              className="px-3 py-2 rounded-xl bg-[#111C29] border border-white/10 text-xs font-mono text-[#F3F7F0]"
            >
              <option value={5}>5 Steps</option>
              <option value={10}>10 Steps</option>
              <option value={20}>20 Steps</option>
            </select>

            <button
              type="button"
              disabled={training}
              onClick={() => void handleTrain()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#B7F34A] text-[#080E18] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{training ? 'Training...' : 'Train / Retrain Model'}</span>
            </button>

            <button
              type="button"
              onClick={() => void loadAiData()}
              aria-label="Refresh AI status"
              className="p-2 rounded-xl bg-[#111C29] border border-white/10 text-[#8997A9] hover:text-[#F3F7F0]"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </>
        }
      />

      {/* Model Readiness Banner */}
      <div className="p-5 rounded-2xl voltix-glass grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
        <div>
          <div className="font-mono text-[#8997A9]">TRAINING STATUS</div>
          <div className="mt-1.5">
            {isTrained ? (
              <StatusPill label="TRAINED" tone="nominal" icon={<CheckCircle2 className="w-3 h-3" />} />
            ) : (
              <StatusPill label="NOT TRAINED" tone="warning" icon={<AlertTriangle className="w-3 h-3" />} />
            )}
          </div>
        </div>

        <div>
          <div className="font-mono text-[#8997A9]">DATASET SOURCE</div>
          <div className="mt-1.5 font-mono text-[#F3F7F0] font-semibold">
            {selectedDeviceId} ({selectedDev?.isSimulated ? 'SIMULATED' : 'PHYSICAL'})
          </div>
        </div>

        <div>
          <div className="font-mono text-[#8997A9]">TRAINING SAMPLES</div>
          <div className="mt-1.5 font-mono text-[#F3F7F0] font-semibold">
            {modelStatus?.training_sample_count ?? 0} samples
          </div>
        </div>

        <div>
          <div className="font-mono text-[#8997A9]">CHRONOLOGICAL MAE</div>
          <div className="mt-1.5 font-mono text-[#B7F34A] font-semibold">
            {modelStatus?.evaluation_metrics?.forecasting
              ? `${modelStatus.evaluation_metrics.forecasting.mae.toFixed(3)} W`
              : 'N/A'}
          </div>
        </div>
      </div>

      {errorMsg && (
        <FriendlyErrorBanner
          rawError={errorMsg}
          onRetry={() => void loadAiData()}
          isRetrying={loading}
        />
      )}

      {loading && !modelStatus ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SkeletonCard lines={5} />
          <SkeletonCard lines={5} />
        </div>
      ) : !isTrained ? (
        <EmptyState
          title={`Model Not Trained for ${selectedDeviceId}`}
          description="Collect at least 15 stored telemetry readings from your device, then click Train / Retrain Model above. A few seconds of readings are insufficient for reliable forecasting."
          actionLabel="Train / Retrain Model"
          onAction={() => void handleTrain()}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Historical vs Predicted Chart */}
          <div className="p-5 rounded-2xl voltix-glass space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline-md text-base font-semibold text-[#F3F7F0]">
                  Historical vs. Forecasted Power (W)
                </h2>
                <p className="text-xs text-[#8997A9]">{forecast?.disclaimer}</p>
              </div>
              <Cpu className="w-4 h-4 text-[#B7F34A]" />
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={comparisonChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#8997A9" fontSize={10} />
                  <YAxis stroke="#8997A9" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#192638', borderColor: '#334155', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="historical" stroke="#39D6C0" strokeWidth={2} name="Historical (W)" connectNulls={false} />
                  <Line type="monotone" dataKey="predicted" stroke="#B7F34A" strokeDasharray="5 5" strokeWidth={2} name="Forecasted (W)" connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Explainable Anomalies */}
          <div className="p-5 rounded-2xl voltix-glass space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-base font-semibold text-[#F3F7F0]">
                Detected Statistical Anomalies ({anomalies?.anomalies.length ?? 0})
              </h2>
              <BrainCircuit className="w-4 h-4 text-[#FFB95F]" />
            </div>
            {anomalies && anomalies.anomalies.length > 0 ? (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {anomalies.anomalies.map((a, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-[#080E18] border border-white/5 text-xs space-y-1">
                    <div className="flex justify-between font-mono">
                      <span className="text-[#FFB95F] font-semibold">
                        Anomaly Score: {a.anomaly_score.toFixed(2)}
                      </span>
                      <span className="text-[#8997A9]">{new Date(a.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <div className="text-[#F3F7F0]">
                      {a.contributing_factors.length > 0
                        ? a.contributing_factors.join(' • ')
                        : `${a.power_w.toFixed(2)}W @ ${a.voltage_v.toFixed(2)}V`}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-52 flex items-center justify-center text-xs text-[#8997A9]">
                No statistical anomalies detected in recent stored samples.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
