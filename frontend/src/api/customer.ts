/**
 * VADIRAS FLOW — Customer Project Portal Live API Service (`/api/v1/customer/*`)
 * Strictly omits `organization_id` and `customer_account_ref` (`extra="forbid"` safe).
 */

import type { RequestPriority, RequestType } from '../types/backend';
import { apiRequest, createIdempotencyKey } from './client';

export const customerApi = {
  listProjects: () => apiRequest<{ items?: unknown[] }>('/customer/projects'),
  listProjectRequests: (projectId: string) =>
    apiRequest<{ items?: unknown[] }>(`/customer/projects/${projectId}/requests`),
  createProjectRequest: (
    projectId: string,
    body: {
      title: string;
      description: string;
      request_type?: RequestType;
      priority?: RequestPriority;
    }
  ) =>
    apiRequest<Record<string, unknown>>(`/customer/projects/${projectId}/requests`, {
      method: 'POST',
      body,
      idempotencyKey: createIdempotencyKey(),
    }),
  postMessage: (projectId: string, requestId: string, body: { body: string }) =>
    apiRequest<Record<string, unknown>>(
      `/customer/projects/${projectId}/requests/${requestId}/messages`,
      { method: 'POST', body }
    ),
  postClarification: (projectId: string, requestId: string, body: { answer: string }) =>
    apiRequest<Record<string, unknown>>(
      `/customer/projects/${projectId}/requests/${requestId}/clarifications`,
      { method: 'POST', body }
    ),
  getVerification: (projectId: string, requestId: string) =>
    apiRequest<Record<string, unknown>>(
      `/customer/projects/${projectId}/requests/${requestId}/verification`
    ),
  listInvitations: () =>
    apiRequest<{ items?: unknown[]; verification_required?: boolean }>('/customer/invitations'),
  markInvitationSeen: (invitationId: string) =>
    apiRequest<Record<string, unknown>>(`/customer/invitations/${invitationId}/seen`, {
      method: 'POST',
      body: {},
    }),
  acceptInvitation: (invitationId: string) =>
    apiRequest<{ project_member_id?: string }>(`/customer/invitations/${invitationId}/accept`, {
      method: 'POST',
      body: {},
    }),
  declineInvitation: (invitationId: string) =>
    apiRequest<Record<string, unknown>>(`/customer/invitations/${invitationId}/decline`, {
      method: 'POST',
      body: {},
    }),
};
