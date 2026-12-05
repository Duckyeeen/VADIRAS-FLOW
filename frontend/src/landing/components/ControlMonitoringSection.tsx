import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  Check,
  CheckCircle2,
  ChevronsRight,
  Cpu,
  Inbox,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  CONTROL_MONITORING_SECTION,
  CONTROL_STEPS,
} from '../data/landingData';
import {
  useApprovalPreview,
  useControlStepRail,
  type ApprovalDemoState,
} from '../hooks/useLandingInteractions';
import {
  EDITORIAL_EASE,
  fadeUpVariants,
  staggerContainerVariants,
  staggerItemVariants,
  VIEWPORT_CONFIG,
} from '../lib/motion';
import { AmbientGlow } from './AmbientGlow';
import { SectionHeading } from './SectionHeading';

export interface ControlMonitoringSectionProps {
  readonly id?: string;
}

interface SlideToApproveProps {
  readonly status: ApprovalDemoState;
  readonly onApprove: () => void;
  readonly onReject: () => void;
  readonly onReset: () => void;
}

const SLIDE_MAX_X = 240;

const SlideToApproveControl: React.FC<SlideToApproveProps> = ({
  status,
  onApprove,
  onReject,
  onReset,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [maxDrag, setMaxDrag] = useState<number>(SLIDE_MAX_X);
  const dragX = useMotionValue(0);

  useEffect(() => {
    const updateWidth = () => {
      if (!trackRef.current) return;
      const trackWidth = trackRef.current.clientWidth;
      // 48px thumb + 8px total padding (4px left + 4px right)
      setMaxDrag(Math.max(120, trackWidth - 56));
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  useEffect(() => {
    if (status === 'pending') {
      dragX.set(0);
    }
  }, [status, dragX]);

  const fillWidth = useTransform(dragX, [0, maxDrag], ['14%', '100%']);
  const hintOpacity = useTransform(dragX, [0, maxDrag * 0.55], [0.85, 0]);

  if (status !== 'pending') {
    const isApproved = status === 'approved';
    return (
      <div className="space-y-3">
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
          className={`flex h-14 w-full items-center justify-between rounded-xl border px-4 backdrop-blur-xl ${
            isApproved
              ? 'border-luminous-lime/45 bg-luminous-lime/12 text-luminous-lime shadow-[0_0_28px_-8px_rgba(213,223,133,0.35)]'
              : 'border-soft-sage/30 bg-dark-forest/80 text-warm-white/85'
          }`}
        >
          <div className="flex items-center gap-2.5 text-[13.5px] font-normal">
            {isApproved ? (
              <CheckCircle2 className="h-4 w-4 text-luminous-lime" />
            ) : (
              <X className="h-4 w-4 text-soft-sage" />
            )}
            <span>
              {isApproved
                ? 'Đã phê duyệt — Luồng đã chuyển sang Hoàn tất'
                : 'Đã tạm giữ hành động trước khi thực thi'}
            </span>
          </div>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-btn border border-warm-white/15 bg-olive-black/55 px-2.5 py-1 text-[11.5px] text-warm-white/85 transition-colors hover:border-luminous-lime/40 hover:text-pure-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Đặt lại</span>
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Interactive Liquid Glass Slide-to-Approve Track */}
      <div
        ref={trackRef}
        className="liquid-glass-row relative flex h-14 w-full items-center overflow-hidden rounded-xl border-warm-white/18 p-1 shadow-[0_14px_32px_-14px_rgba(0,0,0,0.85)]"
      >
        {/* Dynamic luminous progress trail behind draggable handle */}
        <motion.div
          aria-hidden="true"
          style={{ width: fillWidth }}
          className="pointer-events-none absolute inset-y-0 left-0 rounded-xl bg-gradient-to-r from-olive-green/45 via-luminous-lime/22 to-luminous-lime/10"
        />

        {/* Centered shimmer prompt */}
        <motion.div
          style={{ opacity: hintOpacity }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center pl-8 text-[13px] font-light tracking-[0.01em] text-warm-white/85 select-none"
        >
          <span>Trượt để phê duyệt</span>
        </motion.div>

        {/* Draggable Specular White Handle */}
        <motion.button
          type="button"
          aria-label="Trượt hoặc nhấn để phê duyệt"
          drag={prefersReducedMotion ? false : 'x'}
          dragConstraints={{ left: 0, right: maxDrag }}
          dragElastic={0.04}
          dragMomentum={false}
          style={{ x: dragX }}
          onDragEnd={(_, info) => {
            if (dragX.get() >= maxDrag * 0.68 || info.offset.x >= maxDrag * 0.68) {
              onApprove();
            } else {
              dragX.set(0);
            }
          }}
          onClick={onApprove}
          whileHover={prefersReducedMotion ? undefined : { scale: 1.03 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
          className="relative z-10 flex h-12 w-12 shrink-0 cursor-grab items-center justify-center rounded-lg bg-pure-white text-olive-black shadow-[0_0_24px_rgba(255,255,255,0.38)] active:cursor-grabbing"
        >
          <ChevronsRight className="h-5 w-5" strokeWidth={2} />
        </motion.button>

        {/* Subtle target check cue on right end */}
        <div
          aria-hidden="true"
          className="pointer-events-none ml-auto mr-3.5 flex h-7 w-7 items-center justify-center rounded-full border border-luminous-lime/25 text-luminous-lime/60"
        >
          <Check className="h-3.5 w-3.5" />
        </div>
      </div>

      {/* Subtle Secondary Action Row */}
      <div className="flex items-center justify-between px-1 text-[12px]">
        <span className="font-light text-soft-sage/75">
          Kéo sang phải hoặc nhấn nút trắng để xác nhận
        </span>
        <button
          type="button"
          onClick={onReject}
          className="font-normal text-warm-white/60 transition-colors hover:text-pure-white"
        >
          Từ chối
        </button>
      </div>
    </div>
  );
};

interface MiniPipelineNode {
  readonly id: string;
  readonly label: string;
  readonly sub: string;
  readonly icon: 'intake' | 'ai' | 'approve' | 'done';
}

const MINI_PIPELINE_NODES: ReadonlyArray<MiniPipelineNode> = [
  { id: 'p-intake', label: 'Tiếp nhận', sub: 'Đã nạp', icon: 'intake' },
  { id: 'p-ai', label: 'AI xử lý', sub: 'Đã phân tích', icon: 'ai' },
  { id: 'p-approve', label: 'Phê duyệt', sub: 'Đang chờ', icon: 'approve' },
  { id: 'p-done', label: 'Hoàn tất', sub: 'Đang đợi', icon: 'done' },
];

export const ControlMonitoringSection: React.FC<
  ControlMonitoringSectionProps
> = ({ id = 'control' }) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const { activeStepId, selectStep } = useControlStepRail();
  const approval = useApprovalPreview();

  const activeStep =
    CONTROL_STEPS.find((step) => step.id === activeStepId) ?? CONTROL_STEPS[3];
  const activeStepIdx = CONTROL_STEPS.findIndex((s) => s.id === activeStepId);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'center center'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 110,
    damping: 26,
    restDelta: 0.001,
  });

  const rightCardY = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [30, 0]
  );

  // Map active left step + approval state onto the 4-node Mini Pipeline (0..3)
  const pipelineActiveIndex =
    approval.status === 'approved'
      ? 3
      : activeStepIdx <= 0
        ? 0
        : activeStepIdx === 1
          ? 1
          : activeStepIdx === 4
            ? 3
            : 2;

  const headlineText =
    approval.status === 'approved'
      ? 'Đã phê duyệt'
      : approval.status === 'rejected'
        ? 'Đã tạm dừng'
        : activeStep.monitorHeadline;

  const subtagText =
    approval.status === 'approved'
      ? 'Luồng đã hoàn tất & ghi nhật ký'
      : approval.status === 'rejected'
        ? 'Đang giữ lại để rà soát'
        : activeStep.monitorSubtag;

  return (
    <section
      id={id}
      ref={sectionRef}
      className="relative overflow-hidden py-24 lg:py-32"
    >
      {/* Subtle Top-Left Atmospheric Glow */}
      <AmbientGlow
        intensity="soft"
        duration={12}
        className="absolute -top-10 left-[4%] h-[340px] w-[440px] bg-olive-green/50"
      />

      <div className="relative z-10 mx-auto w-full max-w-[1140px] px-6 lg:px-10">
        <SectionHeading
          badge={CONTROL_MONITORING_SECTION.badge}
          lead={CONTROL_MONITORING_SECTION.headlineLead}
          accent={CONTROL_MONITORING_SECTION.headlineAccent}
          subtitle={CONTROL_MONITORING_SECTION.subtitle}
        />

        {/* Editorial Split: Open Hairline Timeline Left + Dark Tech Mesh Liquid Glass Right */}
        <div className="mt-16 grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* LEFT COLUMN: Open Minimalist Hairline Timeline */}
          <div className="relative pl-8 lg:col-span-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-6 bottom-6 left-[7px] w-px bg-gradient-to-b from-muted-sage/20 via-muted-sage/30 to-transparent"
            />

            <motion.div
              variants={staggerContainerVariants}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_CONFIG}
              className="flex flex-col"
            >
              {CONTROL_STEPS.map((step, idx) => {
                const isActive = step.id === activeStepId;
                const isLast = idx === CONTROL_STEPS.length - 1;
                const distanceFade =
                  !isActive && isLast ? 'opacity-35 hover:opacity-75' : '';

                return (
                  <motion.button
                    key={step.id}
                    type="button"
                    variants={staggerItemVariants}
                    onClick={() => selectStep(step.id)}
                    className={`group relative py-5 text-left transition-opacity duration-300 focus:outline-none ${distanceFade}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute top-7 -left-8 flex h-[15px] w-[15px] items-center justify-center rounded-full transition-all duration-300 ${
                        isActive
                          ? 'bg-pure-white/20 shadow-[0_0_16px_rgba(255,255,255,0.65)]'
                          : 'bg-transparent'
                      }`}
                    >
                      <span
                        className={`rounded-full transition-all duration-300 ${
                          isActive
                            ? 'h-2 w-2 bg-pure-white'
                            : 'h-1.5 w-1.5 bg-muted-sage/45 group-hover:bg-soft-sage'
                        }`}
                      />
                    </span>

                    <div
                      className={`font-display text-[17.5px] font-light tracking-[-0.015em] transition-colors duration-300 sm:text-[18.5px] ${
                        isActive
                          ? 'text-pure-white'
                          : 'text-warm-white/45 group-hover:text-warm-white/75'
                      }`}
                    >
                      <span>{step.titleLead} </span>
                      <span
                        className={`italic transition-colors duration-300 ${
                          isActive
                            ? 'text-luminous-lime'
                            : 'text-soft-sage/55 group-hover:text-luminous-lime/70'
                        }`}
                      >
                        {step.titleAccent}
                      </span>
                    </div>

                    <p
                      className={`mt-2 max-w-md text-[13px] font-light leading-relaxed transition-colors duration-300 ${
                        isActive
                          ? 'text-warm-white/75'
                          : 'text-warm-white/35 group-hover:text-warm-white/55'
                      }`}
                    >
                      {step.caption}
                    </p>

                    {!isLast ? (
                      <div className="relative mt-5 h-px w-full bg-warm-white/[0.08]">
                        {isActive ? (
                          <motion.div
                            layoutId="activeStepUnderline"
                            transition={{ duration: 0.45, ease: EDITORIAL_EASE }}
                            className="absolute inset-0 h-px bg-gradient-to-r from-luminous-lime via-luminous-lime/55 to-transparent shadow-[0_0_10px_rgba(213,223,133,0.75)]"
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </motion.button>
                );
              })}
            </motion.div>
          </div>

          {/* RIGHT COLUMN: Dark Tech Mesh Gradient + Liquid Glass Mini Pipeline + Slide to Approve */}
          <motion.div
            style={{ y: rightCardY }}
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_CONFIG}
            variants={fadeUpVariants}
            className="relative lg:col-span-7 will-change-transform"
          >
            {/* Architectural Corner Anchor Dots */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 -left-2 h-1 w-1 rounded-full bg-soft-sage/45"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 -right-2 h-1 w-1 rounded-full bg-soft-sage/45"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-2 -left-2 h-1 w-1 rounded-full bg-soft-sage/45"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-2 -bottom-2 h-1 w-1 rounded-full bg-soft-sage/45"
            />

            {/* Outer Dark Tech Mesh Liquid Glass Container */}
            <div className="liquid-glass relative flex min-h-[470px] flex-col justify-between overflow-hidden rounded-[26px] p-6 sm:p-8">
              {/* Abstract Dark Tech Mesh Gradient (Deep Black – Moss Green – Warm Amber/Gold) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
              >
                {/* Base deep olive black */}
                <div className="absolute inset-0 bg-[#10140C]" />
                {/* Moss green mesh cloud (top-left) */}
                <motion.div
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : { x: [0, 16, 0], y: [0, 10, 0], opacity: [0.55, 0.72, 0.55] }
                  }
                  transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute -top-24 -left-20 h-80 w-80 rounded-full bg-[#303923] blur-[95px]"
                />
                {/* Warm amber-gold luminous tech aura (upper-right) */}
                <motion.div
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : { x: [0, -14, 0], y: [0, 12, 0], opacity: [0.22, 0.36, 0.22] }
                  }
                  transition={{ duration: 9.5, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute -top-16 right-[-40px] h-72 w-72 rounded-full bg-gradient-to-br from-[#D5DF85]/60 via-[#C7A74E]/45 to-transparent blur-[95px]"
                />
                {/* Soft lower moss depth */}
                <div className="absolute -bottom-24 left-1/3 h-64 w-80 rounded-full bg-[#1F2717]/80 blur-[90px]" />
                {/* Ultra-fine tech dot matrix overlay */}
                <div className="absolute inset-0 bg-dot-grid opacity-30" />
              </div>

              {/* TOP: High-Contrast Crisp Header */}
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-soft-sage">
                    {CONTROL_MONITORING_SECTION.monitorTitle}
                  </span>
                  <span className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[10.5px] text-luminous-lime">
                    <span className="h-1.5 w-1.5 rounded-full bg-luminous-lime animate-pulse" />
                    {activeStep.index} / 05
                  </span>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${activeStep.id}-${approval.status}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
                    className="mt-4"
                  >
                    <h3 className="font-display text-[30px] font-light tracking-[-0.025em] text-pure-white sm:text-[34px]">
                      {headlineText}
                    </h3>
                    <p className="mt-1.5 text-[13.5px] font-light text-warm-white/75">
                      {subtagText}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* MIDDLE: 4-Node Luminous Mini Pipeline (Tiếp nhận → AI xử lý → Phê duyệt → Hoàn tất) */}
              <div className="relative z-10 my-9 rounded-2xl border border-warm-white/10 bg-olive-black/45 px-4 py-8 backdrop-blur-xl sm:px-6">
                <div className="relative grid grid-cols-4 items-start gap-2">
                  {/* Connecting Pipeline Line Layer */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-[23px] right-[12.5%] left-[12.5%] h-[2px] bg-muted-sage/25"
                  >
                    {/* Active Luminous Filled Path up to current stage */}
                    <motion.div
                      animate={{
                        width: `${(pipelineActiveIndex / 3) * 100}%`,
                      }}
                      transition={{ duration: 0.65, ease: EDITORIAL_EASE }}
                      className="h-full bg-gradient-to-r from-soft-sage via-luminous-lime to-pure-white shadow-[0_0_12px_rgba(213,223,133,0.85)]"
                    />
                  </div>

                  {MINI_PIPELINE_NODES.map((node, idx) => {
                    const isCompleted =
                      idx < pipelineActiveIndex ||
                      (idx === 3 && approval.status === 'approved');
                    const isCurrentGate =
                      idx === pipelineActiveIndex &&
                      !(idx === 3 && approval.status === 'approved');
                    const isWaitingApproval =
                      idx === 2 && isCurrentGate && approval.status === 'pending';

                    const Icon =
                      node.icon === 'intake'
                        ? Inbox
                        : node.icon === 'ai'
                          ? Cpu
                          : node.icon === 'approve'
                            ? ShieldCheck
                            : CheckCircle2;

                    const statusSub =
                      idx === 2
                        ? approval.status === 'approved'
                          ? 'Đã duyệt'
                          : approval.status === 'rejected'
                            ? 'Tạm dừng'
                            : isCurrentGate
                              ? 'Đang chờ'
                              : idx < pipelineActiveIndex
                                ? 'Đã duyệt'
                                : 'Chờ tới lượt'
                        : idx === 3
                          ? approval.status === 'approved' || idx <= pipelineActiveIndex
                            ? 'Hoàn tất'
                            : 'Đang đợi'
                          : isCompleted
                            ? node.sub
                            : isCurrentGate
                              ? 'Đang chạy'
                              : 'Chờ tới lượt';

                    return (
                      <div
                        key={node.id}
                        className="relative z-10 flex flex-col items-center text-center"
                      >
                        {/* Pulsing Amber-Gold / White Glow Halo around Waiting Approval Node */}
                        <div className="relative flex items-center justify-center">
                          {isWaitingApproval && !prefersReducedMotion ? (
                            <motion.span
                              aria-hidden="true"
                              animate={{
                                scale: [1, 1.42, 1],
                                opacity: [0.55, 0.12, 0.55],
                              }}
                              transition={{
                                duration: 2.4,
                                repeat: Infinity,
                                ease: 'easeInOut',
                              }}
                              className="pointer-events-none absolute inset-[-6px] rounded-2xl bg-gradient-to-tr from-[#D5DF85]/60 via-[#E8C868]/50 to-pure-white/50 blur-md"
                            />
                          ) : null}

                          <motion.div
                            animate={{
                              scale: isCurrentGate ? 1.08 : 1,
                            }}
                            transition={{ duration: 0.4, ease: EDITORIAL_EASE }}
                            className={`relative flex h-12 w-12 items-center justify-center rounded-xl border transition-all duration-300 ${
                              isWaitingApproval
                                ? 'border-pure-white/80 bg-gradient-to-br from-pure-white/28 via-[#E8C868]/30 to-luminous-lime/25 text-pure-white shadow-[0_0_28px_rgba(232,200,104,0.55)] backdrop-blur-xl'
                                : isCurrentGate
                                  ? 'border-luminous-lime/70 bg-luminous-lime/20 text-pure-white shadow-lime-soft backdrop-blur-xl'
                                  : isCompleted
                                    ? 'border-luminous-lime/35 bg-olive-green/60 text-luminous-lime backdrop-blur-md'
                                    : 'border-muted-sage/20 bg-dark-forest/75 text-muted-sage/65'
                            }`}
                          >
                            <Icon className="h-[19px] w-[19px]" strokeWidth={1.7} />
                          </motion.div>
                        </div>

                        <span
                          className={`mt-3 text-[12.5px] tracking-[-0.01em] sm:text-[13px] ${
                            isCurrentGate
                              ? 'font-medium text-pure-white'
                              : isCompleted
                                ? 'font-normal text-warm-white/90'
                                : 'font-light text-warm-white/40'
                          }`}
                        >
                          {node.label}
                        </span>

                        <span
                          className={`mt-0.5 font-mono text-[10px] ${
                            isWaitingApproval
                              ? 'text-[#E8C868]'
                              : isCurrentGate
                                ? 'text-luminous-lime'
                                : isCompleted
                                  ? 'text-soft-sage/85'
                                  : 'text-muted-sage/50'
                          }`}
                        >
                          {statusSub}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* BOTTOM: Focal Interactive Slide-to-Approve Control */}
              <div className="relative z-10">
                <SlideToApproveControl
                  status={approval.status}
                  onApprove={approval.approve}
                  onReject={approval.reject}
                  onReset={approval.reset}
                />
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};
