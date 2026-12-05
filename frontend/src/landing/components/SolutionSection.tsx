import React, { useRef } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  FileCheck2,
  FileText,
  FolderCheck,
  GitBranch,
  Inbox,
  Layers,
  Mail,
  ShieldCheck,
  Webhook,
} from 'lucide-react';
import {
  SOLUTION_PILLARS,
  SOLUTION_SECTION,
  type SolutionPillar,
} from '../data/landingData';
import {
  EDITORIAL_EASE,
  pathDrawVariants,
  staggerContainerVariants,
  staggerItemVariants,
  VIEWPORT_CONFIG,
} from '../lib/motion';
import { AmbientGlow } from './AmbientGlow';
import { SectionHeading } from './SectionHeading';

export interface SolutionSectionProps {
  readonly id?: string;
}

/** Shared dotted-matrix AI core emblem matching Reference Image 1's center orbs */
const DottedCoreIcon: React.FC<{ readonly className?: string }> = ({
  className = 'h-7 w-7',
}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <circle cx="16" cy="16" r="2.1" fill="#FFFFFF" />
    {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
      const rad = (deg * Math.PI) / 180;
      return (
        <g key={deg}>
          <circle
            cx={16 + Math.cos(rad) * 5.8}
            cy={16 + Math.sin(rad) * 5.8}
            r="1.35"
            fill="#E7E8D9"
            fillOpacity="0.92"
          />
          <circle
            cx={16 + Math.cos(rad) * 10.6}
            cy={16 + Math.sin(rad) * 10.6}
            r="0.95"
            fill="#D5DF85"
            fillOpacity="0.65"
          />
        </g>
      );
    })}
  </svg>
);

/** Row 1 Visual: Concentric Horizontal Liquid Glass Carousel Orb Ring (Image 1 Top-Left) */
const CarouselVisual: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      {/* Concentric circular radar halos + vertical hairline axis */}
      <svg
        viewBox="0 0 420 290"
        fill="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <circle
          cx="210"
          cy="145"
          r="116"
          stroke="rgba(231,232,217,0.06)"
          strokeWidth="1"
        />
        <circle
          cx="210"
          cy="145"
          r="76"
          fill="url(#carouselInnerGlow)"
          stroke="rgba(231,232,217,0.09)"
          strokeWidth="1"
        />
        <motion.path
          d="M 210 24 V 266"
          stroke="rgba(231,232,217,0.12)"
          strokeWidth="1"
          variants={pathDrawVariants}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_CONFIG}
          custom={0.15}
        />
        <motion.path
          d="M 52 145 H 368"
          stroke="url(#carouselHorizLine)"
          strokeWidth="1"
          variants={pathDrawVariants}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_CONFIG}
          custom={0.25}
        />
        {!prefersReducedMotion ? (
          <motion.path
            d="M 52 145 H 368"
            stroke="#D5DF85"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeDasharray="24 340"
            initial={{ strokeDashoffset: 364 }}
            animate={{ strokeDashoffset: -24 }}
            transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
          />
        ) : null}
        <defs>
          <radialGradient id="carouselInnerGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#D5DF85" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#10140C" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="carouselHorizLine" x1="52" y1="145" x2="368" y2="145" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#747C5E" stopOpacity="0" />
            <stop offset="50%" stopColor="#D5DF85" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#747C5E" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      {/* Horizontal Row of Circular Liquid Glass Orbs */}
      <motion.div
        variants={staggerContainerVariants}
        initial="hidden"
        whileInView="visible"
        viewport={VIEWPORT_CONFIG}
        className="relative z-10 flex items-center gap-3.5 sm:gap-5"
      >
        <motion.div
          variants={staggerItemVariants}
          className="liquid-glass-pill hidden h-11 w-11 items-center justify-center rounded-full opacity-35 sm:flex"
        >
          <Webhook className="h-4 w-4 text-warm-white/75" strokeWidth={1.6} />
        </motion.div>

        <motion.div
          variants={staggerItemVariants}
          className="liquid-glass-pill flex h-[52px] w-[52px] items-center justify-center rounded-full opacity-80"
        >
          <Inbox className="h-5 w-5 text-pure-white/85" strokeWidth={1.6} />
        </motion.div>

        {/* Central Double-Ring Glowing AI Core Orb */}
        <motion.div
          variants={staggerItemVariants}
          animate={
            prefersReducedMotion
              ? undefined
              : {
                  boxShadow: [
                    '0 0 28px -4px rgba(213,223,133,0.28)',
                    '0 0 46px -2px rgba(213,223,133,0.52)',
                    '0 0 28px -4px rgba(213,223,133,0.28)',
                  ],
                }
          }
          transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
          className="relative flex h-20 w-20 items-center justify-center rounded-full border border-pure-white/45 bg-olive-black/75 p-1.5 backdrop-blur-xl"
        >
          <div className="liquid-glass-icon flex h-full w-full items-center justify-center rounded-full border-pure-white/30">
            <DottedCoreIcon />
          </div>
        </motion.div>

        <motion.div
          variants={staggerItemVariants}
          className="liquid-glass-pill flex h-[52px] w-[52px] items-center justify-center rounded-full opacity-80"
        >
          <Mail className="h-5 w-5 text-pure-white/85" strokeWidth={1.6} />
        </motion.div>

        <motion.div
          variants={staggerItemVariants}
          className="liquid-glass-pill hidden h-11 w-11 items-center justify-center rounded-full opacity-35 sm:flex"
        >
          <Database className="h-4 w-4 text-warm-white/75" strokeWidth={1.6} />
        </motion.div>
      </motion.div>

      {/* Bottom Sleek Pill Indicator Bar (Image 1 Row 1 Detail) */}
      <div className="liquid-glass-pill absolute bottom-7 left-1/2 flex h-7 w-16 -translate-x-1/2 items-center justify-center rounded-full">
        <span className="h-[2.5px] w-7 rounded-full bg-pure-white/90 shadow-[0_0_8px_rgba(255,255,255,0.65)]" />
      </div>
    </div>
  );
};

