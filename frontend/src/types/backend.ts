// ============================================================================
// VADIRAS FLOW — Backend Core TypeScript Contracts (Aligned with OpenAPI v1)
// ============================================================================

export type JwtScope = 'enterprise' | 'user' | 'personal';

export type EnterpriseRole =
  | 'admin'
  | 'department_manager'
  | 'security_auditor'
  | 'worker'
  | 'employee';

export type CustomerProjectRole =
  | 'CUSTOMER_ADMIN'
  | 'CUSTOMER_MEMBER'
  | 'CUSTOMER_VIEWER';

export type Permission =
  | 'departments:read'
  | 'users:read'
  | 'requests:create'
  | 'requests:read_own'
  | 'requests:read_all'
  | 'requests:update'
  | 'tasks:read'
  | 'tasks:manage'
  | 'workflows:manage'
  | 'approvals:decide'
  | 'audit:read'
  | 'projects:read'
  | 'projects:manage'
  | 'agents:read'
  | 'project_invitations:manage'
  | 'project_members:manage';

export type RequestType =
  | 'INCIDENT'
  | 'CHANGE'
  | 'SERVICE_REQUEST'
  | 'ONBOARDING'
  | 'INTERNAL_TASK';

export type RequestPriority = 'P1_CRITICAL' | 'P2_HIGH' | 'P3_MEDIUM' | 'P4_LOW';

export const PRIORITY_SHORT_LABEL: Record<RequestPriority, string> = {
  P1_CRITICAL: 'P1',
  P2_HIGH: 'P2',
  P3_MEDIUM: 'P3',
  P4_LOW: 'P4',
};

export type RequestStatus =
  | 'OPEN'
  | 'TRIAGED'
  | 'NEEDS_INFORMATION'
  | 'IN_PROGRESS'
  | 'WAITING_APPROVAL'
  | 'RESOLVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'CLOSED';

export type VerificationOutcome =
  | 'PENDING'
  | 'VERIFIED'
  | 'PARTIALLY_VERIFIED'
  | 'FAILED'
  | 'UNVERIFIED'
  | 'REJECTED'
  | 'CANCELLED';

export type WorkflowVersionStatus =
  | 'DRAFT'
  | 'VALID'
  | 'INVALID'
  | 'PUBLISHED'
  | 'ARCHIVED';

export type WorkflowRunStatus =
  | 'PENDING'
  | 'QUEUED'
  | 'RUNNING'
  | 'WAITING_APPROVAL'
  | 'WAITING_HUMAN_TASK'
  | 'WAITING_EVENT'
  | 'PAUSED'
  | 'COMPLETED'
  | 'PARTIALLY_COMPLETED'
  | 'FAILED'
  | 'CANCELLED'
  | 'TIMED_OUT';

export type ApprovalStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'INVALIDATED';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type HumanTaskStatus = 'OPEN' | 'CLAIMED' | 'BLOCKED' | 'COMPLETED' | 'CANCELLED';

export type SideEffectClass = 'NONE' | 'READ' | 'WRITE';

export type NodeStepType =
  | 'TRIGGER'
  | 'CONDITION'
  | 'END'
  | 'CLASSIFY'
  | 'AI_ANALYSIS'
  | 'AGENT_TASK'
  | 'HUMAN_TASK'
  | 'APPROVAL'
  | 'NOTIFICATION'
  | 'CONNECTOR_ACTION'
  | 'WAIT_EVENT'
  | 'VERIFICATION';

export type VisibilityClass = 'INTERNAL_ONLY' | 'CUSTOMER_VISIBLE';

// Lowercase per Backend Core enum `ProjectInvitationStatus`
export type ProjectInvitationStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'revoked'
  | 'expired';

export type AuditActorType = 'USER' | 'AGENT' | 'SYSTEM' | 'CONNECTOR';

export type EnterpriseRoute =
  | 'dashboard'
  | 'requests'
  | 'tasks'
  | 'projects'
  | 'workflows'
  | 'builder'
  | 'run-detail'
  | 'approvals'
  | 'ai-center'
  | 'audit'
  | 'connectors'
  | 'memory'
  | 'organization';

