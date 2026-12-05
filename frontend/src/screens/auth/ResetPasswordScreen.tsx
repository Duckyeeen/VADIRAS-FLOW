import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound } from 'lucide-react';
import { confirmPasswordReset, requestPasswordReset } from '../../api/auth';
import { API_CONFIG, getErrorUserMessage } from '../../api/client';

export const ResetPasswordScreen: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    const urlToken = searchParams.get('token');
    if (urlToken) {
      setToken(urlToken);
      setStep('confirm');
      window.history.replaceState({}, '', '/reset-password');
    }
  }, [searchParams]);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim().includes('@')) {
      setErrorMsg('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    setLoading(true);
    try {
      if (!API_CONFIG.useMockData) {
        await requestPasswordReset(email);
      }
      // Strict Anti-Enumeration neutral message
      setInfoMsg(
        'Nếu địa chỉ email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi tới hộp thư của bạn.'
      );
      setStep('confirm');
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      setErrorMsg(parsed.description ? `${parsed.title} — ${parsed.description}` : parsed.title);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (token.trim().length < 12) {
      setErrorMsg('Vui lòng nhập mã đặt lại mật khẩu hợp lệ.');
      return;
    }
    if (newPassword.length < 12) {
      setErrorMsg('Mật khẩu mới bắt buộc tối thiểu 12 ký tự.');
      return;
    }
    setLoading(true);
    try {
      if (!API_CONFIG.useMockData) {
        await confirmPasswordReset({ token, new_password: newPassword });
      }
      navigate('/login');
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      setErrorMsg(parsed.description ? `${parsed.title} — ${parsed.description}` : parsed.title);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#F5F6F2] px-4 py-10">
      <div className="w-full max-w-[460px] rounded-2xl border border-[#E7E9E1] bg-white p-6 shadow-card sm:p-7">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF2E6] text-[#65734B]">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-heading text-[20px] font-semibold text-[#20251D]">
              Đặt lại mật khẩu
            </h1>
            <p className="text-[12.5px] text-[#818779]">
              {step === 'request'
                ? 'Nhập email để nhận mã khôi phục mật khẩu.'
                : 'Nhập mã khôi phục và mật khẩu mới (tối thiểu 12 ký tự).'}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-[#F0F2EA] p-1 text-[12px]">
          <button
            type="button"
            onClick={() => setStep('request')}
            className={`rounded-lg py-1.5 font-medium ${
              step === 'request' ? 'bg-white text-[#20251D] shadow-card' : 'text-[#5F655A]'
            }`}
          >
            1. Gửi yêu cầu
          </button>
          <button
            type="button"
            onClick={() => setStep('confirm')}
            className={`rounded-lg py-1.5 font-medium ${
              step === 'confirm' ? 'bg-white text-[#20251D] shadow-card' : 'text-[#5F655A]'
            }`}
          >
            2. Xác nhận mã
          </button>
        </div>

        {infoMsg ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#C7E6DA] bg-[#EAF6F1] px-3.5 py-2.5 text-[12.5px] text-[#266B55]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{infoMsg}</span>
          </div>
        ) : null}

        {errorMsg ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#F1CCC9] bg-[#FCEEEC] px-3.5 py-2.5 text-[12.5px] text-[#A13E37]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {step === 'request' ? (
          <form onSubmit={handleRequest} className="mt-4 space-y-4">
            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[#20251D]">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ten@congty.com"
                className="vdr-input"
              />
            </div>
            <button type="submit" disabled={loading} className="vdr-btn-primary w-full">
              {loading ? 'Đang gửi...' : 'Gửi mã đặt lại mật khẩu'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleConfirm} className="mt-4 space-y-4">
            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[#20251D]">
                Mã đặt lại mật khẩu (token)
              </label>
              <input
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Dán mã khôi phục..."
                className="vdr-input font-mono text-[12.5px]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[#20251D]">
                Mật khẩu mới (tối thiểu 12 ký tự)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••••••"
                className="vdr-input"
              />
            </div>
            <button type="submit" disabled={loading} className="vdr-btn-primary w-full">
              {loading ? 'Đang cập nhật...' : 'Xác nhận đổi mật khẩu'}
            </button>
          </form>
        )}

        <div className="mt-5 border-t border-[#E7E9E1] pt-4">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#535F3D] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại trang đăng nhập
          </Link>
        </div>
      </div>
    </div>
  );
};
