import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import {
  TelemetryReading,
  TelemetryPacket,
  OscilloscopeBufferPoint,
  StreamMode,
  HardwareConnectionState,
  SubPanelDistribution,
  DailyTrendPoint,
} from '../types/telemetry';
import { DeviceNode, ProvisionFormInput, DiscoveredNode } from '../types/device';
import {
  INITIAL_DEVICES,
  INITIAL_SUBPANEL_DISTRIBUTION,
  INITIAL_DAILY_TRENDS,
  createInitialOscilloscopeBuffer,
  createInitialTelemetryPackets,
  generateNextReading,
} from '../services/mockTelemetryService';
import {
  hardwareTelemetryService,
  HardwareHandshakeInfo,
  HardwareErrorInfo,
  ConnectionTransport,
} from '../services/hardwareTelemetryService';
import { telemetryApi } from '../services/api';
import { useToast } from './ToastContext';

const ZERO_READING: TelemetryReading = {
  deviceId: 'ESP32_INA219_01',
  sensorModel: 'INA219',
  measurementType: 'DC',
  sourceType: 'PHYSICAL',
  voltage: 0,
  current: 0,
  power: 0,
  apparentPower: null,
  reactivePower: null,
  powerFactor: null,
  frequency: null,
  energyToday: 0,
  totalRunKwh: 0,
  temperatureC: null,
  rssiDbm: null,
  lastUpdated: new Date().toISOString(),
  isSimulated: false,
};

interface TelemetryContextType {
  devices: DeviceNode[];
  selectedDeviceId: string;
  selectedDevice: DeviceNode;
  streamMode: StreamMode;
  hardwareState: HardwareConnectionState;
  hardwareTransport: ConnectionTransport;
  hardwareEndpoint: string;
  handshakeInfo: HardwareHandshakeInfo | null;
  hardwareError: HardwareErrorInfo | null;
  lastBackendSyncTime: string | null;
  backendSyncWarning: string | null;
  isSerialSupported: boolean;
  isStreaming: boolean;
  isOffline: boolean;
  isLoading: boolean;
  errorState: string | null;
  timeRange: 'today' | '7d' | '30d' | 'custom';
  tariffInrPerKwh: number;

  reading: TelemetryReading;
  oscilloscopeBuffer: OscilloscopeBufferPoint[];
  packets: TelemetryPacket[];
  subPanels: SubPanelDistribution[];
  dailyTrends: DailyTrendPoint[];
  heartbeatSecAgo: number;

  setStreamMode: (mode: StreamMode) => void;
  setSelectedDeviceId: (id: string) => void;
  syncBackendDevices: (backendNodes: DeviceNode[]) => void;
  toggleStreaming: () => void;
  clearBuffer: () => void;
  zeroCalibrate: (nodeId?: string) => Promise<void>;
  triggerRelayTripTest: () => void;
  registerDevice: (input: ProvisionFormInput) => void;
  deregisterDevice: (id: string) => void;
  rebootDevice: (id: string) => void;
  claimDiscoveredNode: (discovered: DiscoveredNode) => void;
  setTimeRange: (range: 'today' | '7d' | '30d' | 'custom') => void;
  setTariffInrPerKwh: (rate: number) => void;

  connectHardware: (url?: string) => Promise<boolean>;
  connectSerial: (baudRate?: number) => Promise<boolean>;
  disconnectHardware: () => void;
  simulateConnectionLost: () => void;

  setIsOffline: (val: boolean) => void;
  setIsLoading: (val: boolean) => void;
  setErrorState: (err: string | null) => void;
  toggleDeviceRelay: (id: string) => void;
}

const TelemetryContext = createContext<TelemetryContextType | undefined>(undefined);

