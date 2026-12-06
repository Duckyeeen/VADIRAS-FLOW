import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  GitBranch,
  History,
  Kanban,
  Loader2,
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
import {
  AiProgressStepper,
  VisualPipelineCanvas,
  type VisualStepNode,
} from '../../components/automation/VisualPipelineCanvas';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  formatFriendlyDate,
  humanizeHistoryAction,
  humanizePriority,
  humanizeRequestType,
  humanizeRiskLevel,
  humanizeRunStatus,
  sanitizeAnalysisSummary,
} from '../../lib/humanize';
import type {
  HumanTaskStatus,
  PersonalHistoryItem,
  PersonalMemoryItem,
  PersonalRequestItem,
  PersonalTaskItem,
} from '../../types/backend';

const INITIAL_PERSONAL_TASKS: PersonalTaskItem[] = [
  {
    id: 'ptsk-1',
    code: '1',
    title: 'Rà soát bản nháp kế hoạch tuần',
    status: 'OPEN',
    due_label: 'Hôm nay',
  },
  {
    id: 'ptsk-2',
    code: '2',
    title: 'Đối chiếu danh sách tài liệu đọc',
    status: 'CLAIMED',
    due_label: 'Ngày mai',
  },
];

const INITIAL_PERSONAL_MEMORIES: PersonalMemoryItem[] = [
  {
    id: 'pmem-1',
    title: 'Mẫu báo cáo tiến độ tuần cá nhân',
    content: 'Tóm tắt 3 mục tiêu hoàn thành, 2 vướng mắc cần xử lý và ưu tiên tuần tiếp theo.',
    memory_class: 'KNOWLEDGE_MEMORY',
    created_at: '01/12/2026',
  },
  {
    id: 'pmem-2',
    title: 'Ghi chú tổng hợp phản hồi người dùng',
    content: 'Ưu tiên cải thiện trải nghiệm trực quan và giảm thao tác thủ công lặp lại.',
    memory_class: 'REQUEST_MEMORY',
    created_at: '02/12/2026',
  },
];

const INITIAL_PERSONAL_HISTORY: PersonalHistoryItem[] = [
  {
    id: 'phis-1',
    occurred_at: '03/12 14:10',
    action: 'PERSONAL_REQUEST_CREATED',
    summary: 'Tạo yêu cầu tự động hóa lập kế hoạch tuần',
  },
  {
    id: 'phis-2',
    occurred_at: '03/12 11:05',
    action: 'PERSONAL_WORKFLOW_RUN_STARTED',
    summary: 'Hoàn tất quy trình tổng hợp tài liệu định kỳ',
  },
];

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

function mapLivePersonalRequest(raw: unknown): PersonalRequestItem {
  const obj = asRec(raw);
  const id = asStr(obj.id);
  const rawStatus = asStr(obj.status, 'OPEN').toUpperCase();
  const statusLabel =
    rawStatus === 'RESOLVED' || rawStatus === 'CLOSED'
      ? 'Đã hoàn thành'
      : rawStatus === 'IN_PROGRESS'
      ? 'Đang tự động xử lý'
      : 'Sẵn sàng';
  return {
    id,
    code: formatFriendlyDate(obj.created_at),
    title: asStr(obj.title, 'Yêu cầu cá nhân'),
    status_label: statusLabel,
    status_tone: rawStatus === 'IN_PROGRESS' ? 'amber' : 'olive',
    action_label: 'Xem luồng xử lý',
  };
}

function mapLivePersonalTask(raw: unknown): PersonalTaskItem {
  const obj = asRec(raw);
  const id = asStr(obj.id);
  const rawStatus = asStr(obj.status, 'OPEN').toUpperCase();
  const status: HumanTaskStatus =
    rawStatus === 'CLAIMED' || rawStatus === 'COMPLETED' || rawStatus === 'BLOCKED'
      ? rawStatus
      : 'OPEN';
  return {
    id,
    code: asStr(obj.instructions || 'Thực hiện theo kế hoạch cá nhân'),
    title: asStr(obj.title, 'Công việc cá nhân'),
    request_id: asStr(obj.request_id) || undefined,
    status,
    due_label: obj.due_at ? formatFriendlyDate(obj.due_at) : 'Linh hoạt',
    completion_note: asStr(obj.completion_note) || undefined,
    blocked_reason: asStr(obj.blocked_reason) || undefined,
  };
}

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
 * 1. Không gian Trực quan hóa Yêu cầu & Bảng Kanban Tác vụ (`/personal/work`)
 */
