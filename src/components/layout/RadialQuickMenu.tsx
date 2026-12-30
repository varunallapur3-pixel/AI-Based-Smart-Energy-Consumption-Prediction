import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BrainCircuit,
  Cpu,
  LayoutDashboard,
  X,
} from 'lucide-react';

interface RadialQuickMenuProps {
  isOpen: boolean;
  onClose: () => void;
}

const ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, angleDeg: -90 },
  { to: '/live-monitoring', label: 'Live Monitor', icon: Activity, angleDeg: -18 },
  { to: '/energy-analytics', label: 'Analytics', icon: BarChart3, angleDeg: 54 },
  { to: '/ai-predictions', label: 'AI Forecast', icon: BrainCircuit, angleDeg: 126 },
  { to: '/device-management', label: 'Devices', icon: Cpu, angleDeg: 198 },
];

export const RadialQuickMenu: React.FC<RadialQuickMenuProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const radius = 120;

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#080E18]/80 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Radial Quick Navigation Menu"
    >
      <div
        className="voltix-modal-enter relative w-[320px] h-[320px] rounded-full border border-white/10 bg-[#111C29]/90 shadow-[0_0_60px_-15px_rgba(183,243,74,0.2)] flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Center Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close radial menu"
          className="w-16 h-16 rounded-full bg-[#192638] border border-[#B7F34A]/40 text-[#B7F34A] flex flex-col items-center justify-center hover:bg-[#22324a] transition-colors shadow-lg"
        >
          <X className="w-5 h-5" />
          <span className="text-[9px] font-mono uppercase mt-0.5">Close</span>
        </button>

        {/* Radial Nodes */}
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const rad = (item.angleDeg * Math.PI) / 180;
          const x = Math.cos(rad) * radius;
          const y = Math.sin(rad) * radius;
          return (
            <button
              key={item.to}
              type="button"
              onClick={() => {
                navigate(item.to);
                onClose();
              }}
              style={{
                transform: `translate(${x}px, ${y}px)`,
              }}
              className="absolute w-20 h-20 -ml-10 -mt-10 rounded-2xl bg-[#192638] hover:bg-[#B7F34A] text-[#F3F7F0] hover:text-[#080E18] border border-white/10 hover:border-[#B7F34A] flex flex-col items-center justify-center gap-1 transition-all duration-150 shadow-xl"
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-mono font-semibold">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