/** Row 2 Visual: 6-Orb Hexagonal Radial AI Hub (1:1 Locked Coordinate Stage) */
const RadialVisual: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();

  const cx = 210;
  const cy = 140;
  const hexNodes = [
    { id: 'n1', icon: FileText, x: 146, y: 52 },
    { id: 'n2', icon: Layers, x: 274, y: 52 },
    { id: 'n3', icon: Cpu, x: 84, y: 140 },
    { id: 'n4', icon: GitBranch, x: 336, y: 140 },
    { id: 'n5', icon: Database, x: 146, y: 228 },
    { id: 'n6', icon: Activity, x: 274, y: 228 },
  ] as const;

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      {/* Fixed 420x280 Coordinate Stage so SVG lines hit exact center of every orb */}
      <div className="relative h-[280px] w-[420px] shrink-0 scale-[0.82] sm:scale-95 lg:scale-100">
        <svg
          viewBox="0 0 420 280"
          fill="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {hexNodes.map((node, idx) => {
            const d = `M ${node.x} ${node.y} L ${cx} ${cy}`;
            return (
              <g key={node.id}>
                <motion.path
                  d={d}
                  stroke="rgba(213,223,133,0.2)"
                  strokeWidth="1"
                  variants={pathDrawVariants}
                  initial="hidden"
                  whileInView="visible"
                  viewport={VIEWPORT_CONFIG}
                  custom={0.1 + idx * 0.08}
                />
                {!prefersReducedMotion ? (
                  <motion.path
                    d={d}
                    stroke="#D5DF85"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeDasharray="16 150"
                    initial={{ strokeDashoffset: 166 }}
                    animate={{ strokeDashoffset: -16 }}
                    transition={{
                      duration: 2.8 + idx * 0.2,
                      delay: idx * 0.35,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  />
                ) : null}
              </g>
            );
          })}
        </svg>

        {/* 6 Hexagonal Circular Liquid Glass Orbs at exact pixel centers */}
        {hexNodes.map((node, idx) => {
          const Icon = node.icon;
          return (
            <motion.div
              key={node.id}
              initial={{ opacity: 0, scale: 0.85 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={VIEWPORT_CONFIG}
              transition={{
                duration: 0.55,
                delay: 0.1 + idx * 0.06,
                ease: EDITORIAL_EASE,
              }}
              style={{ left: node.x - 24, top: node.y - 24 }}
              className="liquid-glass-pill absolute flex h-12 w-12 items-center justify-center rounded-full"
            >
              <Icon
                className="h-[18px] w-[18px] text-warm-white/85"
                strokeWidth={1.55}
              />
            </motion.div>
          );
        })}

        {/* Central Double-Ring Glowing Core centered at exact (210, 140) */}
        <motion.div
          animate={
            prefersReducedMotion
              ? undefined
              : {
                  boxShadow: [
                    '0 0 26px -4px rgba(213,223,133,0.3)',
                    '0 0 46px -2px rgba(213,223,133,0.55)',
                    '0 0 26px -4px rgba(213,223,133,0.3)',
                  ],
                }
          }
          transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
          style={{ left: cx - 40, top: cy - 40 }}
          className="absolute z-10 flex h-20 w-20 items-center justify-center rounded-full border border-pure-white/45 bg-olive-black/85 p-1.5 backdrop-blur-xl"
        >
          <div className="liquid-glass-icon flex h-full w-full items-center justify-center rounded-full border-pure-white/30">
            <DottedCoreIcon />
          </div>
        </motion.div>
      </div>
    </div>
  );
};

