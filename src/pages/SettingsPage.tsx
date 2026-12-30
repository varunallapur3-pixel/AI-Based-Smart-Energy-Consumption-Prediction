import React, { useEffect, useState } from 'react';
import { RefreshCw, Save, Server, ShieldCheck, Cpu, Zap } from 'lucide-react';
import { useTelemetry } from '../contexts/TelemetryContext';
import { useToast } from '../contexts/ToastContext';
import { checkHealth, HealthCheckResult } from '../services/api';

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
      <div>
        <div className="text-xs font-mono uppercase tracking-wider text-[#4CD7F6]">
          PLATFORM CONFIGURATION
        </div>
        <h1 className="font-headline-lg text-2xl font-semibold text-[#F1F5F9] mt-1">
          Settings
        </h1>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Hardware */}
        <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F1F5F9]">
            <Cpu className="w-4 h-4 text-[#4CD7F6]" />
            <span>Hardware & Gateway Connection</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-mono text-[#94A3B8] block">ESP32 WebSocket URL</label>
              <input
                type="text"
                value={wsUrl}
                onChange={(e) => setWsUrl(e.target.value)}
                placeholder="ws://192.168.1.50:81"
                className="w-full px-3 py-2 rounded-xl bg-[#0B1326] border border-white/10 font-mono text-[#F1F5F9]"
              />
            </div>
            <div className="space-y-1">
              <label className="font-mono text-[#94A3B8] block">Sensor Type</label>
              <select
                value={sensorType}
                onChange={(e) => setSensorType(e.target.value as 'INA219' | 'PZEM-004T')}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1326] border border-white/10 font-mono text-[#F1F5F9]"
              >
                <option value="INA219">INA219 (5V DC I2C Prototype)</option>
                <option value="PZEM-004T">PZEM-004T (AC Meter)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-mono text-[#94A3B8] block">Telemetry Interval (ms)</label>
              <input
                type="number"
                min={250}
                max={60000}
                value={intervalMs}
                onChange={(e) => setIntervalMs(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1326] border border-white/10 font-mono text-[#F1F5F9]"
              />
            </div>
            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() => void connectHardware(wsUrl)}
                className="px-4 py-2 rounded-xl bg-[#4CD7F6] text-[#0B1326] font-semibold"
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
        <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F1F5F9]">
            <Zap className="w-4 h-4 text-[#FFB95F]" />
            <span>Energy & Tariff</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-mono text-[#94A3B8] block">Electricity Tariff (₹ / kWh)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={tariff}
                onChange={(e) => setTariff(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1326] border border-white/10 font-mono text-[#F1F5F9]"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4EDEA3] text-[#0B1326] text-xs font-semibold"
          >
            <Save className="w-4 h-4" />
            <span>Save Preferences</span>
          </button>
        </div>
      </form>

      {/* System Status */}
      <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F1F5F9]">
            <Server className="w-4 h-4 text-[#4EDEA3]" />
            <span>System & Backend Health</span>
          </div>
          <button
            type="button"
            onClick={() => void checkSystemHealth()}
            className="p-1.5 rounded-lg bg-[#171F33] text-[#94A3B8] hover:text-[#F1F5F9]"
          >
            <RefreshCw className={`w-4 h-4 ${checkingHealth ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {health ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div className="p-3 rounded-xl bg-[#0B1326] border border-white/5">
              <div className="text-[#94A3B8]">API STATUS</div>
              <div className="text-[#4EDEA3] font-semibold mt-1 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> {health.status.toUpperCase()}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#0B1326] border border-white/5">
              <div className="text-[#94A3B8]">DATABASE</div>
              <div className="text-[#F1F5F9] font-semibold mt-1">
                {health.databaseConnectivity.toUpperCase()}
                {health.databaseLatencyMs !== null ? ` (${health.databaseLatencyMs} ms)` : ''}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#0B1326] border border-white/5">
              <div className="text-[#94A3B8]">FIRMWARE</div>
              <div className="text-[#4CD7F6] font-semibold mt-1">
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
