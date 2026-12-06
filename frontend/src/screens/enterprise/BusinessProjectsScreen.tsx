import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  FolderKanban,
  Lock,
  Mail,
  Plus,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { businessApi } from '../../api/business';
import { API_CONFIG, getErrorUserMessage } from '../../api/client';
import { BentoGrid, DataTableCard, PanelCard } from '../../components/bento';
import { ConfirmDialog } from '../../components/motion';
import { StatusBadge } from '../../components/shell/StatusBadge';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatFriendlyDate } from '../../lib/humanize';
import type {
  BusinessProjectInvitation,
  BusinessProjectItem,
  BusinessProjectMember,
  BusinessProjectStatus,
  CustomerProjectRole,
} from '../../types/backend';

const INITIAL_PROJECTS: BusinessProjectItem[] = [
  {
    id: 'prj-acme-01',
    code: 'PRJ-ACME-01',
    name: 'Cổng thanh toán Acme',
    description: 'Không gian phối hợp tích hợp cổng thanh toán và xử lý sự cố với Acme Corp.',
    customer_account_ref: 'ACME-CORP-001',
    status: 'ACTIVE',
    project_kind: 'STANDARD',
    has_requests: true,
    created_at: '01/11/2026',
  },
  {
    id: 'prj-acme-02',
    code: 'PRJ-ACME-02',
    name: 'Cổng Đối soát Tự động Acme',
    description: 'Dự án mới triển khai đối soát thanh toán tự động cho khối tài chính Acme.',
    customer_account_ref: 'ACME-CORP-001',
    status: 'ACTIVE',
    project_kind: 'STANDARD',
    has_requests: false,
    created_at: '02/12/2026',
  },
  {
    id: 'prj-quarantine-00',
    code: 'PRJ-QUARANTINE-LEGACY',
    name: 'Dự án Cách ly Dữ liệu Cũ',
    description: 'Dự án cách ly nội bộ tạo tự động khi backfill yêu cầu cũ — chỉ đọc.',
    customer_account_ref: 'INTERNAL-LEGACY',
    status: 'ACTIVE',
    project_kind: 'INTERNAL_QUARANTINE',
    has_requests: true,
    created_at: '15/10/2026',
  },
];

const INITIAL_INVITATIONS: BusinessProjectInvitation[] = [
  {
    id: 'inv-b-01',
    project_id: 'prj-acme-02',
    invited_email: 'ops@acme.com',
    role: 'CUSTOMER_MEMBER',
    status: 'pending',
    expires_at: '10/12/2026 18:00',
    seen_at: '03/12/2026 09:15',
  },
  {
    id: 'inv-b-02',
    project_id: 'prj-acme-01',
    invited_email: 'cto@acme.com',
    role: 'CUSTOMER_ADMIN',
    status: 'accepted',
    expires_at: '10/11/2026 18:00',
    responded_at: '02/11/2026 10:22',
  },
];

const INITIAL_MEMBERS: BusinessProjectMember[] = [
  {
    id: 'mem-c-01',
    project_id: 'prj-acme-01',
    full_name: 'Đại diện Acme',
    email: 'customer@acme.com',
    role: 'CUSTOMER_MEMBER',
    status: 'ACTIVE',
    joined_at: '02/11/2026',
  },
  {
    id: 'mem-c-02',
    project_id: 'prj-acme-01',
    full_name: 'Giám đốc Kỹ thuật Acme',
    email: 'cto@acme.com',
    role: 'CUSTOMER_ADMIN',
    status: 'ACTIVE',
    joined_at: '02/11/2026',
  },
];

