import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  AlertTriangle,
  Cpu,
  Cable,
  Wifi,
  Usb,
  ShieldAlert,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Activity,
  HelpCircle,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { useTelemetry } from '../../contexts/TelemetryContext';
import { deviceApi } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';

interface HardwareWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const STEPS = [
  'Hardware Type',
  'Wiring Guide',
  'Firmware Check',
  'Wi-Fi & Identity',
  'Gateway Address',
  'Test Connectivity',
  'Sensor Detection',
  'Wait for Packet',
  'Confirm Reading',
  'Live Dashboard',
];

export const HardwareWizardModal: React.FC<HardwareWizardModalProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const {
    hardwareEndpoint,
    hardwareState,
    handshakeInfo,
    hardwareError,
    reading,
    isSerialSupported,
    connectHardware,
    connectSerial,
  } = useTelemetry();

  const [step, setStep] = useState<number>(1);
  const [hwType, setHwType] = useState<'esp32-ina219' | 'esp32-ac'>('esp32-ina219');
  const [deviceId, setDeviceId] = useState<string>('ESP32_INA219_01');
  const [wsUrl, setWsUrl] = useState<string>(hardwareEndpoint || 'ws://192.168.1.50:81');
  const [connMethod, setConnMethod] = useState<'websocket' | 'usb_serial' | 'python_gateway'>('websocket');
  const [testing, setTesting] = useState<boolean>(false);
  const [registering, setRegistering] = useState<boolean>(false);
  const [showTroubleshooting, setShowTroubleshooting] = useState<boolean>(false);

  const isConnected = hardwareState === 'CONNECTED';
  const hasPhysicalPacket = isConnected && !reading.isSimulated && reading.sourceType === 'PHYSICAL';
  const sensorDetected = Boolean(handshakeInfo?.sensorDetected || hasPhysicalPacket);

  const handleRegisterBackend = async () => {
    setRegistering(true);
    try {
      await deviceApi.createDevice({
        device_id: deviceId.trim() || 'ESP32_INA219_01',
        name: 'ESP32 + INA219 DC Prototype',
        device_type: 'PHYSICAL',
        location: 'Lab Bench A',
        status: 'UNKNOWN',
        firmware_version: '2.5.0-ina219',
      });
      showToast(`Registered ${deviceId} as PHYSICAL in backend`, 'check_circle', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Registration error';
      if (msg.toLowerCase().includes('already exists') || msg.includes('409')) {
        showToast(`${deviceId} is already registered in backend`, 'info', 'info');
      } else {
        showToast(msg, 'error', 'error');
      }
    } finally {
      setRegistering(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    if (connMethod === 'usb_serial') {
      await connectSerial(115200);
    } else if (connMethod === 'websocket') {
      await connectHardware(wsUrl);
    }
    setTesting(false);
  };

  const handleFinish = () => {
    onClose();
    navigate('/live-monitoring');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="ESP32 + INA219 Hardware Connection Wizard"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Progress Header */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-[#4CD7F6] font-semibold">
              STEP {step} OF 10 — {STEPS[step - 1].toUpperCase()}
            </span>
            <button
              type="button"
              onClick={() => setShowTroubleshooting((p) => !p)}
              className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-[#F1F5F9]"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>{showTroubleshooting ? 'Hide' : 'Show'} Troubleshooting</span>
            </button>
          </div>
          <div className="grid grid-cols-10 gap-1">
            {STEPS.map((label, idx) => {
              const sNum = idx + 1;
              return (
                <button
                  key={label}
                  type="button"
                  title={`${sNum}. ${label}`}
                  onClick={() => setStep(sNum)}
                  className={`h-1.5 rounded-full transition-colors ${
                    sNum < step
                      ? 'bg-[#4EDEA3]'
                      : sNum === step
                      ? 'bg-[#4CD7F6]'
                      : 'bg-[#171F33]'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Troubleshooting Drawer */}
        {showTroubleshooting && (
          <div className="p-4 rounded-xl bg-[#0B1326] border border-[#FFB95F]/30 text-xs space-y-1.5 text-[#94A3B8]">
            <div className="font-semibold text-[#FFB95F] mb-1">Common Issues & Fixes</div>
            <div>• <strong className="text-[#F1F5F9]">Wrong IP / Timeout:</strong> Check Serial Monitor (115200 baud) for the ESP32 IP; ensure laptop & ESP32 are on the same Wi-Fi (2.4 GHz).</div>
            <div>• <strong className="text-[#F1F5F9]">Sensor Not Detected:</strong> Verify INA219 VCC→3V3, GND→GND, SDA→GPIO21, SCL→GPIO22 (or your board&apos;s I2C pins in `config.h`).</div>
            <div>• <strong className="text-[#F1F5F9]">HTTPS Mixed Content:</strong> On deployed HTTPS sites, browsers block `ws://192.168.x.x`. Run `python gateway/voltix_gateway.py --ws ws://&lt;IP&gt;:81`.</div>
            <div>• <strong className="text-[#F1F5F9]">Backend Unavailable:</strong> Start FastAPI via `uvicorn app.main:app --reload` in `backend/`.</div>
          </div>
        )}

        {/* Step Body */}
        <div className="p-4 rounded-xl bg-[#131B2E] border border-white/5 min-h-[240px]">
          {step === 1 && (
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">Select Hardware Setup</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setHwType('esp32-ina219')}
                  className={`p-4 rounded-xl border text-left transition-colors ${
                    hwType === 'esp32-ina219'
                      ? 'bg-[#4CD7F6]/10 border-[#4CD7F6] text-[#F1F5F9]'
                      : 'bg-[#171F33] border-white/5 text-[#94A3B8]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <Cpu className="w-4 h-4 text-[#4CD7F6]" />
                    <span>ESP32 + INA219 (Default)</span>
                  </div>
                  <p className="text-xs text-[#94A3B8] mt-1">
                    5V DC low-voltage prototype over I2C. Measures DC bus voltage, current, power, and energy.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setHwType('esp32-ac')}
                  className={`p-4 rounded-xl border text-left transition-colors ${
                    hwType === 'esp32-ac'
                      ? 'bg-[#4CD7F6]/10 border-[#4CD7F6] text-[#F1F5F9]'
                      : 'bg-[#171F33] border-white/5 text-[#94A3B8]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <Activity className="w-4 h-4 text-[#FFB95F]" />
                    <span>ESP32 + AC Meter (PZEM/CT)</span>
                  </div>
                  <p className="text-xs text-[#94A3B8] mt-1">
                    AC RMS voltage, current, power factor, and line frequency.
                  </p>
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-[#F1F5F9] flex items-center gap-2">
                <Cable className="w-4 h-4 text-[#4CD7F6]" />
                <span>INA219 Wiring & Load Path</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
                <div className="p-3 rounded-lg bg-[#0B1326] border border-white/5 space-y-1">
                  <div className="text-[#4CD7F6] font-semibold mb-1">I2C & Power Pins</div>
                  <div>INA219 VCC → ESP32 3V3</div>
                  <div>INA219 GND → ESP32 GND</div>
                  <div>INA219 SDA → ESP32 GPIO21</div>
                  <div>INA219 SCL → ESP32 GPIO22</div>
                </div>
                <div className="p-3 rounded-lg bg-[#0B1326] border border-white/5 space-y-1">
                  <div className="text-[#4EDEA3] font-semibold mb-1">5V DC Load Measurement Path</div>
                  <div>5V Supply (+) → INA219 VIN+</div>
                  <div>INA219 VIN− → LED / Resistor (+)</div>
                  <div>Load (−) → 5V Supply (−) / GND</div>
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#FF6B6B]/10 border border-[#FF6B6B]/30 text-[#FF6B6B] flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Safety: Never connect this 5V DC INA219 prototype directly to 230V AC household mains. Verify polarity before powering on.
                </span>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3 text-xs text-[#94A3B8]">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">Verify ESP32 Firmware</h3>
              <p>Flash the dedicated INA219 firmware located at:</p>
              <code className="block p-2.5 rounded-lg bg-[#0B1326] text-[#4CD7F6] font-mono border border-white/5">
                firmware/esp32_ina219/esp32_ina219.ino
              </code>
              <p>Required Arduino libraries (or use `platformio.ini` in the same folder):</p>
              <ul className="list-disc pl-5 space-y-1 text-[#F1F5F9]">
                <li>Adafruit INA219</li>
                <li>WebSockets (Links2004 / Markus Sattler)</li>
                <li>ArduinoJson (v6 or v7)</li>
              </ul>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">Configure Wi-Fi & Register Device Identity</h3>
              <p className="text-[#94A3B8]">
                Copy `firmware/esp32_ina219/config.example.h` to `config.h`, enter your Wi-Fi SSID/password, and set `DEVICE_ID`.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="text"
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                  placeholder="ESP32_INA219_01"
                  className="flex-1 px-3 py-2 rounded-lg bg-[#0B1326] border border-white/10 text-[#F1F5F9] font-mono text-xs"
                />
                <button
                  type="button"
                  disabled={registering}
                  onClick={() => void handleRegisterBackend()}
                  className="px-4 py-2 rounded-lg bg-[#4CD7F6] text-[#0B1326] font-semibold text-xs hover:opacity-90 disabled:opacity-50"
                >
                  {registering ? 'Registering...' : 'Register Physical Device in Backend'}
                </button>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">Select Connection Method</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setConnMethod('websocket')}
                  className={`p-3 rounded-lg border text-left ${
                    connMethod === 'websocket' ? 'border-[#4CD7F6] bg-[#4CD7F6]/10' : 'border-white/5 bg-[#171F33]'
                  }`}
                >
                  <Wifi className="w-4 h-4 text-[#4CD7F6] mb-1" />
                  <div className="font-semibold text-[#F1F5F9]">Local Wi-Fi WS</div>
                  <div className="text-[11px] text-[#94A3B8]">Local HTTP dev only</div>
                </button>
                <button
                  type="button"
                  onClick={() => setConnMethod('usb_serial')}
                  className={`p-3 rounded-lg border text-left ${
                    connMethod === 'usb_serial' ? 'border-[#4CD7F6] bg-[#4CD7F6]/10' : 'border-white/5 bg-[#171F33]'
                  }`}
                >
                  <Usb className="w-4 h-4 text-[#4EDEA3] mb-1" />
                  <div className="font-semibold text-[#F1F5F9]">USB-C Serial</div>
                  <div className="text-[11px] text-[#94A3B8]">{isSerialSupported ? 'Chrome/Edge ready' : 'Unsupported browser'}</div>
                </button>
                <button
                  type="button"
                  onClick={() => setConnMethod('python_gateway')}
                  className={`p-3 rounded-lg border text-left ${
                    connMethod === 'python_gateway' ? 'border-[#4CD7F6] bg-[#4CD7F6]/10' : 'border-white/5 bg-[#171F33]'
                  }`}
                >
                  <Cpu className="w-4 h-4 text-[#FFB95F] mb-1" />
                  <div className="font-semibold text-[#F1F5F9]">Python Gateway</div>
                  <div className="text-[11px] text-[#94A3B8]">Required for Vercel HTTPS</div>
                </button>
              </div>

              {connMethod === 'websocket' && (
                <input
                  type="text"
                  value={wsUrl}
                  onChange={(e) => setWsUrl(e.target.value)}
                  placeholder="ws://192.168.1.50:81"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1326] border border-white/10 text-[#F1F5F9] font-mono text-xs"
                />
              )}

              {connMethod === 'python_gateway' && (
                <code className="block p-3 rounded-lg bg-[#0B1326] text-[#4EDEA3] font-mono border border-white/5">
                  python gateway/voltix_gateway.py --ws {wsUrl} --api https://YOUR_BACKEND/api
                </code>
              )}
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4 text-xs">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">Test Connectivity</h3>
              <p className="text-[#94A3B8]">
                Click below to open the transport link and send the VOLTIX handshake. Status only becomes CONNECTED after handshake and valid telemetry.
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={testing || connMethod === 'python_gateway'}
                  onClick={() => void handleTestConnection()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4CD7F6] text-[#0B1326] font-semibold disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${testing ? 'animate-spin' : ''}`} />
                  <span>{connMethod === 'usb_serial' ? 'Select USB Port & Connect' : 'Connect WebSocket'}</span>
                </button>
                <span className="font-mono text-[#F1F5F9]">State: {hardwareState}</span>
              </div>
              {hardwareError && (
                <div className="p-3 rounded-lg bg-[#FF6B6B]/10 border border-[#FF6B6B]/30 text-[#FF6B6B]">
                  {hardwareError.code}: {hardwareError.message}
                </div>
              )}
            </div>
          )}

          {step === 7 && (
            <div className="space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">Verify INA219 Sensor Detection</h3>
              <div className="p-4 rounded-xl bg-[#0B1326] border border-white/5 flex items-center gap-3">
                {sensorDetected ? (
                  <CheckCircle2 className="w-6 h-6 text-[#4EDEA3] shrink-0" />
                ) : (
                  <AlertTriangle className="w-6 h-6 text-[#FFB95F] shrink-0" />
                )}
                <div>
                  <div className="font-semibold text-[#F1F5F9]">
                    {sensorDetected
                      ? `Sensor Detected: ${handshakeInfo?.sensorModel || reading.sensorModel}`
                      : 'Waiting for INA219 sensor_detected confirmation...'}
                  </div>
                  <div className="text-[#94A3B8] mt-0.5">
                    {sensorDetected
                      ? `Device ${handshakeInfo?.deviceId || reading.deviceId} (${handshakeInfo?.measurementType || reading.measurementType}) ready.`
                      : 'If ESP32 reports SENSOR_NOT_DETECTED, check SDA/SCL pins and 3V3 power.'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 8 && (
            <div className="space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">Waiting for Valid Telemetry Packet</h3>
              <div className="p-4 rounded-xl bg-[#0B1326] border border-white/5">
                {hasPhysicalPacket ? (
                  <div className="flex items-center gap-2 text-[#4EDEA3] font-semibold">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Valid physical telemetry packet received! Sequence #{reading.sequenceId ?? 1}</span>
                  </div>
                ) : (
                  <div className="text-[#94A3B8]">
                    No valid physical telemetry packet received yet. Current state: <span className="font-mono text-[#F1F5F9]">{hardwareState}</span>.
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 9 && (
            <div className="space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">Confirm First Physical Reading</h3>
              {hasPhysicalPacket ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                  <div className="p-3 rounded-lg bg-[#0B1326] border border-white/5">
                    <div className="text-[#94A3B8]">Voltage (DC)</div>
                    <div className="text-lg font-bold text-[#4CD7F6] mt-1">{reading.voltage.toFixed(2)} V</div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#0B1326] border border-white/5">
                    <div className="text-[#94A3B8]">Current (DC)</div>
                    <div className="text-lg font-bold text-[#4EDEA3] mt-1">{reading.current.toFixed(3)} A</div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#0B1326] border border-white/5">
                    <div className="text-[#94A3B8]">Power</div>
                    <div className="text-lg font-bold text-[#FFB95F] mt-1">{reading.power.toFixed(3)} W</div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#0B1326] border border-white/5">
                    <div className="text-[#94A3B8]">Energy</div>
                    <div className="text-lg font-bold text-[#F1F5F9] mt-1">{reading.energyToday.toFixed(5)} kWh</div>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-lg bg-[#0B1326] text-[#94A3B8]">
                  Waiting for physical readings. Connect your ESP32 in Step 6 first.
                </div>
              )}
            </div>
          )}

          {step === 10 && (
            <div className="space-y-4 text-xs">
              <h3 className="text-sm font-semibold text-[#F1F5F9]">Ready for Live Monitoring</h3>
              <p className="text-[#94A3B8]">
                {hasPhysicalPacket
                  ? 'Your ESP32 + INA219 is streaming verified DC telemetry and syncing to the VOLTIX backend.'
                  : 'You can open Live Monitoring now to inspect connection status, packets, and sensor diagnostics.'}
              </p>
              <button
                type="button"
                onClick={handleFinish}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#4EDEA3] text-[#0B1326] font-semibold"
              >
                <Activity className="w-4 h-4" />
                <span>Open Live Monitoring Dashboard</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between pt-2 border-t border-white/5">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#171F33] text-[#F1F5F9] text-xs disabled:opacity-40"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Previous</span>
          </button>

          {step < 10 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(10, s + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4CD7F6] text-[#0B1326] font-semibold text-xs"
            >
              <span>Next</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4EDEA3] text-[#0B1326] font-semibold text-xs"
            >
              <span>Go to Live Monitoring</span>
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
};
