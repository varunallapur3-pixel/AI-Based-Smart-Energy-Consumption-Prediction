/**
 * VOLTIX Physical Hardware Telemetry Service
 *
 * Supports genuine live telemetry streaming from ESP32 + INA219 (DC) or AC meters over:
 * 1. Wi-Fi WebSocket (ws://<ESP32_IP>:81 or wss:// relay)
 * 2. USB Serial (Web Serial API at 115200 baud)
 *
 * Strictly enforces:
 * - Handshake / valid telemetry verification before reporting CONNECTED
 * - Bounded exponential backoff reconnection on unexpected drops
 * - Heartbeat ping/pong and stale-data detection
 * - Sensor-aware parsing (no fabricated AC values for INA219 DC sensors)
 */

import {
  HardwareConnectionState,
  ESP32MqttTelemetryPayload,
  ESP32CommandPayload,
  MeasurementType,
} from '../types/telemetry';

export interface HardwareHandshakeInfo {
  deviceId: string;
  sensorModel: string;
  measurementType: MeasurementType;
  firmwareVersion: string;
  sensorDetected: boolean;
  ip?: string;
  mac?: string;
}

export interface HardwareErrorInfo {
  code: string;
  message: string;
  deviceId?: string;
}

type ConnectionCallback = (state: HardwareConnectionState, info?: string) => void;
type TelemetryCallback = (payload: ESP32MqttTelemetryPayload) => void;
type HandshakeCallback = (handshake: HardwareHandshakeInfo) => void;
type ErrorCallback = (err: HardwareErrorInfo) => void;

export type ConnectionTransport = 'NONE' | 'USB_SERIAL' | 'WEBSOCKET';

const SAVED_WS_URL_KEY = 'voltix_hw_ws_url';
const STALE_TIMEOUT_MS = 15000;
const HEARTBEAT_INTERVAL_MS = 10000;
const MAX_RECONNECT_ATTEMPTS = 5;

interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  getInfo?(): { usbVendorId?: number; usbProductId?: number };
}

interface SerialNavigatorLike {
  getPorts(): Promise<SerialPortLike[]>;
  requestPort(options?: { filters?: Array<{ usbVendorId?: number; usbProductId?: number }> }): Promise<SerialPortLike>;
  addEventListener(type: 'connect' | 'disconnect', listener: (ev: Event) => void): void;
  removeEventListener(type: 'connect' | 'disconnect', listener: (ev: Event) => void): void;
}

export class HardwareTelemetryService {
  private socket: WebSocket | null = null;
  private serialPort: SerialPortLike | null = null;
  private serialReader: ReadableStreamDefaultReader<string> | null = null;
  private serialReading = false;
  private transport: ConnectionTransport = 'NONE';
  private connectionState: HardwareConnectionState = 'DISCONNECTED';

  private connectionCallbacks: Set<ConnectionCallback> = new Set();
  private telemetryCallbacks: Set<TelemetryCallback> = new Set();
  private handshakeCallbacks: Set<HandshakeCallback> = new Set();
  private errorCallbacks: Set<ErrorCallback> = new Set();

  private endpointUrl = '';
  private staleTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private manualDisconnect = false;

  private lastTelemetryTime = 0;
  private lastHandshake: HardwareHandshakeInfo | null = null;
  private lastError: HardwareErrorInfo | null = null;
  private sequenceCounter = 0;
  private serialListenersAttached = false;

  constructor() {
    this.connectionState = 'DISCONNECTED';
    try {
      this.endpointUrl = localStorage.getItem(SAVED_WS_URL_KEY) || '';
    } catch {
      this.endpointUrl = '';
    }
  }

  public isSerialSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  public getTransport(): ConnectionTransport {
    return this.transport;
  }

  public getSavedEndpoint(): string {
    return this.endpointUrl;
  }

  public getState(): HardwareConnectionState {
    return this.connectionState;
  }

  public getLastTelemetryTime(): number {
    return this.lastTelemetryTime;
  }

  public getLastHandshake(): HardwareHandshakeInfo | null {
    return this.lastHandshake;
  }

  public getLastError(): HardwareErrorInfo | null {
    return this.lastError;
  }

