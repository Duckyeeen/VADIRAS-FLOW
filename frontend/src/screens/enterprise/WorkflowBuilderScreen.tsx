import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Connection,
  Edge,
  Handle,
  MarkerType,
  MiniMap,
  Node,
  NodeProps,
  Position,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Maximize2,
  PanelLeftOpen,
  PanelRightOpen,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { NODE_REGISTRY } from '../../data/fixtures';
import { businessApi } from '../../api/business';
import { API_CONFIG, getErrorUserMessage } from '../../api/client';
import { sanitizeWorkflowGraphSpec } from '../../lib/workflowSanitizer';
import { humanizeStepType } from '../../lib/humanize';
import { useWorkspace } from '../../context/WorkspaceContext';
import { NodeRegistryItem, NodeStepType, RequestType } from '../../types/backend';
import { ConfirmDialog } from '../../components/motion';
import {
  NODE_DRAG_MIME,
  NODE_ICON_META,
  NodeLibrary,
} from '../../components/shell/NodeLibrary';
import { StatusBadge } from '../../components/shell/StatusBadge';

interface StudioNodeData extends Record<string, unknown> {
  stepType: NodeStepType;
  label: string;
  config: Record<string, string | number | boolean>;
}

interface ValidationIssueItem {
  stage: string;
  severity: string;
  code: string;
  message: string;
  node_id?: string | null;
}

interface ValidationReportState {
  valid: boolean;
  stage_results: Record<string, boolean>;
  errors: ValidationIssueItem[];
  warnings: ValidationIssueItem[];
}

const STEP_ICON_ACCENT: Record<NodeStepType, string> = {
  TRIGGER: 'bg-[#EEF2FA] text-[#647FCE]',
  CONDITION: 'bg-[#EEF2E6] text-[#65734B]',
  END: 'bg-[#EAF6F1] text-[#3C9A7B]',
  CLASSIFY: 'bg-[#F2EFFA] text-[#8B78C5]',
  AI_ANALYSIS: 'bg-[#F2EFFA] text-[#8B78C5]',
  AGENT_TASK: 'bg-[#F2EFFA] text-[#8B78C5]',
  HUMAN_TASK: 'bg-[#EEF2FA] text-[#647FCE]',
  APPROVAL: 'bg-[#FDF5E7] text-[#D6A044]',
  NOTIFICATION: 'bg-[#EEF2FA] text-[#647FCE]',
  CONNECTOR_ACTION: 'bg-[#EEF2FA] text-[#647FCE]',
  WAIT_EVENT: 'bg-[#FDF5E7] text-[#D6A044]',
  VERIFICATION: 'bg-[#EAF6F1] text-[#3C9A7B]',
};

const VALID_STEP_TYPES = new Set<string>(Object.keys(STEP_ICON_ACCENT));

