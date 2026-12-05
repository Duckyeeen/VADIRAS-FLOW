import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export interface AmbientGlowProps {
  readonly className?: string;
  readonly intensity?: 'soft' | 'medium';
  readonly duration?: number;
}

export const AmbientGlow: React.FC<AmbientGlowProps> = ({
  className = '',
  intensity = 'soft',
  duration = 10,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const baseOpacity = intensity === 'medium' ? 0.24 : 0.14;
  const peakOpacity = intensity === 'medium' ? 0.36 : 0.22;

  return (
    <motion.div
      aria-hidden="true"
      className={`pointer-events-none select-none rounded-full blur-[120px] will-change-transform ${className}`}
      initial={{ opacity: baseOpacity, scale: 1 }}
      animate={
        prefersReducedMotion
          ? { opacity: baseOpacity, scale: 1 }
          : {
              opacity: [baseOpacity, peakOpacity, baseOpacity],
              scale: [1, 1.07, 1],
            }
      }
      transition={
        prefersReducedMotion
          ? undefined
          : {
              duration,
              repeat: Infinity,
              ease: 'easeInOut',
            }
      }
    />
  );
};
