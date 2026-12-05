import React from 'react';

export interface BentoGridProps {
  children: React.ReactNode;
  /** Desktop grid column system: 12-col standard or 4-col KPI row */
  columns?: 12 | 4 | 3 | 2;
  className?: string;
}

const GRID_CLASS: Record<NonNullable<BentoGridProps['columns']>, string> = {
  12: 'grid grid-cols-1 gap-4 md:grid-cols-6 xl:grid-cols-12 lg:gap-5',
  4: 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 lg:gap-5',
  3: 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 lg:gap-5',
  2: 'grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5',
};

/**
 * Shared Bento Grid container.
 * - Desktop: 12-column flexible grid with 16-20px gap.
 * - Tablet: 6-column / 2-column responsive layout.
 * - Mobile: 1-2 columns with zero horizontal overflow.
 */
export const BentoGrid: React.FC<BentoGridProps> = ({
  children,
  columns = 12,
  className = '',
}) => <div className={`${GRID_CLASS[columns]} ${className}`}>{children}</div>;
