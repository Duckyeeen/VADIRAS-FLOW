export interface FlowQueueItem {
  readonly id: string;
  readonly label: string;
  readonly subtitle: string;
  readonly status: string;
  readonly tone: 'received' | 'ai' | 'ready';
}

export interface SolutionPillar {
  readonly id: string;
  readonly number: string;
  readonly titleLead: string;
  readonly titleAccent: string;
  readonly description: string;
  readonly diagramType: 'carousel' | 'radial' | 'tree';
}

export interface BuilderLibraryItem {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly category: 'intake' | 'ai' | 'logic' | 'human';
}

export interface BuilderCanvasNode {
  readonly id: string;
  readonly stepCode: string;
  readonly title: string;
  readonly subtitle: string;
  readonly statusLabel: string;
  readonly policy: string;
  readonly nodeKey: string;
  readonly requireApproval: boolean;
  readonly auditLog: boolean;
  readonly autoRetry: boolean;
}

export interface ControlStep {
  readonly id: string;
  readonly index: string;
  readonly titleLead: string;
  readonly titleAccent: string;
  readonly caption: string;
  readonly monitorHeadline: string;
  readonly monitorSubtag: string;
  readonly arcAngleDeg: number;
  readonly highlight?: boolean;
}

export interface MonitoringRow {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
  readonly active?: boolean;
}

export interface GenericConnector {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly icon: 'webhook' | 'api' | 'email' | 'database';
  readonly positionClass: string;
}

export interface FooterLinkGroup {
  readonly heading: string;
  readonly links: ReadonlyArray<{
    readonly label: string;
    readonly href: string;
    readonly isAccent?: boolean;
  }>;
}

export const BRAND = {
  name: 'VADIRAS FLOW',
  tagline: 'Định hình quy trình. Làm chủ vận hành.',
  positioning: 'AI Workflow & Operations',
  heroBackdrop: '/images/hero-mountain.jpg',
  heroVideo: '/videos/hero-backdrop.mp4',
  heroPoster: '/images/hero-poster.jpg',
  copyright: '© 2025 VADIRAS FLOW. Tất cả các quyền được bảo lưu.',
} as const;

export interface ProductivityTimeframe {
  readonly id: 'week' | 'month' | 'quarter';
  readonly label: string;
  readonly percent: string;
  readonly summary: string;
  readonly primaryPath: string;
  readonly baselinePath: string;
  readonly areaPath: string;
  readonly peakX: number;
  readonly peakY: number;
}

export const HERO_CONTENT = {
  badge: 'AI WORKFLOW & OPERATIONS',
  headlineLine1: 'Điều phối công việc.',
  headlineLine2: 'Làm chủ mọi quy trình.',
  subtitle:
    'Kết nối công việc, AI và con người trong một không gian thống nhất.',
  primaryCta: 'Mở không gian làm việc',
  secondaryCta: 'Khám phá nền tảng',
  queueTitle: 'Tác nhân AI',
  queuePill: 'Hoạt động',
  queueSubtitle: 'Điều phối yêu cầu, phân tích ngữ cảnh và vận hành luồng xuyên suốt.',
  queueAction: 'Khởi tạo quy trình mới',
  tasksTitle: 'Tổng tác vụ Agent đã xử lý',
  tasksTotal: '18,832',
  tasksGrowth: '+12.4% tuần này',
  tasksYAxis: ['100k', '80k', '60k', '40k'] as const,
  tasksXAxis: ['Thg 5', 'Thg 6', 'Thg 7'] as const,
  productivityTitle: 'Năng suất',
  productivityMonths: ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6'] as const,
  approveLabel: 'Phê duyệt',
  rejectLabel: 'Từ chối',
} as const;

