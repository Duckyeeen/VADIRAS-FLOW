import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Building2, GitBranch, Lock, RefreshCw, Search } from 'lucide-react';
import { DEPARTMENT_WORKLOADS } from '../../data/fixtures';
import { businessApi } from '../../api/business';
import { API_CONFIG, getErrorUserMessage } from '../../api/client';
import { useWorkspace } from '../../context/WorkspaceContext';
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
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

export const ConnectorsScreen: React.FC = () => {
  const { liveMetrics, refreshEnterpriseData, notify } = useWorkspace();
  const [checking, setChecking] = useState(false);
  const useMock = API_CONFIG.useMockData;

  const gh = useMemo(() => {
    if (useMock) {
      return {
        connected: true,
        mode: 'GitHub App (RS256)',
        repos: ['vadiras/payment-service', 'vadiras/core-platform'],
        webhookCount: 48,
        subtitle: 'Chế độ: GitHub App (RS256) · Webhook ký HMAC-SHA256 · Đồng bộ gần nhất 5 phút trước',
      };
    }
    const raw = asRec(liveMetrics.githubStatus);
    const mode = asStr(raw.mode || raw.connector_mode, 'mock');
    const installations = Array.isArray(raw.installations) ? raw.installations : [];
    const reposFromInst = installations.flatMap((inst) => {
      const r = asRec(inst);
      return Array.isArray(r.allowed_repos) ? r.allowed_repos.map((x) => asStr(x)) : [];
    });
    const reposTop = Array.isArray(raw.allowed_repos)
      ? raw.allowed_repos.map((x) => asStr(x))
      : [];
    const repos = Array.from(new Set([...reposTop, ...reposFromInst].filter(Boolean)));
    const webhookCount = asNum(
      raw.webhook_events_count ?? raw.recent_webhook_count ?? (Array.isArray(raw.recent_webhooks) ? raw.recent_webhooks.length : 0),
      0
    );
    const connected = Boolean(
      raw.connected ?? raw.is_configured ?? (installations.length > 0 || mode !== 'disabled')
    );
    return {
      connected,
      mode,
      repos,
      webhookCount,
      subtitle: `Chế độ: ${mode} · ${installations.length} cài đặt GitHub App · Webhook ký HMAC-SHA256`,
    };
  }, [useMock, liveMetrics.githubStatus]);

  const handleReconcile = async () => {
    setChecking(true);
    try {
      if (useMock) {
        await new Promise((r) => window.setTimeout(r, 400));
        notify({ type: 'success', title: 'Kiểm tra kết nối GitHub Enterprise đạt' });
      } else {
        await businessApi.reconcileGithub();
        await refreshEnterpriseData();
        notify({ type: 'success', title: 'Đã chạy đồng bộ dự phòng GitHub (Reconcile) thành công' });
      }
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="vdr-h1 text-[#20251D]">Kết nối hệ thống</h1>
        <p className="mt-1 text-[13.5px] text-[#818779]">
          Giám sát bộ kết nối ngoài được cấp phép thực thi trong phạm vi tài nguyên kiểm soát.
        </p>
      </div>

      <section className="vdr-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] text-[#20251D]">
              <GitBranch className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="vdr-h2 text-[#20251D]">GitHub Enterprise</h2>
                <StatusBadge tone={gh.connected ? 'olive' : 'amber'} dot>
                  {gh.connected ? 'Đã kết nối' : 'Chưa cấu hình'}
                </StatusBadge>
              </div>
              <p className="mt-0.5 text-[13px] text-[#818779]">{gh.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={checking}
            onClick={() => void handleReconcile()}
            className="vdr-btn-secondary"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            Kiểm tra đồng bộ
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#E7E9E1] pt-5 sm:grid-cols-3">
          <div className="rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] p-4">
            <p className="text-[12px] text-[#818779]">Kho lưu trữ được phép</p>
            {gh.repos.length === 0 ? (
              <p className="mt-1 text-[12.5px] text-[#818779]">Chưa có kho lưu trữ nào được cấu hình.</p>
            ) : (
              gh.repos.map((repo) => (
                <p key={repo} className="vdr-technical mt-1 text-[#20251D]">
                  {repo}
                </p>
              ))
            )}
          </div>
          <div className="rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] p-4">
            <p className="text-[12px] text-[#818779]">Sự kiện Webhook ghi nhận</p>
            <p className="vdr-tnum mt-1 font-heading text-[22px] font-semibold text-[#20251D]">
              {gh.webhookCount}
            </p>
            <p className="text-[12px] text-[#818779]">Chống trùng lặp Idempotency & xác thực HMAC</p>
          </div>
          <div className="rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] p-4">
            <p className="text-[12px] text-[#818779]">Giới hạn bảo mật</p>
            <p className="mt-1 text-[13px] font-medium text-[#20251D]">
              Cấm wildcard (*) trên resource_scope
            </p>
            <p className="text-[12px] text-[#818779]">Mọi lệnh WRITE qua phê duyệt 7 yếu tố</p>
          </div>
        </div>
      </section>
    </div>
  );
};

interface MemoryCardRow {
  id: string;
  title: string;
  cls: string;
  scope: string;
  snippet: string;
}

const MOCK_MEMORIES: MemoryCardRow[] = [
  {
    id: 'mem-1',
    title: 'Quy trình xử lý sự cố 502 Payment Gateway',
    cls: 'OPERATIONAL_RUNBOOK',
    scope: 'Kỹ thuật · Hạ tầng',
    snippet: 'Kiểm tra timeout upstream gateway và đối chiếu log cụm trước khi khởi động lại worker.',
  },
  {
    id: 'mem-2',
    title: 'Chính sách phạm vi kho lưu trữ GitHub',
    cls: 'GOVERNANCE_POLICY',
    scope: 'Toàn tổ chức',
    snippet: 'Mọi bước tích hợp hệ thống bên ngoài bắt buộc chỉ định đúng kho lưu trữ được cấp phép.',
  },
  {
    id: 'mem-3',
    title: 'Hướng dẫn tiếp nhận dự án khách hàng mới',
    cls: 'ONBOARDING_PLAYBOOK',
    scope: 'Hỗ trợ KH',
    snippet: 'Gửi lời mời tham gia dự án trực tiếp tới khách hàng ngay sau khi khởi tạo không gian dự án.',
  },
];

export const MemoryScreen: React.FC = () => {
  const { notify } = useWorkspace();
  const useMock = API_CONFIG.useMockData;
  const [query, setQuery] = useState('');
  const [liveHits, setLiveHits] = useState<MemoryCardRow[]>([]);
  const [loading, setLoading] = useState(false);

  const runSearch = async (term: string) => {
    if (useMock) return;
    setLoading(true);
    try {
      const q = term.trim() || 'quy trình';
      const res = await businessApi.searchMemory(q);
      const rawHits = Array.isArray(res.hits)
        ? res.hits
        : Array.isArray((res as Record<string, unknown>).items)
        ? ((res as Record<string, unknown>).items as unknown[])
        : [];
      setLiveHits(
        rawHits.map((h, idx) => {
          const rec = asRec(h);
          const item = asRec(rec.item ?? rec);
          return {
            id: asStr(item.id, `mem-${idx}`),
            title: asStr(item.title, 'Mục tri thức'),
            cls: asStr(item.memory_class || item.category, 'SEMANTIC_MEMORY'),
            scope: asStr(item.verification_status || item.review_status, 'VERIFIED'),
            snippet: asStr(item.summary || item.content || item.snippet, ''),
          };
        })
      );
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
      setLiveHits([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!useMock) {
      void runSearch('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useMock]);

  const memories = useMock
    ? MOCK_MEMORIES.filter(
        (m) =>
          !query.trim() ||
          m.title.toLowerCase().includes(query.toLowerCase()) ||
          m.snippet.toLowerCase().includes(query.toLowerCase())
      )
    : liveHits;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="vdr-h1 text-[#20251D]">Kho tri thức</h1>
        <p className="mt-1 text-[13.5px] text-[#818779]">
          Tra cứu tài liệu nghiệp vụ và kinh nghiệm xử lý đã được AI tổng hợp theo đúng quyền truy cập của bạn.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch(query);
        }}
        className="flex max-w-xl items-center gap-2"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#818779]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm quy trình, chính sách hoặc kinh nghiệm xử lý..."
            className="vdr-input h-10 pl-10"
          />
        </div>
        {!useMock ? (
          <button type="submit" disabled={loading} className="vdr-btn-secondary h-10 px-4">
            {loading ? 'Đang tìm...' : 'Tìm kiếm'}
          </button>
        ) : null}
      </form>

      {memories.length === 0 ? (
        <div className="vdr-card p-6 text-center text-[13px] text-[#818779]">
          {loading
            ? 'Đang tìm kiếm trong kho tri thức AI...'
            : 'Không tìm thấy mục tri thức phù hợp với từ khóa hiện tại.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {memories.map((m) => (
            <article key={m.id} className="vdr-card p-5">
              <div className="flex items-center justify-between gap-2">
                <BookOpen className="h-4 w-4 text-[#596A40]" />
                <StatusBadge tone="sage">{m.scope}</StatusBadge>
              </div>
              <h2 className="mt-3 font-heading text-[15.5px] font-semibold text-[#20251D]">
                {m.title}
              </h2>
              <p className="vdr-technical mt-1 text-[11px] text-[#818779]">{m.cls}</p>
              <p className="mt-2.5 text-[13px] leading-relaxed text-[#5F655A]">{m.snippet}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export const OrganizationScreen: React.FC = () => {
  const { activeContext, liveMetrics, isHydrating } = useWorkspace();
  const useMock = API_CONFIG.useMockData;

  const roleBadgeLabel = (rawRole: string) => {
    const r = rawRole.trim().toLowerCase();
    if (r === 'admin') return 'Quản trị viên';
    if (r === 'department_manager') return 'Trưởng phòng';
    if (r === 'security_auditor') return 'Kiểm toán bảo mật';
    if (r === 'worker') return 'Chuyên viên vận hành';
    if (r === 'employee') return 'Nhân viên';
    if (r === 'customer_contact') return 'Đại diện khách hàng';
    return 'Thành viên';
  };

  const members = useMemo(() => {
    if (useMock) {
      return [
        { code: 'VDR-M-0001', name: 'Nguyễn Quang Minh', dept: 'Ban quản lý', role: roleBadgeLabel('admin') },
        { code: 'VDR-E-0002', name: 'Trần Đức Anh', dept: 'Kỹ thuật', role: roleBadgeLabel('department_manager') },
        { code: 'VDR-C-0003', name: 'Phạm Thu Hà', dept: 'An toàn TT', role: roleBadgeLabel('security_auditor') },
        { code: 'VDR-D-0004', name: 'Lê Hoàng Nam', dept: 'Hạ tầng', role: roleBadgeLabel('worker') },
        { code: 'VDR-P-0005', name: 'Vũ Ngọc Linh', dept: 'Sản phẩm', role: roleBadgeLabel('employee') },
        { code: 'VDR-S-0006', name: 'Hoàng Gia Khánh', dept: 'Hỗ trợ KH', role: roleBadgeLabel('worker') },
      ];
    }
    return liveMetrics.orgUsers.map((raw, idx) => {
      const u = asRec(raw);
      const dept = asRec(u.department);
      const roles = Array.isArray(u.roles) ? u.roles.map((r) => asStr(r)).filter(Boolean) : [];
      const empCode = asStr(u.employee_code);
      const deptShort = asStr(dept.short_code);
      const fullCode =
        empCode && deptShort ? `${deptShort}-${empCode}` : empCode || asStr(u.email, `user-${idx}`);
      return {
        code: fullCode,
        name: asStr(u.full_name, asStr(u.email, 'Nhân sự')),
        dept: asStr(dept.name, 'Chưa gắn phòng ban'),
        role: roleBadgeLabel(roles[0] || asStr(u.user_kind, 'member')),
      };
    });
  }, [useMock, liveMetrics.orgUsers]);

  const departments = useMemo(() => {
    if (useMock) return DEPARTMENT_WORKLOADS;
    const reqCountByCode = new Map<string, number>();
    for (const raw of liveMetrics.departments) {
      const d = asRec(raw);
      const code = asStr(d.department_code || d.code);
      if (code) reqCountByCode.set(code, asNum(d.request_count ?? d.total_requests, 0));
    }
    const source =
      liveMetrics.orgDepartments.length > 0 ? liveMetrics.orgDepartments : liveMetrics.departments;
    return source.map((raw, idx) => {
      const d = asRec(raw);
      const code = asStr(d.code || d.department_code, `DEPT-${idx}`);
      return {
        department_code: code,
        department_name: asStr(d.name || d.department_name, code),
        request_count: reqCountByCode.get(code) ?? asNum(d.request_count ?? d.total_requests, 0),
      };
    });
  }, [useMock, liveMetrics.orgDepartments, liveMetrics.departments]);

  const orgTitle = activeContext.label || 'Tổ chức hiện tại';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="vdr-h1 text-[#20251D]">Thành viên & Phòng ban</h1>
        <StatusBadge tone="neutral">
          <span className="inline-flex items-center gap-1">
            <Lock className="h-3 w-3" />
            Chỉ đọc theo Backend Core
          </span>
        </StatusBadge>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section className="vdr-card overflow-hidden xl:col-span-7">
          <div className="border-b border-[#E7E9E1] px-5 py-3.5">
            <h2 className="vdr-h2 text-[#20251D]">Danh sách thành viên ({orgTitle})</h2>
          </div>
          <div className="overflow-x-auto">
            {members.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-[#818779]">
                {isHydrating
                  ? 'Đang tải danh sách thành viên...'
                  : 'Chưa có dữ liệu thành viên (hoặc tài khoản không có quyền users:read).'}
              </div>
            ) : (
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#E7E9E1] bg-[#FAFAF7] text-[11.5px] font-medium text-[#818779]">
                    <th className="px-5 py-2.5">Mã nhân sự</th>
                    <th className="px-3 py-2.5">Họ và tên</th>
                    <th className="px-3 py-2.5">Phòng ban</th>
                    <th className="px-5 py-2.5 text-right">Vai trò</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E9E1]">
                  {members.map((m) => (
                    <tr key={m.code} className="hover:bg-[#F5F6F2]">
                      <td className="vdr-technical px-5 py-3 text-[#20251D]">{m.code}</td>
                      <td className="px-3 py-3 font-medium text-[#20251D]">{m.name}</td>
                      <td className="px-3 py-3 text-[#5F655A]">{m.dept}</td>
                      <td className="px-5 py-3 text-right">
                        <StatusBadge tone="sage">{m.role}</StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section className="vdr-card p-5 xl:col-span-5">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#596A40]" />
            <h2 className="vdr-h2 text-[#20251D]">
              {departments.length} Phòng ban doanh nghiệp
            </h2>
          </div>
          {departments.length === 0 ? (
            <p className="mt-4 text-[13px] text-[#818779]">
              {isHydrating ? 'Đang tải danh sách phòng ban...' : 'Chưa có dữ liệu phòng ban.'}
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {departments.map((d) => (
                <div
                  key={d.department_code}
                  className="flex items-center justify-between rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] px-3.5 py-2.5 text-[13px]"
                >
                  <div>
                    <p className="font-medium text-[#20251D]">{d.department_name}</p>
                    <p className="vdr-technical text-[11px] text-[#818779]">{d.department_code}</p>
                  </div>
                  <span className="vdr-tnum text-[12px] text-[#5F655A]">
                    {d.request_count} yêu cầu
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
