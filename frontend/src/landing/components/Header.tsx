import React from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { BrandMark } from './BrandMark';

export interface HeaderProps {
  readonly className?: string;
}

export const Header: React.FC<HeaderProps> = ({ className = '' }) => {
  const { scrollY } = useScroll();
  const backdropOpacity = useTransform(scrollY, [0, 80], [0, 0.85]);
  const borderOpacity = useTransform(scrollY, [0, 80], [0, 0.22]);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 h-16 transition-colors ${className}`}
    >
      {/* Liquid Glass Header Backdrop on Scroll */}
      <motion.div
        aria-hidden="true"
        style={{ opacity: backdropOpacity }}
        className="pointer-events-none absolute inset-0 bg-olive-black/55 backdrop-blur-2xl backdrop-saturate-150"
      />
      <motion.div
        aria-hidden="true"
        style={{ opacity: borderOpacity }}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-warm-white/30 to-transparent"
      />

      {/* Strictly Logo-Only Header */}
      <div className="relative mx-auto flex h-full w-full max-w-[1360px] items-center px-6 lg:px-10">
        <BrandMark />
      </div>
    </header>
  );
};
