import React, { useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { OscilloscopeBufferPoint, TelemetryReading } from '../../types/telemetry';
import { StatusPill } from '../common/UiPrimitives';

interface EnergyDialProps {
  reading: TelemetryReading;
  buffer: OscilloscopeBufferPoint[];
  isConnected: boolean;
  sourceLabel: 'PHYSICAL' | 'SIMULATED' | 'STANDBY';
}

/**
 * Interactive Circular Energy Dial:
 * - Drag pointer/touch around the ring (or use Left/Right arrow keys) to scrub the 60s telemetry buffer.
 * - Double-click or press Reset to return to live edge.
 * - Read-only inspection: never modifies actual sensor measurements.
 */
export const EnergyDial: React.FC<EnergyDialProps> = ({
  reading,
  buffer,
  isConnected,
  sourceLabel,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const isDc = reading.measurementType === 'DC';
  const maxIndex = Math.max(0, buffer.length - 1);
  const activePoint = scrubIndex !== null ? buffer[scrubIndex] : null;

  const displayPower = activePoint ? activePoint.power : reading.power;
  const displayVoltage = activePoint ? activePoint.voltage : reading.voltage;
  const displayOffsetLabel = activePoint
    ? `${activePoint.timeOffset}s ago (Inspect)`
    : isConnected
    ? 'LIVE'
    : sourceLabel;

  // Dynamic scale: for 5V DC prototype (~0-5W), or AC (~0-3000W)
  const scaleMax = useMemo(() => {
    const peak = Math.max(...buffer.map((b) => b.power), displayPower, isDc ? 1.0 : 100.0);
    return peak * 1.25;
  }, [buffer, displayPower, isDc]);

  const progressRatio = Math.min(1, Math.max(0, displayPower / Math.max(0.01, scaleMax)));
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio * 0.75); // 270° arc

  const updateFromPointer = (clientX: number, clientY: number) => {
    if (!svgRef.current || buffer.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angleRad = Math.atan2(clientY - cy, clientX - cx);
    // Map angle starting from bottom-left (135 deg) clockwise across 270 deg
    let deg = (angleRad * 180) / Math.PI;
    deg = (deg - 135 + 360) % 360;
    const clamped = Math.min(270, Math.max(0, deg));
    const idx = Math.round((clamped / 270) * maxIndex);
    setScrubIndex(idx);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (buffer.length === 0) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setScrubIndex((prev) => Math.max(0, (prev ?? maxIndex) - 2));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setScrubIndex((prev) => {
        if (prev === null) return null;
        const next = prev + 2;
        return next >= maxIndex ? null : next;
      });
    } else if (e.key === 'Escape' || e.key === 'Home') {
      setScrubIndex(null);
    }
  };

  const scrubAngleDeg =
    135 + ((scrubIndex !== null ? scrubIndex / Math.max(1, maxIndex) : progressRatio) * 270);
  const knobRad = (scrubAngleDeg * Math.PI) / 180;
  const knobX = 110 + radius * Math.cos(knobRad);
  const knobY = 110 + radius * Math.sin(knobRad);

  return (
    <div className="voltix-glass p-5 rounded-2xl flex flex-col items-center justify-between gap-3">
      <div className="w-full flex items-center justify-between">
        <div>
          <h2 className="font-headline-md text-base font-semibold text-[#F3F7F0]">
            Interactive Energy Dial
          </h2>
          <p className="text-[11px] text-[#8997A9]">
            Drag dial or use ← / → keys to inspect recent 60s samples
          </p>
        </div>
        {scrubIndex !== null ? (
          <button
            type="button"
            onClick={() => setScrubIndex(null)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#192638] text-[11px] font-mono text-[#B7F34A] border border-[#B7F34A]/30 hover:bg-[#22324a]"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Live</span>
          </button>
        ) : (
          <StatusPill
            label={displayOffsetLabel}
            tone={sourceLabel === 'PHYSICAL' ? 'nominal' : sourceLabel === 'SIMULATED' ? 'warning' : 'muted'}
            dot
          />
        )}
      </div>

      <svg
        ref={svgRef}
        viewBox="0 0 220 220"
        tabIndex={0}
        role="slider"
        aria-label="Interactive Energy Dial"
        aria-valuemin={0}
        aria-valuemax={maxIndex}
        aria-valuenow={scrubIndex ?? maxIndex}
        onKeyDown={handleKeyDown}
        onPointerDown={(e) => {
          setIsDragging(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (isDragging) updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={() => setIsDragging(false)}
        onDoubleClick={() => setScrubIndex(null)}
        className="w-52 h-52 select-none touch-none cursor-grab active:cursor-grabbing focus:outline-none rounded-full"
      >
        <defs>
          <linearGradient id="voltixDialGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#39D6C0" />
            <stop offset="100%" stopColor="#B7F34A" />
          </linearGradient>
        </defs>

        {/* Background 270° track */}
        <circle
          cx="110"
          cy="110"
          r={radius}
          fill="none"
          stroke="#192638"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={`${circumference * 0.75} ${circumference}`}
          transform="rotate(135 110 110)"
        />

        {/* Active Energy Arc */}
        <circle
          cx="110"
          cy="110"
          r={radius}
          fill="none"
          stroke="url(#voltixDialGrad)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          transform="rotate(135 110 110)"
          className="transition-all duration-150"
        />

        {/* Interactive Scrub Handle */}
        <circle
          cx={knobX}
          cy={knobY}
          r="7"
          fill="#080E18"
          stroke="#B7F34A"
          strokeWidth="3"
        />

        {/* Center Readout */}
        <text
          x="110"
          y="96"
          textAnchor="middle"
          className="fill-[#8997A9] text-[10px] font-mono uppercase"
        >
          {scrubIndex !== null ? `${activePoint?.timeOffset ?? 0}s` : isDc ? 'DC POWER' : 'AC POWER'}
        </text>
        <text
          x="110"
          y="122"
          textAnchor="middle"
          className="fill-[#F3F7F0] text-[24px] font-bold font-mono"
        >
          {displayPower.toFixed(isDc ? 3 : 1)}
        </text>
        <text
          x="110"
          y="140"
          textAnchor="middle"
          className="fill-[#B7F34A] text-[11px] font-mono font-semibold"
        >
          WATTS
        </text>
      </svg>

      {/* Contextual Footer Readout */}
      <div className="w-full grid grid-cols-3 gap-2 text-center text-xs font-mono pt-2 border-t border-white/[0.06]">
        <div>
          <div className="text-[10px] text-[#8997A9]">VOLTAGE</div>
          <div className="text-[#39D6C0] font-semibold">{displayVoltage.toFixed(2)} V</div>
        </div>
        <div>
          <div className="text-[10px] text-[#8997A9]">CURRENT</div>
          <div className="text-[#F3F7F0] font-semibold">{reading.current.toFixed(3)} A</div>
        </div>
        <div>
          <div className="text-[10px] text-[#8997A9]">ENERGY</div>
          <div className="text-[#B7F34A] font-semibold">{reading.energyToday.toFixed(4)} kWh</div>
        </div>
      </div>
    </div>
  );
};
