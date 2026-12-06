import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchUserContexts, switchAuthContext, type UserContextsOut } from '../api/auth';
import { businessApi } from '../api/business';
import {
  API_CONFIG,
  ApiError,
  getErrorUserMessage,
  getStoredSession,
  registerSessionRevokedHandler,
} from '../api/client';
import { personalApi } from '../api/personal';
import {
  ApprovalItem,
  ApprovalStatus,
  AuditActorType,
  AuditLogItem,
  AuthContextOption,
  CustomerInvitation,
  CustomerProjectRequest,
  EnterpriseRole,
  EnterpriseRoute,
  HumanTaskItem,
  HumanTaskStatus,
  JwtScope,
  Permission,
  PersonalApprovalItem,
  PersonalRequestItem,
  RequestItem,
  RequestPriority,
  RequestStatus,
  RequestType,
  RiskLevel,
  ToastNotice,
  UserProfile,
  VerificationOutcome,
  WorkflowDefinitionItem,
  WorkflowRunItem,
  WorkflowRunStatus,
  WorkflowVersionItem,
  WorkflowVersionStatus,
} from '../types/backend';
import {
  AUTH_CONTEXTS,
  DEMO_USERS,
  INITIAL_APPROVALS,
  INITIAL_AUDIT_LOGS,
  INITIAL_CUSTOMER_INVITATIONS,
  INITIAL_CUSTOMER_REQUESTS,
  INITIAL_PERSONAL_APPROVALS,
  INITIAL_PERSONAL_REQUESTS,
  INITIAL_REQUESTS,
  INITIAL_TASKS,
  INITIAL_WORKFLOWS,
  INITIAL_RUNS,
} from '../data/fixtures';

export interface EnterpriseMetricsFilters {
  from_date?: string;
  to_date?: string;
  department_id?: string;
  request_type?: string;
}

export interface LiveMetricsState {
  overview: Record<string, unknown> | null;
  sla: Record<string, unknown> | null;
  cost: Record<string, unknown> | null;
  departments: unknown[];
  agents: unknown[];
  agentDirectory: unknown[];
  githubStatus: Record<string, unknown> | null;
  orgDepartments: unknown[];
  orgUsers: unknown[];
}

interface WorkspaceContextValue {
  scope: JwtScope;
  activeContext: AuthContextOption;
  availableContexts: AuthContextOption[];
  switchScope: (nextScope: JwtScope) => void;
  syncFromLocation: (nextScope: JwtScope, nextRoute: EnterpriseRoute, runId?: string) => void;
  enterpriseRoute: EnterpriseRoute;
  setEnterpriseRoute: (route: EnterpriseRoute) => void;
  activeRunId: string;
  openRunDetail: (runId: string) => void;
  activeApprovalId: string;
  openApprovalDetail: (approvalId: string) => void;
  user: UserProfile;
  switchDemoRole: (roleKey: 'admin' | 'manager' | 'auditor') => void;
  hasPermission: (perm: Permission) => boolean;
  canDecideApproval: (approval: ApprovalItem) => { allowed: boolean; reason?: string };

  // Live hydration state & actions
  isHydrating: boolean;
  resourceErrors: Record<string, string>;
  refreshEnterpriseData: (filters?: EnterpriseMetricsFilters) => Promise<void>;
  refreshContexts: () => Promise<void>;
  updatePersonalWorkspaceLabel: (nextName: string) => void;
  liveMetrics: LiveMetricsState;
  analyzeRequest: (requestId: string) => Promise<Record<string, unknown> | null>;
  proposeWorkflowsForRequest: (requestId: string) => Promise<Record<string, unknown> | null>;

  // Interactive domain state (backed by API adapter when VITE_USE_MOCK_DATA=false)
  requests: RequestItem[];
  addRequest: (
    req: Omit<
      RequestItem,
      'id' | 'request_number' | 'messages' | 'pii_redacted' | 'business_outcome' | 'status' | 'sla_remaining'
    >
  ) => void;
  tasks: HumanTaskItem[];
  claimTask: (taskId: string) => void;
  completeTask: (taskId: string, note: string, evidence?: Record<string, unknown>) => void;
  blockTask: (taskId: string, reason: string) => void;
  workflows: WorkflowDefinitionItem[];
  publishWorkflowVersion: (workflowId: string, versionId: string) => void;
  startWorkflowRun: (
    workflow: WorkflowDefinitionItem,
    options?: { requestId?: string; triggerInput?: Record<string, unknown> }
  ) => void;
  runs: WorkflowRunItem[];
  controlRun: (
    runId: string,
    action: 'pause' | 'resume' | 'cancel' | 'replan',
    reason?: string,
    proposedGraph?: Record<string, unknown>
  ) => void;
  approvals: ApprovalItem[];
  decideApproval: (approvalId: string, decision: 'APPROVED' | 'REJECTED', rationale: string) => void;
  auditLogs: AuditLogItem[];

  // Customer Portal state
  customerInvitations: CustomerInvitation[];
  respondInvitation: (invId: string, accept: boolean) => void;
  customerRequests: CustomerProjectRequest[];
  sendCustomerReply: (requestId: string, body: string) => void;

  // Personal Workspace state
  personalEmailVerified: boolean;
  verifyPersonalEmail: () => void;
  setPersonalEmailVerifiedState: (verified: boolean) => void;
  personalRequests: PersonalRequestItem[];
  personalApprovals: PersonalApprovalItem[];
  decidePersonalApproval: (id: string, decision: 'APPROVED' | 'REJECTED') => void;

  // Toasts
  toasts: ToastNotice[];
  notify: (notice: Omit<ToastNotice, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

const ENTERPRISE_ROUTE_TO_PATH: Record<EnterpriseRoute, string> = {
  dashboard: '/business/dashboard',
  requests: '/business/requests',
  tasks: '/business/tasks',
  projects: '/business/projects',
  workflows: '/business/workflows',
  builder: '/business/builder',
  'run-detail': '/business/runs',
  approvals: '/business/approvals',
  'ai-center': '/business/ai-center',
  audit: '/business/audit',
  connectors: '/business/connectors',
  memory: '/business/memory',
  organization: '/business/organization',
};

const EMPTY_LIVE_USER: UserProfile = {
  membership_id: '',
  login_code: '',
  full_name: 'Đang tải...',
  email: '',
  email_verified: false,
  department_code: '',
  department_name: '',
  roles: [],
  permissions: [],
  initials: '...',
};

const EMPTY_LIVE_METRICS: LiveMetricsState = {
  overview: null,
  sla: null,
  cost: null,
  departments: [],
  agents: [],
  agentDirectory: [],
  githubStatus: null,
  orgDepartments: [],
  orgUsers: [],
};

// ---------------------------------------------------------------------------
// Defensive mappers for live Backend Core JSON responses
// ---------------------------------------------------------------------------

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function extractItems(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  const obj = asRecord(raw);
  if (Array.isArray(obj.items)) return obj.items;
  if (Array.isArray(obj.data)) return obj.data;
  if (Array.isArray(obj.departments)) return obj.departments;
  if (Array.isArray(obj.agents)) return obj.agents;
  if (Array.isArray(obj.by_role)) return obj.by_role;
  if (Array.isArray(obj.users)) return obj.users;
  return [];
}

function computeInitials(name: string, fallback = 'VD'): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function formatShortTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('vi-VN');
}

function formatRemainingSla(dueAt: unknown, breached?: unknown): { text: string; urgent: boolean } {
  if (breached === true) return { text: 'Quá hạn SLA', urgent: true };
  const iso = asString(dueAt);
  if (!iso) return { text: 'Đang theo dõi', urgent: false };
  const diffMs = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(diffMs)) return { text: iso, urgent: false };
  if (diffMs <= 0) return { text: 'Quá hạn SLA', urgent: true };
  const totalMins = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return {
    text: hours > 0 ? `Còn ${hours}g ${String(mins).padStart(2, '0')}p` : `Còn ${mins}p`,
    urgent: totalMins <= 60,
  };
}

