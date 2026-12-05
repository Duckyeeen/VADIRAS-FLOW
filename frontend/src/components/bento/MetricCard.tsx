import React from 'react';
import { useCountUpOnce } from '../../lib/motion';
import type { BentoAccent } from './PanelCard';

export interface MetricCardProps {
  label: string;
  /** Numeric value from Backend API (counted up once on initial load) */
  value: number | null;
  suffix?: string;
  prefix?: string;
  decimals?: number;
  subtitle?: string;
  icon?: React.ReactNode;
  accent?: BentoAccent;
  staggerIndex?: number;
  className?: string;
}

const ACCENT_STYLES: Record<
  BentoAccent,
  { iconBg: string; indicator: string; valueColor: string }
> = {
  olive: {
    iconBg: 'bg-[#EEF2E6] text-[#65734B]',
    indicator: 'bg-[#65734B]',
    valueColor: 'text-[#20251D]',
  },
  blue: {
    iconBg: 'bg-[#EEF2FA] text-[#647FCE]',
    indicator: 'bg-[#647FCE]',
    valueColor: 'text-[#20251D]',
  },
  teal: {
    iconBg: 'bg-[#EAF6F1] text-[#3C9A7B]',
    indicator: 'bg-[#3C9A7B]',
    valueColor: 'text-[#20251D]',
  },
  amber: {
    iconBg: 'bg-[#FDF5E7] text-[#D6A044]',
    indicator: 'bg-[#D6A044]',
    valueColor: 'text-[#20251D]',
  },
  coral: {
    iconBg: 'bg-[#FCEEEC] text-[#D56A62]',
    indicator: 'bg-[#D56A62]',
    valueColor: 'text-[#A13E37]',
  },
  violet: {
    iconBg: 'bg-[#F2EFFA] text-[#8B78C5]',
    indicator: 'bg-[#8B78C5]',
    valueColor: 'text-[#20251D]',
  },
  neutral: {
    iconBg: 'bg-[#F0F2EA] text-[#5F655A]',
    indicator: 'bg-[#A6AD87]',
    valueColor: 'text-[#20251D]',
  },
};

/**
 * Bento KPI MetricCard.
 * - Uses single semantic accent for icon pill & slim indicator bar.
 * - Tabular numerals, one-time initial count-up, 150ms restrained hover.
 */
export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  suffix = '',
  prefix = '',
  decimals = 0,
  subtitle,
  icon,
  accent = 'olive',
  staggerIndex = 0,
  className = '',
}) => {
  const animated = useCountUpOnce(value, { decimals });
  const style = ACCENT_STYLES[accent];

  const formatted =
    value === null
      ? '—'
      : `${prefix}${animated.toLocaleString('vi-VN', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })}${suffix}`;

  return (
    <div
      style={{
        ['--vdr-stagger-index' as string]: staggerIndex,
        boxShadow: '0 1px 2px rgba(32, 37, 29, 0.04)',
      }}
      className={`vdr-kpi-reveal relative overflow-hidden rounded-2xl border border-[#E7E9E1] bg-white p-4 sm:p-5 ${className}`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <span className="text-[12.5px] font-medium text-[#6C7365]">{label}</span>
        {icon ? (
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${style.iconBg}`}
          >
            {icon}
          </span>
        ) : null}
      </div>

      <p
        className={`vdr-tnum mt-3 font-heading text-[30px] font-semibold leading-[1.12] tracking-[-0.025em] sm:text-[32px] ${style.valueColor}`}
      >
        {formatted}
      </p>

      {subtitle ? (
        <div className="mt-2.5 flex items-center gap-2">
          <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.indicator}`} />
          <p className="vdr-tnum truncate text-[12px] text-[#818779]">{subtitle}</p>
        </div>
      ) : null}
    </div>
  );
};
