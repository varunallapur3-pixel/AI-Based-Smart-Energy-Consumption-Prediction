import React, { useEffect } from 'react';
import { Minimize2, Wifi, WifiOff, Clock } from 'lucide-react';
import { useTelemetry } from '../../contexts/TelemetryContext';
import { StatusPill } from '../common/UiPrimitives';

interface EnergyFocusModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const EnergyFocusModal: React.FC<EnergyFocusModalProps> = ({ isOpen, onClose }) => {
  const { reading, hardwareState, heartbeatSecAgo, streamMode, selectedDevice } = useTelemetry();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isConnected = hardwareState === 'CONNECTED';
  const isDc = reading.measurementType === 'DC';
  const unitSuffix = isDc ? 'DC' : 'AC';
  const sourceLabel = isConnected
    ? 'PHYSICAL'
    : streamMode === 'SIMULATION'
    ? 'SIMULATED'
    : 'STANDBY';

  return (
    <div
      className="fixed inset-0 z-[90] bg-[#080E18] flex flex-col justify-between p-6 lg:p-10 voltix-modal-enter"
      role="dialog"
      aria-modal="true"
      aria-label="Energy Focus Mode"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
        <div className="flex items-center gap-3">
          <StatusPill
            label={hardwareState}
            tone={isConnected ? 'nominal' : hardwareState === 'CONNECTION_LOST' ? 'critical' : 'muted'}
            icon={isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          />
          <StatusPill
            label={`${sourceLabel} • ${reading.sensorModel} (${unitSuffix})`}
            tone={sourceLabel === 'PHYSICAL' ? 'nominal' : sourceLabel === 'SIMULATED' ? 'warning' : 'muted'}
            dot
          />
          <span className="text-xs font-mono text-[#8997A9]">
            Node: <strong className="text-[#F3F7F0]">{selectedDevice?.id || reading.deviceId}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#192638] hover:bg-[#22324a] text-[#F3F7F0] text-xs font-semibold border border-white/10 transition-colors"
        >
          <Minimize2 className="w-4 h-4 text-[#B7F34A]" />
          <span>Exit Focus Mode (Esc)</span>
        </button>
      </div>

      {/* Center Hero Telemetry */}
      <div className="flex-1 flex flex-col items-center justify-center text-center space-y-8 my-6">
        <div className="space-y-2">
          <div className="text-xs font-mono uppercase tracking-[0.2em] text-[#B7F34A]">
            {isDc ? 'DC ACTIVE POWER' : 'AC ACTIVE POWER'}
          </div>
          <div className="text-6xl sm:text-8xl font-bold font-mono tracking-tight text-[#F3F7F0]">
            {reading.power.toFixed(isDc ? 3 : 1)}
            <span className="text-2xl sm:text-3xl text-[#8997A9] ml-2 font-normal">W</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-4xl">
          <div className="p-6 rounded-2xl bg-[#111C29] border border-white/[0.08]">
            <div className="text-xs font-mono text-[#8997A9] uppercase">Voltage ({unitSuffix})</div>
            <div className="text-3xl sm:text-4xl font-bold font-mono text-[#39D6C0] mt-2">
              {reading.voltage.toFixed(2)} <span className="text-sm font-normal text-[#8997A9]">V</span>
            </div>
          </div>
          <div className="p-6 rounded-2xl bg-[#111C29] border border-white/[0.08]">
            <div className="text-xs font-mono text-[#8997A9] uppercase">Current ({unitSuffix})</div>
            <div className="text-3xl sm:text-4xl font-bold font-mono text-[#B7F34A] mt-2">
              {reading.current.toFixed(3)} <span className="text-sm font-normal text-[#8997A9]">A</span>
            </div>
          </div>
          <div className="p-6 rounded-2xl bg-[#111C29] border border-white/[0.08]">
            <div className="text-xs font-mono text-[#8997A9] uppercase">Accumulated Energy</div>
            <div className="text-3xl sm:text-4xl font-bold font-mono text-[#F3F7F0] mt-2">
              {reading.energyToday.toFixed(5)} <span className="text-sm font-normal text-[#8997A9]">kWh</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Freshness Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-[#8997A9] border-t border-white/[0.06] pt-4">
        <span className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[#39D6C0]" />
          Last Telemetry: {isConnected || streamMode === 'SIMULATION' ? new Date(reading.lastUpdated).toLocaleTimeString() : 'Waiting for stream'}
        </span>
        <span>
          Freshness: {isConnected ? `${heartbeatSecAgo}s since last packet` : 'Not connected'}
        </span>
      </div>
    </div>
  );
};
