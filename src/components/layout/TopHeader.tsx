import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  Bell,
  Settings,
  Wand2,
  Cpu,
  Wifi,
  WifiOff,
  AlertTriangle,
  Clock,
  Maximize2,
  Compass,
} from 'lucide-react';
import { useTelemetry } from '../../contexts/TelemetryContext';
import { StatusPill, StatusTone } from '../common/UiPrimitives';
import { VoltixLogo } from '../common/VoltixLogo';

interface TopHeaderProps {
  onToggleSidebar?: () => void;
  onOpenWizard?: () => void;
  onOpenFocusMode?: () => void;
  onOpenRadialMenu?: () => void;
}

const ROUTE_META: Record<string, { title: string; subtitle: string }> = {
  '/': { title: 'System Overview', subtitle: 'Real-time energy, device health & AI summary' },
  '/live-monitoring': { title: 'Live Monitoring', subtitle: 'High-resolution hardware telemetry & packet stream' },
  '/monitoring': { title: 'Live Monitoring', subtitle: 'High-resolution hardware telemetry & packet stream' },
  '/energy-analytics': { title: 'Energy Analytics', subtitle: 'Historical consumption trends & source filtering' },
  '/analytics': { title: 'Energy Analytics', subtitle: 'Historical consumption trends & source filtering' },
  '/ai-predictions': { title: 'AI Predictions', subtitle: 'Scikit-learn forecasting & IsolationForest anomalies' },
  '/predictions': { title: 'AI Predictions', subtitle: 'Scikit-learn forecasting & IsolationForest anomalies' },
  '/device-management': { title: 'Device Management', subtitle: 'Registered physical & virtual node inventory' },
  '/devices': { title: 'Device Management', subtitle: 'Registered physical & virtual node inventory' },
  '/alerts': { title: 'Alerts & Notifications', subtitle: 'Threshold breaches, disconnections & sensor faults' },
  '/recommendations': { title: 'Smart Recommendations', subtitle: 'Rule-based diagnostics from live measurements' },
  '/reports': { title: 'Reports', subtitle: 'Source-verified telemetry exports (CSV, JSON, PDF)' },
  '/settings': { title: 'Settings', subtitle: 'Hardware gateway, tariff & backend diagnostics' },
};

