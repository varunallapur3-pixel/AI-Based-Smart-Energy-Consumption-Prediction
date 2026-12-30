import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  Info,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
  Usb,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useTelemetry } from '../contexts/TelemetryContext';
import { useToast } from '../contexts/ToastContext';
import { Oscilloscope } from '../components/telemetry/Oscilloscope';
import { TelemetryTable } from '../components/telemetry/TelemetryTable';
import { StatusPill } from '../components/common/UiPrimitives';

interface ConnectionEvent {
  id: string;
  timestamp: string;
  state: string;
  detail: string;
}

export const LiveMonitoringPage: React.FC = () => {
  const {
    devices,
    selectedDeviceId,
    selectedDevice,
    setSelectedDeviceId,
    hardwareState,
    hardwareTransport,
    hardwareEndpoint,
    handshakeInfo,
    hardwareError,
    lastBackendSyncTime,
    backendSyncWarning,
    streamMode,
    setStreamMode,
    isStreaming,
    toggleStreaming,
    clearBuffer,
    connectHardware,
    connectSerial,
    disconnectHardware,
    reading,
    heartbeatSecAgo,
    zeroCalibrate,
    packets,
    isSerialSupported,
  } = useTelemetry();

  const { showToast } = useToast();
  const [wsInput, setWsInput] = useState(hardwareEndpoint || 'ws://192.168.1.50:81');
  const [calibrating, setCalibrating] = useState(false);
  const [events, setEvents] = useState<ConnectionEvent[]>([]);

  const isConnected = hardwareState === 'CONNECTED';
  const isConnecting = hardwareState === 'CONNECTING';
  const isLost = hardwareState === 'CONNECTION_LOST';
  const isDc = reading.measurementType === 'DC';
  const isStale = isConnected && heartbeatSecAgo > 10;

  const esp32Reachable = isConnected || isConnecting;
  const sensorDetected = Boolean(handshakeInfo?.sensorDetected || (isConnected && !reading.isSimulated));
  const freshTelemetry = isConnected && heartbeatSecAgo <= 10;
  const backendSynced = Boolean(lastBackendSyncTime && !backendSyncWarning);

  useEffect(() => {
    setEvents((prev) => [
      {
        id: `ev_${Date.now()}_${Math.random()}`,
        timestamp: new Date().toLocaleTimeString(),
        state: hardwareState,
        detail: `Transport: ${hardwareTransport}${handshakeInfo ? ` • ${handshakeInfo.deviceId} (${handshakeInfo.sensorModel})` : ''}`,
      },
      ...prev.slice(0, 9),
    ]);
  }, [hardwareState, hardwareTransport, handshakeInfo]);

  const handleConnectWs = async (e: React.FormEvent) => {
    e.preventDefault();
    await connectHardware(wsInput);
  };

  const handleZeroCalibrate = async () => {
    setCalibrating(true);
    await zeroCalibrate(selectedDevice?.id);
    setCalibrating(false);
  };

  const handleExportJson = () => {
    const payload = {
      device_id: reading.deviceId || selectedDevice?.id,
      sensor_model: reading.sensorModel,
      measurement_type: reading.measurementType,
      source_type: isConnected ? 'PHYSICAL' : reading.isSimulated ? 'SIMULATED' : 'STANDBY',
      hardware_state: hardwareState,
      timestamp: new Date().toISOString(),
      telemetry: reading,
      recent_packets: packets.slice(0, 10),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voltix_live_${reading.deviceId}_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Live telemetry snapshot exported as JSON', 'download', 'success');
  };

  return (
    <div className="max-w-7xl mx-auto w-full px-4 lg:px-8 py-6 space-y-6">
      {/* Top Status & Connection Controls */}
      <div className="p-5 rounded-2xl voltix-glass flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill
              label={hardwareState}
              tone={isConnected ? 'nominal' : isLost ? 'critical' : isConnecting ? 'cyan' : 'muted'}
              icon={isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            />
            <StatusPill
              label={isConnected ? 'PHYSICAL' : streamMode === 'SIMULATION' ? 'SIMULATED' : 'STANDBY'}
              tone={isConnected ? 'nominal' : streamMode === 'SIMULATION' ? 'warning' : 'muted'}
              dot
            />
            <StatusPill label={`${reading.sensorModel} (${reading.measurementType})`} tone="cyan" />
          </div>

          <h1 className="font-headline-lg text-2xl font-semibold text-[#F3F7F0]">
            Live Hardware Monitoring
          </h1>
          <p className="text-xs text-[#8997A9] font-mono">
            Device: <span className="text-[#F3F7F0]">{reading.deviceId || selectedDevice?.id}</span> •
            Seq: <span className="text-[#F3F7F0]">#{reading.sequenceId ?? 0}</span> •
            Last packet: <span className="text-[#F3F7F0]">{isConnected ? `${heartbeatSecAgo}s ago` : 'N/A'}</span>
          </p>
        </div>

        {/* Connection Form & Controls */}
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
          <form onSubmit={(e) => void handleConnectWs(e)} className="flex items-center gap-2">
            <input
              type="text"
              value={wsInput}
              onChange={(e) => setWsInput(e.target.value)}
              placeholder="ws://192.168.1.50:81"
              aria-label="ESP32 WebSocket URL"
              className="px-3 py-2 rounded-xl bg-[#080E18] border border-white/10 text-xs font-mono text-[#F3F7F0] w-48 sm:w-56"
            />
            <button
              type="submit"
              disabled={isConnecting}
              className="px-3.5 py-2 rounded-xl bg-[#B7F34A] text-[#080E18] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              {isConnecting ? 'Connecting...' : 'Connect WS'}
            </button>
          </form>

          {isSerialSupported && !isConnected && (
            <button
              type="button"
              onClick={() => void connectSerial(115200)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#192638] hover:bg-[#22324d] text-[#39D6C0] border border-[#39D6C0]/30 text-xs font-semibold"
            >
              <Usb className="w-3.5 h-3.5" />
              <span>USB Serial</span>
            </button>
          )}

          {isConnected && (
            <button
              type="button"
              onClick={disconnectHardware}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#FF6B6B]/15 text-[#FF6B6B] border border-[#FF6B6B]/30 text-xs font-semibold"
            >
              <span>Disconnect</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Stage Pipeline Verification Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl voltix-glass flex items-center justify-between">
          <div>
            <div className="text-[11px] font-mono text-[#8997A9]">1. ESP32 REACHABLE</div>
            <div className="text-xs font-semibold text-[#F3F7F0] mt-0.5">
              {esp32Reachable ? `Via ${hardwareTransport}` : 'Not Connected'}
            </div>
          </div>
          {esp32Reachable ? (
            <CheckCircle2 className="w-4 h-4 text-[#39D6C0]" />
          ) : (
            <WifiOff className="w-4 h-4 text-[#8997A9]" />
          )}
        </div>

        <div className="p-3.5 rounded-xl voltix-glass flex items-center justify-between">
          <div>
            <div className="text-[11px] font-mono text-[#8997A9]">2. SENSOR DETECTED</div>
            <div className="text-xs font-semibold text-[#F3F7F0] mt-0.5">
              {sensorDetected ? `${reading.sensorModel} (I2C)` : hardwareError?.code === 'SENSOR_NOT_DETECTED' ? 'Not Found' : 'Pending'}
            </div>
          </div>
          {sensorDetected ? (
            <CheckCircle2 className="w-4 h-4 text-[#39D6C0]" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-[#FFB95F]" />
          )}
        </div>

        <div className="p-3.5 rounded-xl voltix-glass flex items-center justify-between">
          <div>
            <div className="text-[11px] font-mono text-[#8997A9]">3. FRESH TELEMETRY</div>
            <div className="text-xs font-semibold text-[#F3F7F0] mt-0.5">
              {freshTelemetry ? `Active (${heartbeatSecAgo}s)` : isConnected ? 'Stale (>10s)' : 'Waiting'}
            </div>
          </div>
          {freshTelemetry ? (
            <CheckCircle2 className="w-4 h-4 text-[#39D6C0]" />
          ) : (
            <Activity className="w-4 h-4 text-[#8997A9]" />
          )}
        </div>

        <div className="p-3.5 rounded-xl voltix-glass flex items-center justify-between">
          <div>
            <div className="text-[11px] font-mono text-[#8997A9]">4. BACKEND SYNC</div>
            <div className="text-xs font-semibold text-[#F3F7F0] mt-0.5">
              {backendSynced
                ? new Date(lastBackendSyncTime!).toLocaleTimeString()
                : backendSyncWarning
                ? 'Sync Error'
                : 'Not Synced'}
            </div>
          </div>
          {backendSynced ? (
            <CheckCircle2 className="w-4 h-4 text-[#39D6C0]" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-[#8997A9]" />
          )}
        </div>
      </div>

      {/* Warnings */}
      {(isStale || isLost || hardwareError || backendSyncWarning) && (
        <div className="space-y-2">
          {(isStale || isLost) && (
            <div className="p-3.5 rounded-xl bg-[#FFB95F]/10 border border-[#FFB95F]/30 text-xs text-[#FFB95F] flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {isLost
                  ? 'Connection lost to ESP32. Attempting automatic reconnection with exponential backoff...'
                  : `Stale telemetry warning: No new packet received for ${heartbeatSecAgo}s.`}
              </span>
            </div>
          )}
          {hardwareError && (
            <div className="p-3.5 rounded-xl bg-[#FF6B6B]/10 border border-[#FF6B6B]/30 text-xs text-[#FF6B6B] flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                <strong>{hardwareError.code}:</strong> {hardwareError.message}
              </span>
            </div>
          )}
          {backendSyncWarning && (
            <div className="p-3 rounded-xl bg-[#192638] border border-white/10 text-xs text-[#8997A9]">
              Backend persistence notice: {backendSyncWarning}
            </div>
          )}
        </div>
      )}

      {/* Primary Live Metrics (DC-aware) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl voltix-glass">
          <div className="text-xs font-mono text-[#8997A9] uppercase">
            {isDc ? 'DC Bus Voltage' : 'AC Voltage (RMS)'}
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-[#B7F34A] mt-1">
            {reading.voltage.toFixed(2)}{' '}
            <span className="text-sm font-normal text-[#8997A9]">V {isDc ? 'DC' : 'AC'}</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl voltix-glass">
          <div className="text-xs font-mono text-[#8997A9] uppercase">
            {isDc ? 'DC Load Current' : 'AC Current (RMS)'}
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-[#39D6C0] mt-1">
            {reading.current.toFixed(3)}{' '}
            <span className="text-sm font-normal text-[#8997A9]">A {isDc ? 'DC' : 'AC'}</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl voltix-glass">
          <div className="text-xs font-mono text-[#8997A9] uppercase">Power</div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-[#FFB95F] mt-1">
            {reading.power.toFixed(3)} <span className="text-sm font-normal text-[#8997A9]">W</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl voltix-glass">
          <div className="text-xs font-mono text-[#8997A9] uppercase">Accumulated Energy</div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-[#F3F7F0] mt-1">
            {reading.energyToday.toFixed(5)}{' '}
            <span className="text-sm font-normal text-[#8997A9]">kWh</span>
          </div>
        </div>
      </div>

      {/* Waveform + Diagnostics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 p-5 rounded-2xl voltix-glass space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-headline-md text-base font-semibold text-[#F3F7F0]">
              Real-Time Waveform & Stream Controls
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select device"
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-[#080E18] border border-white/10 text-xs font-mono text-[#F3F7F0]"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.id}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={toggleStreaming}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#192638] text-xs text-[#F3F7F0] border border-white/10"
              >
                {isStreaming ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isStreaming ? 'Pause' : 'Resume'}</span>
              </button>
              <button
                type="button"
                onClick={clearBuffer}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#192638] text-xs text-[#8997A9] hover:text-[#F3F7F0] border border-white/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
              <button
                type="button"
                disabled={!isConnected || calibrating}
                onClick={() => void handleZeroCalibrate()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#192638] text-xs text-[#B7F34A] border border-white/10 disabled:opacity-40"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${calibrating ? 'animate-spin' : ''}`} />
                <span>Zero Energy</span>
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#192638] text-xs text-[#F3F7F0] border border-white/10"
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
            </div>
          </div>

          <Oscilloscope />
        </div>

        {/* Sensor Diagnostics & Connection Event Log */}
        <div className="p-5 rounded-2xl voltix-glass space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline-md text-base font-semibold text-[#F3F7F0]">
              Sensor Diagnostics
            </h2>
            <Cpu className="w-4 h-4 text-[#B7F34A]" />
          </div>

          <div className="space-y-2 text-xs font-mono">
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-[#8997A9]">Wi-Fi RSSI</span>
              <span className="text-[#F3F7F0]">
                {reading.rssiDbm !== null ? `${reading.rssiDbm} dBm` : 'Not available'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-[#8997A9]">AC Power Factor</span>
              <span className="text-[#8997A9]">
                {reading.powerFactor !== null ? reading.powerFactor.toFixed(2) : 'Not available (DC)'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-[#8997A9]">AC Frequency</span>
              <span className="text-[#8997A9]">
                {reading.frequency !== null ? `${reading.frequency.toFixed(2)} Hz` : 'Not available (DC)'}
              </span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#080E18] border border-[#B7F34A]/20 text-xs text-[#8997A9] space-y-1">
            <div className="flex items-center gap-1.5 text-[#B7F34A] font-semibold">
              <Info className="w-3.5 h-3.5" />
              <span>INA219 DC Sensor Scope</span>
            </div>
            <p className="leading-relaxed">
              Measures DC bus voltage, current, and power. AC frequency, power factor, and reactive power are not applicable to DC circuits.
            </p>
          </div>

          {/* Connection Event History */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono text-[#8997A9] uppercase">Connection Events</div>
            <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] font-mono">
              {events.map((ev) => (
                <div key={ev.id} className="p-2 rounded bg-[#080E18] border border-white/5 flex justify-between gap-2">
                  <span className="text-[#B7F34A] truncate">{ev.state}</span>
                  <span className="text-[#8997A9] shrink-0">{ev.timestamp}</span>
                </div>
              ))}
            </div>
          </div>

          {!isConnected && (
            <button
              type="button"
              onClick={() => setStreamMode(streamMode === 'SIMULATION' ? 'LIVE' : 'SIMULATION')}
              className="w-full py-2 rounded-xl bg-[#192638] hover:bg-[#22324d] text-xs font-semibold text-[#FFB95F] border border-[#FFB95F]/20 flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{streamMode === 'SIMULATION' ? 'Stop Simulation Mode' : 'Test UI with Simulation Mode'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Incoming Packets Table */}
      <div className="p-5 rounded-2xl voltix-glass space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#B7F34A]" />
            <h2 className="font-headline-md text-base font-semibold text-[#F3F7F0]">
              Incoming Telemetry Packets
            </h2>
          </div>
          <span className="text-xs font-mono text-[#8997A9]">{packets.length} recent frames</span>
        </div>
        <TelemetryTable onOpenInspector={handleExportJson} />
      </div>
    </div>
  );
};