  public onConnectionChange(cb: ConnectionCallback): () => void {
    this.connectionCallbacks.add(cb);
    queueMicrotask(() => {
      if (this.connectionCallbacks.has(cb)) {
        cb(this.connectionState);
      }
    });
    return () => this.connectionCallbacks.delete(cb);
  }

  public onTelemetry(cb: TelemetryCallback): () => void {
    this.telemetryCallbacks.add(cb);
    return () => this.telemetryCallbacks.delete(cb);
  }

  public onHandshake(cb: HandshakeCallback): () => void {
    this.handshakeCallbacks.add(cb);
    if (this.lastHandshake) {
      queueMicrotask(() => {
        if (this.handshakeCallbacks.has(cb) && this.lastHandshake) {
          cb(this.lastHandshake);
        }
      });
    }
    return () => this.handshakeCallbacks.delete(cb);
  }

  public onError(cb: ErrorCallback): () => void {
    this.errorCallbacks.add(cb);
    return () => this.errorCallbacks.delete(cb);
  }

  private setConnectionState(state: HardwareConnectionState, info?: string) {
    this.connectionState = state;
    this.connectionCallbacks.forEach((cb) => cb(state, info));
  }

  private emitError(err: HardwareErrorInfo) {
    this.lastError = err;
    this.errorCallbacks.forEach((cb) => cb(err));
  }

