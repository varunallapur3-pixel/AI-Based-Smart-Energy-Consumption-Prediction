import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bell,
  Clock,
  Cpu,
  FileSpreadsheet,
  Plug,
  Power,
  RefreshCw,
  Usb,
  Wifi,
  WifiOff,
  Zap,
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
import { telemetryApi, TelemetryResponse } from '../services/api';

export const OverviewDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    reading,
    oscilloscopeBuffer,
    devices,
    selectedDevice,
    hardwareState,
    hardwareTransport,
    streamMode,
    setStreamMode,
    tariffInrPerKwh,
    connectSerial,
    disconnectHardware,
    lastBackendSyncTime,
  } = useTelemetry();

  const [historyRows, setHistoryRows] = useState<TelemetryResponse[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);

  const isConnected = hardwareState === 'CONNECTED';
  const isDc = reading.measurementType === 'DC';
  const unitSuffix = isDc ? 'DC' : 'AC';
  const sourceLabel = isConnected
    ? 'PHYSICAL'
    : streamMode === 'SIMULATION'
    ? 'SIMULATED'
    : 'STANDBY';

  const loadHistory = async () => {
    setHistoryLoading(true);
    try {
      const rows = await telemetryApi.listTelemetry({ limit: 40, order: 'desc' });
      setHistoryRows(rows.reverse());
    } catch {
      setHistoryRows([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, [lastBackendSyncTime]);

  const liveChartData = useMemo(() => {
    return oscilloscopeBuffer.map((pt, i) => ({
      t: `${pt.timeOffset}s`,
      idx: i,
      power: pt.power,
      voltage: pt.voltage,
    }));
  }, [oscilloscopeBuffer]);

  const historyChartData = useMemo(() => {
    return historyRows.map((r) => ({
      time: new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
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
  const lastUpdatedLabel = reading.lastUpdated
    ? new Date(reading.lastUpdated).toLocaleTimeString()
    : '--';

  const physicalCount = historyRows.filter((r) => r.source_type === 'PHYSICAL').length;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-[#4CD7F6] uppercase tracking-wider mb-1">
            <span>VOLTIX ENERGY PLATFORM</span>
            <span className="text-white/20">•</span>
            <span
              className={
                sourceLabel === 'PHYSICAL'
                  ? 'text-[#4EDEA3]'
                  : sourceLabel === 'SIMULATED'
                  ? 'text-[#FFB95F]'
                  : 'text-[#94A3B8]'
              }
            >
              {sourceLabel} SOURCE
            </span>
          </div>
          <h1 className="font-headline-lg text-2xl font-semibold text-[#F1F5F9] tracking-tight">
            System Overview
          </h1>
          <p className="text-sm text-[#94A3B8] mt-0.5">
            {isConnected
              ? `Live ${unitSuffix} telemetry from ${reading.deviceId} (${reading.sensorModel}).`
              : streamMode === 'SIMULATION'
              ? 'Simulation mode active. Simulated readings are isolated from physical hardware.'
              : 'Waiting for ESP32 + INA219 connection. Connect hardware or enable simulation to inspect telemetry.'}
          </p>
        </div>

        {/* Functional Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {!isConnected ? (
            <button
              type="button"
              onClick={() => void connectSerial(115200)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4CD7F6] text-[#0B1326] text-xs font-semibold hover:opacity-90 transition-opacity"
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
              <span>Disconnect Hardware</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setStreamMode(streamMode === 'SIMULATION' ? 'LIVE' : 'SIMULATION')}
            disabled={isConnected}
            title={isConnected ? 'Disconnect physical hardware first' : 'Toggle simulation mode'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#131B2E] hover:bg-[#171F33] text-[#F1F5F9] border border-white/10 text-xs font-medium disabled:opacity-40"
          >
            <Plug className="w-3.5 h-3.5 text-[#FFB95F]" />
            <span>{streamMode === 'SIMULATION' ? 'Stop Simulation' : 'Simulate'}</span>
          </button>

          <Link
            to="/live-monitoring"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#131B2E] hover:bg-[#171F33] text-[#F1F5F9] border border-white/10 text-xs font-medium"
          >
            <Activity className="w-3.5 h-3.5 text-[#4CD7F6]" />
            <span>Live Monitoring</span>
          </Link>

          <Link
            to="/alerts"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#131B2E] hover:bg-[#171F33] text-[#F1F5F9] border border-white/10 text-xs font-medium"
          >
            <Bell className="w-3.5 h-3.5 text-[#FFB95F]" />
            <span>Alerts</span>
          </Link>

          <button
            type="button"
            onClick={() => navigate('/reports')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#131B2E] hover:bg-[#171F33] text-[#F1F5F9] border border-white/10 text-xs font-medium"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#4EDEA3]" />
            <span>Generate Report</span>
          </button>
        </div>
      </div>

      {/* 6 Main Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* 1. Voltage */}
        <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-[#94A3B8]">Voltage ({unitSuffix})</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#171F33] text-[#4CD7F6] border border-white/5">
              {sourceLabel}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono text-[#F1F5F9]">
              {reading.voltage.toFixed(2)}
            </span>
            <span className="text-sm font-mono text-[#94A3B8]">V {unitSuffix}</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
            <span>{isDc ? 'Nominal 5V DC bus' : 'Nominal 230V AC RMS'}</span>
            <span className="font-mono flex items-center gap-1">
              <Clock className="w-3 h-3" /> {lastUpdatedLabel}
            </span>
          </div>
        </div>

        {/* 2. Current */}
        <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-[#94A3B8]">Current ({unitSuffix})</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#171F33] text-[#4EDEA3] border border-white/5">
              {sourceLabel}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono text-[#F1F5F9]">
              {reading.current.toFixed(3)}
            </span>
            <span className="text-sm font-mono text-[#94A3B8]">A {unitSuffix}</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
            <span>{(reading.current * 1000).toFixed(1)} mA instantaneous</span>
            <span className="font-mono flex items-center gap-1">
              <Clock className="w-3 h-3" /> {lastUpdatedLabel}
            </span>
          </div>
        </div>

        {/* 3. Active Power */}
        <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-[#94A3B8]">Active Power</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#171F33] text-[#FFB95F] border border-white/5">
              {sourceLabel}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono text-[#F1F5F9]">
              {reading.power.toFixed(3)}
            </span>
            <span className="text-sm font-mono text-[#94A3B8]">W</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
            <span>
              {powerDeltaPct !== null
                ? `${powerDeltaPct >= 0 ? '+' : ''}${powerDeltaPct}% vs 60s avg`
                : 'No baseline window yet'}
            </span>
            <span className="font-mono flex items-center gap-1">
              <Clock className="w-3 h-3" /> {lastUpdatedLabel}
            </span>
          </div>
        </div>

        {/* 4. Energy Consumption */}
        <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-[#94A3B8]">Energy Consumption</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#171F33] text-[#4CD7F6] border border-white/5">
              {sourceLabel}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono text-[#F1F5F9]">
              {reading.energyToday.toFixed(5)}
            </span>
            <span className="text-sm font-mono text-[#94A3B8]">kWh</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
            <span>{(reading.energyToday * 1000).toFixed(3)} Wh accumulated</span>
            <span className="font-mono flex items-center gap-1">
              <Clock className="w-3 h-3" /> {lastUpdatedLabel}
            </span>
          </div>
        </div>

        {/* 5. Estimated Energy Cost */}
        <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-[#94A3B8]">Estimated Cost</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#171F33] text-[#94A3B8] border border-white/5">
              ₹{tariffInrPerKwh}/kWh
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold font-mono text-[#F1F5F9]">
              ₹{estimatedCost.toFixed(4)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
            <span>Based on {sourceLabel.toLowerCase()} kWh</span>
            <span className="font-mono flex items-center gap-1">
              <Clock className="w-3 h-3" /> {lastUpdatedLabel}
            </span>
          </div>
        </div>

        {/* 6. Device Connection Status */}
        <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-[#94A3B8]">Device Connection</span>
            {isConnected ? (
              <Wifi className="w-4 h-4 text-[#4EDEA3]" />
            ) : hardwareState === 'CONNECTION_LOST' ? (
              <AlertTriangle className="w-4 h-4 text-[#FF6B6B]" />
            ) : (
              <WifiOff className="w-4 h-4 text-[#94A3B8]" />
            )}
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className={`text-xl font-bold font-mono ${
                isConnected
                  ? 'text-[#4EDEA3]'
                  : hardwareState === 'CONNECTION_LOST'
                  ? 'text-[#FF6B6B]'
                  : hardwareState === 'CONNECTING'
                  ? 'text-[#4CD7F6]'
                  : 'text-[#94A3B8]'
              }`}
            >
              {hardwareState}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
            <span className="font-mono truncate">{selectedDevice?.id}</span>
            <span className="font-mono">{hardwareTransport}</span>
          </div>
        </div>
      </div>

      {/* Charts Row 1: Live Power & Voltage/Current Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline-md text-base font-semibold text-[#F1F5F9]">
                Live Power Consumption (60s)
              </h2>
              <p className="text-xs text-[#94A3B8]">Real-time watts from active stream ({sourceLabel})</p>
            </div>
            <Zap className="w-4 h-4 text-[#4CD7F6]" />
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={liveChartData}>
                <defs>
                  <linearGradient id="powerGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4CD7F6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#4CD7F6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="t" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#171F33', borderColor: '#334155', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="power"
                  stroke="#4CD7F6"
                  fillOpacity={1}
                  fill="url(#powerGrad)"
                  name="Power (W)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Stored Backend History */}
        <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-headline-md text-base font-semibold text-[#F1F5F9]">
                Stored Telemetry History
              </h2>
              <p className="text-xs text-[#94A3B8]">
                {historyRows.length > 0
                  ? `${historyRows.length} stored readings (${physicalCount} physical)`
                  : 'No stored readings in database yet'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadHistory()}
              className="p-1.5 rounded-lg bg-[#171F33] text-[#94A3B8] hover:text-[#F1F5F9]"
              title="Refresh stored history"
            >
              <RefreshCw className={`w-4 h-4 ${historyLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
          {historyChartData.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={historyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#94A3B8" fontSize={10} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#171F33', borderColor: '#334155', fontSize: 12 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="power"
                    stroke="#4EDEA3"
                    fill="#4EDEA3"
                    fillOpacity={0.15}
                    name="Power (W)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 flex flex-col items-center justify-center text-center text-xs text-[#94A3B8] bg-[#0B1326]/50 rounded-xl border border-white/5 p-4">
              <Cpu className="w-6 h-6 text-[#4CD7F6] mb-2 opacity-70" />
              <div>No historical readings stored in the backend database yet.</div>
              <div className="mt-1 text-[11px]">
                Connect your ESP32 + INA219 or generate test telemetry for a virtual device to populate history.
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Device-Wise Consumption Distribution */}
      <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-headline-md text-base font-semibold text-[#F1F5F9]">
              Device-Wise Active Power Distribution
            </h2>
            <p className="text-xs text-[#94A3B8]">Current active Watts per registered node</p>
          </div>
          <Link to="/device-management" className="text-xs text-[#4CD7F6] hover:underline">
            Manage Devices
          </Link>
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={deviceDistributionData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
              <YAxis stroke="#94A3B8" fontSize={11} />
              <Tooltip
                contentStyle={{ backgroundColor: '#171F33', borderColor: '#334155', fontSize: 12 }}
              />
              <Bar dataKey="power" fill="#4CD7F6" radius={[6, 6, 0, 0]} name="Power (W)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
