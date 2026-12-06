import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Copy,
  FileCheck2,
  GitCommitHorizontal,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Terminal,
  XCircle,
} from 'lucide-react';
import { businessApi } from '../../api/business';
import { API_CONFIG, getErrorUserMessage, openAuthenticatedSSE } from '../../api/client';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { WorkflowRunItem, WorkflowRunStatus } from '../../types/backend';
import { BentoGrid, ExpandablePanel, PanelCard } from '../../components/bento';
import {
  ConfirmDialog,
  ExecutionStepCard,
  SseConnectionState,
  SseStatusPill,
} from '../../components/motion';
import { StatusBadge } from '../../components/shell/StatusBadge';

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

function asNum(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const p = Number(val);
    if (Number.isFinite(p)) return p;
  }
  return fallback;
}

function formatTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function mapStepState(rawStatus: string): WorkflowRunItem['steps'][number]['state'] {
  const s = rawStatus.toUpperCase();
  if (s === 'COMPLETED' || s === 'SUCCEEDED') return 'completed';
  if (s === 'RUNNING' || s === 'ACTIVE' || s === 'IN_PROGRESS') return 'active';
  if (s.startsWith('WAITING') || s === 'PAUSED') return 'waiting';
  if (s === 'FAILED' || s === 'CANCELLED' || s === 'TIMED_OUT' || s === 'ERROR') return 'failed';
  return 'pending';
}

function mapEventTone(eventType: string): 'olive' | 'amber' | 'danger' {
  const lower = eventType.toLowerCase();
  if (lower.includes('fail') || lower.includes('error') || lower.includes('cancel')) return 'danger';
  if (lower.includes('wait') || lower.includes('pause') || lower.includes('replan') || lower.includes('approv')) {
    return 'amber';
  }
  return 'olive';
}

function mergeGraphNodesIntoSteps(
  existingSteps: WorkflowRunItem['steps'],
  workflowDetail: Record<string, unknown>,
  workflowVersionId: string
): { steps: WorkflowRunItem['steps']; workflowName?: string; workflowCode?: string } {
  const versions = Array.isArray(workflowDetail.versions) ? workflowDetail.versions : [];
  const matchedVersion =
    versions.find((v) => asStr(asRec(v).id) === workflowVersionId) ??
    versions.find((v) => asStr(asRec(v).status).toUpperCase() === 'PUBLISHED') ??
    versions[0];
  const verRec = asRec(matchedVersion);
  const graph = asRec(verRec.graph_json ?? verRec.graph);
  const rawNodes = Array.isArray(graph.nodes) ? graph.nodes : [];
  if (rawNodes.length === 0) {
    return {
      steps: existingSteps,
      workflowName: asStr(workflowDetail.name) || undefined,
      workflowCode: asStr(workflowDetail.code) || undefined,
    };
  }

  const runByNodeId = new Map(existingSteps.map((s) => [s.node_id, s]));
  const merged: WorkflowRunItem['steps'] = rawNodes.map((n, idx) => {
    const node = asRec(n);
    const nodeId = asStr(node.id, `node-${idx + 1}`);
    const nodeLabel = asStr(node.name || node.label || node.type || nodeId, `Bước ${idx + 1}`);
    const executed = runByNodeId.get(nodeId);
    if (executed) {
      return {
        ...executed,
        index: String(idx + 1).padStart(2, '0'),
        label: nodeLabel,
      };
    }
    return {
      index: String(idx + 1).padStart(2, '0'),
      node_id: nodeId,
      label: nodeLabel,
      state: 'pending',
      meta_text: 'CHỜ TỚI LƯỢT',
    };
  });

  // Giữ lại các bước đã chạy nếu không trùng ID trong đồ thị (ví dụ sau replan)
  const seen = new Set(merged.map((s) => s.node_id));
  for (const step of existingSteps) {
    if (!seen.has(step.node_id)) {
      merged.push({
        ...step,
        index: String(merged.length + 1).padStart(2, '0'),
      });
    }
  }

  return {
    steps: merged,
    workflowName: asStr(workflowDetail.name) || undefined,
    workflowCode: asStr(workflowDetail.code) || undefined,
  };
}

