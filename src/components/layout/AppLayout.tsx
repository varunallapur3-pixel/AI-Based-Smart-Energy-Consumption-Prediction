import React, { useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopHeader } from './TopHeader';
import { HardwareWizardModal } from '../devices/HardwareWizardModal';
import { RadialQuickMenu } from './RadialQuickMenu';
import { EnergyFocusModal } from '../telemetry/EnergyFocusModal';
import { OfflineBanner, ErrorAlert } from '../common/StateViews';
import { AmbientEnergyBackground, AmbientIntensity } from '../common/AmbientEnergyBackground';
import { useTelemetry } from '../../contexts/TelemetryContext';

function getRouteIntensity(pathname: string): AmbientIntensity {
  if (pathname === '/' || pathname === '/live-monitoring' || pathname === '/monitoring') {
    return 'vivid';
  }
  if (pathname === '/settings' || pathname === '/reports') {
    return 'restrained';
  }
  return 'balanced';
}

const SWIPE_ROUTES = [
  '/',
  '/live-monitoring',
  '/energy-analytics',
  '/ai-predictions',
  '/device-management',
];

export const AppLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [radialOpen, setRadialOpen] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const { isOffline, setIsOffline, errorState, setErrorState } = useTelemetry();

  // Touch horizontal swipe navigation for mobile (ignores interactive/chart/scroll areas)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('svg, input, select, textarea, button, [role="slider"]')) {
      touchStartRef.current = null;
      return;
    }
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || window.innerWidth >= 1024) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) < 85 || Math.abs(dy) > Math.abs(dx) * 0.6) return;

    const currentIdx = SWIPE_ROUTES.indexOf(location.pathname);
    if (currentIdx === -1) return;

    if (dx < 0 && currentIdx < SWIPE_ROUTES.length - 1) {
      navigate(SWIPE_ROUTES[currentIdx + 1]);
    } else if (dx > 0 && currentIdx > 0) {
      navigate(SWIPE_ROUTES[currentIdx - 1]);
    }
  };

  const ambientIntensity = getRouteIntensity(location.pathname);

  return (
    <div className="relative bg-[#080E18] min-h-screen text-[#F3F7F0] antialiased flex flex-col">
      <AmbientEnergyBackground intensity={ambientIntensity} />

      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onOpenRadialMenu={() => setRadialOpen(true)}
      />

      <div
        className={`relative z-10 flex-1 flex flex-col min-h-screen transition-all duration-300 ${
          sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        <TopHeader
          onToggleSidebar={() => setSidebarOpen((p) => !p)}
          onOpenWizard={() => setWizardOpen(true)}
          onOpenFocusMode={() => setFocusOpen(true)}
          onOpenRadialMenu={() => setRadialOpen(true)}
        />

        <main
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="w-full bg-transparent min-h-[calc(100vh-64px)] flex flex-col flex-1"
        >
          {(isOffline || errorState) && (
            <div className="px-4 lg:px-8 pt-4 pb-1 space-y-2">
              {isOffline && <OfflineBanner onReconnect={() => setIsOffline(false)} />}
              {errorState && <ErrorAlert message={errorState} onDismiss={() => setErrorState(null)} />}
            </div>
          )}

          <div key={location.pathname} className="voltix-page-enter flex-1 flex flex-col">
            <Outlet />
          </div>
        </main>
      </div>

      <HardwareWizardModal isOpen={wizardOpen} onClose={() => setWizardOpen(false)} />
      <RadialQuickMenu isOpen={radialOpen} onClose={() => setRadialOpen(false)} />
      <EnergyFocusModal isOpen={focusOpen} onClose={() => setFocusOpen(false)} />
    </div>
  );
};
