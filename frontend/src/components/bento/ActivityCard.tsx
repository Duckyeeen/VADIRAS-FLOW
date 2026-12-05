import React from 'react';
import { PanelCard, type BentoAccent } from './PanelCard';

export interface ActivityCardProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  accent?: BentoAccent;
  children: React.ReactNode;
  className?: string;
}

/**
 * Bento ActivityCard for queues, pending approvals, open tasks, and timeline feeds.
 */
export const ActivityCard: React.FC<ActivityCardProps> = ({
  title,
  subtitle,
  icon,
  badge,
  action,
  footer,
  accent = 'amber',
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
    className={className}
  >
    {children}
  </PanelCard>
);
