/**
 * Bộ chuyển đổi ngôn ngữ nghiệp vụ thân thiện cho toàn bộ giao diện VADIRAS FLOW.
 * Nghiêm cấm hiển thị mã kỹ thuật backend, tên hàm, mã băm, đường dẫn API hay enum thô.
 */

export interface StepVisualMeta {
  label: string;
  description: string;
  category: 'start' | 'ai' | 'approval' | 'human' | 'integration' | 'verify' | 'end';
}

const STEP_META_MAP: Record<string, StepVisualMeta> = {
  TRIGGER: {
    label: 'Tiếp nhận yêu cầu',
    description: 'Khởi tạo quy trình tự động từ yêu cầu đầu vào',
    category: 'start',
  },
  CLASSIFY: {
    label: 'Phân loại thông minh',
    description: 'Nhận diện nhóm việc, mức độ ưu tiên và bộ phận phụ trách',
    category: 'ai',
  },
  AI_ANALYSIS: {
    label: 'Trợ lý AI phân tích',
    description: 'Phân tích ngữ cảnh, đánh giá rủi ro và gợi ý giải pháp',
    category: 'ai',
  },
  CONDITION: {
    label: 'Kiểm tra điều kiện',
    description: 'Rẽ nhánh tự động dựa trên mức độ rủi ro hoặc dữ liệu thực tế',
    category: 'approval',
  },
  AGENT_TASK: {
    label: 'Tác vụ trợ lý tự động',
    description: 'Trợ lý AI chuẩn bị dữ liệu và đề xuất bước tiếp theo',
    category: 'ai',
  },
  HUMAN_TASK: {
    label: 'Giao việc xử lý',
    description: 'Phân công công việc rõ ràng kèm hướng dẫn cho người phụ trách',
    category: 'human',
  },
  APPROVAL: {
    label: 'Cổng phê duyệt an toàn',
    description: 'Yêu cầu người có thẩm quyền xác nhận trước khi thực thi',
    category: 'approval',
  },
  CONNECTOR_ACTION: {
    label: 'Tự động thực thi ngoài',
    description: 'Đồng bộ và tạo tác vụ sang hệ thống liên kết đã cấp phép',
    category: 'integration',
  },
  NOTIFICATION: {
    label: 'Gửi thông báo tiến độ',
    description: 'Cập nhật tự động cho các bên liên quan',
    category: 'integration',
  },
  WAIT_EVENT: {
    label: 'Chờ phản hồi / sự kiện',
    description: 'Tạm chờ xác nhận bổ sung từ người dùng hoặc đối tác',
    category: 'human',
  },
  VERIFICATION: {
    label: 'Xác minh kết quả thực tế',
    description: 'Kiểm tra đối chiếu kết quả trước khi chốt hoàn tất',
    category: 'verify',
  },
  END: {
    label: 'Hoàn tất quy trình',
    description: 'Đóng quy trình và lưu nhận định vào lịch sử vận hành',
    category: 'end',
  },
};

export function humanizeStepType(rawType: unknown): StepVisualMeta {
  const key = String(rawType ?? '').trim().toUpperCase();
  if (STEP_META_MAP[key]) return STEP_META_MAP[key];
  return {
    label: 'Bước xử lý tự động',
    description: 'Thực hiện công đoạn theo quy trình đã cấu hình',
    category: 'ai',
  };
}

export function humanizeRequestType(rawType: unknown): string {
  switch (String(rawType ?? '').trim().toUpperCase()) {
    case 'INCIDENT':
      return 'Sự cố khẩn cấp';
    case 'CHANGE':
      return 'Thay đổi hệ thống';
    case 'SERVICE_REQUEST':
      return 'Yêu cầu dịch vụ';
    case 'ONBOARDING':
      return 'Tiếp nhận mới';
    case 'INTERNAL_TASK':
      return 'Công việc nội bộ';
    default:
      return 'Yêu cầu xử lý';
  }
}

export function humanizePriority(rawPriority: unknown): string {
  switch (String(rawPriority ?? '').trim().toUpperCase()) {
    case 'P1_CRITICAL':
    case 'P1':
      return 'Khẩn cấp';
    case 'P2_HIGH':
    case 'P2':
      return 'Ưu tiên cao';
    case 'P3_MEDIUM':
    case 'P3':
      return 'Trung bình';
    case 'P4_LOW':
    case 'P4':
      return 'Thấp';
    default:
      return 'Trung bình';
  }
}

