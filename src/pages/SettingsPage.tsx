import React, { useEffect, useState } from 'react';
import { RefreshCw, Save, Server, ShieldCheck, Cpu, Zap } from 'lucide-react';
import { useTelemetry } from '../contexts/TelemetryContext';
import { useToast } from '../contexts/ToastContext';
import { checkHealth, HealthCheckResult } from '../services/api';
import { PageHeader, StatusPill } from '../components/common/UiPrimitives';

export const SettingsPage: React.FC = () => {
  const {
    hardwareEndpoint,
    hardwareState,
    connectHardware,
    disconnectHardware,
    tariffInrPerKwh,
    setTariffInrPerKwh,
    handshakeInfo,
  } = useTelemetry();
  const { showToast } = useToast();

  const [wsUrl, setWsUrl] = useState(hardwareEndpoint || 'ws://192.168.1.50:81');
  const [tariff, setTariff] = useState(tariffInrPerKwh);
  const [sensorType, setSensorType] = useState<'INA219' | 'PZEM-004T'>('INA219');
  const [intervalMs, setIntervalMs] = useState<number>(1000);
  const [health, setHealth] = useState<HealthCheckResult | null>(null);
  const [healthErr, setHealthErr] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState<boolean>(false);

  const checkSystemHealth = async () => {
    setCheckingHealth(true);
    setHealthErr(null);
    const res = await checkHealth();
    if (res.isBackendReachable) {
      setHealth(res);
    } else {
      setHealth(null);
      setHealthErr(res.errorMessage || 'Backend unreachable');
    }
    setCheckingHealth(false);
  };

  useEffect(() => {
    void checkSystemHealth();
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setTariffInrPerKwh(tariff);
    showToast('Settings saved', 'check_circle', 'success');
  };

  return (
    <div className="max-w-5xl mx-auto w-full px-4 lg:px-8 py-6 space-y-6">
      <PageHeader
        eyebrow="PLATFORM CONFIGURATION"
        title="Settings"
        description="Configure hardware gateway connection, electricity tariff, and inspect read-only backend & firmware health."
      />

      <form onSubmit={handleSave} className="space-y-6">
        {/* Hardware */}
        <div className="p-5 rounded-2xl voltix-glass space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F7F0]">
            <Cpu className="w-4 h-4 text-[#B7F34A]" />
            <span>Hardware & Gateway Connection</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-mono text-[#8997A9] block">ESP32 WebSocket URL</label>
              <input
                type="text"
                value={wsUrl}
                onChange={(e) => setWsUrl(e.target.value)}
                placeholder="ws://192.168.1.50:81"
                className="w-full px-3 py-2 rounded-xl bg-[#080E18] border border-white/10 font-mono text-[#F3F7F0]"
              />
            </div>
            <div className="space-y-1">
              <label className="font-mono text-[#8997A9] block">Sensor Type</label>
              <select
                value={sensorType}
                onChange={(e) => setSensorType(e.target.value as 'INA219' | 'PZEM-004T')}
                className="w-full px-3 py-2 rounded-xl bg-[#080E18] border border-white/10 font-mono text-[#F3F7F0]"
              >
                <option value="INA219">INA219 (5V DC I2C Prototype)</option>
                <option value="PZEM-004T">PZEM-004T (AC Meter)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-mono text-[#8997A9] block">Telemetry Interval (ms)</label>
              <input
                type="number"
                min={250}
                max={60000}
                value={intervalMs}
                onChange={(e) => setIntervalMs(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#080E18] border border-white/10 font-mono text-[#F3F7F0]"
              />
            </div>
            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() => void connectHardware(wsUrl)}
                className="px-4 py-2 rounded-xl bg-[#B7F34A] text-[#080E18] font-semibold"
              >
                Test & Connect
              </button>
              {hardwareState === 'CONNECTED' && (
                <button
                  type="button"
                  onClick={disconnectHardware}
                  className="px-4 py-2 rounded-xl bg-[#FF6B6B]/15 text-[#FF6B6B] border border-[#FF6B6B]/30 font-semibold"
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Energy */}
        <div className="p-5 rounded-2xl voltix-glass space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F7F0]">
            <Zap className="w-4 h-4 text-[#FFB95F]" />
            <span>Energy & Tariff</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-mono text-[#8997A9] block">Electricity Tariff (₹ / kWh)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={tariff}
                onChange={(e) => setTariff(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#080E18] border border-white/10 font-mono text-[#F3F7F0]"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#39D6C0] text-[#080E18] text-xs font-semibold"
          >
            <Save className="w-4 h-4" />
            <span>Save Preferences</span>
          </button>
        </div>
      </form>

      {/* System Status (Read-Only) */}
      <div className="p-5 rounded-2xl voltix-glass space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F7F0]">
            <Server className="w-4 h-4 text-[#39D6C0]" />
            <span>System & Backend Health</span>
            <StatusPill label="READ-ONLY" tone="muted" />
          </div>
          <button
            type="button"
            onClick={() => void checkSystemHealth()}
            className="p-1.5 rounded-lg bg-[#192638] text-[#8997A9] hover:text-[#F3F7F0]"
          >
            <RefreshCw className={`w-4 h-4 ${checkingHealth ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {health ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div className="p-3 rounded-xl bg-[#080E18] border border-white/5">
              <div className="text-[#8997A9]">API STATUS</div>
              <div className="text-[#39D6C0] font-semibold mt-1 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> {health.status.toUpperCase()}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#080E18] border border-white/5">
              <div className="text-[#8997A9]">DATABASE</div>
              <div className="text-[#F3F7F0] font-semibold mt-1">
                {health.databaseConnectivity.toUpperCase()}
                {health.databaseLatencyMs !== null ? ` (${health.databaseLatencyMs} ms)` : ''}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#080E18] border border-white/5">
              <div className="text-[#8997A9]">FIRMWARE</div>
              <div className="text-[#B7F34A] font-semibold mt-1">
                {handshakeInfo?.firmwareVersion || 'Not connected'}
              </div>
            </div>
          </div>
        ) : (
          <div className="text-xs text-[#FF6B6B] font-mono">
            {healthErr || 'Unable to reach FastAPI backend.'}
          </div>
        )}
      </div>
    </div>
  );
};