export interface AuthContextOption {
  id: string;
  scope: JwtScope;
  label: string;
  sublabel: string;
  monogram: string;
  roleLabel: string;
}

export interface UserProfile {
  membership_id: string;
  login_code: string;
  full_name: string;
  email: string;
  email_verified: boolean;
  department_code: string;
  department_name: string;
  roles: EnterpriseRole[];
  permissions: Permission[];
  initials: string;
}

export interface RateMetric {
  value: number;
  numerator: number;
  denominator: number;
}

export interface OverviewMetrics {
  request_volume: number;
  resolved_requests: number;
  verified_requests: number;
  verified_resolution_rate: RateMetric;
  workflow_success_rate: RateMetric;
  verification_failure_rate: RateMetric;
}

export interface SlaMetrics {
  sla_compliance: RateMetric;
  breakdown: {
    met: number;
    on_track: number;
    warning: number;
    breached: number;
  };
  mean_resolution_minutes: number;
  median_resolution_minutes: number;
  p95_resolution_minutes: number;
}

export interface CostSourceBucket {
  calls: number;
  prompt_tokens: number;
  completion_tokens: number;
  cost_usd: number;
}

export interface CostMetrics {
  total_llm_calls: number;
  cost_by_source: {
    ACTUAL: CostSourceBucket;
    ESTIMATED: CostSourceBucket;
    UNKNOWN: CostSourceBucket;
  };
  cost_disclosure: string;
}

export interface DepartmentWorkload {
  department_code: string;
  department_name: string;
  request_count: number;
  open_tasks: number;
  completed_tasks: number;
  sla_breached_count: number;
}

export interface RequestItem {
  id: string;
  request_number: string;
  title: string;
  description: string;
  request_type: RequestType;
  priority: RequestPriority;
  department_code: string;
  department_name: string;
  requester_name: string;
  requester_department_code?: string;
  requester_department_name?: string;
  requester_code: string;
  status: RequestStatus;
  business_outcome: VerificationOutcome;
  sla_remaining: string;
  sla_urgent?: boolean;
  linked_run_id?: string;
  pii_redacted: boolean;
  pii_flags?: string[];
  injection_flags?: string[];
  messages: {
    id: string;
    author: string;
    author_department?: string;
    time: string;
    body: string;
    visibility: VisibilityClass;
  }[];
}

export interface HumanTaskItem {
  id: string;
  code: string;
  title: string;
  priority: RequestPriority;
  status: HumanTaskStatus;
  department_code: string;
  department_name: string;
  request_number: string;
  workflow_run_id: string;
  node_id?: string;
  sla_remaining: string;
  sla_breached?: boolean;
  instructions: string[];
  completion_note?: string;
  evidence?: Record<string, unknown>;
  blocked_reason?: string;
}

export interface WorkflowVersionItem {
  id: string;
  version_number: number;
  status: WorkflowVersionStatus;
  validation_passed: boolean;
  validation_score: string;
  content_hash?: string;
  updated_at: string;
  published_at?: string;
}

export interface WorkflowDefinitionItem {
  id: string;
  code: string;
  name: string;
  domain_pack: string;
  request_type: RequestType;
  updated_at: string;
  versions: WorkflowVersionItem[];
}

export interface NodeRegistryItem {
  type: NodeStepType;
  label_vi: string;
  category: 'control' | 'ai' | 'human' | 'integration';
  side_effect_class: SideEffectClass;
  default_config: Record<string, string | number | boolean>;
}

export interface WorkflowRunItem {
  id: string;
  temporal_workflow_id: string;
  workflow_code: string;
  workflow_name: string;
  workflow_version_id: string;
  version_number: number;
  request_number: string;
  idempotency_key: string;
  correlation_id: string;
  started_at: string;
  finished_at: string | null;
  status: WorkflowRunStatus;
  replan_count: number;
  max_replans: number;
  pending_approval_id?: string;
  steps: {
    index: string;
    node_id: string;
    label: string;
    state: 'completed' | 'active' | 'waiting' | 'pending' | 'failed';
    meta_text: string;
  }[];
  timeline: {
    id: string;
    time: string;
    tone: 'olive' | 'amber' | 'danger';
    title: string;
    detail: string;
  }[];
  evidence: {
    id: string;
    name: string;
    request_number: string;
    visibility: VisibilityClass;
    content_hash: string;
    is_fresh: boolean;
  }[];
}

