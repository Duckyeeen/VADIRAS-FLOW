import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  GitBranch,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { businessApi } from '../../api/business';
import { API_CONFIG, createIdempotencyKey, getErrorUserMessage } from '../../api/client';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  BusinessProjectItem,
  PRIORITY_SHORT_LABEL,
  RequestPriority,
  RequestStatus,
  RequestType,
} from '../../types/backend';
import { ConfirmDialog } from '../../components/motion';
import { StatusBadge } from '../../components/shell/StatusBadge';

const TYPE_LABEL: Record<RequestType, string> = {
  INCIDENT: 'Sự cố',
  CHANGE: 'Thay đổi',
  SERVICE_REQUEST: 'Dịch vụ',
  ONBOARDING: 'Tiếp nhận mới',
  INTERNAL_TASK: 'Nội bộ',
};

function asRec(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function asStr(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return fallback;
}

export const RequestsScreen: React.FC = () => {
  const {
    user,
    requests,
    liveMetrics,
    addRequest,
    analyzeRequest,
    proposeWorkflowsForRequest,
    refreshEnterpriseData,
    openRunDetail,
    setEnterpriseRoute,
    hasPermission,
    notify,
  } = useWorkspace();

  const useMock = API_CONFIG.useMockData;

  const [statusFilter, setStatusFilter] = useState<'ALL' | RequestStatus>('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | RequestPriority>('ALL');
  const [selectedId, setSelectedId] = useState<string>(requests[0]?.id ?? '');
  const [detailTab, setDetailTab] = useState<'messages' | 'verification'>('messages');
  const [createOpen, setCreateOpen] = useState(false);

  // Create form state + stable Idempotency-Key per submission attempt
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newType, setNewType] = useState<RequestType>('CHANGE');
  const [newPriority, setNewPriority] = useState<RequestPriority>('P2_HIGH');
  const [newProjectId, setNewProjectId] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createIdempotencyKeyState, setCreateIdempotencyKeyState] = useState<string>(() =>
    createIdempotencyKey()
  );
  const [liveProjects, setLiveProjects] = useState<BusinessProjectItem[]>([]);

  // Real AI analyze & workflow proposal state (per selected request)
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isProposing, setIsProposing] = useState(false);
  const [analysisByReq, setAnalysisByReq] = useState<Record<string, Record<string, unknown>>>({});
  const [proposalsByReq, setProposalsByReq] = useState<Record<string, Record<string, unknown>>>({});

  // Load live projects when create modal opens in live mode
  useEffect(() => {
    if (useMock || !createOpen) return;
    let cancelled = false;
    businessApi
      .listProjects('ACTIVE')
      .then((res) => {
        if (cancelled) return;
        setLiveProjects(Array.isArray(res?.items) ? res.items : []);
      })
      .catch(() => {
        if (!cancelled) setLiveProjects([]);
      });
    return () => {
      cancelled = true;
    };
  }, [useMock, createOpen]);

  const deptOptions = useMemo(() => {
    if (useMock) {
      return [
        { code: 'ENGINEERING', name: 'Kỹ thuật' },
        { code: 'DEVOPS', name: 'Hạ tầng' },
        { code: 'SUPPORT', name: 'Hỗ trợ KH' },
        { code: 'PRODUCT', name: 'Sản phẩm' },
        { code: 'MANAGEMENT', name: 'Ban quản lý' },
      ];
    }
    const map = new Map<string, string>();
    for (const raw of liveMetrics.orgDepartments) {
      const d = asRec(raw);
      const code = asStr(d.code || d.department_code);
      if (code) map.set(code, asStr(d.name || d.department_name, code));
    }
    for (const r of requests) {
      if (r.department_code && !map.has(r.department_code)) {
        map.set(r.department_code, r.department_name || r.department_code);
      }
    }
    return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
  }, [useMock, liveMetrics.orgDepartments, requests]);

  const filtered = useMemo(
    () =>
      requests.filter((r) => {
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        if (deptFilter !== 'ALL' && r.department_code !== deptFilter) return false;
        if (priorityFilter !== 'ALL' && r.priority !== priorityFilter) return false;
        return true;
      }),
    [requests, statusFilter, deptFilter, priorityFilter]
  );

  const selected = filtered.find((r) => r.id === selectedId) ?? filtered[0] ?? null;

  const statusMeta = (status: RequestStatus, outcome: string) => {
    if (outcome === 'VERIFIED') return { label: 'Đã xác minh', tone: 'olive' as const };
    if (status === 'IN_PROGRESS') return { label: 'Đang xử lý', tone: 'amber' as const };
    if (status === 'NEEDS_INFORMATION') return { label: 'Cần làm rõ', tone: 'amber' as const };
    if (status === 'RESOLVED') return { label: 'Đã giải quyết', tone: 'olive' as const };
    return { label: 'Đang mở', tone: 'neutral' as const };
  };

  const closeCreateModal = () => {
    if (isCreating) return;
    setCreateOpen(false);
    setCreateIdempotencyKeyState(createIdempotencyKey());
  };

  const handleCreateRequest = async () => {
    if (isCreating) return;
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) {
      notify({ type: 'error', title: 'Vui lòng nhập tiêu đề yêu cầu' });
      return;
    }

    if (useMock) {
      addRequest({
        title: cleanTitle,
        description: newDesc.trim() || cleanTitle,
        request_type: newType,
        priority: newPriority,
        department_code: user.department_code || 'ENGINEERING',
        department_name: user.department_name || 'Kỹ thuật',
        requester_name: user.full_name || 'Thành viên',
        requester_code: user.login_code || '—',
      });
      setNewTitle('');
      setNewDesc('');
      setNewProjectId('');
      setCreateIdempotencyKeyState(createIdempotencyKey());
      setCreateOpen(false);
      return;
    }

    setIsCreating(true);
    try {
      const res = await businessApi.createRequest(
        {
          title: cleanTitle,
          description: newDesc.trim() || cleanTitle,
          request_type: newType,
          priority: newPriority,
          project_id: newProjectId || undefined,
          department_code: user.department_code || undefined,
        },
        createIdempotencyKeyState
      );
      const reqNum = asStr(res.request_number || res.code || res.id, 'mới');
      notify({
        type: 'success',
        title: `Đã tiếp nhận yêu cầu ${reqNum}`,
        description: `Idempotency-Key: ${createIdempotencyKeyState.slice(0, 12)}…`,
      });
      setNewTitle('');
      setNewDesc('');
      setNewProjectId('');
      setCreateIdempotencyKeyState(createIdempotencyKey());
      setCreateOpen(false);
      await refreshEnterpriseData();
    } catch (err) {
      // Keep the same Idempotency-Key so retry is safely deduplicated on backend
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setIsCreating(false);
    }
  };

  const handleAnalyze = async (requestId: string) => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    try {
      const result = await analyzeRequest(requestId);
      if (result) {
        setAnalysisByReq((prev) => ({ ...prev, [requestId]: result }));
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleProposeWorkflows = async (requestId: string) => {
    if (isProposing) return;
    setIsProposing(true);
    try {
      const result = await proposeWorkflowsForRequest(requestId);
      if (result) {
        setProposalsByReq((prev) => ({ ...prev, [requestId]: result }));
      }
    } finally {
      setIsProposing(false);
    }
  };

  const activeAnalysis = selected ? analysisByReq[selected.id] ?? null : null;
  const activeProposal = selected ? proposalsByReq[selected.id] ?? null : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="vdr-h1 text-[#20251D]">Quản lý yêu cầu</h1>
          <p className="mt-1 text-[13.5px] text-[#818779]">
            Tiếp nhận, phân loại và theo dõi tiến độ xử lý yêu cầu doanh nghiệp.
          </p>
        </div>

        {hasPermission('requests:create') ? (
          <button
            type="button"
            onClick={() => {
              setCreateIdempotencyKeyState(createIdempotencyKey());
              setCreateOpen(true);
            }}
            className="vdr-btn-primary"
          >
            <Plus className="h-4 w-4" />
            Tạo yêu cầu mới
          </button>
        ) : null}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'ALL' as const, label: `Tất cả (${requests.length})` },
            { id: 'OPEN' as const, label: 'Đang mở' },
            { id: 'IN_PROGRESS' as const, label: 'Đang xử lý' },
            { id: 'NEEDS_INFORMATION' as const, label: 'Cần làm rõ' },
            { id: 'RESOLVED' as const, label: 'Đã giải quyết' },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`vdr-focus-ring h-9 rounded-[10px] border px-3.5 text-[12.5px] font-medium transition-colors duration-fast ${
                statusFilter === pill.id
                  ? 'border-[#65734B] bg-[#65734B] text-white'
                  : 'border-[#E7E9E1] bg-white text-[#20251D] hover:bg-[#F5F6F2]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Phòng ban"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="vdr-input w-auto min-w-[150px]"
          >
            <option value="ALL">Tất cả phòng ban</option>
            {deptOptions.map((d) => (
              <option key={d.code} value={d.code}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Ưu tiên"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | RequestPriority)}
            className="vdr-input w-auto min-w-[110px]"
          >
            <option value="ALL">Ưu tiên</option>
            <option value="P1_CRITICAL">P1 — Khẩn cấp</option>
            <option value="P2_HIGH">P2 — Cao</option>
            <option value="P3_MEDIUM">P3 — Trung bình</option>
            <option value="P4_LOW">P4 — Thấp</option>
          </select>
        </div>
      </div>

      {/* 64 / 36 Split */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section className="vdr-card overflow-hidden xl:col-span-8">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[#E7E9E1] bg-[#FAFAF7] text-[11px] font-medium uppercase tracking-wider text-[#818779]">
                  <th className="w-[42%] px-5 py-3">Yêu cầu</th>
                  <th className="px-3 py-3">Phòng ban</th>
                  <th className="px-3 py-3">Ưu tiên</th>
                  <th className="px-3 py-3">Trạng thái</th>
                  <th className="px-5 py-3 text-right">Hạn SLA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E9E1] text-[13px]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-[13px] text-[#818779]">
                      Chưa có yêu cầu nào khớp bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  filtered.map((req) => {
                    const isSelected = selected?.id === req.id;
                    const sm = statusMeta(req.status, req.business_outcome);
                    return (
                      <tr
                        key={req.id}
                        onClick={() => setSelectedId(req.id)}
                        className={`cursor-pointer transition-colors duration-fast ${
                          isSelected ? 'bg-[#F2F4EC]' : 'hover:bg-[#F5F6F2]'
                        }`}
                      >
                        <td className="relative px-5 py-3.5">
                          {isSelected ? (
                            <span className="absolute bottom-0 left-0 top-0 w-[3px] bg-[#65734B]" />
                          ) : null}
                          <p className="line-clamp-2 font-medium text-[#20251D]" title={req.title}>
                            {req.title}
                          </p>
                          <p className="vdr-technical mt-0.5 text-[#818779]">
                            {req.request_number} · {TYPE_LABEL[req.request_type] ?? req.request_type}
                          </p>
                        </td>
                        <td className="px-3 py-3.5 text-[#20251D]">{req.department_name}</td>
                        <td className="px-3 py-3.5">
                          <StatusBadge
                            tone={
                              req.priority === 'P1_CRITICAL'
                                ? 'coral'
                                : req.priority === 'P2_HIGH'
                                ? 'amber'
                                : 'neutral'
                            }
                          >
                            {PRIORITY_SHORT_LABEL[req.priority]}
                          </StatusBadge>
                        </td>
                        <td className="px-3 py-3.5">
                          <StatusBadge tone={sm.tone}>{sm.label}</StatusBadge>
                        </td>
                        <td
                          className={`vdr-tnum px-5 py-3.5 text-right text-[12.5px] font-medium ${
                            req.sla_urgent ? 'text-[#A83E32]' : 'text-[#20251D]'
                          }`}
                        >
                          {req.sla_remaining}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="border-t border-[#E7E9E1] px-5 py-3 text-[12px] text-[#818779]">
            Hiển thị {filtered.length === 0 ? '0' : `1–${filtered.length}`} trên {requests.length} yêu cầu
          </div>
        </section>

        {/* Right Detail Panel */}
        <section className="vdr-card vdr-panel-slide p-5 xl:col-span-4">
          {!selected ? (
            <p className="py-10 text-center text-[13px] text-[#818779]">
              Chọn một yêu cầu để xem chi tiết.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="vdr-technical text-[#818779]">{selected.request_number}</span>
                  <StatusBadge
                    tone={statusMeta(selected.status, selected.business_outcome).tone}
                  >
                    {statusMeta(selected.status, selected.business_outcome).label}
                  </StatusBadge>
                  <StatusBadge tone={selected.priority === 'P1_CRITICAL' ? 'coral' : 'amber'}>
                    {PRIORITY_SHORT_LABEL[selected.priority]}
                  </StatusBadge>
                </div>
                <span className="vdr-tnum text-[12px] text-[#818779]">
                  {selected.sla_remaining}
                </span>
              </div>

              <h2 className="font-heading text-[17px] font-semibold leading-snug text-[#20251D]">
                {selected.title}
              </h2>

              <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] p-3.5 text-[12.5px]">
                <div>
                  <p className="text-[11px] text-[#818779]">Phòng tiếp nhận</p>
                  <p className="mt-0.5 font-medium text-[#20251D]">{selected.department_name}</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#818779]">Người gửi</p>
                  <p className="mt-0.5 font-medium text-[#20251D]">{selected.requester_name}</p>
                  <p className="vdr-technical text-[11px] text-[#818779]">
                    {selected.requester_code}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#818779]">Loại yêu cầu</p>
                  <p className="mt-0.5 font-medium text-[#20251D]">
                    {TYPE_LABEL[selected.request_type] ?? selected.request_type}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#818779]">Lượt chạy liên kết</p>
                  {selected.linked_run_id ? (
                    <button
                      type="button"
                      onClick={() => openRunDetail(selected.linked_run_id!)}
                      className="vdr-technical mt-0.5 inline-flex items-center gap-0.5 font-medium text-[#535F3D] hover:underline"
                    >
                      {selected.linked_run_id}
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  ) : (
                    <p className="mt-0.5 text-[#818779]">Chưa khởi chạy</p>
                  )}
                </div>
              </div>

              {/* Intake Security Guard Strip */}
              <div className="flex items-center gap-2 rounded-xl border border-[#D3DEC2] bg-[#F2F4EC] px-3.5 py-2.5 text-[12px] text-[#44522D]">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                Kiểm tra đầu vào đạt · Đã lọc PII tự động.
              </div>

              {/* Real AI & Orchestration Actions */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => {
                    void handleAnalyze(selected.id);
                  }}
                  className="vdr-btn-primary h-9 px-3 text-[12.5px] disabled:opacity-60"
                >
                  {isAnalyzing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Phân tích AI
                </button>
                <button
                  type="button"
                  disabled={isProposing}
                  onClick={() => {
                    void handleProposeWorkflows(selected.id);
                  }}
                  className="vdr-btn-secondary h-9 px-3 text-[12.5px] disabled:opacity-60"
                >
                  {isProposing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <GitBranch className="h-3.5 w-3.5" />
                  )}
                  Đề xuất quy trình
                </button>
              </div>

              {/* Real AI Analysis Result Panel */}
              {activeAnalysis ? (
                <div className="rounded-xl border border-[#DFD8F3] bg-[#F6F4FC] p-3.5 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#5E4B99]">
                      <Sparkles className="h-3.5 w-3.5" />
                      Kết quả phân tích AI (9 Agents)
                    </span>
                    <StatusBadge tone="violet">Live</StatusBadge>
                  </div>
                  {asStr(activeAnalysis.summary || activeAnalysis.recommendation) ? (
                    <p className="mt-2 leading-relaxed text-[#20251D]">
                      {asStr(activeAnalysis.summary || activeAnalysis.recommendation)}
                    </p>
                  ) : null}
                  <pre className="vdr-technical mt-2 max-h-40 overflow-auto rounded-lg bg-white/80 p-2 text-[11px] text-[#5F655A]">
                    {JSON.stringify(activeAnalysis, null, 2)}
                  </pre>
                </div>
              ) : null}

              {/* Real Workflow Proposal Result Panel */}
              {activeProposal ? (
                <div className="rounded-xl border border-[#D3DEC2] bg-[#F2F4EC] p-3.5 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#44522D]">
                      <GitBranch className="h-3.5 w-3.5" />
                      Đề xuất Workflow từ AI
                    </span>
                    <button
                      type="button"
                      onClick={() => setEnterpriseRoute('builder')}
                      className="text-[11.5px] font-medium text-[#535F3D] hover:underline"
                    >
                      Mở Builder
                    </button>
                  </div>
                  <pre className="vdr-technical mt-2 max-h-40 overflow-auto rounded-lg bg-white/80 p-2 text-[11px] text-[#5F655A]">
                    {JSON.stringify(activeProposal, null, 2)}
                  </pre>
                </div>
              ) : null}

              {/* Tabs: Messages vs Verification */}
              <div className="border-t border-[#E7E9E1] pt-3">
                <div className="flex gap-4 border-b border-[#E7E9E1] text-[12.5px]">
                  <button
                    type="button"
                    onClick={() => setDetailTab('messages')}
                    className={`pb-2 font-medium transition-colors duration-fast ${
                      detailTab === 'messages'
                        ? 'border-b-2 border-[#65734B] text-[#20251D]'
                        : 'text-[#818779]'
                    }`}
                  >
                    Trao đổi ({selected.messages.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('verification')}
                    className={`pb-2 font-medium transition-colors duration-fast ${
                      detailTab === 'verification'
                        ? 'border-b-2 border-[#65734B] text-[#20251D]'
                        : 'text-[#818779]'
                    }`}
                  >
                    Kết quả xác minh
                  </button>
                </div>

                {detailTab === 'messages' ? (
                  <div className="mt-3 space-y-2.5">
                    {selected.messages.length === 0 ? (
                      <p className="py-4 text-center text-[12px] text-[#818779]">
                        Chưa có trao đổi nào.
                      </p>
                    ) : (
                      selected.messages.map((m) => (
                        <div
                          key={m.id}
                          className="rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11.5px] font-medium text-[#20251D]">
                              {m.author} · {m.time}
                            </span>
                            <StatusBadge
                              tone={m.visibility === 'CUSTOMER_VISIBLE' ? 'olive' : 'neutral'}
                            >
                              {m.visibility === 'CUSTOMER_VISIBLE'
                                ? 'Hiển thị khách hàng'
                                : 'Chỉ nội bộ'}
                            </StatusBadge>
                          </div>
                          <p className="mt-1 text-[12.5px] text-[#5F655A]">{m.body}</p>
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <div className="mt-3 rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] p-3.5 text-[12.5px]">
                    <p className="text-[#818779]">Kết quả xác minh nghiệp vụ</p>
                    <p className="mt-1 font-mono font-medium text-[#20251D]">
                      {selected.business_outcome}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Create Request Modal (with stable Idempotency-Key & submit lock) */}
      <ConfirmDialog
        open={createOpen}
        title="Tạo yêu cầu doanh nghiệp mới"
        description={`Hệ thống đính kèm Idempotency-Key ổn định (${createIdempotencyKeyState.slice(0, 12)}…) và lọc PII ở cổng tiếp nhận.`}
        confirmLabel={isCreating ? 'Đang gửi...' : 'Gửi yêu cầu'}
        loading={isCreating}
        onCancel={closeCreateModal}
        onConfirm={() => {
          void handleCreateRequest();
        }}
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
              Tiêu đề yêu cầu
            </label>
            <input
              value={newTitle}
              disabled={isCreating}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Ví dụ: Cập nhật hạn mức kết nối cổng thanh toán"
              className="vdr-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Loại</label>
              <select
                value={newType}
                disabled={isCreating}
                onChange={(e) => setNewType(e.target.value as RequestType)}
                className="vdr-input"
              >
                <option value="CHANGE">Thay đổi</option>
                <option value="INCIDENT">Sự cố</option>
                <option value="SERVICE_REQUEST">Dịch vụ</option>
                <option value="ONBOARDING">Tiếp nhận mới</option>
                <option value="INTERNAL_TASK">Nội bộ</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Ưu tiên</label>
              <select
                value={newPriority}
                disabled={isCreating}
                onChange={(e) => setNewPriority(e.target.value as RequestPriority)}
                className="vdr-input"
              >
                <option value="P1_CRITICAL">P1 — Khẩn cấp</option>
                <option value="P2_HIGH">P2 — Cao</option>
                <option value="P3_MEDIUM">P3 — Trung bình</option>
                <option value="P4_LOW">P4 — Thấp</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
              Dự án khách hàng liên kết (project_id · tùy chọn)
            </label>
            <select
              value={newProjectId}
              disabled={isCreating}
              onChange={(e) => setNewProjectId(e.target.value)}
              className="vdr-input"
            >
              <option value="">Không gắn dự án khách hàng (Nội bộ)</option>
              {useMock ? (
                <>
                  <option value="prj-acme-01">PRJ-ACME-01 — Cổng thanh toán Acme</option>
                  <option value="prj-acme-02">PRJ-ACME-02 — Cổng Đối soát Tự động Acme</option>
                </>
              ) : (
                liveProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Mô tả</label>
            <textarea
              rows={3}
              value={newDesc}
              disabled={isCreating}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Mô tả ngữ cảnh và mục tiêu xử lý..."
              className="w-full rounded-[10px] border border-[#E7E9E1] bg-white p-3 text-[13px] text-[#20251D] focus:border-[#65734B] focus:outline-none disabled:opacity-60"
            />
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
};
