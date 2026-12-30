import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Download, RefreshCw, Database } from 'lucide-react';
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
import { useToast } from '../contexts/ToastContext';
import { telemetryApi, TelemetryResponse, TelemetrySummaryResponse, BackendSourceType } from '../services/api';

type RangeKey = '24h' | '7d' | '30d';
type SourceFilter = 'ALL' | BackendSourceType;

export const EnergyAnalyticsPage: React.FC = () => {
  const { devices, tariffInrPerKwh } = useTelemetry();
  const { showToast } = useToast();

  const [range, setRange] = useState<RangeKey>('7d');
  const [deviceFilter, setDeviceFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('ALL');
  const [readings, setReadings] = useState<TelemetryResponse[]>([]);
  const [summary, setSummary] = useState<TelemetrySummaryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const now = new Date();
      const hours = range === '24h' ? 24 : range === '7d' ? 24 * 7 : 24 * 30;
      const startTime = new Date(now.getTime() - hours * 3600 * 1000).toISOString();

      const params = {
        device_id: deviceFilter !== 'ALL' ? deviceFilter : undefined,
        source_type: sourceFilter !== 'ALL' ? sourceFilter : undefined,
        start_time: startTime,
        end_time: now.toISOString(),
      };

      const [rows, sum] = await Promise.all([
        telemetryApi.listTelemetry({ ...params, limit: 500, order: 'asc' }),
        telemetryApi.getSummary(params),
      ]);
      setReadings(rows);
      setSummary(sum);
    } catch {
      setReadings([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAnalytics();
  }, [range, deviceFilter, sourceFilter]);

  const chartData = useMemo(() => {
    return readings.map((r) => ({
      time: new Date(r.timestamp).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      power: r.power_w,
      voltage: r.voltage_v,
      current: r.current_a,
      source: r.source_type,
      domain: r.measurement_type || 'DC',
    }));
  }, [readings]);

  const deviceBreakdown = useMemo(() => {
    const map = new Map<string, { device: string; avgPower: number; count: number; source: string }>();
    for (const r of readings) {
      const cur = map.get(r.device_id) || { device: r.device_id, avgPower: 0, count: 0, source: r.source_type };
      cur.avgPower += r.power_w;
      cur.count += 1;
      map.set(r.device_id, cur);
    }
    return Array.from(map.values()).map((item) => ({
      device: item.device,
      avgPower: +(item.avgPower / item.count).toFixed(3),
      samples: item.count,
      source: item.source,
    }));
  }, [readings]);

  const hasMixedSources =
    (summary?.physical_readings ?? 0) > 0 && (summary?.simulated_readings ?? 0) > 0;

  const handleExportCsv = () => {
    if (readings.length === 0) {
      showToast('No stored readings to export for the selected filters.', 'warning', 'warning');
      return;
    }
    const header = 'ID,Timestamp,Device_ID,Source_Type,Measurement_Type,Sensor_Model,Voltage_V,Current_A,Power_W,Energy_kWh,RSSI_dBm';
    const lines = readings.map((r) =>
      [
        r.id,
        r.timestamp,
        r.device_id,
        r.source_type,
        r.measurement_type || '',
        r.sensor_model || '',
        r.voltage_v,
        r.current_a,
        r.power_w,
        r.energy_kwh ?? '',
        r.rssi_dbm ?? '',
      ].join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voltix_analytics_${range}_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${readings.length} stored telemetry rows`, 'download', 'success');
  };

  const estimatedCost = summary ? +(summary.total_energy_kwh * tariffInrPerKwh).toFixed(4) : 0;

  return (
    <div className="max-w-7xl mx-auto w-full px-4 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono uppercase tracking-wider text-[#4CD7F6]">
            HISTORICAL TELEMETRY // DATABASE ANALYTICS
          </div>
          <h1 className="font-headline-lg text-2xl font-semibold text-[#F1F5F9] mt-1">
            Energy Analytics
          </h1>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            All metrics below are computed strictly from persisted database readings.
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Date range"
            value={range}
            onChange={(e) => setRange(e.target.value as RangeKey)}
            className="px-3 py-2 rounded-xl bg-[#131B2E] border border-white/10 text-xs font-mono text-[#F1F5F9]"
          >
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>

          <select
            aria-label="Filter by device"
            value={deviceFilter}
            onChange={(e) => setDeviceFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#131B2E] border border-white/10 text-xs font-mono text-[#F1F5F9]"
          >
            <option value="ALL">All Devices</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.id}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
            className="px-3 py-2 rounded-xl bg-[#131B2E] border border-white/10 text-xs font-mono text-[#F1F5F9]"
          >
            <option value="ALL">All Sources</option>
            <option value="PHYSICAL">Physical Only</option>
            <option value="SIMULATED">Simulated Only</option>
          </select>

          <button
            type="button"
            onClick={() => void fetchAnalytics()}
            className="p-2 rounded-xl bg-[#131B2E] border border-white/10 text-[#94A3B8] hover:text-[#F1F5F9]"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4CD7F6] text-[#0B1326] text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {hasMixedSources && (
        <div className="p-3 rounded-xl bg-[#FFB95F]/10 border border-[#FFB95F]/30 text-xs text-[#FFB95F]">
          Note: Combined view includes both <strong>PHYSICAL</strong> ({summary?.physical_readings}) and{' '}
          <strong>SIMULATED</strong> ({summary?.simulated_readings}) readings. Use the Source filter above to isolate physical INA219 DC readings.
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-4 rounded-2xl bg-[#131B2E] border border-white/5">
          <div className="text-xs font-mono text-[#94A3B8]">TOTAL ENERGY</div>
          <div className="text-xl font-bold font-mono text-[#4CD7F6] mt-1">
            {(summary?.total_energy_kwh ?? 0).toFixed(5)} kWh
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-1">{summary?.total_readings ?? 0} samples</div>
        </div>
        <div className="p-4 rounded-2xl bg-[#131B2E] border border-white/5">
          <div className="text-xs font-mono text-[#94A3B8]">PEAK POWER</div>
          <div className="text-xl font-bold font-mono text-[#FFB95F] mt-1">
            {(summary?.peak_power_w ?? 0).toFixed(3)} W
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-[#131B2E] border border-white/5">
          <div className="text-xs font-mono text-[#94A3B8]">AVERAGE POWER</div>
          <div className="text-xl font-bold font-mono text-[#4EDEA3] mt-1">
            {(summary?.avg_power_w ?? 0).toFixed(3)} W
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-[#131B2E] border border-white/5">
          <div className="text-xs font-mono text-[#94A3B8]">MINIMUM POWER</div>
          <div className="text-xl font-bold font-mono text-[#F1F5F9] mt-1">
            {(summary?.min_power_w ?? 0).toFixed(3)} W
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-[#131B2E] border border-white/5">
          <div className="text-xs font-mono text-[#94A3B8]">ESTIMATED COST</div>
          <div className="text-xl font-bold font-mono text-[#F1F5F9] mt-1">
            ₹{estimatedCost.toFixed(4)}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-1">@ ₹{tariffInrPerKwh}/kWh</div>
        </div>
      </div>

      {readings.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#131B2E] border border-white/5 text-center space-y-2">
          <Database className="w-8 h-8 text-[#4CD7F6] mx-auto opacity-70" />
          <div className="text-sm font-semibold text-[#F1F5F9]">No Stored Readings Found</div>
          <p className="text-xs text-[#94A3B8] max-w-md mx-auto">
            No telemetry records match the selected date range, device, and source filters. Connect your ESP32 + INA219 or generate test telemetry in Device Management.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-base font-semibold text-[#F1F5F9]">
                Power Consumption Trend (W)
              </h2>
              <BarChart3 className="w-4 h-4 text-[#4CD7F6]" />
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#94A3B8" fontSize={10} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#171F33', borderColor: '#334155', fontSize: 12 }} />
                  <Area type="monotone" dataKey="power" stroke="#4CD7F6" fill="#4CD7F6" fillOpacity={0.15} name="Power (W)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-3">
            <h2 className="font-headline-md text-base font-semibold text-[#F1F5F9]">
              Device-Wise Average Power (W)
            </h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deviceBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="device" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#171F33', borderColor: '#334155', fontSize: 12 }} />
                  <Bar dataKey="avgPower" fill="#4EDEA3" radius={[6, 6, 0, 0]} name="Avg Power (W)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