export const PRODUCTIVITY_TIMEFRAMES: ReadonlyArray<ProductivityTimeframe> = [
  {
    id: 'week',
    label: 'Tuần này',
    percent: '76%',
    summary: 'Năng suất đội ngũ tăng 76% so với tuần trước.',
    primaryPath:
      'M 0 182 C 28 168, 48 148, 72 174 C 98 198, 126 126, 152 140 C 180 156, 206 58, 234 58 C 262 58, 288 152, 316 136 C 338 124, 348 116, 360 110',
    baselinePath:
      'M 0 190 C 34 176, 58 192, 90 156 C 120 120, 148 158, 180 144 C 212 132, 240 152, 274 118 C 304 86, 332 122, 360 106',
    areaPath:
      'M 0 182 C 28 168, 48 148, 72 174 C 98 198, 126 126, 152 140 C 180 156, 206 58, 234 58 C 262 58, 288 152, 316 136 C 338 124, 348 116, 360 110 L 360 226 L 0 226 Z',
    peakX: 234,
    peakY: 58,
  },
  {
    id: 'month',
    label: 'Tháng này',
    percent: '84%',
    summary: 'Năng suất đội ngũ tăng 84% so với tháng trước.',
    primaryPath:
      'M 0 188 C 34 178, 56 154, 86 158 C 118 162, 142 114, 174 120 C 206 126, 232 48, 260 48 C 288 48, 312 118, 336 104 C 348 96, 354 92, 360 88',
    baselinePath:
      'M 0 194 C 32 184, 62 176, 96 164 C 128 152, 158 168, 192 142 C 224 118, 256 138, 290 122 C 320 108, 342 124, 360 116',
    areaPath:
      'M 0 188 C 34 178, 56 154, 86 158 C 118 162, 142 114, 174 120 C 206 126, 232 48, 260 48 C 288 48, 312 118, 336 104 C 348 96, 354 92, 360 88 L 360 226 L 0 226 Z',
    peakX: 260,
    peakY: 48,
  },
  {
    id: 'quarter',
    label: 'Quý này',
    percent: '91%',
    summary: 'Năng suất đội ngũ tăng 91% so với quý trước.',
    primaryPath:
      'M 0 196 C 36 184, 66 162, 100 144 C 134 126, 158 136, 190 96 C 222 56, 248 44, 282 44 C 312 44, 334 86, 360 72',
    baselinePath:
      'M 0 202 C 38 190, 74 180, 112 162 C 148 144, 182 152, 218 128 C 254 104, 298 118, 360 102',
    areaPath:
      'M 0 196 C 36 184, 66 162, 100 144 C 134 126, 158 136, 190 96 C 222 56, 248 44, 282 44 C 312 44, 334 86, 360 72 L 360 226 L 0 226 Z',
    peakX: 282,
    peakY: 44,
  },
];

export const HERO_FLOW_QUEUE: ReadonlyArray<FlowQueueItem> = [
  {
    id: 'intake',
    label: 'Tiếp nhận yêu cầu',
    subtitle: 'Chuẩn hóa tín hiệu đầu vào tức thì',
    status: 'Hoạt động',
    tone: 'received',
  },
  {
    id: 'ai',
    label: 'Xử lý bằng AI',
    subtitle: 'Phân tích ngữ cảnh và đề xuất bước',
    status: 'Hoạt động',
    tone: 'ai',
  },
  {
    id: 'done',
    label: 'Hoàn thành & Đồng bộ',
    subtitle: 'Cập nhật kết quả và nhật ký luồng',
    status: 'Sẵn sàng',
    tone: 'ready',
  },
];

export const HERO_SPECTRUM_BARS: ReadonlyArray<number> = [
  34, 48, 42, 62, 74, 52, 82, 66, 94, 58, 72, 64, 86, 70, 56, 48, 52, 58,
  66, 74, 84, 78, 90, 82, 68, 76, 60, 72, 84, 78, 88, 70, 80, 64,
];