function formatCountdown(expiresAt: string): { short: string; clock: string } {
  if (!expiresAt) return { short: '—', clock: '--:--' };
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (Number.isNaN(diffMs)) return { short: expiresAt, clock: '--:--' };
  if (diffMs <= 0) return { short: 'Đã hết hạn', clock: '00:00' };
  const totalSec = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const short = hours > 0 ? `${hours}g ${mins}p` : `${mins}p ${secs}s`;
  const clock =
    hours > 0
      ? `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return { short, clock };
}

function mapUserProfile(raw: unknown): UserProfile {
  const obj = asRecord(raw);
  const fullName =
    asString(obj.full_name) || asString(obj.name) || asString(obj.email) || 'Người dùng VADIRAS';
  const roles = asArray(obj.roles)
    .map((r) => asString(r))
    .filter(Boolean) as EnterpriseRole[];
  const permissions = asArray(obj.permissions)
    .map((p) => asString(p))
    .filter(Boolean) as Permission[];
  const department = asRecord(obj.department);

  return {
    membership_id: asString(obj.membership_id || obj.user_id || obj.id),
    login_code: asString(obj.login_code || obj.employee_code || obj.email || '—'),
    full_name: fullName,
    email: asString(obj.email),
    email_verified: Boolean(obj.email_verified ?? true),
    department_code: asString(obj.department_code || department.code),
    department_name: asString(obj.department_name || department.name),
    roles,
    permissions,
    initials: computeInitials(fullName),
  };
}

function mapContextsToOptions(ctx: UserContextsOut): AuthContextOption[] {
  const options: AuthContextOption[] = [];

  for (const org of ctx.organizations ?? []) {
    const label = org.organization_name || org.organization_slug || 'Không gian Doanh nghiệp';
    const primaryRole = (org.roles ?? [])[0] || org.user_kind || 'member';
    options.push({
      id: `org-${org.organization_id || org.organization_slug}`,
      scope: 'enterprise',
      label,
      sublabel: `${org.organization_slug || 'enterprise'} · ${primaryRole}`,
      monogram: computeInitials(label, 'DN'),
      roleLabel: primaryRole,
    });
  }

  if ((ctx.customer_projects ?? []).length > 0) {
    const first = ctx.customer_projects[0];
    options.push({
      id: `customer-${first.project_id || first.project_code}`,
      scope: 'user',
      label: 'Cổng Khách hàng',
      sublabel:
        ctx.customer_projects.length === 1
          ? `${first.project_code} · ${first.organization_name}`
          : `${ctx.customer_projects.length} dự án (${first.project_code})`,
      monogram: 'KH',
      roleLabel: first.project_role,
    });
  }

  if (ctx.personal_workspace) {
    const wsName = ctx.personal_workspace.name || 'Không gian Cá nhân';
    options.push({
      id: `personal-${ctx.personal_workspace.workspace_id || 'me'}`,
      scope: 'personal',
      label: wsName,
      sublabel: 'Không gian làm việc cá nhân',
      monogram: computeInitials(wsName, 'CN'),
      roleLabel: 'Cá nhân',
    });
  }

  return options;
}

type MemberDirectoryEntry = {
  full_name: string;
  department_code?: string;
  department_name?: string;
  login_code?: string;
};

function mapRequestItem(
  raw: unknown,
  deptById: Map<string, { code: string; name: string }>,
  memberById: Map<string, MemberDirectoryEntry> = new Map()
): RequestItem {
  const obj = asRecord(raw);
  const id = asString(obj.id || obj.request_id);
  const deptId = asString(obj.department_id);
  const dept = deptById.get(deptId);
  const departmentCode = asString(obj.department_code) || dept?.code || 'GEN';
  const departmentName = asString(obj.department_name) || dept?.name || departmentCode;
  const requesterMemberId = asString(
    obj.requester_membership_id || obj.requester_user_id || obj.created_by_user_id
  );
  const matchedMember = requesterMemberId ? memberById.get(requesterMemberId) : undefined;
  const requesterName = asString(
    obj.requester_name || obj.created_by_name,
    matchedMember?.full_name || 'Thành viên'
  );
  const requesterDeptCode =
    asString(obj.requester_department_code) || matchedMember?.department_code || undefined;
  const requesterKind = asString(obj.requester_kind).toUpperCase();
  const requesterDeptName =
    asString(obj.requester_department_name) ||
    matchedMember?.department_name ||
    (requesterKind === 'CUSTOMER' || requesterKind === 'CUSTOMER_CONTACT'
      ? 'Khách hàng dự án'
      : undefined);
  const requesterCode = asString(
    obj.requester_login_code || obj.requester_code || obj.created_by_code || obj.created_by_id,
    matchedMember?.login_code || '—'
  );
  const sla = formatRemainingSla(
    obj.sla_due_at ?? obj.sla_deadline_at ?? obj.due_at,
    obj.sla_breached
  );
  const messages = asArray(obj.messages).map((m, idx) => {
    const msg = asRecord(m);
    const authorMemId = asString(msg.author_membership_id || msg.author_user_id);
    const authorMember = authorMemId ? memberById.get(authorMemId) : undefined;
    return {
      id: asString(msg.id, `msg-${idx}`),
      author: asString(
        msg.author_name || msg.author || msg.sender_id,
        authorMember?.full_name || 'Hệ thống'
      ),
      author_department:
        asString(msg.author_department_name) || authorMember?.department_name || undefined,
      time: formatShortTime(asString(msg.created_at || msg.time)),
      body: asString(msg.body || msg.content),
      visibility:
        asString(msg.visibility) === 'CUSTOMER_VISIBLE'
          ? ('CUSTOMER_VISIBLE' as const)
          : ('INTERNAL_ONLY' as const),
    };
  });

  return {
    id,
    request_number: asString(obj.request_number || obj.code, id.slice(0, 8).toUpperCase()),
    title: asString(obj.title, 'Yêu cầu chưa có tiêu đề'),
    description: asString(obj.description),
    request_type: (asString(obj.request_type, 'SERVICE_REQUEST') as RequestType),
    priority: (asString(obj.priority, 'P3_MEDIUM') as RequestPriority),
    department_code: departmentCode,
    department_name: departmentName,
    requester_name: requesterName,
    requester_department_code: requesterDeptCode,
    requester_department_name: requesterDeptName,
    requester_code: requesterCode,
    status: (asString(obj.status, 'OPEN') as RequestStatus),
    business_outcome: (asString(
      obj.business_outcome || obj.verification_outcome,
      'PENDING'
    ) as VerificationOutcome),
    sla_remaining: asString(obj.sla_remaining) || sla.text,
    sla_urgent: Boolean(obj.sla_urgent ?? sla.urgent),
    linked_run_id: asString(obj.linked_run_id || obj.latest_workflow_run_id || obj.workflow_run_id) || undefined,
    pii_redacted: Boolean(obj.pii_redacted ?? asArray(obj.pii_flags).length > 0),
    pii_flags: asArray(obj.pii_flags).map((f) => asString(f)).filter(Boolean),
    injection_flags: asArray(obj.injection_flags).map((f) => asString(f)).filter(Boolean),
    messages,
  };
}

function mapTaskItem(
  raw: unknown,
  deptById: Map<string, { code: string; name: string }>
): HumanTaskItem {
  const obj = asRecord(raw);
  const id = asString(obj.id || obj.task_id);
  const deptId = asString(obj.department_id);
  const dept = deptById.get(deptId);
  const departmentCode = asString(obj.department_code) || dept?.code || 'OPS';
  const departmentName = asString(obj.department_name) || dept?.name || departmentCode;
  const sla = formatRemainingSla(obj.due_at ?? obj.sla_due_at, obj.sla_breached);
  const rawInstructions = obj.instructions;
  const instructions = Array.isArray(rawInstructions)
    ? rawInstructions.map((i) => asString(i)).filter(Boolean)
    : typeof rawInstructions === 'string' && rawInstructions.trim()
    ? [rawInstructions.trim()]
    : asString(obj.description)
    ? [asString(obj.description)]
    : [];

  return {
    id,
    code: asString(obj.code || obj.task_code, `TSK-${id.slice(0, 6).toUpperCase()}`),
    title: asString(obj.title, 'Đầu việc nhân sự'),
    priority: (asString(obj.priority, 'P3_MEDIUM') as RequestPriority),
    status: (asString(obj.status, 'OPEN') as HumanTaskStatus),
    department_code: departmentCode,
    department_name: departmentName,
    request_number: asString(obj.request_number || obj.request_id, '—'),
    workflow_run_id: asString(obj.workflow_run_id),
    node_id: asString(obj.node_id) || undefined,
    sla_remaining: asString(obj.sla_remaining) || sla.text,
    sla_breached: Boolean(obj.sla_breached ?? sla.urgent),
    instructions,
    completion_note: asString(obj.completion_note) || undefined,
    evidence:
      obj.evidence && typeof obj.evidence === 'object' && !Array.isArray(obj.evidence)
        ? (obj.evidence as Record<string, unknown>)
        : undefined,
    blocked_reason: asString(obj.blocked_reason) || undefined,
  };
}

function mapWorkflowVersion(raw: unknown, idx: number): WorkflowVersionItem {
  const v = asRecord(raw);
  const status = (asString(v.status, 'DRAFT') as WorkflowVersionStatus);
  const validationPassed = Boolean(
    v.validation_passed ?? (status === 'PUBLISHED' || status === 'VALID')
  );
  return {
    id: asString(v.id || v.version_id, `ver-${idx + 1}`),
    version_number: asNumber(v.version_number ?? v.version, idx + 1),
    status,
    validation_passed: validationPassed,
    validation_score: asString(v.validation_score, validationPassed ? '7/7' : '—'),
    content_hash: asString(v.content_hash || v.graph_hash) || undefined,
    updated_at: formatShortDate(asString(v.updated_at || v.created_at)),
    published_at: v.published_at ? formatShortDate(asString(v.published_at)) : undefined,
  };
}

function mapWorkflowItem(raw: unknown): WorkflowDefinitionItem {
  const obj = asRecord(raw);
  const id = asString(obj.id || obj.workflow_id);
  const rawVersions = asArray(obj.versions);
  const versions: WorkflowVersionItem[] =
    rawVersions.length > 0
      ? rawVersions.map((v, i) => mapWorkflowVersion(v, i))
      : obj.published_version_id || obj.current_version_id || obj.latest_version
      ? [
          mapWorkflowVersion(
            asRecord(obj.latest_version).id
              ? obj.latest_version
              : {
                  id: obj.published_version_id || obj.current_version_id || `${id}-v1`,
                  version_number: obj.version_number ?? obj.latest_version_number ?? 1,
                  status: obj.published_version_id ? 'PUBLISHED' : asString(obj.status, 'DRAFT'),
                  updated_at: obj.updated_at,
                  published_at: obj.published_at,
                },
            0
          ),
        ]
      : [];

  return {
    id,
    code: asString(obj.code, `WF-${id.slice(0, 6).toUpperCase()}`),
    name: asString(obj.name, 'Quy trình chưa đặt tên'),
    domain_pack: asString(obj.domain_pack || obj.category, 'Enterprise'),
    request_type: (asString(obj.request_type, 'SERVICE_REQUEST') as RequestType),
    updated_at: formatShortDate(asString(obj.updated_at || obj.created_at)),
    versions,
  };
}

function mapWorkflowRunItem(
  raw: unknown,
  workflowById: Map<string, WorkflowDefinitionItem>
): WorkflowRunItem {
  const obj = asRecord(raw);
  const id = asString(obj.id || obj.run_id);
  const workflowId = asString(obj.workflow_id);
  const matchedWf = workflowById.get(workflowId);
  const rawSteps = asArray(obj.steps || obj.node_executions);
  const steps = rawSteps.map((s, idx) => {
    const step = asRecord(s);
    const rawState = asString(step.status || step.state).toUpperCase();
    const state: WorkflowRunItem['steps'][number]['state'] =
      rawState === 'COMPLETED' || rawState === 'SUCCEEDED'
        ? 'completed'
        : rawState === 'RUNNING' || rawState === 'ACTIVE'
        ? 'active'
        : rawState.startsWith('WAITING') || rawState === 'PAUSED'
        ? 'waiting'
        : rawState === 'FAILED' || rawState === 'CANCELLED' || rawState === 'TIMED_OUT'
        ? 'failed'
        : 'pending';
    return {
      index: String(idx + 1).padStart(2, '0'),
      node_id: asString(step.node_id || step.id, `node-${idx + 1}`),
      label: asString(step.label || step.node_name || step.node_type || step.node_id, `Bước ${idx + 1}`),
      state,
      meta_text: asString(step.meta_text || step.status || step.node_type, rawState || 'PENDING'),
    };
  });

  const rawTimeline = asArray(obj.timeline || obj.events);
  const timeline = rawTimeline.map((e, idx) => {
    const ev = asRecord(e);
    const evType = asString(ev.event_type || ev.type || ev.title, 'Sự kiện');
    const lower = evType.toLowerCase();
    const tone: 'olive' | 'amber' | 'danger' =
      lower.includes('fail') || lower.includes('error') || lower.includes('cancel')
        ? 'danger'
        : lower.includes('wait') || lower.includes('pause') || lower.includes('replan')
        ? 'amber'
        : 'olive';
    return {
      id: asString(ev.id || ev.event_id, `ev-${idx}`),
      time: formatShortTime(asString(ev.occurred_at || ev.created_at || ev.time)),
      tone,
      title: asString(ev.title || ev.event_type, 'Cập nhật thực thi'),
      detail: asString(ev.detail || ev.message || ev.summary),
    };
  });

  const rawEvidence = asArray(obj.evidence);
  const evidence = rawEvidence.map((evItem, idx) => {
    const ev = asRecord(evItem);
    return {
      id: asString(ev.id, `evi-${idx}`),
      name: asString(ev.name || ev.artifact_type || ev.title, `Bằng chứng #${idx + 1}`),
      request_number: asString(ev.request_number || obj.request_number, '—'),
      visibility:
        asString(ev.visibility) === 'CUSTOMER_VISIBLE'
          ? ('CUSTOMER_VISIBLE' as const)
          : ('INTERNAL_ONLY' as const),
      content_hash: asString(ev.content_hash || ev.sha256, '—'),
      is_fresh: Boolean(ev.is_fresh ?? true),
    };
  });

  return {
    id,
    temporal_workflow_id: asString(obj.temporal_workflow_id, id),
    workflow_code: asString(obj.workflow_code) || matchedWf?.code || 'WF',
    workflow_name: asString(obj.workflow_name) || matchedWf?.name || 'Quy trình vận hành',
    workflow_version_id: asString(obj.workflow_version_id),
    version_number: asNumber(obj.version_number, 1),
    request_number: asString(obj.request_number || obj.request_id, '—'),
    idempotency_key: asString(obj.idempotency_key),
    correlation_id: asString(obj.correlation_id),
    started_at: formatShortTime(asString(obj.started_at || obj.created_at)),
    finished_at: obj.finished_at ? formatShortTime(asString(obj.finished_at)) : null,
    status: (asString(obj.status, 'RUNNING') as WorkflowRunStatus),
    replan_count: asNumber(obj.replan_count, 0),
    max_replans: asNumber(obj.max_replans, 3),
    pending_approval_id: asString(obj.pending_approval_id) || undefined,
    steps,
    timeline,
    evidence,
  };
}

