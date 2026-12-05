import React from 'react';

export type BadgeTone =
  | 'olive'
  | 'sage'
  | 'blue'
  | 'teal'
  | 'amber'
  | 'coral'
  | 'violet'
  | 'neutral';

const TONE_CLASS: Record<BadgeTone, string> = {
  olive: 'border-[#D3DEC2] bg-[#EEF2E6] text-[#44522D]',
  sage: 'border-[#DDE2D2] bg-[#F2F4EC] text-[#5A6644]',
  blue: 'border-[#D3DCF2] bg-[#EEF2FA] text-[#3B559F]',
  teal: 'border-[#C7E6DA] bg-[#EAF6F1] text-[#266B55]',
  amber: 'border-[#F2DCBA] bg-[#FDF5E7] text-[#966A1D]',
  coral: 'border-[#F1CCC9] bg-[#FCEEEC] text-[#A13E37]',
  violet: 'border-[#DCD4F2] bg-[#F2EFFA] text-[#5E4B99]',
  neutral: 'border-[#DFE2DA] bg-[#F1F2EE] text-[#5F655A]',
};

const DOT_CLASS: Record<BadgeTone, string> = {
  olive: 'bg-[#65734B]',
  sage: 'bg-[#A6AD87]',
  blue: 'bg-[#647FCE]',
  teal: 'bg-[#3C9A7B]',
  amber: 'bg-[#D6A044]',
  coral: 'bg-[#D56A62]',
  violet: 'bg-[#8B78C5]',
  neutral: 'bg-[#818779]',
};

export interface StatusBadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone = 'neutral',
  dot = false,
  children,
  className = '',
}) => (
  <span
    className={`vdr-gloss-badge inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium leading-[18px] whitespace-nowrap ${TONE_CLASS[tone]} ${className}`}
  >
    {dot ? <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${DOT_CLASS[tone]}`} /> : null}
    {children}
  </span>
);