export const BusinessProjectsScreen: React.FC = () => {
  const { hasPermission, notify } = useWorkspace();
  const canManageProjects = hasPermission('projects:manage');
  const canManageInvites = hasPermission('project_invitations:manage');
  const canManageMembers = hasPermission('project_members:manage');

  const [projects, setProjects] = useState<BusinessProjectItem[]>(
    API_CONFIG.useMockData ? INITIAL_PROJECTS : []
  );
  const [invitations, setInvitations] = useState<BusinessProjectInvitation[]>(
    API_CONFIG.useMockData ? INITIAL_INVITATIONS : []
  );
  const [members, setMembers] = useState<BusinessProjectMember[]>(
    API_CONFIG.useMockData ? INITIAL_MEMBERS : []
  );

  const [statusFilter, setStatusFilter] = useState<'ALL' | BusinessProjectStatus>('ALL');
  const [selectedId, setSelectedId] = useState<string>(
    API_CONFIG.useMockData ? INITIAL_PROJECTS[0].id : ''
  );
  const [detailTab, setDetailTab] = useState<'overview' | 'invitations' | 'members'>('overview');

  // Create / Edit Project Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formRef, setFormRef] = useState('');
  const [formDesc, setFormDesc] = useState('');

  // Invite Modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<CustomerProjectRole>('CUSTOMER_MEMBER');
  const [inviteHours, setInviteHours] = useState(168);

  // Close / Archive Confirm
  const [lifecycleAction, setLifecycleAction] = useState<'close' | 'archive' | null>(null);

  useEffect(() => {
    if (API_CONFIG.useMockData) return;
    businessApi
      .listProjects()
      .then((res) => {
        const items = res.items;
        if (Array.isArray(items)) {
          setProjects(items);
          setSelectedId((prev) =>
            prev && items.some((item) => item.id === prev) ? prev : items[0]?.id ?? ''
          );
        }
      })
      .catch((err) => {
        setProjects([]);
        setSelectedId('');
        const parsed = getErrorUserMessage(err);
        notify({ type: 'error', title: parsed.title, description: parsed.description });
      });
  }, [notify]);

  const filtered = useMemo(
    () => projects.filter((p) => statusFilter === 'ALL' || p.status === statusFilter),
    [projects, statusFilter]
  );

  const selected = filtered.find((p) => p.id === selectedId) ?? filtered[0] ?? null;
  const isQuarantine = selected?.project_kind === 'INTERNAL_QUARANTINE';

  const projectInvites = useMemo(
    () => (selected ? invitations.filter((i) => i.project_id === selected.id) : []),
    [invitations, selected]
  );
  const projectMembers = useMemo(
    () => (selected ? members.filter((m) => m.project_id === selected.id) : []),
    [members, selected]
  );

  const handleCreateProject = async () => {
    if (formCode.trim().length < 2 || formName.trim().length < 2 || !formRef.trim()) {
      notify({ type: 'error', title: 'Vui lòng nhập đủ mã dự án, tên dự án và mã khách hàng' });
      return;
    }
    try {
      if (!API_CONFIG.useMockData) {
        const created = await businessApi.createProject({
          code: formCode.trim(),
          name: formName.trim(),
          description: formDesc.trim() || undefined,
          customer_account_ref: formRef.trim(),
        });
        setProjects((prev) => [created, ...prev]);
        setSelectedId(created.id);
      } else {
        const created: BusinessProjectItem = {
          id: `prj-${Date.now()}`,
          code: formCode.trim().toUpperCase(),
          name: formName.trim(),
          description: formDesc.trim(),
          customer_account_ref: formRef.trim(),
          status: 'ACTIVE',
          project_kind: 'STANDARD',
          has_requests: false,
          created_at: 'Vừa xong',
        };
        setProjects((prev) => [created, ...prev]);
        setSelectedId(created.id);
      }
      notify({ type: 'success', title: `Đã tạo dự án ${formCode.trim().toUpperCase()}` });
      setFormCode('');
      setFormName('');
      setFormRef('');
      setFormDesc('');
      setCreateOpen(false);
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  const handleLifecycle = async () => {
    if (!selected || !lifecycleAction) return;
    try {
      if (!API_CONFIG.useMockData) {
        if (lifecycleAction === 'close') await businessApi.closeProject(selected.id);
        else await businessApi.archiveProject(selected.id);
      }
      const nextStatus: BusinessProjectStatus =
        lifecycleAction === 'close' ? 'CLOSED' : 'ARCHIVED';
      setProjects((prev) =>
        prev.map((p) => (p.id === selected.id ? { ...p, status: nextStatus } : p))
      );
      notify({
        type: 'warning',
        title:
          lifecycleAction === 'close'
            ? `Đã đóng dự án ${selected.code}`
            : `Đã lưu trữ dự án ${selected.code}`,
      });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setLifecycleAction(null);
    }
  };

  const handleCreateInvite = async () => {
    if (!selected || !inviteEmail.trim().includes('@')) {
      notify({ type: 'error', title: 'Vui lòng nhập email khách hàng hợp lệ' });
      return;
    }
    try {
      if (!API_CONFIG.useMockData) {
        const created = await businessApi.createProjectInvitation(selected.id, {
          invited_email: inviteEmail.trim(),
          role: inviteRole,
          expires_in_hours: inviteHours,
        });
        setInvitations((prev) => [created, ...prev]);
      } else {
        setInvitations((prev) => [
          {
            id: `inv-${Date.now()}`,
            project_id: selected.id,
            invited_email: inviteEmail.trim(),
            role: inviteRole,
            status: 'pending',
            expires_at: `Sau ${inviteHours} giờ`,
          },
          ...prev,
        ]);
      }
      notify({ type: 'success', title: `Đã gửi lời mời tới ${inviteEmail.trim()}` });
      setInviteEmail('');
      setInviteOpen(false);
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  const handleRevokeInvite = async (inv: BusinessProjectInvitation) => {
    if (!selected) return;
    try {
      if (!API_CONFIG.useMockData) {
        await businessApi.revokeProjectInvitation(selected.id, inv.id);
      }
      setInvitations((prev) =>
        prev.map((i) =>
          i.id === inv.id ? { ...i, status: 'revoked', revoked_at: 'Vừa xong' } : i
        )
      );
      notify({ type: 'warning', title: `Đã thu hồi lời mời ${inv.invited_email}` });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  const handleRemoveMember = async (member: BusinessProjectMember) => {
    if (!selected) return;
    try {
      if (!API_CONFIG.useMockData) {
        await businessApi.removeProjectMember(selected.id, member.id);
      }
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, status: 'REMOVED' } : m))
      );
      notify({ type: 'warning', title: `Đã gỡ ${member.full_name} khỏi dự án` });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="vdr-h1 text-[#20251D]">Dự án khách hàng</h1>
          <p className="mt-1 text-[13px] text-[#818779]">
            Quản lý không gian phối hợp dự án, lời mời khách hàng và thành viên truy cập.
          </p>
        </div>

        {canManageProjects ? (
          <button type="button" onClick={() => setCreateOpen(true)} className="vdr-btn-primary">
            <Plus className="h-4 w-4" />
            Tạo dự án mới
          </button>
        ) : null}
      </div>

      <BentoGrid columns={12}>
        <DataTableCard
          className="md:col-span-6 xl:col-span-7"
          title="Danh sách dự án"
          icon={<FolderKanban className="h-4 w-4" />}
          accent="blue"
          badge={<StatusBadge tone="neutral">{filtered.length} dự án</StatusBadge>}
          toolbar={
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: `Tất cả (${projects.length})` },
                  { id: 'ACTIVE', label: 'Đang hoạt động' },
                  { id: 'CLOSED', label: 'Đã đóng' },
                  { id: 'ARCHIVED', label: 'Lưu trữ' },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`h-8 rounded-lg border px-3 text-[12px] font-medium transition-colors duration-fast ${
                    statusFilter === pill.id
                      ? 'border-[#65734B] bg-[#65734B] text-white'
                      : 'border-[#E7E9E1] bg-white text-[#20251D] hover:bg-[#F5F6F2]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          }
        >
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-[#E7E9E1] bg-[#F7F8F4] text-[11px] font-medium uppercase tracking-wider text-[#818779]">
                <th className="px-5 py-3">Dự án</th>
                <th className="px-3 py-3">Mã khách hàng</th>
                <th className="px-3 py-3">Loại</th>
                <th className="px-5 py-3 text-right">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E9E1] text-[13px]">
              {filtered.map((p) => {
                const isSelected = selected?.id === p.id;
                return (
                  <tr
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={`cursor-pointer transition-colors duration-fast ${
                      isSelected ? 'bg-[#F0F2EA]' : 'hover:bg-[#F7F8F4]'
                    }`}
                  >
                    <td className="relative px-5 py-3.5">
                      {isSelected ? (
                        <span className="absolute bottom-0 left-0 top-0 w-[3px] bg-[#65734B]" />
                      ) : null}
                      <p className="font-medium text-[#20251D]">{p.name}</p>
                      <p className="vdr-technical mt-0.5 text-[#818779]">{p.code}</p>
                    </td>
                    <td className="vdr-technical px-3 py-3.5 text-[#5F655A]">
                      {p.customer_account_ref}
                    </td>
                    <td className="px-3 py-3.5">
                      {p.project_kind === 'INTERNAL_QUARANTINE' ? (
                        <StatusBadge tone="amber">Cách ly nội bộ</StatusBadge>
                      ) : (
                        <StatusBadge tone="neutral">Tiêu chuẩn</StatusBadge>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <StatusBadge
                        dot
                        tone={
                          p.status === 'ACTIVE'
                            ? 'teal'
                            : p.status === 'CLOSED'
                            ? 'amber'
                            : 'neutral'
                        }
                      >
                        {p.status === 'ACTIVE'
                          ? 'Hoạt động'
                          : p.status === 'CLOSED'
                          ? 'Đã đóng'
                          : 'Lưu trữ'}
                      </StatusBadge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </DataTableCard>

        {/* Right Project Detail with Tabs: Overview / Invitations / Members */}
        <PanelCard
          className="md:col-span-6 xl:col-span-5"
          title={selected ? selected.name : 'Chi tiết dự án'}
          subtitle={selected ? `${selected.code} · ${selected.customer_account_ref}` : undefined}
          badge={
            isQuarantine ? <StatusBadge tone="amber">Chỉ đọc · Cách ly nội bộ</StatusBadge> : undefined
          }
        >
          {!selected ? (
            <p className="py-8 text-center text-[13px] text-[#818779]">Chọn một dự án để xem.</p>
          ) : (
            <div className="space-y-4">
              {/* Sub-tabs */}
              <div className="flex gap-4 border-b border-[#E7E9E1] text-[12.5px]">
                {(
                  [
                    { id: 'overview', label: 'Tổng quan' },
                    { id: 'invitations', label: `Lời mời (${projectInvites.length})` },
                    { id: 'members', label: `Thành viên (${projectMembers.filter((m) => m.status === 'ACTIVE').length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailTab(t.id)}
                    className={`pb-2.5 font-medium transition-colors duration-fast ${
                      detailTab === t.id
                        ? 'border-b-2 border-[#65734B] text-[#20251D]'
                        : 'text-[#818779] hover:text-[#20251D]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {detailTab === 'overview' ? (
                <div className="space-y-4">
                  <p className="text-[13px] leading-relaxed text-[#5F655A]">
                    {selected.description || 'Chưa có mô tả dự án.'}
                  </p>

                  {isQuarantine ? (
                    <div className="flex items-start gap-2 rounded-xl border border-[#F2DCBA] bg-[#FDF5E7] p-3 text-[12px] text-[#966A1D]">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                      Dự án cách ly nội bộ (INTERNAL_QUARANTINE) không cho phép chỉnh sửa, đóng hoặc lưu trữ.
                    </div>
                  ) : null}

                  {selected.has_requests && !isQuarantine ? (
                    <div className="flex items-start gap-2 rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-3 text-[12px] text-[#5F655A]">
                      <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#818779]" />
                      Dự án đã phát sinh yêu cầu — mã định danh khách hàng được khóa cố định.
                    </div>
                  ) : null}

                  {canManageProjects && !isQuarantine && selected.status === 'ACTIVE' ? (
                    <div className="flex flex-wrap gap-2 border-t border-[#E7E9E1] pt-3">
                      <button
                        type="button"
                        onClick={() => setLifecycleAction('close')}
                        className="vdr-btn-secondary h-8 px-3 text-[12px]"
                      >
                        <XCircle className="h-3.5 w-3.5 text-[#D6A044]" />
                        Đóng dự án
                      </button>
                      <button
                        type="button"
                        onClick={() => setLifecycleAction('archive')}
                        className="vdr-btn-danger-outline h-8 px-3 text-[12px]"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        Lưu trữ dự án
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : detailTab === 'invitations' ? (
                <div className="space-y-3">
                  {canManageInvites && !isQuarantine && selected.status === 'ACTIVE' ? (
                    <button
                      type="button"
                      onClick={() => setInviteOpen(true)}
                      className="vdr-btn-primary h-8 px-3 text-[12px]"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Mời khách hàng mới
                    </button>
                  ) : null}

                  {projectInvites.length === 0 ? (
                    <p className="py-6 text-center text-[12.5px] text-[#818779]">
                      Chưa có lời mời nào cho dự án này.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {projectInvites.map((inv) => (
                        <div
                          key={inv.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-3 text-[12.5px]"
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 font-medium text-[#20251D]">
                              <Mail className="h-3.5 w-3.5 text-[#818779]" />
                              {inv.invited_email}
                            </p>
                            <p className="mt-0.5 text-[11.5px] text-[#818779]">
                              {inv.role === 'CUSTOMER_ADMIN'
                                ? 'Quản trị dự án'
                                : inv.role === 'CUSTOMER_VIEWER'
                                ? 'Người xem'
                                : 'Thành viên dự án'}{' '}
                              · Hết hạn: {formatFriendlyDate(inv.expires_at)}
                              {inv.seen_at ? ` · Đã xem: ${formatFriendlyDate(inv.seen_at)}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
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
                            {inv.status === 'pending' && canManageInvites ? (
                              <button
                                type="button"
                                onClick={() => handleRevokeInvite(inv)}
                                className="text-[11.5px] font-medium text-[#A13E37] hover:underline"
                              >
                                Thu hồi
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {projectMembers.length === 0 ? (
                    <p className="py-6 text-center text-[12.5px] text-[#818779]">
                      Chưa có thành viên khách hàng nào.
                    </p>
                  ) : (
                    projectMembers.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-3 text-[12.5px]"
                      >
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 font-medium text-[#20251D]">
                            <Users className="h-3.5 w-3.5 text-[#818779]" />
                            {m.full_name}
                          </p>
                          <p className="vdr-technical mt-0.5 text-[11px] text-[#818779]">
                            {m.email} · {m.role}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge tone={m.status === 'ACTIVE' ? 'teal' : 'neutral'}>
                            {m.status}
                          </StatusBadge>
                          {m.status === 'ACTIVE' && canManageMembers && !isQuarantine ? (
                            <button
                              type="button"
                              aria-label="Gỡ thành viên"
                              onClick={() => handleRemoveMember(m)}
                              className="rounded-lg p-1 text-[#A13E37] hover:bg-[#FCEEEC]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </PanelCard>
      </BentoGrid>

      {/* Create Project Dialog */}
      <ConfirmDialog
        open={createOpen}
        title="Tạo dự án khách hàng mới"
        description="Tạo không gian phối hợp riêng biệt để khách hàng gửi yêu cầu và theo dõi tiến độ."
        confirmLabel="Tạo dự án"
        onCancel={() => setCreateOpen(false)}
        onConfirm={handleCreateProject}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
                Mã dự án (2–64 ký tự) *
              </label>
              <input
                value={formCode}
                onChange={(e) => setFormCode(e.target.value)}
                placeholder="PRJ-ACME-03"
                className="vdr-input font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
                Mã định danh khách hàng *
              </label>
              <input
                value={formRef}
                onChange={(e) => setFormRef(e.target.value)}
                placeholder="ACME-CORP-001"
                className="vdr-input font-mono"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
              Tên dự án *
            </label>
            <input
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="Triển khai hệ thống hỗ trợ tự động"
              className="vdr-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Mô tả</label>
            <textarea
              rows={2}
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              className="w-full rounded-[10px] border border-[#E7E9E1] bg-white p-2.5 text-[13px] focus:border-[#65734B] focus:outline-none"
            />
          </div>
        </div>
      </ConfirmDialog>

      {/* Invite Customer Dialog */}
      <ConfirmDialog
        open={inviteOpen}
        title={`Mời khách hàng vào ${selected?.code ?? ''}`}
        description="Khách hàng cần xác minh email để xem và chấp nhận lời mời dự án."
        confirmLabel="Gửi lời mời"
        onCancel={() => setInviteOpen(false)}
        onConfirm={handleCreateInvite}
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
              Email khách hàng *
            </label>
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="member@acme.com"
              className="vdr-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Vai trò</label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as CustomerProjectRole)}
                className="vdr-input"
              >
                <option value="CUSTOMER_MEMBER">Thành viên dự án</option>
                <option value="CUSTOMER_ADMIN">Quản trị dự án</option>
                <option value="CUSTOMER_VIEWER">Người xem</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
                Hiệu lực (giờ, 1–2160)
              </label>
              <input
                type="number"
                min={1}
                max={2160}
                value={inviteHours}
                onChange={(e) => setInviteHours(Number(e.target.value) || 168)}
                className="vdr-input vdr-tnum"
              />
            </div>
          </div>
        </div>
      </ConfirmDialog>

      {/* Close / Archive Confirm */}
      <ConfirmDialog
        open={Boolean(lifecycleAction && selected)}
        title={
          lifecycleAction === 'close'
            ? `Đóng dự án ${selected?.code}?`
            : `Lưu trữ dự án ${selected?.code}?`
        }
        description="Khách hàng sẽ không thể tạo yêu cầu mới trong dự án đã đóng hoặc lưu trữ."
        confirmLabel="Xác nhận"
        tone="danger"
        onCancel={() => setLifecycleAction(null)}
        onConfirm={handleLifecycle}
      />
    </div>
  );
};