function mapApprovalItem(raw: unknown): ApprovalItem {
  const obj = asRecord(raw);
  const id = asString(obj.id || obj.approval_id);
  const expiresAt = asString(obj.expires_at);
  const countdown = formatCountdown(expiresAt);
  const action = asString(obj.action || obj.action_type, 'governance:action');
  const decisionRecordRaw = asRecord(obj.decision_record);
  const hasDecision = Boolean(obj.decided_at || decisionRecordRaw.decision);

  return {
    id,
    code: asString(obj.code || obj.approval_code, `APR-${id.slice(0, 6).toUpperCase()}`),
    action_label: asString(obj.action_label || obj.title || obj.summary, action),
    action,
    risk_level: (asString(obj.risk_level, 'MEDIUM') as RiskLevel),
    status: (asString(obj.status, 'PENDING') as ApprovalStatus),
    request_number: asString(obj.request_number || obj.request_id, '—'),
    workflow_run_id: asString(obj.workflow_run_id),
    requester_name: asString(obj.requester_name || obj.requested_by_name, 'Người yêu cầu'),
    requested_by_actor_id: asString(obj.requested_by_actor_id || obj.requested_by_user_id),
    requester_code: asString(obj.requester_code || obj.requested_by_code, '—'),
    required_role: (asString(obj.required_role, 'department_manager') as EnterpriseRole),
    expires_at: expiresAt,
    countdown_short: asString(obj.countdown_short) || countdown.short,
    countdown_clock: asString(obj.countdown_clock) || countdown.clock,
    workflow_version_id: asString(obj.workflow_version_id),
    node_id: asString(obj.node_id),
    resource_scope: asString(obj.resource_scope, 'enterprise'),
    policy_version: asString(obj.policy_version, 'v1'),
    parameter_hash: asString(obj.parameter_hash),
    parameters:
      obj.parameters && typeof obj.parameters === 'object' && !Array.isArray(obj.parameters)
        ? (obj.parameters as Record<string, unknown>)
        : {},
    decision_record: hasDecision
      ? {
          decision:
            asString(decisionRecordRaw.decision || obj.status) === 'REJECTED'
              ? 'REJECTED'
              : 'APPROVED',
          decided_by: asString(
            decisionRecordRaw.decided_by || obj.decided_by_actor_id || obj.decided_by,
            '—'
          ),
          decided_at: formatShortTime(asString(decisionRecordRaw.decided_at || obj.decided_at)),
          rationale: asString(decisionRecordRaw.rationale || obj.rationale),
        }
      : undefined,
  };
}

