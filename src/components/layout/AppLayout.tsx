import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopHeader } from './TopHeader';
import { HardwareWizardModal } from '../devices/HardwareWizardModal';
import { OfflineBanner, ErrorAlert } from '../common/StateViews';
import { useTelemetry } from '../../contexts/TelemetryContext';

export const AppLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const { isOffline, setIsOffline, errorState, setErrorState } = useTelemetry();

  return (
    <div className="bg-[#0B1326] min-h-screen text-[#F1F5F9] antialiased flex flex-col">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
      />

      <div
        className={`flex-1 flex flex-col min-h-screen transition-all duration-300 ${
          sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        <TopHeader
          onToggleSidebar={() => setSidebarOpen((p) => !p)}
          onOpenWizard={() => setWizardOpen(true)}
        />

        <main className="w-full bg-[#0B1326] min-h-[calc(100vh-64px)] flex flex-col flex-1">
          {(isOffline || errorState) && (
            <div className="px-4 lg:px-8 pt-4 pb-1 space-y-2">
              {isOffline && <OfflineBanner onReconnect={() => setIsOffline(false)} />}
              {errorState && <ErrorAlert message={errorState} onDismiss={() => setErrorState(null)} />}
            </div>
          )}

          <div className="flex-1 flex flex-col">
            <Outlet />
          </div>
        </main>
      </div>

      <HardwareWizardModal isOpen={wizardOpen} onClose={() => setWizardOpen(false)} />
    </div>
  );
};
