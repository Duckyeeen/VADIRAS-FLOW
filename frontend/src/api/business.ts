/**
 * VADIRAS FLOW — Business (Enterprise) Live API Service (`/api/v1/*`)
 * Strict `extra="forbid"` payloads, UUIDv4 Idempotency-Key on creates/runs.
 */

import type {
  BusinessProjectInvitation,
  BusinessProjectItem,
  BusinessProjectMember,
  CustomerProjectRole,
  RequestPriority,
  RequestStatus,
  RequestType,
} from '../types/backend';
import type { CleanWorkflowGraphSpec } from '../lib/workflowSanitizer';
import { apiRequest, createIdempotencyKey } from './client';

interface MetricsFilterParams {
  from_date?: string;
  to_date?: string;
  department_id?: string;
  request_type?: string;
}

function buildMetricsQuery(params?: MetricsFilterParams): string {
  const qs = new URLSearchParams();
  if (params?.from_date) qs.set('from_date', params.from_date);
  if (params?.to_date) qs.set('to_date', params.to_date);
  if (params?.department_id) qs.set('department_id', params.department_id);
  if (params?.request_type) qs.set('request_type', params.request_type);
  const query = qs.toString();
  return query ? `?${query}` : '';
}

export const businessApi = {
  // Identity, Organization & Metrics
  getMe: () => apiRequest<Record<string, unknown>>('/auth/me'),
  listDepartments: () => apiRequest<{ items?: unknown[] } | unknown[]>('/departments'),
  listUsers: () => apiRequest<{ items?: unknown[] } | unknown[]>('/users'),
  getOverviewMetrics: (params?: MetricsFilterParams) =>
    apiRequest<Record<string, unknown>>(`/metrics/overview${buildMetricsQuery(params)}`),
  getSlaMetrics: (params?: MetricsFilterParams) =>
    apiRequest<Record<string, unknown>>(`/metrics/sla${buildMetricsQuery(params)}`),
  getCostMetrics: (params?: MetricsFilterParams) =>
    apiRequest<Record<string, unknown>>(`/metrics/cost${buildMetricsQuery(params)}`),
  getDepartmentMetrics: (params?: { from_date?: string; to_date?: string; request_type?: string }) =>
    apiRequest<Record<string, unknown> | unknown[]>(`/metrics/departments${buildMetricsQuery(params)}`),
  getAutomationMetrics: (params?: { from_date?: string; to_date?: string; department_id?: string }) =>
    apiRequest<Record<string, unknown>>(`/metrics/automation${buildMetricsQuery(params)}`),
  getAgents: () => apiRequest<Record<string, unknown> | unknown[]>('/agents'),
  getAgentMetrics: () => apiRequest<Record<string, unknown> | unknown[]>('/metrics/agents'),

  // Requests
  listRequests: (query?: { status?: string; priority?: string; page?: number; page_size?: number }) => {
    const qs = new URLSearchParams();
    if (query?.status) qs.set('status', query.status);
    if (query?.priority) qs.set('priority', query.priority);
    if (query?.page) qs.set('page', String(query.page));
    if (query?.page_size) qs.set('page_size', String(query.page_size));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ items?: unknown[]; data?: unknown[] }>(`/requests${suffix}`);
  },
  createRequest: (
    body: {
      title: string;
      description: string;
      request_type: RequestType;
      priority: RequestPriority;
      project_id?: string;
      department_code?: string;
    },
    idempotencyKey?: string
  ) => {
    const payload: Record<string, unknown> = {
      title: body.title,
      description: body.description,
      request_type: body.request_type,
      priority: body.priority,
    };
    if (body.project_id) payload.project_id = body.project_id;
    if (body.department_code) payload.department_code = body.department_code;
    return apiRequest<Record<string, unknown>>('/requests', {
      method: 'POST',
      body: payload,
      idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
    });
  },
  patchRequest: (
    requestId: string,
    body: Partial<{
      title: string;
      status: RequestStatus;
      priority: RequestPriority;
      department_code: string;
    }>
  ) => apiRequest<Record<string, unknown>>(`/requests/${requestId}`, { method: 'PATCH', body }),
  postRequestMessage: (
    requestId: string,
    body: { body: string; visibility: 'INTERNAL_ONLY' | 'CUSTOMER_VISIBLE'; message_kind?: string }
  ) => apiRequest<Record<string, unknown>>(`/requests/${requestId}/messages`, { method: 'POST', body }),
  analyzeRequest: (requestId: string) =>
    apiRequest<Record<string, unknown>>(`/requests/${requestId}/analyze`, { method: 'POST', body: {} }),
  proposeWorkflows: (requestId: string) =>
    apiRequest<Record<string, unknown>>(`/requests/${requestId}/propose-workflows`, {
      method: 'POST',
      body: {},
    }),
  getRequestVerification: (requestId: string) =>
    apiRequest<Record<string, unknown>>(`/requests/${requestId}/verification`),

  // Human Tasks
  listTasks: () => apiRequest<{ items?: unknown[] }>('/tasks'),
  claimTask: (taskId: string) =>
    apiRequest<Record<string, unknown>>(`/tasks/${taskId}/claim`, { method: 'POST', body: {} }),
  completeTask: (taskId: string, body: { completion_note: string; evidence: Record<string, unknown> }) =>
    apiRequest<Record<string, unknown>>(`/tasks/${taskId}/complete`, { method: 'POST', body }),
  blockTask: (taskId: string, body: { blocked_reason: string }) =>
    apiRequest<Record<string, unknown>>(`/tasks/${taskId}/block`, { method: 'POST', body }),

  // Workflows & Runs
  listWorkflows: () => apiRequest<{ items?: unknown[] }>('/workflows'),
  getWorkflow: (workflowId: string) =>
    apiRequest<Record<string, unknown>>(`/workflows/${workflowId}`),
  createWorkflow: (body: {
    code: string;
    name: string;
    description?: string;
    request_type: string;
    graph: Record<string, unknown>;
  }) => {
    const payload: Record<string, unknown> = {
      code: body.code,
      name: body.name,
      request_type: body.request_type,
      graph: body.graph,
    };
    if (body.description !== undefined) payload.description = body.description;
    return apiRequest<Record<string, unknown>>('/workflows', { method: 'POST', body: payload });
  },
  createWorkflowVersion: (workflowId: string, graph: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>(`/workflows/${workflowId}/versions`, {
      method: 'POST',
      body: { graph },
    }),
  aiGenerateWorkflow: (body: { prompt: string; request_type: string; workflow_name?: string }) =>
    apiRequest<Record<string, unknown>>('/workflows/ai-generate', {
      method: 'POST',
      body,
    }),
  getNodeRegistry: () => apiRequest<Record<string, unknown>>('/workflows/node-registry'),
  validateWorkflowGraph: (graph: CleanWorkflowGraphSpec) =>
    apiRequest<Record<string, unknown>>('/workflows/validate', { method: 'POST', body: { graph } }),
  publishWorkflow: (workflowId: string, versionId?: string | null) =>
    apiRequest<Record<string, unknown>>(`/workflows/${workflowId}/publish`, {
      method: 'POST',
      body: versionId ? { version_id: versionId } : {},
    }),
  listWorkflowRuns: () => apiRequest<{ items?: unknown[] }>('/workflow-runs'),
  getWorkflowRun: (runId: string) => apiRequest<Record<string, unknown>>(`/workflow-runs/${runId}`),
  startWorkflowRun: (
    body: {
      workflow_version_id: string;
      request_id: string;
      trigger_input?: Record<string, unknown>;
    },
    idempotencyKey?: string
  ) => {
    const payload: Record<string, unknown> = {
      workflow_version_id: body.workflow_version_id,
      request_id: body.request_id,
    };
    if (body.trigger_input && Object.keys(body.trigger_input).length > 0) {
      payload.trigger_input = body.trigger_input;
    }
    return apiRequest<Record<string, unknown>>('/workflow-runs', {
      method: 'POST',
      body: payload,
      idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
    });
  },
  pauseRun: (runId: string) =>
    apiRequest<Record<string, unknown>>(`/workflow-runs/${runId}/pause`, { method: 'POST', body: {} }),
  resumeRun: (runId: string) =>
    apiRequest<Record<string, unknown>>(`/workflow-runs/${runId}/resume`, { method: 'POST', body: {} }),
  cancelRun: (runId: string) =>
    apiRequest<Record<string, unknown>>(`/workflow-runs/${runId}/cancel`, { method: 'POST', body: {} }),
  replanRun: (runId: string, body: { reason: string; proposed_graph: Record<string, unknown> }) =>
    apiRequest<Record<string, unknown>>(`/workflow-runs/${runId}/replan`, { method: 'POST', body }),
  getRunEvidence: (runId: string) =>
    apiRequest<{ items?: unknown[] }>(`/workflow-runs/${runId}/evidence`),

  // Approvals & Governance
  listApprovals: () => apiRequest<{ items?: unknown[] }>('/approvals'),
  decideApproval: (approvalId: string, body: { decision: 'APPROVED' | 'REJECTED'; rationale: string }) =>
    apiRequest<Record<string, unknown>>(`/approvals/${approvalId}/decision`, {
      method: 'POST',
      body,
    }),
  evaluatePolicy: (body: {
    actor_id: string;
    actor_type: 'USER' | 'AGENT';
    action: string;
    resource_scope: string;
    side_effect_class: 'NONE' | 'READ' | 'WRITE';
    impact_score: number;
    likelihood_score: number;
    estimated_cost_usd?: number;
  }) => apiRequest<Record<string, unknown>>('/governance/evaluate', { method: 'POST', body }),

  // Audit, Connectors, Memory
  listAuditLogs: () => apiRequest<{ items?: unknown[] }>('/audit-logs'),
  listConnectors: () => apiRequest<{ items?: unknown[] } | unknown[]>('/connectors'),
  getGithubStatus: () => apiRequest<Record<string, unknown>>('/connectors/github/status'),
  reconcileGithub: () =>
    apiRequest<Record<string, unknown>>('/connectors/github/reconcile', { method: 'POST', body: {} }),
  searchMemory: (q: string) =>
    apiRequest<{ hits?: unknown[] }>(`/memory/search?q=${encodeURIComponent(q)}`),
  createMemoryItem: (body: Record<string, unknown>) =>
    apiRequest<Record<string, unknown>>('/memory/items', { method: 'POST', body }),
  promoteMemoryItem: (itemId: string) =>
    apiRequest<Record<string, unknown>>(`/memory/items/${itemId}/promote`, { method: 'POST', body: {} }),

  // Business Projects (`/api/v1/business/projects`)
  listProjects: (status?: string) =>
    apiRequest<{ items?: BusinessProjectItem[] }>(
      `/business/projects${status && status !== 'ALL' ? `?status=${status}` : ''}`
    ),
  createProject: (body: {
    code: string;
    name: string;
    description?: string;
    customer_account_ref: string;
  }) => apiRequest<BusinessProjectItem>('/business/projects', { method: 'POST', body }),
  patchProject: (
    projectId: string,
    body: { name?: string; description?: string; customer_account_ref?: string }
  ) =>
    apiRequest<BusinessProjectItem>(`/business/projects/${projectId}`, {
      method: 'PATCH',
      body,
    }),
  closeProject: (projectId: string) =>
    apiRequest<BusinessProjectItem>(`/business/projects/${projectId}/close`, {
      method: 'POST',
      body: {},
    }),
  archiveProject: (projectId: string) =>
    apiRequest<BusinessProjectItem>(`/business/projects/${projectId}/archive`, {
      method: 'POST',
      body: {},
    }),
  listProjectInvitations: (projectId: string) =>
    apiRequest<{ items?: BusinessProjectInvitation[] }>(
      `/business/projects/${projectId}/invitations`
    ),
  createProjectInvitation: (
    projectId: string,
    body: { invited_email: string; role: CustomerProjectRole; expires_in_hours?: number }
  ) =>
    apiRequest<BusinessProjectInvitation>(`/business/projects/${projectId}/invitations`, {
      method: 'POST',
      body,
    }),
  revokeProjectInvitation: (projectId: string, invitationId: string) =>
    apiRequest<BusinessProjectInvitation>(
      `/business/projects/${projectId}/invitations/${invitationId}/revoke`,
      { method: 'POST', body: {} }
    ),
  listProjectMembers: (projectId: string) =>
    apiRequest<{ items?: BusinessProjectMember[] }>(`/business/projects/${projectId}/members`),
  removeProjectMember: (projectId: string, memberId: string) =>
    apiRequest<void>(`/business/projects/${projectId}/members/${memberId}`, {
      method: 'DELETE',
    }),
};
