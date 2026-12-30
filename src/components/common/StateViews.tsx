import React, { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Inbox, Loader2, RefreshCw, WifiOff, X } from 'lucide-react';

export const LoadingSpinner: React.FC<{ message?: string }> = ({
  message = 'Loading your energy data...',
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-10 text-center space-y-3 rounded-2xl bg-[#111C29] border border-white/[0.07]">
      <Loader2 className="w-8 h-8 text-[#B7F34A] animate-spin" />
      <div className="space-y-1">
        <div className="font-headline-md text-sm text-[#F3F7F0] font-semibold">
          Loading Data
        </div>
        <p className="font-mono text-xs text-[#8997A9] max-w-md">{message}</p>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({
  title = 'No Data Yet',
  description = 'No readings match your current selection.',
  actionLabel,
  onAction,
}) => {
  return (
    <div className="flex flex-col items-center justify-center p-10 text-center space-y-3 rounded-2xl bg-[#111C29] border border-dashed border-white/10">
      <div className="w-11 h-11 rounded-xl bg-[#192638] flex items-center justify-center text-[#8997A9]">
        <Inbox className="w-5 h-5" />
      </div>
      <div className="space-y-1">
        <div className="font-headline-md text-sm text-[#F3F7F0] font-semibold">{title}</div>
        <p className="text-xs text-[#8997A9] max-w-md">{description}</p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="px-4 py-2 rounded-xl bg-[#B7F34A] text-[#080E18] text-xs font-semibold hover:opacity-90 transition-opacity"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};

export const FriendlyErrorBanner: React.FC<{
  rawError: string;
  lastSyncTime?: string | null;
  onRetry?: () => void;
  isRetrying?: boolean;
}> = ({ rawError, lastSyncTime, onRetry, isRetrying = false }) => {
  const [showDetails, setShowDetails] = useState(false);

  const isServerUnreachable =
    rawError.includes('500') ||
    rawError.includes('502') ||
    rawError.includes('503') ||
    rawError.toLowerCase().includes('network') ||
    rawError.toLowerCase().includes('unreachable') ||
    rawError.toLowerCase().includes('failed to fetch');

  const friendlyTitle = isServerUnreachable
    ? "We couldn't connect to the server. Your device data may not be updating."
    : 'Something went wrong while loading your data.';

  return (
    <div className="p-4 rounded-2xl bg-[#FF6B6B]/10 border border-[#FF6B6B]/30 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#FF6B6B]/15 flex items-center justify-center text-[#FF6B6B] shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[#F3F7F0]">{friendlyTitle}</div>
            <div className="text-xs text-[#8997A9] mt-0.5">
              {lastSyncTime
                ? `Last successful sync: ${new Date(lastSyncTime).toLocaleTimeString()}`
                : 'Make sure the VOLTIX backend server is running on port 8000.'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowDetails((p) => !p)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#192638] text-xs text-[#8997A9] hover:text-[#F3F7F0] border border-white/10"
          >
            <span>Details</span>
            {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isRetrying}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#FF6B6B] text-[#080E18] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRetrying ? 'animate-spin' : ''}`} />
              <span>Retry Connection</span>
            </button>
          )}
        </div>
      </div>

      {showDetails && (
        <div className="p-2.5 rounded-lg bg-[#080E18] border border-white/5 text-[11px] font-mono text-[#8997A9] break-all">
          Technical error: {rawError}
        </div>
      )}
    </div>
  );
};

export const OfflineBanner: React.FC<{ onReconnect?: () => void }> = ({ onReconnect }) => {
  return (
    <div className="p-4 rounded-xl bg-[#FF6B6B]/10 border border-[#FF6B6B]/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-[#FF6B6B]/15 flex items-center justify-center text-[#FF6B6B] shrink-0">
          <WifiOff className="w-5 h-5" />
        </div>
        <div>
          <div className="text-xs font-mono font-semibold text-[#FF6B6B] uppercase">
            Device Link Offline
          </div>
          <p className="text-xs text-[#8997A9] mt-0.5">
            Unable to reach your ESP32 device. Check power, Wi-Fi, or USB cable.
          </p>
        </div>
      </div>
      {onReconnect && (
        <button
          type="button"
          onClick={onReconnect}
          className="px-3.5 py-1.5 rounded-lg bg-[#FF6B6B] text-[#080E18] text-xs font-semibold hover:opacity-90 shrink-0"
        >
          Dismiss
        </button>
      )}
    </div>
  );
};

export const ErrorAlert: React.FC<{ message: string; onDismiss?: () => void }> = ({
  message,
  onDismiss,
}) => {
  return (
    <div className="p-4 rounded-xl bg-[#FF6B6B]/10 border border-[#FF6B6B]/30 flex items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#FF6B6B] shrink-0 mt-0.5" />
        <div>
          <span className="text-xs font-semibold text-[#F3F7F0]">Notice</span>
          <p className="text-xs text-[#8997A9] mt-0.5">{message}</p>
        </div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="text-[#8997A9] hover:text-[#F3F7F0] p-1"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};
