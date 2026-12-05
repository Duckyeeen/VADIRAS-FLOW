import React from 'react';
import { Check, Circle, Clock } from 'lucide-react';

export type SseConnectionState = 'connecting' | 'live' | 'reconnecting' | 'disconnected';

const SSE_META: Record<
  SseConnectionState,
  { label: string; dotClass: string; pillClass: string; pulse: boolean }
> = {
  connecting: {
    label: 'Đang kết nối',
    dotClass: 'bg-[#647FCE]',
    pillClass: 'border-[#D3DCF2] bg-[#EEF2FA] text-[#3B559F]',
    pulse: true,
  },
  live: {
    label: 'Đang cập nhật',
    dotClass: 'bg-[#3C9A7B]',
    pillClass: 'border-[#C7E6DA] bg-[#EAF6F1] text-[#266B55]',
    pulse: true,
  },
  reconnecting: {
    label: 'Đang kết nối lại',
    dotClass: 'bg-[#D6A044]',
    pillClass: 'border-[#F2DCBA] bg-[#FDF5E7] text-[#966A1D]',
    pulse: true,
  },
  disconnected: {
    label: 'Mất kết nối',
    dotClass: 'bg-[#D56A62]',
    pillClass: 'border-[#F1CCC9] bg-[#FCEEEC] text-[#A13E37]',
    pulse: false,
  },
};

/**
 * Displays real SSE connection state without assuming connections always succeed.
 */
export const SseStatusPill: React.FC<{ state: SseConnectionState; className?: string }> = ({
  state,
  className = '',
}) => {
  const meta = SSE_META[state];
  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors duration-normal ease-vdr ${meta.pillClass} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${meta.dotClass} ${
          meta.pulse ? 'vdr-active-node-pulse' : ''
        }`}
      />
      {meta.label}
    </span>
  );
};

export type ExecutionStepState = 'completed' | 'active' | 'waiting' | 'pending' | 'failed';

export interface ExecutionStepCardProps {
  index: string;
  label: string;
  metaText: string;
  state: ExecutionStepState;
  onClick?: () => void;
}

/**
 * Execution progress step driven strictly by real Backend NodeRunStatus.
 */
export const ExecutionStepCard: React.FC<ExecutionStepCardProps> = ({
  index,
  label,
  metaText,
  state,
  onClick,
}) => {
  const containerClass =
    state === 'completed'
      ? 'border-[#C7E6DA] bg-[#F5FBF8]'
      : state === 'active'
      ? 'border-[#D3DCF2] bg-[#F4F7FD]'
      : state === 'waiting'
      ? 'border-[#F2DCBA] bg-[#FEF9F0]'
      : state === 'failed'
      ? 'border-[#F1CCC9] bg-[#FDF3F2]'
      : 'border-[#E7E9E1] bg-[#F8F9F5]';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`vdr-focus-ring flex flex-col rounded-xl border px-3 py-2.5 text-left transition-colors duration-fast ease-vdr hover:border-[#A6AD87] ${containerClass}`}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span className="vdr-technical text-[#818779]">{index}</span>
        {state === 'completed' ? (
          <span className="vdr-check-pop flex h-4 w-4 items-center justify-center rounded-full bg-[#EAF6F1] text-[#3C9A7B]">
            <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
          </span>
        ) : state === 'active' ? (
          <span className="vdr-active-node-pulse h-2 w-2 rounded-full bg-[#647FCE]" />
        ) : state === 'waiting' ? (
          <span className="vdr-active-node-pulse h-2 w-2 rounded-full bg-[#D6A044]" />
        ) : state === 'failed' ? (
          <Clock className="h-3.5 w-3.5 text-[#D56A62]" />
        ) : (
          <Circle className="h-3 w-3 text-[#C6C8BB]" />
        )}
      </div>
      <span className="mt-1.5 truncate text-[13px] font-medium text-[#20251D]">{label}</span>
      <span className="vdr-technical mt-0.5 text-[11px] text-[#818779]">{metaText}</span>
    </button>
  );
};

export interface AnimatedPopoverProps {
  open: boolean;
  variant?: 'dropdown' | 'panel';
  children: React.ReactNode;
  className?: string;
}

export const AnimatedPopover: React.FC<AnimatedPopoverProps> = ({
  open,
  variant = 'dropdown',
  children,
  className = '',
}) => {
  if (!open) return null;
  const animClass = variant === 'panel' ? 'vdr-panel-slide' : 'vdr-popover-enter';
  return <div className={`${animClass} ${className}`}>{children}</div>;
};
