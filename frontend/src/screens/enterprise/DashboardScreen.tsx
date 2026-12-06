import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Coins,
  FileText,
  GitBranch,
  PlayCircle,
  Plug,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  COST_METRICS,
  DEPARTMENT_WORKLOADS,
  OVERVIEW_METRICS,
  SLA_METRICS,
} from '../../data/fixtures';
import { businessApi } from '../../api/business';
import { API_CONFIG, getErrorUserMessage } from '../../api/client';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { DepartmentWorkload, UserProfile } from '../../types/backend';
import {
  ActivityCard,
  BentoGrid,
  ChartCard,
  DataTableCard,
  MetricCard,
  PanelCard,
  SectionGroup,
} from '../../components/bento';
import { LuminousAiOrb } from '../../components/motion';
import { StatusBadge } from '../../components/shell/StatusBadge';

function asRec(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function asNum(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asStr(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return fallback;
}

function toPercent(rawRate: number): number {
  if (!Number.isFinite(rawRate) || rawRate <= 0) return 0;
  return rawRate <= 1 ? rawRate * 100 : rawRate;
}

function extractRate(
  raw: unknown,
  fallbackNum = 0,
  fallbackDen = 0
): { pct: number; numerator: number; denominator: number } {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    const numerator = asNum(obj.numerator, fallbackNum);
    const denominator = asNum(obj.denominator, fallbackDen);
    const val =
      obj.value !== undefined
        ? toPercent(asNum(obj.value, 0))
        : denominator > 0
        ? (numerator / denominator) * 100
        : 0;
    return { pct: val, numerator, denominator };
  }
  if (typeof raw === 'number' || typeof raw === 'string') {
    return {
      pct: toPercent(asNum(raw, 0)),
      numerator: fallbackNum,
      denominator: fallbackDen,
    };
  }
  return {
    pct: fallbackDen > 0 ? (fallbackNum / fallbackDen) * 100 : 0,
    numerator: fallbackNum,
    denominator: fallbackDen,
  };
}

function computePeriodRange(period: string): { from_date: string; to_date: string } {
  const now = new Date();
  const days = period === '7d' ? 7 : period === '90d' ? 90 : 30;
  const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return {
    from_date: from.toISOString(),
    to_date: now.toISOString(),
  };
}

export const DashboardScreen: React.FC = () => {
  const {
    user,
    activeContext,
    runs,
    approvals,
    tasks,
    liveMetrics,
    isHydrating,
    refreshEnterpriseData,
    setEnterpriseRoute,
    openRunDetail,
    openApprovalDetail,
    notify,
  } = useWorkspace();

  const useMock = API_CONFIG.useMockData;

  const [period, setPeriod] = useState('30d');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [syncingGithub, setSyncingGithub] = useState(false);

  const orgDisplayName = useMemo(() => {
    if (useMock) return 'Tổ chức VDR';
    const userWithOrg = user as UserProfile & { organization_code?: string; organization_name?: string };
    return (
      userWithOrg.organization_code ||
      userWithOrg.organization_name ||
      activeContext.label ||
      'Doanh nghiệp'
    );
  }, [useMock, user, activeContext.label]);

  // Department options for filter & chart
  const departmentRows = useMemo<Array<DepartmentWorkload & { department_id?: string }>>(() => {
    if (useMock) return DEPARTMENT_WORKLOADS;
    const rawList =
      liveMetrics.departments.length > 0 ? liveMetrics.departments : liveMetrics.orgDepartments;
    return rawList.map((item, idx) => {
      const d = asRec(item);
      const code = asStr(d.department_code || d.code, `DEPT-${idx + 1}`);
      const name = asStr(d.department_name || d.name, code);
      return {
        department_id: asStr(d.department_id || d.id) || undefined,
        department_code: code,
        department_name: name,
        request_count: asNum(d.request_count ?? d.total_requests, 0),
        open_tasks: asNum(d.open_tasks ?? d.open_task_count, 0),
        completed_tasks: asNum(d.completed_tasks ?? d.completed_task_count, 0),
        sla_breached_count: asNum(d.sla_breached_count ?? d.breached_count, 0),
      };
    });
  }, [useMock, liveMetrics.departments, liveMetrics.orgDepartments]);

  const deptFilterOptions = useMemo(() => {
    if (useMock) {
      return DEPARTMENT_WORKLOADS.map((d) => ({
        value: d.department_code,
        label: d.department_name,
        apiId: d.department_code,
      }));
    }
    const source =
      liveMetrics.orgDepartments.length > 0 ? liveMetrics.orgDepartments : departmentRows;
    return source.map((item, idx) => {
      const d = asRec(item);
      const code = asStr(d.department_code || d.code, `DEPT-${idx + 1}`);
      const id = asStr(d.department_id || d.id) || code;
      const name = asStr(d.department_name || d.name, code);
      return { value: code, label: name, apiId: id };
    });
  }, [useMock, liveMetrics.orgDepartments, departmentRows]);

  const triggerFilterRefresh = (nextPeriod: string, nextDept: string, nextType: string) => {
    if (useMock) return;
    const range = computePeriodRange(nextPeriod);
    const matchedDept = deptFilterOptions.find((o) => o.value === nextDept);
    void refreshEnterpriseData({
      from_date: range.from_date,
      to_date: range.to_date,
      department_id: nextDept === 'ALL' ? undefined : matchedDept?.apiId || nextDept,
      request_type: nextType === 'ALL' ? undefined : nextType,
    });
  };

  // Human tasks counts — exact live counts when !useMock
  const pendingApprovals = approvals.filter((a) => a.status === 'PENDING');
  const openCount = tasks.filter((t) => t.status === 'OPEN').length + (useMock ? 13 : 0);
  const claimedCount = tasks.filter((t) => t.status === 'CLAIMED').length + (useMock ? 8 : 0);
  const blockedCount = tasks.filter((t) => t.status === 'BLOCKED').length + (useMock ? 2 : 0);
  const totalTaskCount = openCount + claimedCount + blockedCount;
  const totalTaskBar = Math.max(1, totalTaskCount);

  // Overview KPIs
  const overviewData = useMemo(() => {
    if (useMock) {
      return {
        totalRequests: OVERVIEW_METRICS.request_volume,
        resolvedRequests: OVERVIEW_METRICS.resolved_requests,
        verifiedRequests: OVERVIEW_METRICS.verified_requests,
        verificationRate: {
          pct: OVERVIEW_METRICS.verified_resolution_rate.value * 100,
          numerator: OVERVIEW_METRICS.verified_resolution_rate.numerator,
          denominator: OVERVIEW_METRICS.verified_resolution_rate.denominator,
        },
        runCompletionRate: {
          pct: OVERVIEW_METRICS.workflow_success_rate.value * 100,
          numerator: OVERVIEW_METRICS.workflow_success_rate.numerator,
          denominator: OVERVIEW_METRICS.workflow_success_rate.denominator,
        },
      };
    }
    const ov = asRec(liveMetrics.overview);
    const totalRequests = asNum(ov.total_requests ?? ov.request_volume, 0);
    const resolvedRequests = asNum(ov.resolved_requests, 0);
    const verifiedRequests = asNum(ov.verified_requests, 0);
    const verificationRate = extractRate(
      ov.verified_resolution_rate ?? ov.verification_rate,
      verifiedRequests,
      totalRequests
    );
    const runCompletionRate = extractRate(
      ov.run_completion_rate ?? ov.workflow_success_rate,
      asNum(ov.completed_runs, 0),
      asNum(ov.total_runs, 0)
    );
    return {
      totalRequests,
      resolvedRequests,
      verifiedRequests,
      verificationRate,
      runCompletionRate,
    };
  }, [useMock, liveMetrics.overview]);

  // SLA metrics
  const slaData = useMemo(() => {
    if (useMock) {
      return {
        compliance: {
          pct: SLA_METRICS.sla_compliance.value * 100,
          numerator: SLA_METRICS.sla_compliance.numerator,
          denominator: SLA_METRICS.sla_compliance.denominator,
        },
        met: SLA_METRICS.breakdown.met,
        on_track: SLA_METRICS.breakdown.on_track,
        warning: SLA_METRICS.breakdown.warning,
        breached: SLA_METRICS.breakdown.breached,
      };
    }
    const sla = asRec(liveMetrics.sla);
    const bd = asRec(sla.breakdown);
    const met = asNum(bd.met ?? sla.met, 0);
    const on_track = asNum(bd.on_track ?? sla.on_track, 0);
    const warning = asNum(bd.warning ?? sla.warning, 0);
    const breached = asNum(bd.breached ?? sla.breached, 0);
    const total = met + on_track + warning + breached;
    const compliance = extractRate(
      sla.sla_compliance ?? sla.sla_compliance_rate,
      met + on_track,
      total
    );
    return { compliance, met, on_track, warning, breached };
  }, [useMock, liveMetrics.sla]);

  // AI Performance summary
  const aiSummary = useMemo(() => {
    if (useMock) {
      return {
        totalRuns: 108,
        totalTasks: 54,
        successRatePct: 94.4,
        failureRatePct: 5.6,
      };
    }
    let totalRuns = 0;
    let totalTasks = 0;
    let weightedSuccess = 0;
    let weightedFailure = 0;
    for (const item of liveMetrics.agents) {
      const ag = asRec(item);
      const rCount = asNum(ag.run_count ?? ag.total_runs, 0);
      const tCount = asNum(ag.task_count ?? ag.total_tasks, 0);
      const sRate = toPercent(asNum(ag.success_rate, 0));
      const fRate =
        ag.failure_rate !== undefined
          ? toPercent(asNum(ag.failure_rate, 0))
          : rCount > 0
          ? Math.max(0, 100 - sRate)
          : 0;
      totalRuns += rCount;
      totalTasks += tCount;
      weightedSuccess += sRate * rCount;
      weightedFailure += fRate * rCount;
    }
    const successRatePct = totalRuns > 0 ? weightedSuccess / totalRuns : 0;
    const failureRatePct = totalRuns > 0 ? weightedFailure / totalRuns : 0;
    return { totalRuns, totalTasks, successRatePct, failureRatePct };
  }, [useMock, liveMetrics.agents]);

  // AI Cost metrics
  const costData = useMemo(() => {
    if (useMock) {
      return {
        totalCalls: COST_METRICS.total_llm_calls,
        actualUsd: COST_METRICS.cost_by_source.ACTUAL.cost_usd,
        estimatedUsd: COST_METRICS.cost_by_source.ESTIMATED.cost_usd,
        unknownCalls: COST_METRICS.cost_by_source.UNKNOWN.calls,
        disclosure: COST_METRICS.cost_disclosure,
      };
    }
    const cost = asRec(liveMetrics.cost);
    const bySource = asRec(cost.cost_by_source);
    const actual = asRec(bySource.ACTUAL ?? cost.ACTUAL);
    const estimated = asRec(bySource.ESTIMATED ?? cost.ESTIMATED);
    const unknown = asRec(bySource.UNKNOWN ?? cost.UNKNOWN);
    return {
      totalCalls: asNum(cost.total_llm_calls ?? cost.total_calls, 0),
      actualUsd: asNum(actual.cost_usd ?? actual.total_cost_usd, 0),
      estimatedUsd: asNum(estimated.cost_usd ?? estimated.total_cost_usd, 0),
      unknownCalls: asNum(unknown.calls ?? unknown.count, 0),
      disclosure: asStr(
        cost.cost_disclosure,
        'Chi phí ESTIMATED là ước tính nội bộ, không phải hóa đơn thực tế từ nhà cung cấp.'
      ),
    };
  }, [useMock, liveMetrics.cost]);

  // GitHub connector status
  const githubInfo = useMemo(() => {
    if (useMock) {
      return {
        connected: true,
        statusLabel: 'Đã kết nối',
        subtitle: 'GitHub App · Đồng bộ 5 phút trước',
      };
    }
    const gh = asRec(liveMetrics.githubStatus);
    const hasStatus = Object.keys(gh).length > 0;
    const rawStatus = asStr(gh.status || gh.connection_status).toUpperCase();
    const connected =
      Boolean(gh.connected ?? gh.configured ?? gh.enabled) ||
      rawStatus === 'CONNECTED' ||
      rawStatus === 'HEALTHY' ||
      rawStatus === 'ACTIVE';
    const rawMode = asStr(gh.mode || gh.auth_mode, '');
    const modeLabel =
      rawMode.toLowerCase() === 'mock'
        ? 'Môi trường thử nghiệm'
        : rawMode.toLowerCase() === 'live' || rawMode.toLowerCase() === 'github_app'
        ? 'Kết nối trực tiếp'
        : 'Ứng dụng GitHub';
    const lastSync = asStr(gh.last_reconciled_at || gh.last_synced_at || gh.updated_at);
    const syncText = lastSync
      ? `Đồng bộ: ${new Date(lastSync).toLocaleString('vi-VN')}`
      : hasStatus
      ? 'Chưa có lịch sử đồng bộ'
      : 'Chưa cấu hình kết nối';
    return {
      connected,
      statusLabel: connected ? 'Đã kết nối' : hasStatus ? 'Chưa kết nối' : 'Chưa cấu hình',
      subtitle: `${modeLabel} · ${syncText}`,
    };
  }, [useMock, liveMetrics.githubStatus]);

  const visibleDepartments =
    deptFilter === 'ALL'
      ? departmentRows
      : departmentRows.filter((d) => d.department_code === deptFilter);

  const maxDeptTotal = Math.max(...departmentRows.map((d) => d.request_count), 1);

  // SVG Donut calculation for SLA Breakdown
  const slaTotal = slaData.met + slaData.on_track + slaData.warning + slaData.breached;
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const segments = [
    { label: 'Đạt đúng hạn', code: 'MET', count: slaData.met, color: '#3C9A7B' },
    { label: 'Trong hạn', code: 'ON_TRACK', count: slaData.on_track, color: '#647FCE' },
    { label: 'Sắp quá hạn', code: 'WARNING', count: slaData.warning, color: '#D6A044' },
    { label: 'Quá hạn', code: 'BREACHED', count: slaData.breached, color: '#D56A62' },
  ];

  let offsetAcc = 0;

  const handleReconcileGithub = async () => {
    setSyncingGithub(true);
    if (useMock) {
      window.setTimeout(() => {
        setSyncingGithub(false);
        notify({
          type: 'success',
          title: 'GitHub Enterprise hoạt động ổn định',
          description: 'Webhook HMAC-SHA256 và reconciler đồng bộ bình thường.',
        });
      }, 500);
      return;
    }
    try {
      await businessApi.reconcileGithub();
      notify({
        type: 'success',
        title: 'Đã kích hoạt đồng bộ GitHub Enterprise',
        description: 'Trạng thái kết nối đã được cập nhật từ máy chủ.',
      });
      triggerFilterRefresh(period, deptFilter, typeFilter);
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setSyncingGithub(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header & 3 Real Backend Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="vdr-h1 text-[#20251D]">Bảng điều khiển</h1>
          <p className="mt-1 text-[13px] text-[#818779]">
            Tổng quan vận hành doanh nghiệp · {orgDisplayName}
            {isHydrating && !useMock ? ' · Đang đồng bộ...' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Khoảng thời gian"
            value={period}
            onChange={(e) => {
              const next = e.target.value;
              setPeriod(next);
              triggerFilterRefresh(next, deptFilter, typeFilter);
            }}
            className="vdr-input w-auto min-w-[132px] pr-7"
          >
            <option value="7d">7 ngày qua</option>
            <option value="30d">30 ngày qua</option>
            <option value="90d">90 ngày qua</option>
          </select>

          <select
            aria-label="Lọc theo phòng ban"
            value={deptFilter}
            onChange={(e) => {
              const next = e.target.value;
              setDeptFilter(next);
              triggerFilterRefresh(period, next, typeFilter);
            }}
            className="vdr-input w-auto min-w-[160px] pr-7"
          >
            <option value="ALL">Tất cả phòng ban</option>
            {deptFilterOptions.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo loại yêu cầu"
            value={typeFilter}
            onChange={(e) => {
              const next = e.target.value;
              setTypeFilter(next);
              triggerFilterRefresh(period, deptFilter, next);
            }}
            className="vdr-input w-auto min-w-[160px] pr-7"
          >
            <option value="ALL">Tất cả loại yêu cầu</option>
            <option value="INCIDENT">Sự cố</option>
            <option value="CHANGE">Thay đổi</option>
            <option value="SERVICE_REQUEST">Dịch vụ</option>
            <option value="ONBOARDING">Tiếp nhận mới</option>
            <option value="INTERNAL_TASK">Nội bộ</option>
          </select>
        </div>
      </div>

      {/* Row 1 — 4 Modular KPI Cards (Real Backend numerator/denominator) */}
      <BentoGrid columns={4}>
        <MetricCard
          staggerIndex={0}
          accent="blue"
          label="Tổng yêu cầu"
          value={overviewData.totalRequests}
          subtitle={`${overviewData.resolvedRequests} đã giải quyết`}
          icon={<FileText className="h-[17px] w-[17px]" strokeWidth={1.75} />}
        />
        <MetricCard
          staggerIndex={1}
          accent="teal"
          label="Đã xác minh"
          value={overviewData.verifiedRequests}
          subtitle={`${overviewData.verificationRate.pct.toFixed(1).replace('.', ',')}% · ${
            overviewData.verificationRate.numerator
          }/${overviewData.verificationRate.denominator} đã xác minh`}
          icon={<CheckCircle2 className="h-[17px] w-[17px]" strokeWidth={1.75} />}
        />
        <MetricCard
          staggerIndex={2}
          accent="olive"
          label="Tỷ lệ chạy hoàn thành"
          value={overviewData.runCompletionRate.pct}
          decimals={1}
          suffix="%"
          subtitle={`${overviewData.runCompletionRate.numerator}/${overviewData.runCompletionRate.denominator} lượt chạy hoàn tất`}
          icon={<PlayCircle className="h-[17px] w-[17px]" strokeWidth={1.75} />}
        />
        <MetricCard
          staggerIndex={3}
          accent="teal"
          label="Tuân thủ SLA"
          value={slaData.compliance.pct}
          decimals={1}
          suffix="%"
          subtitle={`${slaData.compliance.numerator}/${slaData.compliance.denominator} trong cam kết`}
          icon={<Clock className="h-[17px] w-[17px]" strokeWidth={1.75} />}
        />
      </BentoGrid>

      {/* Row 2 — Bento Analytics (7 : 5) */}
      <SectionGroup
        title="Phân tích vận hành"
        subtitle="Phân bổ khối lượng phòng ban và tuân thủ cam kết SLA"
      >
        <BentoGrid columns={12}>
          <ChartCard
            className="md:col-span-6 xl:col-span-7"
            title="Khối lượng phòng ban"
            subtitle="So sánh yêu cầu tiếp nhận, đầu việc mở và hoàn thành"
            accent="blue"
            icon={<Activity className="h-4 w-4" strokeWidth={1.75} />}
            legend={[
              { label: 'Số yêu cầu', color: '#647FCE' },
              { label: 'Đầu việc mở', color: '#D6A044' },
              { label: 'Hoàn thành', color: '#3C9A7B' },
            ]}
            footer={
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[#818779]">
                  {visibleDepartments.length} phòng ban đang hiển thị
                </span>
                <button
                  type="button"
                  onClick={() => setEnterpriseRoute('requests')}
                  className="vdr-focus-ring inline-flex items-center gap-1 font-medium text-[#535F3D] hover:underline"
                >
                  Xem danh sách yêu cầu
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            }
          >
            {visibleDepartments.length === 0 ? (
              <div className="flex min-h-[160px] items-center justify-center rounded-xl bg-[#F7F8F4] px-4 text-center text-[13px] text-[#818779]">
                Chưa có dữ liệu khối lượng phòng ban trong bộ lọc hiện tại.
              </div>
            ) : (
              <div className="space-y-3.5 pt-1">
                {visibleDepartments.map((d) => {
                  const reqPct =
                    d.request_count === 0
                      ? 0
                      : Math.max(10, Math.round((d.request_count / maxDeptTotal) * 100));
                  const openShare = Math.min(
                    35,
                    Math.round((d.open_tasks / Math.max(1, d.request_count)) * 38)
                  );
                  const doneShare = Math.min(
                    45,
                    Math.round((d.completed_tasks / Math.max(1, d.request_count)) * 42)
                  );
                  const intakeShare = Math.max(20, 100 - openShare - doneShare);

                  return (
                    <div
                      key={d.department_code}
                      className="grid grid-cols-[100px_1fr_34px] items-center gap-3"
                    >
                      <span className="truncate text-[13px] font-medium text-[#20251D]">
                        {d.department_name}
                      </span>
                      <div className="h-3 w-full overflow-hidden rounded-full bg-[#F0F2EA]">
                        {reqPct > 0 ? (
                          <div
                            className="flex h-full overflow-hidden rounded-full transition-all duration-chart ease-vdr"
                            style={{ width: `${reqPct}%` }}
                          >
                            <div
                              className="h-full bg-[#647FCE]"
                              style={{ width: `${intakeShare}%` }}
                              title={`Số yêu cầu: ${d.request_count}`}
                            />
                            <div
                              className="h-full bg-[#D6A044]"
                              style={{ width: `${openShare}%` }}
                              title={`Đầu việc mở: ${d.open_tasks}`}
                            />
                            <div
                              className="h-full bg-[#3C9A7B]"
                              style={{ width: `${doneShare}%` }}
                              title={`Hoàn thành: ${d.completed_tasks}`}
                            />
                          </div>
                        ) : null}
                      </div>
                      <span className="vdr-tnum text-right text-[12.5px] font-semibold text-[#20251D]">
                        {d.request_count}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </ChartCard>

          <ChartCard
            className="md:col-span-6 xl:col-span-5"
            title="Tình trạng SLA"
            subtitle="Phân loại theo trạng thái cam kết thực tế"
            accent="teal"
            icon={<Clock className="h-4 w-4" strokeWidth={1.75} />}
          >
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative h-36 w-36 shrink-0">
                <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90">
                  <circle
                    cx="66"
                    cy="66"
                    r={radius}
                    fill="none"
                    stroke="#F0F2EA"
                    strokeWidth="15"
                  />
                  {slaTotal > 0
                    ? segments.map((seg) => {
                        const len = (seg.count / Math.max(1, slaTotal)) * circumference;
                        const dashArray = `${len} ${circumference - len}`;
                        const dashOffset = -offsetAcc;
                        offsetAcc += len;
                        return (
                          <circle
                            key={seg.code}
                            cx="66"
                            cy="66"
                            r={radius}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth="15"
                            strokeDasharray={dashArray}
                            strokeDashoffset={dashOffset}
                            className="transition-all duration-chart ease-vdr"
                          />
                        );
                      })
                    : null}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="vdr-tnum font-heading text-[22px] font-semibold text-[#20251D]">
                    {slaData.compliance.pct.toFixed(1).replace('.', ',')}%
                  </span>
                  <span className="text-[11px] text-[#818779]">Đạt chuẩn</span>
                </div>
              </div>

              <div className="w-full flex-1 space-y-2.5">
                {segments.map((seg) => (
                  <div
                    key={seg.code}
                    className="flex items-center justify-between rounded-xl bg-[#F7F8F4] px-3 py-2 text-[12.5px]"
                  >
                    <span className="inline-flex min-w-0 items-center gap-2 text-[#20251D]">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="truncate">{seg.label}</span>
                    </span>
                    <span className="vdr-tnum ml-2 font-semibold text-[#20251D]">{seg.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </ChartCard>
        </BentoGrid>
      </SectionGroup>

      {/* Row 3 — Bento Operations (6 : 3 : 3 Asymmetric) */}
      <SectionGroup
        title="Điều phối thực thi & Hàng đợi xử lý"
        subtitle="Lượt chạy workflow gần nhất, mục chờ phê duyệt và đầu việc nhân sự"
      >
        <BentoGrid columns={12}>
          {/* Recent Runs (6 cols) */}
          <DataTableCard
            className="md:col-span-6 xl:col-span-6"
            title="Lượt thực thi gần đây"
            icon={<PlayCircle className="h-4 w-4" strokeWidth={1.75} />}
            accent="blue"
            action={
              runs[0] ? (
                <button
                  type="button"
                  onClick={() => openRunDetail(runs[0].id)}
                  className="vdr-focus-ring inline-flex items-center gap-1 text-[12px] font-medium text-[#535F3D] hover:underline"
                >
                  Chi tiết
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : null
            }
          >
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[#E7E9E1] bg-[#F7F8F4] text-[11px] font-medium text-[#818779]">
                  <th className="px-4 py-2.5">Quy trình</th>
                  <th className="px-3 py-2.5">Mã chạy</th>
                  <th className="px-3 py-2.5">Bắt đầu</th>
                  <th className="px-4 py-2.5 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E9E1] text-[12.5px]">
                {runs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[13px] text-[#818779]">
                      Chưa có lượt thực thi quy trình nào.
                    </td>
                  </tr>
                ) : (
                  runs.slice(0, 5).map((run) => {
                    const statusTone =
                      run.status === 'COMPLETED'
                        ? 'teal'
                        : run.status === 'WAITING_APPROVAL' || run.status === 'PAUSED'
                        ? 'amber'
                        : run.status === 'FAILED' || run.status === 'CANCELLED'
                        ? 'coral'
                        : 'blue';
                    const statusLabel =
                      run.status === 'COMPLETED'
                        ? 'Hoàn thành'
                        : run.status === 'WAITING_APPROVAL'
                        ? 'Chờ duyệt'
                        : run.status === 'FAILED'
                        ? 'Thất bại'
                        : run.status === 'PAUSED'
                        ? 'Tạm dừng'
                        : run.status === 'CANCELLED'
                        ? 'Đã hủy'
                        : 'Đang chạy';

                    return (
                      <tr
                        key={run.id}
                        onClick={() => openRunDetail(run.id)}
                        className="cursor-pointer transition-colors duration-fast hover:bg-[#F5F6F2]"
                      >
                        <td className="max-w-[210px] truncate px-4 py-3 font-medium text-[#20251D]">
                          {run.workflow_name}{' '}
                          <span className="font-mono text-[11px] text-[#818779]">
                            v{run.version_number}
                          </span>
                        </td>
                        <td className="vdr-technical px-3 py-3 text-[#5F655A]">{run.id}</td>
                        <td className="vdr-technical px-3 py-3 text-[#818779]">{run.started_at}</td>
                        <td className="px-4 py-3 text-right">
                          <StatusBadge tone={statusTone} dot>
                            {statusLabel}
                          </StatusBadge>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </DataTableCard>

          {/* Pending Approvals (3 cols) */}
          <ActivityCard
            className="md:col-span-3 xl:col-span-3"
            title="Chờ phê duyệt"
            accent="amber"
            icon={<ShieldCheck className="h-4 w-4" strokeWidth={1.75} />}
            badge={<StatusBadge tone="amber">{pendingApprovals.length}</StatusBadge>}
            footer={
              <button
                type="button"
                onClick={() => setEnterpriseRoute('approvals')}
                className="vdr-focus-ring inline-flex w-full items-center justify-between text-[12px] font-medium text-[#535F3D] hover:underline"
              >
                <span>Mở trung tâm phê duyệt</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            }
          >
            {pendingApprovals.length === 0 ? (
              <div className="flex min-h-[120px] items-center justify-center rounded-xl bg-[#F7F8F4] px-3 text-center text-[12.5px] text-[#818779]">
                Không có mục nào đang chờ phê duyệt.
              </div>
            ) : (
              <div className="space-y-2.5">
                {pendingApprovals.slice(0, 2).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => openApprovalDetail(a.id)}
                    className="vdr-focus-ring block w-full rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-3 text-left transition-colors duration-fast hover:border-[#D6A044] hover:bg-white"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-[11.5px] font-medium text-[#20251D]">
                        {a.request_number}
                      </span>
                      <StatusBadge tone={a.risk_level === 'HIGH' ? 'coral' : 'amber'}>
                        {a.risk_level === 'HIGH' ? 'Cao' : 'TB'}
                      </StatusBadge>
                    </div>
                    <p className="mt-1 truncate text-[12.5px] font-medium text-[#20251D]">
                      {a.action_label}
                    </p>
                    <p className="mt-1 text-[11px] text-[#818779]">
                      {a.required_role} · <span className="text-[#966A1D]">{a.countdown_short}</span>
                    </p>
                  </button>
                ))}
              </div>
            )}
          </ActivityCard>

          {/* Open Human Tasks (3 cols) */}
          <ActivityCard
            className="md:col-span-3 xl:col-span-3"
            title="Đầu việc cần xử lý"
            accent="blue"
            icon={<ClipboardList className="h-4 w-4" strokeWidth={1.75} />}
            badge={<StatusBadge tone="blue">{totalTaskCount}</StatusBadge>}
            footer={
              <button
                type="button"
                onClick={() => setEnterpriseRoute('tasks')}
                className="vdr-focus-ring inline-flex w-full items-center justify-between text-[12px] font-medium text-[#535F3D] hover:underline"
              >
                <span>Mở hàng đợi đầu việc</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            }
          >
            <div className="space-y-3.5">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F0F2EA]">
                <div
                  className="h-full bg-[#647FCE]"
                  style={{ width: `${(openCount / totalTaskBar) * 100}%` }}
                />
                <div
                  className="h-full bg-[#D6A044]"
                  style={{ width: `${(claimedCount / totalTaskBar) * 100}%` }}
                />
                <div
                  className="h-full bg-[#D56A62]"
                  style={{ width: `${(blockedCount / totalTaskBar) * 100}%` }}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-xl bg-[#F7F8F4] px-3 py-2 text-[12.5px]">
                  <span className="inline-flex items-center gap-2 text-[#20251D]">
                    <span className="h-2 w-2 rounded-full bg-[#647FCE]" />
                    Đang mở
                  </span>
                  <span className="vdr-tnum font-semibold text-[#20251D]">{openCount}</span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#F7F8F4] px-3 py-2 text-[12.5px]">
                  <span className="inline-flex items-center gap-2 text-[#20251D]">
                    <span className="h-2 w-2 rounded-full bg-[#D6A044]" />
                    Đang xử lý
                  </span>
                  <span className="vdr-tnum font-semibold text-[#20251D]">{claimedCount}</span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#F7F8F4] px-3 py-2 text-[12.5px]">
                  <span className="inline-flex items-center gap-2 text-[#20251D]">
                    <span className="h-2 w-2 rounded-full bg-[#D56A62]" />
                    Bị vướng mắc
                  </span>
                  <span className="vdr-tnum font-semibold text-[#A13E37]">{blockedCount}</span>
                </div>
              </div>
            </div>
          </ActivityCard>
        </BentoGrid>
      </SectionGroup>

      {/* Row 4 — Bento AI & System Connectors (5 : 3 : 4 Asymmetric) */}
      <SectionGroup
        title="Hiệu suất AI, Chi phí & Kết nối"
        subtitle="Số liệu tác nhân AI theo hợp đồng backend và trạng thái kết nối doanh nghiệp"
      >
        <BentoGrid columns={12}>
          {/* AI Performance (5 cols — Violet Accent) */}
          <PanelCard
            className="md:col-span-6 xl:col-span-5"
            title="Hiệu suất AI"
            badge={<StatusBadge tone="violet">Toàn thời gian · Toàn tổ chức</StatusBadge>}
            icon={<LuminousAiOrb size="sm" tone="violet" />}
            accent="violet"
            action={
              <button
                type="button"
                onClick={() => setEnterpriseRoute('ai-center')}
                className="vdr-focus-ring inline-flex items-center gap-1 text-[12px] font-medium text-[#5E4B99] hover:underline"
              >
                Trung tâm AI
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            }
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#F0F2EA] p-3.5">
                <p className="text-[11.5px] text-[#6C7365]">Tổng lượt chạy AI</p>
                <p className="vdr-tnum mt-1 font-heading text-[22px] font-semibold text-[#20251D]">
                  {aiSummary.totalRuns}
                </p>
              </div>
              <div className="rounded-xl bg-[#F0F2EA] p-3.5">
                <p className="text-[11.5px] text-[#6C7365]">Tổng tác vụ AI</p>
                <p className="vdr-tnum mt-1 font-heading text-[22px] font-semibold text-[#20251D]">
                  {aiSummary.totalTasks}
                </p>
              </div>
              <div className="rounded-xl bg-[#EAF6F1] p-3.5">
                <p className="text-[11.5px] text-[#266B55]">Tỷ lệ thành công</p>
                <p className="vdr-tnum mt-1 font-heading text-[22px] font-semibold text-[#266B55]">
                  {aiSummary.successRatePct.toFixed(1).replace('.', ',')}%
                </p>
              </div>
              <div className="rounded-xl bg-[#FCEEEC] p-3.5">
                <p className="text-[11.5px] text-[#A13E37]">Tỷ lệ thất bại</p>
                <p className="vdr-tnum mt-1 font-heading text-[22px] font-semibold text-[#A13E37]">
                  {aiSummary.failureRatePct.toFixed(1).replace('.', ',')}%
                </p>
              </div>
            </div>
          </PanelCard>

          {/* AI Cost (3 cols — Real GET /api/v1/metrics/cost contract with ACTUAL/ESTIMATED/UNKNOWN + cost_disclosure) */}
          <PanelCard
            className="md:col-span-3 xl:col-span-3"
            title="Chi phí AI"
            subtitle={`${costData.totalCalls} lượt xử lý AI`}
            icon={<Coins className="h-4 w-4" strokeWidth={1.75} />}
            accent="violet"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-xl bg-[#F7F8F4] px-3 py-2 text-[12px]">
                <span className="inline-flex items-center gap-2 font-medium text-[#20251D]">
                  <span className="h-2 w-2 rounded-full bg-[#3C9A7B]" />
                  Chi phí thực tế
                </span>
                <span className="vdr-tnum font-mono font-medium text-[#20251D]">
                  ${costData.actualUsd.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#F2EFFA] px-3 py-2 text-[12px]">
                <span className="inline-flex items-center gap-2 font-medium text-[#5E4B99]">
                  <span className="h-2 w-2 rounded-full bg-[#8B78C5]" />
                  Ước tính
                </span>
                <span className="vdr-tnum font-mono font-medium text-[#5E4B99]">
                  ${costData.estimatedUsd.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#F7F8F4] px-3 py-2 text-[12px]">
                <span className="inline-flex items-center gap-2 font-medium text-[#6C7365]">
                  <span className="h-2 w-2 rounded-full bg-[#A6AD87]" />
                  Chưa thống kê
                </span>
                <span className="vdr-tnum font-mono text-[#6C7365]">
                  {costData.unknownCalls} lượt
                </span>
              </div>
              <p className="pt-1 text-[11px] leading-[15px] text-[#818779]">
                {costData.disclosure}
              </p>
            </div>
          </PanelCard>

          {/* System Connectors (4 cols — GitHub Enterprise ONLY) */}
          <PanelCard
            className="md:col-span-3 xl:col-span-4"
            title="Trạng thái kết nối"
            subtitle="Hệ thống tích hợp đang kích hoạt"
            icon={<Plug className="h-4 w-4" strokeWidth={1.75} />}
            accent="teal"
            footer={
              <button
                type="button"
                onClick={() => setEnterpriseRoute('connectors')}
                className="vdr-focus-ring inline-flex w-full items-center justify-between text-[12px] font-medium text-[#535F3D] hover:underline"
              >
                <span>Cấu hình kết nối hệ thống</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            }
          >
            <div className="rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E7E9E1] bg-white text-[#20251D]">
                    <GitBranch className="h-4 w-4" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-[#20251D]">
                      GitHub Enterprise
                    </p>
                    <p className="truncate text-[11.5px] text-[#818779]">{githubInfo.subtitle}</p>
                  </div>
                </div>
                <StatusBadge tone={githubInfo.connected ? 'teal' : 'neutral'} dot>
                  {githubInfo.statusLabel}
                </StatusBadge>
              </div>

              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  disabled={syncingGithub}
                  onClick={() => {
                    void handleReconcileGithub();
                  }}
                  className="vdr-btn-secondary h-8 px-3 text-[12px]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncingGithub ? 'animate-spin' : ''}`} />
                  Kiểm tra đồng bộ
                </button>
              </div>
            </div>
          </PanelCard>
        </BentoGrid>
      </SectionGroup>
    </div>
  );
};
