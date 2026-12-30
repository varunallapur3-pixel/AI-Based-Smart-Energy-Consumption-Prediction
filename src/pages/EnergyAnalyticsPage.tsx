import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Download, RefreshCw } from 'lucide-react';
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
import { EmptyState, FriendlyErrorBanner } from '../components/common/StateViews';
import { MetricCard, PageHeader, SkeletonCard, StatusPill } from '../components/common/UiPrimitives';

type RangeKey = '1h' | '24h' | '7d' | '30d' | 'custom';
type SourceFilter = 'ALL' | BackendSourceType;

export const EnergyAnalyticsPage: React.FC = () => {
  const { devices, tariffInrPerKwh } = useTelemetry();
  const { showToast } = useToast();

  const [range, setRange] = useState<RangeKey>('7d');
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date(Date.now() - 24 * 3600 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [customEnd, setCustomEnd] = useState<string>(() => new Date().toISOString().slice(0, 16));
  const [deviceFilter, setDeviceFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('ALL');
  const [readings, setReadings] = useState<TelemetryResponse[]>([]);
  const [summary, setSummary] = useState<TelemetrySummaryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchAnalytics = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const now = new Date();
      let startTime: string;
      let endTime: string = now.toISOString();

      if (range === 'custom') {
        startTime = customStart ? new Date(customStart).toISOString() : new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
        endTime = customEnd ? new Date(customEnd).toISOString() : now.toISOString();
      } else {
        const hours = range === '1h' ? 1 : range === '24h' ? 24 : range === '7d' ? 24 * 7 : 24 * 30;
        startTime = new Date(now.getTime() - hours * 3600 * 1000).toISOString();
      }

      const params = {
        device_id: deviceFilter !== 'ALL' ? deviceFilter : undefined,
        source_type: sourceFilter !== 'ALL' ? sourceFilter : undefined,
        start_time: startTime,
        end_time: endTime,
      };

      const [rows, sum] = await Promise.all([
        telemetryApi.listTelemetry({ ...params, limit: 500, order: 'asc' }),
        telemetryApi.getSummary(params),
      ]);
      setReadings(rows);
      setSummary(sum);
    } catch (err: unknown) {
      setReadings([]);
      setSummary(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load analytics from backend.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAnalytics();
  }, [range, deviceFilter, sourceFilter, customStart, customEnd]);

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
      <PageHeader
        eyebrow="USAGE HISTORY"
        title="Energy Analytics"
        description="Explore your stored electricity usage, peak demand, and estimated cost."
        actions={
          <>
            <select
              aria-label="Date range"
              value={range}
              onChange={(e) => setRange(e.target.value as RangeKey)}
              className="px-3 py-2 rounded-xl bg-[#111C29] border border-white/10 text-xs font-mono text-[#F3F7F0]"
            >
              <option value="1h">Last Hour</option>
              <option value="24h">Last 24 Hours</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="custom">Custom Range</option>
            </select>

            <select
              aria-label="Filter by device"
              value={deviceFilter}
              onChange={(e) => setDeviceFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#111C29] border border-white/10 text-xs font-mono text-[#F3F7F0]"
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
              className="px-3 py-2 rounded-xl bg-[#111C29] border border-white/10 text-xs font-mono text-[#F3F7F0]"
            >
              <option value="ALL">All Sources</option>
              <option value="PHYSICAL">Physical Only</option>
              <option value="SIMULATED">Simulated Only</option>
            </select>

            <button
              type="button"
              onClick={() => void fetchAnalytics()}
              aria-label="Refresh analytics"
              className="p-2 rounded-xl bg-[#111C29] border border-white/10 text-[#8997A9] hover:text-[#F3F7F0]"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#B7F34A] text-[#080E18] text-xs font-semibold hover:opacity-90"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </>
        }
      />

      {range === 'custom' && (
        <div className="p-4 rounded-xl bg-[#111C29] border border-white/10 flex flex-wrap items-center gap-4 text-xs font-mono">
          <div className="flex items-center gap-2">
            <label htmlFor="custom-start" className="text-[#8997A9]">From:</label>
            <input
              id="custom-start"
              type="datetime-local"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[#080E18] border border-white/10 text-[#F3F7F0]"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="custom-end" className="text-[#8997A9]">To:</label>
            <input
              id="custom-end"
              type="datetime-local"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[#080E18] border border-white/10 text-[#F3F7F0]"
            />
          </div>
        </div>
      )}

      {hasMixedSources && (
        <div className="p-3.5 rounded-xl bg-[#FFB95F]/10 border border-[#FFB95F]/30 text-xs text-[#FFB95F]">
          Note: Combined view includes both <strong>PHYSICAL</strong> ({summary?.physical_readings}) and{' '}
          <strong>SIMULATED</strong> ({summary?.simulated_readings}) readings. Use the Source filter to isolate physical INA219 DC readings.
        </div>
      )}

      {errorMsg && (
        <FriendlyErrorBanner
          rawError={errorMsg}
          onRetry={() => void fetchAnalytics()}
          isRetrying={loading}
        />
      )}

      {/* Summary KPIs */}
      {loading && !summary ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonCard key={i} lines={2} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <MetricCard
            label="Total Energy"
            value={(summary?.total_energy_kwh ?? 0).toFixed(5)}
            unit="kWh"
            subtitle={`${summary?.total_readings ?? 0} samples`}
            accentColor="#B7F34A"
          />
          <MetricCard
            label="Peak Power"
            value={(summary?.peak_power_w ?? 0).toFixed(3)}
            unit="W"
            accentColor="#FFB95F"
          />
          <MetricCard
            label="Average Power"
            value={(summary?.avg_power_w ?? 0).toFixed(3)}
            unit="W"
            accentColor="#39D6C0"
          />
          <MetricCard
            label="Minimum Power"
            value={(summary?.min_power_w ?? 0).toFixed(3)}
            unit="W"
          />
          <MetricCard
            label="Estimated Cost"
            value={`₹${estimatedCost.toFixed(4)}`}
            subtitle={`@ ₹${tariffInrPerKwh}/kWh`}
            badge={<StatusPill label="TARIFF" tone="muted" />}
          />
        </div>
      )}

      {readings.length === 0 ? (
        <EmptyState
          title="No Stored Readings Found"
          description="No telemetry records match the selected date range, device, and source filters. Connect your ESP32 + INA219 or generate test telemetry in Device Management."
          actionLabel="Refresh"
          onAction={() => void fetchAnalytics()}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-2xl voltix-glass space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-headline-md text-base font-semibold text-[#F3F7F0]">
                Power Consumption Trend (W)
              </h2>
              <BarChart3 className="w-4 h-4 text-[#B7F34A]" />
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#8997A9" fontSize={10} />
                  <YAxis stroke="#8997A9" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#192638', borderColor: '#334155', fontSize: 12 }} />
                  <Area type="monotone" dataKey="power" stroke="#B7F34A" fill="#B7F34A" fillOpacity={0.15} name="Power (W)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-5 rounded-2xl voltix-glass space-y-3">
            <h2 className="font-headline-md text-base font-semibold text-[#F3F7F0]">
              Device-Wise Average Power (W)
            </h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deviceBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="device" stroke="#8997A9" fontSize={11} />
                  <YAxis stroke="#8997A9" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#192638', borderColor: '#334155', fontSize: 12 }} />
                  <Bar dataKey="avgPower" fill="#39D6C0" radius={[6, 6, 0, 0]} name="Avg Power (W)" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
