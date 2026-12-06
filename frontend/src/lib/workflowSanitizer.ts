/**
 * VADIRAS FLOW — Strict WorkflowGraphSpec Sanitizer (`extra="forbid"` safe)
 * Strips all `@xyflow/react` render/layout properties (`position`, `measured`, `selected`, `dragging`, etc.)
 * and outputs a valid Backend `WorkflowGraphSpec` (`nodes[].name`, `edges[].id`, `request_type`).
 */

import type { Edge, Node } from '@xyflow/react';
import type { NodeStepType } from '../types/backend';

export type ValidTriggerSource = 'api' | 'manual' | 'webhook' | 'schedule';

export interface CleanWorkflowNodeSpec {
  id: string;
  type: NodeStepType;
  name: string;
  config: Record<string, unknown>;
}

export interface CleanWorkflowEdgeSpec {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface CleanWorkflowGraphSpec {
  workflow_id: string;
  version: number;
  name: string;
  description: string;
  domain_pack: string;
  request_type: string;
  nodes: CleanWorkflowNodeSpec[];
  edges: CleanWorkflowEdgeSpec[];
}

export interface GraphMetaOptions {
  workflowId?: string;
  version?: number;
  name?: string;
  description?: string;
  requestType?: string;
}

const VALID_TRIGGER_SOURCES = new Set<ValidTriggerSource>([
  'api',
  'manual',
  'webhook',
  'schedule',
]);

export function normalizeTriggerSource(raw: unknown): ValidTriggerSource {
  const lowered = String(raw ?? 'api').trim().toLowerCase() as ValidTriggerSource;
  return VALID_TRIGGER_SOURCES.has(lowered) ? lowered : 'api';
}

function normalizeNodeConfig(
  stepType: NodeStepType,
  rawConfig: Record<string, unknown>,
  label: string,
  requestType: string
): Record<string, unknown> {
  const cfg = { ...rawConfig };
  switch (stepType) {
    case 'TRIGGER':
      return { source: normalizeTriggerSource(cfg.source) };
    case 'CLASSIFY':
      return {
        request_type: String(cfg.request_type || requestType || 'SERVICE_REQUEST'),
        require_completeness_check: cfg.require_completeness_check !== false,
      };
    case 'AI_ANALYSIS':
      return {
        roles: Array.isArray(cfg.roles) && cfg.roles.length > 0
          ? cfg.roles
          : ['request_analyst', 'security_risk_analyst'],
        max_rounds: Math.min(2, Math.max(1, Number(cfg.max_rounds) || 1)),
      };
    case 'CONDITION':
      return {
        default_branch_label: String(cfg.default_branch_label || 'mac_dinh'),
      };
    case 'AGENT_TASK':
      return {
        role_code: String(cfg.role_code || 'technical_analyst'),
        capability: String(cfg.capability || 'request:analyze'),
      };
    case 'HUMAN_TASK':
      return {
        department_code: String(cfg.department_code || 'SUPPORT'),
        title: String(cfg.title || label || 'Đầu việc xử lý').slice(0, 200),
        instructions: String(cfg.instructions || ''),
      };
    case 'APPROVAL':
      return {
        required_role: String(cfg.required_role || 'department_manager'),
        approval_timeout_hours: Math.min(720, Math.max(1, Number(cfg.approval_timeout_hours) || 24)),
        reason_template: String(cfg.reason_template || 'Phê duyệt thực thi bước nhạy cảm.'),
      };
    case 'CONNECTOR_ACTION':
      return {
        connector: String(cfg.connector || 'github'),
        action: String(cfg.action || 'create_issue').replace(/^github:/, ''),
        target_repository: String(cfg.target_repository || cfg.resource_scope || 'Duckyeeen/VADIRAS-FLOW'),
        parameters:
          cfg.parameters && typeof cfg.parameters === 'object' && !Array.isArray(cfg.parameters)
            ? (cfg.parameters as Record<string, unknown>)
            : {},
      };
    case 'WAIT_EVENT':
      return {
        event_source: String(cfg.event_source || 'github'),
        event_type: String(cfg.event_type || 'issue.updated'),
        timeout_hours: Math.min(720, Math.max(1, Number(cfg.timeout_hours) || 48)),
      };
    case 'NOTIFICATION': {
      const aud = String(cfg.audience || 'INTERNAL_ONLY').toUpperCase();
      return {
        audience: aud === 'CUSTOMER_VISIBLE' ? 'CUSTOMER_VISIBLE' : 'INTERNAL_ONLY',
        channel: 'in_app',
        template_code: String(cfg.template_code || 'workflow_progress_update'),
      };
    }
    case 'VERIFICATION':
      return {
        evaluator_type: 'DETERMINISTIC_FIRST',
        require_read_back: cfg.require_read_back !== false,
        postconditions: Array.isArray(cfg.postconditions) ? cfg.postconditions : [],
        evidence_sources: Array.isArray(cfg.evidence_sources) ? cfg.evidence_sources : [],
        freshness_seconds: Math.min(86400, Math.max(10, Number(cfg.freshness_seconds) || 300)),
      };
    case 'END':
      return {
        expected_outcome:
          String(cfg.expected_outcome || 'VERIFIED') === 'PARTIALLY_VERIFIED'
            ? 'PARTIALLY_VERIFIED'
            : 'VERIFIED',
      };
    default:
      return cfg;
  }
}

export function sanitizeWorkflowGraphSpec<
  T extends { stepType: NodeStepType; label: string; config: Record<string, unknown> },
>(
  nodes: Node<T>[],
  edges: Edge[],
  meta: GraphMetaOptions = {}
): CleanWorkflowGraphSpec {
  const requestType = (meta.requestType || 'CHANGE').toUpperCase();
  const cleanNodes: CleanWorkflowNodeSpec[] = nodes.map((n) => ({
    id: n.id,
    type: n.data.stepType,
    name: (n.data.label || n.id).trim(),
    config: normalizeNodeConfig(n.data.stepType, n.data.config || {}, n.data.label, requestType),
  }));

  const cleanEdges: CleanWorkflowEdgeSpec[] = edges.map((e, idx) => {
    const edge: CleanWorkflowEdgeSpec = {
      id: e.id || `e${idx + 1}`,
      source: e.source,
      target: e.target,
    };
    if (typeof e.label === 'string' && e.label.trim()) {
      edge.label = e.label.trim();
    }
    return edge;
  });

  return {
    workflow_id: (meta.workflowId || 'wf-studio-draft').trim(),
    version: Math.max(1, Number(meta.version) || 1),
    name: (meta.name || 'Quy trình tự động hóa').trim(),
    description: (meta.description || 'Thiết kế từ Xưởng thiết kế VADIRAS FLOW.').trim(),
    domain_pack: 'enterprise_core',
    request_type: requestType,
    nodes: cleanNodes,
    edges: cleanEdges,
  };
}