function mapAuditLogItem(raw: unknown): AuditLogItem {
  const obj = asRecord(raw);
  const id = asString(obj.id || obj.audit_id, `aud-${Math.random().toString(16).slice(2, 8)}`);
  const iso = asString(obj.occurred_at || obj.created_at);
  const rawOutcome = asString(obj.outcome || obj.status, 'SUCCESS').toUpperCase();
  const outcome: AuditLogItem['outcome'] =
    rawOutcome === 'VERIFIED' ||
    rawOutcome === 'DENIED_SOD' ||
    rawOutcome === 'FLAGGED' ||
    rawOutcome === 'FAILED'
      ? rawOutcome
      : 'SUCCESS';

  const outcomeLabels: Record<AuditLogItem['outcome'], string> = {
    SUCCESS: 'Thành công',
    VERIFIED: 'Đã xác minh',
    DENIED_SOD: 'Từ chối (SoD)',
    FLAGGED: 'Cảnh báo',
    FAILED: 'Thất bại',
  };

  return {
    id,
    occurred_at: formatShortTime(iso),
    occurred_date: formatShortDate(iso),
    actor_type: (asString(obj.actor_type, 'USER') as AuditActorType),
    actor_id: asString(obj.actor_id || obj.actor_code, 'system'),
    action: asString(obj.action, 'event'),
    action_label: asString(obj.action_label || obj.action, 'Sự kiện hệ thống'),
    resource_ref: asString(obj.resource_ref || obj.resource_id || obj.resource_type, '—'),
    request_number: asString(obj.request_number) || undefined,
    workflow_run_id: asString(obj.workflow_run_id) || undefined,
    outcome,
    outcome_label: asString(obj.outcome_label) || outcomeLabels[outcome],
    policy_decision: asString(obj.policy_decision, 'ALLOW'),
    policy_version: asString(obj.policy_version, 'v1'),
    correlation_id: asString(obj.correlation_id),
    parameter_hash: asString(obj.parameter_hash) || undefined,
    safe_metadata:
      obj.safe_metadata && typeof obj.safe_metadata === 'object' && !Array.isArray(obj.safe_metadata)
        ? (obj.safe_metadata as Record<string, unknown>)
        : obj.metadata && typeof obj.metadata === 'object' && !Array.isArray(obj.metadata)
        ? (obj.metadata as Record<string, unknown>)
        : {},
  };
}

function buildFallbackContext(scope: JwtScope): AuthContextOption {
  if (scope === 'user') {
    return {
      id: 'ctx-user-fallback',
      scope: 'user',
      label: 'Cổng Khách hàng',
      sublabel: 'Không gian dự án khách hàng',
      monogram: 'KH',
      roleLabel: 'Khách hàng',
    };
  }
  if (scope === 'personal') {
    return {
      id: 'ctx-personal-fallback',
      scope: 'personal',
      label: 'Không gian Cá nhân',
      sublabel: 'Không gian riêng tư',
      monogram: 'CN',
      roleLabel: 'Cá nhân',
    };
  }
  return {
    id: 'ctx-enterprise-fallback',
    scope: 'enterprise',
    label: 'Không gian Doanh nghiệp',
    sublabel: 'Vận hành tổ chức',
    monogram: 'VD',
    roleLabel: 'Doanh nghiệp',
  };
}

function getInitialScope(): JwtScope {
  if (typeof window !== 'undefined') {
    const path = window.location.pathname;
    if (path.startsWith('/personal')) return 'personal';
    if (path.startsWith('/customer')) return 'user';
    if (path.startsWith('/business')) return 'enterprise';
    const stored = getStoredSession();
    if (stored?.scope) return stored.scope;
  }
  return 'enterprise';
}

