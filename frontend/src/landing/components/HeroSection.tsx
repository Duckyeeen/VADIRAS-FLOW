import React, { useEffect, useRef } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Inbox,
  Plus,
} from 'lucide-react';
import {
  BRAND,
  HERO_CONTENT,
  HERO_FLOW_QUEUE,
  HERO_SPECTRUM_BARS,
} from '../data/landingData';
import { useProductivityTimeframe } from '../hooks/useLandingInteractions';
import {
  EDITORIAL_EASE,
  lineRevealVariants,
  pathDrawVariants,
  staggerContainerVariants,
  staggerItemVariants,
} from '../lib/motion';
import { AmbientGlow } from './AmbientGlow';

export interface HeroSectionProps {
  readonly onOpenWorkspace: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onOpenWorkspace,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const { timeframe, cycleTimeframe } = useProductivityTimeframe();

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (prefersReducedMotion) {
      video.pause();
      return;
    }
    video.play().catch(() => {
      // Autoplay fallback handled cleanly by poster image
    });
  }, [prefersReducedMotion]);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 110,
    damping: 24,
    restDelta: 0.001,
  });

  // Multi-layer depth parallax
  const bgY = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [0, 155]
  );
  const bgScale = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [1.02, 1.02] : [1.03, 1.15]
  );
  const bgOpacity = useTransform(smoothProgress, [0, 0.9], [0.92, 0.3]);
  const copyY = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [0, -48]
  );
  const copyOpacity = useTransform(smoothProgress, [0, 0.72], [1, 0.25]);
  const panelsY = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [0, -22]
  );
  const centerPanelY = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [0, -38]
  );

  const peakLeftPercent = `${(timeframe.peakX / 360) * 100}%`;
  const peakBadgeTopPx = Math.max(2, timeframe.peakY - 40);

  return (
    <section
      id="hero"
      ref={sectionRef}
      className="relative flex min-h-[100dvh] w-full flex-col justify-between overflow-hidden pt-24 pb-20 lg:pt-28 lg:pb-24"
    >
      {/* Multi-Layer Parallax Luminous Misty Mountain Video Backdrop */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none">
        <motion.div
          style={{ y: bgY, scale: bgScale, opacity: bgOpacity }}
          className="absolute inset-0 will-change-transform"
        >
          {prefersReducedMotion ? (
            <img
              src={BRAND.heroPoster}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-cover object-[center_42%] brightness-100 contrast-105"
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
              aria-hidden="true"
              className="h-full w-full object-cover object-[center_42%] brightness-100 contrast-105"
            >
              <source src={BRAND.heroVideo} type="video/mp4" />
            </video>
          )}
        </motion.div>

        {/* Keep sunlit mountain ridge bright so it refracts through the Liquid Glass panels */}
        <div className="absolute inset-0 bg-gradient-to-b from-olive-black/45 via-transparent to-olive-black" />
        <div className="absolute inset-x-0 bottom-0 h-[36%] bg-gradient-to-t from-olive-black via-olive-black/88 to-transparent" />

        {/* Soft Breathing Ambient Glow */}
        <AmbientGlow
          intensity="medium"
          duration={11}
          className="absolute -top-24 left-1/2 h-[340px] w-[740px] -translate-x-1/2 bg-luminous-lime/20"
        />

        {/* Delicate Luminous Workflow Filaments across Horizon */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 520"
          fill="none"
          className="absolute inset-x-0 top-10 h-[400px] w-full opacity-35"
          preserveAspectRatio="none"
        >
          <motion.path
            d="M-40 290 C 260 200, 480 320, 760 230 C 1020 155, 1220 250, 1480 180"
            stroke="url(#heroFilament)"
            strokeWidth="1"
            variants={pathDrawVariants}
            initial="hidden"
            animate="visible"
            custom={0.35}
          />
          {!prefersReducedMotion ? (
            <motion.path
              d="M-40 290 C 260 200, 480 320, 760 230 C 1020 155, 1220 250, 1480 180"
              stroke="#D5DF85"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeDasharray="70 1550"
              initial={{ strokeDashoffset: 1620 }}
              animate={{ strokeDashoffset: -160 }}
              transition={{
                duration: 7.5,
                repeat: Infinity,
                ease: 'linear',
                delay: 1.2,
              }}
            />
          ) : null}
          <defs>
            <linearGradient id="heroFilament" x1="0" y1="0" x2="1440" y2="0">
              <stop offset="0%" stopColor="#747C5E" stopOpacity="0" />
              <stop offset="45%" stopColor="#D5DF85" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#747C5E" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Foreground Content */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1320px] flex-col items-center px-5 sm:px-8 lg:px-10">
        {/* Scroll-Driven Parallax Headline Group */}
        <motion.div
          style={{ y: copyY, opacity: copyOpacity }}
          className="flex flex-col items-center will-change-transform"
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: EDITORIAL_EASE }}
            className="eyebrow-badge mb-5"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-luminous-lime shadow-[0_0_8px_rgba(213,223,133,0.95)]" />
            <span>{HERO_CONTENT.badge}</span>
          </motion.div>

          <h1 className="max-w-3xl text-center font-display text-[clamp(2.4rem,5.2vw,4.35rem)] font-light leading-[1.08] tracking-[-0.03em] text-pure-white drop-shadow-[0_6px_28px_rgba(16,20,12,0.45)]">
            <span className="block overflow-hidden pb-1">
              <motion.span
                custom={0}
                variants={lineRevealVariants}
                initial="hidden"
                animate="visible"
                className="block"
              >
                {HERO_CONTENT.headlineLine1}
              </motion.span>
            </span>
            <span className="block overflow-hidden pb-2">
              <motion.span
                custom={1}
                variants={lineRevealVariants}
                initial="hidden"
                animate="visible"
                className="block italic font-light text-luminous-lime"
              >
                {HERO_CONTENT.headlineLine2}
              </motion.span>
            </span>
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.28, ease: EDITORIAL_EASE }}
            className="mt-4 max-w-xl text-center text-[15px] font-light leading-relaxed text-pure-white/85 sm:text-[16px]"
          >
            {HERO_CONTENT.subtitle}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.4, ease: EDITORIAL_EASE }}
            className="mt-7 flex flex-wrap items-center justify-center gap-3"
          >
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="btn-primary-rect group"
            >
              <span>{HERO_CONTENT.primaryCta}</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
            <a href="#solutions" className="btn-secondary-rect">
              <span>{HERO_CONTENT.secondaryCta}</span>
            </a>
          </motion.div>
        </motion.div>

        {/* =====================================================================
            LARGE LIQUID GLASS 3-PANEL DASHBOARD SHOWCASE
            ===================================================================== */}
        <motion.div
          style={{ y: panelsY }}
          variants={staggerContainerVariants}
          initial="hidden"
          animate="visible"
          className="relative mt-12 grid w-full max-w-[1260px] grid-cols-1 gap-5 will-change-transform lg:mt-16 lg:grid-cols-3"
        >
          <AmbientGlow
            className="absolute -bottom-12 left-1/2 h-40 w-4/5 -translate-x-1/2 bg-luminous-lime/15"
            duration={12}
          />

          {/* PANEL 1 (LEFT): Tác nhân AI */}
          <motion.div
            variants={staggerItemVariants}
            whileHover={prefersReducedMotion ? undefined : { y: -4 }}
            className="liquid-glass-hero glass-panel-hover relative flex min-h-[430px] flex-col justify-between overflow-hidden rounded-[22px] p-6 lg:min-h-[470px] lg:p-7"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-[20px] font-normal tracking-[-0.02em] text-pure-white">
                  {HERO_CONTENT.queueTitle}
                </h2>
                <span className="liquid-glass-pill rounded-xl px-3.5 py-1.5 text-[12px] font-normal text-pure-white/90">
                  {HERO_CONTENT.queuePill}
                </span>
              </div>

              <p className="mt-3 max-w-[92%] text-[13.5px] font-light leading-relaxed text-warm-white/75">
                {HERO_CONTENT.queueSubtitle}
              </p>

              <motion.div
                variants={staggerContainerVariants}
                initial="hidden"
                animate="visible"
                className="mt-6 space-y-3"
              >
                {HERO_FLOW_QUEUE.map((item) => {
                  const Icon =
                    item.tone === 'received'
                      ? Inbox
                      : item.tone === 'ai'
                        ? Cpu
                        : CheckCircle2;

                  return (
                    <motion.div
                      key={item.id}
                      variants={staggerItemVariants}
                      className="liquid-glass-row flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span className="liquid-glass-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-pure-white">
                          <Icon className="h-[19px] w-[19px]" strokeWidth={1.7} />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[14.5px] font-normal text-pure-white">
                            {item.label}
                          </div>
                          <div className="mt-0.5 truncate text-[12px] font-light text-warm-white/60">
                            {item.subtitle}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 text-[12px] font-normal ${
                          item.tone === 'ready'
                            ? 'text-soft-sage'
                            : 'text-pure-white/90'
                        }`}
                      >
                        {item.status}
                      </span>
                    </motion.div>
                  );
                })}
              </motion.div>
            </div>

            <button
              type="button"
              onClick={onOpenWorkspace}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-warm-white/10 bg-gradient-to-b from-olive-green/40 via-dark-forest/45 to-transparent py-3.5 text-[13.5px] font-light text-warm-white/75 transition-all duration-200 hover:border-luminous-lime/30 hover:text-pure-white"
            >
              <Plus className="h-4 w-4 text-soft-sage" />
              <span>{HERO_CONTENT.queueAction}</span>
            </button>
          </motion.div>

          {/* PANEL 2 (CENTER): Tổng tác vụ Agent đã xử lý (Total Agent Tasks Processed) */}
          <motion.div
            style={{ y: centerPanelY }}
            variants={staggerItemVariants}
            whileHover={prefersReducedMotion ? undefined : { y: -4 }}
            className="liquid-glass-hero glass-panel-hover relative flex min-h-[430px] flex-col justify-between overflow-hidden rounded-[22px] p-6 will-change-transform lg:min-h-[470px] lg:p-7"
          >
            <div>
              {/* Card Title */}
              <h2 className="font-display text-[19.5px] font-normal tracking-[-0.02em] text-pure-white">
                {HERO_CONTENT.tasksTitle}
              </h2>

              {/* Primary Metric + Weekly Growth */}
              <div className="mt-3 flex items-baseline gap-3">
                <span className="font-display text-[36px] font-light leading-none tracking-[-0.03em] text-pure-white">
                  {HERO_CONTENT.tasksTotal}
                </span>
                <span className="text-[12.5px] font-normal text-luminous-lime">
                  {HERO_CONTENT.tasksGrowth}
                </span>
              </div>

              {/* Vertical Bar Chart with Y-Axis (40k - 100k) & X-Axis (Thg 5 - Thg 6 - Thg 7) */}
              <div className="mt-7">
                <div className="flex items-stretch gap-3">
                  {/* Left Y-Axis Labels */}
                  <div className="flex h-[132px] w-8 shrink-0 flex-col justify-between text-left font-mono text-[10.5px] text-warm-white/50">
                    {HERO_CONTENT.tasksYAxis.map((tick) => (
                      <span key={tick}>{tick}</span>
                    ))}
                  </div>

                  {/* 34 Vertical Fine Bars */}
                  <div className="flex h-[132px] flex-1 items-end gap-[4px]">
                    {HERO_SPECTRUM_BARS.map((pct, idx) => (
                      <motion.div
                        key={idx}
                        initial={{ scaleY: 0.12, opacity: 0.2 }}
                        animate={{ scaleY: 1, opacity: 1 }}
                        transition={{
                          duration: 0.85,
                          delay: 0.25 + idx * 0.018,
                          ease: EDITORIAL_EASE,
                        }}
                        style={{
                          height: `${pct}%`,
                          transformOrigin: 'bottom',
                        }}
                        className="flex-1 rounded-full bg-gradient-to-t from-olive-black/5 via-warm-white/55 to-pure-white/95"
                      />
                    ))}
                  </div>
                </div>

                {/* Month X-Axis Labels aligned with bar region */}
                <div className="mt-3 flex items-center justify-between pl-11 pr-1 text-[11px] font-light text-warm-white/55">
                  {HERO_CONTENT.tasksXAxis.map((month) => (
                    <span key={month}>{month}</span>
                  ))}
                </div>
              </div>
            </div>

            {/* Bottom Semi-Circular Liquid Glass Progress Gauge + Pointer Arrow */}
            <div className="relative -mx-6 -mb-7 mt-4 h-[126px] overflow-hidden lg:-mx-7">
              <svg
                viewBox="0 0 360 134"
                fill="none"
                className="h-full w-full"
                preserveAspectRatio="xMidYMax meet"
              >
                <ellipse
                  cx="180"
                  cy="136"
                  rx="132"
                  ry="98"
                  fill="url(#gaugeDome)"
                />
                {/* Background frosted ring */}
                <path
                  d="M 52 134 A 128 128 0 0 1 308 134"
                  stroke="rgba(231,232,217,0.14)"
                  strokeWidth="16"
                  strokeLinecap="round"
                />
                {/* Luminous progress arc */}
                <motion.path
                  d="M 52 134 A 128 128 0 0 1 274 48"
                  stroke="url(#gaugeArc)"
                  strokeWidth="16"
                  strokeLinecap="round"
                  variants={pathDrawVariants}
                  initial="hidden"
                  animate="visible"
                  custom={0.5}
                />
                {/* Outer specular rim */}
                <path
                  d="M 52 134 A 128 128 0 0 1 308 134"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="1"
                />
                {/* Progress Indicator Line + Arrowhead */}
                <motion.g
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.85, delay: 0.9 }}
                >
                  <line
                    x1="254"
                    y1="66"
                    x2="294"
                    y2="28"
                    stroke="rgba(231,232,217,0.5)"
                    strokeWidth="1.2"
                  />
                  <polygon
                    points="295,27 285,29 292,36"
                    fill="#FFFFFF"
                  />
                </motion.g>
                <defs>
                  <radialGradient id="gaugeDome" cx="50%" cy="100%" r="75%">
                    <stop offset="0%" stopColor="#303923" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#10140C" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient
                    id="gaugeArc"
                    x1="52"
                    y1="134"
                    x2="274"
                    y2="48"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0%" stopColor="#303923" stopOpacity="0.35" />
                    <stop offset="65%" stopColor="#A6AD87" stopOpacity="0.58" />
                    <stop offset="100%" stopColor="#E7E8D9" stopOpacity="0.9" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
          </motion.div>

          {/* PANEL 3 (RIGHT): Năng suất (Productivity) */}
          <motion.div
            variants={staggerItemVariants}
            whileHover={prefersReducedMotion ? undefined : { y: -4 }}
            className="liquid-glass-hero glass-panel-hover relative flex min-h-[430px] flex-col justify-between overflow-hidden rounded-[22px] p-6 lg:min-h-[470px] lg:p-7"
          >
            <div>
              {/* Header + Interactive Timeframe Filter Pill */}
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-[20px] font-normal tracking-[-0.02em] text-pure-white">
                  {HERO_CONTENT.productivityTitle}
                </h2>
                <button
                  type="button"
                  onClick={cycleTimeframe}
                  aria-label="Chuyển khoảng thời gian thống kê năng suất"
                  className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[12px] font-normal text-pure-white/95 transition-all duration-200 hover:border-luminous-lime/45"
                >
                  <span>{timeframe.label}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-warm-white/75" />
                </button>
              </div>

              {/* Dynamic Productivity Message */}
              <AnimatePresence mode="wait">
                <motion.p
                  key={timeframe.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
                  className="mt-3 max-w-[90%] text-[14px] font-light leading-relaxed text-warm-white/80"
                >
                  {timeframe.summary}
                </motion.p>
              </AnimatePresence>
            </div>

            {/* Area / Line Chart comparing Current (Solid) vs Previous Baseline (Dashed) across 6 Months */}
            <div className="relative mt-6 flex flex-col justify-end">
              <div className="relative h-[242px] w-full">
                {/* Floating Liquid Glass Peak Percentage Label */}
                <motion.div
                  animate={{
                    left: peakLeftPercent,
                    top: peakBadgeTopPx,
                  }}
                  transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
                  className="liquid-glass-pill absolute z-20 -translate-x-1/2 rounded-xl border-luminous-lime/40 px-3.5 py-1.5 font-display text-[13.5px] font-medium text-pure-white shadow-[0_0_26px_rgba(213,223,133,0.32)]"
                >
                  {timeframe.percent}
                </motion.div>

                <svg
                  viewBox="0 0 360 226"
                  fill="none"
                  className="h-full w-full overflow-visible"
                  preserveAspectRatio="none"
                >
                  {/* Baseline Comparison Curve (Dashed Faded Line) */}
                  <motion.path
                    d={timeframe.baselinePath}
                    initial={{ d: timeframe.baselinePath }}
                    animate={{ d: timeframe.baselinePath }}
                    transition={{ duration: 0.65, ease: EDITORIAL_EASE }}
                    stroke="rgba(231,232,217,0.24)"
                    strokeWidth="1.25"
                    strokeDasharray="3 4"
                  />

                  {/* Frosted Area Gradient Fill under Current Curve */}
                  <motion.path
                    d={timeframe.areaPath}
                    initial={{ d: timeframe.areaPath }}
                    animate={{ d: timeframe.areaPath }}
                    transition={{ duration: 0.65, ease: EDITORIAL_EASE }}
                    fill="url(#productivityWaveFill)"
                  />

                  {/* Current Period Solid Curve */}
                  <motion.path
                    d={timeframe.primaryPath}
                    initial={{ d: timeframe.primaryPath }}
                    animate={{ d: timeframe.primaryPath }}
                    transition={{ duration: 0.65, ease: EDITORIAL_EASE }}
                    stroke="url(#productivityWaveStroke)"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />

                  {/* Traveling Luminous Signal along Curve */}
                  {!prefersReducedMotion ? (
                    <motion.path
                      key={`pulse-${timeframe.id}`}
                      d={timeframe.primaryPath}
                      stroke="#FFFFFF"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeDasharray="28 460"
                      initial={{ strokeDashoffset: 488 }}
                      animate={{ strokeDashoffset: -30 }}
                      transition={{
                        duration: 4,
                        repeat: Infinity,
                        ease: 'easeInOut',
                        delay: 0.9,
                      }}
                    />
                  ) : null}

                  {/* Vertical Hairline Drop Guide from Peak to Axis */}
                  <motion.line
                    x1={timeframe.peakX}
                    y1={timeframe.peakY}
                    x2={timeframe.peakX}
                    y2={214}
                    initial={{
                      x1: timeframe.peakX,
                      y1: timeframe.peakY,
                      x2: timeframe.peakX,
                      y2: 214,
                    }}
                    animate={{
                      x1: timeframe.peakX,
                      y1: timeframe.peakY,
                      x2: timeframe.peakX,
                      y2: 214,
                    }}
                    transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
                    stroke="url(#peakDropLine)"
                    strokeWidth="1"
                  />

                  {/* Glowing Peak Vertex Dot */}
                  <motion.circle
                    cx={timeframe.peakX}
                    cy={timeframe.peakY}
                    initial={
                      prefersReducedMotion
                        ? { cx: timeframe.peakX, cy: timeframe.peakY, r: 9 }
                        : { cx: timeframe.peakX, cy: timeframe.peakY, r: 8, opacity: 0.35 }
                    }
                    animate={
                      prefersReducedMotion
                        ? { cx: timeframe.peakX, cy: timeframe.peakY }
                        : {
                            cx: timeframe.peakX,
                            cy: timeframe.peakY,
                            r: [8, 13, 8],
                            opacity: [0.35, 0.1, 0.35],
                          }
                    }
                    transition={{
                      cx: { duration: 0.55, ease: EDITORIAL_EASE },
                      cy: { duration: 0.55, ease: EDITORIAL_EASE },
                      r: { duration: 3, repeat: Infinity, ease: 'easeInOut' },
                      opacity: { duration: 3, repeat: Infinity, ease: 'easeInOut' },
                    }}
                    r="9"
                    fill="#D5DF85"
                    fillOpacity="0.24"
                  />
                  <motion.circle
                    cx={timeframe.peakX}
                    cy={timeframe.peakY}
                    initial={{ cx: timeframe.peakX, cy: timeframe.peakY }}
                    animate={{ cx: timeframe.peakX, cy: timeframe.peakY }}
                    transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
                    r="4"
                    fill="#FFFFFF"
                    stroke="#D5DF85"
                    strokeWidth="1.5"
                  />

                  <defs>
                    <linearGradient
                      id="productivityWaveFill"
                      x1="180"
                      y1="44"
                      x2="180"
                      y2="226"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop offset="0%" stopColor="#D5DF85" stopOpacity="0.28" />
                      <stop offset="55%" stopColor="#747C5E" stopOpacity="0.1" />
                      <stop offset="100%" stopColor="#10140C" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient
                      id="productivityWaveStroke"
                      x1="0"
                      y1="150"
                      x2="360"
                      y2="90"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop offset="0%" stopColor="#A6AD87" stopOpacity="0.55" />
                      <stop offset="65%" stopColor="#FFFFFF" stopOpacity="0.96" />
                      <stop offset="100%" stopColor="#D5DF85" stopOpacity="0.82" />
                    </linearGradient>
                    <linearGradient
                      id="peakDropLine"
                      x1="234"
                      y1="48"
                      x2="234"
                      y2="214"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
                      <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>

              {/* 6-Month X-Axis (Th1 -> Th6) */}
              <div className="mt-2 flex items-center justify-between px-1 text-[11px] font-light text-warm-white/45">
                {HERO_CONTENT.productivityMonths.map((month) => (
                  <span key={month}>{month}</span>
                ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
};
