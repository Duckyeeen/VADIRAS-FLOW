import React from 'react';
import { useCountUpOnce } from '../../lib/motion';

export interface KpiMetricCardProps {
  label: string;
  /** Numeric value from Backend API (counted up once on initial load) */
  value: number | null;
  suffix?: string;
  decimals?: number;
  subtitle?: string;
  icon?: React.ReactNode;
  /** Zero-based index for restrained one-time stagger reveal */
  staggerIndex?: number;
  tone?: 'default' | 'positive' | 'warning' | 'danger';
  className?: string;
}

const VALUE_TONE_CLASS: Record<NonNullable<KpiMetricCardProps['tone']>, string> = {
  default: 'text-[#20251D]',
  positive: 'text-[#44522D]',
  warning: 'text-[#9A631A]',
  danger: 'text-[#A83E32]',
};

/**
 * Reusable Dashboard KPI Card.
 * - One-time stagger reveal on mount (zero layout shift).
 * - One-time count-up via requestAnimationFrame when initial data loads.
 * - Max 2px subtle hover lift, tabular numerals, strictly no gradient text.
 */
export const KpiMetricCard: React.FC<KpiMetricCardProps> = ({
  label,
  value,
  suffix = '',
  decimals = 0,
  subtitle,
  icon,
  staggerIndex = 0,
  tone = 'default',
  className = '',
}) => {
  const animated = useCountUpOnce(value, { decimals });

  const formatted =
    value === null
      ? '—'
      : `${animated.toLocaleString('vi-VN', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })}${suffix}`;

  return (
    <div
      style={{
        ['--vdr-stagger-index' as string]: staggerIndex,
        boxShadow: 'var(--vdr-shadow-glass-card)',
      }}
      className={`vdr-kpi-reveal rounded-[20px] border border-white/85 bg-white/85 p-5 backdrop-blur-md hover:border-[#D3DEC2] ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[#818779]">{label}</span>
        {icon ? (
          <span className="vdr-gloss-badge flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/85 bg-[#EEF2E6]/90 text-[#596A40]">
            {icon}
          </span>
        ) : null}
      </div>

      <p className={`vdr-kpi mt-3 ${VALUE_TONE_CLASS[tone]}`}>{formatted}</p>

      {subtitle ? (
        <p className="vdr-caption vdr-tnum mt-1.5 text-[#818779]">{subtitle}</p>
      ) : null}
    </div>
  );
};
