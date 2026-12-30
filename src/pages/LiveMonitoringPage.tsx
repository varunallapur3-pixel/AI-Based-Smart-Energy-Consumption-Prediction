import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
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

  const isConnected = hardwareState === 'CONNECTED';
  const isConnecting = hardwareState === 'CONNECTING';
  const isLost = hardwareState === 'CONNECTION_LOST';
  const isDc = reading.measurementType === 'DC';
  const isStale = isConnected && heartbeatSecAgo > 10;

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
      <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-semibold border ${
                isConnected
                  ? 'bg-[#4EDEA3]/15 text-[#4EDEA3] border-[#4EDEA3]/30'
                  : isLost
                  ? 'bg-[#FF6B6B]/15 text-[#FF6B6B] border-[#FF6B6B]/30'
                  : isConnecting
                  ? 'bg-[#4CD7F6]/15 text-[#4CD7F6] border-[#4CD7F6]/30'
                  : 'bg-[#171F33] text-[#94A3B8] border-white/10'
              }`}
            >
              {isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{hardwareState}</span>
            </span>

            <span
              className={`px-2.5 py-0.5 rounded-full font-semibold border ${
                isConnected
                  ? 'bg-[#4EDEA3]/10 text-[#4EDEA3] border-[#4EDEA3]/20'
                  : streamMode === 'SIMULATION'
                  ? 'bg-[#FFB95F]/15 text-[#FFB95F] border-[#FFB95F]/30'
                  : 'bg-[#171F33] text-[#94A3B8] border-white/10'
              }`}
            >
              {isConnected ? 'PHYSICAL HARDWARE' : streamMode === 'SIMULATION' ? 'SIMULATION MODE' : 'STANDBY'}
            </span>

            <span className="px-2 py-0.5 rounded bg-[#171F33] text-[#4CD7F6] border border-white/5">
              {reading.sensorModel} ({reading.measurementType})
            </span>
          </div>

          <h1 className="font-headline-lg text-2xl font-semibold text-[#F1F5F9]">
            Live Hardware Monitoring
          </h1>
          <p className="text-xs text-[#94A3B8]">
            Device: <span className="font-mono text-[#F1F5F9]">{reading.deviceId || selectedDevice?.id}</span> •
            Transport: <span className="font-mono text-[#F1F5F9]">{hardwareTransport}</span> •
            Last packet: <span className="font-mono text-[#F1F5F9]">{isConnected ? `${heartbeatSecAgo}s ago` : 'N/A'}</span>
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
              className="px-3 py-2 rounded-xl bg-[#0B1326] border border-white/10 text-xs font-mono text-[#F1F5F9] w-48 sm:w-56"
            />
            <button
              type="submit"
              disabled={isConnecting}
              className="px-3.5 py-2 rounded-xl bg-[#4CD7F6] text-[#0B1326] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              {isConnecting ? 'Connecting...' : 'Connect WS'}
            </button>
          </form>

          {isSerialSupported && !isConnected && (
            <button
              type="button"
              onClick={() => void connectSerial(115200)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#171F33] hover:bg-[#222a3d] text-[#4EDEA3] border border-[#4EDEA3]/30 text-xs font-semibold"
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

      {/* Warnings: Stale / Disconnected / Sensor Error / Backend Sync */}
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
            <div className="p-3 rounded-xl bg-[#171F33] border border-white/10 text-xs text-[#94A3B8] flex items-center justify-between gap-2">
              <span>Backend persistence notice: {backendSyncWarning}</span>
            </div>
          )}
        </div>
      )}

      {/* Primary Live Metrics (DC-aware) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-[#131B2E] border border-white/5">
          <div className="text-xs font-mono text-[#94A3B8] uppercase">
            {isDc ? 'DC Bus Voltage' : 'AC Voltage (RMS)'}
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-[#4CD7F6] mt-1">
            {reading.voltage.toFixed(2)} <span className="text-sm font-normal text-[#94A3B8]">V {isDc ? 'DC' : 'AC'}</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#131B2E] border border-white/5">
          <div className="text-xs font-mono text-[#94A3B8] uppercase">
            {isDc ? 'DC Load Current' : 'AC Current (RMS)'}
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-[#4EDEA3] mt-1">
            {reading.current.toFixed(3)} <span className="text-sm font-normal text-[#94A3B8]">A {isDc ? 'DC' : 'AC'}</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#131B2E] border border-white/5">
          <div className="text-xs font-mono text-[#94A3B8] uppercase">Power</div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-[#FFB95F] mt-1">
            {reading.power.toFixed(3)} <span className="text-sm font-normal text-[#94A3B8]">W</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#131B2E] border border-white/5">
          <div className="text-xs font-mono text-[#94A3B8] uppercase">Accumulated Energy</div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-[#F1F5F9] mt-1">
            {reading.energyToday.toFixed(5)} <span className="text-sm font-normal text-[#94A3B8]">kWh</span>
          </div>
        </div>
      </div>

      {/* Sensor Metadata & Unsupported AC Metrics Notice */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-headline-md text-base font-semibold text-[#F1F5F9]">
              Real-Time Waveform & Stream Controls
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select device"
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-[#0B1326] border border-white/10 text-xs font-mono text-[#F1F5F9]"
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#171F33] text-xs text-[#F1F5F9] border border-white/10"
              >
                {isStreaming ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isStreaming ? 'Pause' : 'Resume'}</span>
              </button>
              <button
                type="button"
                onClick={clearBuffer}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#171F33] text-xs text-[#94A3B8] hover:text-[#F1F5F9] border border-white/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
              <button
                type="button"
                disabled={!isConnected || calibrating}
                onClick={() => void handleZeroCalibrate()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#171F33] text-xs text-[#4CD7F6] border border-white/10 disabled:opacity-40"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${calibrating ? 'animate-spin' : ''}`} />
                <span>Zero Energy</span>
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#171F33] text-xs text-[#F1F5F9] border border-white/10"
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
            </div>
          </div>

          <Oscilloscope />
        </div>

        {/* Sensor Diagnostics & INA219 Explanation */}
        <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-headline-md text-base font-semibold text-[#F1F5F9]">
              Sensor & Link Diagnostics
            </h2>
            <Cpu className="w-4 h-4 text-[#4CD7F6]" />
          </div>

          <div className="space-y-2 text-xs font-mono">
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-[#94A3B8]">Sensor Model</span>
              <span className="text-[#F1F5F9]">{reading.sensorModel}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-[#94A3B8]">Wi-Fi RSSI</span>
              <span className="text-[#F1F5F9]">
                {reading.rssiDbm !== null ? `${reading.rssiDbm} dBm` : 'Not available'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-[#94A3B8]">Sensor Detected</span>
              <span className={handshakeInfo?.sensorDetected || isConnected ? 'text-[#4EDEA3]' : 'text-[#94A3B8]'}>
                {handshakeInfo?.sensorDetected || isConnected ? 'YES (I2C 0x40)' : 'Pending'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-[#94A3B8]">Last Backend Sync</span>
              <span className="text-[#F1F5F9]">
                {lastBackendSyncTime ? new Date(lastBackendSyncTime).toLocaleTimeString() : 'Not synced yet'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-[#94A3B8]">AC Power Factor</span>
              <span className="text-[#94A3B8]">
                {reading.powerFactor !== null ? reading.powerFactor.toFixed(2) : 'Not available for this sensor'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-[#94A3B8]">AC Frequency</span>
              <span className="text-[#94A3B8]">
                {reading.frequency !== null ? `${reading.frequency.toFixed(2)} Hz` : 'Not available for this sensor'}
              </span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#0B1326] border border-[#4CD7F6]/20 text-xs text-[#94A3B8] space-y-1">
            <div className="flex items-center gap-1.5 text-[#4CD7F6] font-semibold">
              <Info className="w-3.5 h-3.5" />
              <span>What does the INA219 measure?</span>
            </div>
            <p className="leading-relaxed">
              The INA219 is a high-side <strong>DC</strong> current and voltage sensor (up to 26V/32V). It measures bus voltage (V DC), shunt current (A DC), and DC power (W = V × I). AC metrics like frequency, power factor, and reactive power do not exist in DC circuits.
            </p>
          </div>

          {!isConnected && (
            <button
              type="button"
              onClick={() => setStreamMode(streamMode === 'SIMULATION' ? 'LIVE' : 'SIMULATION')}
              className="w-full py-2 rounded-xl bg-[#171F33] hover:bg-[#222a3d] text-xs font-semibold text-[#FFB95F] border border-[#FFB95F]/20 flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{streamMode === 'SIMULATION' ? 'Stop Simulation Mode' : 'Test UI with Simulation Mode'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Incoming Packets Table */}
      <div className="p-5 rounded-2xl bg-[#131B2E] border border-white/5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#4CD7F6]" />
            <h2 className="font-headline-md text-base font-semibold text-[#F1F5F9]">
              Incoming Telemetry Packets
            </h2>
          </div>
          <span className="text-xs font-mono text-[#94A3B8]">{packets.length} recent frames</span>
        </div>
        <TelemetryTable onOpenInspector={handleExportJson} />
      </div>
    </div>
  );
};