function mapDetailToRun(
  raw: Record<string, unknown>,
  baseRun?: WorkflowRunItem
): WorkflowRunItem {
  const rawSteps = Array.isArray(raw.node_runs)
    ? raw.node_runs
    : Array.isArray(raw.node_executions)
    ? raw.node_executions
    : Array.isArray(raw.steps)
    ? raw.steps
    : null;

  const steps: WorkflowRunItem['steps'] = rawSteps
    ? rawSteps.map((s, idx) => {
        const obj = asRec(s);
        const statusStr = asStr(obj.status || obj.state, 'PENDING');
        return {
          index: String(idx + 1).padStart(2, '0'),
          node_id: asStr(obj.node_id || obj.id, `node-${idx + 1}`),
          label: asStr(obj.label || obj.node_name || obj.node_type || obj.node_id, `Bước ${idx + 1}`),
          state: mapStepState(statusStr),
          meta_text: asStr(obj.meta_text || obj.status || obj.node_type, statusStr),
        };
      })
    : baseRun?.steps ?? [];

  const rawTimeline = Array.isArray(raw.timeline)
    ? raw.timeline
    : Array.isArray(raw.events)
    ? raw.events
    : null;

  const timeline: WorkflowRunItem['timeline'] = rawTimeline
    ? rawTimeline.map((e, idx) => {
        const ev = asRec(e);
        const evType = asStr(ev.event_type || ev.type || ev.title, 'Cập nhật thực thi');
        return {
          id: asStr(ev.id || ev.event_id, `ev-${idx}`),
          time: formatTime(asStr(ev.occurred_at || ev.created_at || ev.time)),
          tone: mapEventTone(evType),
          title: asStr(ev.title || ev.event_type, evType),
          detail: asStr(ev.detail || ev.message || ev.summary || ev.node_id),
        };
      })
    : baseRun?.timeline ?? [];

  const id = asStr(raw.id || raw.run_id, baseRun?.id ?? '');

  return {
    id,
    temporal_workflow_id: asStr(raw.temporal_workflow_id, baseRun?.temporal_workflow_id ?? id),
    workflow_code: asStr(raw.workflow_code, baseRun?.workflow_code ?? 'WF'),
    workflow_name: asStr(raw.workflow_name, baseRun?.workflow_name ?? 'Quy trình vận hành'),
    workflow_version_id: asStr(raw.workflow_version_id, baseRun?.workflow_version_id ?? ''),
    version_number: asNum(raw.version_number, baseRun?.version_number ?? 1),
    request_number: asStr(raw.request_number || raw.request_id, baseRun?.request_number ?? '—'),
    idempotency_key: asStr(raw.idempotency_key, baseRun?.idempotency_key ?? '—'),
    correlation_id: asStr(raw.correlation_id, baseRun?.correlation_id ?? '—'),
    started_at: raw.started_at
      ? formatTime(asStr(raw.started_at))
      : baseRun?.started_at ?? '—',
    finished_at: raw.finished_at
      ? formatTime(asStr(raw.finished_at))
      : baseRun?.finished_at ?? null,
    status: (asStr(raw.status, baseRun?.status ?? 'RUNNING') as WorkflowRunStatus),
    replan_count: asNum(raw.replan_count, baseRun?.replan_count ?? 0),
    max_replans: asNum(raw.max_replans, baseRun?.max_replans ?? 3),
    pending_approval_id:
      asStr(raw.pending_approval_id) || baseRun?.pending_approval_id || undefined,
    steps,
    timeline,
    evidence: baseRun?.evidence ?? [],
  };
}