export const TelemetryProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { showToast } = useToast();

  const [devices, setDevices] = useState<DeviceNode[]>(() => {
    try {
      const saved = localStorage.getItem('voltix_device_fleet');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((d: DeviceNode) => ({
            ...d,
            powerWatts: 0,
            voltageV: 0,
            currentA: 0,
            powerFactor: d.measurementType === 'DC' ? null : 0,
            rssiDbm: 0,
            status: 'OFFLINE' as const,
            relayClosed: false,
            isSimulated: false,
          }));
        }
      }
    } catch {
      // Fallback to initial devices
    }
    return INITIAL_DEVICES;
  });

  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(() => devices[0]?.id || 'ESP32_INA219_01');

  useEffect(() => {
    try {
      localStorage.setItem('voltix_device_fleet', JSON.stringify(devices));
    } catch {
      // Ignore write errors
    }
  }, [devices]);

  const [streamMode, setStreamModeState] = useState<StreamMode>('LIVE');
  const [hardwareState, setHardwareState] = useState<HardwareConnectionState>('DISCONNECTED');
  const [hardwareTransport, setHardwareTransport] = useState<ConnectionTransport>('NONE');
  const [hardwareEndpoint, setHardwareEndpoint] = useState<string>(() =>
    hardwareTelemetryService.getSavedEndpoint()
  );
  const [handshakeInfo, setHandshakeInfo] = useState<HardwareHandshakeInfo | null>(null);
  const [hardwareError, setHardwareError] = useState<HardwareErrorInfo | null>(null);
  const [lastBackendSyncTime, setLastBackendSyncTime] = useState<string | null>(null);
  const [backendSyncWarning, setBackendSyncWarning] = useState<string | null>(null);

  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [isOffline, setIsOffline] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorState, setErrorState] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState<'today' | '7d' | '30d' | 'custom'>('today');
  const [tariffInrPerKwh, setTariffInrPerKwh] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('voltix_tariff_inr');
      const parsed = raw ? Number(raw) : 7.5;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 7.5;
    } catch {
      return 7.5;
    }
  });

  const [oscilloscopeBuffer, setOscilloscopeBuffer] = useState<OscilloscopeBufferPoint[]>(() =>
    createInitialOscilloscopeBuffer(60)
  );
  const [packets, setPackets] = useState<TelemetryPacket[]>(() => createInitialTelemetryPackets());
  const [subPanels] = useState<SubPanelDistribution[]>(INITIAL_SUBPANEL_DISTRIBUTION);
  const [dailyTrends] = useState<DailyTrendPoint[]>(INITIAL_DAILY_TRENDS);
  const [heartbeatSecAgo, setHeartbeatSecAgo] = useState<number>(0);

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId) || devices[0];
  const [reading, setReading] = useState<TelemetryReading>(ZERO_READING);

  const lastPersistMsRef = useRef<number>(0);

  // 1. Auto-detect ESP32 over USB Serial (and saved WebSocket if configured)
  useEffect(() => {
    const cleanupSerial = hardwareTelemetryService.initAutoDetection(115200);
    const savedWs = hardwareTelemetryService.getSavedEndpoint();
    if (savedWs) {
      void hardwareTelemetryService.connect(savedWs);
    }
    return cleanupSerial;
  }, []);

  // 2. Listen to hardware connection state, handshake, and error callbacks
  useEffect(() => {
    const unsubConn = hardwareTelemetryService.onConnectionChange((state, info) => {
      setHardwareState(state);
      setHardwareTransport(hardwareTelemetryService.getTransport());

      if (state === 'CONNECTED') {
        // Physical hardware takes priority over simulation
        setStreamModeState('LIVE');
      }

      if (state === 'DISCONNECTED' || state === 'CONNECTION_LOST') {
        if (state === 'DISCONNECTED') {
          setHandshakeInfo(null);
        }
        setReading((prev) => (prev.isSimulated ? prev : ZERO_READING));
        setDevices((prev) =>
          prev.map((d) =>
            d.isSimulated
              ? d
              : {
                  ...d,
                  powerWatts: 0,
                  voltageV: 0,
                  currentA: 0,
                  powerFactor: d.measurementType === 'DC' ? null : 0,
                  rssiDbm: 0,
                  status: 'OFFLINE',
                  relayClosed: false,
                }
          )
        );
      }

      if (info) {
        if (state === 'CONNECTED') {
          showToast(info, 'check_circle', 'success');
        } else if (state === 'CONNECTION_LOST') {
          showToast(info, 'wifi_off', 'error');
        }
      }
    });

    const unsubHs = hardwareTelemetryService.onHandshake((hs) => {
      setHandshakeInfo(hs);
      if (hs.sensorDetected) {
        setHardwareError(null);
      }
    });

    const unsubErr = hardwareTelemetryService.onError((err) => {
      setHardwareError(err);
      showToast(`${err.code}: ${err.message}`, 'error', 'error');
    });

    return () => {
      unsubConn();
      unsubHs();
      unsubErr();
    };
  }, [showToast]);

  // 3. Receive live telemetry frames from connected ESP32
  useEffect(() => {
    const unsub = hardwareTelemetryService.onTelemetry((payload) => {
      if (!isStreaming) return;

      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}.${String(now.getMilliseconds()).padStart(3, '0')}`;

      setHeartbeatSecAgo(0);
      setHardwareError(null);
      setStreamModeState('LIVE');

      const isDc = payload.measurement_type === 'DC';

      setReading((prev) => {
        const energyDelta = payload.p_active / (3600 * 1000);
        const energyToday =
          payload.energy_kwh > 0
            ? +payload.energy_kwh.toFixed(6)
            : +(prev.energyToday + energyDelta).toFixed(6);

        return {
          deviceId: payload.node_id,
          sensorModel: payload.sensor_model,
          measurementType: payload.measurement_type,
          sourceType: 'PHYSICAL',
          voltage: +payload.v_rms.toFixed(3),
          current: +payload.i_rms.toFixed(4),
          power: +payload.p_active.toFixed(3),
          apparentPower: isDc ? null : +(payload.p_apparent ?? payload.v_rms * payload.i_rms).toFixed(2),
          reactivePower: isDc ? null : +(payload.p_reactive ?? 0).toFixed(2),
          powerFactor: isDc || payload.pf === null ? null : +payload.pf.toFixed(3),
          frequency: isDc || payload.frequency === null ? null : +payload.frequency.toFixed(2),
          energyToday,
          totalRunKwh: +(prev.totalRunKwh + energyDelta).toFixed(6),
          temperatureC: payload.temp_c !== null ? +payload.temp_c.toFixed(1) : null,
          rssiDbm: payload.wifi_rssi !== null ? Math.round(payload.wifi_rssi) : null,
          sequenceId: payload.sequence_id,
          lastUpdated: now.toISOString(),
          isSimulated: false,
        };
      });

      setOscilloscopeBuffer((prevBuf) => {
        const nextBuf = [...prevBuf.slice(1)];
        nextBuf.push({
          timeOffset: 0,
          power: +payload.p_active.toFixed(3),
          voltage: +payload.v_rms.toFixed(3),
        });
        return nextBuf.map((pt, idx) => ({
          ...pt,
          timeOffset: -(nextBuf.length - 1 - idx),
        }));
      });

      setPackets((prevPackets) => {
        const newPacket: TelemetryPacket = {
          id: `pkt_hw_${Date.now()}_${payload.sequence_id}`,
          deviceId: payload.node_id,
          sensorModel: payload.sensor_model,
          measurementType: payload.measurement_type,
          timestamp: timeStr,
          voltage: +payload.v_rms.toFixed(3),
          current: +payload.i_rms.toFixed(4),
          power: +payload.p_active.toFixed(3),
          energyKwh: payload.energy_kwh,
          pf: isDc || payload.pf === null ? null : +payload.pf.toFixed(3),
          freq: isDc || payload.frequency === null ? null : +payload.frequency.toFixed(2),
          rssiDbm: payload.wifi_rssi,
          sequenceId: payload.sequence_id,
          status: payload.v_rms > (isDc ? 6.0 : 253) ? 'WARNING' : 'VALID',
          source: 'HARDWARE',
        };
        return [newPacket, ...prevPackets.slice(0, 19)];
      });

      setDevices((prevDevs) => {
        const targetId = payload.node_id || selectedDeviceId;
        const exists = prevDevs.some((d) => d.id === targetId);
        if (!exists) {
          const newNode: DeviceNode = {
            id: targetId,
            name: `${payload.sensor_model} (${targetId})`,
            mac: hardwareTelemetryService.getLastHandshake()?.mac || '--',
            ip:
              hardwareTelemetryService.getLastHandshake()?.ip ||
              (hardwareTelemetryService.getTransport() === 'USB_SERIAL' ? 'USB Serial' : 'Wi-Fi'),
            hwModel: `ESP32 + ${payload.sensor_model}`,
            sensorInterface: `${payload.sensor_model} (${payload.measurement_type})`,
            sensorTypeKey: isDc ? 'ina219' : 'pzem',
            measurementType: payload.measurement_type,
            location: 'Connected Hardware',
            subLocation: 'Live Feed',
            phase: isDc ? 'DC' : 'PH-A',
            status: 'ONLINE',
            isSimulated: false,
            powerWatts: +payload.p_active.toFixed(3),
            voltageV: +payload.v_rms.toFixed(3),
            currentA: +payload.i_rms.toFixed(4),
            powerFactor: isDc || payload.pf === null ? null : +payload.pf.toFixed(2),
            rssiDbm: payload.wifi_rssi !== null ? Math.round(payload.wifi_rssi) : 0,
            relayClosed: payload.relay_state,
            lastSeenSecAgo: 0,
            firmwareVersion: payload.firmware_version || 'ESP32',
          };
          return [...prevDevs, newNode];
        }

        return prevDevs.map((dev) =>
          dev.id === targetId
            ? {
                ...dev,
                status: 'ONLINE',
                isSimulated: false,
                measurementType: payload.measurement_type,
                sensorInterface: `${payload.sensor_model} (${payload.measurement_type})`,
                powerWatts: +payload.p_active.toFixed(3),
                voltageV: +payload.v_rms.toFixed(3),
                currentA: +payload.i_rms.toFixed(4),
                powerFactor: isDc || payload.pf === null ? null : +payload.pf.toFixed(2),
                rssiDbm: payload.wifi_rssi !== null ? Math.round(payload.wifi_rssi) : dev.rssiDbm,
                relayClosed: payload.relay_state,
                lastSeenSecAgo: 0,
                firmwareVersion: payload.firmware_version || dev.firmwareVersion,
              }
            : dev
        );
      });

      // Persist genuine physical telemetry to FastAPI backend (throttled to <= 1 req/sec)
      const nowMs = Date.now();
      if (nowMs - lastPersistMsRef.current >= 1000) {
        lastPersistMsRef.current = nowMs;
        void telemetryApi
          .ingestTelemetry({
            device_id: payload.node_id,
            voltage_v: payload.v_rms,
            current_a: payload.i_rms,
            power_w: payload.p_active,
            power_factor: isDc ? null : payload.pf,
            frequency_hz: isDc ? null : payload.frequency,
            energy_kwh: payload.energy_kwh,
            sensor_model: payload.sensor_model,
            measurement_type: payload.measurement_type,
            sequence_id: payload.sequence_id,
            rssi_dbm: payload.wifi_rssi !== null ? Math.round(payload.wifi_rssi) : null,
            source_type: 'PHYSICAL',
            timestamp: now.toISOString(),
          })
          .then(() => {
            setLastBackendSyncTime(now.toISOString());
            setBackendSyncWarning(null);
          })
          .catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : 'Backend sync failed';
            setBackendSyncWarning(msg);
          });
      }
    });

    return unsub;
  }, [isStreaming, selectedDeviceId]);

  // 4. Simulation loop: ONLY runs when streamMode === 'SIMULATION' AND physical hardware is NOT connected
  useEffect(() => {
    if (streamMode !== 'SIMULATION' || hardwareState === 'CONNECTED' || !isStreaming) {
      return;
    }

    const interval = window.setInterval(() => {
      setReading((prev) => {
        const next = generateNextReading(prev, true, false);
        const now = new Date();
        const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}.${String(now.getMilliseconds()).padStart(3, '0')}`;

        setOscilloscopeBuffer((prevBuf) => {
          const nextBuf = [...prevBuf.slice(1)];
          nextBuf.push({ timeOffset: 0, power: next.power, voltage: next.voltage });
          return nextBuf.map((pt, idx) => ({ ...pt, timeOffset: -(nextBuf.length - 1 - idx) }));
        });

        setPackets((prevPackets) => [
          {
            id: `pkt_sim_${Date.now()}`,
            deviceId: next.deviceId,
            sensorModel: next.sensorModel,
            measurementType: next.measurementType,
            timestamp: timeStr,
            voltage: next.voltage,
            current: next.current,
            power: next.power,
            energyKwh: next.energyToday,
            pf: next.powerFactor,
            freq: next.frequency,
            status: 'VALID',
            source: 'SIMULATED',
          },
          ...prevPackets.slice(0, 19),
        ]);

        return next;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [streamMode, hardwareState, isStreaming]);

  // 5. Update heartbeat counter when connected
  useEffect(() => {
    if (hardwareState !== 'CONNECTED') {
      setHeartbeatSecAgo(0);
      return;
    }
    const timer = window.setInterval(() => {
      const last = hardwareTelemetryService.getLastTelemetryTime();
      if (last > 0) {
        setHeartbeatSecAgo(+((Date.now() - last) / 1000).toFixed(1));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hardwareState]);

  const setStreamMode = useCallback(
    (mode: StreamMode) => {
      if (mode === 'SIMULATION' && hardwareState === 'CONNECTED') {
        showToast(
          'Disconnect physical ESP32 hardware first before switching to Simulation Mode.',
          'warning',
          'warning'
        );
        return;
      }
      setStreamModeState(mode);
      if (mode === 'LIVE' && hardwareState !== 'CONNECTED') {
        setReading(ZERO_READING);
      }
    },
    [hardwareState, showToast]
  );

  const connectHardware = useCallback(
    async (url?: string): Promise<boolean> => {
      const targetUrl = (url !== undefined ? url : hardwareEndpoint).trim();
      if (!targetUrl) {
        showToast('Please enter your ESP32 WebSocket URL (e.g. ws://192.168.1.50:81)', 'warning', 'warning');
        return false;
      }
      setHardwareEndpoint(targetUrl);
      const success = await hardwareTelemetryService.connect(targetUrl);
      if (!success) {
        showToast('Could not connect to ESP32 WebSocket. Check IP, port 81, and mixed-content rules.', 'wifi_off', 'error');
      }
      return success;
    },
    [hardwareEndpoint, showToast]
  );

  const connectSerial = useCallback(async (baudRate = 115200): Promise<boolean> => {
    return hardwareTelemetryService.connectSerial(baudRate);
  }, []);

  const disconnectHardware = useCallback(() => {
    hardwareTelemetryService.disconnect();
    setReading(ZERO_READING);
    showToast('ESP32 disconnected', 'link_off', 'info');
  }, [showToast]);

  const simulateConnectionLost = useCallback(() => {
    setHardwareState('CONNECTION_LOST');
    setReading(ZERO_READING);
  }, []);

  const toggleStreaming = useCallback(() => {
    setIsStreaming((prev) => {
      const next = !prev;
      showToast(next ? 'Live stream resumed' : 'Live stream paused', next ? 'play_arrow' : 'pause', 'info');
      return next;
    });
  }, [showToast]);

  const clearBuffer = useCallback(() => {
    setOscilloscopeBuffer(createInitialOscilloscopeBuffer(60));
    setPackets([]);
    showToast('Waveform buffer cleared', 'delete_sweep', 'info');
  }, [showToast]);

  const zeroCalibrate = useCallback(
    async (nodeId = selectedDeviceId) => {
      if (hardwareState === 'CONNECTED') {
        hardwareTelemetryService.sendCommand('ZERO_CALIBRATE', nodeId);
        showToast(`Zero-calibrate command sent to ${nodeId}`, 'tune', 'info');
      } else {
        showToast('Connect your ESP32 first to calibrate.', 'info', 'warning');
      }
    },
    [selectedDeviceId, hardwareState, showToast]
  );

  const triggerRelayTripTest = useCallback(() => {
    if (hardwareState === 'CONNECTED') {
      hardwareTelemetryService.sendCommand('TRIP_RELAY', selectedDeviceId);
      showToast(`Relay trip command sent to ${selectedDeviceId}`, 'gavel', 'warning');
    } else {
      showToast('Connect your ESP32 first to control the relay.', 'info', 'warning');
    }
  }, [selectedDeviceId, hardwareState, showToast]);

  const registerDevice = useCallback(
    (input: ProvisionFormInput) => {
      const nextIndex = devices.length + 1;
      const newId = input.hwId || `ESP32_INA219_0${nextIndex}`;
      const isDc = input.sensorType === 'ina219';
      const newDevice: DeviceNode = {
        id: newId,
        name: input.friendlyName,
        mac: '--',
        ip: '--',
        hwModel: isDc ? 'ESP32 + INA219' : 'ESP32 Energy Monitor',
        sensorInterface: isDc ? 'INA219 I2C DC Sensor' : input.sensorType,
        sensorTypeKey: input.sensorType,
        measurementType: isDc ? 'DC' : 'AC',
        location: input.location || 'Lab Bench A',
        subLocation: 'Prototype',
        phase: isDc ? 'DC' : ((input.phase as DeviceNode['phase']) || 'PH-A'),
        status: 'OFFLINE',
        isSimulated: input.fallbackToDemo,
        powerWatts: 0,
        voltageV: 0,
        currentA: 0,
        powerFactor: isDc ? null : 0,
        rssiDbm: 0,
        relayClosed: false,
        lastSeenSecAgo: 0,
        firmwareVersion: '--',
      };

      setDevices((prev) => [...prev, newDevice]);
      showToast(`Device ${newId} added`, 'verified', 'success');
    },
    [devices.length, showToast]
  );

  const syncBackendDevices = useCallback(
    (backendNodes: DeviceNode[]) => {
      setDevices((prevFleet) => {
        if (!backendNodes || backendNodes.length === 0) {
          return prevFleet;
        }
        const merged = backendNodes.map((bNode) => {
          const existing = prevFleet.find((p) => p.id === bNode.id);
          return existing && existing.status === 'ONLINE' && hardwareState === 'CONNECTED'
            ? { ...bNode, ...existing }
            : bNode;
        });
        if (!merged.some((d) => d.id === selectedDeviceId) && merged.length > 0) {
          setSelectedDeviceId(merged[0].id);
        }
        return merged;
      });
    },
    [selectedDeviceId, hardwareState]
  );

  const deregisterDevice = useCallback(
    (id: string) => {
      setDevices((prev) => {
        const remaining = prev.filter((d) => d.id !== id);
        if (selectedDeviceId === id && remaining.length > 0) {
          setSelectedDeviceId(remaining[0].id);
        }
        return remaining;
      });
      showToast(`Device ${id} removed`, 'delete', 'warning');
    },
    [selectedDeviceId, showToast]
  );

  const rebootDevice = useCallback(
    (id: string) => {
      if (hardwareState === 'CONNECTED') {
        hardwareTelemetryService.sendCommand('REBOOT', id);
        showToast(`Reboot command sent to ${id}`, 'restart_alt', 'info');
      } else {
        showToast('Connect your ESP32 first to reboot.', 'info', 'warning');
      }
    },
    [hardwareState, showToast]
  );

  const claimDiscoveredNode = useCallback(
    (discovered: DiscoveredNode) => {
      const nextIndex = devices.length + 1;
      const newId = `ESP32_NODE_0${nextIndex}`;
      const isDc = discovered.sensorType === 'ina219';
      const claimedDevice: DeviceNode = {
        id: newId,
        name: discovered.model,
        mac: discovered.mac,
        ip: discovered.ip,
        hwModel: discovered.model,
        sensorInterface: isDc ? 'INA219 I2C DC Sensor' : 'ESP32 Sensor',
        sensorTypeKey: discovered.sensorType,
        measurementType: isDc ? 'DC' : 'AC',
        location: 'Local Network',
        subLocation: 'Panel',
        phase: isDc ? 'DC' : 'PH-A',
        status: 'OFFLINE',
        isSimulated: false,
        powerWatts: 0,
        voltageV: 0,
        currentA: 0,
        powerFactor: isDc ? null : 0,
        rssiDbm: 0,
        relayClosed: false,
        lastSeenSecAgo: 0,
        firmwareVersion: '--',
      };

      setDevices((prev) => [...prev, claimedDevice]);
      showToast(`Added ${newId}`, 'add_circle', 'success');
    },
    [devices.length, showToast]
  );

  const toggleDeviceRelay = useCallback(
    (id: string) => {
      setDevices((prev) =>
        prev.map((d) => {
          if (d.id === id) {
            const nextRelay = !d.relayClosed;
            if (hardwareState === 'CONNECTED') {
              hardwareTelemetryService.sendCommand(nextRelay ? 'CLOSE_RELAY' : 'TRIP_RELAY', id);
            }
            showToast(
              `${d.name} turned ${nextRelay ? 'On' : 'Off'}`,
              'power_settings_new',
              nextRelay ? 'success' : 'warning'
            );
            return { ...d, relayClosed: nextRelay };
          }
          return d;
        })
      );
    },
    [hardwareState, showToast]
  );

  const updateTariff = useCallback((rate: number) => {
    const valid = Number.isFinite(rate) && rate > 0 ? rate : 7.5;
    setTariffInrPerKwh(valid);
    try {
      localStorage.setItem('voltix_tariff_inr', String(valid));
    } catch {
      // Ignore
    }
  }, []);

  return (
    <TelemetryContext.Provider
      value={{
        devices,
        selectedDeviceId,
        selectedDevice,
        streamMode,
        hardwareState,
        hardwareTransport,
        hardwareEndpoint,
        handshakeInfo,
        hardwareError,
        lastBackendSyncTime,
        backendSyncWarning,
        isSerialSupported: hardwareTelemetryService.isSerialSupported(),
        isStreaming,
        isOffline,
        isLoading,
        errorState,
        timeRange,
        tariffInrPerKwh,
        reading,
        oscilloscopeBuffer,
        packets,
        subPanels,
        dailyTrends,
        heartbeatSecAgo,
        setStreamMode,
        setSelectedDeviceId,
        syncBackendDevices,
        toggleStreaming,
        clearBuffer,
        zeroCalibrate,
        triggerRelayTripTest,
        registerDevice,
        deregisterDevice,
        rebootDevice,
        claimDiscoveredNode,
        setTimeRange,
        setTariffInrPerKwh: updateTariff,
        connectHardware,
        connectSerial,
        disconnectHardware,
        simulateConnectionLost,
        setIsOffline,
        setIsLoading,
        setErrorState,
        toggleDeviceRelay,
      }}
    >
      {children}
    </TelemetryContext.Provider>
  );
};

export function useTelemetry() {
  const context = useContext(TelemetryContext);
  if (!context) {
    throw new Error('useTelemetry must be used within a TelemetryProvider');
  }
  return context;
}
