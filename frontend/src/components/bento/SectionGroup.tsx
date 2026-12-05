import React from 'react';

export interface SectionGroupProps {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Modular section wrapper for Bento rows and functional workspace blocks.
 * Provides a short section heading, optional concise subtitle, and right action slot.
 */
export const SectionGroup: React.FC<SectionGroupProps> = ({
  title,
  subtitle,
  action,
  children,
  className = '',
}) => (
  <section className={`space-y-3 ${className}`}>
    {title || subtitle || action ? (
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          {title ? (
            <h2 className="font-heading text-[17px] font-semibold tracking-[-0.015em] text-[#20251D]">
              {title}
            </h2>
          ) : null}
          {subtitle ? (
            <p className="mt-0.5 text-[12.5px] text-[#818779]">{subtitle}</p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    ) : null}
    {children}
  </section>
);
