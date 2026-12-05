import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  History,
  Lock,
  MoreHorizontal,
  Play,
  Plus,
  Search,
  Workflow,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { RequestType, WorkflowDefinitionItem } from '../../types/backend';
import { BentoGrid, DataTableCard, PanelCard } from '../../components/bento';
import { ConfirmDialog } from '../../components/motion';
import { StatusBadge } from '../../components/shell/StatusBadge';

const TYPE_LABEL: Record<RequestType, string> = {
  INCIDENT: 'Sự cố',
  CHANGE: 'Thay đổi',
  SERVICE_REQUEST: 'Dịch vụ',
  ONBOARDING: 'Tiếp nhận mới',
  INTERNAL_TASK: 'Nội bộ',
};

export const WorkflowListScreen: React.FC = () => {
  const {
    workflows,
    requests,
    setEnterpriseRoute,
    publishWorkflowVersion,
    startWorkflowRun,
    hasPermission,
    notify,
  } = useWorkspace();

  const [typeFilter, setTypeFilter] = useState<'ALL' | RequestType>('ALL');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(workflows[0]?.id ?? '');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [runTarget, setRunTarget] = useState<WorkflowDefinitionItem | null>(null);
  const [runRequestId, setRunRequestId] = useState<string>(requests[0]?.id ?? '');
  const [runTriggerNote, setRunTriggerNote] = useState('');
  const [publishTarget, setPublishTarget] = useState<{
    wf: WorkflowDefinitionItem;
    versionId: string;
    versionNumber: number;
  } | null>(null);

  const canManage = hasPermission('workflows:manage');

  const filtered = useMemo(
    () =>
      workflows.filter((wf) => {
        if (typeFilter !== 'ALL' && wf.request_type !== typeFilter) return false;
        if (
          search.trim() &&
          !wf.name.toLowerCase().includes(search.toLowerCase()) &&
          !wf.code.toLowerCase().includes(search.toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [workflows, typeFilter, search]
  );

  const selected = filtered.find((w) => w.id === selectedId) ?? filtered[0] ?? null;

  const copyHash = (hash: string) => {
    navigator.clipboard?.writeText(hash).catch(() => undefined);
    notify({ type: 'info', title: 'Đã sao chép mã băm SHA-256' });
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="vdr-h1 text-[#20251D]">Quy trình tự động hóa</h1>
          <p className="mt-1 text-[13px] text-[#818779]">
            Quản lý quy trình, phiên bản và lượt chạy.
          </p>
        </div>

        {canManage ? (
          <button
            type="button"
            onClick={() => setEnterpriseRoute('builder')}
            className="vdr-btn-primary"
          >
            <Plus className="h-4 w-4" />
            Tạo quy trình mới
          </button>
        ) : null}
      </div>

      {/* Modular 2-Panel Layout (8 : 4) — No extra stat cards or charts */}
      <BentoGrid columns={12}>
        <DataTableCard
          className="overflow-visible md:col-span-6 xl:col-span-8"
          title="Danh sách quy trình"
          icon={<Workflow className="h-4 w-4" strokeWidth={1.75} />}
          accent="blue"
          badge={<StatusBadge tone="neutral">{filtered.length} quy trình</StatusBadge>}
          toolbar={
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'ALL' as const, label: `Tất cả (${workflows.length})` },
                  { id: 'INCIDENT' as const, label: 'Sự cố' },
                  { id: 'CHANGE' as const, label: 'Thay đổi' },
                  { id: 'SERVICE_REQUEST' as const, label: 'Dịch vụ' },
                  { id: 'ONBOARDING' as const, label: 'Tiếp nhận mới' },
                  { id: 'INTERNAL_TASK' as const, label: 'Nội bộ' },
                ].map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setTypeFilter(pill.id)}
                    className={`vdr-focus-ring h-8 rounded-lg border px-3 text-[12px] font-medium transition-colors duration-fast ${
                      typeFilter === pill.id
                        ? 'border-[#65734B] bg-[#65734B] text-white'
                        : 'border-[#E7E9E1] bg-white text-[#20251D] hover:bg-[#F5F6F2]'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-60">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#818779]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm tên hoặc mã quy trình..."
                  className="vdr-input h-8 pl-8 text-[12.5px]"
                />
              </div>
            </div>
          }
          footer={
            <span className="text-[12px] text-[#818779]">
              Hiển thị 1–{filtered.length} trên {workflows.length} quy trình
            </span>
          }
        >
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-[#E7E9E1] bg-[#F7F8F4] text-[11px] font-medium uppercase tracking-wider text-[#818779]">
                <th className="w-[42%] px-5 py-3">Tên quy trình</th>
                <th className="px-3 py-3">Loại yêu cầu</th>
                <th className="px-3 py-3">Phiên bản</th>
                <th className="px-3 py-3">Cập nhật</th>
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E9E1] text-[13px]">
              {filtered.map((wf) => {
                const latest = wf.versions[0];
                const published = wf.versions.find((v) => v.status === 'PUBLISHED');
                const isSelected = selected?.id === wf.id;

                return (
                  <tr
                    key={wf.id}
                    onClick={() => setSelectedId(wf.id)}
                    className={`cursor-pointer transition-colors duration-fast ${
                      isSelected ? 'bg-[#F0F2EA]' : 'hover:bg-[#F7F8F4]'
                    }`}
                  >
                    <td className="relative px-5 py-3.5">
                      {isSelected ? (
                        <span className="absolute bottom-0 left-0 top-0 w-[3px] bg-[#65734B]" />
                      ) : null}
                      <p
                        className="line-clamp-2 font-medium text-[#20251D]"
                        title={wf.name}
                      >
                        {wf.name}
                      </p>
                      <p className="vdr-technical mt-0.5 text-[#818779]">{wf.code}</p>
                    </td>
                    <td className="px-3 py-3.5 text-[#20251D]">
                      {TYPE_LABEL[wf.request_type]}
                    </td>
                    <td className="px-3 py-3.5">
                      <StatusBadge
                        dot
                        tone={
                          latest.status === 'PUBLISHED'
                            ? 'teal'
                            : latest.status === 'DRAFT'
                            ? 'amber'
                            : 'blue'
                        }
                      >
                        v{latest.version_number} ·{' '}
                        {latest.status === 'PUBLISHED'
                          ? 'Đã ban hành'
                          : latest.status === 'DRAFT'
                          ? 'Bản nháp'
                          : 'Hợp lệ'}
                      </StatusBadge>
                    </td>
                    <td className="vdr-tnum whitespace-nowrap px-3 py-3.5 text-[12.5px] text-[#5F655A]">
                      {wf.updated_at}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="relative inline-flex items-center justify-end gap-1.5">
                        {published ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRunRequestId(requests[0]?.id ?? '');
                              setRunTarget(wf);
                            }}
                            className="vdr-focus-ring inline-flex h-8 items-center gap-1 rounded-lg border border-[#D3DEC2] bg-[#EEF2E6] px-2.5 text-[12px] font-medium text-[#44522D] transition-colors duration-fast hover:bg-[#E2EAD4]"
                          >
                            <Play className="h-3 w-3" />
                            Chạy v{published.version_number}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEnterpriseRoute('builder');
                            }}
                            className="vdr-btn-secondary h-8 px-2.5 text-[12px]"
                          >
                            Mở Studio
                          </button>
                        )}

                        <button
                          type="button"
                          aria-label="Thao tác khác"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuOpenId((cur) => (cur === wf.id ? null : wf.id));
                          }}
                          className="vdr-focus-ring flex h-8 w-8 items-center justify-center rounded-lg text-[#818779] transition-colors duration-fast hover:bg-[#E7E9E1]/70 hover:text-[#20251D]"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>

                        {menuOpenId === wf.id ? (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="vdr-popover-enter absolute right-0 top-9 z-20 w-44 rounded-xl border border-[#E7E9E1] bg-white p-1.5 text-left shadow-popover"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setMenuOpenId(null);
                                setEnterpriseRoute('builder');
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[12.5px] text-[#20251D] hover:bg-[#F5F6F2]"
                            >
                              Mở Studio
                              <ArrowUpRight className="h-3.5 w-3.5 text-[#818779]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenuOpenId(null);
                                setSelectedId(wf.id);
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[12.5px] text-[#20251D] hover:bg-[#F5F6F2]"
                            >
                              Xem lịch sử phiên bản
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </DataTableCard>

        {/* Right Version Detail Panel */}
        <PanelCard
          className="vdr-panel-slide md:col-span-6 xl:col-span-4"
          title="Chi tiết phiên bản"
          subtitle={selected ? `${selected.code} · ${selected.domain_pack}` : undefined}
          icon={<History className="h-4 w-4" strokeWidth={1.75} />}
          accent="olive"
          action={
            selected ? (
              <button
                type="button"
                onClick={() => setEnterpriseRoute('builder')}
                className="inline-flex shrink-0 items-center gap-1 text-[12px] font-medium text-[#535F3D] hover:underline"
              >
                Mở Studio
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            ) : null
          }
        >
          {!selected ? (
            <p className="py-8 text-center text-[13px] text-[#818779]">
              Chọn một quy trình để xem lịch sử phiên bản.
            </p>
          ) : (
            <div className="space-y-4">
              <p className="font-heading text-[14.5px] font-semibold leading-snug text-[#20251D]">
                {selected.name}
              </p>

              <div className="space-y-3.5 border-t border-[#E7E9E1] pt-3.5">
                {selected.versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[13px] font-semibold text-[#20251D]">
                          v{ver.version_number}
                        </span>
                        <StatusBadge
                          tone={ver.status === 'PUBLISHED' ? 'teal' : 'amber'}
                        >
                          {ver.status === 'PUBLISHED' ? (
                            <span className="inline-flex items-center gap-1">
                              <Lock className="h-3 w-3" />
                              Đã ban hành
                            </span>
                          ) : (
                            'Bản nháp'
                          )}
                        </StatusBadge>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#266B55]">
                        <Check className="h-3.5 w-3.5" />
                        {ver.validation_score}
                      </span>
                    </div>

                    <p className="mt-2 text-[12px] text-[#818779]">
                      {ver.status === 'PUBLISHED'
                        ? `Ban hành: ${ver.published_at}`
                        : `Cập nhật: ${ver.updated_at} · Chưa ban hành`}
                    </p>

                    {ver.content_hash ? (
                      <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[#E7E9E1] bg-white px-2.5 py-1.5">
                        <span className="vdr-technical truncate text-[#5F655A]">
                          SHA-256: {ver.content_hash}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyHash(ver.content_hash!)}
                          aria-label="Sao chép SHA-256"
                          className="vdr-focus-ring rounded p-1 text-[#818779] hover:bg-[#F0F2EA] hover:text-[#20251D]"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {ver.status === 'PUBLISHED' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setEnterpriseRoute('builder')}
                            className="vdr-btn-secondary h-8 px-3 text-[12px]"
                          >
                            Tạo bản mới
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRunRequestId(requests[0]?.id ?? '');
                              setRunTarget(selected);
                            }}
                            className="vdr-focus-ring inline-flex h-8 items-center justify-center gap-1 rounded-[10px] border border-[#D3DEC2] bg-[#EEF2E6] px-3 text-[12px] font-medium text-[#44522D] hover:bg-[#E2EAD4]"
                          >
                            <Play className="h-3 w-3" />
                            Chạy v{ver.version_number}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setEnterpriseRoute('builder')}
                            className="vdr-btn-secondary h-8 px-3 text-[12px]"
                          >
                            Chỉnh sửa
                          </button>
                          <button
                            type="button"
                            disabled={!canManage}
                            onClick={() =>
                              setPublishTarget({
                                wf: selected,
                                versionId: ver.id,
                                versionNumber: ver.version_number,
                              })
                            }
                            className="vdr-btn-primary h-8 px-3 text-[12px]"
                          >
                            Ban hành
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-[#C7E6DA] bg-[#EAF6F1] px-3.5 py-2.5 text-[12px] text-[#266B55]">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                Phiên bản đã ban hành được khóa bất biến bằng SHA-256.
              </div>
            </div>
          )}
        </PanelCard>
      </BentoGrid>

      <ConfirmDialog
        open={Boolean(runTarget)}
        title={runTarget ? `Khởi chạy ${runTarget.code}` : ''}
        description="Chọn yêu cầu nghiệp vụ (request_id) để gửi lệnh khởi chạy kèm Idempotency-Key."
        confirmLabel="Khởi chạy ngay"
        onCancel={() => setRunTarget(null)}
        onConfirm={() => {
          if (!runTarget) return;
          startWorkflowRun(runTarget, {
            requestId: runRequestId || undefined,
            triggerInput: runTriggerNote.trim() ? { note: runTriggerNote.trim() } : {},
          });
          setRunTriggerNote('');
          setRunTarget(null);
        }}
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
              Yêu cầu liên kết (request_id) *
            </label>
            <select
              value={runRequestId}
              onChange={(e) => setRunRequestId(e.target.value)}
              className="vdr-input"
            >
              {requests.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.request_number} — {r.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
              Ghi chú đầu vào (trigger_input · tùy chọn)
            </label>
            <input
              value={runTriggerNote}
              onChange={(e) => setRunTriggerNote(e.target.value)}
              placeholder="Ví dụ: Khởi chạy theo yêu cầu thay đổi khẩn..."
              className="vdr-input"
            />
          </div>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(publishTarget)}
        title={
          publishTarget
            ? `Ban hành ${publishTarget.wf.code} (v${publishTarget.versionNumber})?`
            : ''
        }
        description="Phiên bản sau khi ban hành sẽ được khóa bất biến bằng mã băm SHA-256 và sẵn sàng cho Temporal thực thi."
        confirmLabel="Xác nhận ban hành"
        onCancel={() => setPublishTarget(null)}
        onConfirm={() => {
          if (!publishTarget) return;
          publishWorkflowVersion(publishTarget.wf.id, publishTarget.versionId);
          setPublishTarget(null);
        }}
      />
    </div>
  );
};