export const SOLUTION_SECTION = {
  badge: 'GIẢI PHÁP',
  headlineLead: 'Công việc phức tạp.',
  headlineAccent: 'Một hệ thống điều phối.',
  subtitle: 'Tập trung yêu cầu, trí tuệ AI và quyền kiểm soát con người vào một luồng duy nhất.',
} as const;

export const SOLUTION_PILLARS: ReadonlyArray<SolutionPillar> = [
  {
    id: 'orchestrate',
    number: '01',
    titleLead: 'Điều phối mọi yêu cầu',
    titleAccent: 'Trong một hệ thống',
    description:
      'Tập trung mọi tác vụ và quy trình rời rạc vào một luồng vận hành thống nhất, giảm thao tác thủ công và giữ nhịp rõ ràng.',
    diagramType: 'carousel',
  },
  {
    id: 'ai-assist',
    number: '02',
    titleLead: 'AI phân tích ngữ cảnh',
    titleAccent: 'Xử lý tức thì',
    description:
      'Kết nối dữ liệu từ nhiều bước trong quy trình để AI tự động phân loại, tổng hợp và chuẩn bị phương án đề xuất chính xác.',
    diagramType: 'radial',
  },
  {
    id: 'human-control',
    number: '03',
    titleLead: 'Kiểm soát mọi quyết định',
    titleAccent: 'Chủ động & minh bạch',
    description:
      'Con người trực tiếp rà soát các điểm chuyển giao quan trọng, phê duyệt rõ ràng và theo dõi toàn bộ kết quả thực thi.',
    diagramType: 'tree',
  },
];

export const WORKFLOW_SHOWCASE_SECTION = {
  badge: 'WORKFLOW BUILDER',
  headlineLead: 'Mọi bước.',
  headlineAccent: 'Trong một luồng.',
  subtitle: 'Thiết kế, cấu hình và giám sát quy trình trên cùng một không gian.',
  workflowName: 'Luồng điều phối vận hành',
  workflowStatus: 'HOẠT ĐỘNG',
  libraryTitle: 'Thư viện thành phần',
  inspectorTitle: 'Cấu hình thành phần',
  actions: {
    save: 'Lưu',
    test: 'Kiểm tra',
    publish: 'Ban hành',
  },
} as const;

export const BUILDER_LIBRARY: ReadonlyArray<BuilderLibraryItem> = [
  {
    id: 'lib-trigger',
    title: 'Tiếp nhận',
    subtitle: 'Lắng nghe sự kiện đầu vào',
    category: 'intake',
  },
  {
    id: 'lib-ai',
    title: 'AI phân tích',
    subtitle: 'Trích xuất & đề xuất bước',
    category: 'ai',
  },
  {
    id: 'lib-condition',
    title: 'Điều kiện',
    subtitle: 'Rẽ nhánh theo quy tắc',
    category: 'logic',
  },
  {
    id: 'lib-approval',
    title: 'Phê duyệt',
    subtitle: 'Cổng xác nhận con người',
    category: 'human',
  },
];

export const BUILDER_NODES: ReadonlyArray<BuilderCanvasNode> = [
  {
    id: 'node-intake',
    stepCode: '01',
    title: 'Tiếp nhận yêu cầu',
    subtitle: 'Nguồn: Webhook & REST API',
    statusLabel: 'KÍCH HOẠT',
    policy: 'schema: validated_input',
    nodeKey: 'intake_gateway_step',
    requireApproval: false,
    auditLog: true,
    autoRetry: true,
  },
  {
    id: 'node-ai',
    stepCode: '02',
    title: 'AI phân loại & Đề xuất',
    subtitle: 'Phân tích ngữ cảnh nghiệp vụ',
    statusLabel: 'ĐANG CHỌN',
    policy: 'policy: human_review',
    nodeKey: 'ai_orchestration_step',
    requireApproval: true,
    auditLog: true,
    autoRetry: false,
  },
  {
    id: 'node-approval',
    stepCode: '03',
    title: 'Chờ phê duyệt & Hoàn thành',
    subtitle: 'Xác nhận trước khi thực thi',
    statusLabel: 'CỔNG DUYỆT',
    policy: 'gate: explicit_confirm',
    nodeKey: 'human_approval_gate',
    requireApproval: true,
    auditLog: true,
    autoRetry: false,
  },
];

