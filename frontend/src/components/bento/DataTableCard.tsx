import React from 'react';
import { PanelCard, type BentoAccent } from './PanelCard';

export interface DataTableCardProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  accent?: BentoAccent;
  children: React.ReactNode;
  className?: string;
}

/**
 * Modular DataTableCard with optional header, filter toolbar, horizontal scroll safety, and footer.
 */
export const DataTableCard: React.FC<DataTableCardProps> = ({
  title,
  subtitle,
  icon,
  badge,
  action,
  toolbar,
  footer,
  accent = 'blue',
  children,
  className = '',
}) => (
  <PanelCard
    title={title}
    subtitle={subtitle}
    icon={icon}
    badge={badge}
    action={action}
    footer={footer}
    accent={accent}
    noBodyPadding
    className={`overflow-hidden ${className}`}
  >
    {toolbar ? (
      <div className="border-b border-[#E7E9E1] bg-[#FAFBF8] px-4 py-3 sm:px-5">
        {toolbar}
      </div>
    ) : null}
    <div className="overflow-x-auto">{children}</div>
  </PanelCard>
);
