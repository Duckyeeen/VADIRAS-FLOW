import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Search, Terminal } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { HumanTaskStatus, PRIORITY_SHORT_LABEL } from '../../types/backend';
import { Accordion, ConfirmDialog } from '../../components/motion';
import { StatusBadge } from '../../components/shell/StatusBadge';

export const TasksScreen: React.FC = () => {
  const {
    tasks,
    claimTask,
    completeTask,
    blockTask,
    openRunDetail,
    setEnterpriseRoute,
    hasPermission,
  } = useWorkspace();

  const [statusFilter, setStatusFilter] = useState<'ALL' | HumanTaskStatus>('ALL');
  const [reqQuery, setReqQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(tasks[0]?.id ?? '');
  const [completionNote, setCompletionNote] = useState('');
  const [evidenceRef, setEvidenceRef] = useState('');
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [blockReason, setBlockReason] = useState('');

  const filtered = useMemo(
    () =>
      tasks.filter((t) => {
        if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
        if (
          reqQuery.trim() &&
          !t.request_number.toLowerCase().includes(reqQuery.toLowerCase()) &&
          !t.title.toLowerCase().includes(reqQuery.toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [tasks, statusFilter, reqQuery]
  );

  const selected = filtered.find((t) => t.id === selectedId) ?? filtered[0] ?? null;
  const canManage = hasPermission('tasks:manage');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="vdr-h1 text-[#20251D]">Hàng đợi đầu việc</h1>
        <p className="mt-1 text-[13.5px] text-[#818779]">
          Nhận xử lý, nộp bằng chứng hoàn thành và báo vướng mắc theo SLA.
        </p>
      </div>

      {/* Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'ALL' as const, label: `Tất cả (${tasks.length})` },
            { id: 'OPEN' as const, label: `Đang mở (${tasks.filter((t) => t.status === 'OPEN').length})` },
            { id: 'CLAIMED' as const, label: `Đang xử lý (${tasks.filter((t) => t.status === 'CLAIMED').length})` },
            { id: 'BLOCKED' as const, label: `Bị vướng (${tasks.filter((t) => t.status === 'BLOCKED').length})` },
            { id: 'COMPLETED' as const, label: `Hoàn tất (${tasks.filter((t) => t.status === 'COMPLETED').length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`vdr-focus-ring h-9 rounded-[10px] border px-3.5 text-[12.5px] font-medium transition-colors duration-fast ${
                statusFilter === tab.id
                  ? 'border-[#65734B] bg-[#65734B] text-white'
                  : 'border-[#E7E9E1] bg-white text-[#20251D] hover:bg-[#F5F6F2]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#818779]" />
          <input
            value={reqQuery}
            onChange={(e) => setReqQuery(e.target.value)}
            placeholder="Lọc mã yêu cầu..."
            className="vdr-input pl-8"
          />
        </div>
      </div>

      {/* 36 / 64 Master-Detail */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left List (36% -> 4.5 cols ~ 5/12 on lg) */}
        <div className="space-y-3 lg:col-span-5 xl:col-span-4">
          {filtered.map((task) => {
            const isSelected = selected?.id === task.id;
            return (
              <div
                key={task.id}
                onClick={() => setSelectedId(task.id)}
                className={`vdr-tactile-lift cursor-pointer rounded-2xl border bg-white/90 p-4 backdrop-blur-sm ${
                  isSelected
                    ? 'border-[#65734B] ring-1 ring-[#65734B]/20'
                    : 'border-white/90 hover:border-[#D3DEC2]'
                }`}
                style={{
                  boxShadow: isSelected
                    ? 'var(--vdr-shadow-glass-hover)'
                    : 'var(--vdr-shadow-glass-card)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="vdr-technical text-[#818779]">{task.code}</span>
                    <StatusBadge tone={task.priority === 'P1_CRITICAL' ? 'coral' : 'amber'}>
                      {PRIORITY_SHORT_LABEL[task.priority]}
                    </StatusBadge>
                  </div>
                  <span
                    className={`vdr-tnum text-[12px] font-medium ${
                      task.sla_breached ? 'text-[#A83E32]' : 'text-[#818779]'
                    }`}
                  >
                    {task.sla_remaining}
                  </span>
                </div>

                <p className="mt-2 font-heading text-[14.5px] font-semibold text-[#20251D]">
                  {task.title}
                </p>

                <div className="mt-2 flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-[#818779]">
                    <span className="vdr-technical">{task.request_number}</span> ·{' '}
                    <span
                      className={
                        task.status === 'BLOCKED' ? 'font-medium text-[#A83E32]' : ''
                      }
                    >
                      {task.status === 'OPEN'
                        ? 'Đang mở'
                        : task.status === 'CLAIMED'
                        ? 'Đang xử lý'
                        : task.status === 'BLOCKED'
                        ? 'Bị vướng mắc'
                        : 'Hoàn tất'}
                    </span>
                  </span>

                  {task.status === 'OPEN' && canManage ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        claimTask(task.id);
                      }}
                      className="text-[12px] font-medium text-[#535F3D] hover:underline"
                    >
                      Nhận việc
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Detail Panel with Sticky Action Bar */}
        <section className="vdr-card flex min-h-[540px] flex-col overflow-hidden lg:col-span-7 xl:col-span-8">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center p-8 text-[13px] text-[#818779]">
              Không có đầu việc nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                {/* Tier 1 */}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="vdr-technical text-[#818779]">{selected.code}</span>
                      <StatusBadge
                        tone={
                          selected.status === 'COMPLETED'
                            ? 'olive'
                            : selected.status === 'BLOCKED'
                            ? 'coral'
                            : 'amber'
                        }
                      >
                        {selected.status === 'OPEN'
                          ? 'Đang mở'
                          : selected.status === 'CLAIMED'
                          ? 'Đang xử lý'
                          : selected.status === 'BLOCKED'
                          ? 'Bị vướng mắc'
                          : 'Hoàn tất'}
                      </StatusBadge>
                      <StatusBadge tone={selected.priority === 'P1_CRITICAL' ? 'coral' : 'amber'}>
                        {PRIORITY_SHORT_LABEL[selected.priority]}
                      </StatusBadge>
                    </div>
                    <span className="vdr-tnum text-[12.5px] text-[#818779]">
                      {selected.sla_remaining}
                    </span>
                  </div>

                  <h2 className="mt-2.5 font-heading text-[22px] font-semibold text-[#20251D]">
                    {selected.title}
                  </h2>

                  <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] p-4 sm:grid-cols-3">
                    <div>
                      <p className="text-[11.5px] text-[#818779]">Phòng ban</p>
                      <p className="mt-0.5 text-[13.5px] font-medium text-[#20251D]">
                        {selected.department_name}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11.5px] text-[#818779]">Yêu cầu gốc</p>
                      <button
                        type="button"
                        onClick={() => setEnterpriseRoute('requests')}
                        className="vdr-technical mt-0.5 inline-flex items-center gap-1 font-medium text-[#535F3D] hover:underline"
                      >
                        {selected.request_number}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div>
                      <p className="text-[11.5px] text-[#818779]">Lượt thực thi</p>
                      <button
                        type="button"
                        onClick={() => openRunDetail(selected.workflow_run_id)}
                        className="vdr-technical mt-0.5 inline-flex items-center gap-1 font-medium text-[#535F3D] hover:underline"
                      >
                        {selected.workflow_run_id}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Tier 2: Instructions + Collapsed Technical Accordion */}
                <div className="space-y-3">
                  <h3 className="vdr-h3 text-[#20251D]">Hướng dẫn thực hiện</h3>
                  <ol className="space-y-2.5 rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] p-4 text-[13.5px] text-[#20251D]">
                    {selected.instructions.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="vdr-tnum mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EEF2E6] text-[11px] font-semibold text-[#44522D]">
                          {idx + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>

                  <Accordion
                    title="Thông tin kỹ thuật đầu việc"
                    subtitle={`node: ${selected.node_id ?? '—'} · SLA 4 giờ`}
                    leading={<Terminal className="h-4 w-4 text-[#596A40]" />}
                  >
                    <div className="grid grid-cols-2 gap-3 text-[12px]">
                      <div>
                        <p className="text-[#818779]">Node ID</p>
                        <p className="vdr-technical mt-0.5 text-[#20251D]">
                          {selected.node_id ?? '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#818779]">Workflow Run</p>
                        <p className="vdr-technical mt-0.5 text-[#20251D]">
                          {selected.workflow_run_id}
                        </p>
                      </div>
                    </div>
                  </Accordion>
                </div>
              </div>

              {/* Tier 3: Sticky Action Bar */}
              {canManage && selected.status !== 'COMPLETED' ? (
                <div className="border-t border-[#E7E9E1] bg-white px-6 py-4">
                  <div className="space-y-2.5">
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
                        Ghi chú kết quả hoàn tất (bắt buộc)
                      </label>
                      <textarea
                        rows={2}
                        value={completionNote}
                        onChange={(e) => setCompletionNote(e.target.value)}
                        placeholder="Tóm tắt kết quả xử lý và nguyên nhân đã khắc phục..."
                        className="w-full rounded-[10px] border border-[#E7E9E1] bg-[#F8F9F5] p-2.5 text-[13px] text-[#20251D] placeholder:text-[#818779] focus:border-[#65734B] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
                        Liên kết bằng chứng (tùy chọn)
                      </label>
                      <input
                        value={evidenceRef}
                        onChange={(e) => setEvidenceRef(e.target.value)}
                        placeholder="https://logs.vadiras.local/gateway/502-report"
                        className="vdr-input font-mono text-[12px]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[12px] text-[#818779]">
                        Ghi nhận vào lịch sử thực thi quy trình
                      </span>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setBlockModalOpen(true)}
                          className="vdr-btn-danger-outline"
                        >
                          Báo vướng mắc
                        </button>
                        <button
                          type="button"
                          disabled={completionNote.trim().length < 3}
                          onClick={() => {
                            completeTask(
                              selected.id,
                              completionNote.trim(),
                              evidenceRef.trim() ? { evidence_url: evidenceRef.trim() } : {}
                            );
                            setCompletionNote('');
                            setEvidenceRef('');
                          }}
                          className="vdr-btn-primary"
                        >
                          Hoàn tất đầu việc
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={blockModalOpen}
        title="Báo vướng mắc đầu việc"
        description="Ghi nhận lý do vướng mắc (BLOCKED) để trưởng phòng ban và hệ thống điều phối xử lý."
        confirmLabel="Xác nhận báo vướng"
        tone="danger"
        onCancel={() => setBlockModalOpen(false)}
        onConfirm={() => {
          if (!selected || blockReason.trim().length < 3) return;
          blockTask(selected.id, blockReason.trim());
          setBlockReason('');
          setBlockModalOpen(false);
        }}
      >
        <textarea
          rows={3}
          value={blockReason}
          onChange={(e) => setBlockReason(e.target.value)}
          placeholder="Nhập lý do vướng mắc (bắt buộc)..."
          className="w-full rounded-[10px] border border-[#E7E9E1] bg-white p-3 text-[13px] text-[#20251D] focus:border-[#65734B] focus:outline-none"
        />
      </ConfirmDialog>
    </div>
  );
};
