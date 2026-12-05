import React from 'react';
import { motion, useReducedMotion, useScroll, useSpring } from 'framer-motion';

export interface ScrollProgressRailProps {
  readonly className?: string;
}

export const ScrollProgressRail: React.FC<ScrollProgressRailProps> = ({
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothScaleX = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 26,
    restDelta: 0.001,
  });

  if (prefersReducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] bg-muted-sage/10 ${className}`}
    >
      <motion.div
        style={{ scaleX: smoothScaleX, transformOrigin: '0% 50%' }}
        className="h-full w-full bg-gradient-to-r from-olive-green via-luminous-lime to-pure-white shadow-[0_0_12px_rgba(213,223,133,0.75)]"
      />
    </div>
  );
};
