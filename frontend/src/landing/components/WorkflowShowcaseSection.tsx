import React, { useRef } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  CheckCircle2,
  Cpu,
  GitBranch,
  Inbox,
  Play,
  Save,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  BRAND,
  BUILDER_LIBRARY,
  BUILDER_NODES,
  WORKFLOW_SHOWCASE_SECTION,
} from '../data/landingData';
import { useWorkflowShowcase } from '../hooks/useLandingInteractions';
import {
  EDITORIAL_EASE,
  pathDrawVariants,
  staggerContainerVariants,
  staggerItemVariants,
  VIEWPORT_CONFIG,
} from '../lib/motion';
import { AmbientGlow } from './AmbientGlow';
import { SectionHeading } from './SectionHeading';

export interface WorkflowShowcaseSectionProps {
  readonly id?: string;
}

export const WorkflowShowcaseSection: React.FC<
  WorkflowShowcaseSectionProps
> = ({ id = 'workflow' }) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const {
    selectedNodeId,
    selectedNode,
    selectNode,
    actionMessage,
    triggerAction,
  } = useWorkflowShowcase();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'center center'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 110,
    damping: 26,
    restDelta: 0.001,
  });

  // Scroll-Driven Perspective Lift & Parallax Bezel
  const frameScale = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [1, 1] : [0.94, 1]
  );
  const frameY = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [48, 0]
  );
  const frameRotateX = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [7, 0]
  );
  const bezelBgY = useTransform(
    smoothProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : [-30, 24]
  );

  return (
    <section
      id={id}
      ref={sectionRef}
      className="relative w-full py-24 lg:py-32"
      style={{ perspective: 1400 }}
    >
      <AmbientGlow
        intensity="soft"
        duration={13}
        className="absolute top-1/2 left-1/2 h-[420px] w-[760px] -translate-x-1/2 -translate-y-1/2 bg-olive-green/45"
      />

      <div className="relative z-10 mx-auto w-full max-w-[1160px] px-6 lg:px-10">
        <SectionHeading
          badge={WORKFLOW_SHOWCASE_SECTION.badge}
          lead={WORKFLOW_SHOWCASE_SECTION.headlineLead}
          accent={WORKFLOW_SHOWCASE_SECTION.headlineAccent}
          subtitle={WORKFLOW_SHOWCASE_SECTION.subtitle}
        />

        {/* Scroll-Driven Nature-Backed Liquid Glass Bezel Frame */}
        <motion.div
          style={{
            scale: frameScale,
            y: frameY,
            rotateX: frameRotateX,
            transformOrigin: 'center top',
          }}
          className="liquid-glass-hero relative mt-14 overflow-hidden rounded-[24px] p-3 shadow-glass will-change-transform sm:p-4"
        >
          {/* Parallax Sunlit Olive Nature Backdrop refracting through Liquid Glass bezel */}
          <motion.div
            style={{ y: bezelBgY }}
            className="pointer-events-none absolute -inset-y-10 inset-x-0 z-0 overflow-hidden select-none will-change-transform"
          >
            <img
              src={BRAND.heroBackdrop}
              alt=""
              aria-hidden="true"
              className="h-full w-full scale-110 object-cover object-center opacity-42 blur-[5px]"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-olive-green/20 via-olive-black/58 to-olive-black" />
          </motion.div>

          {/* Inner Workflow Builder Liquid Glass Frame */}
          <div className="liquid-glass relative z-10 overflow-hidden rounded-2xl">
            {/* Top Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-muted-sage/15 bg-dark-forest/80 px-4 py-3 sm:px-5">
              <div className="flex items-center gap-3">
                <span className="text-[13.5px] font-normal text-pure-white">
                  {WORKFLOW_SHOWCASE_SECTION.workflowName}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded border border-luminous-lime/25 bg-luminous-lime/10 px-2 py-0.5 font-mono text-[10px] tracking-wider text-luminous-lime">
                  <span className="h-1.5 w-1.5 rounded-full bg-luminous-lime animate-pulse" />
                  {WORKFLOW_SHOWCASE_SECTION.workflowStatus}
                </span>
                {actionMessage ? (
                  <span className="hidden font-mono text-[11px] text-soft-sage sm:inline">
                    · {actionMessage}
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerAction('Đã lưu cấu hình luồng')}
                  className="btn-secondary-rect px-3 py-1.5 text-[12px]"
                >
                  <Save className="h-3.5 w-3.5 text-soft-sage" />
                  <span>{WORKFLOW_SHOWCASE_SECTION.actions.save}</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerAction('Đã kiểm tra kết nối luồng')}
                  className="btn-secondary-rect px-3 py-1.5 text-[12px]"
                >
                  <Play className="h-3.5 w-3.5 text-soft-sage" />
                  <span>{WORKFLOW_SHOWCASE_SECTION.actions.test}</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerAction('Sẵn sàng ban hành')}
                  className="btn-primary-rect px-3.5 py-1.5 text-[12px]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{WORKFLOW_SHOWCASE_SECTION.actions.publish}</span>
                </button>
              </div>
            </div>

            {/* 3-Column Builder Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left Panel: Staggered Component Library */}
              <div className="border-b border-muted-sage/15 bg-dark-forest/50 p-4 lg:col-span-3 lg:border-r lg:border-b-0">
                <div className="mb-3 text-[10.5px] font-medium uppercase tracking-[0.11em] text-muted-sage">
                  {WORKFLOW_SHOWCASE_SECTION.libraryTitle}
                </div>
                <motion.div
                  variants={staggerContainerVariants}
                  initial="hidden"
                  whileInView="visible"
                  viewport={VIEWPORT_CONFIG}
                  className="grid grid-cols-2 gap-2 lg:grid-cols-1"
                >
                  {BUILDER_LIBRARY.map((item) => {
                    const Icon =
                      item.category === 'intake'
                        ? Inbox
                        : item.category === 'ai'
                          ? Cpu
                          : item.category === 'logic'
                            ? GitBranch
                            : ShieldCheck;

                    return (
                      <motion.div
                        key={item.id}
                        variants={staggerItemVariants}
                        className="liquid-glass-row flex items-start gap-2.5 rounded-xl p-2.5"
                      >
                        <div className="liquid-glass-icon mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-pure-white">
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-normal text-warm-white">
                            {item.title}
                          </div>
                          <div className="truncate text-[11px] font-light text-soft-sage/75">
                            {item.subtitle}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </motion.div>
              </div>

              {/* Center Panel: Interactive Workflow Canvas with Animated Path Pulses */}
              <div className="relative flex flex-col items-center justify-center overflow-hidden bg-dot-grid px-5 py-10 lg:col-span-6 lg:px-8">
                {/* Ambient subtle side-branch workflow paths */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 520 340"
                  fill="none"
                  className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
                >
                  <motion.path
                    d="M 260 68 C 120 68, 92 140, 92 170 C 92 200, 120 272, 260 272"
                    stroke="#747C5E"
                    strokeOpacity="0.45"
                    strokeDasharray="4 6"
                    strokeWidth="1"
                    variants={pathDrawVariants}
                    initial="hidden"
                    whileInView="visible"
                    viewport={VIEWPORT_CONFIG}
                    custom={0.4}
                  />
                  <motion.path
                    d="M 260 68 C 400 68, 428 140, 428 170 C 428 200, 400 272, 260 272"
                    stroke="#747C5E"
                    strokeOpacity="0.45"
                    strokeDasharray="4 6"
                    strokeWidth="1"
                    variants={pathDrawVariants}
                    initial="hidden"
                    whileInView="visible"
                    viewport={VIEWPORT_CONFIG}
                    custom={0.5}
                  />
                </svg>

                <motion.div
                  variants={staggerContainerVariants}
                  initial="hidden"
                  whileInView="visible"
                  viewport={VIEWPORT_CONFIG}
                  className="relative z-10 flex w-full max-w-md flex-col items-center"
                >
                  {BUILDER_NODES.map((node, index) => {
                    const isSelected = node.id === selectedNodeId;
                    const NodeIcon =
                      index === 0
                        ? Inbox
                        : index === 1
                          ? Cpu
                          : CheckCircle2;

                    return (
                      <React.Fragment key={node.id}>
                        <motion.button
                          type="button"
                          variants={staggerItemVariants}
                          onClick={() => selectNode(node.id)}
                          whileHover={
                            prefersReducedMotion ? undefined : { scale: 1.015 }
                          }
                          whileTap={
                            prefersReducedMotion ? undefined : { scale: 0.99 }
                          }
                          className={`group flex w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left transition-all duration-200 ${
                            isSelected
                              ? 'liquid-glass border border-luminous-lime/45 shadow-lime-soft'
                              : 'liquid-glass-row'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                                isSelected
                                  ? 'liquid-glass-icon border-luminous-lime/55 text-luminous-lime'
                                  : 'liquid-glass-icon text-pure-white/85'
                              }`}
                            >
                              <NodeIcon className="h-4 w-4" />
                            </span>
                            <div>
                              <div className="text-[13.5px] font-normal text-pure-white">
                                {node.title}
                              </div>
                              <div className="text-[11.5px] font-light text-soft-sage">
                                {node.subtitle}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`rounded px-2 py-0.5 font-mono text-[9.5px] tracking-wider ${
                              isSelected
                                ? 'bg-luminous-lime/20 text-luminous-lime'
                                : 'bg-olive-black/70 text-muted-sage'
                            }`}
                          >
                            {node.statusLabel}
                          </span>
                        </motion.button>

                        {/* Animated Vertical Workflow Edge with Luminous Energy Pulse */}
                        {index < BUILDER_NODES.length - 1 ? (
                          <div className="relative flex h-12 w-8 items-center justify-center">
                            <svg
                              viewBox="0 0 24 48"
                              fill="none"
                              className="h-full w-6"
                            >
                              <motion.path
                                d="M12 0 V48"
                                stroke="#747C5E"
                                strokeOpacity="0.45"
                                strokeWidth="1.25"
                                variants={pathDrawVariants}
                                initial="hidden"
                                whileInView="visible"
                                viewport={VIEWPORT_CONFIG}
                                custom={0.25 + index * 0.2}
                              />
                              {!prefersReducedMotion ? (
                                <>
                                  <motion.path
                                    d="M12 0 V48"
                                    stroke="#D5DF85"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeDasharray="14 48"
                                    initial={{ strokeDashoffset: 62 }}
                                    animate={{ strokeDashoffset: -14 }}
                                    transition={{
                                      duration: 1.9,
                                      delay: index * 0.65,
                                      repeat: Infinity,
                                      ease: EDITORIAL_EASE,
                                    }}
                                  />
                                  <motion.circle
                                    cx="12"
                                    r="2.8"
                                    fill="#FFFFFF"
                                    initial={{ cy: 2, opacity: 0 }}
                                    animate={{ cy: [2, 46], opacity: [0, 1, 0] }}
                                    transition={{
                                      duration: 1.9,
                                      delay: index * 0.65,
                                      repeat: Infinity,
                                      ease: EDITORIAL_EASE,
                                    }}
                                  />
                                </>
                              ) : (
                                <circle cx="12" cy="24" r="2.5" fill="#D5DF85" />
                              )}
                            </svg>
                          </div>
                        ) : null}
                      </React.Fragment>
                    );
                  })}
                </motion.div>
              </div>

              {/* Right Panel: Node Inspector */}
              <div className="border-t border-muted-sage/15 bg-dark-forest/55 p-4 lg:col-span-3 lg:border-t-0 lg:border-l">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[10.5px] font-medium uppercase tracking-[0.11em] text-muted-sage">
                    {WORKFLOW_SHOWCASE_SECTION.inspectorTitle}
                  </span>
                  <span className="font-mono text-[10px] text-luminous-lime">
                    #{selectedNode.stepCode}
                  </span>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="mb-1 text-[11px] text-soft-sage/80">
                      Mã thành phần
                    </div>
                    <div className="rounded-lg border border-muted-sage/20 bg-olive-black/75 px-3 py-2 font-mono text-[11.5px] text-warm-white">
                      {selectedNode.nodeKey}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 text-[11px] text-soft-sage/80">
                      Chính sách kiểm soát
                    </div>
                    <div className="rounded-lg border border-luminous-lime/20 bg-olive-black/75 px-3 py-2 font-mono text-[11.5px] text-luminous-lime">
                      {selectedNode.policy}
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-muted-sage/15 pt-3">
                    {[
                      {
                        label: 'Bắt buộc phê duyệt',
                        enabled: selectedNode.requireApproval,
                      },
                      {
                        label: 'Ghi nhận nhật ký',
                        enabled: selectedNode.auditLog,
                      },
                      {
                        label: 'Tự động thử lại',
                        enabled: selectedNode.autoRetry,
                      },
                    ].map((toggle) => (
                      <div
                        key={toggle.label}
                        className="flex items-center justify-between rounded-lg bg-olive-black/45 px-3 py-2"
                      >
                        <span className="text-[12px] font-light text-warm-white/85">
                          {toggle.label}
                        </span>
                        <span
                          className={`h-2 w-2 rounded-full ${
                            toggle.enabled
                              ? 'bg-luminous-lime shadow-[0_0_8px_rgba(213,223,133,0.9)]'
                              : 'bg-muted-sage/40'
                          }`}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
