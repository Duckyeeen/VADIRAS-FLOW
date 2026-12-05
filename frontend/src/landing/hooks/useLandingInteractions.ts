import { useCallback, useEffect, useState } from 'react';
import {
  BUILDER_NODES,
  CONTROL_STEPS,
  PRODUCTIVITY_TIMEFRAMES,
} from '../data/landingData';
import type { AuthMode } from '../data/authData';

export type AppView = 'landing' | 'register' | 'login';

function parseHashView(): AppView {
  const hash = window.location.hash.toLowerCase();
  if (hash === '#/register' || hash === '#register') return 'register';
  if (hash === '#/login' || hash === '#login') return 'login';
  return 'landing';
}

export function useAppNavigation() {
  const [view, setView] = useState<AppView>(() => parseHashView());

  useEffect(() => {
    const onHashChange = () => setView(parseHashView());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateToAuth = useCallback((mode: AuthMode) => {
    const nextHash = mode === 'login' ? '#/login' : '#/register';
    window.location.hash = nextHash;
    setView(mode);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const navigateToLanding = useCallback(() => {
    if (window.location.hash) {
      window.history.pushState(null, '', window.location.pathname);
    }
    setView('landing');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  return { view, navigateToAuth, navigateToLanding };
}

export type ApprovalDemoState = 'pending' | 'approved' | 'rejected';

export function useProductivityTimeframe() {
  const [index, setIndex] = useState(0);

  const cycleTimeframe = useCallback(() => {
    setIndex((prev) => (prev + 1) % PRODUCTIVITY_TIMEFRAMES.length);
  }, []);

  return {
    timeframe: PRODUCTIVITY_TIMEFRAMES[index],
    cycleTimeframe,
  };
}

export function useApprovalPreview() {
  const [status, setStatus] = useState<ApprovalDemoState>('pending');

  const approve = useCallback(() => setStatus('approved'), []);
  const reject = useCallback(() => setStatus('rejected'), []);
  const reset = useCallback(() => setStatus('pending'), []);

  return { status, approve, reject, reset };
}

export function useWorkflowShowcase() {
  const [selectedNodeId, setSelectedNodeId] = useState<string>(BUILDER_NODES[1].id);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const selectedNode =
    BUILDER_NODES.find((node) => node.id === selectedNodeId) ?? BUILDER_NODES[1];

  const triggerAction = useCallback((label: string) => {
    setActionMessage(label);
    window.setTimeout(() => {
      setActionMessage((prev) => (prev === label ? null : prev));
    }, 2400);
  }, []);

  return {
    selectedNodeId,
    selectedNode,
    selectNode: setSelectedNodeId,
    actionMessage,
    triggerAction,
  };
}

export function useControlStepRail() {
  const defaultActive =
    CONTROL_STEPS.find((step) => step.highlight)?.id ?? CONTROL_STEPS[3].id;
  const [activeStepId, setActiveStepId] = useState<string>(defaultActive);

  return {
    activeStepId,
    selectStep: setActiveStepId,
  };
}

export function useWorkspaceModal() {
  const [isOpen, setIsOpen] = useState(false);

  const openModal = useCallback(() => setIsOpen(true), []);
  const closeModal = useCallback(() => setIsOpen(false), []);

  return { isOpen, openModal, closeModal };
}
