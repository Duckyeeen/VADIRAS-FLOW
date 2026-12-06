import React from 'react';
import { BRAND } from '../data/landingData';

export interface BrandMarkProps {
  readonly compact?: boolean;
  readonly className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  compact = false,
  className = '',
}) => {
  return (
    <a
      href="#hero"
      aria-label={BRAND.name}
      className={`group inline-flex items-center gap-2.5 focus:outline-none ${className}`}
    >
      <img
        src="/vadiras_flow_icon.svg"
        alt={BRAND.name}
        className="h-8 w-8 shrink-0 rounded-lg shadow-[0_0_16px_-2px_rgba(213,223,133,0.35)] transition-transform duration-300 group-hover:scale-105"
      />
      <span
        className={`font-display font-medium tracking-[-0.02em] text-pure-white transition-colors duration-200 group-hover:text-warm-white ${
          compact ? 'text-[14px]' : 'text-[15.5px]'
        }`}
      >
        {BRAND.name}
      </span>
    </a>
  );
};