  private clearTimers() {
    if (this.staleTimer !== null) {
      window.clearTimeout(this.staleTimer);
      this.staleTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private resetStaleWatcher() {
    if (this.staleTimer !== null) {
      window.clearTimeout(this.staleTimer);
    }
    this.staleTimer = window.setTimeout(() => {
      if (this.connectionState === 'CONNECTED') {
        this.setConnectionState(
          'CONNECTION_LOST',
          'No valid telemetry received from ESP32 for >15s. Waiting for next packet...'
        );
      }
    }, STALE_TIMEOUT_MS);
  }

  private startHeartbeat() {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
    }
    this.heartbeatTimer = window.setInterval(() => {
      if (this.transport === 'WEBSOCKET' && this.socket?.readyState === WebSocket.OPEN) {
        try {
          this.socket.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
        } catch {
          // Ignore send errors; stale watcher / onclose will handle drop
        }
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  private scheduleReconnect() {
    if (this.manualDisconnect || !this.endpointUrl) return;
    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.setConnectionState(
        'CONNECTION_LOST',
        `Reconnection failed after ${MAX_RECONNECT_ATTEMPTS} attempts. Check ESP32 power and Wi-Fi.`
      );
      return;
    }

    const delayMs = Math.min(2000 * Math.pow(2, this.reconnectAttempts), 30000);
    this.reconnectAttempts += 1;

    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
    }
    this.reconnectTimer = window.setTimeout(() => {
      if (!this.manualDisconnect && this.connectionState !== 'CONNECTED') {
        void this.connect(this.endpointUrl, true);
      }
    }, delayMs);
  }

  public initAutoDetection(baudRate = 115200): () => void {
    if (!this.isSerialSupported()) {
      return () => {};
    }

    const serial = (navigator as unknown as { serial: SerialNavigatorLike }).serial;

    const tryAutoOpenPairedPort = async () => {
      if (this.connectionState === 'CONNECTED' || this.connectionState === 'CONNECTING') {
        return;
      }
      try {
        const ports = await serial.getPorts();
        if (ports.length > 0) {
          await this.openSerialPort(ports[0], baudRate, true);
        }
      } catch {
        // Ignore auto-open errors
      }
    };

    const handleConnect = () => {
      void tryAutoOpenPairedPort();
    };

    const handleDisconnect = () => {
      if (this.transport === 'USB_SERIAL') {
        void this.closeSerial();
        this.clearTimers();
        this.transport = 'NONE';
        this.lastHandshake = null;
        this.setConnectionState('DISCONNECTED', 'ESP32 USB cable unplugged.');
      }
    };

    if (!this.serialListenersAttached) {
      serial.addEventListener('connect', handleConnect);
      serial.addEventListener('disconnect', handleDisconnect);
      this.serialListenersAttached = true;
    }

    void tryAutoOpenPairedPort();

    return () => {
      serial.removeEventListener('connect', handleConnect);
      serial.removeEventListener('disconnect', handleDisconnect);
      this.serialListenersAttached = false;
    };
  }

  public async connectSerial(baudRate = 115200): Promise<boolean> {
    if (!this.isSerialSupported()) {
      this.setConnectionState(
        'DISCONNECTED',
        'USB Serial is not supported in this browser. Use Chrome/Edge or connect via Wi-Fi WebSocket.'
      );
      return false;
    }

    try {
      const serial = (navigator as unknown as { serial: SerialNavigatorLike }).serial;
      const port = await serial.requestPort();
      return await this.openSerialPort(port, baudRate, false);
    } catch (err) {
      const msg = (err as Error).message || '';
      if (!msg.toLowerCase().includes('no port selected')) {
        this.setConnectionState('DISCONNECTED', `USB connection failed: ${msg}`);
      }
      return false;
    }
  }

  private async openSerialPort(port: SerialPortLike, baudRate: number, isAuto: boolean): Promise<boolean> {
    this.manualDisconnect = false;
    this.clearTimers();
    await this.closeSerial();
    this.closeSocketCleanly();

    this.lastHandshake = null;
    this.lastError = null;
    this.setConnectionState(
      'CONNECTING',
      isAuto ? 'ESP32 detected on USB. Waiting for telemetry...' : 'Opening ESP32 USB Serial port...'
    );

    try {
      await port.open({ baudRate });
      this.serialPort = port;
      this.transport = 'USB_SERIAL';

      // Request handshake over serial
      if (port.writable) {
        try {
          const writer = port.writable.getWriter();
          const encoded = new TextEncoder().encode(JSON.stringify({ type: 'handshake', client: 'VOLTIX_WEB' }) + '\n');
          void writer.write(encoded).finally(() => writer.releaseLock());
        } catch {
          // Ignore write errors
        }
      }

      void this.readSerialLoop(port);
      return true;
    } catch (err) {
      this.transport = 'NONE';
      this.setConnectionState('DISCONNECTED', `Could not open ESP32 USB port: ${(err as Error).message}`);
      return false;
    }
  }

  private async readSerialLoop(port: SerialPortLike) {
    if (!port.readable) return;
    this.serialReading = true;

    const decoder = new TextDecoderStream();
    const pipeDone = port.readable.pipeTo(decoder.writable as WritableStream<Uint8Array>).catch(() => {});
    const reader = decoder.readable.getReader();
    this.serialReader = reader;

    let buffer = '';
    try {
      while (this.serialReading) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          buffer += value;
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed) {
              this.handleInboundLine(trimmed);
            }
          }
        }
      }
    } catch {
      // Port closed or disconnected
    } finally {
      reader.releaseLock();
      this.serialReader = null;
      await pipeDone;
      if (this.transport === 'USB_SERIAL' && !this.manualDisconnect) {
        this.clearTimers();
        this.transport = 'NONE';
        this.setConnectionState('DISCONNECTED', 'ESP32 USB connection closed.');
      }
    }
  }

  private async closeSerial() {
    this.serialReading = false;
    try {
      if (this.serialReader) {
        await this.serialReader.cancel();
        this.serialReader = null;
      }
      if (this.serialPort) {
        await this.serialPort.close();
        this.serialPort = null;
      }
    } catch {
      // Ignore close errors
    }
  }

  private closeSocketCleanly() {
    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onmessage = null;
      this.socket.onerror = null;
      this.socket.onclose = null;
      try {
        this.socket.close();
      } catch {
        // Ignore
      }
      this.socket = null;
    }
  }

  public static validateWsUrl(rawUrl: string): { valid: boolean; normalized: string; error?: string } {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) {
      return { valid: false, normalized: '', error: 'Please enter a WebSocket URL (e.g. ws://192.168.1.50:81).' };
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
        return { valid: false, normalized: trimmed, error: 'URL must start with ws:// or wss://.' };
      }
      if (!parsed.hostname) {
        return { valid: false, normalized: trimmed, error: 'WebSocket URL is missing a valid IP or hostname.' };
      }
      if (typeof window !== 'undefined' && window.location.protocol === 'https:' && parsed.protocol === 'ws:') {
        return {
          valid: false,
          normalized: trimmed,
          error:
            'Blocked by browser Mixed Content policy: HTTPS pages cannot connect to insecure ws:// local IPs. Use the local Python gateway (gateway/voltix_gateway.py) or run VOLTIX locally over HTTP.',
        };
      }
      return { valid: true, normalized: trimmed };
    } catch {
      return { valid: false, normalized: trimmed, error: 'Invalid WebSocket URL format. Example: ws://192.168.1.50:81' };
    }
  }

  public connect(url: string = this.endpointUrl, isReconnect = false): Promise<boolean> {
    return new Promise((resolve) => {
      const validation = HardwareTelemetryService.validateWsUrl(url);
      this.endpointUrl = validation.normalized;

      if (!validation.valid) {
        this.setConnectionState('DISCONNECTED', validation.error);
        return resolve(false);
      }

      try {
        localStorage.setItem(SAVED_WS_URL_KEY, validation.normalized);
      } catch {
        // Ignore storage errors
      }

      this.manualDisconnect = false;
      if (!isReconnect) {
        this.reconnectAttempts = 0;
      }
      this.clearTimers();
      this.closeSocketCleanly();
      void this.closeSerial();
      this.lastHandshake = null;
      this.lastError = null;

      this.setConnectionState('CONNECTING', `Connecting to ESP32 at ${validation.normalized}...`);

      try {
        const ws = new WebSocket(validation.normalized);
        this.socket = ws;
        let settled = false;

        const connectTimeout = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            this.closeSocketCleanly();
            this.transport = 'NONE';
            this.setConnectionState(
              'DISCONNECTED',
              `Connection timed out at ${validation.normalized}. Verify ESP32 power, Wi-Fi, and port 81.`
            );
            resolve(false);
          }
        }, 6000);

        ws.onopen = () => {
          window.clearTimeout(connectTimeout);
          this.transport = 'WEBSOCKET';
          this.reconnectAttempts = 0;
          this.startHeartbeat();
          this.resetStaleWatcher();

          try {
            ws.send(JSON.stringify({ type: 'handshake', client: 'VOLTIX_WEB', timestamp: Date.now() }));
          } catch {
            // Ignore send errors
          }

          // Stay in CONNECTING until handshake_ack or valid telemetry arrives
          this.setConnectionState(
            'CONNECTING',
            `WebSocket open at ${validation.normalized}. Waiting for ESP32 handshake & INA219 telemetry...`
          );

          if (!settled) {
            settled = true;
            resolve(true);
          }
        };

        ws.onmessage = (event) => {
          if (typeof event.data === 'string') {
            this.handleInboundLine(event.data);
          }
        };

        ws.onerror = () => {
          window.clearTimeout(connectTimeout);
          if (!settled) {
            settled = true;
            this.transport = 'NONE';
            this.setConnectionState('DISCONNECTED', `Could not reach ESP32 at ${validation.normalized}.`);
            resolve(false);
          }
        };

        ws.onclose = () => {
          window.clearTimeout(connectTimeout);
          this.clearTimers();

          if (!this.manualDisconnect && this.transport === 'WEBSOCKET') {
            this.transport = 'NONE';
            this.setConnectionState('CONNECTION_LOST', 'ESP32 WebSocket disconnected. Attempting to reconnect...');
            this.scheduleReconnect();
          }
        };
      } catch (err) {
        this.setConnectionState('DISCONNECTED', `WebSocket error: ${(err as Error).message}`);
        resolve(false);
      }
    });
  }

  public disconnect() {
    this.manualDisconnect = true;
    this.reconnectAttempts = 0;
    this.clearTimers();
    this.closeSocketCleanly();
    void this.closeSerial();
    this.transport = 'NONE';
    this.lastHandshake = null;
    this.setConnectionState('DISCONNECTED', 'Disconnected from ESP32.');
  }

  public sendCommand(
    command: ESP32CommandPayload['command'],
    nodeId: string,
    parameters?: Record<string, unknown>
  ): boolean {
    if (this.connectionState !== 'CONNECTED') {
      return false;
    }

    const payload: ESP32CommandPayload = {
      nodeId,
      command,
      parameters,
      issuedAt: new Date().toISOString(),
    };
    const jsonLine = JSON.stringify(payload);

    if (this.transport === 'WEBSOCKET' && this.socket?.readyState === WebSocket.OPEN) {
      try {
        this.socket.send(jsonLine);
        return true;
      } catch {
        return false;
      }
    }

    if (this.transport === 'USB_SERIAL' && this.serialPort?.writable) {
      try {
        const writer = this.serialPort.writable.getWriter();
        const encoded = new TextEncoder().encode(jsonLine + '\n');
        void writer.write(encoded).finally(() => writer.releaseLock());
        return true;
      } catch {
        return false;
      }
    }

    return false;
  }

  private handleInboundLine(raw: string) {
    if (raw.startsWith('{')) {
      try {
        const obj = JSON.parse(raw) as Record<string, unknown>;
        const msgType = typeof obj.type === 'string' ? obj.type.toLowerCase() : '';

        if (msgType === 'handshake_ack') {
          const hs: HardwareHandshakeInfo = {
            deviceId: String(obj.device_id || obj.node_id || 'ESP32_INA219_01'),
            sensorModel: String(obj.sensor_model || 'INA219'),
            measurementType: String(obj.measurement_type || 'DC').toUpperCase() === 'AC' ? 'AC' : 'DC',
            firmwareVersion: String(obj.firmware_version || 'unknown'),
            sensorDetected: obj.sensor_detected !== false,
            ip: typeof obj.ip === 'string' ? obj.ip : undefined,
            mac: typeof obj.mac === 'string' ? obj.mac : undefined,
          };
          this.lastHandshake = hs;
          this.handshakeCallbacks.forEach((cb) => cb(hs));

          if (!hs.sensorDetected) {
            this.emitError({
              code: 'SENSOR_NOT_DETECTED',
              message: `${hs.sensorModel} not detected on I2C bus. Check SDA/SCL wiring.`,
              deviceId: hs.deviceId,
            });
            this.setConnectionState('CONNECTING', `ESP32 reached, but ${hs.sensorModel} sensor not detected.`);
          } else {
            this.lastError = null;
          }
          return;
        }

        if (msgType === 'pong') {
          this.lastTelemetryTime = Date.now();
          this.resetStaleWatcher();
          return;
        }

        if (msgType === 'error') {
          const errInfo: HardwareErrorInfo = {
            code: String(obj.code || 'HARDWARE_ERROR'),
            message: String(obj.message || 'Unknown ESP32 sensor error'),
            deviceId: typeof obj.device_id === 'string' ? obj.device_id : undefined,
          };
          this.emitError(errInfo);
          return;
        }

        if (msgType === 'command_ack') {
          return;
        }

        const data = (
          msgType === 'telemetry' && obj.payload && typeof obj.payload === 'object'
            ? obj.payload
            : obj
        ) as Record<string, unknown>;

        const parsed = this.normalizeTelemetryObject(data);
        if (parsed) {
          this.dispatchTelemetry(parsed);
        }
        return;
      } catch {
        return;
      }
    }

    // Fallback: key-value pairs like "V:5.02 I:0.018 P:0.090"
    const kv: Record<string, number> = {};
    const regex = /([a-zA-Z_]+)\s*[:=]\s*(-?\d+(?:\.\d+)?)/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(raw)) !== null) {
      kv[match[1].toLowerCase()] = parseFloat(match[2]);
    }
    if (Object.keys(kv).length > 0) {
      const parsed = this.normalizeTelemetryObject(kv);
      if (parsed) {
        this.dispatchTelemetry(parsed);
      }
    }
  }

  private dispatchTelemetry(parsed: ESP32MqttTelemetryPayload) {
    this.lastTelemetryTime = Date.now();
    this.lastError = null;
    this.resetStaleWatcher();

    if (this.connectionState !== 'CONNECTED') {
      this.setConnectionState(
        'CONNECTED',
        `Receiving live ${parsed.measurement_type} telemetry from ${parsed.node_id} (${parsed.sensor_model})`
      );
    }

    this.telemetryCallbacks.forEach((cb) => cb(parsed));
  }

  private normalizeTelemetryObject(data: Record<string, unknown>): ESP32MqttTelemetryPayload | null {
    const num = (...keys: string[]): number | undefined => {
      for (const k of keys) {
        const val = data[k];
        if (typeof val === 'number' && Number.isFinite(val)) return val;
        if (typeof val === 'string' && val.trim() !== '' && Number.isFinite(Number(val))) {
          return Number(val);
        }
      }
      return undefined;
    };

    const voltage = num('voltage_v', 'v_rms', 'voltage', 'voltage_rms', 'v', 'volt', 'V');
    const current = num('current_a', 'i_rms', 'current', 'current_rms', 'i', 'amp', 'amps', 'I');
    const power = num('power_w', 'p_active', 'power', 'active_power', 'watts', 'p', 'w', 'P');

    if (voltage === undefined && current === undefined && power === undefined) {
      return null;
    }

    const v = voltage ?? 0;
    const i = current ?? 0;
    if (v < 0 || i < 0 || (power !== undefined && power < 0)) {
      return null;
    }

    const sensorModel =
      (typeof data.sensor_model === 'string' && data.sensor_model) ||
      this.lastHandshake?.sensorModel ||
      'INA219';

    const rawMeas = typeof data.measurement_type === 'string' ? data.measurement_type.toUpperCase() : '';
    const measurementType: MeasurementType =
      rawMeas === 'AC' ? 'AC' : rawMeas === 'DC' ? 'DC' : sensorModel.toUpperCase().includes('INA219') ? 'DC' : 'AC';

    const p = power ?? +(v * i).toFixed(4);
    const pf = measurementType === 'DC' ? null : (num('pf', 'power_factor', 'powerFactor') ?? null);
    const freq = measurementType === 'DC' ? null : (num('frequency_hz', 'frequency', 'freq', 'hz', 'f') ?? null);
    const apparent = measurementType === 'DC' ? null : (num('p_apparent', 'apparent_power', 'va') ?? +(v * i).toFixed(2));
    const reactive =
      measurementType === 'DC' || apparent === null
        ? null
        : (num('p_reactive', 'reactive_power', 'var') ??
          +Math.sqrt(Math.max(0, apparent * apparent - p * p)).toFixed(2));

    const energy = num('energy_kwh', 'energy', 'kwh', 'energyToday', 'e') ?? 0;
    const temp = num('temp_c', 'temperature', 'temp') ?? null;
    const rssi = num('wifi_rssi', 'rssi', 'rssiDbm') ?? null;

    const nodeId =
      (typeof data.device_id === 'string' && data.device_id.trim()) ||
      (typeof data.node_id === 'string' && data.node_id.trim()) ||
      (typeof data.nodeId === 'string' && data.nodeId.trim()) ||
      this.lastHandshake?.deviceId ||
      'ESP32_INA219_01';

    const seq = num('sequence_id', 'seq');
    this.sequenceCounter = seq !== undefined ? Math.floor(seq) : this.sequenceCounter + 1;

    const relayRaw = data.relay_state ?? data.relay ?? data.relayClosed;
    const relayState = typeof relayRaw === 'boolean' ? relayRaw : p > 0 || v > 0;

    return {
      node_id: nodeId,
      sensor_model: sensorModel,
      measurement_type: measurementType,
      timestamp: Date.now(),
      sequence_id: this.sequenceCounter,
      v_rms: v,
      i_rms: i,
      p_active: p,
      p_apparent: apparent,
      p_reactive: reactive,
      pf,
      frequency: freq,
      energy_kwh: energy,
      temp_c: temp,
      wifi_rssi: rssi,
      relay_state: relayState,
      firmware_version: typeof data.firmware_version === 'string' ? data.firmware_version : this.lastHandshake?.firmwareVersion,
    };
  }
}

export const hardwareTelemetryService = new HardwareTelemetryService();
