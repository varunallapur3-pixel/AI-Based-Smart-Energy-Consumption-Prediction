import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bell,
  BrainCircuit,
  Database,
  FileSpreadsheet,
  LayoutGrid,
  Plug,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Usb,
  Wifi,
  WifiOff,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTelemetry } from '../contexts/TelemetryContext';
import {
  aiApi,
  AnomalyResponse,
  ForecastResponse,
  ModelStatusResponse,
  telemetryApi,
  TelemetryResponse,
} from '../services/api';
import { MetricCard, SkeletonCard, StatusPill } from '../components/common/UiPrimitives';
import { EnergyDial } from '../components/telemetry/EnergyDial';

type SectionId = 'kpis' | 'dial_and_live' | 'pipeline_and_ai' | 'history_and_devices';

const DEFAULT_SECTION_ORDER: SectionId[] = [
  'kpis',
  'dial_and_live',
  'pipeline_and_ai',
  'history_and_devices',
];
const LAYOUT_STORAGE_KEY = 'voltix_overview_layout_v1';

export const OverviewDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    reading,
    oscilloscopeBuffer,
    devices,
    selectedDeviceId,
    selectedDevice,
    hardwareState,
    hardwareTransport,
    handshakeInfo,
    hardwareError,
    heartbeatSecAgo,
    streamMode,
    setStreamMode,
    tariffInrPerKwh,
    connectSerial,
    disconnectHardware,
    lastBackendSyncTime,
    backendSyncWarning,
  } = useTelemetry();

  const [historyRows, setHistoryRows] = useState<TelemetryResponse[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [modelStatus, setModelStatus] = useState<ModelStatusResponse | null>(null);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [anomalies, setAnomalies] = useState<AnomalyResponse | null>(null);
  const [aiLoading, setAiLoading] = useState<boolean>(false);

  // Chart zoom window (10s to 60s)
  const [chartWindowSec, setChartWindowSec] = useState<number>(60);

  // Customizable Dashboard Section Order
  const [customizeMode, setCustomizeMode] = useState<boolean>(false);
  const [sectionOrder, setSectionOrder] = useState<SectionId[]>(() => {
    try {
      const saved = localStorage.getItem(LAYOUT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === DEFAULT_SECTION_ORDER.length) {
          return parsed as SectionId[];
        }
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_SECTION_ORDER;
  });

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(sectionOrder));
    } catch {
      // Ignore storage errors
    }
  }, [sectionOrder]);

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sectionOrder.length) return;
    setSectionOrder((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const resetLayout = () => {
    setSectionOrder(DEFAULT_SECTION_ORDER);
  };

  const isConnected = hardwareState === 'CONNECTED';
  const isDc = reading.measurementType === 'DC';
  const unitSuffix = isDc ? 'DC' : 'AC';
  const sourceLabel: 'PHYSICAL' | 'SIMULATED' | 'STANDBY' = isConnected
    ? 'PHYSICAL'
    : streamMode === 'SIMULATION'
    ? 'SIMULATED'
    : 'STANDBY';

  const loadHistoryAndAi = async () => {
    setHistoryLoading(true);
    setAiLoading(true);
    try {
      const rows = await telemetryApi.listTelemetry({ limit: 40, order: 'desc' });
      setHistoryRows(rows.reverse());
    } catch {
      setHistoryRows([]);
    } finally {
      setHistoryLoading(false);
    }

    try {
      const status = await aiApi.getModelStatus(selectedDeviceId);
      setModelStatus(status);
      if (status.forecast_model_status === 'ready') {
        const [fc, anom] = await Promise.all([
          aiApi.getForecast(selectedDeviceId, 5),
          aiApi.getAnomalies(selectedDeviceId, { limit: 5 }),
        ]);
        setForecast(fc);
        setAnomalies(anom);
      } else {
        setForecast(null);
        setAnomalies(null);
      }
    } catch {
      setModelStatus(null);
      setForecast(null);
      setAnomalies(null);
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    void loadHistoryAndAi();
  }, [lastBackendSyncTime, selectedDeviceId]);

  const liveChartData = useMemo(() => {
    const sliced = oscilloscopeBuffer.slice(-chartWindowSec);
    return sliced.map((pt, i) => ({
      t: `${pt.timeOffset}s`,
      idx: i,
      power: pt.power,
      voltage: pt.voltage,
    }));
  }, [oscilloscopeBuffer, chartWindowSec]);

  const historyChartData = useMemo(() => {
    return historyRows.map((r) => ({
      time: new Date(r.timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      power: r.power_w,
      voltage: r.voltage_v,
      current: r.current_a,
      source: r.source_type,
    }));
  }, [historyRows]);

  const deviceDistributionData = useMemo(() => {
    return devices.map((d) => ({
      name: d.id,
      power: d.powerWatts,
      type: d.isSimulated ? 'SIMULATED' : 'PHYSICAL',
    }));
  }, [devices]);

  const avgBufferPower = useMemo(() => {
    const nonZero = oscilloscopeBuffer.filter((p) => p.power > 0);
    if (nonZero.length === 0) return 0;
    return nonZero.reduce((sum, p) => sum + p.power, 0) / nonZero.length;
  }, [oscilloscopeBuffer]);

  const powerDeltaPct =
    avgBufferPower > 0 ? +(((reading.power - avgBufferPower) / avgBufferPower) * 100).toFixed(1) : null;

  const estimatedCost = +(reading.energyToday * tariffInrPerKwh).toFixed(4);
  const lastUpdatedLabel =
    isConnected || streamMode === 'SIMULATION'
      ? new Date(reading.lastUpdated).toLocaleTimeString()
      : 'No active stream';

  const physicalCount = historyRows.filter((r) => r.source_type === 'PHYSICAL').length;
  const freshTelemetry = isConnected && heartbeatSecAgo <= 10;
  const sensorDetected = Boolean(handshakeInfo?.sensorDetected || (isConnected && !reading.isSimulated));
  const backendSynced = Boolean(lastBackendSyncTime && !backendSyncWarning);

  const isModelTrained = modelStatus?.forecast_model_status === 'ready';
  const latestAnomalyCount = anomalies?.anomaly_count ?? 0;

  const handleChartWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
      setChartWindowSec((prev) =>
        e.deltaY < 0 ? Math.max(10, prev - 10) : Math.min(60, prev + 10)
      );
    }
  };

  const renderSection = (id: SectionId, idx: number) => {
    const controls = customizeMode ? (
      <div className="flex items-center justify-end gap-1.5 mb-2 text-[11px] font-mono">
        <span className="text-[#8997A9] mr-auto uppercase">Section: {id.replace(/_/g, ' ')}</span>
        <button
          type="button"
          disabled={idx === 0}
          onClick={() => moveSection(idx, -1)}
          aria-label={`Move ${id} up`}
          className="p-1 rounded bg-[#192638] text-[#F3F7F0] disabled:opacity-30 border border-white/10"
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={idx === sectionOrder.length - 1}
          onClick={() => moveSection(idx, 1)}
          aria-label={`Move ${id} down`}
          className="p-1 rounded bg-[#192638] text-[#F3F7F0] disabled:opacity-30 border border-white/10"
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
      </div>
    ) : null;

    if (id === 'kpis') {
      return (
        <section key={id}>
          {controls}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            <MetricCard
              label={`Voltage (${unitSuffix})`}
              value={reading.voltage.toFixed(2)}
              numericValue={reading.voltage}
              decimals={2}
              unit={`V ${unitSuffix}`}
              subtitle={isDc ? 'INA219 DC bus voltage' : 'AC RMS line voltage'}
              timestamp={lastUpdatedLabel}
              accentColor="#39D6C0"
              badge={
                <StatusPill
                  label={sourceLabel}
                  tone={sourceLabel === 'PHYSICAL' ? 'nominal' : sourceLabel === 'SIMULATED' ? 'warning' : 'muted'}
                />
              }
            />

            <MetricCard
              label={`Current (${unitSuffix})`}
              value={reading.current.toFixed(3)}
              numericValue={reading.current}
              decimals={3}
              unit={`A ${unitSuffix}`}
              subtitle={`${(reading.current * 1000).toFixed(1)} mA instantaneous`}
              timestamp={lastUpdatedLabel}
              accentColor="#B7F34A"
              badge={
                <StatusPill
                  label={sourceLabel}
                  tone={sourceLabel === 'PHYSICAL' ? 'nominal' : sourceLabel === 'SIMULATED' ? 'warning' : 'muted'}
                />
              }
            />

            <MetricCard
              label="Active Power"
              value={reading.power.toFixed(3)}
              numericValue={reading.power}
              decimals={isDc ? 3 : 1}
              unit="W"
              subtitle={
                powerDeltaPct !== null
                  ? `${powerDeltaPct >= 0 ? '+' : ''}${powerDeltaPct}% vs 60s rolling avg`
                  : 'Waiting for baseline window'
              }
              timestamp={lastUpdatedLabel}
              accentColor="#FFB95F"
              badge={
                <StatusPill
                  label={sourceLabel}
                  tone={sourceLabel === 'PHYSICAL' ? 'nominal' : sourceLabel === 'SIMULATED' ? 'warning' : 'muted'}
                />
              }
            />

            <MetricCard
              label="Energy Consumption"
              value={reading.energyToday.toFixed(5)}
              numericValue={reading.energyToday}
              decimals={5}
              unit="kWh"
              subtitle={`${(reading.energyToday * 1000).toFixed(3)} Wh accumulated`}
              timestamp={lastUpdatedLabel}
              accentColor="#F3F7F0"
              badge={<StatusPill label={isDc ? 'DC INTEGRATED' : 'AC INTEGRATED'} tone="cyan" />}
            />

            <MetricCard
              label="Estimated Energy Cost"
              value={`₹${estimatedCost.toFixed(4)}`}
              numericValue={estimatedCost}
              decimals={4}
              prefix="₹"
              subtitle={`Tariff: ₹${tariffInrPerKwh}/kWh`}
              timestamp={lastUpdatedLabel}
              accentColor="#F3F7F0"
              badge={<StatusPill label="CALCULATED" tone="muted" />}
            />

            <MetricCard
              label="AI Anomaly Status"
              value={
                aiLoading
                  ? 'Checking...'
                  : !isModelTrained
                  ? 'Untrained'
                  : latestAnomalyCount > 0
                  ? `${latestAnomalyCount} Flagged`
                  : 'Nominal'
              }
              subtitle={
                !isModelTrained
                  ? 'Requires >=15 stored readings to train'
                  : `${modelStatus?.training_sample_count ?? 0} training samples`
              }
              timestamp={modelStatus?.last_trained ? new Date(modelStatus.last_trained).toLocaleDateString() : 'Not trained'}
              accentColor={!isModelTrained ? '#8997A9' : latestAnomalyCount > 0 ? '#FFB95F' : '#B7F34A'}
              badge={
                <StatusPill
                  label={isModelTrained ? 'ISOLATION FOREST' : 'NO MODEL'}
                  tone={isModelTrained ? (latestAnomalyCount > 0 ? 'warning' : 'nominal') : 'muted'}
                />
              }
            />
          </div>
        </section>
      );
    }

    if (id === 'dial_and_live') {
      return (
        <section key={id}>
          {controls}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <EnergyDial
              reading={reading}
              buffer={oscilloscopeBuffer}
              isConnected={isConnected}
              sourceLabel={sourceLabel}
            />

            <div
              onWheel={handleChartWheel}
              className="voltix-glass lg:col-span-2 p-5 rounded-2xl space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline-md text-base font-semibold text-[#F3F7F0]">
                    Live Power Consumption ({chartWindowSec}s window)
                  </h2>
                  <p className="text-xs text-[#8997A9]">
                    Scroll or use zoom controls to inspect exact readings ({sourceLabel})
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setChartWindowSec((w) => Math.max(10, w - 10))}
                    aria-label="Zoom in chart"
                    title="Zoom In"
                    className="p-1.5 rounded-lg bg-[#192638] hover:bg-[#22324a] text-[#F3F7F0] border border-white/10"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartWindowSec((w) => Math.min(60, w + 10))}
                    aria-label="Zoom out chart"
                    title="Zoom Out"
                    className="p-1.5 rounded-lg bg-[#192638] hover:bg-[#22324a] text-[#F3F7F0] border border-white/10"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  {chartWindowSec !== 60 && (
                    <button
                      type="button"
                      onClick={() => setChartWindowSec(60)}
                      aria-label="Reset chart zoom"
                      className="px-2 py-1 rounded-lg bg-[#192638] text-[11px] font-mono text-[#B7F34A] border border-[#B7F34A]/30"
                    >
                      Reset
                    </button>
                  )}
                  <Zap className="w-4 h-4 text-[#B7F34A] ml-1" />
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={liveChartData}>
                    <defs>
                      <linearGradient id="limePowerGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#B7F34A" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#B7F34A" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="t" stroke="#8997A9" fontSize={11} />
                    <YAxis stroke="#8997A9" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#192638', borderColor: '#334155', fontSize: 12 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="power"
                      stroke="#B7F34A"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#limePowerGrad)"
                      name="Power (W)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </section>
      );
    }

    if (id === 'pipeline_and_ai') {
      return (
        <section key={id}>
          {controls}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Hardware Pipeline Health */}
            <div className="voltix-glass p-5 rounded-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-headline-md text-base font-semibold text-[#F3F7F0]">
                    Hardware Pipeline Health
                  </h2>
                  <p className="text-xs text-[#8997A9]">
                    End-to-end verification from ESP32 sensor to backend database
                  </p>
                </div>
                {isConnected ? (
                  <Wifi className="w-4 h-4 text-[#B7F34A]" />
                ) : (
                  <WifiOff className="w-4 h-4 text-[#8997A9]" />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#080E18] border border-white/5 flex items-center justify-between">
                  <span className="text-[#8997A9]">ESP32 Link</span>
                  <StatusPill label={hardwareState} tone={isConnected ? 'nominal' : hardwareState === 'CONNECTION_LOST' ? 'critical' : 'muted'} />
                </div>
                <div className="p-3 rounded-xl bg-[#080E18] border border-white/5 flex items-center justify-between">
                  <span className="text-[#8997A9]">INA219 Sensor</span>
                  <StatusPill
                    label={sensorDetected ? 'DETECTED' : hardwareError?.code === 'SENSOR_NOT_DETECTED' ? 'MISSING' : 'PENDING'}
                    tone={sensorDetected ? 'nominal' : hardwareError?.code === 'SENSOR_NOT_DETECTED' ? 'critical' : 'muted'}
                  />
                </div>
                <div className="p-3 rounded-xl bg-[#080E18] border border-white/5 flex items-center justify-between">
                  <span className="text-[#8997A9]">Fresh Telemetry</span>
                  <StatusPill
                    label={freshTelemetry ? `${heartbeatSecAgo}s ago` : isConnected ? 'STALE' : 'IDLE'}
                    tone={freshTelemetry ? 'nominal' : isConnected ? 'warning' : 'muted'}
                  />
                </div>
                <div className="p-3 rounded-xl bg-[#080E18] border border-white/5 flex items-center justify-between">
                  <span className="text-[#8997A9]">Backend Sync</span>
                  <StatusPill
                    label={backendSynced ? 'SYNCED' : backendSyncWarning ? 'ERROR' : 'WAITING'}
                    tone={backendSynced ? 'nominal' : backendSyncWarning ? 'critical' : 'muted'}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono text-[#8997A9] pt-1">
                <span>Wi-Fi RSSI: {reading.rssiDbm !== null ? `${reading.rssiDbm} dBm` : 'N/A'}</span>
                <span>Transport: {hardwareTransport}</span>
              </div>
            </div>

            {/* AI Intelligence Summary */}
            <div className="voltix-glass p-5 rounded-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-headline-md text-base font-semibold text-[#F3F7F0]">
                    AI Intelligence Summary
                  </h2>
                  <p className="text-xs text-[#8997A9]">
                    Trained strictly on persisted readings for {selectedDeviceId}
                  </p>
                </div>
                <BrainCircuit className="w-4 h-4 text-[#39D6C0]" />
              </div>

              {aiLoading ? (
                <SkeletonCard lines={3} className="!p-3 !bg-[#080E18]" />
              ) : isModelTrained && forecast ? (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-3 gap-2 font-mono">
                    <div className="p-3 rounded-xl bg-[#080E18] border border-white/5">
                      <div className="text-[#8997A9]">NEXT STEP</div>
                      <div className="text-sm font-bold text-[#B7F34A] mt-1">
                        {forecast.forecast[0]?.predicted_power_w.toFixed(3) ?? '--'} W
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#080E18] border border-white/5">
                      <div className="text-[#8997A9]">MODEL MAE</div>
                      <div className="text-sm font-bold text-[#39D6C0] mt-1">
                        {modelStatus?.evaluation_metrics?.forecasting?.mae.toFixed(3) ?? 'N/A'} W
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#080E18] border border-white/5">
                      <div className="text-[#8997A9]">ANOMALIES</div>
                      <div className="text-sm font-bold text-[#FFB95F] mt-1">
                        {latestAnomalyCount} / {anomalies?.total_evaluated ?? 0}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#8997A9] flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#B7F34A]" />
                      <span>{forecast.model_name} v{forecast.model_version}</span>
                    </span>
                    <Link to="/ai-predictions" className="text-[#B7F34A] hover:underline font-medium">
                      Open AI Workspace →
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#080E18] border border-white/5 text-xs text-[#8997A9] space-y-2">
                  <div className="flex items-center gap-2 text-[#F3F7F0] font-medium">
                    <AlertTriangle className="w-4 h-4 text-[#FFB95F]" />
                    <span>AI Model Not Yet Trained for {selectedDeviceId}</span>
                  </div>
                  <p>
                    Collect at least 15 stored telemetry readings from your ESP32 + INA219, then train the model on the AI Predictions page.
                  </p>
                  <Link to="/ai-predictions" className="inline-block text-[#B7F34A] hover:underline font-medium">
                    Go to AI Predictions →
                  </Link>
                </div>
              )}
            </div>
          </div>
        </section>
      );
    }

    return (
      <section key={id}>
        {controls}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Stored Telemetry History */}
          <div className="voltix-glass p-5 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline-md text-base font-semibold text-[#F3F7F0]">
                  Stored Telemetry History
                </h2>
                <p className="text-xs text-[#8997A9]">
                  {historyRows.length > 0
                    ? `${historyRows.length} persisted samples (${physicalCount} physical)`
                    : 'No stored database readings yet'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadHistoryAndAi()}
                aria-label="Refresh stored history"
                className="p-1.5 rounded-lg bg-[#192638] text-[#8997A9] hover:text-[#F3F7F0]"
              >
                <RefreshCw className={`w-4 h-4 ${historyLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
            {historyChartData.length > 0 ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={historyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="time" stroke="#8997A9" fontSize={10} />
                    <YAxis stroke="#8997A9" fontSize={11} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#192638', borderColor: '#334155', fontSize: 12 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="power"
                      stroke="#39D6C0"
                      fill="#39D6C0"
                      fillOpacity={0.15}
                      name="Power (W)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 flex flex-col items-center justify-center text-center text-xs text-[#8997A9] bg-[#080E18] rounded-xl border border-white/5 p-4">
                <Database className="w-6 h-6 text-[#39D6C0] mb-2 opacity-70" />
                <div className="font-medium text-[#F3F7F0]">No Historical Readings Stored</div>
                <div className="mt-1 text-[11px] max-w-sm">
                  Connect your ESP32 + INA219 or generate test telemetry for a virtual device to populate database history.
                </div>
              </div>
            )}
          </div>

          {/* Device-Wise Power Distribution */}
          <div className="voltix-glass p-5 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-headline-md text-base font-semibold text-[#F3F7F0]">
                  Device-Wise Active Power
                </h2>
                <p className="text-xs text-[#8997A9]">Current active Watts per registered node</p>
              </div>
              <Link to="/device-management" className="text-xs text-[#B7F34A] hover:underline font-medium">
                Manage Devices →
              </Link>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deviceDistributionData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" stroke="#8997A9" fontSize={11} />
                  <YAxis stroke="#8997A9" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#192638', borderColor: '#334155', fontSize: 12 }}
                  />
                  <Bar dataKey="power" fill="#B7F34A" radius={[6, 6, 0, 0]} name="Power (W)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>
    );
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-6">
      {/* Compact Command Center Hero */}
      <div className="voltix-glass p-5 rounded-2xl flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill
              label={sourceLabel === 'PHYSICAL' ? 'PHYSICAL MODE' : sourceLabel === 'SIMULATED' ? 'SIMULATION MODE' : 'STANDBY'}
              tone={sourceLabel === 'PHYSICAL' ? 'nominal' : sourceLabel === 'SIMULATED' ? 'warning' : 'muted'}
              dot
            />
            <StatusPill
              label={hardwareState}
              tone={
                isConnected
                  ? 'nominal'
                  : hardwareState === 'CONNECTION_LOST'
                  ? 'critical'
                  : hardwareState === 'CONNECTING'
                  ? 'cyan'
                  : 'muted'
              }
            />
            <span className="text-xs font-mono text-[#8997A9]">
              Node: <strong className="text-[#F3F7F0]">{selectedDevice?.id || reading.deviceId}</strong> ({reading.sensorModel} • {unitSuffix})
            </span>
          </div>
          <h1 className="font-headline-lg text-2xl font-semibold text-[#F3F7F0] tracking-tight">
            Energy Intelligence Command Centre
          </h1>
          <p className="text-xs text-[#8997A9]">
            {isConnected
              ? `Streaming genuine ${unitSuffix} readings from ${reading.deviceId}. Last update: ${lastUpdatedLabel}.`
              : streamMode === 'SIMULATION'
              ? 'Simulation mode active. Simulated readings are strictly separated from physical hardware.'
              : 'Connect your ESP32 + INA219 via USB or Wi-Fi to stream live DC telemetry, or enable Simulation.'}
          </p>
        </div>

        {/* Functional Quick Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isConnected ? (
            <button
              type="button"
              onClick={() => void connectSerial(115200)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#B7F34A] text-[#080E18] text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              <Usb className="w-3.5 h-3.5" />
              <span>Connect Hardware</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={disconnectHardware}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF6B6B]/15 text-[#FF6B6B] border border-[#FF6B6B]/30 text-xs font-semibold hover:bg-[#FF6B6B]/25 transition-colors"
            >
              <Power className="w-3.5 h-3.5" />
              <span>Disconnect</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setStreamMode(streamMode === 'SIMULATION' ? 'LIVE' : 'SIMULATION')}
            disabled={isConnected}
            title={isConnected ? 'Disconnect physical hardware first' : 'Toggle simulation mode'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#192638] hover:bg-[#22324a] text-[#F3F7F0] border border-white/10 text-xs font-medium disabled:opacity-40"
          >
            <Plug className="w-3.5 h-3.5 text-[#FFB95F]" />
            <span>{streamMode === 'SIMULATION' ? 'Stop Sim' : 'Simulate'}</span>
          </button>

          <Link
            to="/live-monitoring"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#192638] hover:bg-[#22324a] text-[#F3F7F0] border border-white/10 text-xs font-medium"
          >
            <Activity className="w-3.5 h-3.5 text-[#39D6C0]" />
            <span>Live</span>
          </Link>

          <Link
            to="/alerts"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#192638] hover:bg-[#22324a] text-[#F3F7F0] border border-white/10 text-xs font-medium"
          >
            <Bell className="w-3.5 h-3.5 text-[#FFB95F]" />
            <span>Alerts</span>
          </Link>

          <button
            type="button"
            onClick={() => navigate('/reports')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#192638] hover:bg-[#22324a] text-[#F3F7F0] border border-white/10 text-xs font-medium"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#B7F34A]" />
            <span>Reports</span>
          </button>

          <button
            type="button"
            onClick={() => setCustomizeMode((p) => !p)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
              customizeMode
                ? 'bg-[#B7F34A]/15 text-[#B7F34A] border-[#B7F34A]/40'
                : 'bg-[#192638] hover:bg-[#22324a] text-[#8997A9] border-white/10'
            }`}
            title="Reorder dashboard sections"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{customizeMode ? 'Done' : 'Layout'}</span>
          </button>

          {customizeMode && (
            <button
              type="button"
              onClick={resetLayout}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#192638] text-[#8997A9] hover:text-[#F3F7F0] border border-white/10 text-xs"
              title="Reset dashboard layout to default"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Render Ordered Dashboard Sections */}
      {sectionOrder.map((secId, idx) => renderSection(secId, idx))}
    </div>
  );
};
