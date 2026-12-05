import React, { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { AUTH_SHOWCASE } from '../../data/authData';
import { BRAND } from '../../data/landingData';
import { EDITORIAL_EASE, lineRevealVariants } from '../../lib/motion';

export interface AuthShowcasePanelProps {
  readonly onBackToLanding: () => void;
}

export const AuthShowcasePanel: React.FC<AuthShowcasePanelProps> = ({
  onBackToLanding,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (prefersReducedMotion) {
      video.pause();
      return;
    }
    video.play().catch(() => {
      // Poster fallback handled gracefully
    });
  }, [prefersReducedMotion]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.7, ease: EDITORIAL_EASE }}
      className="relative flex min-h-[340px] w-full flex-col justify-between overflow-hidden rounded-[24px] border border-warm-white/12 bg-dark-forest p-7 shadow-glass sm:p-10 lg:min-h-[calc(100dvh-2.5rem)] lg:p-12"
    >
      {/* Misty Sunlit Olive Mountain Live Backdrop (Synced with Hero) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
      >
        {prefersReducedMotion ? (
          <img
            src={BRAND.heroPoster}
            alt=""
            className="h-full w-full scale-[1.04] object-cover object-[center_42%] brightness-90 contrast-105"
          />
        ) : (
          <video
            ref={videoRef}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            poster={BRAND.heroPoster}
            className="h-full w-full scale-[1.04] object-cover object-[center_42%] brightness-90 contrast-105"
          >
            <source src={BRAND.heroVideo} type="video/mp4" />
          </video>
        )}

        {/* Atmospheric Dark Olive Vignette dissolving into #10140C */}
        <div className="absolute inset-0 bg-gradient-to-b from-olive-black/45 via-olive-black/25 to-olive-black/95" />
        <div className="absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-[#0B0F08] via-[#10140C]/85 to-transparent" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_60%_45%,rgba(213,223,133,0.14),transparent_62%)]" />
      </div>

      {/* Subtle Top-Left Return Action (Keeps top sky clean & uncluttered) */}
      <div className="relative z-10 flex items-center">
        <button
          type="button"
          onClick={onBackToLanding}
          className="liquid-glass-pill group inline-flex items-center gap-2 rounded-btn px-3 py-1.5 text-[12px] font-light text-warm-white/85 transition-colors hover:border-luminous-lime/45 hover:text-pure-white"
        >
          <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" />
          <span>{AUTH_SHOWCASE.backLabel}</span>
        </button>
      </div>

      {/* Clean Lower-Middle Editorial Brand Block (Zero Step Cards, Zero Metadata Clutter) */}
      <div className="relative z-10 my-auto pt-12 pb-6 lg:pt-20 lg:pb-12">
        {/* Brand Emblem + Wordmark */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.1, ease: EDITORIAL_EASE }}
          className="flex items-center gap-3.5"
        >
          <span className="liquid-glass-icon flex h-10 w-10 items-center justify-center rounded-xl border-luminous-lime/35">
            <span className="h-3 w-3 rotate-45 rounded-[2.5px] bg-luminous-lime shadow-[0_0_12px_rgba(213,223,133,0.9)]" />
          </span>
          <div>
            <div className="font-display text-[15px] font-medium tracking-[0.04em] text-pure-white">
              {AUTH_SHOWCASE.brandName}
            </div>
            <div className="mt-0.5 font-mono text-[9.5px] tracking-[0.16em] text-soft-sage/85">
              {AUTH_SHOWCASE.brandSub}
            </div>
          </div>
        </motion.div>

        {/* Main Display Headline */}
        <h1 className="mt-7 font-display text-[clamp(2.2rem,3.8vw,3.35rem)] font-light leading-[1.08] tracking-[-0.03em] text-pure-white">
          <span className="block overflow-hidden pb-0.5">
            <motion.span
              custom={0}
              variants={lineRevealVariants}
              initial="hidden"
              animate="visible"
              className="block"
            >
              {AUTH_SHOWCASE.headlineLine1}
            </motion.span>
          </span>
          <span className="block overflow-hidden pb-1">
            <motion.span
              custom={1}
              variants={lineRevealVariants}
              initial="hidden"
              animate="visible"
              className="block font-light text-luminous-lime"
            >
              {AUTH_SHOWCASE.headlineLine2}
            </motion.span>
          </span>
        </h1>

        {/* Concise Single-Sentence Subtitle */}
        <motion.p
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.28, ease: EDITORIAL_EASE }}
          className="mt-5 max-w-md text-[14.5px] font-light leading-[1.68] text-warm-white/75"
        >
          {AUTH_SHOWCASE.subtitle}
        </motion.p>
      </div>

      {/* Balanced bottom spacer matching approved Stitch proportions */}
      <div aria-hidden="true" className="h-2 lg:h-6" />
    </motion.div>
  );
};
