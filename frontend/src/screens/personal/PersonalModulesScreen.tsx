import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  FileText,
  GitBranch,
  History,
  Lock,
  LogOut,
  Pause,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { logoutAllPersonalDevices } from '../../api/auth';
import { API_CONFIG, apiRequest, getErrorUserMessage } from '../../api/client';
import { personalApi } from '../../api/personal';
import { BentoGrid, PanelCard } from '../../components/bento';
import { ConfirmDialog } from '../../components/motion';
import { StatusBadge } from '../../components/shell/StatusBadge';
import { useWorkspace } from '../../context/WorkspaceContext';
import type {
  PersonalHistoryItem,
  PersonalMemoryItem,
  PersonalTaskItem,
} from '../../types/backend';

const SAFE_11_NODES = [
  'TRIGGER',
  'CONDITION',
  'END',
  'CLASSIFY',
  'AI_ANALYSIS',
  'AGENT_TASK',
  'HUMAN_TASK',
  'APPROVAL',
  'NOTIFICATION',
  'WAIT_EVENT',
  'VERIFICATION',
];

const INITIAL_PERSONAL_TASKS: PersonalTaskItem[] = [
  {
    id: 'ptsk-1',
    code: 'PTSK-001',
    title: 'Rà soát bản nháp kế hoạch tuần',
    status: 'OPEN',
    due_label: 'Hôm nay 18:00',
  },
  {
    id: 'ptsk-2',
    code: 'PTSK-002',
    title: 'Đối chiếu danh sách tài liệu đọc',
    status: 'CLAIMED',
    due_label: 'Ngày mai',
  },
];

const INITIAL_PERSONAL_MEMORIES: PersonalMemoryItem[] = [
  {
    id: 'pmem-1',
    title: 'Mẫu báo cáo tiến độ tuần cá nhân',
    content: 'Tóm tắt 3 mục tiêu hoàn thành, 2 vướng mắc và ưu tiên tuần tiếp theo.',
    memory_class: 'KNOWLEDGE_MEMORY',
    created_at: '01/12/2026',
  },
  {
    id: 'pmem-2',
    title: 'Danh sách nguồn tài liệu nghiên cứu AI',
    content: 'Tổng hợp tài liệu Temporal, pgvector và bảo mật 7 yếu tố.',
    memory_class: 'REQUEST_MEMORY',
    created_at: '02/12/2026',
  },
];

const INITIAL_PERSONAL_HISTORY: PersonalHistoryItem[] = [
  {
    id: 'phis-1',
    occurred_at: '03/12/2026 14:10',
    action: 'personal:request_created',
    summary: 'Tạo yêu cầu cá nhân PER-REQ-012',
  },
  {
    id: 'phis-2',
    occurred_at: '03/12/2026 11:05',
    action: 'personal:workflow_run_completed',
    summary: 'Hoàn tất lượt chạy cá nhân PER-RUN-009 (11 bước an toàn)',
  },
];