export function humanizeRiskLevel(rawRisk: unknown): {
  label: string;
  tone: 'teal' | 'amber' | 'coral' | 'neutral';
} {
  switch (String(rawRisk ?? '').trim().toUpperCase()) {
    case 'LOW':
      return { label: 'An toàn · Rủi ro thấp', tone: 'teal' };
    case 'MEDIUM':
      return { label: 'Cần lưu ý · Rủi ro vừa', tone: 'amber' };
    case 'HIGH':
      return { label: 'Rủi ro cao', tone: 'coral' };
    case 'CRITICAL':
      return { label: 'Rủi ro nghiêm trọng', tone: 'coral' };
    default:
      return { label: 'Đang đánh giá', tone: 'neutral' };
  }
}

export function humanizeRunStatus(rawStatus: unknown): {
  label: string;
  tone: 'blue' | 'teal' | 'amber' | 'coral' | 'neutral';
} {
  switch (String(rawStatus ?? '').trim().toUpperCase()) {
    case 'RUNNING':
      return { label: 'Đang tự động chạy', tone: 'blue' };
    case 'QUEUED':
      return { label: 'Đang khởi động', tone: 'blue' };
    case 'WAITING_APPROVAL':
    case 'WAITING_HUMAN':
    case 'WAITING_EVENT':
      return { label: 'Chờ xác nhận', tone: 'amber' };
    case 'PAUSED':
      return { label: 'Đang tạm dừng', tone: 'amber' };
    case 'COMPLETED':
      return { label: 'Đã hoàn thành', tone: 'teal' };
    case 'CANCELLED':
      return { label: 'Đã hủy', tone: 'coral' };
    case 'FAILED':
    case 'TIMED_OUT':
      return { label: 'Gặp sự cố', tone: 'coral' };
    default:
      return { label: 'Sẵn sàng', tone: 'neutral' };
  }
}

export function humanizeVerificationOutcome(rawOutcome: unknown): string {
  switch (String(rawOutcome ?? '').trim().toUpperCase()) {
    case 'VERIFIED':
      return 'Đã xác minh hoàn tất';
    case 'PARTIALLY_VERIFIED':
      return 'Đã xác minh một phần';
    case 'FAILED':
      return 'Xác minh chưa đạt';
    case 'UNVERIFIED':
    default:
      return 'Chờ xác nhận kết quả';
  }
}

export function humanizeDepartment(rawCode: unknown): string {
  switch (String(rawCode ?? '').trim().toUpperCase()) {
    case 'ENGINEERING':
      return 'Phòng Kỹ thuật & Phát triển';
    case 'DEVOPS':
      return 'Phòng Vận hành Hạ tầng';
    case 'SUPPORT':
      return 'Phòng Chăm sóc Khách hàng';
    case 'SECURITY':
      return 'Bộ phận An toàn Thông tin';
    case 'PRODUCT':
      return 'Phòng Quản lý Sản phẩm';
    case 'MANAGEMENT':
      return 'Ban Giám đốc';
    case 'FINANCE':
      return 'Phòng Tài chính – Kế toán';
    case 'SALES':
      return 'Phòng Kinh doanh';
    case 'HR':
      return 'Phòng Nhân sự';
    case 'OPERATIONS':
      return 'Phòng Vận hành';
    case 'MARKETING':
      return 'Phòng Tiếp thị';
    default:
      return String(rawCode ?? 'Bộ phận phụ trách');
  }
}

export function humanizeAgentRole(roleCode: unknown): string {
  switch (String(roleCode ?? '').trim().toLowerCase()) {
    case 'supervisor':
      return 'Điều phối viên trưởng';
    case 'request_analyst':
      return 'Chuyên viên Phân tích Yêu cầu';
    case 'technical_analyst':
      return 'Chuyên viên Kỹ thuật';
    case 'operations_analyst':
      return 'Chuyên viên Vận hành';
    case 'security_risk_analyst':
      return 'Chuyên viên An toàn & Rủi ro';
    case 'workflow_planner':
      return 'Trợ lý Thiết kế Quy trình';
    case 'critic_reviewer':
      return 'Trợ lý Rà soát & Phản biện';
    case 'executor_worker':
      return 'Trợ lý Thực thi';
    case 'verification_worker':
      return 'Trợ lý Xác minh Kết quả';
    default:
      return 'Trợ lý AI chuyên trách';
  }
}

