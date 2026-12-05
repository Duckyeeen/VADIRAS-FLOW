import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, MailCheck, RefreshCw } from 'lucide-react';
import { resendEmailVerification, verifyEmailToken } from '../../api/auth';
import { API_CONFIG, ApiError, getErrorUserMessage } from '../../api/client';

export const VerifyEmailScreen: React.FC = () => {
  const [searchParams] = useSearchParams();
  const autoSubmitted = useRef(false);

  const [tokenInput, setTokenInput] = useState('');
  const [status, setStatus] = useState<'idle' | 'verifying' | 'verified' | 'error'>('idle');
  const [message, setMessage] = useState<string>('');
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const submitToken = async (rawToken: string) => {
    const clean = rawToken.trim();
    if (clean.length < 16 || clean.length > 512) {
      setStatus('error');
      setMessage('Mã xác minh phải có độ dài từ 16 đến 512 ký tự.');
      return;
    }

    setStatus('verifying');
    setMessage('');
    try {
      if (API_CONFIG.useMockData) {
        setStatus('verified');
        setMessage('Email đã được xác minh thành công (chế độ Demo).');
        return;
      }
      const res = await verifyEmailToken(clean);
      setStatus('verified');
      setMessage(`Địa chỉ ${res.email} đã được xác minh thành công.`);
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      setStatus('error');
      setMessage(parsed.description ? `${parsed.title} — ${parsed.description}` : parsed.title);
    }
  };

  useEffect(() => {
    const urlToken = searchParams.get('token');
    if (urlToken && !autoSubmitted.current) {
      autoSubmitted.current = true;
      // Security requirement: scrub token from URL immediately & never log it
      window.history.replaceState({}, '', '/verify-email');
      void submitToken(urlToken);
    }
  }, [searchParams]);

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    setMessage('');
    try {
      if (!API_CONFIG.useMockData) {
        await resendEmailVerification();
      }
      setCooldown(60);
      setMessage('Đã gửi lại email xác minh. Vui lòng kiểm tra hộp thư.');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_VERIFICATION_RATE_LIMITED') {
        setCooldown(60);
      }
      const parsed = getErrorUserMessage(err);
      setStatus('error');
      setMessage(parsed.description ? `${parsed.title} — ${parsed.description}` : parsed.title);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#F5F6F2] px-4 py-10">
      <div className="w-full max-w-[460px] rounded-2xl border border-[#E7E9E1] bg-white p-6 shadow-card sm:p-7">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF2E6] text-[#65734B]">
            <MailCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-heading text-[20px] font-semibold text-[#20251D]">
              Xác minh địa chỉ Email
            </h1>
            <p className="text-[12.5px] text-[#818779]">
              Kích hoạt đầy đủ tính năng Cá nhân và lời mời Dự án Khách hàng.
            </p>
          </div>
        </div>

        {status === 'verified' ? (
          <div className="mt-5 rounded-xl border border-[#C7E6DA] bg-[#EAF6F1] p-4 text-[13px] text-[#266B55]">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Xác minh thành công</p>
                <p className="mt-0.5">{message}</p>
              </div>
            </div>
            <Link to="/login" className="vdr-btn-primary mt-4 w-full">
              Tiếp tục đăng nhập
            </Link>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitToken(tokenInput);
            }}
            className="mt-5 space-y-4"
          >
            {message ? (
              <div
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[12.5px] ${
                  status === 'error'
                    ? 'border-[#F1CCC9] bg-[#FCEEEC] text-[#A13E37]'
                    : 'border-[#C7E6DA] bg-[#EAF6F1] text-[#266B55]'
                }`}
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{message}</span>
              </div>
            ) : null}

            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[#20251D]">
                Mã xác minh từ email (16–512 ký tự)
              </label>
              <input
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Dán mã xác minh nhận được qua email..."
                className="vdr-input font-mono text-[12.5px]"
              />
            </div>

            <button
              type="submit"
              disabled={status === 'verifying' || tokenInput.trim().length < 16}
              className="vdr-btn-primary w-full"
            >
              {status === 'verifying' ? 'Đang xác minh...' : 'Xác minh email'}
            </button>

            <button
              type="button"
              disabled={cooldown > 0 || resending}
              onClick={handleResend}
              className="vdr-btn-secondary w-full"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
              {cooldown > 0
                ? `Gửi lại email xác minh (${cooldown}s)`
                : 'Gửi lại email xác minh'}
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
