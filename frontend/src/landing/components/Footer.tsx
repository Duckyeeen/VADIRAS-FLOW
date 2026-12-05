import React, { useRef } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { BRAND, FINAL_CTA_CONTENT, FOOTER_GROUPS } from '../data/landingData';
import { AmbientGlow } from './AmbientGlow';
import { BrandMark } from './BrandMark';

export interface FooterProps {
  readonly onOpenWorkspace: () => void;
  readonly onOpenLogin?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  onOpenWorkspace,
  onOpenLogin,
}) => {
  const footerRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: footerRef,
    offset: ['start end', 'end end'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 26,
    restDelta: 0.001,
  });

  const watermarkX = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [-40, 28]
  );

  return (
    <footer
      ref={footerRef}
      className="relative overflow-hidden border-t border-muted-sage/15 bg-olive-black pt-16 pb-10"
    >
      {/* Subtle corner ambient glow */}
      <AmbientGlow
        intensity="soft"
        duration={14}
        className="absolute -right-24 -bottom-24 h-72 w-72 bg-olive-green/45"
      />

      <div className="relative z-10 mx-auto w-full max-w-[1200px] px-6 lg:px-10">
        {/* Top Row: Brand & Link Groups */}
        <div className="grid grid-cols-1 gap-12 pb-14 md:grid-cols-12">
          <div className="md:col-span-4">
            <BrandMark />
            <p className="mt-4 max-w-xs text-[13.5px] font-light leading-relaxed text-soft-sage/85">
              {BRAND.tagline}
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="btn-primary-rect group px-4 py-2 text-[12.5px]"
              >
                <span>{FINAL_CTA_CONTENT.primaryCta}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 md:col-span-8">
            {FOOTER_GROUPS.map((group) => (
              <div key={group.heading}>
                <h3 className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-sage">
                  {group.heading}
                </h3>
                <ul className="mt-4 space-y-2.5">
                  {group.links.map((link) => {
                    const isModalTrigger = link.href === '#workspace-modal';
                    const isLoginLink = link.label === 'Đăng nhập';
                    return (
                      <li key={link.label}>
                        {isModalTrigger ? (
                          <button
                            type="button"
                            onClick={
                              isLoginLink && onOpenLogin
                                ? onOpenLogin
                                : onOpenWorkspace
                            }
                            className={`text-left text-[13px] font-light transition-colors duration-200 ${
                              link.isAccent
                                ? 'text-luminous-lime hover:text-pure-white'
                                : 'text-warm-white/70 hover:text-pure-white'
                            }`}
                          >
                            {link.label}
                          </button>
                        ) : (
                          <a
                            href={link.href}
                            className="text-[13px] font-light text-warm-white/70 transition-colors duration-200 hover:text-pure-white"
                          >
                            {link.label}
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Architectural Hairline Divider with '+' Crosshair Intersections */}
        <div className="relative flex items-center justify-between border-t border-muted-sage/20 pt-8">
          <span
            aria-hidden="true"
            className="absolute -top-[9px] -left-1 font-mono text-[12px] text-muted-sage/75 select-none"
          >
            +
          </span>
          <span
            aria-hidden="true"
            className="absolute -top-[9px] left-1/2 hidden -translate-x-1/2 font-mono text-[12px] text-muted-sage/50 select-none md:inline"
          >
            +
          </span>
          <span
            aria-hidden="true"
            className="absolute -top-[9px] -right-1 font-mono text-[12px] text-muted-sage/75 select-none"
          >
            +
          </span>
        </div>

        {/* Monumental Faded VADIRAS FLOW Watermark with Horizontal Scroll Drift */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none overflow-hidden py-4 text-center"
        >
          <motion.div
            style={{ x: watermarkX }}
            className="font-display text-[clamp(3.2rem,12vw,9.5rem)] font-medium leading-[0.88] tracking-[-0.04em] text-warm-white/[0.045] will-change-transform"
          >
            {BRAND.name}
          </motion.div>
        </div>

        {/* Bottom Copyright Line */}
        <div className="mt-4 flex flex-col items-center justify-between gap-2 text-[11.5px] font-light text-muted-sage sm:flex-row">
          <span>{BRAND.copyright}</span>
          <span>{BRAND.positioning}</span>
        </div>
      </div>
    </footer>
  );
};
