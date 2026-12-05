import React, { useRef } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { Code2, Database, Mail, Webhook } from 'lucide-react';
import {
  CONNECTED_SECTION,
  GENERIC_CONNECTORS,
  type GenericConnector,
} from '../data/landingData';
import {
  fadeUpVariants,
  pathDrawVariants,
  staggerContainerVariants,
  staggerItemVariants,
  VIEWPORT_CONFIG,
} from '../lib/motion';
import { AmbientGlow } from './AmbientGlow';
import { SectionHeading } from './SectionHeading';

export interface ConnectedOperationsSectionProps {
  readonly id?: string;
}

function getConnectorIcon(type: GenericConnector['icon']) {
  switch (type) {
    case 'webhook':
      return Webhook;
    case 'api':
      return Code2;
    case 'email':
      return Mail;
    case 'database':
      return Database;
  }
}

const ARC_PATHS = [
  { id: 'arc-1', d: 'M 110 155 Q 280 55 450 96', grad: 'arcLeft', delay: 0.15 },
  { id: 'arc-2', d: 'M 330 62 Q 390 88 450 96', grad: 'arcLeft', delay: 0.3 },
  { id: 'arc-3', d: 'M 570 62 Q 510 88 450 96', grad: 'arcRight', delay: 0.45 },
  { id: 'arc-4', d: 'M 790 155 Q 620 55 450 96', grad: 'arcRight', delay: 0.6 },
] as const;

export const ConnectedOperationsSection: React.FC<
  ConnectedOperationsSectionProps
> = ({ id = 'connected' }) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'center center'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 110,
    damping: 26,
    restDelta: 0.001,
  });

  // Opposing Horizontal Scroll Convergence toward VADIRAS FLOW Core
  const leftDriftX = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [-32, 0]
  );
  const rightDriftX = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [32, 0]
  );

  return (
    <section
      id={id}
      ref={sectionRef}
      className="relative overflow-hidden py-24 lg:py-32"
    >
      <AmbientGlow
        intensity="medium"
        className="absolute top-1/2 left-1/2 h-[360px] w-[560px] -translate-x-1/2 -translate-y-1/2 bg-olive-green/45"
        duration={13}
      />

      <div className="relative z-10 mx-auto w-full max-w-[1040px] px-6 lg:px-10">
        <SectionHeading
          badge={CONNECTED_SECTION.badge}
          lead={CONNECTED_SECTION.headlineLead}
          accent={CONNECTED_SECTION.headlineAccent}
          subtitle={CONNECTED_SECTION.subtitle}
        />

        {/* Floating Dark Arc Constellation — Strictly 4 Generic Connectors */}
        <div className="relative mx-auto mt-16 max-w-4xl pt-6 pb-10">
          {/* Desktop Curved Luminous Connector Arcs + Continuous Streaming Pulses */}
          <svg
            aria-hidden="true"
            viewBox="0 0 900 220"
            fill="none"
            className="pointer-events-none absolute inset-x-0 top-10 hidden h-[210px] w-full md:block"
          >
            {ARC_PATHS.map((arc, idx) => (
              <g key={arc.id}>
                <motion.path
                  d={arc.d}
                  stroke={`url(#${arc.grad})`}
                  strokeWidth="1.15"
                  strokeDasharray={idx === 0 || idx === 3 ? '4 6' : undefined}
                  variants={pathDrawVariants}
                  initial="hidden"
                  whileInView="visible"
                  viewport={VIEWPORT_CONFIG}
                  custom={arc.delay}
                />
                {!prefersReducedMotion ? (
                  <motion.path
                    d={arc.d}
                    stroke="#D5DF85"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeDasharray="24 380"
                    initial={{ strokeDashoffset: 404 }}
                    animate={{ strokeDashoffset: -24 }}
                    transition={{
                      duration: 3.2 + idx * 0.35,
                      delay: 0.8 + idx * 0.4,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  />
                ) : null}
              </g>
            ))}
            <defs>
              <linearGradient
                id="arcLeft"
                x1="110"
                y1="155"
                x2="450"
                y2="96"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#747C5E" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#D5DF85" stopOpacity="0.85" />
              </linearGradient>
              <linearGradient
                id="arcRight"
                x1="790"
                y1="155"
                x2="450"
                y2="96"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#747C5E" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#D5DF85" stopOpacity="0.85" />
              </linearGradient>
            </defs>
          </svg>

          {/* Central Glowing Core Pill */}
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_CONFIG}
            variants={fadeUpVariants}
            className="relative z-10 mb-10 flex justify-center md:mb-0 md:translate-y-24"
          >
            <div className="liquid-glass-pill inline-flex items-center gap-2.5 rounded-full border-luminous-lime/40 px-5 py-2.5 shadow-lime-soft">
              <span className="h-2 w-2 rounded-full bg-luminous-lime shadow-[0_0_10px_rgba(213,223,133,0.95)] animate-pulse" />
              <span className="font-display text-[13px] font-medium tracking-[0.04em] text-pure-white">
                {CONNECTED_SECTION.coreLabel}
              </span>
            </div>
          </motion.div>

          {/* 4 Generic Operational Connector Nodes with Horizontal Scroll Convergence */}
          <motion.div
            variants={staggerContainerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_CONFIG}
            className="relative z-10 grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-8"
          >
            {GENERIC_CONNECTORS.map((connector, idx) => {
              const Icon = getConnectorIcon(connector.icon);
              const isLeft = idx < 2;
              return (
                <motion.div
                  key={connector.id}
                  style={{ x: isLeft ? leftDriftX : rightDriftX }}
                  variants={staggerItemVariants}
                  whileHover={prefersReducedMotion ? undefined : { y: -5 }}
                  className={`flex flex-col items-center text-center will-change-transform ${connector.positionClass}`}
                >
                  <div className="liquid-glass-icon glass-panel-hover flex h-16 w-16 items-center justify-center rounded-2xl text-pure-white">
                    <Icon className="h-6 w-6" strokeWidth={1.65} />
                  </div>
                  <span className="mt-3 text-[13.5px] font-normal text-pure-white">
                    {connector.name}
                  </span>
                  <span className="mt-0.5 text-[11.5px] font-light text-soft-sage/75">
                    {connector.subtitle}
                  </span>
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </div>
    </section>
  );
};
