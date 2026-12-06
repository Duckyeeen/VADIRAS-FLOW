import React, { useMemo, useState } from 'react';
import { ArrowRight, Code2, Copy, Lock, Search } from 'lucide-react';
import { API_CONFIG } from '../../api/client';
import { useWorkspace } from '../../context/WorkspaceContext';
import { AuditActorType } from '../../types/backend';
import { Accordion, KpiMetricCard } from '../../components/motion';
import { StatusBadge } from '../../components/shell/StatusBadge';

export const AuditCenterScreen: React.FC = () => {
  const { auditLogs, setEnterpriseRoute, notify } = useWorkspace();
  const useMock = API_CONFIG.useMockData;

  const [actionFilter, setActionFilter] = useState('ALL');
  const [actorFilter, setActorFilter] = useState<'ALL' | AuditActorType>('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');
  const [reqQuery, setReqQuery] = useState('');
  const [runQuery, setRunQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(auditLogs[0]?.id ?? '');

  const filtered = useMemo(
    () =>
      auditLogs.filter((log) => {
        if (actionFilter !== 'ALL' && log.action !== actionFilter) return false;
        if (actorFilter !== 'ALL' && log.actor_type !== actorFilter) return false;
        if (outcomeFilter !== 'ALL' && log.outcome !== outcomeFilter) return false;
        if (
          reqQuery.trim() &&
          !(log.request_number ?? '').toLowerCase().includes(reqQuery.toLowerCase())
        ) {
          return false;
        }
        if (
          runQuery.trim() &&
          !(log.workflow_run_id ?? '').toLowerCase().includes(runQuery.toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [auditLogs, actionFilter, actorFilter, outcomeFilter, reqQuery, runQuery]
  );

  const selected = filtered.find((l) => l.id === selectedId) ?? filtered[0] ?? null;

  const copy = (val: string, label: string) => {
    navigator.clipboard?.writeText(val).catch(() => undefined);
    notify({ type: 'info', title: `Đã sao chép ${label}` });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="vdr-h1 text-[#20251D]">Trung tâm kiểm toán</h1>
            <StatusBadge tone="neutral">
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3 w-3" />
                Chỉ đọc · Append-only
              </span>
            </StatusBadge>
          </div>
          <p className="mt-1 text-[13.5px] text-[#818779]">
            Tra cứu nhật ký bất biến, bằng chứng xác minh và sự kiện bảo mật.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setEnterpriseRoute('approvals')}
          className="vdr-btn-secondary"
        >
          Hàng đợi phê duyệt
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* 3 Compliance KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiMetricCard
          staggerIndex={0}
          label="Chờ phê duyệt bảo mật"
          value={useMock ? 2 : 0}
          subtitle={useMock ? 'Cần vai trò Kiểm toán bảo mật' : 'Chưa có dữ liệu kiểm toán Live'}
        />
        <KpiMetricCard
          staggerIndex={1}
          label="Tỷ lệ lỗi xác minh"
          value={useMock ? 5.9 : 0}
          decimals={1}
          suffix="%"
          tone="danger"
          subtitle={useMock ? '2/34 lượt kiểm chứng' : 'Chưa có dữ liệu kiểm chứng Live'}
        />
        <KpiMetricCard
          staggerIndex={2}
          label="SLA quá hạn"
          value={useMock ? 3 : 0}
          tone="positive"
          subtitle={useMock ? 'Yêu cầu vượt hạn cam kết' : 'Chưa có dữ liệu SLA Live'}
        />
      </div>

      {/* 5 Exact Backend /audit-logs Filters */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        <select
          aria-label="Lọc hành động"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="vdr-input"
        >
          <option value="ALL">Tất cả hành động</option>
          <option value="approval:decided">approval:decided</option>
          <option value="verification:completed">verification:completed</option>
          <option value="request:pii_redacted">request:pii_redacted</option>
          <option value="github:update_issue">github:update_issue</option>
        </select>

        <select
          aria-label="Lọc tác nhân"
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value as 'ALL' | AuditActorType)}
          className="vdr-input"
        >
          <option value="ALL">Tất cả tác nhân</option>
          <option value="USER">USER</option>
          <option value="AGENT">AGENT</option>
          <option value="SYSTEM">SYSTEM</option>
          <option value="CONNECTOR">CONNECTOR</option>
        </select>

        <select
          aria-label="Lọc kết quả"
          value={outcomeFilter}
          onChange={(e) => setOutcomeFilter(e.target.value)}
          className="vdr-input"
        >
          <option value="ALL">Kết quả</option>
          <option value="SUCCESS">Thành công</option>
          <option value="VERIFIED">Đã xác minh</option>
          <option value="DENIED_SOD">Từ chối · SoD</option>
          <option value="FLAGGED">Đã gắn cờ</option>
        </select>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#818779]" />
          <input
            value={reqQuery}
            onChange={(e) => setReqQuery(e.target.value)}
            placeholder="Lọc mã REQ-..."
            className="vdr-input pl-8"
          />
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#818779]" />
          <input
            value={runQuery}
            onChange={(e) => setRunQuery(e.target.value)}
            placeholder="Lọc mã RUN-..."
            className="vdr-input pl-8"
          />
        </div>
      </div>

      {/* 64 / 36 Split */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section className="vdr-card overflow-hidden xl:col-span-8">
          <div className="flex items-center justify-between px-5 py-3.5">
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-[#20251D]">
              Nhật ký kiểm toán bất biến
            </span>
            <span className="text-[11.5px] text-[#818779]">Append-only · Immutable</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-y border-[#E7E9E1] bg-[#FAFAF7] text-[11.5px] font-medium text-[#818779]">
                  <th className="px-5 py-2.5">Thời gian</th>
                  <th className="px-3 py-2.5">Tác nhân</th>
                  <th className="px-3 py-2.5">Hành động</th>
                  <th className="px-3 py-2.5">Tài nguyên</th>
                  <th className="px-5 py-2.5 text-right">Kết quả</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E9E1] text-[13px]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-[#818779]">
                      {useMock ? 'Không có bản ghi kiểm toán khớp bộ lọc.' : 'Chưa có dữ liệu kiểm toán Live.'}
                    </td>
                  </tr>
                ) : filtered.map((log) => {
                  const isSelected = selected?.id === log.id;
                  const tone =
                    log.outcome === 'DENIED_SOD' || log.outcome === 'FAILED'
                      ? 'coral'
                      : log.outcome === 'FLAGGED'
                      ? 'amber'
                      : 'olive';
                  return (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedId(log.id)}
                      className={`cursor-pointer transition-colors duration-fast ${
                        isSelected ? 'bg-[#F2F4EC]' : 'hover:bg-[#F5F6F2]'
                      }`}
                    >
                      <td className="vdr-technical relative px-5 py-3.5 text-[#20251D]">
                        {isSelected ? (
                          <span className="absolute bottom-0 left-0 top-0 w-[3px] bg-[#65734B]" />
                        ) : null}
                        {log.occurred_at}
                      </td>
                      <td className="vdr-technical px-3 py-3.5 text-[#5F655A]">
                        {log.actor_type} · {log.actor_id}
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="font-medium text-[#20251D]">{log.action_label}</p>
                        <p className="vdr-technical text-[11px] text-[#818779]">{log.action}</p>
                      </td>
                      <td className="vdr-technical px-3 py-3.5 text-[#20251D]">
                        {log.resource_ref}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <StatusBadge tone={tone}>{log.outcome_label}</StatusBadge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-[#E7E9E1] px-5 py-3 text-[12px] text-[#818779]">
            {useMock
              ? `Hiển thị ${filtered.length > 0 ? 1 : 0}–${filtered.length} trên 1.284 bản ghi`
              : `Hiển thị ${filtered.length} trên ${auditLogs.length} bản ghi Live`}
          </div>
        </section>

        {/* Right Audit Record Detail */}
        <section className="vdr-card vdr-panel-slide p-5 xl:col-span-4">
          {!selected ? null : (
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="vdr-technical text-[#818779]">{selected.action}</span>
                  <StatusBadge
                    tone={
                      selected.outcome === 'DENIED_SOD'
                        ? 'coral'
                        : selected.outcome === 'FLAGGED'
                        ? 'amber'
                        : 'olive'
                    }
                  >
                    {selected.outcome_label}
                  </StatusBadge>
                </div>
                <p className="vdr-technical mt-1 text-[11.5px] text-[#818779]">
                  {selected.occurred_at} · {selected.occurred_date}
                </p>
                <h2 className="mt-2 font-heading text-[17px] font-semibold text-[#20251D]">
                  {selected.action_label}
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-3 text-[12px]">
                <div>
                  <p className="text-[#818779]">Tác nhân</p>
                  <p className="vdr-technical mt-0.5 text-[#20251D]">
                    {selected.actor_type} · {selected.actor_id}
                  </p>
                </div>
                <div>
                  <p className="text-[#818779]">Quyết định chính sách</p>
                  <p className="vdr-technical mt-0.5 text-[#20251D]">
                    {selected.policy_decision} · {selected.policy_version}
                  </p>
                </div>
                <div>
                  <p className="text-[#818779]">Tài nguyên liên kết</p>
                  <p className="vdr-technical mt-0.5 text-[#20251D]">{selected.resource_ref}</p>
                </div>
                <div>
                  <p className="text-[#818779]">Mã tương quan</p>
                  <div className="mt-0.5 inline-flex items-center gap-1">
                    <span className="vdr-technical text-[#20251D]">{selected.correlation_id}</span>
                    <button
                      type="button"
                      aria-label="Sao chép Correlation ID"
                      onClick={() => copy(selected.correlation_id, 'Correlation ID')}
                      className="rounded p-0.5 text-[#818779] hover:bg-[#F0F2EA] hover:text-[#20251D]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {selected.parameter_hash ? (
                <div className="rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] px-3.5 py-2.5">
                  <p className="text-[11.5px] font-medium text-[#20251D]">
                    Trạng thái toàn vẹn bản ghi
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-[#2F7D63]">
                    Đã được niêm phong chống chỉnh sửa
                  </p>
                </div>
              ) : null}

              <Accordion
                title="Chi tiết sự kiện bổ sung"
                leading={<Code2 className="h-4 w-4 text-[#596A40]" />}
              >
                {Object.keys(selected.safe_metadata || {}).length > 0 ? (
                  <div className="divide-y divide-[#E7E9E1] rounded-lg border border-[#E7E9E1] bg-white">
                    {Object.entries(selected.safe_metadata).map(([k, v]) => (
                      <div key={k} className="flex items-start justify-between gap-3 px-3 py-2 text-[12px]">
                        <span className="text-[#818779]">{k.replace(/_/g, ' ')}</span>
                        <span className="text-right font-medium text-[#20251D]">
                          {typeof v === 'object' ? 'Đã ghi nhận' : String(v)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12px] text-[#818779]">Không có thông tin bổ sung.</p>
                )}
              </Accordion>

              <button
                type="button"
                onClick={() => setEnterpriseRoute('run-detail')}
                className="vdr-btn-secondary w-full"
              >
                Xem bằng chứng xác minh
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