export const CONTROL_MONITORING_SECTION = {
  badge: 'KIỂM SOÁT & GIÁM SÁT',
  headlineLead: 'AI xử lý.',
  headlineAccent: 'Con người quyết định.',
  subtitle:
    'Để AI hỗ trợ công việc, nhưng quyền kiểm soát và khả năng quan sát toàn bộ vận hành vẫn thuộc về bạn.',
  monitorTitle: 'Quan sát toàn bộ vận hành',
  monitorBadge: 'Giám sát liên tục',
  approvalBoxTitle: 'Yêu cầu chờ phê duyệt',
  approvalBoxSubtitle: 'Một hành động cần được xác nhận trước khi thực thi.',
} as const;

export const CONTROL_STEPS: ReadonlyArray<ControlStep> = [
  {
    id: 'step-1',
    index: '01',
    titleLead: 'Tiếp nhận',
    titleAccent: 'Yêu cầu mới',
    caption:
      'Mọi sự kiện đầu vào từ Webhook, API hoặc biểu mẫu được chuẩn hóa tức thì vào luồng xử lý.',
    monitorHeadline: 'Đã tiếp nhận',
    monitorSubtag: 'Luồng đầu vào hoạt động',
    arcAngleDeg: -48,
  },
  {
    id: 'step-2',
    index: '02',
    titleLead: 'AI xử lý',
    titleAccent: 'Ngữ cảnh nghiệp vụ',
    caption:
      'Mô hình AI phân loại mức độ ưu tiên, trích xuất thông tin trọng yếu và đối chiếu quy tắc vận hành.',
    monitorHeadline: 'Đang phân tích',
    monitorSubtag: 'AI xử lý tự động',
    arcAngleDeg: -16,
  },
  {
    id: 'step-3',
    index: '03',
    titleLead: 'Đề xuất',
    titleAccent: 'Phương án hành động',
    caption:
      'Hệ thống soạn sẵn cấu trúc thực thi và định tuyến chính xác tới đúng người phụ trách thẩm quyền.',
    monitorHeadline: 'Sẵn sàng duyệt',
    monitorSubtag: 'Đã tạo đề xuất hành động',
    arcAngleDeg: 14,
  },
  {
    id: 'step-4',
    index: '04',
    titleLead: 'Con người',
    titleAccent: 'Phê duyệt quyết định',
    caption:
      'Điểm kiểm soát trọng yếu giúp bạn trực tiếp xác nhận, điều chỉnh hoặc tạm dừng trước khi thực thi.',
    monitorHeadline: 'Chờ phê duyệt',
    monitorSubtag: 'Một hành động cần xác nhận',
    arcAngleDeg: 42,
    highlight: true,
  },
  {
    id: 'step-5',
    index: '05',
    titleLead: 'Hoàn thành &',
    titleAccent: 'Nhật ký hoạt động',
    caption:
      'Tự động đồng bộ kết quả sang các hệ thống liên quan và lưu vết kiểm soát đầy đủ theo phiên.',
    monitorHeadline: 'Hoàn tất luồng',
    monitorSubtag: 'Nhật ký đã đồng bộ',
    arcAngleDeg: 68,
  },
];

