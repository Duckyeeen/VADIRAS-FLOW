import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  FolderKanban,
  Mail,
  MessageSquarePlus,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { customerApi } from '../../api/customer';
import { API_CONFIG, ApiError, getErrorUserMessage } from '../../api/client';
import { PanelCard } from '../../components/bento';
import { ConfirmDialog } from '../../components/motion';
import { StatusBadge } from '../../components/shell/StatusBadge';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatFriendlyDate } from '../../lib/humanize';
import {
  PRIORITY_SHORT_LABEL,
  type CustomerInvitation,
  type CustomerProjectRequest,
  type CustomerProjectSummary,
  type RequestPriority,
  type RequestStatus,
  type RequestType,
} from '../../types/backend';

type CustomerInvitationItem = CustomerInvitation & { project_id: string };

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;

const asString = (value: unknown): string => (typeof value === 'string' ? value : '');

const formatDateTime = (value: unknown): string => {
  const raw = asString(value);
  if (!raw) return '—';
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? raw : date.toLocaleString('vi-VN');
};

const mapProject = (value: unknown): CustomerProjectSummary | null => {
  const item = asRecord(value);
  if (!item) return null;
  const id = asString(item.project_id ?? item.id);
  const code = asString(item.project_code ?? item.code);
  const name = asString(item.project_name ?? item.name);
  if (!id || !code || !name) return null;
  return {
    id,
    code,
    name,
    organization_name: asString(item.organization_name),
    project_role: asString(item.project_role || 'CUSTOMER_MEMBER') as CustomerProjectSummary['project_role'],
    status: asString(item.status || 'ACTIVE') as CustomerProjectSummary['status'],
  };
};

const mapInvitation = (value: unknown): CustomerInvitationItem | null => {
  const item = asRecord(value);
  if (!item) return null;
  const id = asString(item.id);
  const projectId = asString(item.project_id);
  if (!id || !projectId) return null;
  return {
    id,
    project_id: projectId,
    project_code: asString(item.project_code),
    project_name: asString(item.project_name),
    organization_name: asString(item.organization_name),
    role: asString(item.role || 'CUSTOMER_MEMBER') as CustomerInvitation['role'],
    status: asString(item.status).toLowerCase() as CustomerInvitation['status'],
    expires_at: asString(item.expires_at),
  };
};

const mapRequest = (value: unknown): CustomerProjectRequest | null => {
  const item = asRecord(value);
  if (!item) return null;
  const id = asString(item.id);
  const requestNumber = asString(item.request_number);
  const title = asString(item.title);
  if (!id || !requestNumber || !title) return null;
  const messages = Array.isArray(item.messages) ? item.messages : [];
  return {
    id,
    request_number: requestNumber,
    title,
    request_type: asString(item.request_type || 'SERVICE_REQUEST') as RequestType,
    priority: asString(item.priority || 'P3_MEDIUM') as RequestPriority,
    status: asString(item.status || 'OPEN') as RequestStatus,
    updated_at: formatDateTime(item.updated_at),
    verification_outcome: 'UNVERIFIED',
    verification_ref: 'Chưa có kết quả xác minh',
    verification_time: '—',
    public_messages: messages.flatMap((message) => {
      const record = asRecord(message);
      if (!record || !asString(record.id)) return [];
      return [{
        id: asString(record.id),
        author: asString(record.author_user_id) || 'Thành viên dự án',
        time: formatDateTime(record.created_at),
        body: asString(record.body),
      }];
    }),
  };
};