export interface ApprovalItem {
  id: string;
  code: string;
  action_label: string;
  action: string;
  risk_level: RiskLevel;
  status: ApprovalStatus;
  request_number: string;
  workflow_run_id: string;
  requester_name: string;
  requested_by_actor_id: string;
  requester_code: string;
  required_role: EnterpriseRole;
  expires_at: string;
  countdown_short: string;
  countdown_clock: string;
  workflow_version_id: string;
  node_id: string;
  resource_scope: string;
  policy_version: string;
  parameter_hash: string;
  parameters: Record<string, unknown>;
  decision_record?: {
    decision: 'APPROVED' | 'REJECTED';
    decided_by: string;
    decided_at: string;
    rationale: string;
  };
}

export interface AiAgentRoleMetric {
  role: string;
  name_vi: string;
  scope_label: string;
  description: string;
  run_count: number;
  task_count: number;
  success_rate: number;
  failure_rate: number;
  provider_mode: string;
}

export interface AuditLogItem {
  id: string;
  occurred_at: string;
  occurred_date: string;
  actor_type: AuditActorType;
  actor_id: string;
  action: string;
  action_label: string;
  resource_ref: string;
  request_number?: string;
  workflow_run_id?: string;
  outcome: 'SUCCESS' | 'VERIFIED' | 'DENIED_SOD' | 'FLAGGED' | 'FAILED';
  outcome_label: string;
  policy_decision: string;
  policy_version: string;
  correlation_id: string;
  parameter_hash?: string;
  safe_metadata: Record<string, unknown>;
}

export interface CustomerInvitation {
  id: string;
  project_code: string;
  project_name: string;
  organization_name: string;
  role: CustomerProjectRole;
  status: ProjectInvitationStatus;
  expires_at: string;
}

export interface CustomerProjectRequest {
  id: string;
  request_number: string;
  title: string;
  request_type: RequestType;
  priority: RequestPriority;
  status: RequestStatus;
  updated_at: string;
  verification_outcome: VerificationOutcome;
  verification_ref: string;
  verification_time: string;
  public_messages: {
    id: string;
    author: string;
    time: string;
    body: string;
  }[];
}

export interface PersonalRequestItem {
  id: string;
  code: string;
  title: string;
  status_label: string;
  status_tone: 'olive' | 'amber';
  action_label: string;
}

export interface PersonalApprovalItem {
  id: string;
  code: string;
  title: string;
  risk_label: string;
  parameter_hash: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export type BusinessProjectStatus = 'ACTIVE' | 'CLOSED' | 'ARCHIVED';
export type BusinessProjectKind = 'STANDARD' | 'INTERNAL_QUARANTINE';

export interface BusinessProjectItem {
  id: string;
  code: string;
  name: string;
  description: string;
  customer_account_ref: string;
  status: BusinessProjectStatus;
  project_kind: BusinessProjectKind;
  has_requests: boolean;
  created_at: string;
}

export interface BusinessProjectInvitation {
  id: string;
  project_id: string;
  invited_email: string;
  role: CustomerProjectRole;
  status: ProjectInvitationStatus;
  expires_at: string;
  seen_at?: string | null;
  responded_at?: string | null;
  revoked_at?: string | null;
}

export interface BusinessProjectMember {
  id: string;
  project_id: string;
  full_name: string;
  email: string;
  role: CustomerProjectRole;
  status: 'ACTIVE' | 'REMOVED';
  joined_at: string;
}

export interface CustomerProjectSummary {
  id: string;
  code: string;
  name: string;
  organization_name: string;
  project_role: CustomerProjectRole;
  status: BusinessProjectStatus;
}

export interface PersonalTaskItem {
  id: string;
  code: string;
  title: string;
  request_id?: string;
  status: HumanTaskStatus;
  due_label: string;
  completion_note?: string;
  blocked_reason?: string;
}

export interface PersonalMemoryItem {
  id: string;
  title: string;
  content: string;
  memory_class: string;
  created_at: string;
}

export interface PersonalHistoryItem {
  id: string;
  occurred_at: string;
  action: string;
  summary: string;
}

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
}
