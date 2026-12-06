import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  User,
} from 'lucide-react';
import { AuthShowcasePanel } from '../../landing/components/auth/AuthShowcasePanel';
import {
  loginCustomerAccount,
  loginEnterprise,
  loginPersonal,
  registerCustomerAccount,
  registerPersonal,
} from '../../api/auth';
import { API_CONFIG, getErrorUserMessage } from '../../api/client';
import type { JwtScope } from '../../types/backend';

export interface AuthPortalScreenProps {
  initialMode: 'login' | 'register';
}

const ANTI_ENUMERATION_MSG =
  'Yêu cầu đăng ký đã được tiếp nhận. Nếu địa chỉ email hợp lệ và chưa được kích hoạt, hệ thống sẽ gửi liên kết xác minh vào hộp thư của bạn.';

export const AuthPortalScreen: React.FC<AuthPortalScreenProps> = ({ initialMode }) => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [scopeTab, setScopeTab] = useState<JwtScope>('personal');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [loginCode, setLoginCode] = useState('');
  const [orgSlug, setOrgSlug] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [neutralAccepted, setNeutralAccepted] = useState<string | null>(null);

  const isRegister = mode === 'register';

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg(null);
    setNeutralAccepted(null);
  }, [initialMode]);

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setErrorMsg(null);
    setNeutralAccepted(null);
    navigate(next === 'login' ? '/login' : '/register', { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNeutralAccepted(null);

    if (isRegister) {
      if (fullName.trim().length < 2) {
        setErrorMsg('Vui lòng nhập họ và tên (tối thiểu 2 ký tự).');
        return;
      }
      if (!email.trim().includes('@')) {
        setErrorMsg('Vui lòng nhập địa chỉ email hợp lệ.');
        return;
      }
      if (password.length < 12) {
        setErrorMsg('Mật khẩu đăng ký bắt buộc tối thiểu 12 ký tự theo chính sách bảo mật Backend.');
        return;
      }
    } else {
      if (scopeTab === 'enterprise') {
        if (!email.trim() && !loginCode.trim()) {
          setErrorMsg('Vui lòng nhập Email hoặc Mã nhân sự (ví dụ: VDR-M-0001).');
          return;
        }
      } else if (!email.trim().includes('@')) {
        setErrorMsg('Vui lòng nhập địa chỉ email hợp lệ.');
        return;
      }
      if (!password) {
        setErrorMsg('Vui lòng nhập mật khẩu.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (API_CONFIG.useMockData) {
        if (isRegister) {
          setNeutralAccepted(ANTI_ENUMERATION_MSG);
        } else if (scopeTab === 'enterprise') {
          navigate('/business/dashboard');
        } else if (scopeTab === 'user') {
          navigate('/customer/projects');
        } else {
          navigate('/personal/overview');
        }
        return;
      }

      if (isRegister) {
        if (scopeTab === 'user') {
          await registerCustomerAccount({ full_name: fullName, email, password });
        } else {
          await registerPersonal({ full_name: fullName, email, password });
        }
        // Strict Anti-Enumeration neutral copy after 202 Accepted
        setNeutralAccepted(ANTI_ENUMERATION_MSG);
        return;
      }

      if (scopeTab === 'enterprise') {
        await loginEnterprise({
          email: email || undefined,
          login_code: loginCode || undefined,
          password,
          organization_slug: orgSlug || undefined,
        });
        navigate('/business/dashboard');
      } else if (scopeTab === 'user') {
        await loginCustomerAccount({ email, password });
        navigate('/customer/projects');
      } else {
        await loginPersonal({ email, password });
        navigate('/personal/overview');
      }
    } catch (err) {
      const parsed = getErrorUserMessage(err);
      setErrorMsg(parsed.description ? `${parsed.title} — ${parsed.description}` : parsed.title);
    } finally {
      setSubmitting(false);
    }
  };

  const tabs: { id: JwtScope; label: string; icon: React.ReactNode }[] = [
    { id: 'personal', label: 'Cá nhân', icon: <User className="h-3.5 w-3.5" /> },
    { id: 'user', label: 'Khách hàng', icon: <Briefcase className="h-3.5 w-3.5" /> },
    { id: 'enterprise', label: 'Doanh nghiệp', icon: <Building2 className="h-3.5 w-3.5" /> },
  ];

  const visibleTabs = tabs;

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden bg-olive-black text-warm-white">
      <div
        aria-hidden="true"
        className="noise-overlay pointer-events-none fixed inset-0 z-0 opacity-40"
      />

      <div className="relative z-10 mx-auto grid min-h-[100dvh] w-full max-w-[1440px] grid-cols-1 lg:grid-cols-12">
        {/* Left Showcase Panel */}
        <div className="p-4 sm:p-5 lg:col-span-6">
          <AuthShowcasePanel onBackToLanding={() => navigate('/')} />
        </div>

        {/* Right Auth Form */}
        <div className="relative flex flex-col items-center justify-center px-6 py-10 sm:px-10 lg:col-span-6 lg:px-14">
          <div className="w-full max-w-[460px]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="font-display text-[28px] font-light tracking-[-0.025em] text-pure-white sm:text-[31px]">
                  {isRegister ? 'Tạo tài khoản mới' : 'Đăng nhập hệ thống'}
                </h1>
                <p className="mt-1.5 text-[13.5px] font-light text-soft-sage/85">
                  {isRegister
                    ? 'Đăng ký tự phục vụ cho Không gian Cá nhân hoặc Cổng Khách hàng.'
                    : 'Chọn đúng vai trò và không gian làm việc để truy cập.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => switchMode(isRegister ? 'login' : 'register')}
                className="btn-secondary-rect mt-1 shrink-0 px-3.5 py-1.5 text-[12px]"
              >
                {isRegister ? 'Đăng nhập' : 'Đăng ký'}
              </button>
            </div>

            {/* Scope Tabs */}
            <div
              className={`mt-6 grid gap-2 rounded-xl border border-muted-sage/25 bg-dark-forest/70 p-1 ${
                visibleTabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              {visibleTabs.map((t) => {
                const active = scopeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setScopeTab(t.id);
                      setErrorMsg(null);
                      setNeutralAccepted(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[12.5px] font-medium transition-colors ${
                      active
                        ? 'bg-olive-green text-luminous-lime shadow-sm'
                        : 'text-soft-sage/85 hover:text-pure-white'
                    }`}
                  >
                    {t.icon}
                    {t.label}
                  </button>
                );
              })}
            </div>

            {neutralAccepted ? (
              <div className="mt-5 rounded-xl border border-luminous-lime/35 bg-olive-green/40 p-4 text-[13px] text-warm-white">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-luminous-lime" />
                  <div>
                    <p className="font-medium text-pure-white">Đã tiếp nhận yêu cầu</p>
                    <p className="mt-1 text-soft-sage">{neutralAccepted}</p>
                    <div className="mt-3 flex flex-wrap gap-3 text-[12px]">
                      <Link to="/verify-email" className="font-medium text-luminous-lime hover:underline">
                        Nhập mã xác minh email →
                      </Link>
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="text-warm-white/80 hover:underline"
                      >
                        Quay lại đăng nhập
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {errorMsg ? (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#D56A62]/45 bg-[#D56A62]/15 px-3.5 py-2.5 text-[12.5px] text-[#FAD4D1]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            ) : null}

            {isRegister && scopeTab === 'enterprise' ? (
              <div className="mt-5 rounded-xl border border-luminous-lime/30 bg-dark-forest/85 p-5 text-[13px] text-warm-white">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-luminous-lime/30 bg-olive-green/50 text-luminous-lime">
                    <Building2 className="h-4 w-4" />
                  </span>
                  <div className="space-y-2">
                    <p className="font-medium text-pure-white">
                      Tài khoản Doanh nghiệp được cấp bởi Quản trị viên tổ chức
                    </p>
                    <p className="leading-relaxed text-soft-sage">
                      Theo cơ chế bảo mật phân quyền RBAC của VADIRAS FLOW, nhân sự doanh nghiệp không tự đăng ký công khai mà sử dụng mã định danh tổ chức – phòng ban – nhân viên (ví dụ{' '}
                      <span className="font-mono text-luminous-lime">VDR-M-0001</span>,{' '}
                      <span className="font-mono text-luminous-lime">VDR-E-0002</span>) hoặc email nội bộ đã được cấp.
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="btn-primary-rect h-10 w-full text-[13px] font-medium"
                      >
                        <span>Chuyển sang Đăng nhập Doanh nghiệp</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {isRegister ? (
                <div>
                  <label className="mb-1.5 block text-[12px] font-medium text-soft-sage">
                    Họ và tên
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Minh Anh"
                    className="h-10 w-full rounded-lg border border-muted-sage/30 bg-dark-forest/80 px-3.5 text-[13.5px] text-pure-white placeholder:text-soft-sage/45 focus:border-luminous-lime/65 focus:outline-none"
                  />
                </div>
              ) : null}

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-soft-sage">
                  {scopeTab === 'enterprise' ? 'Email doanh nghiệp (hoặc để trống nếu dùng Mã nhân sự)' : 'Địa chỉ Email'}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    scopeTab === 'enterprise'
                      ? 'admin@vadiras.local'
                      : scopeTab === 'user'
                      ? 'customer@acme.com'
                      : 'minhanh@example.com'
                  }
                  className="h-10 w-full rounded-lg border border-muted-sage/30 bg-dark-forest/80 px-3.5 text-[13.5px] text-pure-white placeholder:text-soft-sage/45 focus:border-luminous-lime/65 focus:outline-none"
                />
              </div>

              {!isRegister && scopeTab === 'enterprise' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-soft-sage">
                      Mã nhân sự (login_code)
                    </label>
                    <input
                      type="text"
                      value={loginCode}
                      onChange={(e) => setLoginCode(e.target.value)}
                      placeholder="VDR-M-0001"
                      className="h-10 w-full rounded-lg border border-muted-sage/30 bg-dark-forest/80 px-3.5 font-mono text-[13px] text-pure-white placeholder:text-soft-sage/45 focus:border-luminous-lime/65 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-soft-sage">
                      Mã tổ chức (tùy chọn)
                    </label>
                    <input
                      type="text"
                      value={orgSlug}
                      onChange={(e) => setOrgSlug(e.target.value)}
                      placeholder="vadiras-demo"
                      className="h-10 w-full rounded-lg border border-muted-sage/30 bg-dark-forest/80 px-3.5 font-mono text-[13px] text-pure-white placeholder:text-soft-sage/45 focus:border-luminous-lime/65 focus:outline-none"
                    />
                  </div>
                </div>
              ) : null}

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-[12px] font-medium text-soft-sage">
                    Mật khẩu {isRegister ? '(tối thiểu 12 ký tự)' : ''}
                  </label>
                  {!isRegister ? (
                    <Link
                      to="/reset-password"
                      className="text-[12px] text-luminous-lime/90 hover:underline"
                    >
                      Quên mật khẩu?
                    </Link>
                  ) : null}
                </div>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isRegister ? 'Tối thiểu 12 ký tự bảo mật' : '••••••••••••'}
                    className="h-10 w-full rounded-lg border border-muted-sage/30 bg-dark-forest/80 pl-3.5 pr-10 text-[13.5px] text-pure-white placeholder:text-soft-sage/45 focus:border-luminous-lime/65 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-soft-sage/75 hover:text-pure-white"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-primary-rect mt-2 h-11 w-full text-[13.5px] font-medium disabled:opacity-50"
              >
                {submitting
                  ? 'Đang xử lý...'
                  : isRegister
                  ? `Đăng ký ${scopeTab === 'user' ? 'Khách hàng' : 'Cá nhân'}`
                  : `Đăng nhập ${
                      scopeTab === 'enterprise'
                        ? 'Doanh nghiệp'
                        : scopeTab === 'user'
                        ? 'Khách hàng'
                        : 'Cá nhân'
                    }`}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-muted-sage/20 pt-4 text-[12px] text-soft-sage/80">
              <Link to="/verify-email" className="hover:text-luminous-lime hover:underline">
                Đã có mã xác minh email?
              </Link>
              <span>
                {API_CONFIG.useMockData ? 'Chế độ Demo (Mock)' : 'Chế độ Live API'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Demo Entry — strictly hidden when VITE_USE_MOCK_DATA=false */}
      {API_CONFIG.useMockData ? (
        <div className="fixed bottom-4 right-4 z-50 flex flex-wrap items-center gap-2 rounded-xl border border-soft-sage/25 bg-dark-forest/95 px-3 py-2 text-[12px] text-warm-white shadow-glass backdrop-blur-md">
          <span className="text-soft-sage">Xem nhanh Demo:</span>
          <button
            type="button"
            onClick={() => navigate('/business/dashboard')}
            className="rounded-lg bg-olive-green px-2.5 py-1 font-medium text-luminous-lime hover:bg-olive-green/80"
          >
            Business
          </button>
          <button
            type="button"
            onClick={() => navigate('/customer/projects')}
            className="rounded-lg border border-soft-sage/25 px-2.5 py-1 text-warm-white hover:border-luminous-lime/50"
          >
            Customer
          </button>
          <button
            type="button"
            onClick={() => navigate('/personal/overview')}
            className="rounded-lg border border-soft-sage/25 px-2.5 py-1 text-warm-white hover:border-luminous-lime/50"
          >
            Personal
          </button>
        </div>
      ) : null}
    </div>
  );
};