export const CustomerPortalScreen: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { projectId } = useParams();
  const isInvitationsView = location.pathname.startsWith('/customer/invitations');

  const {
    notify,
  } = useWorkspace();

  const [projects, setProjects] = useState<CustomerProjectSummary[]>([]);
  const [invitations, setInvitations] = useState<CustomerInvitationItem[]>([]);
  const [localRequests, setLocalRequests] = useState<CustomerProjectRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | RequestStatus>('ALL');
  const [selectedId, setSelectedId] = useState('');
  const [replyText, setReplyText] = useState('');
  const [clarificationText, setClarificationText] = useState('');
  const [projectUnavailable, setProjectUnavailable] = useState(false);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [isLoadingProjects, setIsLoadingProjects] = useState(!API_CONFIG.useMockData);
  const [isLoadingInvitations, setIsLoadingInvitations] = useState(!API_CONFIG.useMockData);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);
  const [resourceError, setResourceError] = useState<string | null>(null);

  // Create Request Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newType, setNewType] = useState<RequestType>('INCIDENT');
  const [newPriority, setNewPriority] = useState<RequestPriority>('P2_HIGH');

  const activeProject =
    projects.find((p) => p.id === projectId || p.code === projectId) ?? (projectId ? undefined : projects[0]);
  const activeProjectId = activeProject?.id;

  // Live API hydration for projects & invitations
  useEffect(() => {
    if (API_CONFIG.useMockData) {
      setProjects([]);
      setInvitations([]);
      setVerificationRequired(false);
      setIsLoadingProjects(false);
      setIsLoadingInvitations(false);
      return;
    }
    let active = true;
    setProjectUnavailable(false);
    setResourceError(null);
    setIsLoadingProjects(true);
    customerApi
      .listProjects()
      .then((res) => {
        const items = Array.isArray(res.items) ? res.items.map(mapProject).filter(
          (project): project is CustomerProjectSummary => project !== null
        ) : [];
        if (!active) return;
        setProjects(items);
        setProjectUnavailable(Boolean(projectId && !items.some((project) => project.id === projectId || project.code === projectId)));
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setProjectUnavailable(true);
        } else {
          const parsed = getErrorUserMessage(err);
          setResourceError(parsed.description ? `${parsed.title} — ${parsed.description}` : parsed.title);
        }
      })
      .finally(() => {
        if (active) setIsLoadingProjects(false);
      });

    setIsLoadingInvitations(true);
    customerApi
      .listInvitations()
      .then((res) => {
        if (!active) return;
        const items = Array.isArray(res.items) ? res.items.map(mapInvitation).filter(
          (invitation): invitation is CustomerInvitationItem => invitation !== null
        ) : [];
        setInvitations(items);
        if (res.verification_required) {
          setVerificationRequired(true);
        } else {
          setVerificationRequired(false);
        }
      })
      .catch((err) => {
        if (!active) return;
        const parsed = getErrorUserMessage(err);
        setResourceError(parsed.description ? `${parsed.title} — ${parsed.description}` : parsed.title);
      })
      .finally(() => {
        if (active) setIsLoadingInvitations(false);
      });
    return () => { active = false; };
  }, [projectId, location.pathname]);

  useEffect(() => {
    if (!activeProjectId || API_CONFIG.useMockData) {
      setLocalRequests([]);
      setIsLoadingRequests(false);
      return;
    }
    let active = true;
    setIsLoadingRequests(true);
    customerApi.listProjectRequests(activeProjectId).then((res) => {
      if (!active) return;
      const items = Array.isArray(res.items) ? res.items.map(mapRequest).filter(
        (request): request is CustomerProjectRequest => request !== null
      ) : [];
      setLocalRequests(items);
      setSelectedId(items[0]?.id ?? '');
    }).catch((err) => {
      if (!active) return;
      if (err instanceof ApiError && err.status === 404) {
        setProjectUnavailable(true);
      } else {
        const parsed = getErrorUserMessage(err);
        setResourceError(parsed.description ? `${parsed.title} — ${parsed.description}` : parsed.title);
      }
      setLocalRequests([]);
    }).finally(() => {
      if (active) setIsLoadingRequests(false);
    });
    return () => { active = false; };
  }, [activeProjectId]);

  const pendingInvites = invitations.filter((invitation) => invitation.status === 'pending');

  const filtered = useMemo(
    () =>
      localRequests.filter(
        (r) => statusFilter === 'ALL' || r.status === statusFilter
      ),
    [localRequests, statusFilter]
  );

  const selected = filtered.find((r) => r.id === selectedId) ?? filtered[0] ?? null;

  const handleCreateRequest = async () => {
    if (!activeProject || newTitle.trim().length < 3) {
      notify({ type: 'error', title: 'Vui lòng nhập tiêu đề yêu cầu (tối thiểu 3 ký tự)' });
      return;
    }
    try {
      if (API_CONFIG.useMockData) {
        notify({ type: 'error', title: 'Customer API đang tắt; không thể tạo Request thật.' });
        return;
      }
      const response = await customerApi.createProjectRequest(activeProject.id, {
        title: newTitle.trim(),
        description: newDesc.trim() || newTitle.trim(),
        request_type: newType,
        priority: newPriority,
      });
      const created = mapRequest(response);
      if (!created) throw new Error('API không trả về Request đã tạo.');
      setLocalRequests((prev) => [created, ...prev]);
      setSelectedId(created.id);
      notify({
        type: 'success',
        title: `Đã gửi yêu cầu ${created.request_number}`,
        description: `Yêu cầu thuộc dự án ${activeProject.name || activeProject.code} đã được tiếp nhận an toàn.`,
      });
      setNewTitle('');
      setNewDesc('');
      setCreateOpen(false);
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  const handleClarificationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !activeProject || !clarificationText.trim()) return;
    try {
      if (API_CONFIG.useMockData) return;
      await customerApi.postClarification(activeProject.id, selected.id, {
        answer: clarificationText.trim(),
      });
      const response = await customerApi.listProjectRequests(activeProject.id);
      const items = Array.isArray(response.items) ? response.items.map(mapRequest).filter(
        (request): request is CustomerProjectRequest => request !== null
      ) : [];
      setLocalRequests(items);
      setClarificationText('');
      notify({
        type: 'success',
        title: 'Đã gửi bổ sung thông tin làm rõ',
        description: 'Yêu cầu đã tự động mở lại trạng thái Đang mở (OPEN).',
      });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  const handleRespondInvite = async (invId: string, accept: boolean) => {
    const invitation = invitations.find((item) => item.id === invId);
    if (!invitation) return;
    try {
      if (API_CONFIG.useMockData) return;
      if (accept) {
        await customerApi.acceptInvitation(invId);
      } else {
        await customerApi.declineInvitation(invId);
      }
      const nextStatus: CustomerInvitation['status'] = accept ? 'accepted' : 'declined';
      setInvitations((prev) => prev.map((item) => item.id === invId ? { ...item, status: nextStatus } : item));
      notify({
        type: 'success',
        title: accept ? 'Đã tham gia dự án' : 'Đã từ chối lời mời',
        description: invitation.project_code,
      });
      if (accept) navigate(`/customer/projects/${invitation.project_id}`);
    } catch (err) {
      const invitationStateErrors = new Set([
        'INVITATION_REVOKED',
        'INVITATION_EXPIRED',
        'PROJECT_UNAVAILABLE',
        'NOT_FOUND',
      ]);
      if (err instanceof ApiError && invitationStateErrors.has(err.code)) {
        setInvitations((prev) => prev.filter((item) => item.id !== invId));
        try {
          const response = await customerApi.listInvitations();
          const refreshed = Array.isArray(response.items)
            ? response.items.map(mapInvitation).filter(
                (item): item is CustomerInvitationItem => item !== null
              )
            : [];
          setInvitations(refreshed);
          setVerificationRequired(Boolean(response.verification_required));
        } catch {
          // Keep the stale invitation removed if the refresh itself is unavailable.
        }

        if (err.code === 'INVITATION_EXPIRED' && !accept) {
          notify({
            type: 'success',
            title: 'Lời mời đã hết hạn',
            description: 'Danh sách lời mời đã được cập nhật.',
          });
          return;
        }

        const messageByCode: Record<string, string> = {
          INVITATION_REVOKED: 'Lời mời đã bị thu hồi.',
          INVITATION_EXPIRED: 'Lời mời đã hết hạn.',
          PROJECT_UNAVAILABLE: 'Dự án không còn khả dụng.',
          NOT_FOUND: 'Lời mời hoặc dự án không còn khả dụng.',
        };
        notify({ type: 'error', title: messageByCode[err.code] });
        return;
      }
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  if (isInvitationsView) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="vdr-h1 text-[#20251D]">Lời mời tham gia dự án</h1>
            <p className="mt-1 text-[13px] text-[#818779]">
              Xem và phản hồi lời mời từ các tổ chức vận hành trên VADIRAS FLOW.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/customer/projects')}
            className="vdr-btn-secondary"
          >
            Quay lại dự án của tôi
          </button>
        </div>

        {verificationRequired ? (
          <PanelCard accent="amber" icon={<AlertTriangle className="h-4 w-4" />} title="Cần xác minh email để xem lời mời">
            <p className="text-[13px] text-[#5F655A]">
              Hệ thống yêu cầu xác minh địa chỉ email trước khi hiển thị danh sách lời mời dự án khách hàng.
            </p>
            <button
              type="button"
              onClick={() => navigate('/verify-email')}
              className="vdr-btn-primary mt-3"
            >
              Xác minh email ngay
            </button>
          </PanelCard>
        ) : (
          <PanelCard
            title="Danh sách lời mời"
            icon={<Mail className="h-4 w-4" />}
            accent="olive"
            badge={<StatusBadge tone="amber">{pendingInvites.length} chờ phản hồi</StatusBadge>}
          >
            <div className="space-y-3">
              {resourceError ? (
                <p className="rounded-lg border border-[#E7E9E1] bg-[#F7F8F4] p-3 text-[13px] text-[#5F655A]">
                  {resourceError}
                </p>
              ) : null}
              {isLoadingInvitations ? (
                <p className="rounded-lg border border-[#E7E9E1] bg-[#F7F8F4] p-3 text-[13px] text-[#5F655A]">
                  Đang tải lời mời từ hệ thống…
                </p>
              ) : null}
              {!isLoadingInvitations && invitations.length === 0 && !resourceError ? (
                <p className="rounded-lg border border-[#E7E9E1] bg-[#F7F8F4] p-3 text-[13px] text-[#5F655A]">
                  Hiện chưa có lời mời dự án nào.
                </p>
              ) : null}
              {invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="vdr-technical font-semibold text-[#20251D]">
                        {inv.project_code}
                      </span>
                      <StatusBadge
                        tone={
                          inv.status === 'accepted'
                            ? 'teal'
                            : inv.status === 'pending'
                            ? 'amber'
                            : 'neutral'
                        }
                      >
                        {inv.status === 'accepted'
                          ? 'Đã chấp nhận'
                          : inv.status === 'pending'
                          ? 'Chờ phản hồi'
                          : inv.status === 'declined'
                          ? 'Đã từ chối'
                          : inv.status === 'revoked'
                          ? 'Đã thu hồi'
                          : 'Hết hạn'}
                      </StatusBadge>
                    </div>
                    <p className="mt-1 font-medium text-[#20251D]">{inv.project_name}</p>
                    <p className="mt-0.5 text-[12px] text-[#818779]">
                      Tổ chức: {inv.organization_name} · Vai trò:{' '}
                      {inv.role === 'CUSTOMER_ADMIN'
                        ? 'Quản trị viên dự án'
                        : inv.role === 'CUSTOMER_VIEWER'
                        ? 'Người xem'
                        : 'Thành viên dự án'}{' '}
                      · Hết hạn: {formatFriendlyDate(inv.expires_at)}
                    </p>
                  </div>

                  {inv.status === 'pending' ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRespondInvite(inv.id, false)}
                        className="vdr-btn-secondary h-8 px-3 text-[12px]"
                      >
                        Từ chối
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRespondInvite(inv.id, true)}
                        className="vdr-btn-primary h-8 px-3 text-[12px]"
                      >
                        Chấp nhận
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </PanelCard>
        )}
      </div>
    );
  }

  if (projectUnavailable) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <PanelCard
          title="Dự án không còn khả dụng"
          icon={<AlertTriangle className="h-4 w-4" />}
          accent="coral"
        >
          <p className="text-[13px] text-[#5F655A]">
            Dự án không còn khả dụng hoặc bạn đã bị thu hồi quyền truy cập.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => navigate('/customer/invitations')}
              className="vdr-btn-primary"
            >
              Xem lời mời dự án
            </button>
          </div>
        </PanelCard>
      </div>
    );
  }

  if (isLoadingProjects) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <PanelCard title="Đang tải dự án" icon={<FolderKanban className="h-4 w-4" />} accent="olive">
          <p className="text-[13px] text-[#5F655A]">Đang lấy các dự án bạn được cấp quyền từ hệ thống.</p>
        </PanelCard>
      </div>
    );
  }

  if (!activeProject) {
    return (
      <div className="mx-auto max-w-xl py-12">
        <PanelCard title="Chưa có dự án được cấp quyền" icon={<FolderKanban className="h-4 w-4" />} accent="olive">
          <p className="text-[13px] text-[#5F655A]">
            Các dự án sẽ xuất hiện sau khi bạn tham gia lời mời của tổ chức.
          </p>
          {resourceError ? <p className="mt-2 text-[12px] text-[#8B4B40]">{resourceError}</p> : null}
          <button
            type="button"
            onClick={() => navigate('/customer/invitations')}
            className="vdr-btn-primary mt-4"
          >
            Xem lời mời dự án
          </button>
        </PanelCard>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Pending Project Invitation Banner */}
      {pendingInvites[0] ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D3DEC2] bg-[#F2F4EC] px-4 py-3 text-[13px] text-[#20251D]">
          <div className="flex items-center gap-2.5">
            <Mail className="h-4 w-4 shrink-0 text-[#596A40]" />
            <span>
              Bạn có {pendingInvites.length} lời mời mới vào dự án{' '}
              <span className="vdr-technical font-medium">{pendingInvites[0].project_code}</span> ·{' '}
              {pendingInvites[0].project_name} ({pendingInvites[0].organization_name})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleRespondInvite(pendingInvites[0].id, false)}
              className="vdr-btn-secondary h-8 px-3 text-[12px]"
            >
              Từ chối
            </button>
            <button
              type="button"
              onClick={() => handleRespondInvite(pendingInvites[0].id, true)}
              className="vdr-btn-primary h-8 px-3 text-[12px]"
            >
              Chấp nhận
            </button>
          </div>
        </div>
      ) : null}

      {/* Header + Multi-Project Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="vdr-h1 text-[#20251D]">
              {activeProject.code} · {activeProject.name}
            </h1>
            <StatusBadge tone="teal" dot>
              Đang hoạt động
            </StatusBadge>
            <span className="rounded-full border border-[#E7E9E1] bg-[#F1F2EE] px-2.5 py-0.5 text-[11px] font-medium text-[#5F655A]">
              {activeProject.project_role === 'CUSTOMER_ADMIN'
                ? 'Quản trị viên dự án'
                : 'Thành viên dự án'}
            </span>
          </div>
          <p className="mt-1 text-[13px] text-[#818779]">
            Không gian phối hợp công khai với {activeProject.organization_name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E9E1] bg-white px-2.5 py-1">
            <FolderKanban className="h-3.5 w-3.5 text-[#818779]" />
            <select
              aria-label="Chọn dự án khách hàng"
              value={activeProject.id}
              onChange={(e) => navigate(`/customer/projects/${e.target.value}`)}
              className="bg-transparent text-[12.5px] font-medium text-[#20251D] focus:outline-none"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="vdr-btn-primary"
          >
            <Plus className="h-4 w-4" />
            Gửi yêu cầu mới
          </button>
        </div>
      </div>

      {/* Master–Detail (Strictly CUSTOMER_VISIBLE) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5 xl:col-span-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'ALL', label: `Tất cả (${localRequests.length})` },
                { id: 'OPEN', label: 'Đang mở' },
                { id: 'IN_PROGRESS', label: 'Đang xử lý' },
                { id: 'NEEDS_INFORMATION', label: 'Cần làm rõ' },
                { id: 'RESOLVED', label: 'Đã giải quyết' },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`h-8 rounded-lg border px-2.5 text-[12px] font-medium transition-colors duration-fast ${
                  statusFilter === pill.id
                    ? 'border-[#65734B] bg-[#65734B] text-white'
                    : 'border-[#E7E9E1] bg-white text-[#20251D] hover:bg-[#F5F6F2]'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {isLoadingRequests ? (
              <p className="rounded-xl border border-[#E7E9E1] bg-white p-4 text-[13px] text-[#5F655A]">
                Đang tải yêu cầu của dự án…
              </p>
            ) : null}
            {!isLoadingRequests && filtered.length === 0 ? (
              <p className="rounded-xl border border-[#E7E9E1] bg-white p-4 text-[13px] text-[#5F655A]">
                Chưa có yêu cầu nào trong dự án này.
              </p>
            ) : null}
            {filtered.map((req) => {
              const isSelected = selected?.id === req.id;
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => setSelectedId(req.id)}
                  className={`block w-full rounded-2xl border p-4 text-left transition-colors duration-fast ${
                    isSelected
                      ? 'border-[#65734B] bg-[#F2F5EC]'
                      : 'border-[#E7E9E1] bg-white hover:border-[#CFD5C5]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="vdr-technical text-[#818779]">{req.request_number}</span>
                      <StatusBadge tone={req.priority === 'P1_CRITICAL' ? 'coral' : 'amber'}>
                        {PRIORITY_SHORT_LABEL[req.priority]}
                      </StatusBadge>
                    </div>
                    <span className="text-[11.5px] text-[#818779]">{req.updated_at}</span>
                  </div>
                  <p className="mt-2 font-heading text-[14.5px] font-semibold text-[#20251D]">
                    {req.title}
                  </p>
                  <div className="mt-2 flex items-center gap-2 text-[12px] text-[#818779]">
                    <span>
                      {req.request_type === 'INCIDENT'
                        ? 'Sự cố'
                        : req.request_type === 'ONBOARDING'
                        ? 'Tiếp nhận mới'
                        : 'Thay đổi'}
                    </span>
                    <span>·</span>
                    <StatusBadge
                      tone={
                        req.verification_outcome === 'VERIFIED'
                          ? 'teal'
                          : req.status === 'NEEDS_INFORMATION'
                          ? 'amber'
                          : 'blue'
                      }
                    >
                      {req.verification_outcome === 'VERIFIED'
                        ? 'Đã xác minh'
                        : req.status === 'NEEDS_INFORMATION'
                        ? 'Cần làm rõ'
                        : req.status === 'OPEN'
                        ? 'Đang mở'
                        : 'Đang xử lý'}
                    </StatusBadge>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Customer-Safe Request Detail */}
        <section className="vdr-card flex min-h-[500px] flex-col overflow-hidden lg:col-span-7 xl:col-span-8">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center p-8 text-center text-[13px] text-[#5F655A]">
              Chọn một yêu cầu trong dự án hoặc tạo yêu cầu mới để bắt đầu.
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="vdr-technical text-[#818779]">
                        {selected.request_number}
                      </span>
                      <StatusBadge
                        tone={
                          selected.status === 'RESOLVED'
                            ? 'teal'
                            : selected.status === 'NEEDS_INFORMATION'
                            ? 'amber'
                            : 'blue'
                        }
                      >
                        {selected.status === 'RESOLVED'
                          ? 'Đã giải quyết'
                          : selected.status === 'NEEDS_INFORMATION'
                          ? 'Cần làm rõ'
                          : selected.status === 'OPEN'
                          ? 'Đang mở'
                          : 'Đang xử lý'}
                      </StatusBadge>
                      <StatusBadge tone={selected.priority === 'P1_CRITICAL' ? 'coral' : 'amber'}>
                        {PRIORITY_SHORT_LABEL[selected.priority]}
                      </StatusBadge>
                    </div>
                    <span className="text-[12px] text-[#818779]">
                      Cập nhật: {selected.updated_at}
                    </span>
                  </div>
                  <h2 className="mt-2.5 font-heading text-[22px] font-semibold text-[#20251D]">
                    {selected.title}
                  </h2>
                </div>

                {/* Clarification Box when NEEDS_INFORMATION */}
                {selected.status === 'NEEDS_INFORMATION' ? (
                  <form
                    onSubmit={handleClarificationSubmit}
                    className="rounded-xl border border-[#F2DCBA] bg-[#FDF5E7] p-4"
                  >
                    <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[#966A1D]">
                      <MessageSquarePlus className="h-4 w-4" />
                      Bổ sung thông tin làm rõ (tự động mở lại trạng thái Đang mở)
                    </p>
                    <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                      <input
                        value={clarificationText}
                        onChange={(e) => setClarificationText(e.target.value)}
                        placeholder="Nhập câu trả lời bổ sung thông tin cho đội kỹ thuật..."
                        className="vdr-input flex-1 bg-white"
                      />
                      <button
                        type="submit"
                        disabled={!clarificationText.trim()}
                        className="vdr-btn-primary shrink-0"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Gửi làm rõ
                      </button>
                    </div>
                  </form>
                ) : null}

                {/* Public Verification Only */}
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#818779]">
                    Kết quả xác minh công khai
                  </p>
                  <div className="mt-2 rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-[13.5px] font-medium text-[#20251D]">
                        <ShieldCheck className="h-4 w-4 text-[#3C9A7B]" />
                        {selected.verification_outcome === 'VERIFIED'
                          ? 'Đã xác minh đầy đủ'
                          : selected.verification_outcome === 'PARTIALLY_VERIFIED'
                          ? 'Đã xác minh một phần'
                          : 'Chờ xác minh kết quả'}
                      </span>
                      <StatusBadge tone="teal">Hiển thị khách hàng</StatusBadge>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[#E7E9E1] bg-white px-3 py-2 text-[12px]">
                      <span className="vdr-technical inline-flex items-center gap-2 text-[#5F655A]">
                        <Code2 className="h-3.5 w-3.5 text-[#818779]" />
                        {selected.verification_ref}
                      </span>
                      <span className="vdr-technical text-[#818779]">
                        {selected.verification_time}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Public Messages Only */}
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#818779]">
                    Trao đổi công khai
                  </p>
                  <div className="mt-2 space-y-2.5">
                    {selected.public_messages.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-3.5 text-[13px]"
                      >
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="font-medium text-[#20251D]">{m.author}</span>
                          <span className="vdr-technical text-[#818779]">{m.time}</span>
                        </div>
                        <p className="mt-1 text-[#5F655A]">{m.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Public Reply Bar */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!replyText.trim() || !activeProject) return;
                  try {
                    if (API_CONFIG.useMockData) return;
                    const response = await customerApi.postMessage(activeProject.id, selected.id, {
                      body: replyText.trim(),
                    });
                    const messageRecord = asRecord(response);
                    const messageId = asString(messageRecord?.id);
                    if (!messageId) throw new Error('API không trả về bình luận đã tạo.');
                    const createdMessage = {
                      id: messageId,
                      author: 'Bạn',
                      time: formatDateTime(messageRecord?.created_at),
                      body: asString(messageRecord?.body) || replyText.trim(),
                    };
                    setLocalRequests((prev) => prev.map((request) => request.id === selected.id
                      ? { ...request, public_messages: [...request.public_messages, createdMessage] }
                      : request));
                    setReplyText('');
                  } catch (err) {
                    const parsed = getErrorUserMessage(err);
                    notify({ type: 'error', title: parsed.title, description: parsed.description });
                  }
                }}
                className="flex items-center gap-2.5 border-t border-[#E7E9E1] bg-[#F7F8F4] px-6 py-4"
              >
                <input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Nhập bình luận công khai..."
                  className="vdr-input flex-1"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim()}
                  className="vdr-btn-primary shrink-0"
                >
                  Gửi phản hồi
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {/* Create Customer Request Modal (Idempotency-Key, zero org_id / customer_account_ref) */}
      <ConfirmDialog
        open={createOpen}
        title={`Gửi yêu cầu mới (${activeProject.name || activeProject.code})`}
        description="Yêu cầu sẽ được gửi trực tiếp tới đội ngũ phụ trách dự án của bạn."
        confirmLabel="Gửi yêu cầu"
        onCancel={() => setCreateOpen(false)}
        onConfirm={handleCreateRequest}
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
              Tiêu đề yêu cầu *
            </label>
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Ví dụ: Kiểm tra độ trễ callback webhook cổng thanh toán"
              className="vdr-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Loại</label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as RequestType)}
                className="vdr-input"
              >
                <option value="INCIDENT">Sự cố</option>
                <option value="CHANGE">Thay đổi</option>
                <option value="SERVICE_REQUEST">Dịch vụ</option>
                <option value="ONBOARDING">Tiếp nhận mới</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Ưu tiên</label>
              <select
                value={newPriority}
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
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Mô tả</label>
            <textarea
              rows={3}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Mô tả chi tiết tình trạng..."
              className="w-full rounded-[10px] border border-[#E7E9E1] bg-white p-2.5 text-[13px] focus:border-[#65734B] focus:outline-none"
            />
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
};
