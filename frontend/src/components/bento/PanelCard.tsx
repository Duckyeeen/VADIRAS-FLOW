import React from 'react';

export type BentoAccent = 'olive' | 'blue' | 'teal' | 'amber' | 'coral' | 'violet' | 'neutral';

export interface PanelCardProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  accent?: BentoAccent;
  /** Secondary subtle surface (#F0F2EA) for nested containers */
  surface?: 'white' | 'secondary';
  /** Enables subtle 150ms border/lift hover on interactive panels */
  interactive?: boolean;
  /** Removes internal body padding (useful for full-bleed tables or canvas panels) */
  noBodyPadding?: boolean;
  children: React.ReactNode;
  className?: string;
}

const ACCENT_ICON_CLASS: Record<BentoAccent, string> = {
  olive: 'bg-[#EEF2E6] text-[#65734B]',
  blue: 'bg-[#EEF2FA] text-[#647FCE]',
  teal: 'bg-[#EAF6F1] text-[#3C9A7B]',
  amber: 'bg-[#FDF5E7] text-[#D6A044]',
  coral: 'bg-[#FCEEEC] text-[#D56A62]',
  violet: 'bg-[#F2EFFA] text-[#8B78C5]',
  neutral: 'bg-[#F0F2EA] text-[#5F655A]',
};

/**
 * Core Modular Panel Card for VADIRAS FLOW.
 * Radius 16px, padding 16-20px, crisp hairline border #E7E9E1, calm surface.
 */
export const PanelCard: React.FC<PanelCardProps> = ({
  title,
  subtitle,
  icon,
  badge,
  action,
  footer,
  accent = 'neutral',
  surface = 'white',
  interactive = false,
  noBodyPadding = false,
  children,
  className = '',
}) => {
  const hasHeader = Boolean(title || subtitle || icon || badge || action);
  const surfaceClass =
    surface === 'secondary'
      ? 'bg-[#F0F2EA] border-[#E2E5DB]'
      : 'bg-white border-[#E7E9E1]';

  return (
    <div
      className={`flex min-w-0 flex-col rounded-2xl border ${surfaceClass} ${
        interactive
          ? 'transition-[transform,border-color,box-shadow] duration-[150ms] ease-vdr hover:-translate-y-[1px] hover:border-[#CFD5C5] hover:shadow-[0_6px_18px_-10px_rgba(32,38,25,0.12)]'
          : ''
      } ${className}`}
      style={{
        boxShadow:
          surface === 'white' ? '0 1px 2px rgba(32, 37, 29, 0.04)' : undefined,
      }}
    >
      {hasHeader ? (
        <div
          className={`flex flex-wrap items-start justify-between gap-3 ${
            noBodyPadding ? 'border-b border-[#E7E9E1] px-4 py-3.5 sm:px-5 sm:py-4' : 'px-4 pt-4 sm:px-5 sm:pt-5'
          }`}
        >
          <div className="flex min-w-0 items-start gap-2.5">
            {icon ? (
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${ACCENT_ICON_CLASS[accent]}`}
              >
                {icon}
              </span>
            ) : null}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {title ? (
                  <h3 className="font-heading text-[15px] font-semibold tracking-[-0.01em] text-[#20251D]">
                    {title}
                  </h3>
                ) : null}
                {badge}
              </div>
              {subtitle ? (
                <p className="mt-0.5 text-[12px] text-[#818779]">{subtitle}</p>
              ) : null}
            </div>
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}

      <div
        className={
          noBodyPadding
            ? 'min-w-0 flex-1'
            : hasHeader
            ? 'min-w-0 flex-1 px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5 sm:pt-4'
            : 'min-w-0 flex-1 p-4 sm:p-5'
        }
      >
        {children}
      </div>

      {footer ? (
        <div className="border-t border-[#E7E9E1] px-4 py-3 sm:px-5">{footer}</div>
      ) : null}
    </div>
  );
};
