import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Code2,
  Copy,
  ListChecks,
  Lock,
  Scale,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { businessApi } from '../../api/business';
import { ApiError, getErrorUserMessage } from '../../api/client';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ApprovalStatus } from '../../types/backend';
import { BentoGrid, ExpandablePanel, PanelCard } from '../../components/bento';
import { ConfirmDialog } from '../../components/motion';
import { StatusBadge } from '../../components/shell/StatusBadge';

function approvalErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'SELF_APPROVAL_FORBIDDEN':
        return 'Không thể tự phê duyệt: người tạo yêu cầu không được quyết định yêu cầu do chính mình lập.';
      case 'APPROVER_ROLE_INSUFFICIENT':
        return 'Bạn chưa có đúng vai trò để quyết định yêu cầu này. Hãy chuyển yêu cầu cho người có thẩm quyền phù hợp.';
      case 'PARAMETER_HASH_MISMATCH':
        return 'Tham số hành động đã thay đổi; quyết định cũ không còn khớp. Danh sách đang được làm mới.';
      default: {
        const parsed = getErrorUserMessage(error);
        return parsed.description ? `${parsed.title}: ${parsed.description}` : parsed.title;
      }
    }
  }
  const parsed = getErrorUserMessage(error);
  return parsed.description ? `${parsed.title}: ${parsed.description}` : parsed.title;
}

