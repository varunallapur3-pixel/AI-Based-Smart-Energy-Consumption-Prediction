import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  FlaskConical,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useBackendDevices } from '../hooks/useBackendDevices';
import { useTelemetry } from '../contexts/TelemetryContext';
import { useToast } from '../contexts/ToastContext';
import { DeviceEditModal } from '../components/devices/DeviceEditModal';
import { AddDeviceWizardModal } from '../components/devices/AddDeviceWizardModal';
import { exportFleetManifestJson } from '../services/deviceService';
import { DeviceNode } from '../types/device';
import { DeviceUpdate, computeFleetMetrics, telemetryApi } from '../services/api';
import { EmptyState, FriendlyErrorBanner } from '../components/common/StateViews';
import { ConfirmDialog, MetricCard, PageHeader, SkeletonCard, StatusPill } from '../components/common/UiPrimitives';

export const DeviceManagementPage: React.FC = () => {
  const {
    devices,
    stats: backendStats,
    isLoading,
    isMutating,
    error: backendError,
    backendOnline,
    fetchDevices,
    createDevice,
    updateDevice,
    deleteDevice,
  } = useBackendDevices();

  const { setSelectedDeviceId, lastBackendSyncTime } = useTelemetry();
  const { showToast } = useToast();

  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingNode, setEditingNode] = useState<DeviceNode | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [showDevTools, setShowDevTools] = useState(false);

  const metrics = computeFleetMetrics(backendStats, devices);
  const physicalDevices = devices.filter((d) => !d.isSimulated);
  const demoDevices = devices.filter((d) => d.isSimulated);

  const toggleDetails = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const confirmDeleteDevice = async () => {
    if (!pendingDeleteId) return;
    const id = pendingDeleteId;
    setPendingDeleteId(null);
    await deleteDevice(id);
  };

  const handleSaveEdit = async (deviceId: string, updateData: DeviceUpdate) => {
    await updateDevice(deviceId, updateData);
  };

  const handleAddDemoDevice = async () => {
    const newId = `DEMO_NODE_${Math.floor(Math.random() * 899 + 100)}`;
    try {
      await createDevice({
        device_id: newId,
        name: 'Virtual Demo Meter',
        device_type: 'SIMULATED',
        location: 'Demo Sandbox',
        status: 'ONLINE',
        firmware_version: 'sim-1.0',
      });
      await telemetryApi.simulateReadings(newId, 20, 5);
      showToast(`Created demo device ${newId} with 20 sample readings`, 'check_circle', 'success');
    } catch {
      // Handled by hook
    }
  };

  return (
    <div className="max-w-7xl mx-auto w-full px-4 lg:px-8 py-6 space-y-6">
      <PageHeader
        eyebrow="CONNECTED HARDWARE"
        title="Your Devices"
        description="Manage your physical energy monitors and view live connection status."
        actions={
          <>
            <button
              type="button"
              onClick={() => void fetchDevices()}
              aria-label="Refresh devices"
              className="p-2.5 rounded-xl bg-[#111C29] hover:bg-[#192638] text-[#8997A9] hover:text-[#F3F7F0] border border-white/10"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setWizardOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#B7F34A] text-[#080E18] text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              <Plus className="w-4 h-4" />
              <span>Add Device</span>
            </button>
          </>
        }
      />

      {!backendOnline && backendError && (
        <FriendlyErrorBanner
          rawError={backendError}
          lastSyncTime={lastBackendSyncTime}
          onRetry={() => void fetchDevices()}
          isRetrying={isLoading}
        />
      )}

      {/* Simple 3-Card Physical Fleet Summary (Demo devices excluded) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Registered Devices"
          value={String(metrics.physical)}
          subtitle="Physical hardware saved in database"
          accentColor="#F3F7F0"
        />
        <MetricCard
          label="Online"
          value={String(metrics.physicalOnline)}
          subtitle="Actively reporting live data"
          accentColor="#B7F34A"
          badge={<StatusPill label="LIVE" tone={metrics.physicalOnline > 0 ? 'nominal' : 'muted'} />}
        />
        <MetricCard
          label="Offline"
          value={String(metrics.physicalOffline)}
          subtitle="Not currently sending telemetry"
          accentColor={metrics.physicalOffline > 0 ? '#8997A9' : '#39D6C0'}
        />
      </div>

      {/* Physical Devices Grid */}
      {isLoading && devices.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SkeletonCard lines={4} />
          <SkeletonCard lines={4} />
        </div>
      ) : physicalDevices.length === 0 ? (
        <EmptyState
          title="No Physical Devices Yet"
          description="Click Add Device to connect your ESP32 + INA219 energy monitor in 5 simple steps."
          actionLabel="Add Device"
          onAction={() => setWizardOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {physicalDevices.map((dev) => {
            const isOnline = dev.status === 'ONLINE';
            const isExpanded = Boolean(expandedIds[dev.id]);
            const hasValidReadings = isOnline && (dev.voltageV > 0 || dev.currentA > 0 || dev.powerWatts > 0);

            return (
              <div
                key={dev.id}
                className="p-5 rounded-2xl voltix-glass space-y-4 hover:border-white/15 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#192638] flex items-center justify-center text-[#B7F34A] shrink-0">
                      <Cpu className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-semibold text-[#F3F7F0]">{dev.name}</h2>
                        <StatusPill
                          label={isOnline ? 'ONLINE' : 'OFFLINE'}
                          tone={isOnline ? 'nominal' : 'muted'}
                          dot
                        />
                      </div>
                      <div className="text-xs text-[#8997A9] flex items-center gap-1.5 mt-0.5">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{dev.location}</span>
                        <span>•</span>
                        <span>{dev.sensorInterface}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDeviceId(dev.id);
                      showToast(`Selected ${dev.name}`, 'check_circle', 'info');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#192638] hover:bg-[#22324a] text-xs font-medium text-[#B7F34A] border border-white/10"
                  >
                    Select
                  </button>
                </div>

                {/* Live Readings (only when actually online & valid) */}
                {hasValidReadings ? (
                  <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                    <div className="p-3 rounded-xl bg-[#080E18] border border-white/5">
                      <div className="text-[#8997A9] text-[10px]">POWER</div>
                      <div className="text-sm font-bold text-[#FFB95F] mt-0.5">{dev.powerWatts.toFixed(3)} W</div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#080E18] border border-white/5">
                      <div className="text-[#8997A9] text-[10px]">VOLTAGE</div>
                      <div className="text-sm font-bold text-[#39D6C0] mt-0.5">{dev.voltageV.toFixed(2)} V</div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#080E18] border border-white/5">
                      <div className="text-[#8997A9] text-[10px]">CURRENT</div>
                      <div className="text-sm font-bold text-[#B7F34A] mt-0.5">{dev.currentA.toFixed(3)} A</div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-[#080E18] border border-white/5 text-xs text-[#8997A9]">
                    No live readings right now. Connect your device to start streaming.
                  </div>
                )}

                {/* Expandable Advanced Details */}
                <div className="pt-2 border-t border-white/[0.05] flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => toggleDetails(dev.id)}
                    className="inline-flex items-center gap-1 text-[#8997A9] hover:text-[#F3F7F0]"
                  >
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    <span>Advanced Details</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingNode(dev)}
                      aria-label={`Edit ${dev.name}`}
                      className="p-1.5 rounded-lg bg-[#192638] text-[#8997A9] hover:text-[#F3F7F0]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(dev.id)}
                      aria-label={`Remove ${dev.name}`}
                      className="p-1.5 rounded-lg bg-[#192638] text-[#FF6B6B] hover:bg-[#FF6B6B]/15"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-3 rounded-xl bg-[#080E18] border border-white/5 grid grid-cols-2 gap-2 text-[11px] font-mono text-[#8997A9]">
                    <div>ID: <span className="text-[#F3F7F0]">{dev.id}</span></div>
                    <div>Firmware: <span className="text-[#F3F7F0]">{dev.firmwareVersion}</span></div>
                    <div>IP: <span className="text-[#F3F7F0]">{dev.ip || '--'}</span></div>
                    <div>MAC: <span className="text-[#F3F7F0]">{dev.mac || '--'}</span></div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Clearly Separated Demo Mode Section */}
      <div className="p-5 rounded-2xl bg-[#111C29] border border-[#FFB95F]/25 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FFB95F]/15 flex items-center justify-center text-[#FFB95F] shrink-0">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[#F3F7F0]">Demo Mode Devices</h2>
                <StatusPill label={`${demoDevices.length} SIMULATED`} tone="warning" />
              </div>
              <p className="text-xs text-[#8997A9] mt-0.5">
                Simulated devices are for testing charts and AI without hardware. They never count as real hardware.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isMutating}
            onClick={() => void handleAddDemoDevice()}
            className="px-3.5 py-2 rounded-xl bg-[#192638] hover:bg-[#22324a] text-[#FFB95F] border border-[#FFB95F]/30 text-xs font-semibold shrink-0 disabled:opacity-50"
          >
            + Create Demo Device
          </button>
        </div>

        {demoDevices.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {demoDevices.map((d) => (
              <div
                key={d.id}
                className="p-3.5 rounded-xl bg-[#080E18] border border-white/5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#F3F7F0] truncate">{d.name}</div>
                  <div className="font-mono text-[11px] text-[#8997A9] truncate">{d.id} • SIMULATED</div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingDeleteId(d.id)}
                  aria-label={`Delete demo device ${d.id}`}
                  className="p-1.5 rounded-lg text-[#FF6B6B] hover:bg-[#FF6B6B]/15"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Collapsible Developer Tools */}
      <div className="rounded-2xl voltix-glass overflow-hidden">
        <button
          type="button"
          onClick={() => setShowDevTools((p) => !p)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-mono text-[#8997A9] hover:text-[#F3F7F0]"
        >
          <span className="flex items-center gap-2">
            <Wrench className="w-4 h-4" />
            <span>Developer Tools (Manifest Export & Diagnostics)</span>
          </span>
          {showDevTools ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showDevTools && (
          <div className="px-5 pb-4 pt-1 border-t border-white/5 flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => {
                exportFleetManifestJson(devices);
                showToast('Exported fleet manifest JSON', 'download', 'success');
              }}
              className="px-3 py-2 rounded-xl bg-[#192638] text-[#F3F7F0] border border-white/10"
            >
              Export Fleet JSON
            </button>
          </div>
        )}
      </div>

      <AddDeviceWizardModal
        isOpen={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onRegisterBackend={async (data) => {
          await createDevice(data);
        }}
      />

      <DeviceEditModal
        isOpen={Boolean(editingNode)}
        onClose={() => setEditingNode(null)}
        node={editingNode}
        onSave={handleSaveEdit}
        isSubmitting={isMutating}
      />

      <ConfirmDialog
        isOpen={Boolean(pendingDeleteId)}
        title="Remove Device"
        message={`Are you sure you want to remove "${pendingDeleteId}" and its stored readings?`}
        confirmLabel="Remove"
        onConfirm={() => void confirmDeleteDevice()}
        onCancel={() => setPendingDeleteId(null)}
      />
    </div>
  );
};
