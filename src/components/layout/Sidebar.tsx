import React, { useRef } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Activity,
  BarChart3,
  BrainCircuit,
  Cpu,
  BellRing,
  Lightbulb,
  FileSpreadsheet,
  Settings,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { useTelemetry } from '../../contexts/TelemetryContext';
import { VoltixLogo } from '../common/VoltixLogo';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onOpenRadialMenu?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onClose,
  collapsed = false,
  onToggleCollapse,
  onOpenRadialMenu,
}) => {
  const { devices, hardwareState, streamMode } = useTelemetry();
  const longPressTimer = useRef<number | null>(null);

  const startLongPress = () => {
    if (!onOpenRadialMenu) return;
    longPressTimer.current = window.setTimeout(() => {
      onOpenRadialMenu();
    }, 450);
  };

  const cancelLongPress = () => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const mainNavItems = [
    { to: '/', label: 'Overview', icon: LayoutDashboard },
    { to: '/live-monitoring', label: 'Live Monitoring', icon: Activity },
    { to: '/energy-analytics', label: 'Energy Analytics', icon: BarChart3 },
    { to: '/ai-predictions', label: 'AI Predictions', icon: BrainCircuit },
    {
      to: '/device-management',
      label: 'Device Management',
      icon: Cpu,
      count: devices.length,
    },
    { to: '/alerts', label: 'Alerts & Notifications', icon: BellRing },
  ];

  const secondaryNavItems = [
    { to: '/recommendations', label: 'Smart Recommendations', icon: Lightbulb },
    { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#080E18]/80 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        aria-label="Primary Navigation"
        className={`fixed left-0 top-0 h-full bg-[#111C29]/45 backdrop-blur-2xl z-50 flex flex-col justify-between border-r border-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_-1px_0_0_rgba(255,255,255,0.06),12px_0_36px_-12px_rgba(0,0,0,0.7)] transition-all duration-300 lg:translate-x-0 no-print ${
          collapsed ? 'lg:w-20 w-64' : 'w-64'
        } ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          {/* Brand Header (Long-press for Radial Quick Menu) */}
          <div className="h-16 px-4 flex items-center justify-between shrink-0 border-b border-white/[0.06]">
            <button
              type="button"
              onPointerDown={startLongPress}
              onPointerUp={cancelLongPress}
              onPointerLeave={cancelLongPress}
              onDoubleClick={onOpenRadialMenu}
              title="Long-press or double-click for Radial Quick Menu"
              className={`flex items-center gap-2.5 text-left rounded-xl p-1 hover:bg-white/[0.04] transition-colors ${
                collapsed ? 'lg:mx-auto' : ''
              }`}
            >
              <VoltixLogo collapsed={collapsed} />
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close navigation menu"
                className="lg:hidden p-1.5 rounded-lg text-[#8997A9] hover:text-[#F3F7F0] hover:bg-[#192638]"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
            <div className="space-y-1">
              {!collapsed && (
                <span className="px-3 text-[11px] font-mono uppercase tracking-wider text-[#8997A9] block mb-2">
                  Monitoring
                </span>
              )}
              {mainNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onClose}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `group relative flex items-center ${
                        collapsed ? 'lg:justify-center px-3' : 'justify-between px-3'
                      } py-2.5 rounded-xl text-sm transition-all duration-150 ${
                        isActive
                          ? 'bg-[#B7F34A]/15 text-[#B7F34A] font-semibold border border-[#B7F34A]/30 shadow-[0_0_20px_-10px_rgba(183,243,74,0.4)]'
                          : 'text-[#8997A9] hover:bg-[#111C29] hover:text-[#F3F7F0] border border-transparent'
                      }`
                    }
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                    </div>
                    {!collapsed && item.count !== undefined && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#192638] text-[#8997A9] font-mono border border-white/5">
                        {item.count}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>

            <div className="pt-3 border-t border-white/[0.06] space-y-1">
              {!collapsed && (
                <span className="px-3 text-[11px] font-mono uppercase tracking-wider text-[#8997A9] block mb-2">
                  Intelligence & System
                </span>
              )}
              {secondaryNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onClose}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center ${
                        collapsed ? 'lg:justify-center px-3' : 'gap-3 px-3'
                      } py-2.5 rounded-xl text-sm transition-all duration-150 ${
                        isActive
                          ? 'bg-[#B7F34A]/15 text-[#B7F34A] font-semibold border border-[#B7F34A]/30'
                          : 'text-[#8997A9] hover:bg-[#111C29] hover:text-[#F3F7F0] border border-transparent'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </nav>
        </div>

        {/* Footer: Mode Status & Collapse Toggle */}
        <div className="p-3 border-t border-white/[0.06] space-y-2">
          {!collapsed && (
            <div className="px-3 py-2 rounded-xl bg-[#111C29] border border-white/[0.06] flex items-center justify-between text-xs">
              <span className="text-[#8997A9] font-mono">MODE</span>
              <span
                className={`font-mono font-semibold ${
                  hardwareState === 'CONNECTED'
                    ? 'text-[#B7F34A]'
                    : streamMode === 'SIMULATION'
                    ? 'text-[#FFB95F]'
                    : 'text-[#8997A9]'
                }`}
              >
                {hardwareState === 'CONNECTED'
                  ? 'PHYSICAL LIVE'
                  : streamMode === 'SIMULATION'
                  ? 'SIMULATION'
                  : 'STANDBY'}
              </span>
            </div>
          )}

          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:flex w-full items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#111C29] hover:bg-[#192638] text-[#8997A9] hover:text-[#F3F7F0] text-xs font-medium transition-colors border border-white/[0.06]"
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              {!collapsed && <span>Collapse</span>}
            </button>
          )}
        </div>
      </aside>
    </>
  );
};
