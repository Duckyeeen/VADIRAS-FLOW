import { useEffect, useRef, useState } from 'react';

/**
 * VADIRAS FLOW — Shared Motion Tokens
 * Principle: Motion communicates state, hierarchy and interaction — premium through restraint.
 */

export const MOTION_DURATION = {
  fast: 120,
  normal: 180,
  medium: 220,
  slow: 300,
  chart: 500,
} as const;

export const MOTION_EASING = {
  standard: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  tuple: [0.2, 0.8, 0.2, 1] as const,
} as const;

/**
 * Reusable motion presets per product surface.
 * Kept strictly separate from business logic and API state.
 */
export const MOTION_PRESETS = {
  appShell: {
    sidebar: { durationMs: 200, easing: MOTION_EASING.standard },
    dropdown: { durationMs: 160, easing: MOTION_EASING.standard },
    notificationPanel: { durationMs: 200, easing: MOTION_EASING.standard },
    pageTransition: { durationMs: 200, offsetY: 6, easing: MOTION_EASING.standard },
  },
  dashboard: {
    kpiStaggerStepMs: 45,
    kpiCountUpMs: 450,
    kpiMaxHoverLiftPx: 2,
    chartRevealMs: MOTION_DURATION.chart,
  },
  workflowBuilder: {
    selectedNodeMs: MOTION_DURATION.normal,
    inspectorMs: 200,
    accordionMs: MOTION_DURATION.medium,
    validationMs: MOTION_DURATION.normal,
  },
  approvalCenter: {
    cardSelectionMs: MOTION_DURATION.normal,
    accordionMs: MOTION_DURATION.medium,
    modalMs: MOTION_DURATION.normal,
    toastMs: MOTION_DURATION.normal,
  },
  workflowList: {
    rowHoverMs: MOTION_DURATION.fast,
    versionPanelMs: 200,
    publishModalMs: MOTION_DURATION.normal,
  },
  executionDetail: {
    nodeProgressMs: MOTION_DURATION.medium,
    completedCheckMs: MOTION_DURATION.normal,
    timelineRevealMs: MOTION_DURATION.normal,
    sseStatusMs: MOTION_DURATION.normal,
    technicalAccordionMs: MOTION_DURATION.medium,
  },
} as const;

/**
 * Subscribes to OS `prefers-reduced-motion: reduce`.
 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/**
 * Counts up a KPI numeric value STRICTLY ONCE when initial data arrives.
 * Uses requestAnimationFrame (never setInterval) and respects `prefers-reduced-motion`.
 */
export function useCountUpOnce(
  target: number | null | undefined,
  options?: { durationMs?: number; decimals?: number }
): number {
  const reducedMotion = usePrefersReducedMotion();
  const hasAnimatedRef = useRef(false);
  const durationMs = options?.durationMs ?? MOTION_PRESETS.dashboard.kpiCountUpMs;
  const decimals = options?.decimals ?? 0;

  const [displayValue, setDisplayValue] = useState<number>(() =>
    typeof target === 'number' && reducedMotion ? target : 0
  );

  useEffect(() => {
    if (typeof target !== 'number' || Number.isNaN(target)) return;

    if (reducedMotion || hasAnimatedRef.current) {
      setDisplayValue(target);
      hasAnimatedRef.current = true;
      return;
    }

    hasAnimatedRef.current = true;
    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      // Cubic ease-out approximating cubic-bezier(0.2, 0.8, 0.2, 1)
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = target * eased;
      const factor = Math.pow(10, decimals);
      setDisplayValue(Math.round(next * factor) / factor);

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayValue(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs, decimals, reducedMotion]);

  return displayValue;
}