export const TopHeader: React.FC<TopHeaderProps> = ({
  onToggleSidebar,
  onOpenWizard,
  onOpenFocusMode,
  onOpenRadialMenu,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    hardwareState,
    hardwareTransport,
    streamMode,
    setStreamMode,
    hardwareError,
    heartbeatSecAgo,
    reading,
    lastBackendSyncTime,
  } = useTelemetry();

  const [showNotifications, setShowNotifications] = useState(false);

  const isConnected = hardwareState === 'CONNECTED';
  const isConnecting = hardwareState === 'CONNECTING';
  const isLost = hardwareState === 'CONNECTION_LOST';
  const isStale = isConnected && heartbeatSecAgo > 10;
  const sensorMissing = hardwareError?.code === 'SENSOR_NOT_DETECTED';

  const pageMeta = ROUTE_META[location.pathname] || {
    title: 'VOLTIX',
    subtitle: 'Smart Energy Intelligence Platform',
  };

  let statusLabel = 'DISCONNECTED';
  let statusTone: StatusTone = 'muted';
  let statusTooltip = 'No physical ESP32 hardware is currently connected.';

  if (sensorMissing) {
    statusLabel = 'SENSOR NOT DETECTED';
    statusTone = 'critical';
    statusTooltip = hardwareError?.message || 'INA219 sensor not detected on I2C bus.';
  } else if (isLost) {
    statusLabel = 'CONNECTION LOST';
    statusTone = 'critical';
    statusTooltip = 'ESP32 telemetry link dropped. Automatic reconnection active.';
  } else if (isStale) {
    statusLabel = 'STALE DATA';
    statusTone = 'warning';
    statusTooltip = `No new telemetry packet for ${heartbeatSecAgo}s.`;
  } else if (isConnected) {
    statusLabel = 'CONNECTED';
    statusTone = 'nominal';
    statusTooltip = `Receiving verified telemetry via ${hardwareTransport}.`;
  } else if (isConnecting) {
    statusLabel = 'CONNECTING';
    statusTone = 'cyan';
    statusTooltip = 'Opening link and waiting for ESP32 handshake + valid telemetry.';
  }

  const modeLabel = isConnected
    ? 'PHYSICAL MODE'
    : streamMode === 'SIMULATION'
    ? 'SIMULATION MODE'
    : 'STANDBY';
  const modeTone: StatusTone = isConnected
    ? 'nominal'
    : streamMode === 'SIMULATION'
    ? 'warning'
    : 'muted';

  const lastUpdateTime =
    isConnected || streamMode === 'SIMULATION'
      ? new Date(reading.lastUpdated).toLocaleTimeString()
      : '--:--:--';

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
    },
  ];

  return (
    <header className="sticky top-0 z-40 w-full h-16 bg-[#080E18]/55 backdrop-blur-2xl border-b border-white/[0.09] shadow-[inset_0_-1px_0_rgba(255,255,255,0.04)] no-print">
      <div className="w-full h-full px-4 lg:px-8 flex items-center justify-between gap-3">
        {/* Left: Mobile menu + Page Title + Status Pills */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-lg bg-[#111C29] hover:bg-[#192638] text-[#F3F7F0] border border-white/10"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex lg:hidden items-center mr-1">
            <VoltixLogo size="sm" showTagline={false} />
          </div>

          <div className="hidden xl:flex flex-col min-w-0 pr-3 border-r border-white/10">
            <span className="text-sm font-semibold text-[#F3F7F0] truncate leading-tight">
              {pageMeta.title}
            </span>
            <span className="text-[11px] text-[#8997A9] truncate">{pageMeta.subtitle}</span>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onOpenWizard}
              className="focus:outline-none rounded-full"
              aria-label={`Hardware status: ${statusLabel}. Click to open Hardware Wizard.`}
            >
              <StatusPill
                label={statusLabel}
                tone={statusTone}
                tooltip={statusTooltip}
                icon={
                  isConnected ? (
                    <Wifi className="w-3 h-3" />
                  ) : isLost || sensorMissing ? (
                    <AlertTriangle className="w-3 h-3" />
                  ) : (
                    <WifiOff className="w-3 h-3" />
                  )
                }
              />
            </button>

            <button
              type="button"
              onClick={() => setStreamMode(streamMode === 'SIMULATION' ? 'LIVE' : 'SIMULATION')}
              className="hidden sm:inline-flex focus:outline-none rounded-full"
              title={
                isConnected
                  ? 'Physical hardware is active. Disconnect hardware to switch to Simulation.'
                  : 'Click to toggle Simulation Mode'
              }
            >
              <StatusPill label={modeLabel} tone={modeTone} dot />
            </button>
          </div>
        </div>

        {/* Right: Timestamp + Device + Focus Mode + Radial + Wizard + Notifications + Settings */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="hidden 2xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#111C29] border border-white/[0.06] text-[11px] font-mono text-[#8997A9]"
            title="Last telemetry update timestamp"
          >
            <Clock className="w-3.5 h-3.5 text-[#39D6C0]" />
            <span>{lastUpdateTime}</span>
          </div>

          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#111C29] border border-white/10">
            <Cpu className="w-3.5 h-3.5 text-[#B7F34A]" />
            <select
              aria-label="Selected device"
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              className="bg-transparent text-xs font-mono text-[#F3F7F0] focus:outline-none cursor-pointer"
            >
              {devices.map((d) => (
                <option key={d.id} value={d.id} className="bg-[#111C29] text-[#F3F7F0]">
                  {d.id} ({d.isSimulated ? 'SIM' : d.measurementType || 'DC'})
                </option>
              ))}
            </select>
          </div>

          {onOpenFocusMode && (
            <button
              type="button"
              onClick={onOpenFocusMode}
              title="Energy Focus Mode"
              aria-label="Open Energy Focus Mode"
              className="p-2 rounded-lg bg-[#111C29] hover:bg-[#192638] text-[#B7F34A] transition-colors border border-white/10"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          )}

          {onOpenRadialMenu && (
            <button
              type="button"
              onClick={onOpenRadialMenu}
              title="Radial Quick Menu (or long-press VOLTIX logo)"
              aria-label="Open Radial Quick Menu"
              className="hidden sm:inline-flex p-2 rounded-lg bg-[#111C29] hover:bg-[#192638] text-[#39D6C0] transition-colors border border-white/10"
            >
              <Compass className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenWizard}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B7F34A] hover:opacity-90 text-[#080E18] text-xs font-semibold transition-opacity"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Connect</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifications((p) => !p)}
              aria-label="Notifications"
              className="relative p-2 rounded-lg bg-[#111C29] hover:bg-[#192638] text-[#8997A9] hover:text-[#F3F7F0] transition-colors border border-white/10"
            >
              <Bell className="w-4 h-4" />
              {(isLost || hardwareError) && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#FF6B6B]" />
              )}
            </button>

            {showNotifications && (
              <div
                className="voltix-modal-enter absolute right-0 mt-2 w-80 rounded-xl bg-[#192638] shadow-2xl border border-white/10 p-3 z-50"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <span className="text-xs font-semibold text-[#F3F7F0] uppercase font-mono">
                    Gateway Status
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNotifications(false);
                      navigate('/alerts');
                    }}
                    className="text-xs text-[#B7F34A] hover:underline"
                  >
                    View Alerts
                  </button>
                </div>
                <div className="pt-2 space-y-2">
                  {notifications.map((n) => (
                    <div key={n.id} className="p-2.5 rounded-lg bg-[#111C29] border border-white/5">
                      <div className="text-xs font-semibold text-[#F3F7F0]">{n.title}</div>
                      <div className="text-[11px] text-[#8997A9] mt-1 leading-relaxed">{n.desc}</div>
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
            className="p-2 rounded-lg bg-[#111C29] hover:bg-[#192638] text-[#8997A9] hover:text-[#F3F7F0] transition-colors border border-white/10"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
