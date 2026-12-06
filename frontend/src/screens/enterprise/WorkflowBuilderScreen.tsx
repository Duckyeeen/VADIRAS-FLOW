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
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Maximize2,
  PanelLeftOpen,
  PanelRightOpen,
  Redo2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { NODE_REGISTRY } from '../../data/fixtures';
import { businessApi } from '../../api/business';
import { API_CONFIG, getErrorUserMessage } from '../../api/client';
import { sanitizeWorkflowGraphSpec } from '../../lib/workflowSanitizer';
import { useWorkspace } from '../../context/WorkspaceContext';
import { NodeRegistryItem, NodeStepType } from '../../types/backend';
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

const StudioNode: React.FC<NodeProps<Node<StudioNodeData>>> = ({ data, selected }) => {
  const meta = NODE_ICON_META[data.stepType];
  const Icon = meta.icon;

  return (
    <div
      className={`w-[184px] rounded-xl border bg-white px-3.5 py-3 shadow-card transition-[border-color,background-color] duration-fast ease-vdr ${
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
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${STEP_ICON_ACCENT[data.stepType]}`}
        >
          <Icon className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-[#20251D]">{data.label}</p>
          <p className="vdr-technical truncate text-[10.5px] text-[#818779]">{data.stepType}</p>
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
  { id: 'start', type: 'studioNode', position: { x: 40, y: 40 }, data: { stepType: 'TRIGGER', label: 'Khởi phát', config: { source: 'api' } } },
  { id: 'classify_req', type: 'studioNode', position: { x: 270, y: 40 }, data: { stepType: 'CLASSIFY', label: 'Phân loại yêu cầu', config: { redact_pii: true } } },
  { id: 'risk_scan', type: 'studioNode', position: { x: 500, y: 40 }, data: { stepType: 'AI_ANALYSIS', label: 'Phân tích rủi ro AI', config: { max_rounds: 2 } } },
  { id: 'risk_branch', type: 'studioNode', position: { x: 40, y: 185 }, data: { stepType: 'CONDITION', label: 'Điều kiện rủi ro', config: { expression: 'risk_level >= HIGH' } } },
  { id: 'change_gate', type: 'studioNode', position: { x: 270, y: 185 }, data: { stepType: 'APPROVAL', label: 'Cổng phê duyệt', config: { required_role: 'department_manager', timeout_seconds: 86400 } } },
  { id: 'github_update', type: 'studioNode', position: { x: 500, y: 185 }, data: { stepType: 'CONNECTOR_ACTION', label: 'Cập nhật GitHub', config: { action: 'github:update_issue', resource_scope: 'vadiras/payment-service' } } },
  { id: 'verify_github', type: 'studioNode', position: { x: 270, y: 330 }, data: { stepType: 'VERIFICATION', label: 'Xác minh kết quả', config: { evidence_source: 'github_readback' } } },
  { id: 'done', type: 'studioNode', position: { x: 500, y: 330 }, data: { stepType: 'END', label: 'Hoàn tất', config: { record_audit: true } } },
];

const INITIAL_STUDIO_EDGES: Edge[] = [
  { id: 'e1', source: 'start', target: 'classify_req', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' }, style: { stroke: '#65734B', strokeWidth: 1.5 } },
  { id: 'e2', source: 'classify_req', target: 'risk_scan', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' }, style: { stroke: '#65734B', strokeWidth: 1.5 } },
  { id: 'e3', source: 'risk_scan', target: 'risk_branch', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' }, style: { stroke: '#65734B', strokeWidth: 1.5 } },
  { id: 'e4', source: 'risk_branch', target: 'change_gate', label: 'Đúng', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' }, style: { stroke: '#65734B', strokeWidth: 1.6 }, labelStyle: { fontSize: 11, fontWeight: 500, fill: '#44522D' }, labelBgStyle: { fill: '#EEF2E6', stroke: '#D3DEC2' }, labelBgPadding: [6, 3] },
  { id: 'e5', source: 'change_gate', target: 'github_update', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' }, style: { stroke: '#65734B', strokeWidth: 1.5 } },
  { id: 'e6', source: 'github_update', target: 'verify_github', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' }, style: { stroke: '#65734B', strokeWidth: 1.5 } },
  { id: 'e7', source: 'verify_github', target: 'done', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#65734B' }, style: { stroke: '#65734B', strokeWidth: 1.5 } },
  { id: 'e8', source: 'risk_branch', target: 'verify_github', label: 'Sai', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#818779' }, style: { stroke: '#818779', strokeWidth: 1.4, strokeDasharray: '4 4' }, labelStyle: { fontSize: 11, fontWeight: 500, fill: '#5F655A' }, labelBgStyle: { fill: '#F1F2EE', stroke: '#DFE2DA' }, labelBgPadding: [6, 3] },
];

const SEVEN_STAGES = [
  { id: 'STRUCTURAL', title: '1. Cấu trúc quy trình', detail: 'Đồ thị hợp lệ (8/30 bước)' },
  { id: 'DATAFLOW', title: '2. Luồng dữ liệu', detail: 'Khớp ánh xạ đầu vào/ra' },
  { id: 'CAPABILITY', title: '3. Năng lực thành phần', detail: 'Hành động GitHub hợp lệ' },
  { id: 'PERMISSION', title: '4. Quyền thực thi', detail: 'Đủ quyền vận hành' },
  { id: 'POLICY_RISK', title: '5. Chính sách và rủi ro', detail: 'Có cổng duyệt trước ghi' },
  { id: 'RESOURCE', title: '6. Phạm vi tài nguyên', detail: 'Kho lưu trữ cụ thể' },
  { id: 'VERIFICATION', title: '7. Xác minh kết quả', detail: 'Có bước đối chiếu bằng chứng' },
];

const StudioInner: React.FC = () => {
  const { setEnterpriseRoute, publishWorkflowVersion, notify } = useWorkspace();
  const { fitView, zoomIn, zoomOut, screenToFlowPosition } = useReactFlow();

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<StudioNodeData>>(INITIAL_STUDIO_NODES);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(INITIAL_STUDIO_EDGES);
  const [selectedId, setSelectedId] = useState<string | null>('change_gate');
  const [search, setSearch] = useState('');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<'config' | 'validation'>('validation');
  const [publishOpen, setPublishOpen] = useState(false);
  const [validating, setValidating] = useState(false);
  const [registryItems, setRegistryItems] = useState<NodeRegistryItem[]>(
    API_CONFIG.useMockData ? NODE_REGISTRY : []
  );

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
            const typeCode = String(item.type || item.node_type || 'ACTION') as NodeRegistryItem['type'];
            return {
              type: typeCode,
              label_vi: String(item.label || item.display_name || typeCode),
              category: String(item.category || 'control') as NodeRegistryItem['category'],
              side_effect_class: (String(item.side_effect_class || 'NONE') as NodeRegistryItem['side_effect_class']),
              default_config: (item.default_config && typeof item.default_config === 'object'
                ? item.default_config
                : {}) as Record<string, string | number | boolean>,
            };
          });
          setRegistryItems(mapped);
        }
      })
      .catch(() => {
        setRegistryItems([]);
      });
  }, []);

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
        position: position ?? { x: 240 + (nodes.length % 3) * 60, y: 120 + (nodes.length % 4) * 50 },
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

  const selectedNode = nodes.find((n) => n.id === selectedId) ?? null;

  return (
    <div className="flex h-[calc(100vh-64px)] min-h-[600px] flex-col bg-[#F5F6F2]">
      {/* 3-Zone Studio Toolbar (56px) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E9E1] bg-white px-4 py-2">
        {/* Left Zone */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setEnterpriseRoute('workflows')}
            aria-label="Quay lại danh sách quy trình"
            className="vdr-focus-ring rounded-lg p-1.5 text-[#818779] hover:bg-[#F5F6F2] hover:text-[#20251D]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="font-heading text-[15px] font-semibold text-[#20251D]">
            Yêu cầu Thay đổi Có Cổng Phê duyệt
          </span>
          <StatusBadge tone="amber">Bản nháp</StatusBadge>
          <span className="vdr-technical rounded-md bg-[#F1F2EE] px-2 py-0.5 text-[#5F655A]">
            v2
          </span>
        </div>

        {/* Center Canvas Controls */}
        <div className="hidden items-center gap-1 rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] p-1 md:flex">
          <button
            type="button"
            title="Hoàn tác"
            onClick={() => notify({ type: 'info', title: 'Undo trạng thái sơ đồ' })}
            className="vdr-focus-ring rounded-lg p-1.5 text-[#5F655A] hover:bg-white hover:text-[#20251D]"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Làm lại"
            onClick={() => notify({ type: 'info', title: 'Redo trạng thái sơ đồ' })}
            className="vdr-focus-ring rounded-lg p-1.5 text-[#5F655A] hover:bg-white hover:text-[#20251D]"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <span className="mx-1 h-4 w-px bg-[#E7E9E1]" />
          <button
            type="button"
            onClick={() => zoomOut()}
            className="rounded-lg px-2 py-1 text-[12px] text-[#5F655A] hover:bg-white"
          >
            −
          </button>
          <span className="vdr-tnum px-1.5 text-[12px] text-[#20251D]">85%</span>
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
          <button
            type="button"
            onClick={() => fitView({ padding: 0.24 })}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] text-[#20251D] hover:bg-white"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#818779]" />
            Tự động căn
          </button>
        </div>

        {/* Right Zone */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const cleanGraph = sanitizeWorkflowGraphSpec(nodes, edges);
              notify({
                type: 'success',
                title: 'Đã lưu bản nháp WF-CHANGE-01 (v2)',
                description: `WorkflowGraphSpec sạch: ${cleanGraph.nodes.length} bước, ${cleanGraph.edges.length} kết nối (đã lọc field React Flow).`,
              });
            }}
            className="vdr-btn-secondary h-9 px-3.5 text-[12.5px]"
          >
            Lưu nháp
          </button>
          <button
            type="button"
            disabled={validating}
            onClick={() => {
              setRightOpen(true);
              setInspectorTab('validation');
              const cleanGraph = sanitizeWorkflowGraphSpec(nodes, edges);
              if (API_CONFIG.useMockData) {
                notify({
                  type: 'success',
                  title: 'Kiểm định 7/7 tiêu chí đạt',
                  description: '0 lỗi · 0 cảnh báo · Sẵn sàng ban hành.',
                });
                return;
              }
              setValidating(true);
              businessApi
                .validateWorkflowGraph(cleanGraph)
                .then((report) => {
                  const isValid = Boolean(report.is_valid ?? report.valid ?? true);
                  const errCount = Array.isArray(report.errors) ? report.errors.length : 0;
                  notify({
                    type: isValid ? 'success' : 'warning',
                    title: isValid
                      ? 'Kiểm định 7 tầng đạt (Backend Core)'
                      : `Phát hiện ${errCount} lỗi kiểm định sơ đồ`,
                    description: isValid
                      ? 'Sơ đồ hợp lệ, sẵn sàng ban hành.'
                      : 'Vui lòng kiểm tra cấu hình bước hoặc cổng phê duyệt.',
                  });
                })
                .catch((err) => {
                  const parsed = getErrorUserMessage(err);
                  notify({ type: 'error', title: parsed.title, description: parsed.description });
                })
                .finally(() => setValidating(false));
            }}
            className="vdr-btn-secondary h-9 px-3.5 text-[12.5px] disabled:opacity-50"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#65734B]" />
            {validating ? 'Đang kiểm định...' : 'Kiểm định'}
          </button>
          <button
            type="button"
            onClick={() => setPublishOpen(true)}
            className="vdr-btn-primary h-9 px-3.5 text-[12.5px]"
          >
            <Upload className="h-3.5 w-3.5" />
            Ban hành
          </button>
        </div>
      </div>

      {/* 3-Panel Modular Studio Workspace (Thư viện bước · Canvas lớn nhất · Inspector) */}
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

        {/* Center Canvas Panel (Uninterrupted — NEVER split into Bento cards) */}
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

          <div className="vdr-technical pointer-events-none absolute bottom-3 right-3 rounded-lg border border-[#E7E9E1] bg-white/95 px-3 py-1.5 text-[11.5px] text-[#5F655A] shadow-card">
            {nodes.length}/30 bước · Thử lại ≤ 3 · Song song ≤ 4
          </div>
        </section>

        {/* Right Inspector Panel (2 Strictly Separated Tabs) */}
        {rightOpen ? (
          <aside className="flex w-[296px] shrink-0 flex-col overflow-hidden rounded-2xl border border-[#E7E9E1] bg-white shadow-card">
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
                  Kết quả kiểm định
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
                <div className="rounded-xl border border-[#C7E6DA] bg-[#EAF6F1] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#266B55]">
                      <CheckCircle2 className="h-4 w-4 text-[#3C9A7B]" />
                      Đạt 7/7 tiêu chí
                    </span>
                    <StatusBadge tone="teal">Hợp lệ</StatusBadge>
                  </div>
                  <p className="mt-1 text-[11.5px] text-[#266B55]/85">
                    0 lỗi · 0 cảnh báo · Sẵn sàng ban hành
                  </p>
                </div>

                {SEVEN_STAGES.map((st) => (
                  <div
                    key={st.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-medium text-[#20251D]">{st.title}</p>
                      <p className="mt-0.5 text-[11.5px] text-[#818779]">{st.detail}</p>
                    </div>
                    <StatusBadge tone="teal">Đạt</StatusBadge>
                  </div>
                ))}

                <p className="pt-2 text-[11.5px] leading-relaxed text-[#818779]">
                  Nhấn vào mục lỗi (nếu có) để di chuyển trực tiếp đến bước liên quan trên sơ đồ.
                </p>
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
                      <span className="vdr-technical rounded-md bg-[#EEF2E6] px-2 py-0.5 font-medium text-[#44522D]">
                        {selectedNode.data.stepType}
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
                        Mã bước (node_id)
                      </label>
                      <input
                        value={selectedNode.id}
                        disabled
                        className="vdr-input bg-[#FAFAF7] font-mono text-[12px] text-[#818779]"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11.5px] font-medium text-[#818779]">
                        Tên hiển thị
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
                      <p className="text-[11px] font-medium uppercase tracking-wider text-[#818779]">
                        Tham số cấu hình
                      </p>
                      {Object.entries(selectedNode.data.config).map(([k, v]) => (
                        <div key={k}>
                          <label className="vdr-technical mb-1 block text-[#818779]">{k}</label>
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
                            className="vdr-input font-mono text-[12px]"
                          />
                        </div>
                      ))}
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
            title="Mở Inspector"
            className="vdr-focus-ring absolute right-6 top-6 z-10 flex h-9 items-center gap-1.5 rounded-xl border border-[#E7E9E1] bg-white px-3 text-[12px] font-medium text-[#20251D] shadow-card hover:bg-[#F5F6F2]"
          >
            <PanelRightOpen className="h-4 w-4 text-[#596A40]" />
            Kiểm định 7/7
          </button>
        )}
      </div>

      <ConfirmDialog
        open={publishOpen}
        title="Ban hành phiên bản quy trình chính thức (v2)?"
        description="Sơ đồ đã vượt qua đầy đủ các tiêu chí kiểm tra. Sau khi ban hành, phiên bản v2 sẽ được khóa để đảm bảo vận hành ổn định."
        confirmLabel="Xác nhận ban hành"
        onCancel={() => setPublishOpen(false)}
        onConfirm={() => {
          publishWorkflowVersion('wf-change-01', 'wfv-change-2');
          setPublishOpen(false);
        }}
      />
    </div>
  );
};

export const WorkflowBuilderScreen: React.FC = () =>
  API_CONFIG.useMockData ? (
    <ReactFlowProvider>
      <StudioInner />
    </ReactFlowProvider>
  ) : (
    <div className="space-y-4">
      <h1 className="vdr-h1 text-[#20251D]">Xưởng thiết kế</h1>
      <section className="vdr-card p-6 text-[13px] text-[#818779]">
        Xưởng thiết kế chưa khả dụng trong chế độ Live của bản demo.
      </section>
    </div>
  );
