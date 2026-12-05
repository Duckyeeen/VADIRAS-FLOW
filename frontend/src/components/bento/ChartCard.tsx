import React from 'react';
import { PanelCard, type BentoAccent } from './PanelCard';

export interface ChartLegendItem {
  label: string;
  color: string;
  value?: string | number;
}

export interface ChartCardProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  accent?: BentoAccent;
  action?: React.ReactNode;
  legend?: ChartLegendItem[];
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Bento ChartCard wrapping data visualizations with clean inline legend & footer slot.
 */
export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  icon,
  accent = 'blue',
  action,
  legend,
  footer,
  children,
  className = '',
}) => (
  <PanelCard
    title={title}
    subtitle={subtitle}
    icon={icon}
    accent={accent}
    action={
      action ??
      (legend && legend.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-[#6C7365]">
          {legend.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.label}</span>
              {item.value !== undefined ? (
                <span className="vdr-tnum font-medium text-[#20251D]">{item.value}</span>
              ) : null}
            </span>
          ))}
        </div>
      ) : undefined)
    }
    footer={footer}
    className={className}
  >
    {children}
  </PanelCard>
);
