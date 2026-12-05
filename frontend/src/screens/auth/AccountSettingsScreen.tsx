import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, Mail, ShieldCheck } from 'lucide-react';
import {
  changeAccountEmail,
  changeAccountPassword,
  logoutAllPersonalDevices,
  resendEmailVerification,
} from '../../api/auth';
import { API_CONFIG, getErrorUserMessage, logoutCurrentScope } from '../../api/client';
import { PanelCard } from '../../components/bento';
import { StatusBadge } from '../../components/shell/StatusBadge';
import { useWorkspace } from '../../context/WorkspaceContext';

export const AccountSettingsScreen: React.FC = () => {
  const navigate = useNavigate();
  const { scope, user, personalEmailVerified, setPersonalEmailVerifiedState, notify } =
    useWorkspace();

  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const isVerified = scope === 'personal' ? personalEmailVerified : user.email_verified;

  const handleEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim().includes('@') || !emailPassword) return;
    setSavingEmail(true);
    try {
      if (!API_CONFIG.useMockData) {
        await changeAccountEmail({
          new_email: newEmail.trim(),
          current_password: emailPassword,
        });
      }
      // Backend resets email_verified=false on email change
      setPersonalEmailVerifiedState(false);
      setNewEmail('');
      setEmailPassword('');
      notify({
        type: 'warning',
        title: 'Đã cập nhật địa chỉ email',
        description: 'Trạng thái xác minh đã đặt lại. Vui lòng kiểm tra hộp thư để xác minh email mới.',
      });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setSavingEmail(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 12) {
      notify({ type: 'error', title: 'Mật khẩu mới bắt buộc tối thiểu 12 ký tự.' });
      return;
    }
    setSavingPassword(true);
    try {
      if (!API_CONFIG.useMockData) {
        await changeAccountPassword({
          current_password: currentPassword,
          new_password: newPassword,
        });
      } else {
        await logoutCurrentScope();
      }
      notify({
        type: 'success',
        title: 'Đã đổi mật khẩu thành công',
        description: 'Toàn bộ phiên cũ đã thu hồi. Vui lòng đăng nhập lại.',
      });
      navigate('/login', { replace: true });
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      notify({ type: 'error', title: parsed.title, description: parsed.description });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="vdr-h1 text-[#20251D]">Cài đặt tài khoản & Bảo mật</h1>
        <p className="mt-1 text-[13px] text-[#818779]">
          Quản lý email xác minh, mật khẩu và phiên đăng nhập theo chuẩn bảo mật VADIRAS FLOW.
        </p>
      </div>

      {/* Email Verification Status */}
      <PanelCard
        title="Trạng thái xác minh Email"
        icon={<ShieldCheck className="h-4 w-4" />}
        accent={isVerified ? 'teal' : 'amber'}
        badge={
          <StatusBadge tone={isVerified ? 'teal' : 'amber'} dot>
            {isVerified ? 'Đã xác minh' : 'Chưa xác minh'}
          </StatusBadge>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
          <div>
            <p className="font-medium text-[#20251D]">{user.email}</p>
            <p className="mt-0.5 text-[12px] text-[#818779]">
              Ngữ cảnh hiện hành: <span className="font-mono">{scope}</span>
            </p>
          </div>
          {!isVerified ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (!API_CONFIG.useMockData) await resendEmailVerification();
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
            </div>
          ) : null}
        </div>
      </PanelCard>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* Change Email */}
        <PanelCard
          title="Đổi địa chỉ Email"
          subtitle="Email mới sẽ cần xác minh lại trước khi mở khóa thao tác."
          icon={<Mail className="h-4 w-4" />}
          accent="blue"
        >
          <form onSubmit={handleEmailChange} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#20251D]">Email mới</label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="email-moi@domain.com"
                className="vdr-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
                Mật khẩu hiện tại
              </label>
              <input
                type="password"
                required
                value={emailPassword}
                onChange={(e) => setEmailPassword(e.target.value)}
                placeholder="••••••••••••"
                className="vdr-input"
              />
            </div>
            <button type="submit" disabled={savingEmail} className="vdr-btn-primary w-full">
              {savingEmail ? 'Đang cập nhật...' : 'Cập nhật Email'}
            </button>
          </form>
        </PanelCard>

        {/* Change Password */}
        <PanelCard
          title="Đổi mật khẩu"
          subtitle="Sau khi đổi thành công, hệ thống thu hồi mọi phiên và yêu cầu đăng nhập lại."
          icon={<KeyRound className="h-4 w-4" />}
          accent="olive"
        >
          <form onSubmit={handlePasswordChange} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
                Mật khẩu hiện tại
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••••••"
                className="vdr-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-medium text-[#20251D]">
                Mật khẩu mới (tối thiểu 12 ký tự)
              </label>
              <input
                type="password"
                required
                minLength={12}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••••••"
                className="vdr-input"
              />
            </div>
            <button type="submit" disabled={savingPassword} className="vdr-btn-primary w-full">
              {savingPassword ? 'Đang xử lý...' : 'Đổi mật khẩu & Đăng xuất'}
            </button>
          </form>
        </PanelCard>
      </div>

      {/* Session Logout Controls */}
      <PanelCard title="Quản lý phiên đăng nhập" icon={<LogOut className="h-4 w-4" />} accent="coral">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12.5px] text-[#5F655A]">
            Đăng xuất sẽ thu hồi refresh token của ngữ cảnh hiện hành ({scope}) và xóa toàn bộ bộ nhớ đệm cục bộ.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {scope === 'personal' ? (
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (!API_CONFIG.useMockData) await logoutAllPersonalDevices();
                    else await logoutCurrentScope();
                    navigate('/login', { replace: true });
                  } catch (err) {
                    const parsed = getErrorUserMessage(err);
                    notify({ type: 'error', title: parsed.title, description: parsed.description });
                  }
                }}
                className="vdr-btn-danger-outline"
              >
                Đăng xuất mọi thiết bị
              </button>
            ) : null}
            <button
              type="button"
              onClick={async () => {
                await logoutCurrentScope();
                navigate('/login', { replace: true });
              }}
              className="vdr-btn-secondary"
            >
              <LogOut className="h-3.5 w-3.5" />
              Đăng xuất phiên này
            </button>
          </div>
        </div>
      </PanelCard>
    </div>
  );
};
