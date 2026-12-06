import React, { useMemo, useState } from 'react';
import { Bot, CheckCircle2, Coins, Cpu, Sparkles, TriangleAlert } from 'lucide-react';
import { AI_AGENTS_METRICS, COST_METRICS } from '../../data/fixtures';
import { API_CONFIG } from '../../api/client';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { AiAgentRoleMetric } from '../../types/backend';
import {
  BentoGrid,
  DataTableCard,
  MetricCard,
  PanelCard,
} from '../../components/bento';
import { LuminousAiOrb } from '../../components/motion';
import { StatusBadge } from '../../components/shell/StatusBadge';
import { humanizeAgentRole } from '../../lib/humanize';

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

function toPercent(rawRate: number): number {
  if (!Number.isFinite(rawRate) || rawRate <= 0) return 0;
  return rawRate <= 1 ? rawRate * 100 : rawRate;
}

export const AiCenterScreen: React.FC = () => {
  const { liveMetrics, isHydrating } = useWorkspace();
  const useMock = API_CONFIG.useMockData;

  const agents = useMemo<AiAgentRoleMetric[]>(() => {
    if (useMock) return AI_AGENTS_METRICS;

    const byRole = new Map<string, AiAgentRoleMetric>();

    // First seed from agentDirectory (/api/v1/agents)
    for (const raw of liveMetrics.agentDirectory) {
      const a = asRec(raw);
      const role = asStr(a.role_code || a.role || a.agent_role || a.code || a.id);
      if (!role) continue;
      byRole.set(role, {
        role,
        name_vi: asStr(a.name_vi || a.display_name || a.name, humanizeAgentRole(role)),
        scope_label: asStr(a.scope_label || a.scope || a.department_scope, 'Toàn tổ chức'),
        description: asStr(a.description || a.purpose, 'Trợ lý AI chuyên trách trong hệ thống VADIRAS.'),
        run_count: asNum(a.run_count ?? a.total_runs, 0),
        task_count: asNum(a.task_count ?? a.total_tasks, 0),
        success_rate: toPercent(asNum(a.success_rate, 0)),
        failure_rate: toPercent(asNum(a.failure_rate, 0)),
        provider_mode: asStr(a.provider_mode || a.model || a.provider, 'Mặc định tổ chức'),
      });
    }

    // Merge runtime metrics (/api/v1/metrics/agents -> by_role[])
    for (const raw of liveMetrics.agents) {
      const m = asRec(raw);
      const role = asStr(m.role_code || m.role || m.agent_role || m.code || m.id);
      if (!role) continue;
      const existing = byRole.get(role);
      const runCount = asNum(m.run_count ?? m.total_runs, existing?.run_count ?? 0);
      const taskCount = asNum(
        m.task_count ?? m.total_tasks,
        existing?.task_count || runCount
      );
      const succeeded = asNum(m.succeeded, 0);
      const failed = asNum(m.failed, 0);
      const successRate =
        m.success_rate !== undefined
          ? toPercent(asNum(m.success_rate, 0))
          : runCount > 0 && succeeded > 0
          ? (succeeded / runCount) * 100
          : existing?.success_rate ?? 0;
      const failureRate =
        m.failure_rate !== undefined
          ? toPercent(asNum(m.failure_rate, 0))
          : runCount > 0
          ? failed > 0
            ? (failed / runCount) * 100
            : Math.max(0, 100 - successRate)
          : existing?.failure_rate ?? 0;

      byRole.set(role, {
        role,
        name_vi: asStr(
          m.name_vi || m.display_name || m.name,
          existing?.name_vi || humanizeAgentRole(role)
        ),
        scope_label: asStr(
          m.scope_label || m.scope,
          existing?.scope_label || 'Toàn tổ chức'
        ),
        description: asStr(
          m.description,
          existing?.description || 'Trợ lý AI chuyên trách trong hệ thống VADIRAS.'
        ),
        run_count: runCount,
        task_count: taskCount,
        success_rate: successRate,
        failure_rate: failureRate,
        provider_mode: asStr(
          m.provider_mode || m.model,
          existing?.provider_mode || 'Mặc định tổ chức'
        ),
      });
    }

    return Array.from(byRole.values());
  }, [useMock, liveMetrics.agentDirectory, liveMetrics.agents]);

  const [selectedRole, setSelectedRole] = useState<string>(useMock ? AI_AGENTS_METRICS[0].role : '');
  const selected = agents.find((a) => a.role === selectedRole) ?? agents[0] ?? null;

  const totals = useMemo(() => {
    if (useMock) {
      return {
        totalRuns: 108,
        totalTasks: 54,
        successPct: 94.4,
        failurePct: 5.6,
        successCount: 102,
        failureCount: 6,
      };
    }
    let totalRuns = 0;
    let totalTasks = 0;
    let weightedSuccess = 0;
    let weightedFailure = 0;
    for (const ag of agents) {
      totalRuns += ag.run_count;
      totalTasks += ag.task_count;
      weightedSuccess += ag.success_rate * ag.run_count;
      weightedFailure += ag.failure_rate * ag.run_count;
    }
    const successPct = totalRuns > 0 ? weightedSuccess / totalRuns : 0;
    const failurePct = totalRuns > 0 ? weightedFailure / totalRuns : 0;
    const successCount = Math.round((successPct / 100) * totalRuns);
    const failureCount = Math.max(0, totalRuns - successCount);
    return { totalRuns, totalTasks, successPct, failurePct, successCount, failureCount };
  }, [useMock, agents]);

  const costData = useMemo(() => {
    if (useMock) {
      return {
        totalCalls: COST_METRICS.total_llm_calls,
        actual: COST_METRICS.cost_by_source.ACTUAL,
        estimated: COST_METRICS.cost_by_source.ESTIMATED,
        unknown: COST_METRICS.cost_by_source.UNKNOWN,
        disclosure: COST_METRICS.cost_disclosure,
      };
    }
    const cost = asRec(liveMetrics.cost);
    const bySource = asRec(cost.cost_by_source);
    const actualRaw = asRec(bySource.ACTUAL ?? cost.ACTUAL);
    const estimatedRaw = asRec(bySource.ESTIMATED ?? cost.ESTIMATED);
    const unknownRaw = asRec(bySource.UNKNOWN ?? cost.UNKNOWN);
    return {
      totalCalls: asNum(cost.total_llm_calls ?? cost.total_calls, 0),
      actual: {
        calls: asNum(actualRaw.calls ?? actualRaw.count, 0),
        cost_usd: asNum(actualRaw.cost_usd ?? actualRaw.total_cost_usd, 0),
      },
      estimated: {
        calls: asNum(estimatedRaw.calls ?? estimatedRaw.count, 0),
        cost_usd: asNum(estimatedRaw.cost_usd ?? estimatedRaw.total_cost_usd, 0),
      },
      unknown: {
        calls: asNum(unknownRaw.calls ?? unknownRaw.count, 0),
        cost_usd: asNum(unknownRaw.cost_usd ?? unknownRaw.total_cost_usd, 0),
      },
      disclosure: asStr(
        cost.cost_disclosure,
        'Chi phí ước tính chỉ phục vụ theo dõi nội bộ, không phải hóa đơn thực tế từ nhà cung cấp.'
      )
        .replace(/`?ESTIMATED`?/g, 'ước tính')
        .replace(/`?ACTUAL`?/g, 'thực tế'),
    };
  }, [useMock, liveMetrics.cost]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-3.5">
          <LuminousAiOrb size="md" tone="violet" />
          <div>
            <h1 className="vdr-h1 text-[#20251D]">Trung tâm AI</h1>
            <p className="mt-1 text-[13px] text-[#818779]">
              Theo dõi hoạt động và hiệu suất của {agents.length} trợ lý AI chuyên trách.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="violet">Toàn thời gian · Toàn tổ chức</StatusBadge>
          <span className="vdr-technical rounded-full border border-[#E7E9E1] bg-white px-3 py-1 text-[11.5px] text-[#5F655A]">
            Giới hạn: 2 vòng · Song song ≤ 4
          </span>
        </div>
      </div>

      {/* 4 Modular KPI Cards */}
      <BentoGrid columns={4}>
        <MetricCard
          staggerIndex={0}
          accent="violet"
          label="Tổng lượt chạy AI"
          value={totals.totalRuns}
          subtitle="Toàn tổ chức"
          icon={<Sparkles className="h-[17px] w-[17px]" strokeWidth={1.75} />}
        />
        <MetricCard
          staggerIndex={1}
          accent="blue"
          label="Tổng tác vụ AI"
          value={totals.totalTasks}
          subtitle={`Phân bổ ${agents.length} vai trò`}
          icon={<Cpu className="h-[17px] w-[17px]" strokeWidth={1.75} />}
        />
        <MetricCard
          staggerIndex={2}
          accent="teal"
          label="Tỷ lệ thành công"
          value={totals.successPct}
          decimals={1}
          suffix="%"
          subtitle={`${totals.successCount}/${totals.totalRuns} lượt đạt`}
          icon={<CheckCircle2 className="h-[17px] w-[17px]" strokeWidth={1.75} />}
        />
        <MetricCard
          staggerIndex={3}
          accent="coral"
          label="Tỷ lệ thất bại"
          value={totals.failurePct}
          decimals={1}
          suffix="%"
          subtitle={`${totals.failureCount}/${totals.totalRuns} lượt lỗi`}
          icon={<TriangleAlert className="h-[17px] w-[17px]" strokeWidth={1.75} />}
        />
      </BentoGrid>

      {/* Modular Bento Split (8 : 4) */}
      <BentoGrid columns={12}>
        <DataTableCard
          className="md:col-span-6 xl:col-span-8"
          title="Hiệu suất theo 9 vai trò AI"
          icon={<Bot className="h-4 w-4" strokeWidth={1.75} />}
          accent="violet"
          action={
            <span className="rounded-md bg-[#F0F2EA] px-2.5 py-1 text-[11px] font-medium text-[#5F655A]">
              Chỉ đọc · Cập nhật tự động
            </span>
          }
        >
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-[#E7E9E1] bg-[#F7F8F4] text-[11px] font-medium uppercase tracking-wider text-[#818779]">
                <th className="px-5 py-2.5">Trợ lý AI</th>
                <th className="px-3 py-2.5">Phạm vi</th>
                <th className="px-3 py-2.5 text-right">Lượt chạy</th>
                <th className="px-3 py-2.5 text-right">Tác vụ</th>
                <th className="px-5 py-2.5 text-right">Tỷ lệ đạt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E9E1] text-[13px]">
              {agents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-[13px] text-[#818779]">
                    {isHydrating && !useMock
                      ? 'Đang tải danh sách trợ lý AI từ hệ thống...'
                      : 'Chưa có dữ liệu hoạt động trợ lý AI.'}
                  </td>
                </tr>
              ) : (
                agents.map((ag) => {
                  const isSelected = selected?.role === ag.role;
                  return (
                    <tr
                      key={ag.role}
                      onClick={() => setSelectedRole(ag.role)}
                      className={`cursor-pointer transition-colors duration-fast ${
                        isSelected ? 'bg-[#F2EFFA]/65' : 'hover:bg-[#F7F8F4]'
                      }`}
                    >
                      <td className="relative px-5 py-3">
                        {isSelected ? (
                          <span className="absolute bottom-0 left-0 top-0 w-[3px] bg-[#8B78C5]" />
                        ) : null}
                        <p className="font-medium text-[#20251D]">{ag.name_vi}</p>
                        <p className="text-[11px] text-[#818779]">{ag.scope_label}</p>
                      </td>
                      <td className="px-3 py-3 text-[#5F655A]">{ag.scope_label}</td>
                      <td className="vdr-tnum px-3 py-3 text-right text-[#20251D]">
                        {ag.run_count}
                      </td>
                      <td className="vdr-tnum px-3 py-3 text-right text-[#20251D]">
                        {ag.task_count}
                      </td>
                      <td
                        className={`vdr-tnum px-5 py-3 text-right font-semibold ${
                          ag.run_count > 0 && ag.success_rate < 80
                            ? 'text-[#A13E37]'
                            : 'text-[#266B55]'
                        }`}
                      >
                        {ag.success_rate.toFixed(1).replace('.', ',')}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </DataTableCard>

        {/* Right Column: Selected Agent Detail + AI Cost Transparency */}
        <div className="space-y-5 md:col-span-6 xl:col-span-4">
          {selected ? (
            <PanelCard
              className="vdr-panel-slide"
              title={selected.name_vi}
              subtitle={selected.scope_label}
              badge={
                <StatusBadge tone="teal" dot>
                  Hoạt động
                </StatusBadge>
              }
            >
              <p className="text-[13px] leading-relaxed text-[#5F655A]">{selected.description}</p>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[#F0F2EA] p-3">
                  <p className="text-[11px] text-[#6C7365]">Lượt chạy</p>
                  <p className="vdr-tnum mt-1 font-heading text-[20px] font-semibold text-[#20251D]">
                    {selected.run_count}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F0F2EA] p-3">
                  <p className="text-[11px] text-[#6C7365]">Tác vụ</p>
                  <p className="vdr-tnum mt-1 font-heading text-[20px] font-semibold text-[#20251D]">
                    {selected.task_count}
                  </p>
                </div>
                <div className="rounded-xl bg-[#EAF6F1] p-3">
                  <p className="text-[11px] text-[#266B55]">Tỷ lệ thành công</p>
                  <p className="vdr-tnum mt-1 font-heading text-[20px] font-semibold text-[#266B55]">
                    {selected.success_rate.toFixed(1).replace('.', ',')}%
                  </p>
                </div>
                <div className="rounded-xl bg-[#FCEEEC] p-3">
                  <p className="text-[11px] text-[#A13E37]">Tỷ lệ thất bại</p>
                  <p className="vdr-tnum mt-1 font-heading text-[20px] font-semibold text-[#A13E37]">
                    {selected.failure_rate.toFixed(1).replace('.', ',')}%
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2 border-t border-[#E7E9E1] pt-3.5 text-[12px]">
                <p className="font-semibold text-[#20251D]">Ràng buộc vận hành</p>
                <div className="flex justify-between gap-2">
                  <span className="text-[#818779]">Chế độ nhà cung cấp</span>
                  <span className="font-medium text-[#20251D]">{selected.provider_mode}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#818779]">Quyền mặc định</span>
                  <span className="font-medium text-[#20251D]">Chỉ đọc dữ liệu</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#818779]">Kiểm soát đầu ra</span>
                  <span className="font-medium text-[#20251D]">Chuẩn hóa cấu trúc an toàn</span>
                </div>
              </div>
            </PanelCard>
          ) : (
            <PanelCard title="Chi tiết trợ lý AI" subtitle="Chọn một vai trò ở bảng bên trái">
              <p className="py-8 text-center text-[13px] text-[#818779]">
                Chưa có dữ liệu vai trò AI để hiển thị chi tiết.
              </p>
            </PanelCard>
          )}

          <PanelCard
            title="Minh bạch chi phí AI"
            subtitle={`${costData.totalCalls} lượt xử lý AI`}
            icon={<Coins className="h-4 w-4" strokeWidth={1.75} />}
            accent="violet"
          >
            <div className="space-y-2 text-[12px]">
              <div className="flex items-center justify-between rounded-xl bg-[#F7F8F4] px-3 py-2">
                <span className="inline-flex items-center gap-2 font-medium text-[#20251D]">
                  <span className="h-2 w-2 rounded-full bg-[#3C9A7B]" />
                  Chi phí thực tế ({costData.actual.calls} lượt)
                </span>
                <span className="vdr-tnum font-mono font-medium text-[#20251D]">
                  ${costData.actual.cost_usd.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#F2EFFA] px-3 py-2">
                <span className="inline-flex items-center gap-2 font-medium text-[#5E4B99]">
                  <span className="h-2 w-2 rounded-full bg-[#8B78C5]" />
                  Ước tính nội bộ ({costData.estimated.calls} lượt)
                </span>
                <span className="vdr-tnum font-mono font-medium text-[#5E4B99]">
                  ${costData.estimated.cost_usd.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#F7F8F4] px-3 py-2">
                <span className="inline-flex items-center gap-2 font-medium text-[#6C7365]">
                  <span className="h-2 w-2 rounded-full bg-[#A6AD87]" />
                  Chưa xác định nguồn ({costData.unknown.calls} lượt)
                </span>
                <span className="vdr-tnum font-mono text-[#6C7365]">—</span>
              </div>
              <p className="pt-1 text-[11px] leading-[15px] text-[#818779]">
                {costData.disclosure}
              </p>
            </div>
          </PanelCard>
        </div>
      </BentoGrid>
    </div>
  );
};
