/**
 * VADIRAS FLOW — Strict WorkflowGraphSpec Sanitizer (`extra="forbid"` safe)
 * Strips all `@xyflow/react` render/layout properties (`position`, `measured`, `selected`, `dragging`, etc.)
 * and enforces lowercase `TRIGGER.config.source` (`api | manual | webhook | schedule`).
 */

import type { Edge, Node } from '@xyflow/react';
import type { NodeStepType } from '../types/backend';

export type ValidTriggerSource = 'api' | 'manual' | 'webhook' | 'schedule';

export interface CleanWorkflowNodeSpec {
  id: string;
  type: NodeStepType;
  label: string;
  config: Record<string, unknown>;
}

export interface CleanWorkflowEdgeSpec {
  source: string;
  target: string;
  condition?: string;
}

export interface CleanWorkflowGraphSpec {
  nodes: CleanWorkflowNodeSpec[];
  edges: CleanWorkflowEdgeSpec[];
}

const VALID_TRIGGER_SOURCES = new Set<ValidTriggerSource>([
  'api',
  'manual',
  'webhook',
  'schedule',
]);

export function normalizeTriggerSource(raw: unknown): ValidTriggerSource {
  const lowered = String(raw ?? 'manual').trim().toLowerCase() as ValidTriggerSource;
  return VALID_TRIGGER_SOURCES.has(lowered) ? lowered : 'manual';
}

export function sanitizeWorkflowGraphSpec<
  T extends { stepType: NodeStepType; label: string; config: Record<string, unknown> },
>(nodes: Node<T>[], edges: Edge[]): CleanWorkflowGraphSpec {
  const cleanNodes: CleanWorkflowNodeSpec[] = nodes.map((n) => {
    const cleanConfig: Record<string, unknown> = { ...n.data.config };
    if (n.data.stepType === 'TRIGGER') {
      cleanConfig.source = normalizeTriggerSource(cleanConfig.source);
    }
    return {
      id: n.id,
      type: n.data.stepType,
      label: n.data.label,
      config: cleanConfig,
    };
  });

  const cleanEdges: CleanWorkflowEdgeSpec[] = edges.map((e) => {
    const edge: CleanWorkflowEdgeSpec = {
      source: e.source,
      target: e.target,
    };
    if (typeof e.label === 'string' && e.label.trim()) {
      edge.condition = e.label.trim();
    }
    return edge;
  });

  return { nodes: cleanNodes, edges: cleanEdges };
}
