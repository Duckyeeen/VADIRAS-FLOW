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
      <span className="liquid-glass-icon relative flex h-8 w-8 items-center justify-center rounded-lg transition-all duration-300 group-hover:border-luminous-lime/65 group-hover:shadow-[0_0_24px_-2px_rgba(213,223,133,0.45)]">
        <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-luminous-lime shadow-[0_0_10px_rgba(213,223,133,0.9)] transition-transform duration-300 group-hover:scale-110" />
      </span>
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