function mapEvidenceItems(
  raw: unknown,
  fallbackRequestNumber: string
): WorkflowRunItem['evidence'] {
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(asRec(raw).items)
    ? (asRec(raw).items as unknown[])
    : Array.isArray(asRec(raw).data)
    ? (asRec(raw).data as unknown[])
    : [];

  return list.map((item, idx) => {
    const ev = asRec(item);
    return {
      id: asStr(ev.id || ev.evidence_id, `evi-${idx}`),
      name: asStr(ev.name || ev.artifact_type || ev.title || ev.kind, `Bằng chứng #${idx + 1}`),
      request_number: asStr(ev.request_number || ev.request_id, fallbackRequestNumber),
      visibility:
        asStr(ev.visibility) === 'CUSTOMER_VISIBLE'
          ? ('CUSTOMER_VISIBLE' as const)
          : ('INTERNAL_ONLY' as const),
      content_hash: asStr(ev.content_hash || ev.sha256, '—'),
      is_fresh: Boolean(ev.is_fresh ?? true),
    };
  });
}

export const ExecutionDetailScreen: React.FC = () => {
  const {
    runs,
    approvals,
    activeRunId,
    controlRun,
    setEnterpriseRoute,
    openApprovalDetail,
    hasPermission,
    notify,
  } = useWorkspace();

  const useMock = API_CONFIG.useMockData;
  const contextRun = runs.find((r) => r.id === activeRunId) ?? runs[0];
  const targetRunId = activeRunId || contextRun?.id || '';

  const [liveRunDetail, setLiveRunDetail] = useState<WorkflowRunItem | null>(null);
  const [liveEvidence, setLiveEvidence] = useState<WorkflowRunItem['evidence'] | null>(null);
  const [liveEvents, setLiveEvents] = useState<WorkflowRunItem['timeline']>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [streamTab, setStreamTab] = useState<'timeline' | 'replan'>('timeline');
  const [sseState, setSseState] = useState<SseConnectionState>(
    useMock
      ? contextRun?.status === 'COMPLETED' || contextRun?.status === 'CANCELLED'
        ? 'disconnected'
        : 'live'
      : 'connecting'
  );
  const [cancelOpen, setCancelOpen] = useState(false);
  const [replanOpen, setReplanOpen] = useState(false);
  const [replanReason, setReplanReason] = useState('');
  const [replanStrategy, setReplanStrategy] = useState<'verify' | 'ai_recheck' | 'escalate'>('verify');

  // Fetch real run detail + evidence when !useMockData
  useEffect(() => {
    if (useMock || !targetRunId) {
      setLiveRunDetail(null);
      setLiveEvidence(null);
      setLiveEvents([]);
      return;
    }

    let cancelled = false;
    setLoadingDetail(true);
    setLiveEvents([]);

    Promise.allSettled([
      businessApi.getWorkflowRun(targetRunId),
      businessApi.getRunEvidence(targetRunId),
    ]).then(([runRes, eviRes]) => {
      if (cancelled) return;
      if (runRes.status === 'fulfilled') {
        const rawRun = asRec(runRes.value);
        const mapped = mapDetailToRun(rawRun, contextRun);
        setLiveRunDetail(mapped);
        if (eviRes.status === 'fulfilled') {
          setLiveEvidence(mapEvidenceItems(eviRes.value, mapped.request_number));
        }

        // Nạp đầy đủ đồ thị các bước (ví dụ đủ 7/7 bước) để hiển thị cả các bước sắp chạy (PENDING)
        const wfDefId = asStr(rawRun.workflow_definition_id);
        if (wfDefId) {
          businessApi
            .getWorkflow(wfDefId)
            .then((wfDetail) => {
              if (cancelled) return;
              const merged = mergeGraphNodesIntoSteps(
                mapped.steps,
                asRec(wfDetail),
                mapped.workflow_version_id
              );
              setLiveRunDetail((prev) =>
                prev
                  ? {
                      ...prev,
                      workflow_name: merged.workflowName ?? prev.workflow_name,
                      workflow_code: merged.workflowCode ?? prev.workflow_code,
                      steps: merged.steps,
                    }
                  : prev
              );
            })
            .catch(() => {
              // Giữ nguyên danh sách bước đã chạy nếu không tải được chi tiết định nghĩa quy trình
            });
        }
      } else {
        const parsed = getErrorUserMessage(runRes.reason);
        notify({ type: 'error', title: parsed.title, description: parsed.description });
      }
      if (eviRes.status === 'fulfilled' && runRes.status !== 'fulfilled') {
        setLiveEvidence(mapEvidenceItems(eviRes.value, contextRun?.request_number ?? '—'));
      }
      setLoadingDetail(false);
    });

    return () => {
      cancelled = true;
    };
  }, [useMock, targetRunId]);

  // Open real authenticated SSE stream when !useMockData
  useEffect(() => {
    if (useMock || !targetRunId) return;

    const controller = new AbortController();
    setSseState('connecting');

    void openAuthenticatedSSE({
      path: `/workflow-runs/${targetRunId}/events`,
      signal: controller.signal,
      onStateChange: (nextState) => {
        if (!controller.signal.aborted) {
          setSseState(nextState);
        }
      },
      onEvent: (eventType, payload, eventId) => {
        const obj = asRec(payload);
        const resolvedType = asStr(obj.event_type || obj.type, eventType || 'event');
        const id = eventId || asStr(obj.event_id || obj.id) || `sse-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
        const time = formatTime(asStr(obj.occurred_at || obj.created_at || obj.timestamp, new Date().toISOString()));
        const title = asStr(obj.title || obj.event_type || eventType, 'Sự kiện thực thi');
        const detail =
          asStr(obj.detail || obj.message || obj.summary) ||
          (obj.node_id ? `Node: ${asStr(obj.node_id)} · ${asStr(obj.status || resolvedType)}` : resolvedType);

        setLiveEvents((prev) => {
          if (prev.some((e) => e.id === id)) return prev;
          return [
            {
              id,
              time,
              tone: mapEventTone(resolvedType),
              title,
              detail,
            },
            ...prev,
          ];
        });

        // Update run status/steps if payload includes run/node status
        const nextStatus = asStr(obj.run_status || obj.workflow_status);
        const nodeId = asStr(obj.node_id);
        const nodeStatus = asStr(obj.node_status || obj.status);
        if (nextStatus || (nodeId && nodeStatus)) {
          setLiveRunDetail((prev) => {
            if (!prev) return prev;
            const updatedSteps =
              nodeId && nodeStatus
                ? prev.steps.map((s) =>
                    s.node_id === nodeId
                      ? { ...s, state: mapStepState(nodeStatus), meta_text: nodeStatus }
                      : s
                  )
                : prev.steps;
            return {
              ...prev,
              status: nextStatus ? (nextStatus as WorkflowRunStatus) : prev.status,
              steps: updatedSteps,
            };
          });
        }
      },
      onError: () => {
        // Handled via onStateChange ('reconnecting' | 'disconnected')
      },
    }).catch(() => {
      if (!controller.signal.aborted) {
        setSseState('disconnected');
      }
    });

    return () => {
      controller.abort();
    };
  }, [useMock, targetRunId]);

  // Merge contextRun + liveRunDetail + liveEvidence + liveEvents
  const run = useMemo<WorkflowRunItem | null>(() => {
    const base = useMock ? contextRun : liveRunDetail ?? contextRun;
    if (!base) return null;
    if (useMock) return base;

    const mergedTimeline = [...liveEvents];
    for (const ev of base.timeline) {
      if (!mergedTimeline.some((x) => x.id === ev.id)) {
        mergedTimeline.push(ev);
      }
    }

    return {
      ...base,
      status: contextRun?.status && liveRunDetail ? liveRunDetail.status : base.status,
      timeline: mergedTimeline,
      evidence: liveEvidence ?? base.evidence,
    };
  }, [useMock, contextRun, liveRunDetail, liveEvents, liveEvidence]);

  const linkedApproval = useMemo(() => {
    if (!run?.pending_approval_id) return null;
    return approvals.find((a) => a.id === run.pending_approval_id) ?? null;
  }, [approvals, run?.pending_approval_id]);

  if (!run) {
    return (
      <div className="space-y-5">
        <PanelCard>
          <div className="flex flex-col items-center justify-center py-14 text-center">
            {loadingDetail ? (
              <>
                <Loader2 className="h-6 w-6 animate-spin text-[#65734B]" />
                <p className="mt-3 text-[13.5px] text-[#5F655A]">
                  Đang tải chi tiết lượt thực thi {targetRunId}...
                </p>
              </>
            ) : (
              <>
                <p className="font-heading text-[16px] font-semibold text-[#20251D]">
                  Chưa có lượt thực thi nào được chọn
                </p>
                <p className="mt-1 text-[13px] text-[#818779]">
                  Khởi chạy một quy trình từ Danh mục quy trình để theo dõi tiến trình và luồng sự kiện trực tiếp.
                </p>
                <button
                  type="button"
                  onClick={() => setEnterpriseRoute('workflows')}
                  className="vdr-btn-primary mt-4"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Về danh sách quy trình
                </button>
              </>
            )}
          </div>
        </PanelCard>
      </div>
    );
  }

  const canControl = hasPermission('requests:update') || hasPermission('workflows:manage');
  const isTerminal = ['COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'CANCELLED', 'TIMED_OUT'].includes(
    run.status
  );

  const completedSteps = run.steps.filter((s) => s.state === 'completed').length;
  const waitingSteps = run.steps.filter((s) => s.state === 'waiting' || s.state === 'active').length;
  const currentStepNum =
    run.steps.length > 0
      ? Math.min(run.steps.length, completedSteps + (waitingSteps > 0 ? 1 : 0))
      : 0;

  const copyText = (val: string, label: string) => {
    navigator.clipboard?.writeText(val).catch(() => undefined);
    notify({ type: 'info', title: `Đã sao chép ${label}` });
  };

  const runStatusTone =
    run.status === 'COMPLETED'
      ? 'teal'
      : run.status === 'CANCELLED' || run.status === 'FAILED'
      ? 'coral'
      : run.status === 'WAITING_APPROVAL' || run.status === 'PAUSED'
      ? 'amber'
      : 'blue';

  const runStatusLabel =
    run.status === 'WAITING_APPROVAL'
      ? 'Chờ phê duyệt'
      : run.status === 'PAUSED'
      ? 'Đã tạm dừng'
      : run.status === 'COMPLETED'
      ? 'Hoàn thành'
      : run.status === 'CANCELLED'
      ? 'Đã hủy'
      : run.status === 'FAILED'
      ? 'Thất bại'
      : 'Đang chạy';

  return (
    <div className="space-y-5">
      {/* PANEL 1 — Thông tin lượt chạy & Điều khiển */}
      <PanelCard>
        <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-label="Quay lại danh sách quy trình"
                onClick={() => setEnterpriseRoute('workflows')}
                className="vdr-focus-ring flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E9E1] bg-[#F7F8F4] text-[#20251D] hover:bg-[#EEF0E9]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <h1 className="font-heading text-[22px] font-semibold tracking-[-0.02em] text-[#20251D]">
                {run.workflow_name}
              </h1>
              <span className="vdr-technical rounded-md bg-[#F0F2EA] px-2 py-0.5 text-[#5F655A]">
                {run.id}
              </span>
              <StatusBadge dot tone={runStatusTone}>
                {runStatusLabel}
              </StatusBadge>
              <SseStatusPill state={sseState} />
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#818779]">
              <span>
                Yêu cầu liên quan:{' '}
                <button
                  type="button"
                  onClick={() => setEnterpriseRoute('requests')}
                  className="vdr-technical inline-flex items-center gap-0.5 font-medium text-[#535F3D] hover:underline"
                >
                  {run.request_number}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </span>
              <span>·</span>
              <span>Bắt đầu: {run.started_at}</span>
              <span>·</span>
              <span>Phiên bản: v{run.version_number}</span>
            </div>
          </div>

          {canControl && !isTerminal ? (
            <div className="flex flex-wrap items-center gap-2">
              {run.status === 'PAUSED' ? (
                <button
                  type="button"
                  onClick={() => controlRun(run.id, 'resume')}
                  className="vdr-btn-primary"
                >
                  <Play className="h-3.5 w-3.5" />
                  Tiếp tục
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => controlRun(run.id, 'pause')}
                  className="vdr-btn-secondary"
                >
                  <Pause className="h-3.5 w-3.5 text-[#5F655A]" />
                  Tạm dừng
                </button>
              )}

              <button
                type="button"
                disabled={run.replan_count >= run.max_replans}
                onClick={() => setReplanOpen(true)}
                className="vdr-btn-secondary"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#5F655A]" />
                Lập phương án lại ({run.replan_count}/{run.max_replans})
              </button>

              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="vdr-btn-danger-outline"
              >
                <XCircle className="h-3.5 w-3.5" />
                Hủy lượt chạy
              </button>
            </div>
          ) : null}
        </div>
      </PanelCard>

      {/* PANEL 2 — Tiến trình workflow */}
      <PanelCard
        title={
          run.steps.length > 0
            ? `Đang ở bước ${currentStepNum}/${run.steps.length}`
            : 'Tiến trình các bước thực thi'
        }
        subtitle={`${completedSteps} bước đã hoàn thành · ${waitingSteps} bước đang chạy/chờ`}
        icon={<GitCommitHorizontal className="h-4 w-4" strokeWidth={1.75} />}
        accent="blue"
        action={
          <span className="text-[12px] text-[#818779]">Nhấn vào từng bước để xem chi tiết</span>
        }
      >
        {run.steps.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-[#818779]">
            {loadingDetail ? 'Đang tải danh sách node runs...' : 'Chưa có dữ liệu node runs cho lượt thực thi này.'}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-7">
            {run.steps.map((step) => (
              <ExecutionStepCard
                key={step.node_id}
                index={step.index}
                label={step.label}
                metaText={step.meta_text}
                state={step.state}
                onClick={() =>
                  notify({
                    type: 'info',
                    title: `Bước ${step.index}: ${step.label}`,
                    description: `node_id: ${step.node_id} · trạng thái: ${step.meta_text}`,
                  })
                }
              />
            ))}
          </div>
        )}
      </PanelCard>

      {/* Main Modular Grid: Left (Luồng sự kiện + Bằng chứng) / Right (Phê duyệt + Kỹ thuật) */}
      <BentoGrid columns={12}>
        <div className="space-y-5 md:col-span-6 xl:col-span-8">
          {/* PANEL 3 — Luồng sự kiện */}
          <PanelCard
            title="Luồng sự kiện trực tiếp"
            icon={<Activity className="h-4 w-4" strokeWidth={1.75} />}
            accent="blue"
            action={
              <div className="inline-flex rounded-lg border border-[#E7E9E1] bg-[#F0F2EA] p-0.5 text-[12px]">
                <button
                  type="button"
                  onClick={() => setStreamTab('timeline')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors duration-fast ${
                    streamTab === 'timeline'
                      ? 'bg-white text-[#20251D] shadow-card'
                      : 'text-[#5F655A] hover:text-[#20251D]'
                  }`}
                >
                  Sự kiện ({run.timeline.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStreamTab('replan')}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors duration-fast ${
                    streamTab === 'replan'
                      ? 'bg-white text-[#20251D] shadow-card'
                      : 'text-[#5F655A] hover:text-[#20251D]'
                  }`}
                >
                  Lập phương án ({run.replan_count}/{run.max_replans})
                </button>
              </div>
            }
          >
            {streamTab === 'timeline' ? (
              run.timeline.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-[#818779]">
                  Đang lắng nghe luồng sự kiện SSE từ máy chủ...
                </p>
              ) : (
                <div className="space-y-2.5">
                  {run.timeline.map((ev, idx) => (
                    <div
                      key={ev.id}
                      className={`vdr-timeline-reveal flex items-start gap-3.5 rounded-xl px-3.5 py-3 ${
                        idx === 0 && ev.tone === 'amber'
                          ? 'border border-[#F2DCBA] bg-[#FDF5E7]/75'
                          : 'bg-[#F7F8F4]'
                      }`}
                    >
                      <span className="vdr-technical shrink-0 font-semibold text-[#20251D]">
                        {ev.time}
                      </span>
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          ev.tone === 'amber'
                            ? 'bg-[#D6A044]'
                            : ev.tone === 'danger'
                            ? 'bg-[#D56A62]'
                            : 'bg-[#3C9A7B]'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-[#20251D]">{ev.title}</p>
                        <p className="mt-0.5 text-[12.5px] text-[#6C7365]">{ev.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <p className="py-8 text-center text-[13px] text-[#818779]">
                Số lần lập phương án lại đã ghi nhận: {run.replan_count}/{run.max_replans}.
              </p>
            )}
          </PanelCard>

          {/* PANEL 4 — Bằng chứng */}
          <PanelCard
            title="Bằng chứng thực thi"
            subtitle="Kết quả xác minh được phân quyền hiển thị phù hợp cho nội bộ hoặc khách hàng"
            icon={<FileCheck2 className="h-4 w-4" strokeWidth={1.75} />}
            accent="teal"
            badge={<StatusBadge tone="teal">{run.evidence.length} bản ghi</StatusBadge>}
          >
            {run.evidence.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-[#818779]">
                Chưa có bằng chứng thực thi nào được ghi nhận.
              </p>
            ) : (
              <div className="space-y-2.5">
                {run.evidence.map((evi) => (
                  <div
                    key={evi.id}
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] px-3.5 py-3 text-[12.5px]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileCheck2 className="h-4 w-4 shrink-0 text-[#3C9A7B]" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#20251D]">{evi.name}</p>
                        <p className="mt-0.5 text-[11px] text-[#818779]">
                          {evi.request_number} · Đã khóa toàn vẹn
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge
                        tone={evi.visibility === 'CUSTOMER_VISIBLE' ? 'blue' : 'neutral'}
                      >
                        {evi.visibility === 'CUSTOMER_VISIBLE'
                          ? 'Hiển thị khách hàng'
                          : 'Chỉ nội bộ'}
                      </StatusBadge>
                      <StatusBadge tone="teal" dot>
                        {evi.is_fresh ? 'Đã xác minh' : 'Cần đối chiếu'}
                      </StatusBadge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </PanelCard>
        </div>

        {/* Right Column: PANEL 5 (Phê duyệt liên quan) + PANEL 6 (Thông tin kỹ thuật) */}
        <div className="space-y-5 md:col-span-6 xl:col-span-4">
          {/* PANEL 5 — Phê duyệt liên quan */}
          {run.pending_approval_id ? (
            <PanelCard
              title="Phê duyệt liên quan"
              icon={<ShieldAlert className="h-4 w-4" strokeWidth={1.75} />}
              accent="amber"
              badge={<StatusBadge tone="amber" dot>Chờ duyệt</StatusBadge>}
              className="border-t-2 border-t-[#D6A044]"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="vdr-technical font-medium text-[#20251D]">
                    {linkedApproval?.code ?? run.pending_approval_id}
                  </span>
                  <span className="vdr-tnum font-medium text-[#966A1D]">
                    {linkedApproval?.countdown_clock ?? 'Đang chờ'}
                  </span>
                </div>

                <p className="font-heading text-[16px] font-semibold text-[#20251D]">
                  {linkedApproval?.action_label ?? 'Yêu cầu phê duyệt hành động thực thi'}
                </p>

                <div className="space-y-1.5 rounded-xl bg-[#F7F8F4] p-3 text-[12.5px] text-[#5F655A]">
                  <p>
                    Tài nguyên:{' '}
                    <span className="vdr-technical text-[#20251D]">
                      {linkedApproval?.resource_scope ?? 'enterprise'}
                    </span>
                  </p>
                  <p>
                    Thẩm quyền duyệt:{' '}
                    <span className="font-medium text-[#20251D]">
                      {linkedApproval?.required_role ?? 'department_manager'}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openApprovalDetail(run.pending_approval_id!)}
                  className="vdr-btn-primary w-full"
                >
                  Mở hồ sơ phê duyệt
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </PanelCard>
          ) : null}

          {/* PANEL 6 — Thông tin phiên chạy */}
          <ExpandablePanel
            title="Chi tiết phiên thực thi"
            subtitle={`Phiên bản ${run.version_number} · Điều chỉnh ${run.replan_count}/${run.max_replans}`}
            leading={<Terminal className="h-4 w-4 text-[#647FCE]" />}
          >
            <div className="space-y-2.5 text-[12px]">
              {[
                { label: 'Mã lượt chạy', value: run.id || '—', copyable: true },
                {
                  label: 'Phiên bản quy trình',
                  value: `Phiên bản v${run.version_number}`,
                },
                { label: 'Số lần điều chỉnh', value: `${run.replan_count} / ${run.max_replans}` },
                { label: 'Mã tham chiếu hỗ trợ', value: run.correlation_id || '—', copyable: true },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2">
                  <span className="text-[#818779]">{row.label}</span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="vdr-technical text-[#20251D]">{row.value}</span>
                    {row.copyable && row.value !== '—' ? (
                      <button
                        type="button"
                        aria-label={`Sao chép ${row.label}`}
                        onClick={() => copyText(row.value, row.label)}
                        className="rounded p-0.5 text-[#818779] hover:bg-[#E7E9E1] hover:text-[#20251D]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
          </ExpandablePanel>
        </div>
      </BentoGrid>

      <ConfirmDialog
        open={cancelOpen}
        title={`Hủy lượt thực thi ${run.id}?`}
        description="Hành động này sẽ dừng quy trình đang chạy và lưu lại lịch sử kiểm soát."
        confirmLabel="Xác nhận hủy"
        tone="danger"
        onCancel={() => setCancelOpen(false)}
        onConfirm={() => {
          controlRun(run.id, 'cancel');
          setCancelOpen(false);
        }}
      />

      <ConfirmDialog
        open={replanOpen}
        title={`Điều chỉnh lộ trình (${run.replan_count}/${run.max_replans})`}
        description="Nhập lý do (5–1000 ký tự) để hệ thống điều chỉnh lại lộ trình thực thi."
        confirmLabel="Gửi đề xuất"
        onCancel={() => setReplanOpen(false)}
        onConfirm={() => {
          const cleanReason = replanReason.trim();
          if (cleanReason.length < 5) {
            notify({
              type: 'error',
              title: 'Lý do lập phương án lại tối thiểu 5 ký tự',
            });
            return;
          }
          const midNode =
            replanStrategy === 'ai_recheck'
              ? { id: 'ai_recheck', type: 'AI_ANALYSIS', label: 'Phân tích lại bằng AI', config: {} }
              : replanStrategy === 'escalate'
              ? { id: 'escalate', type: 'APPROVAL', label: 'Phê duyệt quản lý', config: {} }
              : { id: 'verify', type: 'VERIFICATION', label: 'Kiểm chứng & rà soát', config: {} };
          const parsedGraph: Record<string, unknown> = {
            nodes: [
              { id: 'start', type: 'TRIGGER', label: 'Khởi phát', config: { source: 'api' } },
              midNode,
              { id: 'done', type: 'END', label: 'Hoàn tất', config: {} },
            ],
            edges: [
              { source: 'start', target: midNode.id },
              { source: midNode.id, target: 'done' },
            ],
          };
          controlRun(run.id, 'replan', cleanReason, parsedGraph);
          setReplanReason('');
          setReplanOpen(false);
        }}
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
              Lý do điều chỉnh lộ trình (5–1000 ký tự) *
            </label>
            <textarea
              rows={2}
              value={replanReason}
              onChange={(e) => setReplanReason(e.target.value)}
              placeholder="Ví dụ: Bổ sung bước kiểm chứng trước khi hoàn tất xử lý..."
              className="w-full rounded-[10px] border border-[#E7E9E1] bg-white p-2.5 text-[13px] text-[#20251D] focus:border-[#65734B] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
              Hướng xử lý bổ sung *
            </label>
            <select
              value={replanStrategy}
              onChange={(e) =>
                setReplanStrategy(e.target.value as 'verify' | 'ai_recheck' | 'escalate')
              }
              className="vdr-input"
            >
              <option value="verify">Thêm bước kiểm chứng & rà soát chất lượng</option>
              <option value="ai_recheck">Phân tích lại bằng AI trước khi tiếp tục</option>
              <option value="escalate">Chuyển cấp quản lý phê duyệt bổ sung</option>
            </select>
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
};
