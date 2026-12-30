import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Menu,
  Zap,
  Bell,
  Settings,
  Wand2,
  Cpu,
  Wifi,
  WifiOff,
  AlertTriangle,
} from 'lucide-react';
import { useTelemetry } from '../../contexts/TelemetryContext';

interface TopHeaderProps {
  onToggleSidebar?: () => void;
  onOpenWizard?: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  onToggleSidebar,
  onOpenWizard,
}) => {
  const navigate = useNavigate();
  const {
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    hardwareState,
    hardwareTransport,
    streamMode,
    setStreamMode,
    hardwareError,
    lastBackendSyncTime,
  } = useTelemetry();

  const [showNotifications, setShowNotifications] = useState(false);

  const isConnected = hardwareState === 'CONNECTED';
  const isConnecting = hardwareState === 'CONNECTING';
  const isLost = hardwareState === 'CONNECTION_LOST';

  const modeLabel = isConnected
    ? 'LIVE HARDWARE'
    : streamMode === 'SIMULATION'
    ? 'SIMULATION'
    : 'STANDBY';

  const modeClasses = isConnected
    ? 'bg-[#4EDEA3]/15 text-[#4EDEA3] border-[#4EDEA3]/30'
    : streamMode === 'SIMULATION'
    ? 'bg-[#FFB95F]/15 text-[#FFB95F] border-[#FFB95F]/30'
    : 'bg-[#171F33] text-[#94A3B8] border-white/10';

  const notifications = [
    {
      id: 1,
      title: isConnected
        ? `Hardware Connected (${hardwareTransport === 'USB_SERIAL' ? 'USB Serial' : 'WebSocket'})`
        : isLost
        ? 'Hardware Connection Lost'
        : isConnecting
        ? 'Connecting to ESP32...'
        : 'Hardware Disconnected',
      desc: isConnected
        ? `Receiving verified telemetry. Last backend sync: ${
            lastBackendSyncTime ? new Date(lastBackendSyncTime).toLocaleTimeString() : 'pending'
          }`
        : hardwareError
        ? `${hardwareError.code}: ${hardwareError.message}`
        : 'Use the Hardware Wizard to connect your ESP32 + INA219.',
      type: isConnected ? 'success' : isLost || hardwareError ? 'error' : 'info',
    },
  ];

  return (
    <header className="sticky top-0 z-40 w-full h-16 bg-[#0B1326]/90 backdrop-blur-xl border-b border-white/5">
      <div className="w-full h-full px-4 lg:px-8 flex items-center justify-between gap-3">
        {/* Left: Mobile Menu + Brand (mobile) + Operating Mode + Gateway Status */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-lg bg-[#131B2E] hover:bg-[#171F33] text-[#F1F5F9] border border-white/5"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex lg:hidden items-center gap-1.5 mr-1">
            <Zap className="w-4 h-4 text-[#4CD7F6]" />
            <span className="font-headline-md font-bold text-sm text-[#F1F5F9]">VOLTIX</span>
          </div>

          {/* Operating Mode Switch */}
          <button
            type="button"
            onClick={() => setStreamMode(streamMode === 'SIMULATION' ? 'LIVE' : 'SIMULATION')}
            title={
              isConnected
                ? 'Physical hardware is active. Disconnect hardware to switch to Simulation.'
                : 'Toggle between Live Hardware Standby and Simulation Mode'
            }
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono font-semibold transition-colors ${modeClasses}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isConnected
                  ? 'bg-[#4EDEA3]'
                  : streamMode === 'SIMULATION'
                  ? 'bg-[#FFB95F]'
                  : 'bg-[#94A3B8]'
              }`}
            />
            <span>{modeLabel}</span>
          </button>

          {/* Genuine Hardware Gateway Status */}
          <button
            type="button"
            onClick={onOpenWizard}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#131B2E] hover:bg-[#171F33] border border-white/10 text-xs font-medium transition-colors"
            title="Open Hardware Connection Wizard"
          >
            {isConnected ? (
              <Wifi className="w-3.5 h-3.5 text-[#4EDEA3]" />
            ) : isLost ? (
              <AlertTriangle className="w-3.5 h-3.5 text-[#FF6B6B]" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-[#94A3B8]" />
            )}
            <span className="font-mono text-[11px] text-[#F1F5F9] truncate max-w-[140px] sm:max-w-none">
              {isConnected
                ? 'CONNECTED'
                : isConnecting
                ? 'CONNECTING...'
                : isLost
                ? 'CONNECTION LOST'
                : 'DISCONNECTED'}
            </span>
          </button>
        </div>

        {/* Right: Device Selector + Wizard + Notifications + Settings */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Selected Device Selector */}
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#131B2E] border border-white/10">
            <Cpu className="w-3.5 h-3.5 text-[#4CD7F6]" />
            <select
              aria-label="Selected device"
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              className="bg-transparent text-xs font-mono text-[#F1F5F9] focus:outline-none cursor-pointer"
            >
              {devices.map((d) => (
                <option key={d.id} value={d.id} className="bg-[#131B2E] text-[#F1F5F9]">
                  {d.id} ({d.isSimulated ? 'SIM' : d.measurementType || 'DC'})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onOpenWizard}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4CD7F6]/15 hover:bg-[#4CD7F6]/25 text-[#4CD7F6] text-xs font-semibold transition-colors border border-[#4CD7F6]/30"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Hardware Wizard</span>
          </button>

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifications((p) => !p)}
              aria-label="Notifications"
              className="relative p-2 rounded-lg bg-[#131B2E] hover:bg-[#171F33] text-[#94A3B8] hover:text-[#F1F5F9] transition-colors border border-white/10"
            >
              <Bell className="w-4 h-4" />
              {(isLost || hardwareError) && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#FF6B6B]" />
              )}
            </button>

            {showNotifications && (
              <div
                className="absolute right-0 mt-2 w-80 rounded-xl bg-[#171F33] shadow-2xl border border-white/10 p-3 z-50"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-2 border-b border-white/5">
                  <span className="text-sm font-semibold text-[#F1F5F9]">Gateway Status</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNotifications(false);
                      navigate('/alerts');
                    }}
                    className="text-xs text-[#4CD7F6] hover:underline"
                  >
                    View Alerts
                  </button>
                </div>
                <div className="pt-2 space-y-2">
                  {notifications.map((n) => (
                    <div key={n.id} className="p-2.5 rounded-lg bg-[#131B2E] border border-white/5">
                      <div className="text-xs font-semibold text-[#F1F5F9]">{n.title}</div>
                      <div className="text-[11px] text-[#94A3B8] mt-1 leading-relaxed">{n.desc}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('/settings')}
            aria-label="Settings"
            title="Settings"
            className="p-2 rounded-lg bg-[#131B2E] hover:bg-[#171F33] text-[#94A3B8] hover:text-[#F1F5F9] transition-colors border border-white/10"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
