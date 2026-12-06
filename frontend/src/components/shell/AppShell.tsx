import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  FileText,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Menu,
  Pin,
  PinOff,
  PlayCircle,
  Plug,
  Search,
  Settings,
  ShieldCheck,
  ShieldAlert,
  UserCircle2,
  Workflow,
  X,
} from 'lucide-react';
import { API_CONFIG, logoutCurrentScope } from '../../api/client';
import { useWorkspace } from '../../context/WorkspaceContext';
import { EnterpriseRoute } from '../../types/backend';
import { AnimatedPopover, PageTransition } from '../motion';
import { StatusBadge } from './StatusBadge';

interface SidebarEntry {
  id: string;
  label: string;
  group?: string;
  icon: React.ReactNode;
  badge?: number;
  active: boolean;
  onClick: () => void;
}

const ROUTE_BREADCRUMBS: Record<EnterpriseRoute, [string, string]> = {
  dashboard: ['Tổng quan', 'Bảng điều khiển'],
  requests: ['Vận hành', 'Quản lý yêu cầu'],
  tasks: ['Vận hành', 'Đầu việc nhân sự'],
  projects: ['Vận hành', 'Dự án khách hàng'],
  workflows: ['Tự động hóa', 'Quy trình'],
  builder: ['Quy trình', 'Xưởng thiết kế'],
  'run-detail': ['Tự động hóa', 'Lượt thực thi'],
  approvals: ['Kiểm soát', 'Trung tâm phê duyệt'],
  'ai-center': ['Tự động hóa', 'Trung tâm AI'],
  audit: ['Hệ thống', 'Trung tâm kiểm toán'],
  connectors: ['Hệ thống', 'Kết nối hệ thống'],
  memory: ['Hệ thống', 'Kho tri thức'],
  organization: ['Tổ chức', 'Thành viên & Phòng ban'],
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    scope,
    activeContext,
    availableContexts,
    switchScope,
    enterpriseRoute,
    setEnterpriseRoute,
    activeRunId,
    user,
    switchDemoRole,
    hasPermission,
    approvals,
    tasks,
    customerInvitations,
    personalApprovals,
    openApprovalDetail,
    notify,
  } = useWorkspace();

  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<'none' | 'notifications' | 'context' | 'user'>('none');
  const [knowledgeQuery, setKnowledgeQuery] = useState('');
  const topbarRef = useRef<HTMLElement>(null);

  const isExpanded = pinned || hovered;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu('none');
        setMobileOpen(false);
      }
    };
    const onOutside = (e: MouseEvent) => {
      if (topbarRef.current && !topbarRef.current.contains(e.target as Node)) {
        setOpenMenu('none');
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onOutside);
    };
  }, []);

  const pendingApprovals = approvals.filter((a) => a.status === 'PENDING');
  const openTasks = tasks.filter((t) => t.status === 'OPEN');
  const pendingInvites = customerInvitations.filter((i) => i.status === 'pending');
  const pendingPersonalApprovals = personalApprovals.filter((a) => a.status === 'PENDING');

  const notifCount =
    scope === 'enterprise'
      ? pendingApprovals.length + openTasks.length
      : scope === 'user'
      ? pendingInvites.length
      : pendingPersonalApprovals.length;

  const sidebarItems: SidebarEntry[] =
    scope === 'enterprise'
      ? [
          {
            id: 'dashboard',
            group: 'VẬN HÀNH',
            label: 'Bảng điều khiển',
            icon: <LayoutDashboard className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: enterpriseRoute === 'dashboard',
            onClick: () => setEnterpriseRoute('dashboard'),
          },
          {
            id: 'requests',
            group: 'VẬN HÀNH',
            label: 'Yêu cầu',
            icon: <FileText className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: enterpriseRoute === 'requests',
            onClick: () => setEnterpriseRoute('requests'),
          },
          {
            id: 'tasks',
            group: 'VẬN HÀNH',
            label: 'Đầu việc',
            icon: <CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: enterpriseRoute === 'tasks',
            onClick: () => setEnterpriseRoute('tasks'),
          },
          ...(hasPermission('projects:read')
            ? [
                {
                  id: 'projects',
                  group: 'VẬN HÀNH',
                  label: 'Dự án khách hàng',
                  icon: <FolderKanban className="h-[18px] w-[18px]" strokeWidth={1.75} />,
                  active: enterpriseRoute === 'projects',
                  onClick: () => setEnterpriseRoute('projects'),
                },
              ]
            : []),
          {
            id: 'workflows',
            group: 'TỰ ĐỘNG HÓA',
            label: 'Quy trình',
            icon: <Workflow className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: enterpriseRoute === 'workflows',
            onClick: () => setEnterpriseRoute('workflows'),
          },
          {
            id: 'builder',
            group: 'TỰ ĐỘNG HÓA',
            label: 'Xưởng thiết kế',
            icon: <GitBranch className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: enterpriseRoute === 'builder',
            onClick: () => setEnterpriseRoute('builder'),
          },
          {
            id: 'run-detail',
            group: 'TỰ ĐỘNG HÓA',
            label: 'Lượt thực thi',
            icon: <PlayCircle className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: enterpriseRoute === 'run-detail',
            onClick: () => setEnterpriseRoute('run-detail'),
          },
          {
            id: 'approvals',
            group: 'TỰ ĐỘNG HÓA',
            label: 'Phê duyệt',
            icon: <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            badge: pendingApprovals.length,
            active: enterpriseRoute === 'approvals',
            onClick: () => setEnterpriseRoute('approvals'),
          },
          {
            id: 'ai-center',
            group: 'TỰ ĐỘNG HÓA',
            label: 'Trung tâm AI',
            icon: <Bot className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: enterpriseRoute === 'ai-center',
            onClick: () => setEnterpriseRoute('ai-center'),
          },
          {
            id: 'memory',
            group: 'HỆ THỐNG',
            label: 'Kho tri thức',
            icon: <BookOpen className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: enterpriseRoute === 'memory',
            onClick: () => setEnterpriseRoute('memory'),
          },
          {
            id: 'connectors',
            group: 'HỆ THỐNG',
            label: 'Kết nối',
            icon: <Plug className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: enterpriseRoute === 'connectors',
            onClick: () => setEnterpriseRoute('connectors'),
          },
          ...(hasPermission('audit:read')
            ? [
                {
                  id: 'audit',
                  group: 'HỆ THỐNG',
                  label: 'Kiểm toán',
                  icon: <ShieldAlert className="h-[18px] w-[18px]" strokeWidth={1.75} />,
                  active: enterpriseRoute === 'audit',
                  onClick: () => setEnterpriseRoute('audit'),
                },
              ]
            : []),
          {
            id: 'organization',
            group: 'TỔ CHỨC',
            label: 'Thành viên & Phòng ban',
            icon: <Building2 className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: enterpriseRoute === 'organization',
            onClick: () => setEnterpriseRoute('organization'),
          },
        ]
      : scope === 'user'
      ? [
          {
            id: 'customer-projects',
            label: 'Dự án của tôi',
            icon: <FolderKanban className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: location.pathname.startsWith('/customer/projects'),
            onClick: () => navigate('/customer/projects'),
          },
          {
            id: 'customer-invitations',
            label: 'Lời mời dự án',
            icon: <Mail className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            badge: pendingInvites.length,
            active: location.pathname.startsWith('/customer/invitations'),
            onClick: () => navigate('/customer/invitations'),
          },
          {
            id: 'customer-settings',
            label: 'Cài đặt tài khoản',
            icon: <Settings className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: location.pathname.startsWith('/account-settings'),
            onClick: () => navigate('/account-settings'),
          },
        ]
      : [
          {
            id: 'per-overview',
            label: 'Tổng quan',
            icon: <LayoutDashboard className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: location.pathname === '/personal/overview',
            onClick: () => navigate('/personal/overview'),
          },
          {
            id: 'per-work',
            label: 'Công việc',
            icon: <FileText className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: location.pathname.startsWith('/personal/work'),
            onClick: () => navigate('/personal/work'),
          },
          {
            id: 'per-automation',
            label: 'Quy trình tự động',
            icon: <Workflow className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: location.pathname.startsWith('/personal/automation'),
            onClick: () => navigate('/personal/automation'),
          },
          {
            id: 'per-invitations',
            label: 'Lời mời dự án',
            icon: <Mail className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: location.pathname.startsWith('/customer/invitations'),
            onClick: () => navigate('/customer/invitations'),
          },
          {
            id: 'per-approvals',
            label: 'Xác nhận rủi ro',
            icon: <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            badge: pendingPersonalApprovals.length,
            active: location.pathname.startsWith('/personal/approvals'),
            onClick: () => navigate('/personal/approvals'),
          },
          {
            id: 'per-privacy',
            label: 'Bộ nhớ & Riêng tư',
            icon: <Lock className="h-[18px] w-[18px]" strokeWidth={1.75} />,
            active: location.pathname.startsWith('/personal/privacy'),
            onClick: () => navigate('/personal/privacy'),
          },
        ];

  const renderBreadcrumb = () => {
    if (scope === 'user') {
      const label = location.pathname.startsWith('/customer/invitations')
        ? 'Lời mời dự án'
        : API_CONFIG.useMockData
        ? 'Cổng thanh toán Acme'
        : user.login_code && !user.login_code.startsWith('scope:')
        ? user.login_code
        : 'Dự án của tôi';
      return (
        <>
          <span className="text-[#818779]">Cổng khách hàng</span>
          <span className="text-[#C6C8BB]">/</span>
          <span className="font-mono text-[12.5px] font-medium text-[#20251D]">{label}</span>
        </>
      );
    }
    if (scope === 'personal') {
      const personalPage = location.pathname.startsWith('/personal/work')
        ? 'Yêu cầu & Tác vụ'
        : location.pathname.startsWith('/personal/automation')
        ? 'Quy trình tự động'
        : location.pathname.startsWith('/personal/approvals')
        ? 'Xác nhận rủi ro'
        : location.pathname.startsWith('/personal/privacy')
        ? 'Bộ nhớ & Riêng tư'
        : 'Tổng quan';
      return (
        <>
          <span className="text-[#818779]">Không gian cá nhân</span>
          <span className="text-[#C6C8BB]">/</span>
          <span className="font-medium text-[#20251D]">{personalPage}</span>
        </>
      );
    }
    const [section, page] = ROUTE_BREADCRUMBS[enterpriseRoute];
    return (
      <>
        <span className="text-[#818779]">{section}</span>
        <span className="text-[#C6C8BB]">/</span>
        <span className="font-medium text-[#20251D]">{page}</span>
        {enterpriseRoute === 'run-detail' ? (
          <>
            <span className="text-[#C6C8BB]">/</span>
            <span className="font-mono text-[12.5px] font-medium text-[#20251D]">
              {activeRunId}
            </span>
          </>
        ) : null}
      </>
    );
  };

  const avatarCode = API_CONFIG.useMockData
    ? scope === 'user'
      ? 'AC'
      : scope === 'personal'
      ? 'MA'
      : user.initials
    : user.initials || 'VD';

  const isStudioFullHeight = scope === 'enterprise' && enterpriseRoute === 'builder';

  return (
    <div className="flex min-h-screen text-[#20251D]">
      {/* Dark Olive Collapsible/Hover-Expandable Desktop Sidebar */}
      <aside
        aria-label="Điều hướng VADIRAS FLOW"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={`vdr-sidebar-transition sticky top-0 z-30 hidden h-screen shrink-0 flex-col justify-between overflow-x-hidden bg-[#202619] text-[#A6AD87] lg:flex ${
          isExpanded ? 'w-[248px]' : 'w-[72px]'
        }`}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Brand Header */}
          <div className="flex h-16 items-center justify-between px-4">
            <div className="flex min-w-0 items-center gap-3">
              <img
                src="/vadiras_flow_icon.svg"
                alt="VADIRAS FLOW"
                className="h-10 w-10 shrink-0 rounded-xl"
              />
              <span
                className={`vdr-sidebar-label truncate font-heading text-[14px] font-semibold tracking-tight text-white ${
                  isExpanded ? 'opacity-100' : 'w-0 opacity-0'
                }`}
              >
                VADIRAS FLOW
              </span>
            </div>

            {isExpanded ? (
              <button
                type="button"
                onClick={() => setPinned((p) => !p)}
                title={pinned ? 'Bỏ ghim thanh điều hướng' : 'Ghim thanh điều hướng'}
                aria-label={pinned ? 'Bỏ ghim thanh điều hướng' : 'Ghim thanh điều hướng'}
                className="vdr-focus-ring shrink-0 rounded-lg p-1.5 text-[#A6AD87] transition-colors duration-fast hover:bg-[#2B3322] hover:text-white"
              >
                {pinned ? <PinOff className="h-4 w-4 text-[#D5DF85]" /> : <Pin className="h-4 w-4" />}
              </button>
            ) : null}
          </div>

          {/* Nav Items (Icons anchored strictly at fixed horizontal coordinate — zero shift) */}
          <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
            {sidebarItems.map((item, idx) => {
              const prevGroup = idx > 0 ? sidebarItems[idx - 1].group : undefined;
              const showGroupHeader = Boolean(item.group && item.group !== prevGroup && isExpanded);

              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader ? (
                    <p className="px-2.5 pb-1 pt-3 text-[10px] font-medium uppercase tracking-[0.06em] text-[#818779]">
                      {item.group}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    onClick={item.onClick}
                    title={!isExpanded ? item.label : undefined}
                    aria-current={item.active ? 'page' : undefined}
                    className={`vdr-focus-ring relative flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[13.5px] font-medium transition-colors duration-fast ease-vdr ${
                      item.active
                        ? 'bg-[#2E3724] text-white'
                        : 'text-[#A6AD87] hover:bg-[#2B3322] hover:text-[#F5F6F2]'
                    }`}
                  >
                    {item.active ? (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#D5DF85]"
                      />
                    ) : null}
                    <span
                      className={`relative flex h-5 w-5 shrink-0 items-center justify-center ${
                        item.active ? 'text-[#D5DF85]' : ''
                      }`}
                    >
                      {item.icon}
                      {!isExpanded && item.badge && item.badge > 0 ? (
                        <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-[#D5DF85]" />
                      ) : null}
                    </span>
                    <span
                      className={`vdr-sidebar-label flex-1 truncate text-left ${
                        isExpanded ? 'opacity-100' : 'w-0 opacity-0'
                      }`}
                    >
                      {item.label}
                    </span>
                    {isExpanded && item.badge && item.badge > 0 ? (
                      <span className="vdr-tnum rounded-full bg-[#D5DF85] px-1.5 py-0.5 text-[10.5px] font-semibold leading-none text-[#202619]">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                </React.Fragment>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={() => navigate('/account-settings')}
            title={!isExpanded ? 'Cài đặt tài khoản' : undefined}
            className="vdr-focus-ring flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-medium text-[#A6AD87] transition-colors duration-fast hover:bg-[#2B3322] hover:text-white"
          >
            <Settings className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
            <span
              className={`vdr-sidebar-label truncate ${
                isExpanded ? 'opacity-100' : 'w-0 opacity-0'
              }`}
            >
              Cài đặt tài khoản
            </span>
          </button>

          <div className="mt-2 flex items-center gap-3 px-2 py-1">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#65734B] font-heading text-[12px] font-semibold text-white">
              {avatarCode}
            </div>
            <div
              className={`vdr-sidebar-label min-w-0 overflow-hidden ${
                isExpanded ? 'opacity-100' : 'w-0 opacity-0'
              }`}
            >
              <p className="truncate text-[12.5px] font-medium text-white">
                {scope === 'user'
                  ? user.full_name || 'Khách hàng dự án'
                  : user.full_name}
              </p>
              <p className="truncate text-[11px] text-[#A6AD87]">
                {scope === 'user'
                  ? user.login_code && !user.login_code.startsWith('scope:')
                    ? user.login_code
                    : 'Cổng khách hàng'
                  : scope === 'personal'
                  ? 'Không gian cá nhân'
                  : user.login_code}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#202619]/45"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="vdr-panel-slide relative z-10 flex h-full w-64 flex-col justify-between bg-[#202619] p-4 text-[#A6AD87]">
            <div>
              <div className="flex items-center justify-between pb-4">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/vadiras_flow_icon.svg"
                    alt="VADIRAS FLOW"
                    className="h-7 w-7 shrink-0 rounded-lg"
                  />
                  <span className="font-heading text-sm font-semibold text-white">
                    VADIRAS FLOW
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Đóng menu"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg p-1 text-[#A6AD87] hover:bg-[#2B3322] hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {sidebarItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      item.onClick();
                      setMobileOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-medium ${
                      item.active ? 'bg-[#2E3724] text-white' : 'text-[#A6AD87]'
                    }`}
                  >
                    {item.icon}
                    <span className="flex-1 text-left">{item.label}</span>
                  </button>
                ))}
              </nav>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Global Topbar (64px) — Refined Minimalism */}
        <header
          ref={topbarRef}
          className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#E7E9E1] bg-white/95 px-4 backdrop-blur-sm sm:px-6"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              aria-label="Mở menu điều hướng"
              onClick={() => setMobileOpen(true)}
              className="vdr-focus-ring rounded-lg border border-[#E7E9E1] p-1.5 text-[#20251D] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[13px]">
              <span className="font-heading font-semibold tracking-tight text-[#20251D]">
                VADIRAS FLOW
              </span>
              <span className="text-[#C6C8BB]">/</span>
              {renderBreadcrumb()}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Knowledge Search (honest GAP-010 placeholder) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!knowledgeQuery.trim()) return;
                if (scope === 'enterprise') setEnterpriseRoute('memory');
                notify({
                  type: 'info',
                  title: `Tìm trong kho tri thức: "${knowledgeQuery.trim()}"`,
                });
              }}
              className="relative hidden w-60 md:block"
            >
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#818779]" />
              <input
                value={knowledgeQuery}
                onChange={(e) => setKnowledgeQuery(e.target.value)}
                placeholder={
                  scope === 'personal' ? 'Tìm bộ nhớ riêng tư...' : 'Tìm trong kho tri thức...'
                }
                aria-label="Tìm trong kho tri thức"
                className="h-9 w-full rounded-xl border border-[#E7E9E1] bg-[#F5F6F2] pl-8 pr-10 text-[12.5px] text-[#20251D] placeholder:text-[#818779] transition-colors duration-fast focus:border-[#65734B] focus:bg-white focus:outline-none"
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[#E7E9E1] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#818779]">
                ⌘K
              </kbd>
            </form>

            {/* Notification Bell (honest GAP-011 aggregated actionables) */}
            <div className="relative">
              <button
                type="button"
                aria-label="Thông báo cần xử lý"
                aria-expanded={openMenu === 'notifications'}
                onClick={() =>
                  setOpenMenu((m) => (m === 'notifications' ? 'none' : 'notifications'))
                }
                className="vdr-focus-ring relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#E7E9E1] bg-white text-[#20251D] transition-colors duration-fast hover:border-[#A6AD87] hover:bg-[#F5F6F2]"
              >
                <Bell className="h-4 w-4" strokeWidth={1.75} />
                {notifCount > 0 ? (
                  <span className="vdr-tnum absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D56A62] px-1 text-[10px] font-semibold text-white">
                    {notifCount}
                  </span>
                ) : null}
              </button>

              <AnimatedPopover
                open={openMenu === 'notifications'}
                variant="panel"
                className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#E7E9E1] bg-white p-4 shadow-popover"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-heading text-[14px] font-semibold text-[#20251D]">
                    Thông báo cần xử lý
                  </h3>
                  <StatusBadge tone="olive">{notifCount} mục</StatusBadge>
                </div>

                {scope === 'enterprise' ? (
                  <div className="mt-3 space-y-3">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-[#818779]">
                        Chờ phê duyệt ({pendingApprovals.length})
                      </p>
                      <div className="mt-1.5 space-y-1.5">
                        {pendingApprovals.slice(0, 2).map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => {
                              setOpenMenu('none');
                              openApprovalDetail(a.id);
                            }}
                            className="w-full rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] p-2.5 text-left transition-colors duration-fast hover:border-[#A6AD87]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] text-[#818779]">{a.code}</span>
                              <span className="text-[11px] font-medium text-[#966A1D]">{a.countdown_short}</span>
                            </div>
                            <p className="mt-0.5 truncate text-[12.5px] font-medium text-[#20251D]">
                              {a.action_label}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-[#818779]">
                        Đầu việc đang mở ({openTasks.length})
                      </p>
                      <div className="mt-1.5 space-y-1.5">
                        {openTasks.slice(0, 2).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setOpenMenu('none');
                              setEnterpriseRoute('tasks');
                            }}
                            className="w-full rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] p-2.5 text-left transition-colors duration-fast hover:border-[#A6AD87]"
                          >
                            <p className="truncate text-[12.5px] font-medium text-[#20251D]">
                              {t.title}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-[#818779]">
                              {t.code} · {t.department_name}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-[12.5px] text-[#818779]">
                    {notifCount > 0
                      ? `Có ${notifCount} mục đang chờ bạn xử lý trong không gian hiện tại.`
                      : 'Không có thông báo tồn đọng.'}
                  </p>
                )}
              </AnimatedPopover>
            </div>

            {/* 3-JWT-Scope Workspace / Context Switcher */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={openMenu === 'context'}
                onClick={() => setOpenMenu((m) => (m === 'context' ? 'none' : 'context'))}
                className="vdr-focus-ring inline-flex h-9 items-center gap-2 rounded-xl border border-[#E7E9E1] bg-white px-3 text-[12.5px] font-medium text-[#20251D] transition-colors duration-fast hover:border-[#A6AD87] hover:bg-[#F5F6F2]"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#EEF2E6] font-heading text-[11px] font-semibold text-[#44522D]">
                  {activeContext.monogram}
                </span>
                <span className="hidden max-w-[160px] truncate sm:inline">
                  {activeContext.label}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#818779]" />
              </button>

              <AnimatedPopover
                open={openMenu === 'context'}
                variant="dropdown"
                className="absolute right-0 mt-2 w-72 rounded-2xl border border-[#E7E9E1] bg-white p-2 shadow-popover"
              >
                <p className="px-2.5 py-1.5 text-[10.5px] font-medium uppercase tracking-wider text-[#818779]">
                  Chuyển không gian làm việc
                </p>
                <div className="space-y-1">
                  {availableContexts.map((ctx) => {
                    const selected = ctx.scope === scope;
                    return (
                      <button
                        key={ctx.id}
                        type="button"
                        onClick={() => {
                          setOpenMenu('none');
                          switchScope(ctx.scope);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors duration-fast ${
                          selected ? 'bg-[#EEF2E6]' : 'hover:bg-[#F5F6F2]'
                        }`}
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#65734B] font-heading text-[11px] font-semibold text-white">
                          {ctx.monogram}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-medium text-[#20251D]">
                            {ctx.label}
                          </p>
                          <p className="truncate text-[11px] text-[#818779]">{ctx.sublabel}</p>
                        </div>
                        {selected ? <Check className="h-4 w-4 shrink-0 text-[#44522D]" /> : null}
                      </button>
                    );
                  })}
                </div>
              </AnimatedPopover>
            </div>

            {/* User Profile & RBAC Role Switcher Menu */}
            <div className="relative">
              <button
                type="button"
                aria-label="Hồ sơ tài khoản"
                aria-expanded={openMenu === 'user'}
                onClick={() => setOpenMenu((m) => (m === 'user' ? 'none' : 'user'))}
                className="vdr-focus-ring flex h-9 w-9 items-center justify-center rounded-full bg-[#202619] font-heading text-[12px] font-semibold text-white transition-opacity duration-fast hover:opacity-90"
              >
                {avatarCode}
              </button>

              <AnimatedPopover
                open={openMenu === 'user'}
                variant="dropdown"
                className="absolute right-0 mt-2 w-64 rounded-2xl border border-[#E7E9E1] bg-white p-3 shadow-popover"
              >
                <div className="flex items-center gap-2.5 border-b border-[#E7E9E1] pb-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#65734B] font-heading text-[12px] font-semibold text-white">
                    {avatarCode}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[#20251D]">
                      {user.full_name}
                    </p>
                    <p className="truncate font-mono text-[11px] text-[#818779]">
                      {user.login_code}
                    </p>
                  </div>
                </div>

                {scope === 'enterprise' && API_CONFIG.useMockData ? (
                  <div className="mt-2.5 space-y-1">
                    <p className="px-2 text-[10.5px] font-medium uppercase tracking-wider text-[#818779]">
                      Kiểm thử vai trò RBAC (Demo)
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu('none');
                        switchDemoRole('admin');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] text-[#20251D] hover:bg-[#F5F6F2]"
                    >
                      <Briefcase className="h-3.5 w-3.5 text-[#65734B]" />
                      <span className="flex-1 text-left">Nguyễn Quang Minh · Ban quản lý</span>
                      {user.login_code === 'VDR-M-0001' ? (
                        <Check className="h-3.5 w-3.5 text-[#65734B]" />
                      ) : null}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu('none');
                        switchDemoRole('manager');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] text-[#20251D] hover:bg-[#F5F6F2]"
                    >
                      <Briefcase className="h-3.5 w-3.5 text-[#65734B]" />
                      <span className="flex-1 text-left">Trần Đức Anh · Kỹ thuật</span>
                      {user.login_code === 'VDR-E-0002' ? (
                        <Check className="h-3.5 w-3.5 text-[#65734B]" />
                      ) : null}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu('none');
                        switchDemoRole('auditor');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] text-[#20251D] hover:bg-[#F5F6F2]"
                    >
                      <UserCircle2 className="h-3.5 w-3.5 text-[#65734B]" />
                      <span className="flex-1 text-left">Phạm Thu Hà · An toàn TT</span>
                      {user.login_code === 'VDR-C-0003' ? (
                        <Check className="h-3.5 w-3.5 text-[#65734B]" />
                      ) : null}
                    </button>
                  </div>
                ) : null}

                <div className="mt-2.5 space-y-1 border-t border-[#E7E9E1] pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu('none');
                      navigate('/account-settings');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] text-[#20251D] hover:bg-[#F5F6F2]"
                  >
                    <Settings className="h-3.5 w-3.5 text-[#818779]" />
                    <span>Cài đặt tài khoản & Bảo mật</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setOpenMenu('none');
                      await logoutCurrentScope();
                      navigate('/login', { replace: true });
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] text-[#A13E37] hover:bg-[#FCEEEC]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </AnimatedPopover>
            </div>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main
          className={
            isStudioFullHeight
              ? 'flex min-h-0 flex-1 flex-col'
              : 'mx-auto w-full max-w-[1440px] flex-1 p-5 sm:p-6'
          }
        >
          <PageTransition
            routeKey={`${scope}-${enterpriseRoute}-${activeRunId}`}
            className={isStudioFullHeight ? 'flex min-h-0 flex-1 flex-col' : ''}
          >
            {children}
          </PageTransition>
        </main>
      </div>
    </div>
  );
};