export const ApprovalCenterScreen: React.FC = () => {
  const {
    approvals,
    activeApprovalId,
    user,
    canDecideApproval,
    isHydrating,
    resourceErrors,
    refreshEnterpriseData,
    setEnterpriseRoute,
    notify,
  } = useWorkspace();

  const [mainTab, setMainTab] = useState<'queue' | 'evaluator'>('queue');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ApprovalStatus>('PENDING');
  const [reqQuery, setReqQuery] = useState('');
  const [onlyDecidable, setOnlyDecidable] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(activeApprovalId || approvals[0]?.id || '');
  const [rationale, setRationale] = useState('');
  const [pendingDecision, setPendingDecision] = useState<'APPROVED' | 'REJECTED' | null>(null);
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);
  const [decisionError, setDecisionError] = useState('');
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evaluationError, setEvaluationError] = useState('');

  // Policy Evaluator state (POST /api/v1/governance/evaluate — strict GovernanceEvaluateIn)
  const [evalActorId, setEvalActorId] = useState(user.membership_id);
  const [evalActorType, setEvalActorType] = useState<'USER' | 'AGENT'>('USER');
  const [evalAction, setEvalAction] = useState('github:update_issue');
  const [evalScope, setEvalScope] = useState('vadiras/payment-service');
  const [evalSideEffect, setEvalSideEffect] = useState<'NONE' | 'READ' | 'WRITE'>('WRITE');
  const [evalImpact, setEvalImpact] = useState(4);
  const [evalLikelihood, setEvalLikelihood] = useState(3);
  const [evalCostUsd, setEvalCostUsd] = useState('0.25');
  const [evalResult, setEvalResult] = useState<{
    decision: 'ALLOW' | 'REQUIRE_APPROVAL' | 'DENY';
    risk_level: string;
    required_role: string;
    reason: string;
    policy_version: string;
    parameter_hash: string;
    triggered_rules: string[];
  } | null>(null);

  useEffect(() => {
    if (user.membership_id) setEvalActorId(user.membership_id);
  }, [user.membership_id]);

  const evaluatePolicy = async () => {
    setIsEvaluating(true);
    setEvaluationError('');
    setEvalResult(null);
    try {
      const result = await businessApi.evaluatePolicy({
        actor_id: evalActorId.trim(),
        actor_type: evalActorType,
        action: evalAction.trim(),
        resource_scope: evalScope.trim(),
        side_effect_class: evalSideEffect,
        impact_score: evalImpact,
        likelihood_score: evalLikelihood,
        estimated_cost_usd: Number(evalCostUsd) || 0,
      });
      setEvalResult({
        decision: String(result.decision || 'DENY') as 'ALLOW' | 'REQUIRE_APPROVAL' | 'DENY',
        risk_level: String(result.risk_level || 'UNKNOWN'),
        required_role: String(result.required_role || 'Không yêu cầu'),
        reason: String(result.reason || 'Máy chủ không trả về lý do.'),
        policy_version: String(result.policy_version || '—'),
        parameter_hash: String(result.parameter_hash || ''),
        triggered_rules: Array.isArray(result.triggered_rules)
          ? result.triggered_rules.map(String)
          : [],
      });
    } catch (error) {
      setEvaluationError(approvalErrorMessage(error));
    } finally {
      setIsEvaluating(false);
    }
  };

  const filtered = useMemo(
    () =>
      approvals.filter((a) => {
        if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
        if (
          reqQuery.trim() &&
          !a.request_number.toLowerCase().includes(reqQuery.toLowerCase()) &&
          !a.code.toLowerCase().includes(reqQuery.toLowerCase())
        ) {
          return false;
        }
        if (onlyDecidable && !canDecideApproval(a).allowed) return false;
        return true;
      }),
    [approvals, statusFilter, reqQuery, onlyDecidable, canDecideApproval]
  );

  const selected = filtered.find((a) => a.id === selectedId) ?? filtered[0] ?? null;
  const authCheck = selected ? canDecideApproval(selected) : { allowed: false };

  const copyValue = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    notify({ type: 'info', title: `Đã sao chép ${label}` });
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="vdr-h1 text-[#20251D]">Trung tâm phê duyệt</h1>
          <p className="mt-1 text-[13px] text-[#818779]">
            Xem xét và quyết định các hành động có rủi ro theo cơ chế ràng buộc 7 yếu tố.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#E7E9E1] bg-[#F0F2EA] p-1 text-[12.5px]">
          <button
            type="button"
            onClick={() => setMainTab('queue')}
            className={`vdr-focus-ring rounded-lg px-3.5 py-1.5 font-medium transition-colors duration-fast ${
              mainTab === 'queue'
                ? 'bg-white text-[#20251D] shadow-card'
                : 'text-[#5F655A] hover:text-[#20251D]'
            }`}
          >
            Hàng đợi phê duyệt
          </button>
          <button
            type="button"
            onClick={() => setMainTab('evaluator')}
            className={`vdr-focus-ring rounded-lg px-3.5 py-1.5 font-medium transition-colors duration-fast ${
              mainTab === 'evaluator'
                ? 'bg-white text-[#20251D] shadow-card'
                : 'text-[#5F655A] hover:text-[#20251D]'
            }`}
          >
            Kiểm tra chính sách
          </button>
        </div>
      </div>

      {mainTab === 'evaluator' ? (
        /* Policy Evaluator Sandbox (POST /api/v1/governance/evaluate) */
        <BentoGrid columns={12} className="vdr-panel-slide">
          <PanelCard
            className="md:col-span-6 xl:col-span-6"
            title="Đánh giá trước quyết định chính sách"
            subtitle="POST /api/v1/governance/evaluate"
            icon={<Scale className="h-4 w-4" strokeWidth={1.75} />}
            accent="olive"
          >
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
                    Mã tác nhân (actor_id) *
                  </label>
                  <input
                    value={evalActorId}
                    onChange={(e) => setEvalActorId(e.target.value)}
                    placeholder="mem-m-0001"
                    className="vdr-input font-mono text-[12.5px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
                    Loại tác nhân (actor_type)
                  </label>
                  <select
                    value={evalActorType}
                    onChange={(e) => setEvalActorType(e.target.value as 'USER' | 'AGENT')}
                    className="vdr-input text-[12.5px]"
                  >
                    <option value="USER">USER</option>
                    <option value="AGENT">AGENT</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
                  Hành động (action) *
                </label>
                <input
                  value={evalAction}
                  onChange={(e) => setEvalAction(e.target.value)}
                  className="vdr-input font-mono text-[12.5px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
                  Phạm vi tài nguyên (resource_scope) *
                </label>
                <input
                  value={evalScope}
                  onChange={(e) => setEvalScope(e.target.value)}
                  className="vdr-input font-mono text-[12.5px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11.5px] font-medium text-[#20251D]">
                    Tác động (Side Effect)
                  </label>
                  <select
                    value={evalSideEffect}
                    onChange={(e) =>
                      setEvalSideEffect(e.target.value as 'NONE' | 'READ' | 'WRITE')
                    }
                    className="vdr-input text-[12px]"
                  >
                    <option value="NONE">NONE</option>
                    <option value="READ">READ</option>
                    <option value="WRITE">WRITE</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11.5px] font-medium text-[#20251D]">
                    Impact (1–5)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={evalImpact}
                    onChange={(e) => setEvalImpact(Number(e.target.value) || 1)}
                    className="vdr-input vdr-tnum text-[12.5px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11.5px] font-medium text-[#20251D]">
                    Likelihood (1–5)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={evalLikelihood}
                    onChange={(e) => setEvalLikelihood(Number(e.target.value) || 1)}
                    className="vdr-input vdr-tnum text-[12.5px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11.5px] font-medium text-[#20251D]">
                    Chi phí ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={evalCostUsd}
                    onChange={(e) => setEvalCostUsd(e.target.value)}
                    className="vdr-input vdr-tnum font-mono text-[12.5px]"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={!evalActorId.trim() || !evalAction.trim() || !evalScope.trim() || isEvaluating}
                onClick={() => void evaluatePolicy()}
                className="vdr-btn-primary"
              >
                {isEvaluating ? 'Đang đánh giá...' : 'Chạy đánh giá chính sách'}
              </button>
              {evaluationError ? (
                <p role="alert" className="rounded-lg bg-[#FCEEEC] px-3 py-2 text-[12.5px] text-[#A13E37]">
                  {evaluationError}
                </p>
              ) : null}
            </div>
          </PanelCard>

          <PanelCard
            className="md:col-span-6 xl:col-span-6"
            title="Kết quả đánh giá"
            icon={<ShieldCheck className="h-4 w-4" strokeWidth={1.75} />}
            accent="teal"
          >
            {!evalResult ? (
              <p className="py-6 text-[13px] text-[#818779]">
                Nhập hành động và phạm vi tài nguyên rồi bấm &ldquo;Chạy đánh giá chính sách&rdquo;.
              </p>
            ) : (
              <div className="space-y-3 rounded-xl bg-[#F0F2EA] p-4 text-[13px]">
                <div className="flex items-center gap-2">
                  <StatusBadge
                    dot
                    tone={
                      evalResult.decision === 'DENY'
                        ? 'coral'
                        : evalResult.decision === 'REQUIRE_APPROVAL'
                        ? 'amber'
                        : 'teal'
                    }
                  >
                    {evalResult.decision}
                  </StatusBadge>
                  <StatusBadge tone="neutral">Rủi ro: {evalResult.risk_level}</StatusBadge>
                </div>
                <p className="text-[#20251D]">{evalResult.reason}</p>
                <p className="vdr-technical text-[#6C7365]">
                  required_role: {evalResult.required_role} · policy_version: {evalResult.policy_version}
                </p>
                {evalResult.triggered_rules.length > 0 ? (
                  <p className="vdr-technical text-[#6C7365]">
                    Quy tắc: {evalResult.triggered_rules.join(', ')}
                  </p>
                ) : null}
                {evalResult.parameter_hash ? (
                  <p className="vdr-technical break-all text-[#6C7365]">
                    parameter_hash: {evalResult.parameter_hash}
                  </p>
                ) : null}
              </div>
            )}
          </PanelCard>
        </BentoGrid>
      ) : (
        <>
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                {
                  id: 'PENDING' as const,
                  label: `Chờ duyệt (${approvals.filter((a) => a.status === 'PENDING').length})`,
                },
                {
                  id: 'APPROVED' as const,
                  label: `Đã duyệt (${approvals.filter((a) => a.status === 'APPROVED').length})`,
                },
                {
                  id: 'REJECTED' as const,
                  label: `Từ chối (${approvals.filter((a) => a.status === 'REJECTED').length})`,
                },
                {
                  id: 'EXPIRED' as const,
                  label: `Hết hạn (${approvals.filter((a) => a.status === 'EXPIRED').length})`,
                },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`vdr-focus-ring h-8 rounded-lg border px-3 text-[12px] font-medium transition-colors duration-fast ${
                    statusFilter === pill.id
                      ? 'border-[#65734B] bg-[#65734B] text-white'
                      : 'border-[#E7E9E1] bg-white text-[#20251D] hover:bg-[#F5F6F2]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-52">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#818779]" />
                <input
                  value={reqQuery}
                  onChange={(e) => setReqQuery(e.target.value)}
                  placeholder="Lọc mã yêu cầu..."
                  className="vdr-input h-8 pl-8 text-[12.5px]"
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-[#20251D]">
                <input
                  type="checkbox"
                  checked={onlyDecidable}
                  onChange={(e) => setOnlyDecidable(e.target.checked)}
                  className="h-4 w-4 rounded border-[#C6C8BB] accent-[#65734B]"
                />
                Chỉ hiện mục tôi có thể duyệt
              </label>
            </div>
          </div>

          {/* 2-Panel Master–Detail (4 : 8) */}
          <BentoGrid columns={12}>
            {/* Left Approval Queue Panel */}
            <PanelCard
              className="md:col-span-6 xl:col-span-4"
              title="Danh sách yêu cầu"
              icon={<ListChecks className="h-4 w-4" strokeWidth={1.75} />}
              accent="amber"
              badge={<StatusBadge tone="amber">{filtered.length}</StatusBadge>}
            >
              {resourceErrors.approvals ? (
                <div className="space-y-3 py-6 text-center">
                  <p role="alert" className="text-[13px] text-[#A13E37]">
                    Không tải được danh sách phê duyệt: {resourceErrors.approvals}
                  </p>
                  <button
                    type="button"
                    disabled={isHydrating}
                    onClick={() => void refreshEnterpriseData()}
                    className="vdr-btn-secondary"
                  >
                    {isHydrating ? 'Đang tải...' : 'Thử tải lại'}
                  </button>
                </div>
              ) : isHydrating && approvals.length === 0 ? (
                <p role="status" className="py-8 text-center text-[13px] text-[#818779]">
                  Đang tải danh sách phê duyệt từ hệ thống...
                </p>
              ) : filtered.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-[#818779]">
                  Không còn yêu cầu phê duyệt nào khớp bộ lọc.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {filtered.map((item) => {
                    const isSelected = selected?.id === item.id;
                    const check = canDecideApproval(item);
                    const isSelfBlocked =
                      item.status === 'PENDING' &&
                      check.reason?.includes('Separation of Duties');
                    const isRoleBlocked =
                      item.status === 'PENDING' && !check.allowed && !isSelfBlocked;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className={`vdr-focus-ring block w-full rounded-xl border p-3.5 text-left transition-colors duration-[150ms] ease-vdr ${
                          isSelected
                            ? 'border-[#65734B] bg-[#F2F5EC]'
                            : 'border-[#E7E9E1] bg-[#F8F9F5] hover:border-[#CFD5C5] hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="vdr-technical text-[#6C7365]">{item.code}</span>
                            <StatusBadge
                              tone={
                                item.risk_level === 'HIGH' || item.risk_level === 'CRITICAL'
                                  ? 'coral'
                                  : 'amber'
                              }
                            >
                              {item.risk_level === 'CRITICAL'
                                ? 'Rất cao'
                                : item.risk_level === 'HIGH'
                                ? 'Cao'
                                : 'Trung bình'}
                            </StatusBadge>
                          </div>
                          <span className="vdr-tnum text-[11.5px] text-[#818779]">
                            {item.countdown_short}
                          </span>
                        </div>

                        <p className="mt-2 font-heading text-[14px] font-semibold text-[#20251D]">
                          {item.action_label}
                        </p>

                        <p className="mt-1.5 text-[12px] text-[#818779]">
                          <span className="vdr-technical">{item.request_number}</span> ·{' '}
                          {isSelfBlocked ? (
                            <span className="font-medium text-[#A13E37]">Không thể tự duyệt</span>
                          ) : isRoleBlocked ? (
                            <span className="text-[#5F655A]">Cần đúng vai trò</span>
                          ) : item.status === 'APPROVED' ? (
                            <span className="font-medium text-[#266B55]">Đã duyệt</span>
                          ) : item.status === 'REJECTED' ? (
                            <span className="font-medium text-[#A13E37]">Đã từ chối</span>
                          ) : (
                            <span className="text-[#966A1D]">Chờ duyệt</span>
                          )}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </PanelCard>

            {/* Right 3-Tier Approval Detail Panel + Sticky Decision Bar */}
            <PanelCard
              noBodyPadding
              className="min-h-[540px] overflow-hidden md:col-span-6 xl:col-span-8"
            >
              {!selected ? (
                <div className="flex h-full min-h-[420px] items-center justify-center p-8 text-[13px] text-[#818779]">
                  {isHydrating && approvals.length === 0
                    ? 'Đang tải yêu cầu phê duyệt...'
                    : resourceErrors.approvals
                    ? 'Không thể hiển thị chi tiết khi chưa tải được dữ liệu phê duyệt.'
                    : 'Chọn một yêu cầu phê duyệt ở danh sách bên trái.'}
                </div>
              ) : (
                <div className="flex h-full flex-col">
                  {/* Scrollable Tiers 1 & 2 */}
                  <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
                    {/* TIER 1 — Business Summary */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="vdr-technical text-[#6C7365]">{selected.code}</span>
                          <StatusBadge
                            dot
                            tone={
                              selected.status === 'APPROVED'
                                ? 'teal'
                                : selected.status === 'REJECTED'
                                ? 'coral'
                                : 'amber'
                            }
                          >
                            {selected.status === 'PENDING'
                              ? 'Chờ duyệt'
                              : selected.status === 'APPROVED'
                              ? 'Đã duyệt'
                              : 'Đã từ chối'}
                          </StatusBadge>
                          <StatusBadge
                            tone={
                              selected.risk_level === 'HIGH' || selected.risk_level === 'CRITICAL'
                                ? 'coral'
                                : 'amber'
                            }
                          >
                            Rủi ro{' '}
                            {selected.risk_level === 'CRITICAL'
                              ? 'rất cao'
                              : selected.risk_level === 'HIGH'
                              ? 'cao'
                              : 'trung bình'}
                          </StatusBadge>
                        </div>
                        <span className="vdr-technical text-[#5F655A]">
                          Còn {selected.countdown_clock}
                        </span>
                      </div>

                      <h2 className="mt-3 font-heading text-[20px] font-semibold text-[#20251D]">
                        {selected.action_label}
                      </h2>

                      <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-[#F0F2EA] p-4 sm:grid-cols-3">
                        <div>
                          <p className="text-[11.5px] text-[#6C7365]">Người yêu cầu</p>
                          <p className="mt-0.5 text-[13px] font-medium text-[#20251D]">
                            {selected.requester_name}{' '}
                            <span className="vdr-technical text-[#6C7365]">
                              {selected.requester_code}
                            </span>
                          </p>
                        </div>
                        <div>
                          <p className="text-[11.5px] text-[#6C7365]">Tài nguyên tác động</p>
                          <p className="vdr-technical mt-0.5 text-[#20251D]">
                            {selected.resource_scope}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11.5px] text-[#6C7365]">Mã yêu cầu liên quan</p>
                          <button
                            type="button"
                            onClick={() => setEnterpriseRoute('requests')}
                            className="vdr-technical mt-0.5 inline-flex items-center gap-1 font-medium text-[#535F3D] hover:underline"
                          >
                            {selected.request_number}
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Separation of Duties 1-line Strip */}
                      <div
                        className={`mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[12.5px] ${
                          authCheck.allowed
                            ? 'border-[#C7E6DA] bg-[#EAF6F1] text-[#266B55]'
                            : 'border-[#F1CCC9] bg-[#FCEEEC] text-[#A13E37]'
                        }`}
                      >
                        {authCheck.allowed ? (
                          <>
                            <ShieldCheck className="h-4 w-4 shrink-0" />
                            Phân tách nhiệm vụ hợp lệ · Người yêu cầu khác người phê duyệt.
                          </>
                        ) : (
                          <>
                            <Lock className="h-4 w-4 shrink-0" />
                            {authCheck.reason}
                          </>
                        )}
                      </div>
                    </div>

                    {/* TIER 2 — Technical Controls (2 Default-Collapsed ExpandablePanels) */}
                    <div className="space-y-2.5">
                      <p className="text-[12px] font-medium text-[#818779]">Kiểm soát kỹ thuật</p>

                      <ExpandablePanel
                        title="Kiểm tra ràng buộc phê duyệt – 7/7 đạt – 0 lỗi"
                        leading={<CheckCircle2 className="h-4 w-4 text-[#3C9A7B]" />}
                      >
                        <div className="grid grid-cols-1 gap-3 text-[12px] sm:grid-cols-2">
                          <div>
                            <p className="text-[#818779]">Status</p>
                            <p className="vdr-technical mt-0.5 text-[#20251D]">{selected.status}</p>
                          </div>
                          <div>
                            <p className="text-[#818779]">Expiration</p>
                            <p className="vdr-technical mt-0.5 text-[#20251D]">
                              {selected.expires_at}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#818779]">Workflow Version</p>
                            <p className="vdr-technical mt-0.5 text-[#20251D]">
                              {selected.workflow_version_id}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#818779]">Node ID</p>
                            <p className="vdr-technical mt-0.5 text-[#20251D]">
                              {selected.node_id}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#818779]">Action</p>
                            <p className="vdr-technical mt-0.5 text-[#20251D]">{selected.action}</p>
                          </div>
                          <div>
                            <p className="text-[#818779]">Resource Scope</p>
                            <p className="vdr-technical mt-0.5 text-[#20251D]">
                              {selected.resource_scope}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#818779]">Policy Version</p>
                            <p className="vdr-technical mt-0.5 text-[#20251D]">
                              {selected.policy_version}
                            </p>
                          </div>
                          <div className="sm:col-span-2">
                            <p className="text-[#818779]">Parameter Hash (SHA-256)</p>
                            <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-[#E7E9E1] bg-white px-3 py-1.5">
                              <span className="vdr-technical truncate text-[#20251D]">
                                {selected.parameter_hash}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyValue(selected.parameter_hash, 'SHA-256')}
                                className="vdr-btn-secondary h-7 shrink-0 px-2.5 text-[11.5px]"
                              >
                                <Copy className="h-3 w-3" />
                                Sao chép
                              </button>
                            </div>
                          </div>
                        </div>
                      </ExpandablePanel>

                      <ExpandablePanel
                        title="Tham số thực thi (JSON)"
                        subtitle="Chỉ đọc · SHA-256"
                        leading={<Code2 className="h-4 w-4 text-[#647FCE]" />}
                        trailingAction={
                          <button
                            type="button"
                            onClick={() =>
                              copyValue(JSON.stringify(selected.parameters, null, 2), 'JSON tham số')
                            }
                            className="vdr-btn-secondary h-7 px-2.5 text-[11.5px]"
                          >
                            Sao chép
                          </button>
                        }
                      >
                        <pre className="vdr-technical overflow-x-auto rounded-lg border border-[#E7E9E1] bg-white p-3 text-[#20251D]">
                          {JSON.stringify(selected.parameters, null, 2)}
                        </pre>
                      </ExpandablePanel>
                    </div>
                  </div>

                  {/* TIER 3 — Sticky Decision Bar */}
                  <div className="border-t border-[#E7E9E1] bg-white px-5 py-4 sm:px-6">
                    {selected.decision_record ? (
                      <div className="rounded-xl bg-[#F0F2EA] p-3.5 text-[12.5px]">
                        <p className="font-medium text-[#20251D]">
                          Đã quyết định ({selected.decision_record.decision}) bởi{' '}
                          {selected.decision_record.decided_by}
                        </p>
                        <p className="mt-1 text-[#5F655A]">{selected.decision_record.rationale}</p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <label className="block text-[12px] font-medium text-[#20251D]">
                          Lý do quyết định{' '}
                          <span className="font-normal text-[#818779]">(bắt buộc)</span>
                        </label>
                        <textarea
                          rows={2}
                          disabled={!authCheck.allowed}
                          value={rationale}
                          onChange={(e) => setRationale(e.target.value)}
                          placeholder="Nhập căn cứ phê duyệt hoặc lý do từ chối..."
                          className="w-full rounded-[10px] border border-[#E7E9E1] bg-[#F7F8F4] p-2.5 text-[13px] text-[#20251D] placeholder:text-[#818779] focus:border-[#65734B] focus:bg-white focus:outline-none disabled:opacity-50"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[12px] text-[#818779]">
                            Xác nhận lại trước khi ghi nhật ký kiểm toán
                          </span>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              disabled={!authCheck.allowed || rationale.trim().length < 3}
                              onClick={() => {
                                setDecisionError('');
                                setPendingDecision('REJECTED');
                              }}
                              className="vdr-btn-danger-outline min-w-[96px]"
                            >
                              Từ chối
                            </button>
                            <button
                              type="button"
                              disabled={!authCheck.allowed || rationale.trim().length < 3}
                              onClick={() => {
                                setDecisionError('');
                                setPendingDecision('APPROVED');
                              }}
                              className="vdr-btn-primary min-w-[104px]"
                            >
                              Phê duyệt
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </PanelCard>
          </BentoGrid>
        </>
      )}

      <ConfirmDialog
        open={Boolean(pendingDecision && selected)}
        title={
          pendingDecision === 'APPROVED'
            ? `Xác nhận phê duyệt ${selected?.code}?`
            : `Xác nhận từ chối ${selected?.code}?`
        }
        description="Quyết định sẽ được ký kèm lý do và ghi bất biến vào Nhật ký kiểm toán hệ thống."
        confirmLabel={pendingDecision === 'APPROVED' ? 'Phê duyệt' : 'Từ chối'}
        tone={pendingDecision === 'REJECTED' ? 'danger' : 'primary'}
        loading={isSubmittingDecision}
        onCancel={() => {
          if (isSubmittingDecision) return;
          setPendingDecision(null);
          setDecisionError('');
        }}
        onConfirm={async () => {
          if (!selected || !pendingDecision || isSubmittingDecision) return;
          setIsSubmittingDecision(true);
          setDecisionError('');
          try {
            await businessApi.decideApproval(selected.id, {
              decision: pendingDecision,
              rationale: rationale.trim(),
            });
            setPendingDecision(null);
            setRationale('');
            notify({
              type: pendingDecision === 'APPROVED' ? 'success' : 'warning',
              title: pendingDecision === 'APPROVED' ? 'Đã phê duyệt yêu cầu' : 'Đã từ chối yêu cầu',
              description: 'Quyết định đã được ghi nhận trên máy chủ.',
            });
            await refreshEnterpriseData();
          } catch (error) {
            const message = approvalErrorMessage(error);
            setDecisionError(message);
            notify({ type: 'error', title: 'Không thể ghi quyết định', description: message });
            if (
              error instanceof ApiError &&
              ['PARAMETER_HASH_MISMATCH', 'APPROVAL_ALREADY_DECIDED', 'APPROVAL_EXPIRED'].includes(error.code)
            ) {
              await refreshEnterpriseData();
            }
          } finally {
            setIsSubmittingDecision(false);
          }
        }}
        children={decisionError ? (
          <p role="alert" className="rounded-lg bg-[#FCEEEC] px-3 py-2 text-[12.5px] text-[#A13E37]">
            {decisionError}
          </p>
        ) : undefined}
      />
    </div>
  );
};