/** Row 3 Visual: Soft Frosted Tile Grid with Glowing Y-Branch Flow Tree (1:1 Locked Stage) */
const TreeVisual: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
      {/* Background Ghost Architectural Rounded-Square Tiles */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 grid grid-cols-5 gap-3 p-6 opacity-25"
      >
        {Array.from({ length: 15 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl border border-warm-white/15 bg-dark-forest/40"
          />
        ))}
      </div>

      {/* Fixed 420x280 Coordinate Stage so Y-Branch paths connect pixel-perfectly to every tile */}
      <div className="relative z-10 h-[280px] w-[420px] shrink-0 scale-[0.82] sm:scale-95 lg:scale-100">
        <svg
          viewBox="0 0 420 280"
          fill="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {/* Left Branch: (130, 104) -> (196, 104) -> curve down -> (210, 212) */}
          <motion.path
            d="M 130 104 H 196 Q 210 104 210 118 V 212"
            stroke="rgba(231,232,217,0.38)"
            strokeWidth="1.35"
            variants={pathDrawVariants}
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_CONFIG}
            custom={0.15}
          />
          {/* Right Branch: (290, 104) -> (224, 104) -> curve down -> (210, 212) */}
          <motion.path
            d="M 290 104 H 224 Q 210 104 210 118 V 212"
            stroke="rgba(231,232,217,0.38)"
            strokeWidth="1.35"
            variants={pathDrawVariants}
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_CONFIG}
            custom={0.28}
          />
          {!prefersReducedMotion ? (
            <>
              <motion.path
                d="M 130 104 H 196 Q 210 104 210 118 V 212"
                stroke="#D5DF85"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="22 200"
                initial={{ strokeDashoffset: 222 }}
                animate={{ strokeDashoffset: -22 }}
                transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
              />
              <motion.path
                d="M 290 104 H 224 Q 210 104 210 118 V 212"
                stroke="#FFFFFF"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeDasharray="22 200"
                initial={{ strokeDashoffset: 222 }}
                animate={{ strokeDashoffset: -22 }}
                transition={{
                  duration: 2.8,
                  delay: 1.4,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
              />
            </>
          ) : null}
          <circle cx="170" cy="104" r="2.8" fill="#D5DF85" />
          <circle cx="250" cy="104" r="2.8" fill="#D5DF85" />
        </svg>

        {/* Top subtle ghost tile centered at (210, 44) */}
        <div
          style={{ left: 210 - 22, top: 44 - 22 }}
          className="liquid-glass-pill absolute flex h-11 w-11 items-center justify-center rounded-xl opacity-50"
        >
          <CheckCircle2 className="h-4 w-4 text-warm-white/80" strokeWidth={1.6} />
        </div>

        {/* Left Branch Input Tile centered at (130, 104) */}
        <motion.div
          initial={{ opacity: 0, x: -12 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={VIEWPORT_CONFIG}
          transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
          style={{ left: 130 - 26, top: 104 - 26 }}
          className="liquid-glass-icon absolute flex h-[52px] w-[52px] items-center justify-center rounded-2xl"
        >
          <FileCheck2 className="h-5 w-5 text-pure-white" strokeWidth={1.6} />
        </motion.div>

        {/* Right Branch Input Tile centered at (290, 104) */}
        <motion.div
          initial={{ opacity: 0, x: 12 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={VIEWPORT_CONFIG}
          transition={{ duration: 0.6, delay: 0.1, ease: EDITORIAL_EASE }}
          style={{ left: 290 - 26, top: 104 - 26 }}
          className="liquid-glass-icon absolute flex h-[52px] w-[52px] items-center justify-center rounded-2xl"
        >
          <ShieldCheck className="h-5 w-5 text-pure-white" strokeWidth={1.6} />
        </motion.div>

        {/* Subtle Secondary Side Tile centered at (290, 174) */}
        <div
          style={{ left: 290 - 22, top: 174 - 22 }}
          className="liquid-glass-pill absolute flex h-11 w-11 items-center justify-center rounded-xl opacity-60"
        >
          <FolderCheck className="h-4 w-4 text-warm-white/80" strokeWidth={1.6} />
        </div>

        {/* Bottom-Center Illuminated Decision Core Tile centered at (210, 212) */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={VIEWPORT_CONFIG}
          transition={{ duration: 0.65, delay: 0.2, ease: EDITORIAL_EASE }}
          style={{ left: 210 - 32, top: 212 - 32 }}
          className="liquid-glass-icon absolute flex h-16 w-16 items-center justify-center rounded-2xl border-luminous-lime/55 shadow-lime-soft"
        >
          <DottedCoreIcon className="h-7 w-7" />
        </motion.div>
      </div>
    </div>
  );
};

interface SolutionRowProps {
  readonly pillar: SolutionPillar;
  readonly index: number;
}

const SolutionRow: React.FC<SolutionRowProps> = ({ pillar, index }) => {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const isReversed = index % 2 === 1;

  const { scrollYProgress } = useScroll({
    target: rowRef,
    offset: ['start end', 'center center'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 115,
    damping: 26,
    restDelta: 0.001,
  });

  // Smooth horizontal-on-vertical entrance glide
  const visualX = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [isReversed ? 28 : -28, 0]
  );
  const copyX = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [isReversed ? -28 : 28, 0]
  );
  const rowOpacity = useTransform(smoothProgress, [0, 0.75], [0.25, 1]);

  return (
    <div
      ref={rowRef}
      className="relative grid grid-cols-1 border-t border-muted-sage/12 md:grid-cols-2"
    >
      {/* Subtle Architectural Corner Anchor Dots (Image 1 Detail) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-[2px] -left-[2px] h-1 w-1 rounded-full bg-soft-sage/45"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-[2px] left-1/2 hidden h-1 w-1 -translate-x-1/2 rounded-full bg-soft-sage/45 md:block"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-[2px] -right-[2px] h-1 w-1 rounded-full bg-soft-sage/45"
      />

      {/* Visual Cell — Dark Liquid Glass Tile with Warm Bottom-Right Olive Glow */}
      <motion.div
        style={{ x: visualX, opacity: rowOpacity }}
        className={`p-3 sm:p-4 will-change-transform ${
          isReversed ? 'md:order-2' : 'md:order-1'
        }`}
      >
        <div className="liquid-glass glass-panel-hover relative h-[300px] w-full overflow-hidden rounded-[22px] sm:h-[340px]">
          {/* Signature Bottom-Right Olive/Lime Corner Spotlight Glow (Reference Image 1) */}
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -bottom-14 h-64 w-72 rounded-full bg-gradient-to-tl from-luminous-lime/35 via-olive-green/60 to-transparent blur-[52px]"
            animate={
              prefersReducedMotion
                ? undefined
                : { opacity: [0.6, 0.9, 0.6], scale: [1, 1.08, 1] }
            }
            transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          />

          {pillar.diagramType === 'carousel' ? <CarouselVisual /> : null}
          {pillar.diagramType === 'radial' ? <RadialVisual /> : null}
          {pillar.diagramType === 'tree' ? <TreeVisual /> : null}
        </div>
      </motion.div>

      {/* Clean Open Editorial Text Cell (Reference Image 1 Style — No Nested Box) */}
      <motion.div
        style={{ x: copyX, opacity: rowOpacity }}
        className={`flex flex-col justify-center px-6 py-10 will-change-transform sm:px-10 md:px-14 lg:px-16 ${
          isReversed ? 'md:order-1' : 'md:order-2'
        }`}
      >
        <h3 className="font-display text-[clamp(1.55rem,2.6vw,2.05rem)] font-light leading-[1.22] tracking-[-0.02em] text-pure-white">
          <span className="block">{pillar.titleLead}</span>
          <span className="mt-0.5 block italic font-light text-luminous-lime">
            {pillar.titleAccent}
          </span>
        </h3>
        <p className="mt-4 max-w-sm text-[14px] font-light leading-[1.7] text-warm-white/65">
          {pillar.description}
        </p>
      </motion.div>
    </div>
  );
};

export const SolutionSection: React.FC<SolutionSectionProps> = ({
  id = 'solutions',
}) => {
  return (
    <section id={id} className="relative overflow-hidden py-24 lg:py-32">
      {/* Subtle Top-Right Atmospheric Ambient Glow matching Image 1 */}
      <AmbientGlow
        intensity="soft"
        duration={12}
        className="absolute -top-12 right-[6%] h-[360px] w-[480px] bg-olive-green/55"
      />

      <div className="relative z-10 mx-auto w-full max-w-[1100px] px-5 sm:px-8 lg:px-10">
        <SectionHeading
          badge={SOLUTION_SECTION.badge}
          lead={SOLUTION_SECTION.headlineLead}
          accent={SOLUTION_SECTION.headlineAccent}
          subtitle={SOLUTION_SECTION.subtitle}
          breakLine
        />

        {/* Reference Image 1: 2×3 Architectural Checkerboard Grid */}
        <div className="relative mt-16 border-b border-muted-sage/12">
          {SOLUTION_PILLARS.map((pillar, idx) => (
            <SolutionRow key={pillar.id} pillar={pillar} index={idx} />
          ))}

          {/* Bottom-edge subtle anchor dots */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[2px] -left-[2px] h-1 w-1 rounded-full bg-soft-sage/45"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[2px] left-1/2 hidden h-1 w-1 -translate-x-1/2 rounded-full bg-soft-sage/45 md:block"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[2px] -right-[2px] h-1 w-1 rounded-full bg-soft-sage/45"
          />
        </div>
      </div>
    </section>
  );
};
