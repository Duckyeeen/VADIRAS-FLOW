import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  FileText,
  GitBranch,
  Info,
  Lock,
  PlayCircle,
  Plus,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { resendEmailVerification } from '../../api/auth';
import { API_CONFIG, getErrorUserMessage } from '../../api/client';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ConfirmDialog, KpiMetricCard, LuminousAiOrb } from '../../components/motion';
import { StatusBadge } from '../../components/shell/StatusBadge';

export const PersonalWorkspaceScreen: React.FC = () => {
  const navigate = useNavigate();
  const {
    personalEmailVerified,
    verifyPersonalEmail,
    personalRequests,
    personalApprovals,
    decidePersonalApproval,
    notify,
  } = useWorkspace();

  const [memoryQuery, setMemoryQuery] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePhrase, setDeletePhrase] = useState('');

  const pendingPersonal = personalApprovals.find((a) => a.status === 'PENDING');
  const useMock = API_CONFIG.useMockData;

  return (
    <div className="space-y-5">
      {/* Real EMAIL_VERIFICATION_REQUIRED Gate Banner */}
      {!personalEmailVerified ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F0D9B5] bg-[#FCF4E6] px-4 py-3 text-[13px] text-[#20251D]">
          <div className="flex items-center gap-2.5">
            <Info className="h-4 w-4 shrink-0 text-[#9A631A]" />
            <span>
              Email chưa được xác minh — xác minh để mở khóa tạo yêu cầu, quy trình và AI cá nhân.
            </span>
          </div>
          <div className="flex items-center gap-2">
            {API_CONFIG.useMockData ? (
              <button
                type="button"
                onClick={verifyPersonalEmail}
                className="vdr-btn-secondary h-8 px-3 text-[12px]"
              >
                Xác minh ngay (Demo)
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await resendEmailVerification();
                      notify({ type: 'success', title: 'Đã gửi lại email xác minh' });
                    } catch (err) {
                      const parsed = getErrorUserMessage(err);
                      notify({ type: 'error', title: parsed.title, description: parsed.description });
                    }
                  }}
                  className="vdr-btn-secondary h-8 px-3 text-[12px]"
                >
                  Gửi lại email xác minh
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/verify-email')}
                  className="vdr-btn-primary h-8 px-3 text-[12px]"
                >
                  Nhập mã xác minh
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-3.5">
          <LuminousAiOrb size="lg" />
          <div>
            <h1 className="vdr-h1 text-[#20251D]">Xin chào, Minh Anh</h1>
            <p className="mt-1 text-[13.5px] text-[#818779]">
              Không gian AI riêng tư — dữ liệu cô lập hoàn toàn với tổ chức.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!personalEmailVerified}
            onClick={() =>
              notify({
                type: 'info',
                title: 'Xưởng quy trình cá nhân (11 bước an toàn)',
                description: 'Không bao gồm CONNECTOR_ACTION doanh nghiệp.',
              })
            }
            className="vdr-btn-secondary"
          >
            <GitBranch className="h-4 w-4 text-[#596A40]" />
            Xưởng quy trình (11 bước)
          </button>
          <button
            type="button"
            disabled={!personalEmailVerified}
            onClick={() =>
              notify({
                type: 'success',
                title: 'Mở tạo yêu cầu cá nhân mới',
                description: 'POST /api/v1/personal/requests',
              })
            }
            className="vdr-btn-primary"
          >
            <Plus className="h-4 w-4" />
            Tạo yêu cầu mới
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards (pagination.total — zero fake growth deltas) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiMetricCard
          staggerIndex={0}
          label="Yêu cầu cá nhân"
          value={useMock ? 12 : personalRequests.length}
          subtitle={useMock ? '3 đang xử lý' : 'Dữ liệu từ phiên Live'}
          icon={<FileText className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        />
        <KpiMetricCard
          staggerIndex={1}
          label="Tác vụ đang mở"
          value={useMock ? 4 : 0}
          subtitle={useMock ? '1 đến hạn hôm nay' : 'Chưa có dữ liệu tác vụ Live'}
          icon={<CheckCircle2 className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        />
        <KpiMetricCard
          staggerIndex={2}
          label="Lượt chạy gần đây"
          value={useMock ? 9 : 0}
          subtitle={useMock ? '8 hoàn thành' : 'Chưa có dữ liệu lượt chạy Live'}
          icon={<PlayCircle className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        />
        <KpiMetricCard
          staggerIndex={3}
          label="Chờ bạn xác nhận"
          value={pendingPersonal ? 1 : 0}
          tone={pendingPersonal ? 'warning' : 'default'}
          subtitle="Hành động rủi ro"
          icon={<ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />}
        />
      </div>

      {/* 62 / 38 Split */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section className="vdr-card flex flex-col justify-between p-5 sm:p-6 xl:col-span-7">
          <div>
            <h2 className="vdr-h2 text-[#20251D]">Yêu cầu & Lượt chạy gần đây</h2>
            <div className="mt-4 space-y-2.5">
              {personalRequests.length === 0 ? (
                <p className="text-[13px] text-[#818779]">
                  {useMock ? 'Chưa có yêu cầu cá nhân.' : 'Chưa có dữ liệu yêu cầu cá nhân Live.'}
                </p>
              ) : null}
              {personalRequests.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7E9E1] bg-[#FAFAF7] p-3.5"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#20251D]">{item.title}</p>
                    <p className="vdr-technical mt-0.5 text-[#818779]">{item.code}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge tone={item.status_tone}>{item.status_label}</StatusBadge>
                    <button
                      type="button"
                      disabled={!personalEmailVerified}
                      onClick={() =>
                        notify({ type: 'info', title: `${item.action_label}: ${item.code}` })
                      }
                      className="text-[12.5px] font-medium text-[#535F3D] hover:underline disabled:opacity-45"
                    >
                      {item.action_label}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 flex items-center gap-2 rounded-xl border border-[#DDE2D2] bg-[#F2F4EC] px-3.5 py-2.5 text-[12px] text-[#5A6644]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            Quy trình cá nhân hỗ trợ 11 bước an toàn (không dùng Bộ kết nối doanh nghiệp).
          </div>
        </section>

        <div className="space-y-4 xl:col-span-5">
          {/* Personal Approval Card */}
          <section className="vdr-card p-5">
            <h2 className="vdr-h2 text-[#20251D]">
              Chờ bạn xác nhận · {pendingPersonal ? 1 : 0}
            </h2>

            {!pendingPersonal ? (
              <p className="mt-3 text-[13px] text-[#818779]">
                Không có hành động rủi ro nào đang chờ xác nhận.
              </p>
            ) : (
              <div className="mt-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="vdr-technical text-[#818779]">{pendingPersonal.code}</span>
                  <StatusBadge tone="amber">{pendingPersonal.risk_label}</StatusBadge>
                </div>
                <p className="font-heading text-[15px] font-semibold text-[#20251D]">
                  {pendingPersonal.title}
                </p>
                <p className="vdr-technical inline-flex items-center gap-1.5 text-[11.5px] text-[#818779]">
                  <Lock className="h-3.5 w-3.5" />
                  {pendingPersonal.parameter_hash}
                </p>
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => decidePersonalApproval(pendingPersonal.id, 'REJECTED')}
                    className="vdr-btn-secondary"
                  >
                    Từ chối
                  </button>
                  <button
                    type="button"
                    onClick={() => decidePersonalApproval(pendingPersonal.id, 'APPROVED')}
                    className="vdr-btn-primary"
                  >
                    Xác nhận
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Private Memory Search */}
          <section className="vdr-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="vdr-h2 text-[#20251D]">Bộ nhớ riêng tư</h2>
              <span className="text-[12px] text-[#818779]">
                {useMock ? '18 mục đã lưu' : 'Chưa có dữ liệu bộ nhớ Live'}
              </span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!memoryQuery.trim()) return;
                notify({
                  type: 'info',
                  title: `Tra cứu bộ nhớ riêng: "${memoryQuery.trim()}"`,
                  description: 'GET /api/v1/personal/memory/search',
                });
              }}
              className="relative mt-3"
            >
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#818779]" />
              <input
                value={memoryQuery}
                onChange={(e) => setMemoryQuery(e.target.value)}
                placeholder="Tra cứu nhanh bộ nhớ riêng tư..."
                className="vdr-input pl-8"
              />
            </form>
          </section>
        </div>
      </div>

      {/* Privacy & Data Control Strip */}
      <section className="vdr-card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF2E6] text-[#596A40]">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[13.5px] font-semibold text-[#20251D]">
              Quyền riêng tư & Dữ liệu cá nhân
            </p>
            <p className="text-[12px] text-[#818779]">
              Dữ liệu được cô lập 100% theo PersonalWorkspace.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() =>
              notify({
                type: 'success',
                title: 'Đã khởi tạo tác vụ xuất dữ liệu JSON',
                description: 'POST /api/v1/personal/privacy/export',
              })
            }
            className="vdr-btn-secondary"
          >
            <Download className="h-4 w-4" />
            Xuất dữ liệu (JSON)
          </button>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="text-[12.5px] font-medium text-[#A83E32] hover:underline"
          >
            Yêu cầu xóa không gian (Lưu trữ 30 ngày)
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={deleteOpen}
        title="Yêu cầu xóa Personal Workspace?"
        description='Không gian sẽ chuyển sang trạng thái lưu trữ 30 ngày trước khi xóa vĩnh viễn. Tài khoản Enterprise/Customer (nếu có) không bị ảnh hưởng. Nhập chính xác "DELETE" để xác nhận.'
        confirmLabel="Xác nhận xóa"
        tone="danger"
        onCancel={() => {
          setDeleteOpen(false);
          setDeletePhrase('');
        }}
        onConfirm={() => {
          if (deletePhrase.trim() !== 'DELETE') {
            notify({ type: 'error', title: 'Vui lòng nhập chính xác chuỗi DELETE' });
            return;
          }
          notify({
            type: 'warning',
            title: 'Đã tiếp nhận yêu cầu xóa Personal Workspace (30 ngày)',
            description: 'POST /api/v1/personal/privacy/delete-request',
          });
          setDeletePhrase('');
          setDeleteOpen(false);
        }}
      >
        <input
          value={deletePhrase}
          onChange={(e) => setDeletePhrase(e.target.value)}
          placeholder='Nhập "DELETE" để xác nhận'
          className="vdr-input font-mono"
        />
      </ConfirmDialog>
    </div>
  );
};
