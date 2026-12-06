/**
 * VADIRAS FLOW — Personal Workspace Live API Service (`/api/v1/personal/*`)
 * Matches Personal-specific endpoints:
 * - Publish: POST /personal/workflows/{wid}/versions/{vid}/publish (no body)
 * - Decide Approval: POST /personal/approvals/{aid}/decide (with expected_parameter_hash)
 * - Run Control: POST /personal/workflow-runs/{rid}/{pause|resume|cancel} (required `{ reason }`)
 * - Memory Search: GET /personal/memory/search -> `{ items: [...] }`
 */

import type { CleanWorkflowGraphSpec } from '../lib/workflowSanitizer';
import { apiRequest, createIdempotencyKey } from './client';

export const personalApi = {
  getMe: () =>
    apiRequest<{
      user_id?: string;
      full_name?: string;
      email?: string;
      email_verified?: boolean;
      workspace_name?: string;
      workspace?: { id: string; name: string; is_active?: boolean; settings?: Record<string, unknown> };
    }>('/personal/me'),
  patchWorkspace: (body: { full_name?: string; workspace_name?: string; settings?: Record<string, unknown> }) =>
    apiRequest<Record<string, unknown>>('/personal/workspace', { method: 'PATCH', body }),

  // Requests
  listRequests: (status?: string) =>
    apiRequest<{ items?: unknown[] }>(
      `/personal/requests${status && status !== 'ALL' ? `?status=${status}` : ''}`
    ),
  createRequest: (body: { title: string; description: string }) =>
    apiRequest<Record<string, unknown>>('/personal/requests', {
      method: 'POST',
      body,
      idempotencyKey: createIdempotencyKey(),
    }),
  postMessage: (requestId: string, body: { body: string }) =>
    apiRequest<Record<string, unknown>>(`/personal/requests/${requestId}/messages`, {
      method: 'POST',
      body,
    }),
  analyzeRequest: (requestId: string) =>
    apiRequest<Record<string, unknown>>(`/personal/requests/${requestId}/analyze`, {
      method: 'POST',
      body: {},
    }),
  proposeWorkflow: (body: { request_id: string; goal?: string }) =>
    apiRequest<Record<string, unknown>>('/personal/workflows/propose', {
      method: 'POST',
      body,
    }),

  // Tasks
  listTasks: () => apiRequest<{ items?: unknown[] }>('/personal/tasks'),
  createTask: (requestId: string, body: { title: string; instructions?: string; due_at?: string }) =>
    apiRequest<Record<string, unknown>>(`/personal/requests/${requestId}/tasks`, {
      method: 'POST',
      body,
    }),
  claimTask: (taskId: string) =>
    apiRequest<Record<string, unknown>>(`/personal/tasks/${taskId}/claim`, {
      method: 'POST',
      body: {},
    }),
  completeTask: (taskId: string, body: { completion_note: string; evidence: Record<string, unknown> }) =>
    apiRequest<Record<string, unknown>>(`/personal/tasks/${taskId}/complete`, {
      method: 'POST',
      body,
    }),
  blockTask: (taskId: string, body: { blocked_reason: string }) =>
    apiRequest<Record<string, unknown>>(`/personal/tasks/${taskId}/block`, {
      method: 'POST',
      body,
    }),

  // Workflows (11 Safe Nodes — no CONNECTOR_ACTION)
  getNodeTypes: () => apiRequest<{ items?: unknown[] }>('/personal/workflows/node-types'),
  validateWorkflow: (graph: CleanWorkflowGraphSpec) =>
    apiRequest<Record<string, unknown>>('/personal/workflows/validate', {
      method: 'POST',
      body: { graph },
    }),
  listWorkflows: () => apiRequest<{ items?: unknown[] }>('/personal/workflows'),
  publishWorkflowVersion: (workflowId: string, versionId: string) =>
    apiRequest<Record<string, unknown>>(
      `/personal/workflows/${workflowId}/versions/${versionId}/publish`,
      { method: 'POST' }
    ),

  // Workflow Runs (Control requires `{ reason }`)
  listRuns: () => apiRequest<{ items?: unknown[] }>('/personal/workflow-runs'),
  startRun: (body: {
    request_id: string;
    workflow_version_id: string;
    trigger_input?: Record<string, unknown>;
  }) =>
    apiRequest<Record<string, unknown>>('/personal/workflow-runs', {
      method: 'POST',
      body,
      idempotencyKey: createIdempotencyKey(),
    }),
  controlRun: (runId: string, action: 'pause' | 'resume' | 'cancel', reason: string) =>
    apiRequest<Record<string, unknown>>(`/personal/workflow-runs/${runId}/${action}`, {
      method: 'POST',
      body: { reason: reason.trim() || `Personal ${action}` },
    }),

  // Risk Approvals
  listApprovals: () => apiRequest<{ items?: unknown[] }>('/personal/approvals'),
  decideApproval: (
    approvalId: string,
    body: { decision: 'APPROVED' | 'REJECTED'; rationale?: string; expected_parameter_hash?: string }
  ) =>
    apiRequest<Record<string, unknown>>(`/personal/approvals/${approvalId}/decide`, {
      method: 'POST',
      body,
    }),

  // Private Memory & History
  searchMemory: (q: string, topK = 5) =>
    apiRequest<{ items?: unknown[] }>(
      `/personal/memory/search?q=${encodeURIComponent(q)}&top_k=${topK}`
    ),
  createMemory: (body: { title: string; content: string; memory_class?: string }) =>
    apiRequest<Record<string, unknown>>('/personal/memory', { method: 'POST', body }),
  listHistory: () => apiRequest<{ items?: unknown[] }>('/personal/history'),

  // Privacy Export & Delete
  exportPrivacyData: () =>
    apiRequest<{ export_id?: string; bundle?: Record<string, unknown> }>(
      '/personal/privacy/export',
      { method: 'POST', body: {} }
    ),
  requestWorkspaceDeletion: (confirmPhrase: string) =>
    apiRequest<{ scheduled_purge_at?: string; user_account_preserved?: boolean }>(
      '/personal/privacy/delete-request',
      { method: 'POST', body: { confirm_phrase: confirmPhrase } }
    ),
};
