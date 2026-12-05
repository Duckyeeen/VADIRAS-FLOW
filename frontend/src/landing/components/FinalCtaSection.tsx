import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { FINAL_CTA_CONTENT } from '../data/landingData';
import { fadeUpVariants, VIEWPORT_CONFIG } from '../lib/motion';
import { AmbientGlow } from './AmbientGlow';
import { SectionHeading } from './SectionHeading';

export interface FinalCtaSectionProps {
  readonly onOpenWorkspace: () => void;
}

export const FinalCtaSection: React.FC<FinalCtaSectionProps> = ({
  onOpenWorkspace,
}) => {
  return (
    <section className="relative overflow-hidden py-28 lg:py-36">
      {/* Centered & Angled Olive/Lime Luminous Atmosphere */}
      <AmbientGlow
        intensity="medium"
        duration={10}
        className="absolute top-1/2 left-1/2 h-[320px] w-[540px] -translate-x-1/2 -translate-y-1/2 bg-olive-green/55"
      />
      <AmbientGlow
        intensity="soft"
        duration={13}
        className="absolute right-[10%] bottom-4 h-[260px] w-[360px] bg-luminous-lime/20"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col items-center px-6 text-center lg:px-10">
        <SectionHeading
          badge={FINAL_CTA_CONTENT.badge}
          lead={FINAL_CTA_CONTENT.headlineLead}
          accent={FINAL_CTA_CONTENT.headlineAccent}
          subtitle={FINAL_CTA_CONTENT.subtitle}
        />

        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_CONFIG}
          variants={fadeUpVariants}
          className="mt-9 flex flex-wrap items-center justify-center gap-3"
        >
          <button
            type="button"
            onClick={onOpenWorkspace}
            className="btn-primary-rect group"
          >
            <span>{FINAL_CTA_CONTENT.primaryCta}</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
          </button>
          <a href="#workflow" className="btn-secondary-rect">
            <span>{FINAL_CTA_CONTENT.secondaryCta}</span>
          </a>
        </motion.div>
      </div>
    </section>
  );
};