function triggerJsonDownload(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 1. Personal Work Screen (`/personal/work`) — Tabs: Yêu cầu cá nhân | Tác vụ
 */
export const PersonalWorkScreen: React.FC = () => {
  const { personalEmailVerified, personalRequests, notify } = useWorkspace();
  const [tab, setTab] = useState<'requests' | 'tasks'>('requests');
  const [requests, setRequests] = useState(personalRequests);
  const [tasks, setTasks] = useState<PersonalTaskItem[]>(() =>
    API_CONFIG.useMockData ? INITIAL_PERSONAL_TASKS : []
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [reqTitle, setReqTitle] = useState('');
  const [reqDesc, setReqDesc] = useState('');

  const handleCreateRequest = async () => {
    if (reqTitle.trim().length < 2) return;
    try {
      if (!API_CONFIG.useMockData) {
        await personalApi.createRequest({
          title: reqTitle.trim(),
          description: reqDesc.trim() || reqTitle.trim(),
        });
      }
      setRequests((prev) => [
        {
          id: `preq-${Date.now()}`,
          code: `PER-REQ-${String(prev.length + 13).padStart(3, '0')}`,
          title: reqTitle.trim(),
          status_label: 'Đang mở',
          status_tone: 'olive',
          action_label: 'Mở chi tiết',
        },
        ...prev,
      ]);
      notify({ type: 'success', title: 'Đã tạo yêu cầu cá nhân mới (có Idempotency-Key)' });
      setReqTitle('');
      setReqDesc('');
      setCreateOpen(false);
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  const handleTaskAction = async (
    task: PersonalTaskItem,
    action: 'claim' | 'complete' | 'block'
  ) => {
    try {
      if (!API_CONFIG.useMockData) {
        if (action === 'claim') await personalApi.claimTask(task.id);
        else if (action === 'complete')
          await personalApi.completeTask(task.id, {
            completion_note: 'Đã hoàn thành tác vụ cá nhân',
            evidence: {},
          });
        else await personalApi.blockTask(task.id, { blocked_reason: 'Tạm hoãn để bổ sung thông tin' });
      }
      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id
            ? {
                ...t,
                status:
                  action === 'claim' ? 'CLAIMED' : action === 'complete' ? 'COMPLETED' : 'BLOCKED',
              }
            : t
        )
      );
      notify({ type: 'success', title: `Đã cập nhật tác vụ ${task.code}` });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="vdr-h1 text-[#20251D]">Công việc cá nhân</h1>
          <p className="mt-1 text-[13px] text-[#818779]">
            Quản lý yêu cầu cá nhân, phân tích AI riêng tư và tác vụ cần thực hiện.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E7E9E1] bg-[#F0F2EA] p-1 text-[12.5px]">
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                tab === 'requests' ? 'bg-white text-[#20251D] shadow-card' : 'text-[#5F655A]'
              }`}
            >
              Yêu cầu ({requests.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('tasks')}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                tab === 'tasks' ? 'bg-white text-[#20251D] shadow-card' : 'text-[#5F655A]'
              }`}
            >
              Tác vụ ({tasks.length})
            </button>
          </div>

          <button
            type="button"
            disabled={!personalEmailVerified}
            onClick={() => setCreateOpen(true)}
            className="vdr-btn-primary"
          >
            <Plus className="h-4 w-4" />
            Tạo yêu cầu
          </button>
        </div>
      </div>

      {tab === 'requests' ? (
        <PanelCard title="Danh sách yêu cầu cá nhân" icon={<FileText className="h-4 w-4" />} accent="blue">
          <div className="space-y-2.5">
            {requests.length === 0 ? (
              <p className="text-[13px] text-[#818779]">
                {API_CONFIG.useMockData ? 'Chưa có yêu cầu cá nhân.' : 'Chưa có dữ liệu yêu cầu cá nhân Live.'}
              </p>
            ) : null}
            {requests.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-3.5"
              >
                <div>
                  <p className="font-medium text-[#20251D]">{r.title}</p>
                  <p className="vdr-technical mt-0.5 text-[#818779]">{r.code}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={r.status_tone}>{r.status_label}</StatusBadge>
                  <button
                    type="button"
                    disabled={!personalEmailVerified}
                    onClick={async () => {
                      try {
                        if (!API_CONFIG.useMockData) await personalApi.analyzeRequest(r.id);
                        notify({ type: 'success', title: `Đã chạy phân tích AI cho ${r.code}` });
                      } catch (err) {
                        const parsed = getErrorUserMessage(err);
                        notify({ type: 'error', title: parsed.title, description: parsed.description });
                      }
                    }}
                    className="vdr-btn-secondary h-8 px-2.5 text-[12px]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#8B78C5]" />
                    Phân tích AI
                  </button>
                  <button
                    type="button"
                    disabled={!personalEmailVerified}
                    onClick={async () => {
                      try {
                        if (!API_CONFIG.useMockData)
                          await personalApi.proposeWorkflow({ request_id: r.id });
                        notify({
                          type: 'info',
                          title: `Đã đề xuất quy trình 11 bước cho ${r.code}`,
                        });
                      } catch (err) {
                        const parsed = getErrorUserMessage(err);
                        notify({ type: 'error', title: parsed.title, description: parsed.description });
                      }
                    }}
                    className="vdr-btn-secondary h-8 px-2.5 text-[12px]"
                  >
                    <GitBranch className="h-3.5 w-3.5 text-[#65734B]" />
                    Đề xuất quy trình
                  </button>
                </div>
              </div>
            ))}
          </div>
        </PanelCard>
      ) : (
        <PanelCard title="Tác vụ cá nhân" icon={<CheckCircle2 className="h-4 w-4" />} accent="teal">
          <div className="space-y-2.5">
            {tasks.length === 0 ? (
              <p className="text-[13px] text-[#818779]">
                {API_CONFIG.useMockData ? 'Không có tác vụ cá nhân khớp bộ lọc.' : 'Chưa có dữ liệu tác vụ cá nhân Live.'}
              </p>
            ) : null}
            {tasks.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-3.5"
              >
                <div>
                  <p className="font-medium text-[#20251D]">{t.title}</p>
                  <p className="vdr-technical mt-0.5 text-[#818779]">
                    {t.code} · Hạn: {t.due_label}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    tone={
                      t.status === 'COMPLETED'
                        ? 'teal'
                        : t.status === 'BLOCKED'
                        ? 'coral'
                        : 'amber'
                    }
                  >
                    {t.status}
                  </StatusBadge>
                  {t.status === 'OPEN' ? (
                    <button
                      type="button"
                      disabled={!personalEmailVerified}
                      onClick={() => handleTaskAction(t, 'claim')}
                      className="vdr-btn-secondary h-8 px-2.5 text-[12px]"
                    >
                      Nhận việc
                    </button>
                  ) : null}
                  {t.status !== 'COMPLETED' ? (
                    <>
                      <button
                        type="button"
                        disabled={!personalEmailVerified}
                        onClick={() => handleTaskAction(t, 'complete')}
                        className="vdr-btn-primary h-8 px-2.5 text-[12px]"
                      >
                        Hoàn tất
                      </button>
                      <button
                        type="button"
                        disabled={!personalEmailVerified}
                        onClick={() => handleTaskAction(t, 'block')}
                        className="vdr-btn-danger-outline h-8 px-2.5 text-[12px]"
                      >
                        Vướng mắc
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </PanelCard>
      )}

      <ConfirmDialog
        open={createOpen}
        title="Tạo yêu cầu cá nhân mới"
        description="Gửi yêu cầu trong Personal Workspace cô lập kèm Idempotency-Key."
        confirmLabel="Tạo yêu cầu"
        onCancel={() => setCreateOpen(false)}
        onConfirm={handleCreateRequest}
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Tiêu đề *</label>
            <input
              value={reqTitle}
              onChange={(e) => setReqTitle(e.target.value)}
              placeholder="Ví dụ: Tổng hợp ghi chú họp tuần này"
              className="vdr-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Mô tả</label>
            <textarea
              rows={3}
              value={reqDesc}
              onChange={(e) => setReqDesc(e.target.value)}
              className="w-full rounded-[10px] border border-[#E7E9E1] bg-white p-2.5 text-[13px] focus:border-[#65734B] focus:outline-none"
            />
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
};

/**
 * 2. Personal Automation Screen (`/personal/automation`) — Tabs: Quy trình (11 bước) | Lượt chạy
 */
export const PersonalAutomationScreen: React.FC = () => {
  const { personalEmailVerified, notify } = useWorkspace();
  const [tab, setTab] = useState<'workflows' | 'runs'>('workflows');
  const [runStatus, setRunStatus] = useState<'RUNNING' | 'PAUSED' | 'CANCELLED'>('RUNNING');
  const [isCreatingWorkflow, setIsCreatingWorkflow] = useState(false);
  const [createdWorkflow, setCreatedWorkflow] = useState<{ code: string; name: string } | null>(null);

  const handleCreateWorkflow = async () => {
    if (!personalEmailVerified || API_CONFIG.useMockData) return;
    setIsCreatingWorkflow(true);
    try {
      const requestResponse = await personalApi.listRequests();
      const requestValue = requestResponse.items?.find(
        (item) => typeof item === 'object' && item !== null && 'id' in item
      );
      const request = requestValue as Record<string, unknown> | undefined;
      if (!request || typeof request.id !== 'string') {
        throw new Error('Cần có một Request cá nhân trước khi tạo Workflow.');
      }

      const proposal = await personalApi.proposeWorkflow({
        request_id: request.id,
        goal: 'Tạo quy trình an toàn để xử lý Request cá nhân này.',
      });
      const graph = proposal.proposed_graph;
      const validation = proposal.validation_report as Record<string, unknown> | undefined;
      if (!graph || typeof graph !== 'object' || Array.isArray(graph) || validation?.valid !== true) {
        throw new Error('Đề xuất Workflow chưa đạt kiểm định.');
      }

      const requestNumber = typeof request.request_number === 'string' ? request.request_number : request.id.slice(0, 8);
      const code = `personal-demo-${Date.now()}`;
      const name = `Workflow cá nhân ${requestNumber}`;
      const workflow = await apiRequest<Record<string, unknown>>('/personal/workflows', {
        method: 'POST',
        body: {
          code,
          name,
          description: 'Workflow được tạo từ Request cá nhân qua giao diện.',
          request_type: typeof request.request_type === 'string' ? request.request_type : 'SERVICE_REQUEST',
          graph,
        },
      });
      const versions = Array.isArray(workflow.versions) ? workflow.versions : [];
      const version = versions.find(
        (item): item is Record<string, unknown> =>
          typeof item === 'object' && item !== null && typeof (item as Record<string, unknown>).id === 'string'
      );
      if (typeof workflow.id !== 'string' || !version || typeof version.id !== 'string') {
        throw new Error('API không trả về Workflow và version vừa tạo.');
      }

      await personalApi.publishWorkflowVersion(workflow.id, version.id);
      setCreatedWorkflow({ code, name });
      notify({ type: 'success', title: `Đã tạo và ban hành ${name} (v1)` });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setIsCreatingWorkflow(false);
    }
  };

  const handleControlRun = async (action: 'pause' | 'resume' | 'cancel') => {
    try {
      if (!API_CONFIG.useMockData) {
        await personalApi.controlRun('per-run-009', action, `User triggered ${action}`);
      }
      setRunStatus(action === 'pause' ? 'PAUSED' : action === 'resume' ? 'RUNNING' : 'CANCELLED');
      notify({
        type: action === 'cancel' ? 'warning' : 'success',
        title: `Đã gửi lệnh ${action} (kèm body reason bắt buộc)`,
      });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="vdr-h1 text-[#20251D]">Tự động hóa cá nhân</h1>
          <p className="mt-1 text-[13px] text-[#818779]">
            Quy trình giới hạn 11 bước an toàn (không bao gồm CONNECTOR_ACTION doanh nghiệp).
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#E7E9E1] bg-[#F0F2EA] p-1 text-[12.5px]">
          <button
            type="button"
            onClick={() => setTab('workflows')}
            className={`rounded-lg px-3 py-1.5 font-medium ${
              tab === 'workflows' ? 'bg-white text-[#20251D] shadow-card' : 'text-[#5F655A]'
            }`}
          >
            Quy trình (11 bước)
          </button>
          <button
            type="button"
            onClick={() => setTab('runs')}
            className={`rounded-lg px-3 py-1.5 font-medium ${
              tab === 'runs' ? 'bg-white text-[#20251D] shadow-card' : 'text-[#5F655A]'
            }`}
          >
            Lượt chạy & SSE
          </button>
        </div>
      </div>

      {tab === 'workflows' ? (
        <BentoGrid columns={12}>
          <PanelCard
            className="md:col-span-6 xl:col-span-7"
            title="Quy trình cá nhân của bạn"
            icon={<GitBranch className="h-4 w-4" />}
            accent="olive"
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-4">
                <div>
                  <p className="font-medium text-[#20251D]">
                    {createdWorkflow?.name ?? 'Tạo Workflow từ Request cá nhân'}
                  </p>
                  <p className="vdr-technical mt-0.5 text-[#818779]">
                    {createdWorkflow ? `${createdWorkflow.code} · personal_core · v1` : 'Dùng API Workflow cá nhân thật'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge tone={createdWorkflow ? 'teal' : 'neutral'}>
                    {createdWorkflow ? 'PUBLISHED' : 'CHƯA TẠO'}
                  </StatusBadge>
                  <button
                    type="button"
                    disabled={!personalEmailVerified || isCreatingWorkflow || API_CONFIG.useMockData}
                    onClick={handleCreateWorkflow}
                    className="vdr-btn-secondary h-8 px-3 text-[12px]"
                  >
                    {isCreatingWorkflow ? 'Đang tạo…' : 'Tạo Workflow'}
                  </button>
                </div>
              </div>
            </div>
          </PanelCard>

          <PanelCard
            className="md:col-span-6 xl:col-span-5"
            title="11 loại bước an toàn được phép"
            subtitle="Cấm CONNECTOR_ACTION doanh nghiệp (403 PERSONAL_NODE_FORBIDDEN)"
            icon={<ShieldCheck className="h-4 w-4" />}
            accent="teal"
          >
            <div className="flex flex-wrap gap-1.5">
              {SAFE_11_NODES.map((n) => (
                <span
                  key={n}
                  className="vdr-technical rounded-lg border border-[#E7E9E1] bg-[#F7F8F4] px-2.5 py-1 text-[11.5px] text-[#20251D]"
                >
                  {n}
                </span>
              ))}
            </div>
          </PanelCard>
        </BentoGrid>
      ) : !API_CONFIG.useMockData ? (
        <PanelCard title="Lượt chạy cá nhân">
          <p className="text-[13px] text-[#818779]">Chưa có dữ liệu lượt chạy cá nhân Live.</p>
        </PanelCard>
      ) : (
        <PanelCard
          title="Lượt chạy cá nhân (PER-RUN-009)"
          subtitle="Điều khiển Pause/Resume/Cancel bắt buộc gửi body { reason }"
          badge={
            <StatusBadge
              dot
              tone={runStatus === 'RUNNING' ? 'blue' : runStatus === 'PAUSED' ? 'amber' : 'coral'}
            >
              {runStatus}
            </StatusBadge>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            {runStatus === 'PAUSED' ? (
              <button
                type="button"
                disabled={!personalEmailVerified}
                onClick={() => handleControlRun('resume')}
                className="vdr-btn-primary h-9 px-3 text-[12.5px]"
              >
                <Play className="h-3.5 w-3.5" />
                Tiếp tục
              </button>
            ) : (
              <button
                type="button"
                disabled={!personalEmailVerified || runStatus === 'CANCELLED'}
                onClick={() => handleControlRun('pause')}
                className="vdr-btn-secondary h-9 px-3 text-[12.5px]"
              >
                <Pause className="h-3.5 w-3.5" />
                Tạm dừng
              </button>
            )}
            <button
              type="button"
              disabled={!personalEmailVerified || runStatus === 'CANCELLED'}
              onClick={() => handleControlRun('cancel')}
              className="vdr-btn-danger-outline h-9 px-3 text-[12.5px]"
            >
              <XCircle className="h-3.5 w-3.5" />
              Hủy lượt chạy
            </button>
          </div>
        </PanelCard>
      )}
    </div>
  );
};

/**
 * 3. Personal Risk Approvals Screen (`/personal/approvals`)
 */
export const PersonalApprovalsScreen: React.FC = () => {
  const { personalApprovals, decidePersonalApproval, notify } = useWorkspace();
  const [rationale, setRationale] = useState('');

  const handleDecide = async (
    id: string,
    parameterHash: string,
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    try {
      if (!API_CONFIG.useMockData) {
        await personalApi.decideApproval(id, {
          decision,
          rationale: rationale.trim() || undefined,
          expected_parameter_hash: parameterHash,
        });
      }
      decidePersonalApproval(id, decision);
      setRationale('');
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="vdr-h1 text-[#20251D]">Xác nhận hành động rủi ro</h1>
        <p className="mt-1 text-[13px] text-[#818779]">
          Kiểm tra mã băm tham số (`expected_parameter_hash`) trước khi xác nhận thực thi.
        </p>
      </div>

      <div className="space-y-3">
        {personalApprovals.map((a) => (
          <PanelCard
            key={a.id}
            title={a.title}
            subtitle={a.code}
            badge={
              <StatusBadge
                tone={
                  a.status === 'APPROVED'
                    ? 'teal'
                    : a.status === 'REJECTED'
                    ? 'coral'
                    : 'amber'
                }
              >
                {a.status}
              </StatusBadge>
            }
          >
            <div className="space-y-3">
              <p className="vdr-technical inline-flex items-center gap-1.5 text-[12px] text-[#5F655A]">
                <Lock className="h-3.5 w-3.5" />
                {a.parameter_hash}
              </p>

              {a.status === 'PENDING' ? (
                <>
                  <input
                    value={rationale}
                    onChange={(e) => setRationale(e.target.value)}
                    placeholder="Ghi chú lý do quyết định (tùy chọn)..."
                    className="vdr-input"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDecide(a.id, a.parameter_hash, 'REJECTED')}
                      className="vdr-btn-danger-outline"
                    >
                      Từ chối
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecide(a.id, a.parameter_hash, 'APPROVED')}
                      className="vdr-btn-primary"
                    >
                      Xác nhận thực thi
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </PanelCard>
        ))}
      </div>
    </div>
  );
};

/**
 * 4. Personal Privacy, Memory & History Screen (`/personal/privacy`)
 */
export const PersonalPrivacyScreen: React.FC = () => {
  const navigate = useNavigate();
  const { personalEmailVerified, notify } = useWorkspace();
  const [tab, setTab] = useState<'memory' | 'history' | 'settings'>('memory');

  const [query, setQuery] = useState('');
  const [memories, setMemories] = useState<PersonalMemoryItem[]>(() =>
    API_CONFIG.useMockData ? INITIAL_PERSONAL_MEMORIES : []
  );
  const [newMemTitle, setNewMemTitle] = useState('');
  const [newMemContent, setNewMemContent] = useState('');

  const [history, setHistory] = useState<PersonalHistoryItem[]>(() =>
    API_CONFIG.useMockData ? INITIAL_PERSONAL_HISTORY : []
  );
  const [workspaceName, setWorkspaceName] = useState('Không gian cá nhân Minh Anh');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePhrase, setDeletePhrase] = useState('');

  // History works even before email verification
  useEffect(() => {
    if (API_CONFIG.useMockData) return;
    personalApi
      .listHistory()
      .then((res) => {
        if (Array.isArray(res.items)) {
          setHistory(res.items as PersonalHistoryItem[]);
        }
      })
      .catch(() => undefined);
  }, []);

  const handleMemorySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    try {
      if (!API_CONFIG.useMockData) {
        const res = await personalApi.searchMemory(query.trim());
        if (Array.isArray(res.items)) {
          setMemories(res.items as PersonalMemoryItem[]);
        }
      }
      notify({ type: 'info', title: `Đã tra cứu bộ nhớ riêng: "${query.trim()}"` });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  const handleCreateMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemTitle.trim() || !newMemContent.trim()) return;
    try {
      if (!API_CONFIG.useMockData) {
        await personalApi.createMemory({
          title: newMemTitle.trim(),
          content: newMemContent.trim(),
          memory_class: 'KNOWLEDGE_MEMORY',
        });
      }
      setMemories((prev) => [
        {
          id: `pmem-${Date.now()}`,
          title: newMemTitle.trim(),
          content: newMemContent.trim(),
          memory_class: 'KNOWLEDGE_MEMORY',
          created_at: 'Vừa xong',
        },
        ...prev,
      ]);
      setNewMemTitle('');
      setNewMemContent('');
      notify({ type: 'success', title: 'Đã lưu mục mới vào bộ nhớ riêng tư' });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  const handleExportJson = async () => {
    try {
      const payload = API_CONFIG.useMockData
        ? { exported_at: new Date().toISOString(), workspace: workspaceName, memories, history }
        : await personalApi.exportPrivacyData();
      triggerJsonDownload('vadiras-personal-export.json', payload);
      notify({ type: 'success', title: 'Đã tải xuống gói dữ liệu cá nhân (.json)' });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="vdr-h1 text-[#20251D]">Bộ nhớ & Quyền riêng tư</h1>
          <p className="mt-1 text-[13px] text-[#818779]">
            Kho tri thức riêng tư (pgvector), lịch sử hoạt động và kiểm soát dữ liệu cá nhân.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#E7E9E1] bg-[#F0F2EA] p-1 text-[12.5px]">
          {(
            [
              { id: 'memory', label: 'Bộ nhớ riêng tư' },
              { id: 'history', label: 'Lịch sử hoạt động' },
              { id: 'settings', label: 'Cài đặt & Dữ liệu' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                tab === t.id ? 'bg-white text-[#20251D] shadow-card' : 'text-[#5F655A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'memory' ? (
        <BentoGrid columns={12}>
          <PanelCard className="md:col-span-6 xl:col-span-7" title="Tra cứu bộ nhớ riêng tư">
            <form onSubmit={handleMemorySearch} className="relative mb-4">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#818779]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm kiếm ngữ nghĩa trong bộ nhớ riêng..."
                className="vdr-input pl-8"
              />
            </form>
            <div className="space-y-2.5">
              {memories.length === 0 ? (
                <p className="text-[13px] text-[#818779]">
                  {API_CONFIG.useMockData ? 'Chưa có mục ghi nhớ.' : 'Chưa có dữ liệu bộ nhớ Live.'}
                </p>
              ) : null}
              {memories.map((m) => (
                <div key={m.id} className="rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium text-[#20251D]">{m.title}</p>
                    <span className="vdr-technical text-[11px] text-[#818779]">{m.created_at}</span>
                  </div>
                  <p className="mt-1 text-[12.5px] text-[#5F655A]">{m.content}</p>
                </div>
              ))}
            </div>
          </PanelCard>

          <PanelCard className="md:col-span-6 xl:col-span-5" title="Thêm ghi nhớ mới">
            <form onSubmit={handleCreateMemory} className="space-y-3">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Tiêu đề *</label>
                <input
                  value={newMemTitle}
                  onChange={(e) => setNewMemTitle(e.target.value)}
                  placeholder="Ghi chú quan trọng..."
                  className="vdr-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Nội dung *</label>
                <textarea
                  rows={4}
                  value={newMemContent}
                  onChange={(e) => setNewMemContent(e.target.value)}
                  className="w-full rounded-[10px] border border-[#E7E9E1] bg-white p-2.5 text-[13px] focus:border-[#65734B] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={!personalEmailVerified}
                className="vdr-btn-primary w-full"
              >
                <Plus className="h-4 w-4" />
                Lưu vào bộ nhớ riêng tư
              </button>
            </form>
          </PanelCard>
        </BentoGrid>
      ) : tab === 'history' ? (
        <PanelCard
          title="Lịch sử hoạt động cá nhân"
          subtitle="Khả dụng ngay cả trước khi xác minh email."
          icon={<History className="h-4 w-4" />}
          accent="blue"
        >
          <div className="space-y-2.5">
            {history.length === 0 ? (
              <p className="text-[13px] text-[#818779]">
                {API_CONFIG.useMockData ? 'Chưa có hoạt động.' : 'Chưa có dữ liệu lịch sử Live.'}
              </p>
            ) : null}
            {history.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] px-3.5 py-3 text-[12.5px]"
              >
                <div>
                  <p className="font-medium text-[#20251D]">{h.summary}</p>
                  <p className="vdr-technical text-[11px] text-[#818779]">{h.action}</p>
                </div>
                <span className="vdr-technical text-[#5F655A]">{h.occurred_at}</span>
              </div>
            ))}
          </div>
        </PanelCard>
      ) : (
        <div className="space-y-4">
          <PanelCard title="Cài đặt Personal Workspace">
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                className="vdr-input flex-1"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (!API_CONFIG.useMockData) {
                      await personalApi.patchWorkspace({ workspace_name: workspaceName.trim() });
                    }
                    notify({ type: 'success', title: 'Đã cập nhật tên Personal Workspace' });
                  } catch (err) {
                    const parsed = getErrorUserMessage(err);
                    notify({ type: 'error', title: parsed.title, description: parsed.description });
                  }
                }}
                className="vdr-btn-primary shrink-0"
              >
                Lưu tên không gian
              </button>
            </div>
          </PanelCard>

          <PanelCard title="Xuất dữ liệu & Xóa không gian" accent="coral">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={handleExportJson} className="vdr-btn-secondary">
                  <Download className="h-4 w-4" />
                  Xuất dữ liệu (.json)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!API_CONFIG.useMockData) await logoutAllPersonalDevices();
                    navigate('/login', { replace: true });
                  }}
                  className="vdr-btn-secondary"
                >
                  <LogOut className="h-4 w-4" />
                  Đăng xuất mọi thiết bị
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="vdr-btn-danger-outline"
              >
                Yêu cầu xóa không gian (30 ngày)
              </button>
            </div>
          </PanelCard>
        </div>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Yêu cầu xóa Personal Workspace?"
        description='Dữ liệu sẽ lưu trữ 30 ngày trước khi xóa vĩnh viễn. Tài khoản Enterprise/Customer (nếu có) vẫn được bảo toàn. Nhập chính xác "DELETE" để xác nhận.'
        confirmLabel="Xác nhận xóa"
        tone="danger"
        onCancel={() => {
          setDeleteOpen(false);
          setDeletePhrase('');
        }}
        onConfirm={async () => {
          if (deletePhrase.trim() !== 'DELETE') {
            notify({ type: 'error', title: 'Vui lòng nhập chính xác chuỗi DELETE' });
            return;
          }
          try {
            if (!API_CONFIG.useMockData) {
              const res = await personalApi.requestWorkspaceDeletion('DELETE');
              notify({
                type: 'warning',
                title: 'Đã tiếp nhận yêu cầu xóa Personal Workspace',
                description: `Thời điểm xóa vĩnh viễn: ${res.scheduled_purge_at ?? 'sau 30 ngày'}. ${
                  res.user_account_preserved ? 'Tài khoản User gốc được bảo toàn.' : ''
                }`,
              });
              navigate('/login', { replace: true });
            } else {
              notify({
                type: 'warning',
                title: 'Đã tiếp nhận yêu cầu xóa Personal Workspace (lưu trữ 30 ngày)',
              });
            }
          } catch (err) {
            const parsed = getErrorUserMessage(err);
            notify({ type: 'error', title: parsed.title, description: parsed.description });
          } finally {
            setDeletePhrase('');
            setDeleteOpen(false);
          }
        }}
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
