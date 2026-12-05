import React from 'react';
import { motion } from 'framer-motion';
import {
  fadeUpVariants,
  lineRevealVariants,
  VIEWPORT_CONFIG,
} from '../lib/motion';

export interface SectionHeadingProps {
  readonly badge: string;
  readonly lead: string;
  readonly accent: string;
  readonly subtitle?: string;
  readonly breakLine?: boolean;
}

export const SectionHeading: React.FC<SectionHeadingProps> = ({
  badge,
  lead,
  accent,
  subtitle,
  breakLine = false,
}) => {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={VIEWPORT_CONFIG}
      className="mx-auto flex max-w-2xl flex-col items-center text-center"
    >
      <motion.div variants={fadeUpVariants} className="eyebrow-badge mb-5">
        <span className="h-1.5 w-1.5 rounded-full bg-luminous-lime shadow-[0_0_8px_rgba(213,223,133,0.9)]" />
        <span>{badge}</span>
      </motion.div>

      <h2 className="font-display text-[clamp(2rem,4vw,2.85rem)] font-light leading-[1.15] tracking-[-0.025em] text-pure-white">
        <span className="inline-block overflow-hidden align-bottom">
          <motion.span
            custom={0}
            variants={lineRevealVariants}
            className="inline-block"
          >
            {lead}
          </motion.span>
        </span>
        {breakLine ? <br /> : ' '}
        <span className="inline-block overflow-hidden align-bottom">
          <motion.span
            custom={1}
            variants={lineRevealVariants}
            className="inline-block italic font-light text-luminous-lime"
          >
            {accent}
          </motion.span>
        </span>
      </h2>

      {subtitle ? (
        <motion.p
          variants={fadeUpVariants}
          className="mt-4 max-w-xl text-[15px] font-light leading-relaxed text-warm-white/75"
        >
          {subtitle}
        </motion.p>
      ) : null}
    </motion.div>
  );
};
