import React from 'react';

export interface PageTransitionProps {
  /** Changes trigger a restrained 200ms opacity + 6px Y entrance transition */
  routeKey: string;
  children: React.ReactNode;
  className?: string;
}

export const PageTransition: React.FC<PageTransitionProps> = ({
  routeKey,
  children,
  className = '',
}) => {
  return (
    <div key={routeKey} className={`vdr-page-enter ${className}`}>
      {children}
    </div>
  );
};
