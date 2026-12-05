import type { Transition, Variants } from 'framer-motion';

export const EDITORIAL_EASE: readonly [number, number, number, number] = [
  0.22, 1, 0.36, 1,
];

export const EDITORIAL_TRANSITION: Transition = {
  duration: 0.75,
  ease: EDITORIAL_EASE,
};

export const VIEWPORT_CONFIG = {
  once: true,
  amount: 0.18,
} as const;

export const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: {
    opacity: 1,
    y: 0,
    transition: EDITORIAL_TRANSITION,
  },
};

export const lineRevealVariants: Variants = {
  hidden: { opacity: 0, y: '45%' },
  visible: (delayIndex = 0) => ({
    opacity: 1,
    y: '0%',
    transition: {
      duration: 0.8,
      delay: delayIndex * 0.12,
      ease: EDITORIAL_EASE,
    },
  }),
};

export const staggerContainerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.11,
      delayChildren: 0.08,
    },
  },
};

export const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.65,
      ease: EDITORIAL_EASE,
    },
  },
};

export const pathDrawVariants = {
  hidden: { pathLength: 0, opacity: 0.2 },
  visible: (delay = 0) => ({
    pathLength: 1,
    opacity: 1,
    transition: {
      pathLength: { duration: 1.35, delay, ease: EDITORIAL_EASE },
      opacity: { duration: 0.4, delay },
    },
  }),
} as unknown as Variants;