const StudioNode: React.FC<NodeProps<Node<StudioNodeData>>> = ({ data, selected }) => {
  const stepType: NodeStepType = VALID_STEP_TYPES.has(data.stepType)
    ? data.stepType
    : 'HUMAN_TASK';
  const meta = NODE_ICON_META[stepType];
  const Icon = meta.icon;
  const friendlyType = humanizeStepType(stepType).label;

  return (
    <div
      className={`w-[196px] rounded-xl border bg-white px-3.5 py-3 shadow-card transition-[border-color,background-color] duration-fast ease-vdr ${
        selected
          ? 'border-[#65734B] bg-[#F4F7EE] ring-2 ring-[#65734B]/20'
          : 'border-[#E7E9E1] hover:border-[#A6AD87]'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-[#65734B] !bg-white"
      />
      <div className="flex items-start gap-2.5">
        <span
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${STEP_ICON_ACCENT[stepType]}`}
        >
          <Icon className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-[#20251D]">{data.label}</p>
          <p className="truncate text-[11px] text-[#818779]">{friendlyType}</p>
        </div>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-[#65734B] !bg-white"
      />
    </div>
  );
};

const INITIAL_STUDIO_NODES: Node<StudioNodeData>[] = [
  { id: 'n1_trigger', type: 'studioNode', position: { x: 40, y: 80 }, data: { stepType: 'TRIGGER', label: 'Tiếp nhận yêu cầu', config: { source: 'api' } } },
  { id: 'n2_classify', type: 'studioNode', position: { x: 280, y: 80 }, data: { stepType: 'CLASSIFY', label: 'Phân loại yêu cầu', config: { request_type: 'CHANGE' } } },
  { id: 'n3_approval', type: 'studioNode', position: { x: 520, y: 80 }, data: { stepType: 'APPROVAL', label: 'Cổng phê duyệt quản lý', config: { required_role: 'department_manager', approval_timeout_hours: 24 } } },
  { id: 'n4_action', type: 'studioNode', position: { x: 280, y: 230 }, data: { stepType: 'CONNECTOR_ACTION', label: 'Tạo phiếu kỹ thuật GitHub', config: { connector: 'github', action: 'create_issue', target_repository: 'Duckyeeen/VADIRAS-FLOW' } } },
  { id: 'n5_verify', type: 'studioNode', position: { x: 520, y: 230 }, data: { stepType: 'VERIFICATION', label: 'Đối chiếu bằng chứng', config: { require_read_back: true } } },
  { id: 'n6_end', type: 'studioNode', position: { x: 760, y: 230 }, data: { stepType: 'END', label: 'Hoàn tất quy trình', config: { expected_outcome: 'VERIFIED' } } },
];

const INITIAL_STUDIO_EDGES: Edge[] = [
  { id: 'e1', source: 'n1_trigger', target: 'n2_classify', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' }, style: { stroke: '#65734B', strokeWidth: 1.5 } },
  { id: 'e2', source: 'n2_classify', target: 'n3_approval', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' }, style: { stroke: '#65734B', strokeWidth: 1.5 } },
  { id: 'e3', source: 'n3_approval', target: 'n4_action', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' }, style: { stroke: '#65734B', strokeWidth: 1.5 } },
  { id: 'e4', source: 'n4_action', target: 'n5_verify', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' }, style: { stroke: '#65734B', strokeWidth: 1.5 } },
  { id: 'e5', source: 'n5_verify', target: 'n6_end', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' }, style: { stroke: '#65734B', strokeWidth: 1.5 } },
];

const SEVEN_STAGES = [
  { id: 'STRUCTURAL', title: '1. Cấu trúc quy trình', detail: 'Đồ thị liên thông, không chu trình' },
  { id: 'DATAFLOW', title: '2. Luồng dữ liệu', detail: 'Ánh xạ đầu vào / đầu ra hợp lệ' },
  { id: 'CAPABILITY', title: '3. Năng lực thành phần', detail: 'Loại bước và đầu nối được cấp phép' },
  { id: 'PERMISSION', title: '4. Quyền thực thi', detail: 'Không chứa hành động bị cấm' },
  { id: 'POLICY_RISK', title: '5. Chính sách và rủi ro', detail: 'Có cổng phê duyệt trước bước rủi ro cao' },
  { id: 'RESOURCE', title: '6. Phạm vi tài nguyên', detail: 'Giới hạn số bước, thử lại và song song' },
  { id: 'VERIFICATION', title: '7. Xác minh kết quả', detail: 'Có bước đối chiếu bằng chứng trước khi đóng' },
];

function graphJsonToFlow(graphRaw: Record<string, unknown>): {
  nodes: Node<StudioNodeData>[];
  edges: Edge[];
} {
  const rawNodes = Array.isArray(graphRaw.nodes) ? graphRaw.nodes : [];
  const rawEdges = Array.isArray(graphRaw.edges) ? graphRaw.edges : [];

  const nodes: Node<StudioNodeData>[] = rawNodes.map((raw, idx) => {
    const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const rawType = String(obj.type || 'HUMAN_TASK').toUpperCase();
    const stepType: NodeStepType = VALID_STEP_TYPES.has(rawType)
      ? (rawType as NodeStepType)
      : 'HUMAN_TASK';
    const rawCfg =
      obj.config && typeof obj.config === 'object' && !Array.isArray(obj.config)
        ? (obj.config as Record<string, unknown>)
        : {};
    const flatConfig: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(rawCfg)) {
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        flatConfig[k] = v;
      }
    }
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    return {
      id: String(obj.id || `step_${idx + 1}`),
      type: 'studioNode',
      position: { x: 40 + col * 245, y: 60 + row * 145 },
      data: {
        stepType,
        label: String(obj.name || obj.label || humanizeStepType(stepType).label),
        config: flatConfig,
      },
    };
  });

  const edges: Edge[] = rawEdges.map((raw, idx) => {
    const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : undefined;
    return {
      id: String(obj.id || `e_${idx + 1}`),
      source: String(obj.source || ''),
      target: String(obj.target || ''),
      label,
      type: 'smoothstep',
      markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' },
      style: { stroke: '#65734B', strokeWidth: 1.5 },
      ...(label
        ? {
            labelStyle: { fontSize: 11, fontWeight: 500, fill: '#44522D' },
            labelBgStyle: { fill: '#EEF2E6', stroke: '#D3DEC2' },
            labelBgPadding: [6, 3] as [number, number],
          }
        : {}),
    };
  });

  return { nodes, edges };
}

function parseValidationReport(raw: Record<string, unknown>): ValidationReportState {
  const stageRaw =
    raw.stage_results && typeof raw.stage_results === 'object'
      ? (raw.stage_results as Record<string, unknown>)
      : {};
  const stage_results: Record<string, boolean> = {};
  for (const st of SEVEN_STAGES) {
    stage_results[st.id] = stageRaw[st.id] !== false;
  }
  const errors: ValidationIssueItem[] = Array.isArray(raw.errors)
    ? raw.errors.map((e) => {
        const obj = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>;
        return {
          stage: String(obj.stage || 'STRUCTURAL'),
          severity: String(obj.severity || 'ERROR'),
          code: String(obj.code || ''),
          message: String(obj.message || 'Lỗi cấu hình bước.'),
          node_id: obj.node_id ? String(obj.node_id) : null,
        };
      })
    : [];
  const warnings: ValidationIssueItem[] = Array.isArray(raw.warnings)
    ? raw.warnings.map((w) => {
        const obj = (w && typeof w === 'object' ? w : {}) as Record<string, unknown>;
        return {
          stage: String(obj.stage || 'STRUCTURAL'),
          severity: String(obj.severity || 'WARNING'),
          code: String(obj.code || ''),
          message: String(obj.message || ''),
          node_id: obj.node_id ? String(obj.node_id) : null,
        };
      })
    : [];
  return {
    valid: Boolean(raw.valid ?? raw.is_valid ?? errors.length === 0),
    stage_results,
    errors,
    warnings,
  };
}

const REQUEST_TYPE_OPTIONS: { value: RequestType; label: string }[] = [
  { value: 'INCIDENT', label: 'Sự cố khẩn cấp' },
  { value: 'CHANGE', label: 'Thay đổi hệ thống' },
  { value: 'SERVICE_REQUEST', label: 'Yêu cầu dịch vụ' },
  { value: 'ONBOARDING', label: 'Tiếp nhận mới' },
  { value: 'INTERNAL_TASK', label: 'Công việc nội bộ' },
];

const StudioInner: React.FC = () => {
  const {
    workflows,
    setEnterpriseRoute,
    publishWorkflowVersion,
    refreshEnterpriseData,
    notify,
  } = useWorkspace();
  const { fitView, zoomIn, zoomOut, screenToFlowPosition } = useReactFlow();

  const [activeWorkflowId, setActiveWorkflowId] = useState<string>('NEW');
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);
  const [activeVersionNumber, setActiveVersionNumber] = useState<number>(1);
  const [activeVersionStatus, setActiveVersionStatus] = useState<string>('DRAFT');
  const [workflowName, setWorkflowName] = useState<string>('Quy trình Thay đổi Có Phê duyệt');
  const [workflowRequestType, setWorkflowRequestType] = useState<RequestType>('CHANGE');

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<StudioNodeData>>(INITIAL_STUDIO_NODES);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(INITIAL_STUDIO_EDGES);
  const [selectedId, setSelectedId] = useState<string | null>('n3_approval');
  const [search, setSearch] = useState('');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<'config' | 'validation'>('validation');
  const [publishOpen, setPublishOpen] = useState(false);

  const [loadingWorkflow, setLoadingWorkflow] = useState(false);
  const [validating, setValidating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validationReport, setValidationReport] = useState<ValidationReportState | null>(null);

  // AI Workflow Generator state
  const [aiPanelOpen, setAiPanelOpen] = useState(true);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [lastAiProvider, setLastAiProvider] = useState<string | null>(null);

  const [registryItems, setRegistryItems] = useState<NodeRegistryItem[]>(NODE_REGISTRY);

  // Load 12-node registry from Backend
  useEffect(() => {
    if (API_CONFIG.useMockData) return;
    businessApi
      .getNodeRegistry()
      .then((res) => {
        const rawList = Array.isArray(res.node_types)
          ? res.node_types
          : Array.isArray(res.items)
          ? res.items
          : [];
        if (rawList.length > 0) {
          const mapped: NodeRegistryItem[] = rawList.map((raw) => {
            const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
            const rawCode = String(item.type || item.node_type || 'HUMAN_TASK').toUpperCase();
            const typeCode: NodeStepType = VALID_STEP_TYPES.has(rawCode)
              ? (rawCode as NodeStepType)
              : 'HUMAN_TASK';
            const fallbackItem = NODE_REGISTRY.find((n) => n.type === typeCode);
            return {
              type: typeCode,
              label_vi: String(
                item.label || item.display_name || fallbackItem?.label_vi || humanizeStepType(typeCode).label
              ),
              category: (String(item.category || fallbackItem?.category || 'control') as NodeRegistryItem['category']),
              side_effect_class: (String(
                item.side_effect_class || fallbackItem?.side_effect_class || 'NONE'
              ) as NodeRegistryItem['side_effect_class']),
              default_config: (item.default_config && typeof item.default_config === 'object'
                ? item.default_config
                : fallbackItem?.default_config || {}) as Record<string, string | number | boolean>,
            };
          });
          setRegistryItems(mapped);
        }
      })
      .catch(() => {
        setRegistryItems(NODE_REGISTRY);
      });
  }, []);

  // Load selected workflow graph from Backend when user picks an existing workflow
  const loadWorkflowById = useCallback(
    async (wfId: string) => {
      if (wfId === 'NEW') {
        setActiveWorkflowId('NEW');
        setActiveVersionId(null);
        setActiveVersionNumber(1);
        setActiveVersionStatus('DRAFT');
        setWorkflowName('Quy trình tự động hóa mới');
        setNodes(INITIAL_STUDIO_NODES);
        setEdges(INITIAL_STUDIO_EDGES);
        setValidationReport(null);
        setTimeout(() => fitView({ padding: 0.22 }), 50);
        return;
      }

      setActiveWorkflowId(wfId);
      if (API_CONFIG.useMockData) return;

      setLoadingWorkflow(true);
      try {
        const detail = await businessApi.getWorkflow(wfId);
        setWorkflowName(String(detail.name || 'Quy trình doanh nghiệp'));
        setWorkflowRequestType(
          (String(detail.request_type || 'SERVICE_REQUEST').toUpperCase() as RequestType)
        );
        const versions = Array.isArray(detail.versions) ? detail.versions : [];
        const latest = versions[versions.length - 1] as Record<string, unknown> | undefined;
        if (latest) {
          setActiveVersionId(String(latest.id || ''));
          setActiveVersionNumber(Number(latest.version_number || 1));
          setActiveVersionStatus(String(latest.status || 'DRAFT'));
          const graphJson = (latest.graph_json || latest.graph || {}) as Record<string, unknown>;
          const converted = graphJsonToFlow(graphJson);
          if (converted.nodes.length > 0) {
            setNodes(converted.nodes);
            setEdges(converted.edges);
            setSelectedId(converted.nodes[0]?.id ?? null);
          }
          if (latest.validation_report && typeof latest.validation_report === 'object') {
            setValidationReport(
              parseValidationReport(latest.validation_report as Record<string, unknown>)
            );
          } else {
            setValidationReport(null);
          }
          setTimeout(() => fitView({ padding: 0.22 }), 60);
        }
      } catch (err) {
        const parsed = getErrorUserMessage(err);
        notify({ type: 'error', title: parsed.title, description: parsed.description });
      } finally {
        setLoadingWorkflow(false);
      }
    },
    [fitView, notify, setEdges, setNodes]
  );

  // Auto-load the first live workflow once workflows arrive
  useEffect(() => {
    if (!API_CONFIG.useMockData && activeWorkflowId === 'NEW' && workflows.length > 0 && !lastAiProvider) {
      void loadWorkflowById(workflows[0].id);
    }
  }, [workflows, activeWorkflowId, lastAiProvider, loadWorkflowById]);

  const nodeTypes = useMemo(() => ({ studioNode: StudioNode }), []);

  const onConnect = useCallback(
    (conn: Connection) => {
      setEdges((eds) =>
        addEdge(
          {
            ...conn,
            type: 'smoothstep',
            animated: false,
            markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' },
            style: { stroke: '#65734B', strokeWidth: 1.5 },
          },
          eds
        )
      );
    },
    [setEdges]
  );

  const addNodeToCanvas = useCallback(
    (item: NodeRegistryItem, position?: { x: number; y: number }) => {
      const id = `${item.type.toLowerCase()}_${Date.now().toString().slice(-4)}`;
      const created: Node<StudioNodeData> = {
        id,
        type: 'studioNode',
        position: position ?? {
          x: 240 + (nodes.length % 3) * 60,
          y: 120 + (nodes.length % 4) * 50,
        },
        data: {
          stepType: item.type,
          label: item.label_vi,
          config: { ...item.default_config },
        },
      };
      setNodes((prev) => [...prev, created]);
      setSelectedId(id);
      setInspectorTab('config');
      notify({ type: 'success', title: `Đã thêm bước "${item.label_vi}" vào sơ đồ` });
    },
    [nodes.length, setNodes, notify]
  );

  const buildCurrentGraphSpec = useCallback(
    () =>
      sanitizeWorkflowGraphSpec(nodes, edges, {
        workflowId: activeWorkflowId === 'NEW' ? `wf-${Date.now().toString().slice(-6)}` : activeWorkflowId,
        version: activeVersionNumber,
        name: workflowName,
        requestType: workflowRequestType,
      }),
    [nodes, edges, activeWorkflowId, activeVersionNumber, workflowName, workflowRequestType]
  );

  const handleValidate = async () => {
    setRightOpen(true);
    setInspectorTab('validation');
    const cleanGraph = buildCurrentGraphSpec();
    if (API_CONFIG.useMockData) {
      setValidationReport({
        valid: true,
        stage_results: Object.fromEntries(SEVEN_STAGES.map((s) => [s.id, true])),
        errors: [],
        warnings: [],
      });
      notify({
        type: 'success',
        title: 'Kiểm định 7/7 tiêu chí đạt',
        description: '0 lỗi · 0 cảnh báo · Sẵn sàng ban hành.',
      });
      return;
    }
    setValidating(true);
    try {
      const report = await businessApi.validateWorkflowGraph(cleanGraph);
      const parsed = parseValidationReport(report);
      setValidationReport(parsed);
      notify({
        type: parsed.valid ? 'success' : 'warning',
        title: parsed.valid
          ? 'Kiểm định 7 tầng đạt chuẩn'
          : `Phát hiện ${parsed.errors.length} lỗi kiểm định sơ đồ`,
        description: parsed.valid
          ? 'Sơ đồ hợp lệ, bạn có thể Lưu nháp hoặc Ban hành ngay.'
          : parsed.errors[0]?.message || 'Vui lòng kiểm tra cấu hình bước hoặc cổng phê duyệt.',
      });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setValidating(false);
    }
  };

  const handleSaveDraft = async (): Promise<{ wfId: string; versionId: string } | null> => {
    const cleanGraph = buildCurrentGraphSpec();
    if (API_CONFIG.useMockData) {
      notify({
        type: 'success',
        title: `Đã lưu bản nháp "${workflowName}"`,
        description: `${cleanGraph.nodes.length} bước · ${cleanGraph.edges.length} kết nối.`,
      });
      return { wfId: activeWorkflowId, versionId: activeVersionId || 'v-draft' };
    }

    setSaving(true);
    try {
      if (activeWorkflowId === 'NEW') {
        const code = `wf-${workflowRequestType.toLowerCase()}-${Date.now().toString().slice(-4)}`;
        const created = await businessApi.createWorkflow({
          code,
          name: workflowName.trim() || 'Quy trình tự động hóa mới',
          description: cleanGraph.description,
          request_type: workflowRequestType,
          graph: cleanGraph as unknown as Record<string, unknown>,
        });
        const newWfId = String(created.id || '');
        const versions = Array.isArray(created.versions) ? created.versions : [];
        const firstVer = versions[0] as Record<string, unknown> | undefined;
        const newVerId = String(firstVer?.id || '');
        setActiveWorkflowId(newWfId);
        setActiveVersionId(newVerId);
        setActiveVersionNumber(Number(firstVer?.version_number || 1));
        setActiveVersionStatus(String(firstVer?.status || 'DRAFT'));
        if (firstVer?.validation_report && typeof firstVer.validation_report === 'object') {
          setValidationReport(
            parseValidationReport(firstVer.validation_report as Record<string, unknown>)
          );
        }
        await refreshEnterpriseData();
        notify({
          type: 'success',
          title: `Đã tạo quy trình "${workflowName}"`,
          description: `Phiên bản v1 đã lưu thành công với ${cleanGraph.nodes.length} bước.`,
        });
        return { wfId: newWfId, versionId: newVerId };
      } else {
        const createdVer = await businessApi.createWorkflowVersion(
          activeWorkflowId,
          cleanGraph as unknown as Record<string, unknown>
        );
        const newVerId = String(createdVer.id || '');
        const newVerNum = Number(createdVer.version_number || activeVersionNumber + 1);
        setActiveVersionId(newVerId);
        setActiveVersionNumber(newVerNum);
        setActiveVersionStatus(String(createdVer.status || 'DRAFT'));
        if (createdVer.validation_report && typeof createdVer.validation_report === 'object') {
          setValidationReport(
            parseValidationReport(createdVer.validation_report as Record<string, unknown>)
          );
        }
        await refreshEnterpriseData();
        notify({
          type: 'success',
          title: `Đã lưu phiên bản nháp v${newVerNum}`,
          description: `Quy trình "${workflowName}" có ${cleanGraph.nodes.length} bước sẵn sàng kiểm định.`,
        });
        return { wfId: activeWorkflowId, versionId: newVerId };
      }
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleAiGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (aiPrompt.trim().length < 5) {
      notify({
        type: 'warning',
        title: 'Mô tả quy trình quá ngắn',
        description: 'Vui lòng mô tả ít nhất 5 ký tự về mục tiêu và các bước cần tự động hóa.',
      });
      return;
    }
    setAiGenerating(true);
    try {
      const res = await businessApi.aiGenerateWorkflow({
        prompt: aiPrompt.trim(),
        request_type: workflowRequestType,
        workflow_name: workflowName.trim() || undefined,
      });
      const graphObj = (res.graph || {}) as Record<string, unknown>;
      const converted = graphJsonToFlow(graphObj);
      if (converted.nodes.length > 0) {
        setActiveWorkflowId('NEW');
        setActiveVersionId(null);
        setActiveVersionNumber(1);
        setActiveVersionStatus('DRAFT');
        setWorkflowName(String(res.name || workflowName));
        setNodes(converted.nodes);
        setEdges(converted.edges);
        setSelectedId(converted.nodes[0]?.id ?? null);
        setLastAiProvider(`${String(res.provider || 'AI')} · ${String(res.model || '')}`);
        if (res.validation_report && typeof res.validation_report === 'object') {
          setValidationReport(
            parseValidationReport(res.validation_report as Record<string, unknown>)
          );
        }
        setRightOpen(true);
        setInspectorTab('validation');
        setTimeout(() => fitView({ padding: 0.22 }), 60);
        notify({
          type: 'success',
          title: `AI đã dựng sơ đồ gồm ${converted.nodes.length} bước`,
          description: 'Bạn có thể kéo thả chỉnh sửa, kiểm định lại và bấm Lưu nháp / Ban hành.',
        });
      }
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setAiGenerating(false);
    }
  };

  const handleConfirmPublish = async () => {
    setPublishOpen(false);
    let targetWfId = activeWorkflowId;
    let targetVerId = activeVersionId;
    if (targetWfId === 'NEW' || !targetVerId || activeVersionStatus === 'PUBLISHED') {
      const saved = await handleSaveDraft();
      if (!saved) return;
      targetWfId = saved.wfId;
      targetVerId = saved.versionId;
    }
    await publishWorkflowVersion(targetWfId, targetVerId);
    setActiveVersionStatus('PUBLISHED');
  };

  const selectedNode = nodes.find((n) => n.id === selectedId) ?? null;
  const passedCount = validationReport
    ? SEVEN_STAGES.filter((s) => validationReport.stage_results[s.id] !== false).length
    : 7;

  return (
    <div className="flex h-[calc(100vh-64px)] min-h-[620px] flex-col bg-[#F5F6F2]">
      {/* 3-Zone Studio Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E9E1] bg-white px-4 py-2.5">
        {/* Left Zone: Back + Workflow Selector + Name */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEnterpriseRoute('workflows')}
            aria-label="Quay lại danh sách quy trình"
            className="vdr-focus-ring rounded-lg p-1.5 text-[#818779] hover:bg-[#F5F6F2] hover:text-[#20251D]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <select
            aria-label="Chọn quy trình"
            value={activeWorkflowId}
            onChange={(e) => void loadWorkflowById(e.target.value)}
            disabled={loadingWorkflow}
            className="vdr-input h-8 w-auto max-w-[240px] py-0 text-[12.5px] font-medium"
          >
            <option value="NEW">+ Tạo quy trình mới</option>
            {workflows.map((wf) => (
              <option key={wf.id} value={wf.id}>
                {wf.name}
              </option>
            ))}
          </select>

          <input
            aria-label="Tên quy trình"
            value={workflowName}
            onChange={(e) => setWorkflowName(e.target.value)}
            className="vdr-input h-8 w-[210px] py-0 text-[12.5px] font-semibold text-[#20251D]"
            placeholder="Tên quy trình..."
          />

          <StatusBadge tone={activeVersionStatus === 'PUBLISHED' ? 'teal' : 'amber'}>
            {activeVersionStatus === 'PUBLISHED' ? 'Đã ban hành' : 'Bản nháp'} · v{activeVersionNumber}
          </StatusBadge>
        </div>

        {/* Center Canvas Controls */}
        <div className="hidden items-center gap-1 rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] p-1 xl:flex">
          <button
            type="button"
            onClick={() => zoomOut()}
            className="rounded-lg px-2 py-1 text-[12px] text-[#5F655A] hover:bg-white"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => zoomIn()}
            className="rounded-lg px-2 py-1 text-[12px] text-[#5F655A] hover:bg-white"
          >
            +
          </button>
          <span className="mx-1 h-4 w-px bg-[#E7E9E1]" />
          <button
            type="button"
            onClick={() => fitView({ padding: 0.22 })}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] text-[#20251D] hover:bg-white"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[#818779]" />
            Vừa màn hình
          </button>
        </div>

        {/* Right Zone: AI Toggle + Save + Validate + Publish */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAiPanelOpen((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-medium transition-colors ${
              aiPanelOpen
                ? 'border-[#C9BCEE] bg-[#F2EFFA] text-[#5E4B99]'
                : 'border-[#E7E9E1] bg-white text-[#20251D] hover:bg-[#F5F6F2]'
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" />
            AI thiết kế
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveDraft()}
            className="vdr-btn-secondary h-9 px-3 text-[12.5px] disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Lưu nháp
          </button>
          <button
            type="button"
            disabled={validating}
            onClick={() => void handleValidate()}
            className="vdr-btn-secondary h-9 px-3 text-[12.5px] disabled:opacity-50"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#65734B]" />
            {validating ? 'Đang kiểm định...' : 'Kiểm định'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => setPublishOpen(true)}
            className="vdr-btn-primary h-9 px-3.5 text-[12.5px] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Ban hành
          </button>
        </div>
      </div>

      {/* AI Natural-Language Workflow Designer Bar */}
      {aiPanelOpen ? (
        <form
          onSubmit={(e) => void handleAiGenerate(e)}
          className="flex flex-wrap items-center gap-2.5 border-b border-[#E4DDF7] bg-[#F8F6FD] px-4 py-2.5"
        >
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#5E4B99]">
            <Sparkles className="h-4 w-4" />
            Trợ lý AI tạo sơ đồ
          </span>
          <select
            aria-label="Loại quy trình"
            value={workflowRequestType}
            onChange={(e) => setWorkflowRequestType(e.target.value as RequestType)}
            className="vdr-input h-9 w-auto min-w-[155px] border-[#DFD8F3] bg-white text-[12.5px]"
          >
            {REQUEST_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <input
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder="Mô tả quy trình bạn muốn AI dựng (VD: Tiếp nhận khiếu nại khách hàng, trình Kế toán trưởng phê duyệt hoàn phí và phản hồi công khai)..."
            className="vdr-input h-9 min-w-[260px] flex-1 border-[#DFD8F3] bg-white text-[12.5px]"
          />
          <button
            type="submit"
            disabled={aiGenerating}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#6B54B5] px-4 text-[12.5px] font-medium text-white shadow-sm transition-colors hover:bg-[#5B45A1] disabled:opacity-60"
          >
            {aiGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {aiGenerating ? 'Đang dựng sơ đồ...' : 'Tạo sơ đồ bằng AI'}
          </button>
          {lastAiProvider ? (
            <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#5E4B99]">
              Nguồn: {lastAiProvider}
            </span>
          ) : null}
        </form>
      ) : null}

      {/* 3-Panel Modular Studio Workspace */}
      <div className="relative flex min-h-0 flex-1 gap-3 p-3">
        {leftOpen ? (
          <NodeLibrary
            items={registryItems}
            search={search}
            onSearchChange={setSearch}
            onAddStep={addNodeToCanvas}
            onCollapse={() => setLeftOpen(false)}
            className="w-[228px] shrink-0 rounded-2xl border border-[#E7E9E1] shadow-card"
          />
        ) : (
          <button
            type="button"
            onClick={() => setLeftOpen(true)}
            title="Mở Thư viện bước"
            className="vdr-focus-ring absolute left-6 top-6 z-10 flex h-9 items-center gap-1.5 rounded-xl border border-[#E7E9E1] bg-white px-3 text-[12px] font-medium text-[#20251D] shadow-card hover:bg-[#F5F6F2]"
          >
            <PanelLeftOpen className="h-4 w-4 text-[#596A40]" />
            Thư viện bước
          </button>
        )}

        {/* Center Canvas Panel */}
        <section
          className="relative min-w-0 flex-1 overflow-hidden rounded-2xl border border-[#E7E9E1] bg-[#FAFBF8] shadow-card"
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
          }}
          onDrop={(e) => {
            e.preventDefault();
            const type = e.dataTransfer.getData(NODE_DRAG_MIME) as NodeStepType;
            const item = registryItems.find((n) => n.type === type);
            if (!item) return;
            const pos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
            addNodeToCanvas(item, pos);
          }}
        >
          {loadingWorkflow ? (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/70 backdrop-blur-[1px]">
              <div className="flex items-center gap-2 rounded-xl border border-[#E7E9E1] bg-white px-4 py-2.5 text-[13px] font-medium text-[#20251D] shadow-card">
                <Loader2 className="h-4 w-4 animate-spin text-[#65734B]" />
                Đang tải sơ đồ quy trình...
              </div>
            </div>
          ) : null}

          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            nodeTypes={nodeTypes}
            onNodeClick={(_, node) => {
              setSelectedId(node.id);
              setRightOpen(true);
              setInspectorTab('config');
            }}
            fitView
            fitViewOptions={{ padding: 0.25 }}
          >
            <Background variant={BackgroundVariant.Dots} gap={18} size={1.1} color="#D4D7CC" />
            <MiniMap
              position="bottom-left"
              nodeColor={(n) => (n.id === selectedId ? '#65734B' : '#C6C8BB')}
              maskColor="rgba(245, 246, 242, 0.72)"
            />
          </ReactFlow>

          <div className="pointer-events-none absolute bottom-3 right-3 rounded-lg border border-[#E7E9E1] bg-white/95 px-3 py-1.5 text-[11.5px] text-[#5F655A] shadow-card">
            {nodes.length}/30 bước · Thử lại tối đa 3 lần · Song song tối đa 4 nhánh
          </div>
        </section>

        {/* Right Inspector Panel */}
        {rightOpen ? (
          <aside className="flex w-[304px] shrink-0 flex-col overflow-hidden rounded-2xl border border-[#E7E9E1] bg-white shadow-card">
            <div className="flex items-center justify-between border-b border-[#E7E9E1] px-3 pt-2">
              <div className="flex gap-4 text-[12.5px]">
                <button
                  type="button"
                  onClick={() => setInspectorTab('config')}
                  className={`pb-2.5 font-medium transition-colors duration-fast ${
                    inspectorTab === 'config'
                      ? 'border-b-2 border-[#65734B] text-[#20251D]'
                      : 'text-[#818779] hover:text-[#20251D]'
                  }`}
                >
                  Cấu hình bước
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('validation')}
                  className={`pb-2.5 font-medium transition-colors duration-fast ${
                    inspectorTab === 'validation'
                      ? 'border-b-2 border-[#65734B] text-[#20251D]'
                      : 'text-[#818779] hover:text-[#20251D]'
                  }`}
                >
                  Kiểm định ({passedCount}/7)
                </button>
              </div>
              <button
                type="button"
                aria-label="Thu gọn bảng kiểm tra"
                onClick={() => setRightOpen(false)}
                className="vdr-focus-ring mb-2 rounded-md p-1 text-[#818779] hover:bg-[#F0F2EA] hover:text-[#20251D]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {inspectorTab === 'validation' ? (
              <div key="val-tab" className="vdr-panel-slide flex-1 space-y-2.5 overflow-y-auto p-3.5">
                {validationReport && !validationReport.valid ? (
                  <div className="rounded-xl border border-[#E5B8B4] bg-[#FCEEEC] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#8F2D27]">
                        <AlertTriangle className="h-4 w-4 text-[#B83B33]" />
                        Cần chỉnh sửa ({validationReport.errors.length} lỗi)
                      </span>
                      <StatusBadge tone="coral">Chưa đạt</StatusBadge>
                    </div>
                    <ul className="mt-2 space-y-1 text-[11.5px] text-[#7A2A25]">
                      {validationReport.errors.map((err, idx) => (
                        <li
                          key={idx}
                          onClick={() => {
                            if (err.node_id) {
                              setSelectedId(err.node_id);
                              setInspectorTab('config');
                            }
                          }}
                          className={err.node_id ? 'cursor-pointer underline decoration-dotted' : ''}
                        >
                          • {err.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#C7E6DA] bg-[#EAF6F1] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#266B55]">
                        <CheckCircle2 className="h-4 w-4 text-[#3C9A7B]" />
                        Đạt {passedCount}/7 tiêu chí
                      </span>
                      <StatusBadge tone="teal">Hợp lệ</StatusBadge>
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#266B55]/85">
                      {validationReport
                        ? `0 lỗi · ${validationReport.warnings.length} cảnh báo · Sẵn sàng ban hành`
                        : 'Bấm "Kiểm định" để kiểm tra toàn bộ 7 tầng an toàn.'}
                    </p>
                  </div>
                )}

                {SEVEN_STAGES.map((st) => {
                  const stagePassed = validationReport
                    ? validationReport.stage_results[st.id] !== false
                    : true;
                  return (
                    <div
                      key={st.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-medium text-[#20251D]">{st.title}</p>
                        <p className="mt-0.5 text-[11.5px] text-[#818779]">{st.detail}</p>
                      </div>
                      <StatusBadge tone={stagePassed ? 'teal' : 'coral'}>
                        {stagePassed ? 'Đạt' : 'Lỗi'}
                      </StatusBadge>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div key="cfg-tab" className="vdr-panel-slide flex-1 space-y-3.5 overflow-y-auto p-4">
                {!selectedNode ? (
                  <p className="py-10 text-center text-[12.5px] text-[#818779]">
                    Chọn một bước trên sơ đồ để xem và chỉnh cấu hình.
                  </p>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-[#EEF2E6] px-2.5 py-1 text-[11.5px] font-medium text-[#44522D]">
                        {humanizeStepType(selectedNode.data.stepType).label}
                      </span>
                      <button
                        type="button"
                        aria-label="Xóa bước"
                        onClick={() => {
                          setNodes((prev) => prev.filter((n) => n.id !== selectedNode.id));
                          setEdges((prev) =>
                            prev.filter(
                              (e) => e.source !== selectedNode.id && e.target !== selectedNode.id
                            )
                          );
                          setSelectedId(null);
                        }}
                        className="rounded-lg p-1.5 text-[#A83E32] hover:bg-[#FBEEEC]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11.5px] font-medium text-[#818779]">
                        Tên bước hiển thị
                      </label>
                      <input
                        value={selectedNode.data.label}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNodes((prev) =>
                            prev.map((n) =>
                              n.id === selectedNode.id
                                ? { ...n, data: { ...n.data, label: val } }
                                : n
                            )
                          );
                        }}
                        className="vdr-input"
                      />
                    </div>

                    <div className="space-y-2.5 border-t border-[#E7E9E1] pt-3">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-[#818779]">
                          Thiết lập chi tiết
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            const key = `param_${Object.keys(selectedNode.data.config).length + 1}`;
                            setNodes((prev) =>
                              prev.map((n) =>
                                n.id === selectedNode.id
                                  ? {
                                      ...n,
                                      data: {
                                        ...n.data,
                                        config: { ...n.data.config, [key]: '' },
                                      },
                                    }
                                  : n
                              )
                            );
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#535F3D] hover:underline"
                        >
                          <Plus className="h-3 w-3" />
                          Thêm tham số
                        </button>
                      </div>
                      {Object.keys(selectedNode.data.config).length === 0 ? (
                        <p className="text-[12px] text-[#818779]">
                          Bước này dùng thiết lập mặc định an toàn.
                        </p>
                      ) : (
                        Object.entries(selectedNode.data.config).map(([k, v]) => (
                          <div key={k}>
                            <label className="mb-1 block text-[11.5px] font-medium text-[#5F655A]">
                              {k}
                            </label>
                            <input
                              value={String(v)}
                              onChange={(e) => {
                                const nextVal = e.target.value;
                                setNodes((prev) =>
                                  prev.map((n) =>
                                    n.id === selectedNode.id
                                      ? {
                                          ...n,
                                          data: {
                                            ...n.data,
                                            config: { ...n.data.config, [k]: nextVal },
                                          },
                                        }
                                      : n
                                  )
                                );
                              }}
                              className="vdr-input text-[12.5px]"
                            />
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </aside>
        ) : (
          <button
            type="button"
            onClick={() => setRightOpen(true)}
            title="Mở bảng kiểm định"
            className="vdr-focus-ring absolute right-6 top-6 z-10 flex h-9 items-center gap-1.5 rounded-xl border border-[#E7E9E1] bg-white px-3 text-[12px] font-medium text-[#20251D] shadow-card hover:bg-[#F5F6F2]"
          >
            <PanelRightOpen className="h-4 w-4 text-[#596A40]" />
            Kiểm định ({passedCount}/7)
          </button>
        )}
      </div>

      <ConfirmDialog
        open={publishOpen}
        title={`Ban hành quy trình "${workflowName}"?`}
        description="Hệ thống sẽ kiểm định đủ 7 tầng an toàn và khóa phiên bản quy trình để sẵn sàng chạy tự động."
        confirmLabel="Xác nhận ban hành"
        onCancel={() => setPublishOpen(false)}
        onConfirm={() => void handleConfirmPublish()}
      />
    </div>
  );
};

export const WorkflowBuilderScreen: React.FC = () => (
  <ReactFlowProvider>
    <StudioInner />
  </ReactFlowProvider>
);