export const PersonalWorkScreen: React.FC = () => {
  const navigate = useNavigate();
  const { personalEmailVerified, personalRequests, notify } = useWorkspace();
  const [tab, setTab] = useState<'requests' | 'tasks'>('requests');
  const [requests, setRequests] = useState<PersonalRequestItem[]>(personalRequests);
  const [selectedReqId, setSelectedReqId] = useState<string>(personalRequests[0]?.id ?? '');
  const [tasks, setTasks] = useState<PersonalTaskItem[]>(() =>
    API_CONFIG.useMockData ? INITIAL_PERSONAL_TASKS : []
  );

  const [analysisByReq, setAnalysisByReq] = useState<Record<string, Record<string, unknown>>>({});
  const [proposalByReq, setProposalByReq] = useState<Record<string, Record<string, unknown>>>({});
  const [startedRunByReq, setStartedRunByReq] = useState<Record<string, boolean>>({});
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [reqTitle, setReqTitle] = useState('');
  const [reqDesc, setReqDesc] = useState('');

  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [taskRequestId, setTaskRequestId] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskInstructions, setTaskInstructions] = useState('');

  const refreshWorkData = useCallback(async () => {
    if (API_CONFIG.useMockData || !personalEmailVerified) return;
    const [reqRes, taskRes] = await Promise.allSettled([
      personalApi.listRequests(),
      personalApi.listTasks(),
    ]);
    if (reqRes.status === 'fulfilled' && Array.isArray(reqRes.value.items)) {
      const mappedReqs = reqRes.value.items.map(mapLivePersonalRequest);
      setRequests(mappedReqs);
      setSelectedReqId((prev) => prev || mappedReqs[0]?.id || '');
      setTaskRequestId((prev) => prev || mappedReqs[0]?.id || '');
    }
    if (taskRes.status === 'fulfilled' && Array.isArray(taskRes.value.items)) {
      setTasks(taskRes.value.items.map(mapLivePersonalTask));
    }
  }, [personalEmailVerified]);

  useEffect(() => {
    if (API_CONFIG.useMockData) {
      setRequests(personalRequests);
      setSelectedReqId((prev) => prev || personalRequests[0]?.id || '');
      return;
    }
    void refreshWorkData();
  }, [personalRequests, refreshWorkData]);

  const selectedReq = requests.find((r) => r.id === selectedReqId) ?? requests[0] ?? null;

  const runAiFlowForRequest = async (reqId: string) => {
    setBusyAction(`ai-${reqId}`);
    try {
      if (API_CONFIG.useMockData) {
        setAnalysisByReq((prev) => ({
          ...prev,
          [reqId]: {
            decision_summary: 'AI đã nhận diện yêu cầu công việc và đánh giá mức độ an toàn cao.',
            confidence_score: 0.92,
            structured_output: {
              recommended_request_type: 'SERVICE_REQUEST',
              recommended_priority: 'P3_MEDIUM',
              risk_level: 'LOW',
            },
          },
        }));
        setProposalByReq((prev) => ({
          ...prev,
          [reqId]: {
            proposed_graph: {
              nodes: [
                { id: '1', type: 'TRIGGER' },
                { id: '2', type: 'AI_ANALYSIS' },
                { id: '3', type: 'HUMAN_TASK' },
                { id: '4', type: 'VERIFICATION' },
                { id: '5', type: 'END' },
              ],
            },
            validation_report: { valid: true },
          },
        }));
        return;
      }

      const [anRes, propRes] = await Promise.all([
        personalApi.analyzeRequest(reqId),
        personalApi.proposeWorkflow({ request_id: reqId }),
      ]);
      setAnalysisByReq((prev) => ({ ...prev, [reqId]: anRes }));
      setProposalByReq((prev) => ({ ...prev, [reqId]: propRes }));
      notify({
        type: 'success',
        title: 'Trợ lý AI đã hoàn tất phân tích & thiết kế sơ đồ tự động',
      });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateRequest = async () => {
    const cleanTitle = reqTitle.trim();
    if (cleanTitle.length < 3) {
      notify({ type: 'error', title: 'Vui lòng nhập tiêu đề ít nhất 3 ký tự' });
      return;
    }
    const cleanDesc =
      reqDesc.trim().length >= 5
        ? reqDesc.trim()
        : `${cleanTitle} — nhờ trợ lý AI phân tích và lập quy trình thực hiện.`;
    try {
      if (!API_CONFIG.useMockData) {
        const created = await personalApi.createRequest({
          title: cleanTitle,
          description: cleanDesc,
        });
        const mapped = mapLivePersonalRequest(created);
        setRequests((prev) => [mapped, ...prev.filter((r) => r.id !== mapped.id)]);
        setSelectedReqId(mapped.id);
        setTaskRequestId((prev) => prev || mapped.id);
        setCreateOpen(false);
        setReqTitle('');
        setReqDesc('');
        await runAiFlowForRequest(mapped.id);
      } else {
        const mockId = `preq-${Date.now()}`;
        setRequests((prev) => [
          {
            id: mockId,
            code: 'Vừa xong',
            title: cleanTitle,
            status_label: 'Sẵn sàng',
            status_tone: 'olive',
            action_label: 'Xem luồng xử lý',
          },
          ...prev,
        ]);
        setSelectedReqId(mockId);
        setCreateOpen(false);
        setReqTitle('');
        setReqDesc('');
        await runAiFlowForRequest(mockId);
      }
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  const handleRunProposedWorkflow = async (req: PersonalRequestItem) => {
    const proposal = proposalByReq[req.id];
    const graph = asRec(proposal?.proposed_graph);
    if (!proposal || Object.keys(graph).length === 0) return;

    setBusyAction(`run-${req.id}`);
    try {
      if (!API_CONFIG.useMockData) {
        const wf = await apiRequest<Record<string, unknown>>('/personal/workflows', {
          method: 'POST',
          body: {
            code: `auto-${Date.now()}`,
            name: `Quy trình: ${req.title.slice(0, 48)}`,
            description: 'Quy trình được dựng tự động bởi trợ lý AI cá nhân.',
            request_type: 'SERVICE_REQUEST',
            graph,
          },
        });
        const versions = Array.isArray(wf.versions) ? wf.versions : [];
        const verId = asStr(asRec(versions[0]).id);
        await personalApi.publishWorkflowVersion(asStr(wf.id), verId);
        await personalApi.startRun({
          request_id: req.id,
          workflow_version_id: verId,
        });
      }
      setStartedRunByReq((prev) => ({ ...prev, [req.id]: true }));
      notify({
        type: 'success',
        title: 'Đã kích hoạt và chạy quy trình tự động thành công',
      });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateTask = async () => {
    const targetReqId = taskRequestId || requests[0]?.id;
    const cleanTitle = taskTitle.trim();
    if (!targetReqId) {
      notify({ type: 'error', title: 'Hãy tạo ít nhất một yêu cầu trước khi thêm công việc' });
      return;
    }
    if (cleanTitle.length < 3) {
      notify({ type: 'error', title: 'Tên công việc cần ít nhất 3 ký tự' });
      return;
    }
    try {
      if (!API_CONFIG.useMockData) {
        const created = await personalApi.createTask(targetReqId, {
          title: cleanTitle,
          instructions: taskInstructions.trim() || 'Thực hiện theo hướng dẫn trong yêu cầu.',
        });
        setTasks((prev) => [mapLivePersonalTask(created), ...prev]);
      } else {
        setTasks((prev) => [
          {
            id: `ptsk-${Date.now()}`,
            code: taskInstructions.trim() || 'Thực hiện theo kế hoạch',
            title: cleanTitle,
            request_id: targetReqId,
            status: 'OPEN',
            due_label: 'Hôm nay',
          },
          ...prev,
        ]);
      }
      notify({ type: 'success', title: 'Đã thêm công việc mới vào bảng Kanban' });
      setTaskTitle('');
      setTaskInstructions('');
      setCreateTaskOpen(false);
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
            completion_note: 'Đã hoàn thành công việc',
            evidence: { source: 'personal-kanban' },
          });
        else
          await personalApi.blockTask(task.id, {
            blocked_reason: 'Đang chờ bổ sung thêm thông tin',
          });
        await refreshWorkData();
      } else {
        setTasks((prev) =>
          prev.map((item) =>
            item.id === task.id
              ? {
                  ...item,
                  status:
                    action === 'claim'
                      ? 'CLAIMED'
                      : action === 'complete'
                      ? 'COMPLETED'
                      : 'BLOCKED',
                }
              : item
          )
        );
      }
      notify({ type: 'success', title: `Đã cập nhật trạng thái "${task.title}"` });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  const selectedAnalysis = selectedReq ? analysisByReq[selectedReq.id] : undefined;
  const selectedProposal = selectedReq ? proposalByReq[selectedReq.id] : undefined;
  const selectedStarted = selectedReq ? Boolean(startedRunByReq[selectedReq.id]) : false;
  const structured = asRec(selectedAnalysis?.structured_output);
  const proposedGraph = asRec(selectedProposal?.proposed_graph);
  const proposedNodes = Array.isArray(proposedGraph.nodes)
    ? (proposedGraph.nodes as VisualStepNode[])
    : [];
  const validationReport = asRec(selectedProposal?.validation_report);
  const currentStage: 1 | 2 | 3 | 4 = selectedStarted
    ? 4
    : selectedProposal
    ? 3
    : selectedAnalysis
    ? 2
    : 1;

  const kanbanColumns: {
    key: 'OPEN' | 'CLAIMED' | 'COMPLETED';
    title: string;
    subtitle: string;
    dot: string;
    items: PersonalTaskItem[];
  }[] = [
    {
      key: 'OPEN',
      title: 'Cần thực hiện',
      subtitle: 'Việc mới chờ bắt đầu',
      dot: 'bg-[#9CA393]',
      items: tasks.filter((t) => t.status === 'OPEN' || t.status === 'BLOCKED'),
    },
    {
      key: 'CLAIMED',
      title: 'Đang thực hiện',
      subtitle: 'Đang trong tiến độ xử lý',
      dot: 'bg-[#D6A044]',
      items: tasks.filter((t) => t.status === 'CLAIMED'),
    },
    {
      key: 'COMPLETED',
      title: 'Đã hoàn thành',
      subtitle: 'Công việc đã khép lại',
      dot: 'bg-[#3C9A7B]',
      items: tasks.filter((t) => t.status === 'COMPLETED'),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="vdr-h1 text-[#20251D]">Không gian Tự động hóa & Công việc</h1>
          <p className="mt-1 text-[13px] text-[#818779]">
            Trực quan hóa quá trình AI phân tích yêu cầu, dựng sơ đồ xử lý và theo dõi tiến độ Kanban.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E7E9E1] bg-[#F0F2EA] p-1 text-[12.5px]">
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${
                tab === 'requests' ? 'bg-white text-[#20251D] shadow-card' : 'text-[#5F655A]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Luồng AI & Yêu cầu ({requests.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('tasks')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${
                tab === 'tasks' ? 'bg-white text-[#20251D] shadow-card' : 'text-[#5F655A]'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              Bảng Kanban ({tasks.length})
            </button>
          </div>

          {tab === 'requests' ? (
            <button
              type="button"
              disabled={!personalEmailVerified}
              onClick={() => setCreateOpen(true)}
              className="vdr-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Tạo yêu cầu mới
            </button>
          ) : (
            <button
              type="button"
              disabled={!personalEmailVerified || requests.length === 0}
              onClick={() => {
                setTaskRequestId((prev) => prev || requests[0]?.id || '');
                setCreateTaskOpen(true);
              }}
              className="vdr-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Thêm công việc
            </button>
          )}
        </div>
      </div>

      {tab === 'requests' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Clean Request List */}
          <section className="vdr-card overflow-hidden lg:col-span-4">
            <div className="border-b border-[#E7E9E1] px-4 py-3">
              <p className="text-[13px] font-semibold text-[#20251D]">Danh sách yêu cầu</p>
              <p className="text-[11.5px] text-[#818779]">Chọn một yêu cầu để xem luồng AI xử lý</p>
            </div>
            <div className="divide-y divide-[#E7E9E1]">
              {requests.length === 0 ? (
                <p className="p-5 text-center text-[13px] text-[#818779]">
                  Chưa có yêu cầu nào. Bấm "Tạo yêu cầu mới" để AI tự động thiết kế luồng xử lý.
                </p>
              ) : null}
              {requests.map((r) => {
                const isSelected = selectedReq?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedReqId(r.id)}
                    className={`w-full px-4 py-3.5 text-left transition-colors ${
                      isSelected ? 'bg-[#F2F4EC]' : 'hover:bg-[#FAFAF7]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-[13px] font-medium text-[#20251D]">
                        {r.title}
                      </p>
                      <StatusBadge tone={r.status_tone}>{r.status_label}</StatusBadge>
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#818779]">{r.code}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right: Interactive AI & Visual Flow Canvas */}
          <section className="vdr-card p-5 sm:p-6 lg:col-span-8">
            {!selectedReq ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Sparkles className="h-8 w-8 text-[#8B78C5]" />
                <p className="mt-3 text-[14px] font-medium text-[#20251D]">
                  Sẵn sàng tự động hóa công việc của bạn
                </p>
                <p className="mt-1 max-w-md text-[12.5px] text-[#818779]">
                  Hãy tạo một yêu cầu mới, trợ lý AI sẽ tự phân tích nội dung và vẽ ra sơ đồ từng bước xử lý.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7E9E1] pb-4">
                  <div>
                    <h2 className="text-[17px] font-semibold text-[#20251D]">{selectedReq.title}</h2>
                    <p className="mt-1 text-[12px] text-[#818779]">
                      Tạo lúc: {selectedReq.code} · {selectedReq.status_label}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!personalEmailVerified || busyAction !== null}
                      onClick={() => void runAiFlowForRequest(selectedReq.id)}
                      className="vdr-btn-secondary h-9 px-3.5 text-[12.5px]"
                    >
                      {busyAction === `ai-${selectedReq.id}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8B78C5]" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-[#8B78C5]" />
                      )}
                      {selectedAnalysis ? 'Phân tích lại bằng AI' : 'Phân tích & Dựng quy trình AI'}
                    </button>

                    {selectedProposal && !selectedStarted ? (
                      <button
                        type="button"
                        disabled={!personalEmailVerified || busyAction !== null}
                        onClick={() => void handleRunProposedWorkflow(selectedReq)}
                        className="vdr-btn-primary h-9 px-4 text-[12.5px]"
                      >
                        {busyAction === `run-${selectedReq.id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        Chạy quy trình tự động ngay
                      </button>
                    ) : selectedStarted ? (
                      <button
                        type="button"
                        onClick={() => navigate('/personal/automation')}
                        className="vdr-btn-primary h-9 px-4 text-[12.5px]"
                      >
                        Theo dõi đang chạy
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* 4-Stage Visual Stepper */}
                <AiProgressStepper currentStage={currentStage} />

                {/* AI Insights */}
                {selectedAnalysis ? (
                  <div className="space-y-3 border-b border-[#E7E9E1] pb-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#20251D]">
                        Nhận định từ Trợ lý AI
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge tone="violet">
                          {humanizeRequestType(structured.recommended_request_type)}
                        </StatusBadge>
                        <StatusBadge tone="amber">
                          {humanizePriority(structured.recommended_priority)}
                        </StatusBadge>
                        <StatusBadge tone={humanizeRiskLevel(structured.risk_level).tone}>
                          {humanizeRiskLevel(structured.risk_level).label}
                        </StatusBadge>
                      </div>
                    </div>

                    <p className="text-[13.5px] leading-relaxed text-[#20251D]">
                      {sanitizeAnalysisSummary(selectedAnalysis.decision_summary, structured)}
                    </p>

                    <div className="flex items-center gap-3 pt-1">
                      <span className="text-[12px] text-[#818779]">Mức độ tin cậy:</span>
                      <div className="h-2 w-40 overflow-hidden rounded-full bg-[#ECEEE6]">
                        <div
                          className="h-full rounded-full bg-[#65734B]"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(Number(selectedAnalysis.confidence_score ?? 0.9) * 100)
                            )}%`,
                          }}
                        />
                      </div>
                      <span className="vdr-tnum text-[12.5px] font-semibold text-[#20251D]">
                        {Math.round(Number(selectedAnalysis.confidence_score ?? 0.9) * 100)}%
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#D8DDD0] bg-[#FAFAF7] p-5 text-center">
                    <p className="text-[13px] text-[#5F655A]">
                      Bấm <strong>"Phân tích & Dựng quy trình AI"</strong> để trợ lý AI tự động hiểu yêu cầu và vẽ sơ đồ các bước thực hiện.
                    </p>
                  </div>
                )}

                {/* Visual Workflow Pipeline */}
                {selectedProposal ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-semibold text-[#20251D]">
                          Sơ đồ Quy trình Tự động ({proposedNodes.length} bước)
                        </p>
                        <p className="text-[12px] text-[#818779]">
                          Quy trình được kiểm tra an toàn và thiết kế phù hợp cho không gian cá nhân
                        </p>
                      </div>
                      <StatusBadge tone={validationReport.valid === true ? 'teal' : 'coral'}>
                        {validationReport.valid === true
                          ? 'Đã kiểm tra an toàn'
                          : 'Cần điều chỉnh'}
                      </StatusBadge>
                    </div>

                    <VisualPipelineCanvas
                      nodes={proposedNodes}
                      activeStepIndex={selectedStarted ? 1 : 0}
                    />
                  </div>
                ) : null}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Tab 2: 3-Column Visual Kanban Board */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {kanbanColumns.map((col) => (
            <section
              key={col.key}
              className="flex flex-col rounded-2xl border border-[#E7E9E1] bg-[#F8F9F5] p-4"
            >
              <div className="mb-3 flex items-center justify-between border-b border-[#E7E9E1] pb-3">
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${col.dot}`} />
                  <div>
                    <h2 className="text-[13.5px] font-semibold text-[#20251D]">{col.title}</h2>
                    <p className="text-[11px] text-[#818779]">{col.subtitle}</p>
                  </div>
                </div>
                <span className="vdr-tnum rounded-full bg-white px-2.5 py-0.5 text-[12px] font-semibold text-[#5F655A]">
                  {col.items.length}
                </span>
              </div>

              <div className="space-y-2.5">
                {col.items.length === 0 ? (
                  <p className="py-6 text-center text-[12px] text-[#9CA393]">
                    Chưa có công việc trong cột này
                  </p>
                ) : null}

                {col.items.map((t) => (
                  <div
                    key={t.id}
                    className="space-y-2.5 rounded-xl border border-[#E7E9E1] bg-white p-3.5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] font-semibold text-[#20251D]">{t.title}</p>
                      {t.status === 'BLOCKED' ? (
                        <StatusBadge tone="coral">Đang vướng mắc</StatusBadge>
                      ) : null}
                    </div>
                    <p className="line-clamp-2 text-[12px] text-[#5F655A]">{t.code}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F0F1EB] pt-2.5">
                      <span className="text-[11.5px] text-[#818779]">Hạn: {t.due_label}</span>
                      <div className="flex items-center gap-1.5">
                        {t.status === 'OPEN' ? (
                          <button
                            type="button"
                            disabled={!personalEmailVerified}
                            onClick={() => void handleTaskAction(t, 'claim')}
                            className="vdr-btn-secondary h-7 px-2.5 text-[11.5px]"
                          >
                            Bắt đầu làm
                          </button>
                        ) : null}
                        {t.status !== 'COMPLETED' ? (
                          <button
                            type="button"
                            disabled={!personalEmailVerified}
                            onClick={() => void handleTaskAction(t, 'complete')}
                            className="vdr-btn-primary h-7 px-2.5 text-[11.5px]"
                          >
                            Hoàn tất
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#28785D]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Xong
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={createOpen}
        title="Tạo yêu cầu tự động hóa mới"
        description="Mô tả việc bạn cần xử lý — trợ lý AI sẽ tự phân tích và đề xuất quy trình ngay sau khi tạo."
        confirmLabel="Tạo & Nhờ AI phân tích"
        onCancel={() => setCreateOpen(false)}
        onConfirm={() => void handleCreateRequest()}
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
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Mô tả chi tiết</label>
            <textarea
              rows={3}
              value={reqDesc}
              onChange={(e) => setReqDesc(e.target.value)}
              placeholder="Mô tả mục tiêu, đầu việc hoặc kết quả bạn mong muốn..."
              className="w-full rounded-[10px] border border-[#E7E9E1] bg-white p-2.5 text-[13px] focus:border-[#65734B] focus:outline-none"
            />
          </div>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={createTaskOpen}
        title="Thêm công việc mới"
        description="Thêm một đầu việc cụ thể lên bảng Kanban cá nhân."
        confirmLabel="Thêm công việc"
        onCancel={() => setCreateTaskOpen(false)}
        onConfirm={() => void handleCreateTask()}
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Gắn với yêu cầu *</label>
            <select
              value={taskRequestId}
              onChange={(e) => setTaskRequestId(e.target.value)}
              className="vdr-input"
            >
              {requests.map((req) => (
                <option key={req.id} value={req.id}>
                  {req.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Tên công việc *</label>
            <input
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Ví dụ: Rà soát lại danh sách ghi chú"
              className="vdr-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Ghi chú hướng dẫn</label>
            <textarea
              rows={2}
              value={taskInstructions}
              onChange={(e) => setTaskInstructions(e.target.value)}
              placeholder="Mô tả ngắn gọn cách thực hiện..."
              className="w-full rounded-[10px] border border-[#E7E9E1] bg-white p-2.5 text-[13px] focus:border-[#65734B] focus:outline-none"
            />
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
};

interface PersonalLiveWorkflow {
  id: string;
  name: string;
  request_type: string;
  publishedVersionId: string | null;
  status: string;
  nodes: VisualStepNode[];
}

interface PersonalLiveRun {
  id: string;
  status: string;
  startedAt: string;
}

/**
 * 2. Không gian Quy trình Tự động Cá nhân (`/personal/automation`)
 * Hoàn toàn trực quan — không hiển thị mã bước kỹ thuật hay mã lỗi backend.
 */
export const PersonalAutomationScreen: React.FC = () => {
  const { personalEmailVerified, notify } = useWorkspace();
  const [tab, setTab] = useState<'workflows' | 'runs'>('workflows');
  const [mockRunStatus, setMockRunStatus] = useState<'RUNNING' | 'PAUSED' | 'CANCELLED'>('RUNNING');
  const [isCreatingWorkflow, setIsCreatingWorkflow] = useState(false);
  const [startingWfId, setStartingWfId] = useState<string | null>(null);
  const [controllingRunId, setControllingRunId] = useState<string | null>(null);
  const [workflows, setWorkflows] = useState<PersonalLiveWorkflow[]>([]);
  const [runs, setRuns] = useState<PersonalLiveRun[]>([]);
  const [latestRequestId, setLatestRequestId] = useState<string>('');

  const loadAutomationData = useCallback(async () => {
    if (API_CONFIG.useMockData || !personalEmailVerified) return;
    const [wfRes, runRes, reqRes] = await Promise.allSettled([
      personalApi.listWorkflows(),
      personalApi.listRuns(),
      personalApi.listRequests(),
    ]);

    if (wfRes.status === 'fulfilled' && Array.isArray(wfRes.value.items)) {
      setWorkflows(
        wfRes.value.items.map((raw) => {
          const w = asRec(raw);
          const versions = Array.isArray(w.versions) ? w.versions : [];
          const pubVer = versions.find((v) => asStr(asRec(v).status) === 'PUBLISHED') ?? versions[0];
          const pubRec = asRec(pubVer);
          const graph = asRec(pubRec.graph);
          const nodes = Array.isArray(graph.nodes) ? (graph.nodes as VisualStepNode[]) : [];
          return {
            id: asStr(w.id),
            name: asStr(w.name),
            request_type: humanizeRequestType(w.request_type),
            publishedVersionId: asStr(pubRec.id) || null,
            status: asStr(pubRec.status, 'DRAFT'),
            nodes,
          };
        })
      );
    }

    if (runRes.status === 'fulfilled' && Array.isArray(runRes.value.items)) {
      setRuns(
        runRes.value.items.map((raw) => {
          const r = asRec(raw);
          return {
            id: asStr(r.id),
            status: asStr(r.status, 'QUEUED'),
            startedAt: formatFriendlyDate(r.created_at),
          };
        })
      );
    }

    if (reqRes.status === 'fulfilled' && Array.isArray(reqRes.value.items) && reqRes.value.items.length > 0) {
      setLatestRequestId(asStr(asRec(reqRes.value.items[0]).id));
    }
  }, [personalEmailVerified]);

  useEffect(() => {
    void loadAutomationData();
  }, [loadAutomationData]);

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
        throw new Error('Hãy tạo ít nhất một yêu cầu cá nhân trước để AI dựng quy trình.');
      }

      const proposal = await personalApi.proposeWorkflow({
        request_id: request.id,
        goal: 'Tạo quy trình tự động an toàn cho yêu cầu cá nhân.',
      });
      const graph = proposal.proposed_graph;
      const validation = proposal.validation_report as Record<string, unknown> | undefined;
      if (!graph || typeof graph !== 'object' || Array.isArray(graph) || validation?.valid !== true) {
        throw new Error('Phương án quy trình cần được kiểm tra lại trước khi kích hoạt.');
      }

      const title = asStr(request.title, 'Công việc cá nhân').slice(0, 48);
      const name = `Quy trình tự động: ${title}`;
      const workflow = await apiRequest<Record<string, unknown>>('/personal/workflows', {
        method: 'POST',
        body: {
          code: `personal-flow-${Date.now()}`,
          name,
          description: 'Quy trình tự động hóa được thiết kế bởi trợ lý AI.',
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
        throw new Error('Không thể khởi tạo phiên bản quy trình.');
      }

      await personalApi.publishWorkflowVersion(workflow.id, version.id);
      await loadAutomationData();
      notify({ type: 'success', title: `Đã tạo và kích hoạt "${name}"` });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setIsCreatingWorkflow(false);
    }
  };

  const handleStartLiveRun = async (wf: PersonalLiveWorkflow) => {
    if (!wf.publishedVersionId || !latestRequestId) {
      notify({
        type: 'error',
        title: 'Chưa có yêu cầu gắn kèm để khởi chạy quy trình này',
      });
      return;
    }
    setStartingWfId(wf.id);
    try {
      await personalApi.startRun({
        request_id: latestRequestId,
        workflow_version_id: wf.publishedVersionId,
      });
      await loadAutomationData();
      setTab('runs');
      notify({ type: 'success', title: `Đã khởi chạy "${wf.name}"` });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setStartingWfId(null);
    }
  };

  const handleControlRun = async (runId: string, action: 'pause' | 'resume' | 'cancel') => {
    setControllingRunId(runId);
    try {
      if (!API_CONFIG.useMockData) {
        await personalApi.controlRun(runId, action, `Điều khiển từ giao diện người dùng`);
        await loadAutomationData();
      } else {
        setMockRunStatus(action === 'pause' ? 'PAUSED' : action === 'resume' ? 'RUNNING' : 'CANCELLED');
      }
      notify({
        type: action === 'cancel' ? 'warning' : 'success',
        title:
          action === 'pause'
            ? 'Đã tạm dừng quy trình'
            : action === 'resume'
            ? 'Đã tiếp tục chạy quy trình'
            : 'Đã hủy lượt chạy',
      });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setControllingRunId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="vdr-h1 text-[#20251D]">Quy trình Tự động Cá nhân</h1>
          <p className="mt-1 text-[13px] text-[#818779]">
            Trực quan hóa từng bước vận hành tự động — trợ lý AI thiết kế sẵn quy trình an toàn cho bạn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E7E9E1] bg-[#F0F2EA] p-1 text-[12.5px]">
            <button
              type="button"
              onClick={() => setTab('workflows')}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                tab === 'workflows' ? 'bg-white text-[#20251D] shadow-card' : 'text-[#5F655A]'
              }`}
            >
              Sơ đồ quy trình ({workflows.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('runs')}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                tab === 'runs' ? 'bg-white text-[#20251D] shadow-card' : 'text-[#5F655A]'
              }`}
            >
              Tiến độ thực thi ({API_CONFIG.useMockData ? 1 : runs.length})
            </button>
          </div>

          {!API_CONFIG.useMockData ? (
            <button
              type="button"
              disabled={!personalEmailVerified || isCreatingWorkflow}
              onClick={() => void handleCreateWorkflow()}
              className="vdr-btn-primary"
            >
              {isCreatingWorkflow ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {isCreatingWorkflow ? 'AI đang dựng quy trình…' : 'AI dựng quy trình mới'}
            </button>
          ) : null}
        </div>
      </div>

      {tab === 'workflows' ? (
        <div className="space-y-4">
          {workflows.length === 0 ? (
            <PanelCard
              title="Chưa có quy trình tự động nào"
              subtitle="Bấm nút 'AI dựng quy trình mới' để trợ lý AI tự thiết kế luồng xử lý từ yêu cầu gần nhất của bạn."
              icon={<GitBranch className="h-4 w-4" />}
              accent="olive"
            >
              <VisualPipelineCanvas
                nodes={[
                  { type: 'TRIGGER', name: 'Tiếp nhận việc' },
                  { type: 'AI_ANALYSIS', name: 'AI phân tích' },
                  { type: 'HUMAN_TASK', name: 'Tạo đầu việc' },
                  { type: 'VERIFICATION', name: 'Kiểm chứng' },
                  { type: 'END', name: 'Hoàn tất' },
                ]}
              />
            </PanelCard>
          ) : (
            workflows.map((wf) => (
              <PanelCard
                key={wf.id}
                title={wf.name}
                subtitle={`Nhóm: ${wf.request_type}`}
                icon={<GitBranch className="h-4 w-4" />}
                accent="olive"
                badge={
                  <StatusBadge tone={wf.status === 'PUBLISHED' ? 'teal' : 'neutral'}>
                    {wf.status === 'PUBLISHED' ? 'Sẵn sàng chạy' : 'Bản nháp'}
                  </StatusBadge>
                }
                action={
                  wf.status === 'PUBLISHED' && wf.publishedVersionId ? (
                    <button
                      type="button"
                      disabled={!personalEmailVerified || startingWfId === wf.id || !latestRequestId}
                      onClick={() => void handleStartLiveRun(wf)}
                      className="vdr-btn-primary h-8 px-3 text-[12px]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {startingWfId === wf.id ? 'Đang khởi chạy…' : 'Khởi chạy'}
                    </button>
                  ) : null
                }
              >
                <VisualPipelineCanvas nodes={wf.nodes} />
              </PanelCard>
            ))
          )}
        </div>
      ) : !API_CONFIG.useMockData ? (
        <PanelCard title="Tiến độ các lượt chạy tự động">
          {runs.length === 0 ? (
            <p className="text-[13px] text-[#818779]">
              Chưa có lượt chạy nào. Hãy bấm "Khởi chạy" trên một quy trình đã sẵn sàng.
            </p>
          ) : (
            <div className="divide-y divide-[#E7E9E1]">
              {runs.map((run, index) => {
                const st = run.status.toUpperCase();
                const statusInfo = humanizeRunStatus(st);
                const isTerminal = st === 'COMPLETED' || st === 'CANCELLED' || st === 'FAILED';
                const isPaused = st === 'PAUSED';
                return (
                  <div
                    key={run.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                  >
                    <div>
                      <p className="text-[13.5px] font-medium text-[#20251D]">
                        Lượt tự động #{runs.length - index}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[#818779]">
                        Bắt đầu: {run.startedAt}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge dot tone={statusInfo.tone}>
                        {statusInfo.label}
                      </StatusBadge>
                      {isPaused ? (
                        <button
                          type="button"
                          disabled={!personalEmailVerified || controllingRunId === run.id}
                          onClick={() => void handleControlRun(run.id, 'resume')}
                          className="vdr-btn-primary h-8 px-2.5 text-[12px]"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Tiếp tục
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!personalEmailVerified || isTerminal || controllingRunId === run.id}
                          onClick={() => void handleControlRun(run.id, 'pause')}
                          className="vdr-btn-secondary h-8 px-2.5 text-[12px]"
                        >
                          <Pause className="h-3.5 w-3.5" />
                          Tạm dừng
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!personalEmailVerified || isTerminal || controllingRunId === run.id}
                        onClick={() => void handleControlRun(run.id, 'cancel')}
                        className="vdr-btn-danger-outline h-8 px-2.5 text-[12px]"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Hủy
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </PanelCard>
      ) : (
        <PanelCard
          title="Tiến độ thực thi mẫu"
          badge={
            <StatusBadge
              dot
              tone={mockRunStatus === 'RUNNING' ? 'blue' : mockRunStatus === 'PAUSED' ? 'amber' : 'coral'}
            >
              {humanizeRunStatus(mockRunStatus).label}
            </StatusBadge>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            {mockRunStatus === 'PAUSED' ? (
              <button
                type="button"
                disabled={!personalEmailVerified}
                onClick={() => void handleControlRun('mock-run', 'resume')}
                className="vdr-btn-primary h-9 px-3 text-[12.5px]"
              >
                <Play className="h-3.5 w-3.5" />
                Tiếp tục
              </button>
            ) : (
              <button
                type="button"
                disabled={!personalEmailVerified || mockRunStatus === 'CANCELLED'}
                onClick={() => void handleControlRun('mock-run', 'pause')}
                className="vdr-btn-secondary h-9 px-3 text-[12.5px]"
              >
                <Pause className="h-3.5 w-3.5" />
                Tạm dừng
              </button>
            )}
            <button
              type="button"
              disabled={!personalEmailVerified || mockRunStatus === 'CANCELLED'}
              onClick={() => void handleControlRun('mock-run', 'cancel')}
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
 * 3. Xác nhận hành động an toàn (`/personal/approvals`)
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
        <h1 className="vdr-h1 text-[#20251D]">Xác nhận hành động quan trọng</h1>
        <p className="mt-1 text-[13px] text-[#818779]">
          Rà soát các bước có thay đổi quan trọng trước khi trợ lý AI tiếp tục thực hiện.
        </p>
      </div>

      <div className="space-y-3">
        {personalApprovals.length === 0 ? (
          <PanelCard title="Danh sách chờ xác nhận">
            <p className="text-[13px] text-[#818779]">
              Không có hành động nào đang chờ bạn xác nhận.
            </p>
          </PanelCard>
        ) : null}
        {personalApprovals.map((a) => (
          <PanelCard
            key={a.id}
            title={a.title}
            subtitle={humanizeRiskLevel(a.risk_label).label}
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
                {a.status === 'APPROVED'
                  ? 'Đã đồng ý'
                  : a.status === 'REJECTED'
                  ? 'Đã từ chối'
                  : 'Chờ xác nhận'}
              </StatusBadge>
            }
          >
            <div className="space-y-3">
              <p className="inline-flex items-center gap-1.5 text-[12px] text-[#5F655A]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#596A40]" />
                Thông số thao tác đã được khóa an toàn chống thay đổi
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
                      onClick={() => void handleDecide(a.id, a.parameter_hash, 'REJECTED')}
                      className="vdr-btn-danger-outline"
                    >
                      Từ chối
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecide(a.id, a.parameter_hash, 'APPROVED')}
                      className="vdr-btn-primary"
                    >
                      Xác nhận thực hiện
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
 * 4. Bộ nhớ & Quyền riêng tư (`/personal/privacy`)
 */
export const PersonalPrivacyScreen: React.FC = () => {
  const navigate = useNavigate();
  const { user, personalEmailVerified, updatePersonalWorkspaceLabel, notify } = useWorkspace();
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
  const [workspaceName, setWorkspaceName] = useState(() =>
    API_CONFIG.useMockData ? 'Không gian cá nhân' : user.department_name || 'Không gian cá nhân'
  );
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePhrase, setDeletePhrase] = useState('');

  useEffect(() => {
    if (!API_CONFIG.useMockData && user.department_name) {
      setWorkspaceName(user.department_name);
    }
  }, [user.department_name]);

  useEffect(() => {
    if (API_CONFIG.useMockData) return;
    personalApi
      .listHistory()
      .then((res) => {
        if (Array.isArray(res.items)) {
          setHistory(
            res.items.map((raw) => {
              const obj = asRec(raw);
              return {
                id: asStr(obj.id),
                occurred_at: formatFriendlyDate(obj.occurred_at),
                action: humanizeHistoryAction(obj.event_type || obj.action),
                summary: asStr(obj.summary),
              };
            })
          );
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
      notify({ type: 'info', title: `Đã tìm thấy kết quả phù hợp cho "${query.trim()}"` });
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
        const created = (await personalApi.createMemory({
          title: newMemTitle.trim(),
          content: newMemContent.trim(),
          memory_class: 'KNOWLEDGE_MEMORY',
        })) as unknown as PersonalMemoryItem;
        setMemories((prev) => [created, ...prev]);
      } else {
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
      }
      setNewMemTitle('');
      setNewMemContent('');
      notify({ type: 'success', title: 'Đã lưu ghi nhớ mới vào bộ nhớ riêng' });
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
      triggerJsonDownload('du-lieu-ca-nhan-vadiras.json', payload);
      notify({ type: 'success', title: 'Đã tải xuống bản sao lưu dữ liệu cá nhân' });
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
            Lưu giữ ghi nhớ cá nhân, xem nhật ký hoạt động và toàn quyền kiểm soát dữ liệu của bạn.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Phân mục bộ nhớ và quyền riêng tư"
          className="inline-flex rounded-xl border border-[#E7E9E1] bg-[#F0F2EA] p-1 text-[12.5px]"
        >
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
              role="tab"
              aria-selected={tab === t.id}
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
            <form onSubmit={(e) => void handleMemorySearch(e)} className="relative mb-4">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#818779]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm kiếm thông minh trong ghi nhớ của bạn..."
                className="vdr-input pl-8"
              />
            </form>
            <div className="divide-y divide-[#E7E9E1]">
              {memories.length === 0 ? (
                <p className="py-4 text-[13px] text-[#818779]">
                  Chưa có ghi nhớ nào. Hãy thêm mới ở cột bên cạnh hoặc nhập từ khóa để tìm.
                </p>
              ) : null}
              {memories.map((m) => (
                <div key={m.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium text-[#20251D]">{m.title}</p>
                    <span className="text-[11.5px] text-[#818779]">
                      {formatFriendlyDate(m.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-[12.5px] text-[#5F655A]">{m.content}</p>
                </div>
              ))}
            </div>
          </PanelCard>

          <PanelCard className="md:col-span-6 xl:col-span-5" title="Thêm ghi nhớ mới">
            <form onSubmit={(e) => void handleCreateMemory(e)} className="space-y-3">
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
                  placeholder="Nội dung kinh nghiệm, hướng dẫn hoặc tài liệu riêng của bạn..."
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
          subtitle="Ghi nhận toàn bộ thao tác gần đây trong không gian riêng của bạn."
          icon={<History className="h-4 w-4" />}
          accent="blue"
        >
          <div className="divide-y divide-[#E7E9E1]">
            {history.length === 0 ? (
              <p className="py-4 text-[13px] text-[#818779]">Chưa có hoạt động nào.</p>
            ) : null}
            {history.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-[13px]"
              >
                <div>
                  <p className="font-medium text-[#20251D]">{h.summary}</p>
                  <p className="text-[12px] text-[#818779]">{h.action}</p>
                </div>
                <span className="text-[12px] text-[#5F655A]">{h.occurred_at}</span>
              </div>
            ))}
          </div>
        </PanelCard>
      ) : (
        <div className="space-y-4">
          <PanelCard title="Tên không gian làm việc">
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                aria-label="Tên không gian cá nhân"
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                className="vdr-input flex-1"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    const clean = workspaceName.trim();
                    if (!API_CONFIG.useMockData) {
                      await personalApi.patchWorkspace({ workspace_name: clean });
                    }
                    updatePersonalWorkspaceLabel(clean);
                    notify({ type: 'success', title: 'Đã cập nhật tên không gian cá nhân' });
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

          <PanelCard title="Sao lưu & Kiểm soát tài khoản" accent="coral">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void handleExportJson()} className="vdr-btn-secondary">
                  <Download className="h-4 w-4" />
                  Tải bản sao lưu dữ liệu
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
                Đóng không gian cá nhân
              </button>
            </div>
          </PanelCard>
        </div>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Yêu cầu đóng không gian cá nhân?"
        description='Dữ liệu sẽ được lưu trữ an toàn trong 30 ngày trước khi xóa vĩnh viễn. Tài khoản doanh nghiệp hoặc khách hàng (nếu có) vẫn được giữ nguyên. Nhập chữ "DELETE" để xác nhận.'
        confirmLabel="Xác nhận đóng"
        tone="danger"
        onCancel={() => {
          setDeleteOpen(false);
          setDeletePhrase('');
        }}
        onConfirm={async () => {
          if (deletePhrase.trim() !== 'DELETE') {
            notify({ type: 'error', title: 'Vui lòng nhập chính xác chữ DELETE' });
            return;
          }
          try {
            if (!API_CONFIG.useMockData) {
              const res = await personalApi.requestWorkspaceDeletion('DELETE');
              notify({
                type: 'warning',
                title: 'Đã tiếp nhận yêu cầu đóng không gian cá nhân',
                description: res.user_account_preserved
                  ? 'Các không gian làm việc khác của bạn vẫn được giữ nguyên.'
                  : undefined,
              });
              navigate('/login', { replace: true });
            } else {
              notify({
                type: 'warning',
                title: 'Đã tiếp nhận yêu cầu đóng không gian cá nhân (lưu trữ 30 ngày)',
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
