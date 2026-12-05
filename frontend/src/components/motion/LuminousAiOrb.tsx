import React from 'react';

export interface LuminousAiOrbProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'violet' | 'olive';
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-8 w-8',
  md: 'h-11 w-11',
  lg: 'h-14 w-14',
};

/**
 * Calm sculpted glass emblem for AI surfaces (Violet semantic accent or Olive brand accent).
 * Zero continuous background animation in Workspace (honors Section 12).
 */
export const LuminousAiOrb: React.FC<LuminousAiOrbProps> = ({
  size = 'md',
  tone = 'violet',
  className = '',
}) => {
  const bg =
    tone === 'violet'
      ? 'radial-gradient(circle at 30% 26%, rgba(255, 255, 255, 0.96) 0%, rgba(206, 196, 238, 0.78) 32%, rgba(139, 120, 197, 0.86) 76%, rgba(94, 75, 153, 0.92) 100%)'
      : 'radial-gradient(circle at 30% 26%, rgba(255, 255, 255, 0.96) 0%, rgba(213, 223, 133, 0.72) 32%, rgba(101, 115, 75, 0.86) 78%, rgba(68, 82, 45, 0.92) 100%)';

  const shadow =
    tone === 'violet'
      ? 'inset 0 2px 5px rgba(255, 255, 255, 0.85), 0 8px 18px -6px rgba(139, 120, 197, 0.36)'
      : 'inset 0 2px 5px rgba(255, 255, 255, 0.85), 0 8px 18px -6px rgba(101, 115, 75, 0.34)';

  return (
    <div
      aria-hidden="true"
      className={`relative shrink-0 rounded-full transition-transform duration-fast ease-vdr hover:scale-[1.03] ${SIZE_MAP[size]} ${className}`}
      style={{ background: bg, boxShadow: shadow }}
    >
      <span
        className="pointer-events-none absolute left-[18%] top-[14%] h-[28%] w-[44%] -rotate-12 rounded-full opacity-80 blur-[1px]"
        style={{
          background:
            'linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0) 100%)',
        }}
      />
    </div>
  );
};
