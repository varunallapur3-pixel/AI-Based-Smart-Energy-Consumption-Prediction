import React from 'react';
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
  Zap,
} from 'lucide-react';
import { useTelemetry } from '../../contexts/TelemetryContext';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onClose,
  collapsed = false,
  onToggleCollapse,
}) => {
  const { devices, hardwareState, streamMode } = useTelemetry();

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
          className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed left-0 top-0 h-full bg-[#131B2E] z-50 flex flex-col justify-between border-r border-white/5 transition-all duration-300 lg:translate-x-0 ${
          collapsed ? 'lg:w-20 w-64' : 'w-64'
        } ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          {/* Brand Header */}
          <div className="h-16 px-4 flex items-center justify-between shrink-0 border-b border-white/5">
            <div className={`flex items-center gap-2.5 ${collapsed ? 'lg:mx-auto' : ''}`}>
              <div className="h-9 w-9 rounded-xl bg-[#4CD7F6]/15 border border-[#4CD7F6]/30 flex items-center justify-center text-[#4CD7F6] shrink-0">
                <Zap className="w-5 h-5" />
              </div>
              {!collapsed && (
                <div className="flex flex-col">
                  <span className="font-headline-md text-base font-bold tracking-tight text-[#F1F5F9] leading-none">
                    VOLTIX
                  </span>
                  <span className="text-[10px] font-mono text-[#94A3B8] tracking-wider uppercase mt-0.5">
                    Smart Energy
                  </span>
                </div>
              )}
            </div>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close navigation menu"
                className="lg:hidden p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#171F33]"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
            <div className="space-y-1">
              {!collapsed && (
                <span className="px-3 text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] block mb-2">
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
                      } py-2.5 rounded-xl text-sm transition-colors ${
                        isActive
                          ? 'bg-[#4CD7F6]/15 text-[#4CD7F6] font-semibold border border-[#4CD7F6]/20'
                          : 'text-[#94A3B8] hover:bg-[#171F33] hover:text-[#F1F5F9] border border-transparent'
                      }`
                    }
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className={`truncate ${collapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                    </div>
                    {!collapsed && item.count !== undefined && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#171F33] text-[#94A3B8] font-mono border border-white/5">
                        {item.count}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>

            <div className="pt-3 border-t border-white/5 space-y-1">
              {!collapsed && (
                <span className="px-3 text-[11px] font-mono uppercase tracking-wider text-[#94A3B8] block mb-2">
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
                      } py-2.5 rounded-xl text-sm transition-colors ${
                        isActive
                          ? 'bg-[#4CD7F6]/15 text-[#4CD7F6] font-semibold border border-[#4CD7F6]/20'
                          : 'text-[#94A3B8] hover:bg-[#171F33] hover:text-[#F1F5F9] border border-transparent'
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
        <div className="p-3 border-t border-white/5 space-y-2">
          {!collapsed && (
            <div className="px-3 py-2 rounded-xl bg-[#171F33] border border-white/5 flex items-center justify-between text-xs">
              <span className="text-[#94A3B8] font-mono">MODE</span>
              <span
                className={`font-mono font-semibold ${
                  hardwareState === 'CONNECTED'
                    ? 'text-[#4EDEA3]'
                    : streamMode === 'SIMULATION'
                    ? 'text-[#FFB95F]'
                    : 'text-[#94A3B8]'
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
              className="hidden lg:flex w-full items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#171F33] hover:bg-[#222a3d] text-[#94A3B8] hover:text-[#F1F5F9] text-xs font-medium transition-colors border border-white/5"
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
