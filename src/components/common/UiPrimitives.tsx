import React, { useEffect, useRef, useState } from 'react';

export type StatusTone = 'nominal' | 'cyan' | 'warning' | 'critical' | 'muted';

interface StatusPillProps {
  label: string;
  tone?: StatusTone;
  tooltip?: string;
  dot?: boolean;
  icon?: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  nominal: 'bg-[#B7F34A]/12 text-[#B7F34A] border-[#B7F34A]/30',
  cyan: 'bg-[#39D6C0]/12 text-[#39D6C0] border-[#39D6C0]/30',
  warning: 'bg-[#FFB95F]/12 text-[#FFB95F] border-[#FFB95F]/30',
  critical: 'bg-[#FF6B6B]/12 text-[#FF6B6B] border-[#FF6B6B]/30',
  muted: 'bg-[#192638] text-[#8997A9] border-white/10',
};

const DOT_CLASSES: Record<StatusTone, string> = {
  nominal: 'bg-[#B7F34A]',
  cyan: 'bg-[#39D6C0]',
  warning: 'bg-[#FFB95F]',
  critical: 'bg-[#FF6B6B]',
  muted: 'bg-[#8997A9]',
};

export const StatusPill: React.FC<StatusPillProps> = ({
  label,
  tone = 'muted',
  tooltip,
  dot = false,
  icon,
  className = '',
}) => {
  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono font-semibold tracking-wide transition-colors ${TONE_CLASSES[tone]} ${className}`}
    >
      {icon}
      {dot && <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${DOT_CLASSES[tone]}`} />}
      <span>{label}</span>
    </span>
  );
};

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  badges?: React.ReactNode;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  eyebrow,
  title,
  description,
  badges,
  actions,
}) => {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-white/[0.06]">
      <div className="space-y-1 min-w-0">
        {(eyebrow || badges) && (
          <div className="flex flex-wrap items-center gap-2">
            {eyebrow && (
              <span className="text-[11px] font-mono uppercase tracking-widest text-[#B7F34A]">
                {eyebrow}
              </span>
            )}
            {badges}
          </div>
        )}
        <h1 className="font-headline-lg text-2xl font-semibold text-[#F3F7F0] tracking-tight">
          {title}
        </h1>
        {description && <p className="text-xs sm:text-sm text-[#8997A9] max-w-3xl">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
};

/**
 * Smoothly animates numeric transitions without altering underlying measurement precision.
 */
export function useAnimatedNumber(target: number, durationMs = 260): number {
  const [display, setDisplay] = useState<number>(target);
  const currentRef = useRef<number>(target);

  useEffect(() => {
    if (!Number.isFinite(target)) {
      setDisplay(target);
      return;
    }
    const startVal = currentRef.current;
    if (Math.abs(target - startVal) < 1e-9) {
      setDisplay(target);
      return;
    }
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = startVal + (target - startVal) * eased;
      currentRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = target;
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

interface MetricCardProps {
  label: string;
  value: string;
  numericValue?: number;
  decimals?: number;
  prefix?: string;
  unit?: string;
  subtitle?: string;
  timestamp?: string;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  accentColor?: string;
  tooltip?: string;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  numericValue,
  decimals = 2,
  prefix = '',
  unit,
  subtitle,
  timestamp,
  badge,
  icon,
  accentColor = '#F3F7F0',
  tooltip,
}) => {
  const animated = useAnimatedNumber(numericValue ?? 0);
  const renderedValue =
    numericValue !== undefined ? `${prefix}${animated.toFixed(decimals)}` : value;

  return (
    <div
      title={tooltip}
      className="voltix-glass p-5 rounded-2xl hover:border-[#B7F34A]/35 hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono uppercase tracking-wider text-[#8997A9] flex items-center gap-1.5">
          {icon}
          <span>{label}</span>
        </span>
        {badge}
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-2xl sm:text-3xl font-bold font-mono tracking-tight" style={{ color: accentColor }}>
          {renderedValue}
        </span>
        {unit && <span className="text-xs font-mono text-[#8997A9]">{unit}</span>}
      </div>
      {(subtitle || timestamp) && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#8997A9] pt-1.5 border-t border-white/[0.05]">
          <span className="truncate">{subtitle}</span>
          {timestamp && <span className="font-mono shrink-0">{timestamp}</span>}
        </div>
      )}
    </div>
  );
};

export const SkeletonCard: React.FC<{ lines?: number; className?: string }> = ({
  lines = 3,
  className = '',
}) => (
  <div className={`p-5 rounded-2xl bg-[#111C29] border border-white/[0.06] animate-pulse space-y-3 ${className}`}>
    <div className="h-3 w-24 rounded bg-[#192638]" />
    <div className="h-7 w-32 rounded bg-[#192638]" />
    {Array.from({ length: Math.max(1, lines - 2) }).map((_, i) => (
      <div key={i} className="h-2.5 w-full rounded bg-[#192638]" />
    ))}
  </div>
);

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#080E18]/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="voltix-modal-enter w-full max-w-md rounded-2xl bg-[#111C29] border border-white/10 p-6 space-y-4 shadow-2xl">
        <h3 id="confirm-dialog-title" className="text-base font-semibold text-[#F3F7F0]">
          {title}
        </h3>
        <p className="text-xs text-[#8997A9] leading-relaxed">{message}</p>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl bg-[#192638] hover:bg-[#22324d] text-xs font-medium text-[#F3F7F0]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl bg-[#FF6B6B] text-[#080E18] text-xs font-semibold hover:opacity-90"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