export function humanizeHistoryAction(rawAction: unknown): string {
  const key = String(rawAction ?? '').trim().toUpperCase();
  const map: Record<string, string> = {
    PERSONAL_REGISTERED: 'Khởi tạo không gian làm việc cá nhân',
    PERSONAL_REQUEST_CREATED: 'Tạo yêu cầu tự động hóa mới',
    PERSONAL_AI_ANALYZED: 'Trợ lý AI hoàn tất phân tích yêu cầu',
    PERSONAL_WORKFLOW_CREATED: 'Thiết lập quy trình tự động mới',
    PERSONAL_WORKFLOW_PUBLISHED: 'Kích hoạt quy trình tự động',
    PERSONAL_WORKFLOW_RUN_STARTED: 'Bắt đầu chạy quy trình tự động',
    PERSONAL_WORKFLOW_RUN_PAUSED: 'Tạm dừng quy trình đang chạy',
    PERSONAL_WORKFLOW_RUN_RESUMED: 'Tiếp tục chạy quy trình',
    PERSONAL_WORKFLOW_RUN_CANCELLED: 'Hủy quy trình đang chạy',
    PERSONAL_TASK_CREATED: 'Thêm công việc mới',
    PERSONAL_TASK_COMPLETED: 'Hoàn thành công việc',
    PERSONAL_MEMORY_CREATED: 'Lưu ghi chú vào bộ nhớ riêng',
    PERSONAL_DATA_EXPORTED: 'Xuất bản sao lưu dữ liệu cá nhân',
    PERSONAL_WORKSPACE_UPDATED: 'Cập nhật thông tin không gian cá nhân',
  };
  if (map[key]) return map[key];
  return 'Cập nhật hoạt động trong không gian làm việc';
}

export function formatFriendlyDate(rawIso: unknown): string {
  const raw = String(rawIso ?? '').trim();
  if (!raw) return 'Vừa xong';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return dt.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDepartmentLabel(dept?: string): string {
  const clean = String(dept ?? '').trim();
  if (!clean) return 'Chưa phân phòng ban';
  const lower = clean.toLowerCase();
  if (
    lower.startsWith('phòng ') ||
    lower.startsWith('ban ') ||
    lower.startsWith('khách hàng') ||
    lower.startsWith('bộ phận ') ||
    lower.startsWith('trung tâm ') ||
    lower.startsWith('đội ') ||
    lower.startsWith('nhóm ') ||
    lower.startsWith('không gian ')
  ) {
    return clean;
  }
  return `Phòng ${clean}`;
}

export function formatPersonDepartment(name?: string, dept?: string): string {
  const cleanName = String(name ?? '').trim() || 'Thành viên';
  const cleanDept = String(dept ?? '').trim();
  if (!cleanDept) return cleanName;
  return `${cleanName} — ${formatDepartmentLabel(cleanDept)}`;
}

export function sanitizeAnalysisSummary(rawSummary: unknown, structured?: Record<string, unknown>): string {
  const text = String(rawSummary ?? '').trim();
  const blockers = Array.isArray(structured?.hard_blockers)
    ? structured.hard_blockers.map((b) => String(b).trim()).filter(Boolean)
    : [];
  const missing = Array.isArray(structured?.missing_information)
    ? structured.missing_information.map((m) => String(m).trim()).filter(Boolean)
    : [];

  // Replace raw enum/technical labels in backend mock summary with natural Vietnamese while preserving key details
  if (!text || text.includes('| Loại đề xuất:') || text.includes('COMPLETED') || text.includes('NO_SAFE_PLAN')) {
    const reqType = humanizeRequestType(
      structured?.recommended_request_type ?? structured?.request_type
    );
    const dept = humanizeDepartment(
      structured?.recommended_department ?? structured?.department_code ?? structured?.suggested_department
    );
    const prio = humanizePriority(
      structured?.recommended_priority ?? structured?.priority
    );
    const risk = humanizeRiskLevel(structured?.risk_level).label;
    const parts = [
      `AI phân loại đây là ${reqType.toLowerCase()} (mức ${prio.toLowerCase()}), đề xuất chuyển tới ${dept} với đánh giá "${risk}".`,
    ];
    if (blockers.length > 0) {
      parts.push(`Cảnh báo chặn tự động: ${blockers.join(' ')}`);
    }
    if (missing.length > 0) {
      parts.push(`Cần bổ sung: ${missing.join(' ')}`);
    }
    return parts.join(' ');
  }
  return text
    .replace(/INCIDENT/g, 'Sự cố khẩn cấp')
    .replace(/CHANGE/g, 'Thay đổi hệ thống')
    .replace(/SERVICE_REQUEST/g, 'Yêu cầu dịch vụ')
    .replace(/ONBOARDING/g, 'Tiếp nhận mới')
    .replace(/INTERNAL_TASK/g, 'Công việc nội bộ')
    .replace(/P1_CRITICAL/g, 'Khẩn cấp')
    .replace(/P2_HIGH/g, 'Ưu tiên cao')
    .replace(/P3_MEDIUM/g, 'Trung bình')
    .replace(/P4_LOW/g, 'Thấp')
    .replace(/`/g, '');
}
