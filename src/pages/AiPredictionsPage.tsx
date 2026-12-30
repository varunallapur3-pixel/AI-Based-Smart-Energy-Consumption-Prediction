import React, { useEffect, useState } from 'react';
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
} from '../services/api';

export const AiPredictionsPage: React.FC = () => {
  const { devices, selectedDeviceId, setSelectedDeviceId } = useTelemetry();
  const { showToast } = useToast();

  const [horizon, setHorizon] = useState<number>(6);
  const [modelStatus, setModelStatus] = useState<ModelStatusResponse | null>(null);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [anomalies, setAnomalies] = useState<AnomalyResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [training, setTraining] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedDev = devices.find((d) => d.id === selectedDeviceId);

  const loadAiData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const status = await aiApi.getModelStatus(selectedDeviceId);
      setModelStatus(status);

      const isTrained = status.forecast_model_status === 'ready';
      if (isTrained) {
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

  const forecastChartData =
    forecast?.forecast.map((pt) => ({
      step: `+${pt.step}`,
      time: new Date(pt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      predicted: +pt.predicted_power_w.toFixed(3),
    })) || [];

  return (
    <div className="max-w-7xl mx-auto w-full px-4 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono uppercase tracking-wider text-[#4CD7F6]">
            SCIKIT-LEARN ENGINE // RANDOM FOREST & ISOLATION FOREST
          </div>
          <h1 className="font-headline-lg text-2xl font-semibold text-[#F1F5F9] mt-1">
            AI Predictions & Anomaly Detection
          </h1>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Real backend ML inference. Requires at least 15 stored telemetry samples for the selected device before training.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Target device"
            value={selectedDeviceId}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#131B2E] border border-white/10 text-xs font-mono text-[#F1F5F9]"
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
            className="px-3 py-2 rounded-xl bg-[#131B2E] border border-white/10 text-xs font-mono text-[#F1F5F9]"
          >
            <option value={5}>5 Steps</option>
            <option value={10}>10 Steps</option>
            <option value={20}>20 Steps</option>
          </select>

          <button
            type="button"
            disabled={training}
            onClick={() => void handleTrain()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4CD7F6] text-[#0B1326] text-xs font-semibold disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{training ? 'Training...' : 'Train / Retrain Model'}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadAiData()}
            className="p-2 rounded-xl bg-[#131B2E] border border-white/10 text-[#94A3B8] hover:text-[#F1F5F9]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Model Readiness & Transparency Banner */}
      <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
        <div>
          <div className="font-mono text-[#94A3B8]">TRAINING STATUS</div>
          <div className="mt-1 flex items-center gap-1.5 font-semibold text-sm">
            {modelStatus?.forecast_model_status === 'ready' ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#4EDEA3]" />
                <span className="text-[#4EDEA3]">Trained</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-[#FFB95F]" />
                <span className="text-[#FFB95F]">Not Trained</span>
              </>
            )}
          </div>
        </div>

        <div>
          <div className="font-mono text-[#94A3B8]">DATASET SOURCE</div>
          <div className="mt-1 font-mono text-[#F1F5F9] font-semibold">
            {selectedDeviceId} ({selectedDev?.isSimulated ? 'SIMULATED' : 'PHYSICAL'})
          </div>
        </div>

        <div>
          <div className="font-mono text-[#94A3B8]">TRAINING SAMPLES</div>
          <div className="mt-1 font-mono text-[#F1F5F9] font-semibold">
            {modelStatus?.training_sample_count ?? 0} samples
          </div>
        </div>

        <div>
          <div className="font-mono text-[#94A3B8]">CHRONOLOGICAL MAE</div>
          <div className="mt-1 font-mono text-[#4CD7F6] font-semibold">
            {modelStatus?.evaluation_metrics?.forecasting
              ? `${modelStatus.evaluation_metrics.forecasting.mae.toFixed(3)} W`
              : 'N/A'}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-[#FF6B6B]/10 border border-[#FF6B6B]/30 text-xs text-[#FF6B6B]">
          {errorMsg} (Ensure the device is registered in the backend and FastAPI is running.)
        </div>
      )}

      {modelStatus?.forecast_model_status !== 'ready' ? (
        <div className="p-10 rounded-2xl bg-[#131B2E] border border-white/5 text-center space-y-2">
          <BrainCircuit className="w-8 h-8 text-[#4CD7F6] mx-auto opacity-75" />
          <div className="text-sm font-semibold text-[#F1F5F9]">Model Not Trained for {selectedDeviceId}</div>
          <p className="text-xs text-[#94A3B8] max-w-lg mx-auto">
            A few seconds of live INA219 readings are not sufficient for reliable forecasting. Collect at least 15 stored telemetry samples, then click <strong>Train / Retrain Model</strong> above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Forecast Chart */}
          <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline-md text-base font-semibold text-[#F1F5F9]">
                  Predicted Power Consumption (W)
                </h2>
                <p className="text-xs text-[#94A3B8]">{forecast?.disclaimer}</p>
              </div>
              <Cpu className="w-4 h-4 text-[#4CD7F6]" />
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={forecastChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#94A3B8" fontSize={10} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#171F33', borderColor: '#334155', fontSize: 12 }} />
                  <Line type="monotone" dataKey="predicted" stroke="#4CD7F6" strokeWidth={2} name="Predicted (W)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Explainable Anomalies */}
          <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-base font-semibold text-[#F1F5F9]">
                Detected Statistical Anomalies ({anomalies?.anomalies.length ?? 0})
              </h2>
            </div>
            {anomalies && anomalies.anomalies.length > 0 ? (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {anomalies.anomalies.map((a, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-[#0B1326] border border-white/5 text-xs space-y-1">
                    <div className="flex justify-between font-mono">
                      <span className="text-[#FFB95F] font-semibold">
                        Score: {a.anomaly_score.toFixed(2)}
                      </span>
                      <span className="text-[#94A3B8]">{new Date(a.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <div className="text-[#F1F5F9]">
                      {a.contributing_factors.length > 0
                        ? a.contributing_factors.join(' • ')
                        : `${a.power_w.toFixed(2)}W @ ${a.voltage_v.toFixed(2)}V`}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-52 flex items-center justify-center text-xs text-[#94A3B8]">
                No statistical anomalies detected in recent stored samples.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
