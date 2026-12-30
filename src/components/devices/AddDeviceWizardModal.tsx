import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Cable,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  RefreshCw,
  ShieldAlert,
  Usb,
  Wifi,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { useTelemetry } from '../../contexts/TelemetryContext';
import { useToast } from '../../contexts/ToastContext';
import { DeviceCreate } from '../../services/api';

interface AddDeviceWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRegisterBackend: (data: DeviceCreate) => Promise<void>;
}

const STEPS = [
  'Connection Method',
  'Device Info',
  'Wiring Guide',
  'Test Connection',
  'Complete',
];

export const AddDeviceWizardModal: React.FC<AddDeviceWizardModalProps> = ({
  isOpen,
  onClose,
  onRegisterBackend,
}) => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const {
    hardwareState,
    handshakeInfo,
    hardwareError,
    heartbeatSecAgo,
    lastBackendSyncTime,
    reading,
    isSerialSupported,
    connectHardware,
    connectSerial,
    setSelectedDeviceId,
  } = useTelemetry();

  const [step, setStep] = useState<number>(1);
  const [connMethod, setConnMethod] = useState<'wifi' | 'usb' | 'gateway'>('wifi');
  const [friendlyName, setFriendlyName] = useState<string>('Lab Bench Monitor');
  const [hwType, setHwType] = useState<'ESP32' | 'ESP32-S3'>('ESP32');
  const [sensorType, setSensorType] = useState<'INA219' | 'PZEM-004T'>('INA219');
  const [location, setLocation] = useState<string>('Lab Bench A');
  const [deviceId, setDeviceId] = useState<string>('ESP32_INA219_01');
  const [wsUrl, setWsUrl] = useState<string>('ws://192.168.1.50:81');
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [registered, setRegistered] = useState<boolean>(false);

  const isConnected = hardwareState === 'CONNECTED';
  const sensorDetected = Boolean(handshakeInfo?.sensorDetected || (isConnected && !reading.isSimulated));
  const freshTelemetry = isConnected && heartbeatSecAgo <= 10;
  const backendSynced = Boolean(lastBackendSyncTime);

  const handleAutoId = (nameVal: string, sensorVal: string) => {
    const slug = nameVal
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 12);
    setDeviceId(`${hwType}_${sensorVal === 'INA219' ? 'INA219' : 'AC'}_${slug || '01'}`);
  };

  const handleRegisterAndTest = async () => {
    setIsTesting(true);
    try {
      await onRegisterBackend({
        device_id: deviceId.trim() || 'ESP32_INA219_01',
        name: friendlyName.trim() || 'Smart Energy Monitor',
        device_type: 'PHYSICAL',
        location: location.trim() || 'Lab Bench A',
        status: 'UNKNOWN',
        firmware_version: sensorType === 'INA219' ? '2.5.0-ina219' : '2.1.4',
      });
      setRegistered(true);
      setSelectedDeviceId(deviceId.trim());
    } catch {
      // Allow testing connection even if already registered
    }

    if (connMethod === 'usb') {
      await connectSerial(115200);
    } else if (connMethod === 'wifi') {
      await connectHardware(wsUrl);
    } else {
      showToast('Run the Python Gateway command shown in Step 1 to stream readings.', 'info', 'info');
    }
    setIsTesting(false);
  };

  const handleFinish = () => {
    onClose();
    navigate('/live-monitoring');
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add Energy Device" maxWidth="max-w-2xl">
      <div className="space-y-5">
        {/* Step Progress */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-[#B7F34A] font-semibold">
              Step {step} of 5 — {STEPS[step - 1]}
            </span>
            <span className="text-[#8997A9]">{Math.round((step / 5) * 100)}%</span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {STEPS.map((label, idx) => {
              const num = idx + 1;
              return (
                <button
                  key={label}
                  type="button"
                  title={label}
                  onClick={() => setStep(num)}
                  className={`h-1.5 rounded-full transition-colors ${
                    num < step ? 'bg-[#39D6C0]' : num === step ? 'bg-[#B7F34A]' : 'bg-[#192638]'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Step Content */}
        <div className="p-5 rounded-2xl bg-[#080E18] border border-white/[0.06] min-h-[250px] space-y-4">
          {step === 1 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[#F3F7F0]">
                How will your device connect?
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setConnMethod('wifi')}
                  className={`p-4 rounded-xl border text-left transition-colors ${
                    connMethod === 'wifi'
                      ? 'bg-[#B7F34A]/10 border-[#B7F34A] text-[#F3F7F0]'
                      : 'bg-[#111C29] border-white/5 text-[#8997A9]'
                  }`}
                >
                  <Wifi className="w-5 h-5 text-[#B7F34A] mb-2" />
                  <div className="font-semibold text-[#F3F7F0]">Wi-Fi</div>
                  <p className="mt-1 text-[11px]">Connect over your local home or lab Wi-Fi.</p>
                </button>

                <button
                  type="button"
                  onClick={() => setConnMethod('usb')}
                  className={`p-4 rounded-xl border text-left transition-colors ${
                    connMethod === 'usb'
                      ? 'bg-[#B7F34A]/10 border-[#B7F34A] text-[#F3F7F0]'
                      : 'bg-[#111C29] border-white/5 text-[#8997A9]'
                  }`}
                >
                  <Usb className="w-5 h-5 text-[#39D6C0] mb-2" />
                  <div className="font-semibold text-[#F3F7F0]">USB Cable</div>
                  <p className="mt-1 text-[11px]">
                    {isSerialSupported ? 'Plug directly into this computer.' : 'Use Chrome or Edge for USB.'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setConnMethod('gateway')}
                  className={`p-4 rounded-xl border text-left transition-colors ${
                    connMethod === 'gateway'
                      ? 'bg-[#B7F34A]/10 border-[#B7F34A] text-[#F3F7F0]'
                      : 'bg-[#111C29] border-white/5 text-[#8997A9]'
                  }`}
                >
                  <Cpu className="w-5 h-5 text-[#FFB95F] mb-2" />
                  <div className="font-semibold text-[#F3F7F0]">Python Gateway</div>
                  <p className="mt-1 text-[11px]">Best when VOLTIX is hosted online (HTTPS).</p>
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4 text-xs">
              <h3 className="text-sm font-semibold text-[#F3F7F0]">Tell us about your device</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[#8997A9] block">Device Name</label>
                  <input
                    type="text"
                    value={friendlyName}
                    onChange={(e) => {
                      setFriendlyName(e.target.value);
                      if (!showAdvanced) handleAutoId(e.target.value, sensorType);
                    }}
                    placeholder="e.g. Desk Solar Prototype"
                    className="w-full px-3 py-2 rounded-xl bg-[#111C29] border border-white/10 text-[#F3F7F0]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[#8997A9] block">Location</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Lab Bench A"
                    className="w-full px-3 py-2 rounded-xl bg-[#111C29] border border-white/10 text-[#F3F7F0]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[#8997A9] block">Hardware Board</label>
                  <select
                    value={hwType}
                    onChange={(e) => setHwType(e.target.value as 'ESP32' | 'ESP32-S3')}
                    className="w-full px-3 py-2 rounded-xl bg-[#111C29] border border-white/10 text-[#F3F7F0]"
                  >
                    <option value="ESP32">ESP32 Development Board</option>
                    <option value="ESP32-S3">ESP32-S3</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[#8997A9] block">Energy Sensor</label>
                  <select
                    value={sensorType}
                    onChange={(e) => {
                      const val = e.target.value as 'INA219' | 'PZEM-004T';
                      setSensorType(val);
                      if (!showAdvanced) handleAutoId(friendlyName, val);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#111C29] border border-white/10 text-[#F3F7F0]"
                  >
                    <option value="INA219">INA219 (5V DC Prototype)</option>
                    <option value="PZEM-004T">PZEM-004T (AC Meter)</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAdvanced((p) => !p)}
                className="inline-flex items-center gap-1 text-[#8997A9] hover:text-[#F3F7F0]"
              >
                {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>Advanced Configuration</span>
              </button>

              {showAdvanced && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-[#111C29] border border-white/10">
                  <div className="space-y-1">
                    <label className="text-[#8997A9] block font-mono">Device ID</label>
                    <input
                      type="text"
                      value={deviceId}
                      onChange={(e) => setDeviceId(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-[#080E18] border border-white/10 font-mono text-[#F3F7F0]"
                    />
                  </div>
                  {connMethod === 'wifi' && (
                    <div className="space-y-1">
                      <label className="text-[#8997A9] block font-mono">Device Address (WebSocket)</label>
                      <input
                        type="text"
                        value={wsUrl}
                        onChange={(e) => setWsUrl(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-[#080E18] border border-white/10 font-mono text-[#F3F7F0]"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-[#F3F7F0] flex items-center gap-2">
                <Cable className="w-4 h-4 text-[#B7F34A]" />
                <span>Connect the ESP32 + INA219 Wires</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#111C29] border border-white/5 space-y-1.5">
                  <div className="font-semibold text-[#39D6C0]">1. Sensor Power & Data</div>
                  <div className="text-[#8997A9]">Connect <strong className="text-[#F3F7F0]">VCC</strong> → ESP32 <strong className="text-[#F3F7F0]">3.3V</strong></div>
                  <div className="text-[#8997A9]">Connect <strong className="text-[#F3F7F0]">GND</strong> → ESP32 <strong className="text-[#F3F7F0]">GND</strong></div>
                  <div className="text-[#8997A9]">Connect <strong className="text-[#F3F7F0]">SDA</strong> → <strong className="text-[#F3F7F0]">GPIO 21</strong></div>
                  <div className="text-[#8997A9]">Connect <strong className="text-[#F3F7F0]">SCL</strong> → <strong className="text-[#F3F7F0]">GPIO 22</strong></div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#111C29] border border-white/5 space-y-1.5">
                  <div className="font-semibold text-[#B7F34A]">2. 5V DC Load Circuit</div>
                  <div className="text-[#8997A9]"><strong className="text-[#F3F7F0]">5V (+)</strong> → INA219 <strong className="text-[#F3F7F0]">VIN+</strong></div>
                  <div className="text-[#8997A9]">INA219 <strong className="text-[#F3F7F0]">VIN−</strong> → <strong className="text-[#F3F7F0]">LED / Load (+)</strong></div>
                  <div className="text-[#8997A9]"><strong className="text-[#F3F7F0]">Load (−)</strong> → <strong className="text-[#F3F7F0]">5V (−) & GND</strong></div>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#FF6B6B]/10 border border-[#FF6B6B]/30 text-[#FF6B6B] flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Safety Warning:</strong> Only use low-voltage DC (such as 5V USB/bench supply). Never connect this INA219 prototype to 230V AC mains power.
                </span>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[#F3F7F0]">Test Your Connection</h3>
                  <p className="text-[#8997A9] mt-0.5">
                    We will register <span className="font-mono text-[#F3F7F0]">{deviceId}</span> and verify live data.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isTesting}
                  onClick={() => void handleRegisterAndTest()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B7F34A] text-[#080E18] font-semibold hover:opacity-90 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
                  <span>{isTesting ? 'Testing...' : 'Register & Test'}</span>
                </button>
              </div>

              {connMethod === 'wifi' && (
                <div className="flex items-center gap-2">
                  <span className="text-[#8997A9]">Device Address:</span>
                  <input
                    type="text"
                    value={wsUrl}
                    onChange={(e) => setWsUrl(e.target.value)}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[#111C29] border border-white/10 font-mono text-[#F3F7F0]"
                  />
                </div>
              )}

              {connMethod === 'gateway' && (
                <code className="block p-3 rounded-xl bg-[#111C29] text-[#39D6C0] font-mono border border-white/5">
                  python gateway/voltix_gateway.py --ws {wsUrl} --api http://localhost:8000/api
                </code>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-[#111C29] border border-white/5 flex items-center justify-between">
                  <span className="text-[#8997A9]">1. Device Registered</span>
                  <CheckCircle2 className={`w-4 h-4 ${registered ? 'text-[#39D6C0]' : 'text-[#8997A9]/40'}`} />
                </div>
                <div className="p-3 rounded-xl bg-[#111C29] border border-white/5 flex items-center justify-between">
                  <span className="text-[#8997A9]">2. ESP32 Reachable</span>
                  <CheckCircle2 className={`w-4 h-4 ${isConnected ? 'text-[#B7F34A]' : 'text-[#8997A9]/40'}`} />
                </div>
                <div className="p-3 rounded-xl bg-[#111C29] border border-white/5 flex items-center justify-between">
                  <span className="text-[#8997A9]">3. Sensor Detected</span>
                  <CheckCircle2 className={`w-4 h-4 ${sensorDetected ? 'text-[#B7F34A]' : 'text-[#8997A9]/40'}`} />
                </div>
                <div className="p-3 rounded-xl bg-[#111C29] border border-white/5 flex items-center justify-between">
                  <span className="text-[#8997A9]">4. Live & Synced</span>
                  <CheckCircle2 className={`w-4 h-4 ${freshTelemetry && backendSynced ? 'text-[#B7F34A]' : 'text-[#8997A9]/40'}`} />
                </div>
              </div>

              {hardwareError && (
                <div className="p-3 rounded-xl bg-[#FF6B6B]/10 border border-[#FF6B6B]/30 text-[#FF6B6B]">
                  {hardwareError.message}
                </div>
              )}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4 text-xs">
              <h3 className="text-sm font-semibold text-[#F3F7F0]">
                {isConnected ? 'Your Device is Live!' : 'Setup Saved'}
              </h3>
              <p className="text-[#8997A9]">
                {isConnected
                  ? `Receiving real ${reading.measurementType} readings from ${reading.deviceId}.`
                  : 'Your device is saved. Once your ESP32 is powered on and connected, live readings will appear automatically.'}
              </p>

              {isConnected && !reading.isSimulated && (
                <div className="grid grid-cols-3 gap-3 font-mono">
                  <div className="p-3 rounded-xl bg-[#111C29] border border-white/5">
                    <div className="text-[#8997A9]">Voltage</div>
                    <div className="text-base font-bold text-[#39D6C0] mt-1">{reading.voltage.toFixed(2)} V</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#111C29] border border-white/5">
                    <div className="text-[#8997A9]">Current</div>
                    <div className="text-base font-bold text-[#B7F34A] mt-1">{reading.current.toFixed(3)} A</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#111C29] border border-white/5">
                    <div className="text-[#8997A9]">Power</div>
                    <div className="text-base font-bold text-[#FFB95F] mt-1">{reading.power.toFixed(3)} W</div>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleFinish}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B7F34A] text-[#080E18] font-semibold"
              >
                <Activity className="w-4 h-4" />
                <span>Open Live Dashboard</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#192638] text-[#F3F7F0] text-xs disabled:opacity-40"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B7F34A] text-[#080E18] font-semibold text-xs"
            >
              <span>Continue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#39D6C0] text-[#080E18] font-semibold text-xs"
            >
              <span>Done</span>
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
};
