import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Info,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useTelemetry } from '../contexts/TelemetryContext';
import { useToast } from '../contexts/ToastContext';
import { EmptyState } from '../components/common/StateViews';
import { PageHeader, StatusPill } from '../components/common/UiPrimitives';

type Severity = 'critical' | 'warning' | 'info';

interface AlertItem {
  id: string;
  deviceId: string;
  severity: Severity;
  title: string;
  message: string;
  timestamp: string;
  acknowledged: boolean;
}

export const AlertsNotificationsPage: React.FC = () => {
  const {
    devices,
    reading,
    hardwareState,
    heartbeatSecAgo,
    hardwareError,
  } = useTelemetry();
  const { showToast } = useToast();

  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [severityFilter, setSeverityFilter] = useState<'ALL' | Severity>('ALL');
  const [deviceFilter, setDeviceFilter] = useState<string>('ALL');

  // Configurable thresholds (5V DC defaults for INA219)
  const isDc = reading.measurementType === 'DC';
  const maxVoltage = isDc ? 5.5 : 253.0;
  const maxCurrent = isDc ? 1.5 : 16.0;
  const maxPower = isDc ? 8.0 : 3500.0;

  const pushAlert = (item: Omit<AlertItem, 'timestamp' | 'acknowledged'>) => {
    setAlerts((prev) => {
      if (prev.some((a) => a.id === item.id)) return prev;
      return [
        {
          ...item,
          timestamp: new Date().toISOString(),
          acknowledged: false,
        },
        ...prev,
      ];
    });
  };

  useEffect(() => {
    if (hardwareState === 'CONNECTION_LOST') {
      pushAlert({
        id: `conn_lost_${reading.deviceId}`,
        deviceId: reading.deviceId,
        severity: 'critical',
        title: 'Hardware Disconnection Detected',
        message: 'ESP32 telemetry link dropped. Automatic reconnection is in progress.',
      });
    }

    if (hardwareState === 'CONNECTED' && heartbeatSecAgo > 10) {
      pushAlert({
        id: `stale_${reading.deviceId}`,
        deviceId: reading.deviceId,
        severity: 'warning',
        title: 'Stale Telemetry Warning',
        message: `No new packet received from ${reading.deviceId} for ${heartbeatSecAgo}s.`,
      });
    }

    if (hardwareError) {
      pushAlert({
        id: `hw_err_${hardwareError.code}`,
        deviceId: hardwareError.deviceId || reading.deviceId,
        severity: 'critical',
        title: `Sensor Error: ${hardwareError.code}`,
        message: hardwareError.message,
      });
    }

    if (hardwareState === 'CONNECTED' && !reading.isSimulated) {
      if (reading.voltage > maxVoltage) {
        pushAlert({
          id: `ov_${reading.deviceId}_${Math.round(reading.voltage * 10)}`,
          deviceId: reading.deviceId,
          severity: 'critical',
          title: `Abnormal ${isDc ? 'DC' : 'AC'} Overvoltage`,
          message: `Measured ${reading.voltage.toFixed(2)} V exceeds configured threshold (${maxVoltage} V).`,
        });
      }
      if (reading.current > maxCurrent) {
        pushAlert({
          id: `oc_${reading.deviceId}_${Math.round(reading.current * 100)}`,
          deviceId: reading.deviceId,
          severity: 'critical',
          title: 'High Current Draw Detected',
          message: `Measured ${reading.current.toFixed(3)} A exceeds configured threshold (${maxCurrent} A).`,
        });
      }
      if (reading.power > maxPower) {
        pushAlert({
          id: `op_${reading.deviceId}_${Math.round(reading.power)}`,
          deviceId: reading.deviceId,
          severity: 'warning',
          title: 'High Power Consumption',
          message: `Measured ${reading.power.toFixed(2)} W exceeds configured threshold (${maxPower} W).`,
        });
      }
    }
  }, [hardwareState, heartbeatSecAgo, hardwareError, reading, maxVoltage, maxCurrent, maxPower, isDc]);

  const filtered = alerts.filter((a) => {
    const matchSev = severityFilter === 'ALL' || a.severity === severityFilter;
    const matchDev = deviceFilter === 'ALL' || a.deviceId === deviceFilter;
    return matchSev && matchDev;
  });

  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;
  const warningCount = alerts.filter((a) => a.severity === 'warning').length;
  const infoCount = alerts.filter((a) => a.severity === 'info').length;

  return (
    <div className="max-w-7xl mx-auto w-full px-4 lg:px-8 py-6 space-y-6">
      <PageHeader
        eyebrow={`THRESHOLD MONITOR // ${isDc ? '5V DC INA219 PROFILE' : 'AC PROFILE'}`}
        title="Alerts & Notifications"
        description={`Active thresholds: Max Voltage ${maxVoltage}V • Max Current ${maxCurrent}A • Max Power ${maxPower}W`}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setAlerts((prev) => prev.map((a) => ({ ...a, acknowledged: true })));
                showToast('All alerts acknowledged', 'done_all', 'info');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#111C29] border border-white/10 text-xs text-[#F3F7F0] hover:bg-[#192638]"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#39D6C0]" />
              <span>Acknowledge All</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAlerts([]);
                showToast('Alert history cleared', 'delete', 'info');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#111C29] border border-white/10 text-xs text-[#8997A9] hover:text-[#F3F7F0] hover:bg-[#192638]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </>
        }
      />

      {/* Counters */}
      <div className="grid grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl voltix-glass">
          <div className="text-xs font-mono text-[#FF6B6B]">CRITICAL</div>
          <div className="text-2xl font-bold font-mono text-[#F3F7F0] mt-1">{criticalCount}</div>
        </div>
        <div className="p-4 rounded-2xl voltix-glass">
          <div className="text-xs font-mono text-[#FFB95F]">WARNING</div>
          <div className="text-2xl font-bold font-mono text-[#F3F7F0] mt-1">{warningCount}</div>
        </div>
        <div className="p-4 rounded-2xl voltix-glass">
          <div className="text-xs font-mono text-[#B7F34A]">INFO</div>
          <div className="text-2xl font-bold font-mono text-[#F3F7F0] mt-1">{infoCount}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {(['ALL', 'critical', 'warning', 'info'] as const).map((sev) => (
          <button
            key={sev}
            type="button"
            onClick={() => setSeverityFilter(sev)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase border ${
              severityFilter === sev
                ? 'bg-[#B7F34A]/15 border-[#B7F34A] text-[#B7F34A]'
                : 'bg-[#111C29] border-white/5 text-[#8997A9]'
            }`}
          >
            {sev}
          </button>
        ))}

        <select
          aria-label="Filter alerts by device"
          value={deviceFilter}
          onChange={(e) => setDeviceFilter(e.target.value)}
          className="ml-auto px-3 py-1.5 rounded-lg bg-[#111C29] border border-white/10 text-xs font-mono text-[#F3F7F0]"
        >
          <option value="ALL">All Devices</option>
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.id}
            </option>
          ))}
        </select>
      </div>

      {/* Alert List */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No Active Alerts"
          description="All monitored thresholds, sensor detection, and telemetry links are nominal."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((a) => (
            <div
              key={a.id}
              className="p-4 rounded-2xl voltix-glass flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                {a.severity === 'critical' ? (
                  <ShieldAlert className="w-5 h-5 text-[#FF6B6B] shrink-0 mt-0.5" />
                ) : a.severity === 'warning' ? (
                  <AlertTriangle className="w-5 h-5 text-[#FFB95F] shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-5 h-5 text-[#B7F34A] shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#F3F7F0]">{a.title}</span>
                    <StatusPill label={a.deviceId} tone="muted" />
                    <StatusPill
                      label={a.severity.toUpperCase()}
                      tone={a.severity === 'critical' ? 'critical' : a.severity === 'warning' ? 'warning' : 'cyan'}
                    />
                  </div>
                  <p className="text-xs text-[#8997A9] mt-0.5">{a.message}</p>
                  <div className="text-[10px] font-mono text-[#8997A9] mt-1">
                    {new Date(a.timestamp).toLocaleString()}
                  </div>
                </div>
              </div>

              {!a.acknowledged ? (
                <button
                  type="button"
                  onClick={() =>
                    setAlerts((prev) =>
                      prev.map((item) => (item.id === a.id ? { ...item, acknowledged: true } : item))
                    )
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#192638] hover:bg-[#222a3d] text-xs text-[#B7F34A] border border-white/10 shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Acknowledge</span>
                </button>
              ) : (
                <span className="text-xs font-mono text-[#39D6C0]">Acknowledged</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