export const MONITORING_BARS: ReadonlyArray<{
  readonly id: string;
  readonly heightPct: number;
  readonly tone: 'base' | 'sage' | 'lime';
}> = [
  { id: 'b1', heightPct: 28, tone: 'base' },
  { id: 'b2', heightPct: 44, tone: 'base' },
  { id: 'b3', heightPct: 30, tone: 'base' },
  { id: 'b4', heightPct: 68, tone: 'sage' },
  { id: 'b5', heightPct: 92, tone: 'lime' },
  { id: 'b6', heightPct: 62, tone: 'sage' },
  { id: 'b7', heightPct: 38, tone: 'base' },
  { id: 'b8', heightPct: 32, tone: 'base' },
  { id: 'b9', heightPct: 48, tone: 'base' },
  { id: 'b10', heightPct: 34, tone: 'base' },
];

export const MONITORING_ROWS: ReadonlyArray<MonitoringRow> = [
  {
    id: 'm-running',
    label: 'Quy trình đang chạy',
    detail: 'Luồng điều phối chính',
    active: true,
  },
  {
    id: 'm-recent',
    label: 'Lượt thực thi gần đây',
    detail: 'Trạng thái xử lý ổn định',
  },
  {
    id: 'm-pending',
    label: 'Các yêu cầu chờ phê duyệt',
    detail: 'Đang chờ xác nhận',
  },
  {
    id: 'm-audit',
    label: 'Nhật ký hoạt động',
    detail: 'Ghi nhận đầy đủ theo phiên',
  },
];

export const CONNECTED_SECTION = {
  badge: 'KẾT NỐI',
  headlineLead: 'Kết nối',
  headlineAccent: 'mọi hoạt động.',
  subtitle: 'Một hệ thống điều phối. Nhiều thành phần phối hợp.',
  coreLabel: 'VADIRAS FLOW',
} as const;

export const GENERIC_CONNECTORS: ReadonlyArray<GenericConnector> = [
  {
    id: 'webhook',
    name: 'Webhook',
    subtitle: 'Nhận sự kiện tức thì',
    icon: 'webhook',
    positionClass: 'md:translate-y-12',
  },
  {
    id: 'rest-api',
    name: 'REST API',
    subtitle: 'Đồng bộ hai chiều',
    icon: 'api',
    positionClass: 'md:-translate-y-6',
  },
  {
    id: 'email',
    name: 'Email',
    subtitle: 'Thông báo & kích hoạt',
    icon: 'email',
    positionClass: 'md:-translate-y-6',
  },
  {
    id: 'database',
    name: 'Database',
    subtitle: 'Lưu trữ bản ghi',
    icon: 'database',
    positionClass: 'md:translate-y-12',
  },
];

export const FINAL_CTA_CONTENT = {
  badge: 'BẮT ĐẦU',
  headlineLead: 'Đưa quy trình vào',
  headlineAccent: 'vận hành.',
  subtitle: 'Bắt đầu xây dựng cách làm việc thông minh hơn cùng VADIRAS FLOW.',
  primaryCta: 'Mở không gian làm việc',
  secondaryCta: 'Khám phá quy trình',
} as const;

export const FOOTER_GROUPS: ReadonlyArray<FooterLinkGroup> = [
  {
    heading: 'Nền tảng',
    links: [
      { label: 'Tổng quan', href: '#hero' },
      { label: 'Workflow Builder', href: '#workflow' },
      { label: 'Kiểm soát & Giám sát', href: '#control' },
    ],
  },
  {
    heading: 'Giải pháp',
    links: [
      { label: 'Điều phối công việc', href: '#solutions' },
      { label: 'AI hỗ trợ xử lý', href: '#solutions' },
      { label: 'Kết nối hoạt động', href: '#connected' },
    ],
  },
  {
    heading: 'Tài liệu',
    links: [
      { label: 'Kiến trúc luồng', href: '#workflow' },
      { label: 'Webhook & REST API', href: '#connected' },
      { label: 'Phê duyệt vận hành', href: '#control' },
    ],
  },
  {
    heading: 'Liên hệ',
    links: [
      { label: 'Đăng nhập', href: '#workspace-modal', isAccent: true },
      { label: 'Mở không gian làm việc', href: '#workspace-modal' },
    ],
  },
];
