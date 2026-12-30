import React from 'react';
import { Radar, Usb, Wifi, Info } from 'lucide-react';
import { Modal } from '../common/Modal';
import { useTelemetry } from '../../contexts/TelemetryContext';

interface SubnetScanModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SubnetScanModal: React.FC<SubnetScanModalProps> = ({ isOpen, onClose }) => {
  const { connectSerial, isSerialSupported } = useTelemetry();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Local Network Device Discovery"
      maxWidth="max-w-lg"
    >
      <div className="space-y-4 text-xs">
        <div className="p-3.5 rounded-xl bg-[#FFB95F]/10 border border-[#FFB95F]/30 flex items-start gap-2.5 text-[#FFB95F]">
          <Radar className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Automatic LAN / mDNS Discovery Unavailable in Browser</div>
            <p className="text-[#94A3B8] mt-1 leading-relaxed">
              Web browsers restrict raw UDP/mDNS and ARP subnet scanning for security. VOLTIX does not display fake discovered devices.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#131B2E] border border-white/5 space-y-2.5 text-[#94A3B8]">
          <div className="font-semibold text-[#F1F5F9] flex items-center gap-1.5">
            <Info className="w-4 h-4 text-[#4CD7F6]" />
            <span>How to find & connect your ESP32 + INA219:</span>
          </div>
          <div className="flex items-start gap-2">
            <Usb className="w-4 h-4 text-[#4EDEA3] shrink-0 mt-0.5" />
            <span>
              <strong>USB-C Serial:</strong> Plug your ESP32 into your laptop via USB-C and click Connect USB below (or check Arduino/PlatformIO Serial Monitor at 115200 baud for its Wi-Fi IP).
            </span>
          </div>
          <div className="flex items-start gap-2">
            <Wifi className="w-4 h-4 text-[#4CD7F6] shrink-0 mt-0.5" />
            <span>
              <strong>Wi-Fi WebSocket:</strong> Once you have the ESP32 IP, enter <code className="text-[#F1F5F9]">ws://&lt;ESP32_IP&gt;:81</code> in Live Monitoring or the Hardware Wizard.
            </span>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          {isSerialSupported && (
            <button
              type="button"
              onClick={() => {
                void connectSerial(115200);
                onClose();
              }}
              className="px-4 py-2 rounded-xl bg-[#4EDEA3] text-[#0B1326] font-semibold"
            >
              Connect via USB Serial
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#171F33] text-[#F1F5F9] border border-white/10"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};