function formatResourceError(reason: unknown): string {
  return getErrorUserMessage(reason).title;
}

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const [scope, setScope] = useState<JwtScope>(() => getInitialScope());
  const [enterpriseRouteState, setEnterpriseRouteState] = useState<EnterpriseRoute>('dashboard');
  const [activeRunId, setActiveRunId] = useState<string>(
    API_CONFIG.useMockData ? 'RUN-8419' : ''
  );
  const [activeApprovalId, setActiveApprovalId] = useState<string>(
    API_CONFIG.useMockData ? 'apr-0042' : ''
  );
  const [roleKey, setRoleKey] = useState<'admin' | 'manager' | 'auditor'>('admin');

  const [liveUser, setLiveUser] = useState<UserProfile>(EMPTY_LIVE_USER);
  const [liveContexts, setLiveContexts] = useState<AuthContextOption[]>([]);
  const [isHydrating, setIsHydrating] = useState<boolean>(false);
  const [resourceErrors, setResourceErrors] = useState<Record<string, string>>({});
  const [liveMetrics, setLiveMetrics] = useState<LiveMetricsState>(EMPTY_LIVE_METRICS);

  const [requests, setRequests] = useState<RequestItem[]>(() =>
    API_CONFIG.useMockData ? INITIAL_REQUESTS : []
  );
  const [tasks, setTasks] = useState<HumanTaskItem[]>(() =>
    API_CONFIG.useMockData ? INITIAL_TASKS : []
  );
  const [workflows, setWorkflows] = useState<WorkflowDefinitionItem[]>(() =>
    API_CONFIG.useMockData ? INITIAL_WORKFLOWS : []
  );
  const [runs, setRuns] = useState<WorkflowRunItem[]>(() =>
    API_CONFIG.useMockData ? INITIAL_RUNS : []
  );
  const [approvals, setApprovals] = useState<ApprovalItem[]>(() =>
    API_CONFIG.useMockData ? INITIAL_APPROVALS : []
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>(() =>
    API_CONFIG.useMockData ? INITIAL_AUDIT_LOGS : []
  );

  const [customerInvitations, setCustomerInvitations] = useState<CustomerInvitation[]>(() =>
    API_CONFIG.useMockData ? INITIAL_CUSTOMER_INVITATIONS : []
  );
  const [customerRequests, setCustomerRequests] = useState<CustomerProjectRequest[]>(() =>
    API_CONFIG.useMockData ? INITIAL_CUSTOMER_REQUESTS : []
  );

  const [personalEmailVerified, setPersonalEmailVerified] = useState<boolean>(false);
  const [personalRequests, setPersonalRequests] = useState<PersonalRequestItem[]>(() =>
    API_CONFIG.useMockData ? INITIAL_PERSONAL_REQUESTS : []
  );
  const [personalApprovals, setPersonalApprovals] = useState<PersonalApprovalItem[]>(() =>
    API_CONFIG.useMockData ? INITIAL_PERSONAL_APPROVALS : []
  );

  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const user = API_CONFIG.useMockData ? DEMO_USERS[roleKey] : liveUser;

  const availableContexts = useMemo<AuthContextOption[]>(
    () => (API_CONFIG.useMockData ? AUTH_CONTEXTS : liveContexts),
    [liveContexts]
  );

  const activeContext = useMemo<AuthContextOption>(() => {
    const match = availableContexts.find((c) => c.scope === scope);
    if (match) return match;
    if (API_CONFIG.useMockData) return AUTH_CONTEXTS[0];
    return buildFallbackContext(scope);
  }, [availableContexts, scope]);

  const notify = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...notice, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    registerSessionRevokedHandler((code) => {
      setLiveUser(EMPTY_LIVE_USER);
      setLiveContexts([]);
      notify({
        type: 'warning',
        title: 'Phiên đăng nhập đã kết thúc',
        description: code ? `Mã lỗi: ${code}. Vui lòng đăng nhập lại.` : 'Vui lòng đăng nhập lại.',
      });
      navigate('/login', { replace: true });
    });
  }, [navigate, notify]);

  const refreshContexts = useCallback(async () => {
    if (API_CONFIG.useMockData || !getStoredSession()) return;
    try {
      const ctx = await fetchUserContexts();
      setLiveContexts(mapContextsToOptions(ctx));
    } catch {
      // keep existing contexts
    }
  }, []);

  const updatePersonalWorkspaceLabel = useCallback((nextName: string) => {
    const clean = nextName.trim();
    if (!clean) return;
    setLiveUser((prev) => ({ ...prev, department_name: clean }));
    setLiveContexts((prev) =>
      prev.map((c) =>
        c.scope === 'personal' ? { ...c, label: clean, monogram: computeInitials(clean, 'CN') } : c
      )
    );
  }, []);

  const refreshEnterpriseData = useCallback(async (filters?: EnterpriseMetricsFilters) => {
    if (API_CONFIG.useMockData) return;
    const session = getStoredSession();
    if (!session || session.scope !== 'enterprise') return;

    setIsHydrating(true);
    const nextErrors: Record<string, string> = {};

    try {
      const [meRes, contextsRes] = await Promise.allSettled([
        businessApi.getMe(),
        fetchUserContexts(),
      ]);

      let actorPerms = new Set<string>();
      if (meRes.status === 'fulfilled') {
        const mappedUser = mapUserProfile(meRes.value);
        setLiveUser(mappedUser);
        actorPerms = new Set(mappedUser.permissions);
      } else {
        nextErrors.me = formatResourceError(meRes.reason);
      }

      if (contextsRes.status === 'fulfilled') {
        setLiveContexts(mapContextsToOptions(contextsRes.value));
      } else {
        nextErrors.contexts = formatResourceError(contextsRes.reason);
      }

      const canReadAllReq = actorPerms.has('requests:read_all');
      const canManageWf = actorPerms.has('workflows:manage');
      const canReadMetrics = canReadAllReq || canManageWf;
      const canReadAudit =
        actorPerms.has('audit:read') || actorPerms.has('approvals:decide') || canReadAllReq;
      const canReadAgents = actorPerms.has('agents:read');
      const canReadDepts = actorPerms.has('departments:read');
      const canReadUsers = actorPerms.has('users:read');

      const noop = <T,>(fallback: T): Promise<T> => Promise.resolve(fallback);

      const [
        requestsRes,
        tasksRes,
        workflowsRes,
        runsRes,
        approvalsRes,
        auditRes,
        overviewRes,
        slaRes,
        costRes,
        deptMetricsRes,
        agentMetricsRes,
        agentsRes,
        githubStatusRes,
        orgDeptsRes,
        orgUsersRes,
      ] = await Promise.allSettled([
        businessApi.listRequests(),
        businessApi.listTasks(),
        businessApi.listWorkflows(),
        businessApi.listWorkflowRuns(),
        businessApi.listApprovals(),
        canReadAudit ? businessApi.listAuditLogs() : noop({ items: [] }),
        canReadMetrics ? businessApi.getOverviewMetrics(filters) : noop({}),
        canReadMetrics ? businessApi.getSlaMetrics(filters) : noop({}),
        canReadMetrics ? businessApi.getCostMetrics(filters) : noop({}),
        canReadMetrics
          ? businessApi.getDepartmentMetrics({
              from_date: filters?.from_date,
              to_date: filters?.to_date,
              request_type: filters?.request_type,
            })
          : noop([]),
        canReadMetrics ? businessApi.getAgentMetrics() : noop([]),
        canReadAgents ? businessApi.getAgents() : noop([]),
        canReadMetrics ? businessApi.getGithubStatus() : noop({}),
        canReadDepts ? businessApi.listDepartments() : noop({ items: [] }),
        canReadUsers ? businessApi.listUsers() : noop({ items: [] }),
      ]);

      // 16. Org departments (used to enrich requests/tasks)
      let orgDepartments: unknown[] = [];
      const deptById = new Map<string, { code: string; name: string }>();
      if (orgDeptsRes.status === 'fulfilled') {
        orgDepartments = extractItems(orgDeptsRes.value);
        for (const item of orgDepartments) {
          const d = asRecord(item);
          const dId = asString(d.id || d.department_id);
          const dCode = asString(d.code);
          const dName = asString(d.name, dCode);
          if (dId) deptById.set(dId, { code: dCode || dId, name: dName });
          if (dCode) deptById.set(dCode, { code: dCode, name: dName });
        }
      } else {
        nextErrors.orgDepartments = formatResourceError(orgDeptsRes.reason);
      }

      // 17. Org users (used to enrich requester/author fallback when needed)
      let orgUsers: unknown[] = [];
      const memberById = new Map<string, MemberDirectoryEntry>();
      if (orgUsersRes.status === 'fulfilled') {
        orgUsers = extractItems(orgUsersRes.value);
        for (const rawUser of orgUsers) {
          const u = asRecord(rawUser);
          const uDept = asRecord(u.department);
          const entry: MemberDirectoryEntry = {
            full_name: asString(u.full_name, asString(u.email, 'Thành viên')),
            department_code: asString(uDept.code) || undefined,
            department_name: asString(uDept.name) || undefined,
            login_code: asString(u.employee_code) || undefined,
          };
          const memId = asString(u.membership_id);
          const usrId = asString(u.id || u.user_id);
          if (memId) memberById.set(memId, entry);
          if (usrId) memberById.set(usrId, entry);
        }
      } else {
        nextErrors.orgUsers = formatResourceError(orgUsersRes.reason);
      }

      // 3. Requests
      if (requestsRes.status === 'fulfilled') {
        const mapped = extractItems(requestsRes.value).map((item) =>
          mapRequestItem(item, deptById, memberById)
        );
        setRequests(mapped);
      } else {
        nextErrors.requests = formatResourceError(requestsRes.reason);
        setRequests([]);
      }

      // 4. Tasks
      if (tasksRes.status === 'fulfilled') {
        const mapped = extractItems(tasksRes.value).map((item) => mapTaskItem(item, deptById));
        setTasks(mapped);
      } else {
        nextErrors.tasks = formatResourceError(tasksRes.reason);
        setTasks([]);
      }

      // 5. Workflows (needed to join workflow_name into runs)
      const workflowById = new Map<string, WorkflowDefinitionItem>();
      if (workflowsRes.status === 'fulfilled') {
        const mapped = extractItems(workflowsRes.value).map((item) => mapWorkflowItem(item));
        for (const wf of mapped) {
          workflowById.set(wf.id, wf);
        }
        setWorkflows(mapped);
      } else {
        nextErrors.workflows = formatResourceError(workflowsRes.reason);
        setWorkflows([]);
      }

      // 6. Workflow Runs (joined with workflows)
      if (runsRes.status === 'fulfilled') {
        const mapped = extractItems(runsRes.value).map((item) =>
          mapWorkflowRunItem(item, workflowById)
        );
        setRuns(mapped);
        setActiveRunId((prev) => (prev ? prev : mapped[0]?.id ?? ''));
      } else {
        nextErrors.runs = formatResourceError(runsRes.reason);
        setRuns([]);
      }

      // 7. Approvals
      if (approvalsRes.status === 'fulfilled') {
        const mapped = extractItems(approvalsRes.value).map((item) => mapApprovalItem(item));
        setApprovals(mapped);
        setActiveApprovalId((prev) => (prev ? prev : mapped[0]?.id ?? ''));
      } else {
        nextErrors.approvals = formatResourceError(approvalsRes.reason);
        setApprovals([]);
      }

      // 8. Audit logs (403 PERMISSION_DENIED on non-auditor roles is normal)
      if (auditRes.status === 'fulfilled') {
        const mapped = extractItems(auditRes.value).map((item) => mapAuditLogItem(item));
        setAuditLogs(mapped);
      } else {
        nextErrors.auditLogs = formatResourceError(auditRes.reason);
        setAuditLogs([]);
      }

      // 9-15. Metrics & connectors
      const nextMetrics: LiveMetricsState = {
        overview:
          overviewRes.status === 'fulfilled' ? asRecord(overviewRes.value) : null,
        sla: slaRes.status === 'fulfilled' ? asRecord(slaRes.value) : null,
        cost: costRes.status === 'fulfilled' ? asRecord(costRes.value) : null,
        departments:
          deptMetricsRes.status === 'fulfilled' ? extractItems(deptMetricsRes.value) : [],
        agents:
          agentMetricsRes.status === 'fulfilled' ? extractItems(agentMetricsRes.value) : [],
        agentDirectory:
          agentsRes.status === 'fulfilled' ? extractItems(agentsRes.value) : [],
        githubStatus:
          githubStatusRes.status === 'fulfilled' ? asRecord(githubStatusRes.value) : null,
        orgDepartments,
        orgUsers,
      };

      if (overviewRes.status === 'rejected') nextErrors.overview = formatResourceError(overviewRes.reason);
      if (slaRes.status === 'rejected') nextErrors.sla = formatResourceError(slaRes.reason);
      if (costRes.status === 'rejected') nextErrors.cost = formatResourceError(costRes.reason);
      if (deptMetricsRes.status === 'rejected') {
        nextErrors.departmentMetrics = formatResourceError(deptMetricsRes.reason);
      }
      if (agentMetricsRes.status === 'rejected') {
        nextErrors.agentMetrics = formatResourceError(agentMetricsRes.reason);
      }
      if (agentsRes.status === 'rejected') nextErrors.agents = formatResourceError(agentsRes.reason);
      if (githubStatusRes.status === 'rejected') {
        nextErrors.githubStatus = formatResourceError(githubStatusRes.reason);
      }

      setLiveMetrics(nextMetrics);
      setResourceErrors(nextErrors);
    } finally {
      setIsHydrating(false);
    }
  }, []);

  // Auto-hydrate Enterprise scope when stored session is genuinely enterprise
  useEffect(() => {
    if (API_CONFIG.useMockData || scope !== 'enterprise') return;
    const session = getStoredSession();
    if (!session || session.scope !== 'enterprise') return;
    void refreshEnterpriseData();
  }, [scope, refreshEnterpriseData]);

  // Live API hydration for Customer ('user') scope via /auth/contexts
  useEffect(() => {
    if (API_CONFIG.useMockData || scope !== 'user') return;
    if (!getStoredSession()) return;
    fetchUserContexts()
      .then((ctx) => {
        setLiveContexts(mapContextsToOptions(ctx));
        const firstProject = ctx.customer_projects?.[0];
        setLiveUser((prev) => ({
          ...prev,
          full_name: prev.full_name && prev.full_name !== 'Đang tải...'
            ? prev.full_name
            : firstProject?.organization_name || 'Khách hàng',
          login_code: firstProject?.project_code || 'Khách hàng',
          initials: computeInitials(firstProject?.organization_name || 'KH', 'KH'),
          roles: [],
          permissions: [],
        }));
      })
      .catch((err) => {
        setResourceErrors((prev) => ({ ...prev, contexts: formatResourceError(err) }));
      });
  }, [scope]);

  // Live API hydration for Personal /personal/me, /auth/contexts, requests & approvals
  useEffect(() => {
    if (API_CONFIG.useMockData || scope !== 'personal') return;
    if (!getStoredSession()) return;
    setLiveUser((prev) => (prev.department_code === 'PERSONAL' ? prev : EMPTY_LIVE_USER));
    let active = true;
    Promise.allSettled([personalApi.getMe(), fetchUserContexts()]).then(([meRes, ctxRes]) => {
      if (!active) return;
      if (meRes.status === 'fulfilled') {
        const me = asRecord(meRes.value);
        const wsObj = asRecord(me.workspace);
        const wsName = asString(wsObj.name || me.workspace_name, 'Không gian cá nhân');
        const verified = Boolean(me.email_verified);
        setPersonalEmailVerified(verified);
        const fullName = asString(me.full_name || me.email, 'Không gian cá nhân');
        setLiveUser({
          membership_id: asString(me.id || me.user_id),
          login_code: asString(me.email, 'Cá nhân'),
          full_name: fullName,
          email: asString(me.email),
          email_verified: verified,
          department_code: 'PERSONAL',
          department_name: wsName,
          roles: [],
          permissions: [],
          initials: computeInitials(fullName, 'CN'),
        });

        if (verified) {
          Promise.allSettled([personalApi.listRequests(), personalApi.listApprovals()]).then(
            ([reqRes, appRes]) => {
              if (!active) return;
              if (reqRes.status === 'fulfilled') {
                const items = extractItems(reqRes.value).map((raw) => {
                  const obj = asRecord(raw);
                  const id = asString(obj.id);
                  const rawStatus = asString(obj.status, 'OPEN');
                  const statusLabel =
                    rawStatus === 'RESOLVED' || rawStatus === 'CLOSED'
                      ? 'Hoàn tất'
                      : rawStatus === 'IN_PROGRESS'
                      ? 'Đang xử lý'
                      : 'Đang mở';
                  const statusTone: PersonalRequestItem['status_tone'] =
                    rawStatus === 'IN_PROGRESS' ? 'amber' : 'olive';
                  return {
                    id,
                    code: asString(obj.request_number, `PER-${id.slice(0, 6).toUpperCase()}`),
                    title: asString(obj.title, 'Yêu cầu cá nhân'),
                    status_label: statusLabel,
                    status_tone: statusTone,
                    action_label: 'Mở chi tiết',
                  } satisfies PersonalRequestItem;
                });
                setPersonalRequests(items);
              }
              if (appRes.status === 'fulfilled') {
                const items = extractItems(appRes.value).map((raw) => {
                  const obj = asRecord(raw);
                  const id = asString(obj.id);
                  const rawStatus = asString(obj.status, 'PENDING').toUpperCase();
                  const status: PersonalApprovalItem['status'] =
                    rawStatus === 'APPROVED' || rawStatus === 'REJECTED' ? rawStatus : 'PENDING';
                  return {
                    id,
                    code: `PAPR-${id.slice(0, 6).toUpperCase()}`,
                    title: asString(obj.action, 'Hành động cần xác nhận'),
                    risk_label: asString(obj.risk_level, 'MEDIUM'),
                    parameter_hash: asString(obj.parameter_hash, '—'),
                    status,
                  } satisfies PersonalApprovalItem;
                });
                setPersonalApprovals(items);
              }
            }
          );
        } else {
          setPersonalRequests([]);
          setPersonalApprovals([]);
        }
      }
      if (ctxRes.status === 'fulfilled') {
        setLiveContexts(mapContextsToOptions(ctxRes.value));
      }
    });
    return () => {
      active = false;
    };
  }, [scope]);

  const hasPermission = useCallback(
    (perm: Permission) => user.permissions.includes(perm),
    [user]
  );

  const canDecideApproval = useCallback(
    (approval: ApprovalItem): { allowed: boolean; reason?: string } => {
      if (!user.permissions.includes('approvals:decide')) {
        return { allowed: false, reason: 'Tài khoản chưa được cấp quyền phê duyệt.' };
      }
      if (approval.status !== 'PENDING') {
        return { allowed: false, reason: 'Yêu cầu phê duyệt đã được xử lý hoặc hết hạn.' };
      }
      if (approval.requested_by_actor_id && approval.requested_by_actor_id === user.membership_id) {
        return {
          allowed: false,
          reason:
            'Nguyên tắc phân tách nhiệm vụ (Separation of Duties): người tạo yêu cầu không được tự phê duyệt.',
        };
      }
      if (!user.roles.includes('admin') && !user.roles.includes(approval.required_role)) {
        return {
          allowed: false,
          reason: `Cần vai trò ${approval.required_role} để phê duyệt hành động này.`,
        };
      }
      return { allowed: true };
    },
    [user]
  );

  const syncFromLocation = useCallback(
    (nextScope: JwtScope, nextRoute: EnterpriseRoute, runId?: string) => {
      setScope((prev) => {
        if (prev !== nextScope) {
          setLiveUser(EMPTY_LIVE_USER);
          setLiveContexts([]);
        }
        return prev === nextScope ? prev : nextScope;
      });
      setEnterpriseRouteState((prev) => (prev === nextRoute ? prev : nextRoute));
      if (runId) {
        setActiveRunId((prev) => (prev === runId ? prev : runId));
      }
    },
    []
  );

  const setEnterpriseRoute = useCallback(
    (nextRoute: EnterpriseRoute) => {
      setEnterpriseRouteState(nextRoute);
      const target =
        nextRoute === 'run-detail'
          ? activeRunId
            ? `/business/runs/${activeRunId}`
            : '/business/workflows'
          : ENTERPRISE_ROUTE_TO_PATH[nextRoute];
      navigate(target);
    },
    [navigate, activeRunId]
  );

  const switchScope = useCallback(
    (nextScope: JwtScope) => {
      const performSwitch = async () => {
        if (!API_CONFIG.useMockData) {
          try {
            await switchAuthContext({ target_scope: nextScope });
          } catch (err) {
            const parsed = getErrorUserMessage(err);
            notify({ type: 'error', title: parsed.title, description: parsed.description });
            return;
          }
        }
        setScope(nextScope);
        if (nextScope === 'enterprise') {
          navigate(ENTERPRISE_ROUTE_TO_PATH[enterpriseRouteState] || '/business/dashboard');
        } else if (nextScope === 'user') {
          navigate('/customer/projects');
        } else {
          navigate('/personal/overview');
        }
        notify({
          type: 'info',
          title:
            nextScope === 'enterprise'
              ? 'Đã chuyển sang Không gian Doanh nghiệp'
              : nextScope === 'user'
              ? 'Đã chuyển sang Cổng Khách hàng'
              : 'Đã chuyển sang Không gian Cá nhân (Personal)',
        });
      };
      void performSwitch();
    },
    [notify, navigate, enterpriseRouteState]
  );

  const switchDemoRole = useCallback(
    (nextRole: 'admin' | 'manager' | 'auditor') => {
      if (!API_CONFIG.useMockData) return;
      setRoleKey(nextRole);
      if (nextRole === 'auditor') {
        setEnterpriseRouteState('audit');
        navigate('/business/audit');
      }
      notify({
        type: 'info',
        title:
          nextRole === 'admin'
            ? 'Đang xem với vai trò Quản trị Hệ thống (VDR-M-0001 · 16 quyền)'
            : nextRole === 'auditor'
            ? 'Đang xem với vai trò Kiểm toán Bảo mật (VDR-C-0003 · 6 quyền)'
            : 'Đang xem với vai trò Trưởng phòng Kỹ thuật (VDR-E-0002 · 14 quyền)',
      });
    },
    [notify, navigate]
  );

  const openRunDetail = useCallback(
    (runId: string) => {
      setActiveRunId(runId);
      setScope('enterprise');
      setEnterpriseRouteState('run-detail');
      navigate(`/business/runs/${runId}`);
    },
    [navigate]
  );

  const openApprovalDetail = useCallback(
    (approvalId: string) => {
      setActiveApprovalId(approvalId);
      setScope('enterprise');
      setEnterpriseRouteState('approvals');
      navigate('/business/approvals');
    },
    [navigate]
  );

  const analyzeRequest = useCallback(
    async (requestId: string): Promise<Record<string, unknown> | null> => {
      if (API_CONFIG.useMockData) {
        notify({ type: 'info', title: 'Chế độ Demo: đã mô phỏng phân tích yêu cầu AI' });
        return null;
      }
      try {
        const res = await businessApi.analyzeRequest(requestId);
        notify({
          type: 'success',
          title: 'Đã hoàn tất phân tích yêu cầu bằng AI',
        });
        void refreshEnterpriseData();
        return res;
      } catch (err) {
        const parsed = getErrorUserMessage(err);
        notify({ type: 'error', title: parsed.title, description: parsed.description });
        return null;
      }
    },
    [notify, refreshEnterpriseData]
  );

  const proposeWorkflowsForRequest = useCallback(
    async (requestId: string): Promise<Record<string, unknown> | null> => {
      if (API_CONFIG.useMockData) {
        notify({ type: 'info', title: 'Chế độ Demo: đã mô phỏng đề xuất quy trình AI' });
        return null;
      }
      try {
        const res = await businessApi.proposeWorkflows(requestId);
        notify({
          type: 'success',
          title: 'Đã tạo đề xuất quy trình từ AI',
        });
        return res;
      } catch (err) {
        const parsed = getErrorUserMessage(err);
        notify({ type: 'error', title: parsed.title, description: parsed.description });
        return null;
      }
    },
    [notify]
  );

  const addRequest: WorkspaceContextValue['addRequest'] = useCallback(
    (input) => {
      if (!API_CONFIG.useMockData) {
        void (async () => {
          try {
            const res = await businessApi.createRequest({
              title: input.title,
              description: input.description,
              request_type: input.request_type,
              priority: input.priority,
              department_code: input.department_code || undefined,
            });
            const created = mapRequestItem(res, new Map());
            setRequests((prev) => [created, ...prev]);
            notify({
              type: 'success',
              title: `Đã tiếp nhận yêu cầu ${created.request_number}`,
              description: 'Bộ lọc bảo mật đầu vào đã kiểm tra và lưu vào hệ thống.',
            });
            void refreshEnterpriseData();
          } catch (err) {
            const parsed = getErrorUserMessage(err);
            notify({ type: 'error', title: parsed.title, description: parsed.description });
          }
        })();
        return;
      }

      const nextNum = `REQ-${String(requests.length + 10).padStart(6, '0')}`;
      const created: RequestItem = {
        ...input,
        id: nextNum.toLowerCase(),
        request_number: nextNum,
        status: 'OPEN',
        business_outcome: 'UNVERIFIED',
        sla_remaining: 'Còn 4g 00p',
        pii_redacted: true,
        messages: [],
      };
      setRequests((prev) => [created, ...prev]);
      notify({
        type: 'success',
        title: `Đã tiếp nhận yêu cầu ${nextNum}`,
        description: 'Bộ lọc bảo mật đầu vào đã kiểm tra và ẩn PII tự động.',
      });
    },
    [requests.length, notify, refreshEnterpriseData]
  );

  const claimTask = useCallback(
    (taskId: string) => {
      if (!API_CONFIG.useMockData) {
        void (async () => {
          try {
            await businessApi.claimTask(taskId);
            setTasks((prev) =>
              prev.map((t) => (t.id === taskId ? { ...t, status: 'CLAIMED' } : t))
            );
            notify({ type: 'success', title: 'Đã nhận xử lý đầu việc' });
            void refreshEnterpriseData();
          } catch (err) {
            const parsed = getErrorUserMessage(err);
            notify({ type: 'error', title: parsed.title, description: parsed.description });
          }
        })();
        return;
      }

      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: 'CLAIMED' } : t))
      );
      notify({ type: 'success', title: 'Đã nhận xử lý đầu việc' });
    },
    [notify, refreshEnterpriseData]
  );

  const completeTask = useCallback(
    (taskId: string, note: string, evidence?: Record<string, unknown>) => {
      if (!API_CONFIG.useMockData) {
        void (async () => {
          try {
            await businessApi.completeTask(taskId, {
              completion_note: note,
              evidence: evidence ?? {},
            });
            setTasks((prev) =>
              prev.map((t) =>
                t.id === taskId
                  ? { ...t, status: 'COMPLETED', completion_note: note, evidence: evidence ?? {} }
                  : t
              )
            );
            notify({
              type: 'success',
              title: 'Đã hoàn tất công việc và cập nhật tiến độ quy trình',
            });
            void refreshEnterpriseData();
          } catch (err) {
            const parsed = getErrorUserMessage(err);
            notify({ type: 'error', title: parsed.title, description: parsed.description });
          }
        })();
        return;
      }

      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? { ...t, status: 'COMPLETED', completion_note: note, evidence: evidence ?? {} }
            : t
        )
      );
      notify({
        type: 'success',
        title: 'Đã hoàn tất công việc và cập nhật tiến độ quy trình',
      });
    },
    [notify, refreshEnterpriseData]
  );

  const blockTask = useCallback(
    (taskId: string, reason: string) => {
      if (!API_CONFIG.useMockData) {
        void (async () => {
          try {
            await businessApi.blockTask(taskId, { blocked_reason: reason });
            setTasks((prev) =>
              prev.map((t) =>
                t.id === taskId ? { ...t, status: 'BLOCKED', blocked_reason: reason } : t
              )
            );
            notify({
              type: 'warning',
              title: 'Đã ghi nhận công việc đang bị vướng mắc',
            });
            void refreshEnterpriseData();
          } catch (err) {
            const parsed = getErrorUserMessage(err);
            notify({ type: 'error', title: parsed.title, description: parsed.description });
          }
        })();
        return;
      }

      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, status: 'BLOCKED', blocked_reason: reason } : t
        )
      );
      notify({
        type: 'warning',
        title: 'Đã ghi nhận công việc đang bị vướng mắc',
      });
    },
    [notify, refreshEnterpriseData]
  );

  const publishWorkflowVersion = useCallback(
    (workflowId: string, versionId: string) => {
      if (!API_CONFIG.useMockData) {
        void (async () => {
          try {
            const res = await businessApi.publishWorkflow(workflowId, versionId);
            const hash = asString(res.content_hash || res.graph_hash);
            setWorkflows((prev) =>
              prev.map((wf) =>
                wf.id !== workflowId
                  ? wf
                  : {
                      ...wf,
                      updated_at: 'Vừa xong',
                      versions: wf.versions.map((v) =>
                        v.id === versionId
                          ? {
                              ...v,
                              status: 'PUBLISHED',
                              content_hash: hash || v.content_hash,
                              published_at: 'Vừa xong',
                            }
                          : v
                      ),
                    }
              )
            );
            notify({
              type: 'success',
              title: 'Đã ban hành phiên bản quy trình thành công',
              description: 'Phiên bản này đã được khóa an toàn để sẵn sàng vận hành.',
            });
            void refreshEnterpriseData();
          } catch (err) {
            const parsed = getErrorUserMessage(err);
            notify({ type: 'error', title: parsed.title, description: parsed.description });
          }
        })();
        return;
      }

      const hash = `${Math.random().toString(16).slice(2, 10)}${Math.random()
        .toString(16)
        .slice(2, 10)}`;
      setWorkflows((prev) =>
        prev.map((wf) =>
          wf.id !== workflowId
            ? wf
            : {
                ...wf,
                updated_at: 'Vừa xong',
                versions: wf.versions.map((v) =>
                  v.id === versionId
                    ? {
                        ...v,
                        status: 'PUBLISHED',
                        content_hash: hash,
                        published_at: 'Vừa xong',
                      }
                    : v
                ),
              }
        )
      );
      notify({
        type: 'success',
        title: 'Đã ban hành phiên bản quy trình thành công',
        description: 'Phiên bản này đã được khóa an toàn để sẵn sàng vận hành.',
      });
    },
    [notify, refreshEnterpriseData]
  );

  const startWorkflowRun = useCallback(
    (
      workflow: WorkflowDefinitionItem,
      options?: { requestId?: string; triggerInput?: Record<string, unknown> }
    ) => {
      const published = workflow.versions.find((v) => v.status === 'PUBLISHED');
      if (!published) {
        notify({
          type: 'error',
          title: 'Không thể khởi chạy phiên bản chưa ban hành',
          description: 'Cần ban hành (Publish) phiên bản đạt kiểm định 7/7 trước.',
        });
        return;
      }

      if (!API_CONFIG.useMockData) {
        void (async () => {
          try {
            const res = await businessApi.startWorkflowRun({
              workflow_version_id: published.id,
              request_id: options?.requestId ?? '',
              trigger_input: options?.triggerInput,
            });
            const realId = asString(res.id || res.run_id);
            if (!realId) {
              notify({
                type: 'error',
                title: 'Máy chủ không trả về mã lượt thực thi hợp lệ',
              });
              return;
            }
            const wfMap = new Map<string, WorkflowDefinitionItem>([[workflow.id, workflow]]);
            const mappedRun = mapWorkflowRunItem(res, wfMap);
            setRuns((prev) => [mappedRun, ...prev.filter((r) => r.id !== mappedRun.id)]);
            setActiveRunId(realId);
            setEnterpriseRouteState('run-detail');
            navigate(`/business/runs/${realId}`);
            notify({
              type: 'success',
              title: `Đã khởi chạy ${workflow.code} (v${published.version_number})`,
              description: `Mã lượt thực thi: ${realId}`,
            });
            void refreshEnterpriseData();
          } catch (err) {
            const parsed = getErrorUserMessage(err);
            notify({ type: 'error', title: parsed.title, description: parsed.description });
          }
        })();
        return;
      }

      const nextId = `RUN-${8422 + runs.length}`;
      const matchedReq = requests.find((r) => r.id === options?.requestId);
      const newRun: WorkflowRunItem = {
        ...INITIAL_RUNS[0],
        id: nextId,
        temporal_workflow_id: `wf-run-${nextId.toLowerCase()}`,
        workflow_code: workflow.code,
        workflow_name: workflow.name,
        version_number: published.version_number,
        request_number: matchedReq?.request_number ?? INITIAL_RUNS[0].request_number,
        started_at: 'Vừa xong',
        finished_at: null,
        status: 'RUNNING',
      };
      setRuns((prev) => [newRun, ...prev]);
      setActiveRunId(nextId);
      setEnterpriseRouteState('run-detail');
      navigate(`/business/runs/${nextId}`);
      notify({
        type: 'success',
        title: `Đã khởi chạy ${workflow.code} (v${published.version_number})`,
        description: `Mã lượt thực thi: ${nextId} · Yêu cầu: ${newRun.request_number}`,
      });
    },
    [runs.length, requests, notify, navigate, refreshEnterpriseData]
  );

  const controlRun = useCallback(
    (
      runId: string,
      action: 'pause' | 'resume' | 'cancel' | 'replan',
      reason?: string,
      proposedGraph?: Record<string, unknown>
    ) => {
      const labelMap = {
        pause: 'Đã tạm dừng lượt thực thi',
        resume: 'Đã tiếp tục lượt thực thi',
        cancel: 'Đã hủy lượt thực thi',
        replan: 'Đã gửi đề xuất lập phương án lại',
      };

      const applyLocalRunUpdate = () => {
        setRuns((prev) =>
          prev.map((r) => {
            if (r.id !== runId) return r;
            if (action === 'pause') return { ...r, status: 'PAUSED' };
            if (action === 'resume') return { ...r, status: 'RUNNING' };
            if (action === 'cancel') return { ...r, status: 'CANCELLED', finished_at: 'Vừa xong' };
            return {
              ...r,
              replan_count: Math.min(r.max_replans, r.replan_count + 1),
              timeline: [
                {
                  id: `ev-${Date.now()}`,
                  time: 'Vừa xong',
                  tone: 'amber',
                  title: 'Đề xuất lập phương án lại (Replan)',
                  detail: reason || 'Đã gửi đề xuất điều chỉnh phương án thực thi.',
                },
                ...r.timeline,
              ],
            };
          })
        );
      };

      if (!API_CONFIG.useMockData) {
        void (async () => {
          try {
            if (action === 'pause') {
              await businessApi.pauseRun(runId);
            } else if (action === 'resume') {
              await businessApi.resumeRun(runId);
            } else if (action === 'cancel') {
              await businessApi.cancelRun(runId);
            } else {
              await businessApi.replanRun(runId, {
                reason: reason?.trim() || 'Replan requested from UI',
                proposed_graph: proposedGraph ?? {},
              });
            }
            applyLocalRunUpdate();
            notify({ type: action === 'cancel' ? 'warning' : 'success', title: labelMap[action] });
            void refreshEnterpriseData();
          } catch (err) {
            const parsed = getErrorUserMessage(err);
            notify({ type: 'error', title: parsed.title, description: parsed.description });
          }
        })();
        return;
      }

      applyLocalRunUpdate();
      notify({ type: action === 'cancel' ? 'warning' : 'success', title: labelMap[action] });
    },
    [notify, refreshEnterpriseData]
  );

  const decideApproval = useCallback(
    (approvalId: string, decision: 'APPROVED' | 'REJECTED', rationale: string) => {
      const target = approvals.find((a) => a.id === approvalId);
      if (!target) return;

      if (!API_CONFIG.useMockData) {
        void (async () => {
          try {
            await businessApi.decideApproval(approvalId, { decision, rationale });
            setApprovals((prev) =>
              prev.map((a) =>
                a.id === approvalId
                  ? {
                      ...a,
                      status: decision,
                      decision_record: {
                        decision,
                        decided_by: `${user.full_name} (${user.login_code})`,
                        decided_at: 'Vừa xong',
                        rationale,
                      },
                    }
                  : a
              )
            );
            notify({
              type: decision === 'APPROVED' ? 'success' : 'warning',
              title:
                decision === 'APPROVED'
                  ? `Đã phê duyệt ${target.code}`
                  : `Đã từ chối ${target.code}`,
              description: 'Quyết định đã được ghi bất biến vào Nhật ký kiểm toán.',
            });
            void refreshEnterpriseData();
          } catch (err) {
            const parsed = getErrorUserMessage(err);
            notify({ type: 'error', title: parsed.title, description: parsed.description });
            if (
              err instanceof ApiError &&
              (err.code === 'PARAMETER_HASH_MISMATCH' ||
                err.code === 'APPROVAL_ALREADY_DECIDED' ||
                err.code === 'APPROVAL_EXPIRED')
            ) {
              void refreshEnterpriseData();
            }
          }
        })();
        return;
      }

      const check = canDecideApproval(target);
      if (!check.allowed) {
        notify({
          type: 'error',
          title: 'Bị từ chối bởi chính sách kiểm soát',
          description: check.reason,
        });
        return;
      }
      setApprovals((prev) =>
        prev.map((a) =>
          a.id === approvalId
            ? {
                ...a,
                status: decision,
                decision_record: {
                  decision,
                  decided_by: `${user.full_name} (${user.login_code})`,
                  decided_at: 'Vừa xong',
                  rationale,
                },
              }
            : a
        )
      );
      setAuditLogs((prev) => [
        {
          id: `aud-${Date.now()}`,
          occurred_at: 'Vừa xong',
          occurred_date: '03/12/2026',
          actor_type: 'USER',
          actor_id: user.login_code,
          action: 'approval:decided',
          action_label: decision === 'APPROVED' ? 'Phê duyệt hành động' : 'Từ chối hành động',
          resource_ref: target.code,
          request_number: target.request_number,
          workflow_run_id: target.workflow_run_id,
          outcome: 'SUCCESS',
          outcome_label: 'Thành công',
          policy_decision: decision === 'APPROVED' ? 'ALLOW' : 'DENY',
          policy_version: target.policy_version,
          correlation_id: `corr-${Math.random().toString(16).slice(2, 10)}`,
          parameter_hash: target.parameter_hash,
          safe_metadata: { rationale, decision },
        },
        ...prev,
      ]);
      notify({
        type: decision === 'APPROVED' ? 'success' : 'warning',
        title:
          decision === 'APPROVED'
            ? `Đã phê duyệt ${target.code}`
            : `Đã từ chối ${target.code}`,
        description: 'Quyết định đã được ghi bất biến vào Nhật ký kiểm toán.',
      });
    },
    [approvals, canDecideApproval, user, notify, refreshEnterpriseData]
  );

  const respondInvitation = useCallback(
    (invId: string, accept: boolean) => {
      setCustomerInvitations((prev) =>
        prev.map((inv) =>
          inv.id === invId ? { ...inv, status: accept ? 'accepted' : 'declined' } : inv
        )
      );
      notify({
        type: accept ? 'success' : 'info',
        title: accept ? 'Đã chấp nhận lời mời tham gia dự án' : 'Đã từ chối lời mời dự án',
      });
    },
    [notify]
  );

  const sendCustomerReply = useCallback(
    (requestId: string, body: string) => {
      setCustomerRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? {
                ...r,
                public_messages: [
                  ...r.public_messages,
                  { id: `cm-${Date.now()}`, author: 'Đại diện khách hàng', time: 'Vừa xong', body },
                ],
              }
            : r
        )
      );
      notify({ type: 'success', title: 'Đã gửi phản hồi công khai' });
    },
    [notify]
  );

  const verifyPersonalEmail = useCallback(() => {
    setPersonalEmailVerified(true);
    notify({
      type: 'success',
      title: 'Đã xác minh email — mở khóa đầy đủ 9 nhóm tính năng cá nhân',
    });
  }, [notify]);

  const decidePersonalApproval = useCallback(
    (id: string, decision: 'APPROVED' | 'REJECTED') => {
      setPersonalApprovals((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: decision } : a))
      );
      notify({
        type: decision === 'APPROVED' ? 'success' : 'info',
        title: decision === 'APPROVED' ? 'Đã xác nhận hành động cá nhân' : 'Đã từ chối hành động',
      });
    },
    [notify]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        scope,
        activeContext,
        availableContexts,
        switchScope,
        syncFromLocation,
        enterpriseRoute: enterpriseRouteState,
        setEnterpriseRoute,
        activeRunId,
        openRunDetail,
        activeApprovalId,
        openApprovalDetail,
        user,
        switchDemoRole,
        hasPermission,
        canDecideApproval,
        isHydrating,
        resourceErrors,
        refreshEnterpriseData,
        refreshContexts,
        updatePersonalWorkspaceLabel,
        liveMetrics,
        analyzeRequest,
        proposeWorkflowsForRequest,
        requests,
        addRequest,
        tasks,
        claimTask,
        completeTask,
        blockTask,
        workflows,
        publishWorkflowVersion,
        startWorkflowRun,
        runs,
        controlRun,
        approvals,
        decideApproval,
        auditLogs,
        customerInvitations,
        respondInvitation,
        customerRequests,
        sendCustomerReply,
        personalEmailVerified,
        verifyPersonalEmail,
        setPersonalEmailVerifiedState: setPersonalEmailVerified,
        personalRequests,
        personalApprovals,
        decidePersonalApproval,
        toasts,
        notify,
        dismissToast,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
};

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
