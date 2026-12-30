import React, { useEffect, useState } from 'react';
import { Download, FileJson, Printer, RefreshCw } from 'lucide-react';
import { useTelemetry } from '../contexts/TelemetryContext';
import { useToast } from '../contexts/ToastContext';
import { telemetryApi, TelemetryResponse, TelemetrySummaryResponse } from '../services/api';

export const ReportsPage: React.FC = () => {
  const { devices, tariffInrPerKwh } = useTelemetry();
  const { showToast } = useToast();

  const [selectedDevice, setSelectedDevice] = useState<string>('ALL');
  const [range, setRange] = useState<'24h' | '7d' | '30d'>('7d');
  const [rows, setRows] = useState<TelemetryResponse[]>([]);
  const [summary, setSummary] = useState<TelemetrySummaryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const loadReport = async () => {
    setLoading(true);
    try {
      const now = new Date();
      const hours = range === '24h' ? 24 : range === '7d' ? 24 * 7 : 24 * 30;
      const start = new Date(now.getTime() - hours * 3600 * 1000).toISOString();
      const params = {
        device_id: selectedDevice !== 'ALL' ? selectedDevice : undefined,
        start_time: start,
        end_time: now.toISOString(),
      };
      const [list, sum] = await Promise.all([
        telemetryApi.listTelemetry({ ...params, limit: 250, order: 'desc' }),
        telemetryApi.getSummary(params),
      ]);
      setRows(list);
      setSummary(sum);
    } catch {
      setRows([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReport();
  }, [selectedDevice, range]);

  const estimatedCost = summary ? +(summary.total_energy_kwh * tariffInrPerKwh).toFixed(4) : 0;

  const exportCsv = () => {
    if (rows.length === 0) {
      showToast('No telemetry records available to export.', 'warning', 'warning');
      return;
    }
    const header = 'ID,Timestamp,Device_ID,Source_Type,Measurement_Type,Sensor_Model,Voltage_V,Current_A,Power_W,Energy_kWh';
    const body = rows.map((r) =>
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
      ].join(',')
    );
    const blob = new Blob([[header, ...body].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voltix_report_${range}_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV report downloaded', 'download', 'success');
  };

  const exportJson = () => {
    const payload = {
      generated_at: new Date().toISOString(),
      range,
      device_filter: selectedDevice,
      tariff_inr_per_kwh: tariffInrPerKwh,
      estimated_cost_inr: estimatedCost,
      summary,
      readings: rows,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voltix_report_${range}_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('JSON report downloaded', 'download', 'success');
  };

  return (
    <div className="max-w-7xl mx-auto w-full px-4 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono uppercase tracking-wider text-[#4CD7F6]">
            AUDIT & EXPORT // SOURCE-VERIFIED LOGS
          </div>
          <h1 className="font-headline-lg text-2xl font-semibold text-[#F1F5F9] mt-1">
            Energy Reports
          </h1>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Every row preserves its PHYSICAL or SIMULATED classification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Report range"
            value={range}
            onChange={(e) => setRange(e.target.value as '24h' | '7d' | '30d')}
            className="px-3 py-2 rounded-xl bg-[#131B2E] border border-white/10 text-xs font-mono text-[#F1F5F9]"
          >
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>

          <select
            aria-label="Report device"
            value={selectedDevice}
            onChange={(e) => setSelectedDevice(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#131B2E] border border-white/10 text-xs font-mono text-[#F1F5F9]"
          >
            <option value="ALL">All Devices</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.id}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadReport()}
            className="p-2 rounded-xl bg-[#131B2E] border border-white/10 text-[#94A3B8] hover:text-[#F1F5F9]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#4CD7F6] text-[#0B1326] text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#131B2E] border border-white/10 text-xs text-[#F1F5F9]"
          >
            <FileJson className="w-3.5 h-3.5 text-[#4EDEA3]" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#131B2E] border border-white/10 text-xs text-[#F1F5F9]"
          >
            <Printer className="w-3.5 h-3.5 text-[#FFB95F]" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-[#131B2E] border border-white/5">
          <div className="text-xs font-mono text-[#94A3B8]">TOTAL SAMPLES</div>
          <div className="text-xl font-bold font-mono text-[#F1F5F9] mt-1">
            {summary?.total_readings ?? 0}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">
            {summary?.physical_readings ?? 0} physical • {summary?.simulated_readings ?? 0} simulated
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-[#131B2E] border border-white/5">
          <div className="text-xs font-mono text-[#94A3B8]">ENERGY CONSUMED</div>
          <div className="text-xl font-bold font-mono text-[#4CD7F6] mt-1">
            {(summary?.total_energy_kwh ?? 0).toFixed(5)} kWh
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-[#131B2E] border border-white/5">
          <div className="text-xs font-mono text-[#94A3B8]">PEAK POWER</div>
          <div className="text-xl font-bold font-mono text-[#FFB95F] mt-1">
            {(summary?.peak_power_w ?? 0).toFixed(3)} W
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-[#131B2E] border border-white/5">
          <div className="text-xs font-mono text-[#94A3B8]">ESTIMATED COST</div>
          <div className="text-xl font-bold font-mono text-[#4EDEA3] mt-1">
            ₹{estimatedCost.toFixed(4)}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-[#131B2E] border border-white/5 overflow-x-auto">
        <table className="w-full text-left text-xs font-mono">
          <thead className="bg-[#171F33] text-[#94A3B8] uppercase">
            <tr>
              <th className="py-3 px-4">Timestamp</th>
              <th className="py-3 px-4">Device</th>
              <th className="py-3 px-4">Source</th>
              <th className="py-3 px-4">Type</th>
              <th className="py-3 px-4">Voltage (V)</th>
              <th className="py-3 px-4">Current (A)</th>
              <th className="py-3 px-4">Power (W)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[#94A3B8]">
                  No stored readings found for this report window.
                </td>
              </tr>
            ) : (
              rows.slice(0, 50).map((r) => (
                <tr key={r.id} className="hover:bg-[#171F33]/50">
                  <td className="py-2.5 px-4 text-[#94A3B8]">{new Date(r.timestamp).toLocaleString()}</td>
                  <td className="py-2.5 px-4 text-[#F1F5F9]">{r.device_id}</td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        r.source_type === 'PHYSICAL'
                          ? 'bg-[#4EDEA3]/15 text-[#4EDEA3]'
                          : 'bg-[#FFB95F]/15 text-[#FFB95F]'
                      }`}
                    >
                      {r.source_type}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-[#4CD7F6]">{r.measurement_type || 'DC'}</td>
                  <td className="py-2.5 px-4 text-[#F1F5F9]">{r.voltage_v.toFixed(2)}</td>
                  <td className="py-2.5 px-4 text-[#F1F5F9]">{r.current_a.toFixed(3)}</td>
                  <td className="py-2.5 px-4 text-[#4CD7F6] font-semibold">{r.power_w.toFixed(3)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
