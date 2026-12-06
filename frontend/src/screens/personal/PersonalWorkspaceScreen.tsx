import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  GitBranch,
  Info,
  Loader2,
  PlayCircle,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { resendEmailVerification } from '../../api/auth';
import { API_CONFIG, apiRequest, getErrorUserMessage } from '../../api/client';
import { personalApi } from '../../api/personal';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ConfirmDialog, KpiMetricCard, LuminousAiOrb } from '../../components/motion';
import { StatusBadge } from '../../components/shell/StatusBadge';
import {
  AiProgressStepper,
  VisualPipelineCanvas,
  type VisualStepNode,
} from '../../components/automation/VisualPipelineCanvas';
import {
  humanizePriority,
  humanizeRequestType,
  humanizeRiskLevel,
  sanitizeAnalysisSummary,
} from '../../lib/humanize';
import type { PersonalMemoryItem } from '../../types/backend';

function downloadJsonFile(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function asRec(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

export const PersonalWorkspaceScreen: React.FC = () => {
  const navigate = useNavigate();
  const {
    user,
    personalEmailVerified,
    verifyPersonalEmail,
    personalRequests,
    personalApprovals,
    decidePersonalApproval,
    notify,
  } = useWorkspace();

  const [quickPrompt, setQuickPrompt] = useState('');
  const [isAutomating, setIsAutomating] = useState(false);
  const [quickResult, setQuickResult] = useState<{
    requestId: string;
    title: string;
    summary: string;
    requestType: string;
    priority: string;
    riskLabel: string;
    confidencePct: number;
    nodes: VisualStepNode[];
    runStarted: boolean;
  } | null>(null);

  const [memoryQuery, setMemoryQuery] = useState('');
  const [memoryHits, setMemoryHits] = useState<PersonalMemoryItem[]>([]);
  const [hasSearchedMemory, setHasSearchedMemory] = useState(false);
  const [liveStats, setLiveStats] = useState({
    requestsTotal: 0,
    openTasksCount: 0,
    runsCount: 0,
  });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePhrase, setDeletePhrase] = useState('');

  const pendingPersonal = personalApprovals.find((a) => a.status === 'PENDING');
  const useMock = API_CONFIG.useMockData;

  useEffect(() => {
    if (useMock || !personalEmailVerified) return;
    let active = true;
    Promise.allSettled([
      personalApi.listRequests(),
      personalApi.listTasks(),
      personalApi.listRuns(),
    ]).then(([reqRes, taskRes, runRes]) => {
      if (!active) return;
      const reqItems =
        reqRes.status === 'fulfilled' && Array.isArray(reqRes.value.items)
          ? reqRes.value.items
          : [];
      const taskItems =
        taskRes.status === 'fulfilled' && Array.isArray(taskRes.value.items)
          ? taskRes.value.items
          : [];
      const runItems =
        runRes.status === 'fulfilled' && Array.isArray(runRes.value.items)
          ? runRes.value.items
          : [];

      const openTasksCount = taskItems.filter((item) => {
        const status = String(asRec(item).status ?? '');
        return status !== 'COMPLETED' && status !== 'CANCELLED';
      }).length;

      setLiveStats({
        requestsTotal: reqItems.length,
        openTasksCount,
        runsCount: runItems.length,
      });
    });
    return () => {
      active = false;
    };
  }, [useMock, personalEmailVerified]);

  const handleQuickAutomate = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = quickPrompt.trim();
    if (text.length < 5) {
      notify({
        type: 'warning',
        title: 'Vui lòng mô tả công việc rõ hơn (tối thiểu 5 ký tự)',
      });
      return;
    }
    if (!personalEmailVerified) {
      notify({
        type: 'warning',
        title: 'Hãy xác minh email để sử dụng trợ lý AI tự động hóa',
      });
      return;
    }

    setIsAutomating(true);
    try {
      const title = text.length > 72 ? `${text.slice(0, 72)}…` : text;
      if (useMock) {
        setQuickResult({
          requestId: `mock-${Date.now()}`,
          title,
          summary: 'Trợ lý AI đã phân tích nhu cầu và chuẩn bị sẵn quy trình tự động hóa an toàn.',
          requestType: 'Yêu cầu dịch vụ',
          priority: 'Trung bình',
          riskLabel: 'An toàn · Rủi ro thấp',
          confidencePct: 92,
          nodes: [
            { type: 'TRIGGER' },
            { type: 'AI_ANALYSIS' },
            { type: 'HUMAN_TASK' },
            { type: 'VERIFICATION' },
            { type: 'END' },
          ],
          runStarted: false,
        });
        setQuickPrompt('');
        return;
      }

      const created = await personalApi.createRequest({ title, description: text });
      const reqId = String(created.id ?? '');
      const [analysis, proposal] = await Promise.all([
        personalApi.analyzeRequest(reqId),
        personalApi.proposeWorkflow({ request_id: reqId, goal: text }),
      ]);

      const structured = asRec(analysis.structured_output);
      const graph = asRec(proposal.proposed_graph);
      const rawNodes = Array.isArray(graph.nodes) ? (graph.nodes as VisualStepNode[]) : [];
      const riskInfo = humanizeRiskLevel(structured.risk_level);

      setQuickResult({
        requestId: reqId,
        title,
        summary: sanitizeAnalysisSummary(analysis.decision_summary, structured),
        requestType: humanizeRequestType(structured.recommended_request_type),
        priority: humanizePriority(structured.recommended_priority),
        riskLabel: riskInfo.label,
        confidencePct: Math.round(Number(analysis.confidence_score ?? 0.9) * 100),
        nodes: rawNodes,
        runStarted: false,
      });
      setLiveStats((prev) => ({ ...prev, requestsTotal: prev.requestsTotal + 1 }));
      setQuickPrompt('');
      notify({
        type: 'success',
        title: 'Trợ lý AI đã hoàn tất phân tích và dựng sơ đồ quy trình',
      });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setIsAutomating(false);
    }
  };

  const handleRunQuickWorkflow = async () => {
    if (!quickResult) return;
    setIsAutomating(true);
    try {
      if (!useMock) {
        const proposal = await personalApi.proposeWorkflow({
          request_id: quickResult.requestId,
          goal: quickResult.title,
        });
        const wf = await apiRequest<Record<string, unknown>>('/personal/workflows', {
          method: 'POST',
          body: {
            code: `auto-flow-${Date.now()}`,
            name: `Quy trình: ${quickResult.title.slice(0, 48)}`,
            description: quickResult.summary,
            request_type: 'SERVICE_REQUEST',
            graph: proposal.proposed_graph,
          },
        });
        const versions = Array.isArray(wf.versions) ? wf.versions : [];
        const verId = String(asRec(versions[0]).id ?? '');
        await personalApi.publishWorkflowVersion(String(wf.id), verId);
        await personalApi.startRun({
          request_id: quickResult.requestId,
          workflow_version_id: verId,
        });
        setLiveStats((prev) => ({ ...prev, runsCount: prev.runsCount + 1 }));
      }
      setQuickResult((prev) => (prev ? { ...prev, runStarted: true } : null));
      notify({
        type: 'success',
        title: 'Đã kích hoạt và bắt đầu chạy quy trình tự động',
      });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setIsAutomating(false);
    }
  };

  const handleMemorySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = memoryQuery.trim();
    if (!trimmed) return;
    if (useMock) {
      notify({ type: 'info', title: `Đã tìm kiếm ghi nhớ cho "${trimmed}"` });
      return;
    }
    try {
      const res = await personalApi.searchMemory(trimmed);
      const items = Array.isArray(res.items) ? (res.items as PersonalMemoryItem[]) : [];
      setMemoryHits(items);
      setHasSearchedMemory(true);
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  const handleExportData = async () => {
    if (useMock) {
      notify({ type: 'success', title: 'Đã chuẩn bị bản sao lưu dữ liệu cá nhân' });
      return;
    }
    try {
      const data = await personalApi.exportPrivacyData();
      downloadJsonFile('du-lieu-ca-nhan-vadiras.json', data);
      notify({ type: 'success', title: 'Đã tải xuống bản sao lưu dữ liệu cá nhân' });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  const handleDeleteConfirm = async () => {
    if (deletePhrase.trim() !== 'DELETE') {
      notify({ type: 'error', title: 'Vui lòng nhập chính xác chữ DELETE để xác nhận' });
      return;
    }
    if (useMock) {
      notify({ type: 'warning', title: 'Đã tiếp nhận yêu cầu đóng không gian cá nhân' });
      setDeletePhrase('');
      setDeleteOpen(false);
      return;
    }
    try {
      await personalApi.requestWorkspaceDeletion('DELETE');
      notify({
        type: 'warning',
        title: 'Đã tiếp nhận yêu cầu đóng không gian cá nhân',
        description: 'Dữ liệu sẽ được lưu trữ an toàn 30 ngày trước khi xóa vĩnh viễn.',
      });
      setDeletePhrase('');
      setDeleteOpen(false);
      navigate('/login', { replace: true });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  const displayName = useMock ? 'Minh Anh' : user.full_name || 'Bạn';

  return (
    <div className="space-y-6">
      {!personalEmailVerified ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F0D9B5] bg-[#FCF4E6] px-4 py-3 text-[13px] text-[#20251D]">
          <div className="flex items-center gap-2.5">
            <Info className="h-4 w-4 shrink-0 text-[#9A631A]" />
            <span>
              Vui lòng xác minh địa chỉ email để mở khóa toàn bộ tính năng Trợ lý AI và quy trình tự động.
            </span>
          </div>
          <div className="flex items-center gap-2">
            {useMock ? (
              <button
                type="button"
                onClick={verifyPersonalEmail}
                className="vdr-btn-secondary h-8 px-3 text-[12px]"
              >
                Xác minh nhanh
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await resendEmailVerification();
                      notify({ type: 'success', title: 'Đã gửi lại liên kết xác minh vào email của bạn' });
                    } catch (err) {
                      const parsed = getErrorUserMessage(err);
                      notify({ type: 'error', title: parsed.title, description: parsed.description });
                    }
                  }}
                  className="vdr-btn-secondary h-8 px-3 text-[12px]"
                >
                  Gửi lại email xác minh
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/verify-email')}
                  className="vdr-btn-primary h-8 px-3 text-[12px]"
                >
                  Xác minh ngay
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}

      {/* Header + AI Command Launcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-3.5">
          <LuminousAiOrb size="lg" />
          <div>
            <h1 className="vdr-h1 text-[#20251D]">Xin chào, {displayName}</h1>
            <p className="mt-1 text-[13.5px] text-[#818779]">
              Không gian AI cá nhân hóa — giao việc bằng ngôn ngữ tự nhiên, quy trình tự động vận hành.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!personalEmailVerified}
            onClick={() => navigate('/personal/automation')}
            className="vdr-btn-secondary"
          >
            <GitBranch className="h-4 w-4 text-[#596A40]" />
            Quy trình tự động
          </button>
          <button
            type="button"
            disabled={!personalEmailVerified}
            onClick={() => navigate('/personal/work')}
            className="vdr-btn-primary"
          >
            Không gian Yêu cầu & Kanban
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Centerpiece: AI Automation Launcher */}
      <section className="vdr-card p-5 sm:p-6">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#4C5C32]">
          <Sparkles className="h-4 w-4 text-[#664FA6]" />
          Trợ lý AI Dựng Quy trình Tự động
        </div>
        <p className="mt-1 text-[13px] text-[#5F655A]">
          Mô tả công việc bạn muốn tự động hóa — AI sẽ phân loại, đề xuất từng bước xử lý và sẵn sàng thực thi chỉ với một chạm.
        </p>

        <form onSubmit={(e) => void handleQuickAutomate(e)} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            value={quickPrompt}
            disabled={!personalEmailVerified || isAutomating}
            onChange={(e) => setQuickPrompt(e.target.value)}
            placeholder="Ví dụ: Tổng hợp ghi chú họp tuần này, phân loại công việc ưu tiên và tạo nhắc việc tự động..."
            className="vdr-input h-11 flex-1"
          />
          <button
            type="submit"
            disabled={!personalEmailVerified || isAutomating}
            className="vdr-btn-primary h-11 shrink-0 px-5"
          >
            {isAutomating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {isAutomating ? 'AI đang thiết kế…' : 'Bắt đầu tự động hóa với AI'}
          </button>
        </form>

        {quickResult ? (
          <div className="mt-5 space-y-4 border-t border-[#E7E9E1] pt-5">
            <AiProgressStepper currentStage={quickResult.runStarted ? 4 : 3} />

            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone="violet">{quickResult.requestType}</StatusBadge>
                  <StatusBadge tone="amber">{quickResult.priority}</StatusBadge>
                  <StatusBadge tone="teal">{quickResult.riskLabel}</StatusBadge>
                  <span className="text-[12px] font-medium text-[#5F655A]">
                    Độ tin cậy AI: {quickResult.confidencePct}%
                  </span>
                </div>
                <p className="text-[13.5px] leading-relaxed text-[#20251D]">{quickResult.summary}</p>
              </div>

              <div className="flex items-center gap-2">
                {!quickResult.runStarted ? (
                  <button
                    type="button"
                    disabled={isAutomating}
                    onClick={() => void handleRunQuickWorkflow()}
                    className="vdr-btn-primary h-9 px-4 text-[12.5px]"
                  >
                    <PlayCircle className="h-4 w-4" />
                    Chạy quy trình này ngay
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate('/personal/automation')}
                    className="vdr-btn-secondary h-9 px-4 text-[12.5px]"
                  >
                    Xem tiến độ thực thi
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="pt-1">
              <p className="mb-2 text-[12px] font-medium text-[#818779]">
                Luồng xử lý AI đề xuất ({quickResult.nodes.length} bước):
              </p>
              <VisualPipelineCanvas
                nodes={quickResult.nodes}
                activeStepIndex={quickResult.runStarted ? 1 : 0}
              />
            </div>
          </div>
        ) : null}
      </section>

      {/* 4 Clean KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiMetricCard
          staggerIndex={0}
          label="Yêu cầu đã tiếp nhận"
          value={useMock ? 12 : Math.max(liveStats.requestsTotal, personalRequests.length)}
          subtitle="Phân loại tự động bằng AI"
          icon={<FileText className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        />
        <KpiMetricCard
          staggerIndex={1}
          label="Công việc đang mở"
          value={useMock ? 4 : liveStats.openTasksCount}
          subtitle="Theo dõi trên bảng Kanban"
          icon={<CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        />
        <KpiMetricCard
          staggerIndex={2}
          label="Quy trình đã kích hoạt"
          value={useMock ? 9 : liveStats.runsCount}
          subtitle="Vận hành tự động an toàn"
          icon={<PlayCircle className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        />
        <KpiMetricCard
          staggerIndex={3}
          label="Chờ bạn xác nhận"
          value={pendingPersonal ? 1 : 0}
          tone={pendingPersonal ? 'warning' : 'default'}
          subtitle="Bước kiểm duyệt an toàn"
          icon={<ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        />
      </div>

      {/* Bottom Split */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section className="vdr-card flex flex-col justify-between p-5 sm:p-6 xl:col-span-7">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="vdr-h2 text-[#20251D]">Yêu cầu gần đây</h2>
              <button
                type="button"
                onClick={() => navigate('/personal/work')}
                className="text-[12.5px] font-medium text-[#535F3D] hover:underline"
              >
                Xem toàn bộ
              </button>
            </div>
            <div className="mt-4 divide-y divide-[#E7E9E1]">
              {personalRequests.length === 0 ? (
                <p className="py-4 text-[13px] text-[#818779]">
                  Chưa có yêu cầu nào. Hãy mô tả công việc ở khung AI phía trên để bắt đầu.
                </p>
              ) : null}
              {personalRequests.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#20251D]">{item.title}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge tone={item.status_tone}>{item.status_label}</StatusBadge>
                    <button
                      type="button"
                      disabled={!personalEmailVerified}
                      onClick={() => navigate('/personal/work')}
                      className="text-[12.5px] font-medium text-[#535F3D] hover:underline disabled:opacity-45"
                    >
                      Mở chi tiết
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 border-t border-[#E7E9E1] pt-3 text-[12px] text-[#5A6644]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            Mọi dữ liệu và quy trình cá nhân được bảo vệ riêng tư, tách biệt khỏi các tổ chức khác.
          </div>
        </section>

        <div className="space-y-4 xl:col-span-5">
          <section className="vdr-card p-5">
            <h2 className="vdr-h2 text-[#20251D]">
              Xác nhận an toàn · {pendingPersonal ? 1 : 0}
            </h2>

            {!pendingPersonal ? (
              <p className="mt-2.5 text-[13px] text-[#818779]">
                Hiện chưa có bước nào cần bạn phê duyệt thủ công.
              </p>
            ) : (
              <div className="mt-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-[#818779]">Yêu cầu xác nhận</span>
                  <StatusBadge tone="amber">{pendingPersonal.risk_label}</StatusBadge>
                </div>
                <p className="font-heading text-[15px] font-semibold text-[#20251D]">
                  {pendingPersonal.title}
                </p>
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => decidePersonalApproval(pendingPersonal.id, 'REJECTED')}
                    className="vdr-btn-secondary"
                  >
                    Từ chối
                  </button>
                  <button
                    type="button"
                    onClick={() => decidePersonalApproval(pendingPersonal.id, 'APPROVED')}
                    className="vdr-btn-primary"
                  >
                    Xác nhận
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="vdr-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="vdr-h2 text-[#20251D]">Tra cứu ghi nhớ cá nhân</h2>
              <span className="text-[12px] text-[#818779]">
                {hasSearchedMemory ? `${memoryHits.length} kết quả` : 'Tìm nhanh'}
              </span>
            </div>
            <form onSubmit={(e) => void handleMemorySearch(e)} className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#818779]" />
              <input
                value={memoryQuery}
                onChange={(e) => setMemoryQuery(e.target.value)}
                placeholder="Nhập từ khóa để tìm lại ghi chú..."
                className="vdr-input pl-8"
              />
            </form>
            {hasSearchedMemory ? (
              <div className="mt-3 divide-y divide-[#E7E9E1]">
                {memoryHits.length === 0 ? (
                  <p className="py-2 text-[12.5px] text-[#818779]">
                    Không tìm thấy ghi nhớ phù hợp.
                  </p>
                ) : (
                  memoryHits.slice(0, 3).map((hit) => (
                    <div key={hit.id} className="py-2 text-[12.5px]">
                      <p className="font-medium text-[#20251D]">{hit.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-[#5F655A]">{hit.content}</p>
                    </div>
                  ))
                )}
              </div>
            ) : null}
          </section>
        </div>
      </div>

      {/* Privacy & Data Control Strip */}
      <section className="vdr-card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF2E6] text-[#596A40]">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[13.5px] font-semibold text-[#20251D]">
              Quyền riêng tư & Kiểm soát dữ liệu
            </p>
            <p className="text-[12px] text-[#818779]">
              Toàn bộ dữ liệu cá nhân được cô lập tuyệt đối và thuộc quyền sở hữu của riêng bạn.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void handleExportData()} className="vdr-btn-secondary">
            <Download className="h-4 w-4" />
            Tải bản sao lưu dữ liệu
          </button>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="text-[12.5px] font-medium text-[#A83E32] hover:underline"
          >
            Đóng không gian cá nhân
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={deleteOpen}
        title="Yêu cầu đóng không gian cá nhân?"
        description='Dữ liệu sẽ được lưu trữ an toàn trong 30 ngày trước khi xóa vĩnh viễn. Các dự án khách hàng hoặc tài khoản doanh nghiệp (nếu có) không bị ảnh hưởng. Nhập chữ "DELETE" để xác nhận.'
        confirmLabel="Xác nhận đóng"
        tone="danger"
        onCancel={() => {
          setDeleteOpen(false);
          setDeletePhrase('');
        }}
        onConfirm={() => void handleDeleteConfirm()}
      >
        <input
          value={deletePhrase}
          onChange={(e) => setDeletePhrase(e.target.value)}
          placeholder='Nhập "DELETE" để xác nhận'
          className="vdr-input font-mono"
        />
      </ConfirmDialog>
    </div>
  );
};
