import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  Loader2,
  LogOut,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { AccountVisualMode } from '../scene/vadirScene';
import { PolicyModal, type PolicyTopic } from './PolicyModal';
import {
  API_BASE_URL,
  ApiError,
  loginWithEmail,
  loginWithEnterpriseCode,
  logoutSession,
  registerPersonalAccount,
  type AuthenticatedSession,
} from '../services/authApi';

type AuthMode = 'login' | 'register';

interface FormValues {
  companyCode: string;
  departmentCode: string;
  employeeId: string;
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
}

type FieldName = keyof FormValues;
type FormErrors = Partial<Record<FieldName, string>>;

interface AuthFormProps {
  accountType: AccountVisualMode;
  onAccountTypeChange: (type: AccountVisualMode) => void;
}

const DEPARTMENT_OPTIONS = [
  { code: 'S', label: 'S · Support (Hỗ trợ)' },
  { code: 'E', label: 'E · Engineering (Kỹ thuật)' },
  { code: 'D', label: 'D · DevOps (Hạ tầng)' },
  { code: 'C', label: 'C · Security (An toàn TT)' },
  { code: 'P', label: 'P · Product (Sản phẩm)' },
  { code: 'M', label: 'M · Management (Quản lý)' },
] as const;

const DEMO_BUSINESS_PRESETS = [
  { label: 'Admin (VDR-M-0001)', org: 'VDR', dept: 'M', emp: '0001' },
  { label: 'Manager (VDR-E-0002)', org: 'VDR', dept: 'E', emp: '0002' },
  { label: 'Security (VDR-C-0003)', org: 'VDR', dept: 'C', emp: '0003' },
  { label: 'DevOps (VDR-D-0004)', org: 'VDR', dept: 'D', emp: '0004' },
  { label: 'Product (VDR-P-0005)', org: 'VDR', dept: 'P', emp: '0005' },
] as const;

const INITIAL_VALUES: FormValues = {
  companyCode: '',
  departmentCode: 'E',
  employeeId: '',
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
  acceptedTerms: false,
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validateForm(
  values: FormValues,
  accountType: AccountVisualMode,
  authMode: AuthMode
): FormErrors {
  const errors: FormErrors = {};

  if (accountType === 'business') {
    if (!values.companyCode.trim()) {
      errors.companyCode = 'Vui lòng nhập mã công ty (VD: VDR).';
    }
    if (!values.departmentCode.trim()) {
      errors.departmentCode = 'Vui lòng chọn mã phòng ban.';
    }
    if (!values.employeeId.trim()) {
      errors.employeeId = 'Vui lòng nhập mã nhân viên (VD: 0002).';
    }
  }

  if (authMode === 'login') {
    if (accountType === 'personal') {
      if (!values.email.trim()) {
        errors.email = 'Vui lòng nhập email đăng nhập.';
      } else if (!EMAIL_PATTERN.test(values.email.trim())) {
        errors.email = 'Địa chỉ email chưa đúng định dạng.';
      }
    }
    if (!values.password) {
      errors.password = 'Vui lòng nhập mật khẩu.';
    }
    return errors;
  }

  // Chế độ đăng ký
  if (!values.fullName.trim()) {
    errors.fullName = 'Vui lòng nhập họ và tên.';
  } else if (values.fullName.trim().length < 2) {
    errors.fullName = 'Họ và tên cần có ít nhất 2 ký tự.';
  }

  if (!values.email.trim()) {
    errors.email = `Vui lòng nhập ${accountType === 'business' ? 'email công việc' : 'email'}.`;
  } else if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = 'Địa chỉ email chưa đúng định dạng (ví dụ: ten@mien.com).';
  }

  const minLen = accountType === 'personal' ? 12 : 8;
  if (!values.password) {
    errors.password = 'Vui lòng nhập mật khẩu.';
  } else if (values.password.length < minLen) {
    errors.password = `Mật khẩu cần tối thiểu ${minLen} ký tự.`;
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Vui lòng nhập lại mật khẩu.';
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = 'Mật khẩu nhập lại không khớp.';
  }

  if (!values.acceptedTerms) {
    errors.acceptedTerms = 'Bạn cần đồng ý với điều khoản để tiếp tục.';
  }

  return errors;
}

export function AuthForm({ accountType, onAccountTypeChange }: AuthFormProps) {
  const formId = useId();
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [errors, setErrors] = useState<FormErrors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [businessRegisterNotice, setBusinessRegisterNotice] = useState(false);
  const [session, setSession] = useState<AuthenticatedSession | null>(null);
  const [policyTopic, setPolicyTopic] = useState<PolicyTopic | null>(null);

  const personalRadioRef = useRef<HTMLButtonElement | null>(null);
  const businessRadioRef = useRef<HTMLButtonElement | null>(null);

  const loginCodePreview =
    values.companyCode.trim() && values.departmentCode.trim() && values.employeeId.trim()
      ? `${values.companyCode.trim().toUpperCase()}-${values.departmentCode.trim().toUpperCase()}-${values.employeeId.trim().toUpperCase()}`
      : null;

  const handleAccountTypeSwitch = (nextType: AccountVisualMode) => {
    if (nextType === accountType) return;
    onAccountTypeChange(nextType);
    setServerError(null);
    setBusinessRegisterNotice(false);
    setErrors({});
    setTouched({});
  };

  const handleAuthModeSwitch = (nextMode: AuthMode) => {
    if (nextMode === authMode) return;
    setAuthMode(nextMode);
    setServerError(null);
    setBusinessRegisterNotice(false);
    setErrors({});
    setTouched({});
  };

  const handleRadioKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      handleAccountTypeSwitch('business');
      businessRadioRef.current?.focus();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      handleAccountTypeSwitch('personal');
      personalRadioRef.current?.focus();
    }
  };

  const updateField = <K extends FieldName>(field: K, value: FormValues[K]) => {
    const nextValues = { ...values, [field]: value };
    setValues(nextValues);
    setServerError(null);
    setBusinessRegisterNotice(false);

    if (touched[field] || (field === 'password' && touched.confirmPassword)) {
      const nextErrors = validateForm(nextValues, accountType, authMode);
      setErrors((prev) => ({
        ...prev,
        [field]: nextErrors[field],
        ...(field === 'password' ? { confirmPassword: nextErrors.confirmPassword } : {}),
      }));
    }
  };

  const handleBlur = (field: FieldName) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateForm(values, accountType, authMode);
    setErrors((prev) => ({ ...prev, [field]: nextErrors[field] }));
  };

  const applyBusinessPreset = (org: string, dept: string, emp: string) => {
    onAccountTypeChange('business');
    setAuthMode('login');
    setServerError(null);
    setErrors({});
    setValues((prev) => ({
      ...prev,
      companyCode: org,
      departmentCode: dept,
      employeeId: emp,
      password: prev.password || 'VadirasDemo#2026',
    }));
  };

  const applyPersonalDemo = () => {
    onAccountTypeChange('personal');
    setAuthMode('login');
    setServerError(null);
    setErrors({});
    setValues((prev) => ({
      ...prev,
      email: 'customer.a@acme.local',
      password: prev.password || 'VadirasDemo#2026',
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);
    setBusinessRegisterNotice(false);

    const validationErrors = validateForm(values, accountType, authMode);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    if (authMode === 'register' && accountType === 'business') {
      setValues((prev) => ({ ...prev, password: '', confirmPassword: '' }));
      setBusinessRegisterNotice(true);
      return;
    }

    setIsSubmitting(true);
    try {
      let authResult: AuthenticatedSession;
      if (authMode === 'login' && accountType === 'business') {
        const composedCode = `${values.companyCode.trim().toUpperCase()}-${values.departmentCode.trim().toUpperCase()}-${values.employeeId.trim().toUpperCase()}`;
        authResult = await loginWithEnterpriseCode(composedCode, values.password);
      } else if (authMode === 'login') {
        authResult = await loginWithEmail(values.email, values.password);
      } else {
        authResult = await registerPersonalAccount({
          fullName: values.fullName,
          email: values.email,
          password: values.password,
        });
      }

      localStorage.setItem('vadiras_access_token', authResult.accessToken);
      localStorage.setItem('vadiras_refresh_token', authResult.refreshToken);
      setSession(authResult);
      setValues((prev) => ({ ...prev, password: '', confirmPassword: '' }));
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(`[${err.code}] ${err.message}`);
      } else {
        setServerError('Có lỗi không xác định khi kết nối tới Backend.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (!session) return;
    await logoutSession(session);
    localStorage.removeItem('vadiras_access_token');
    localStorage.removeItem('vadiras_refresh_token');
    setSession(null);
  };

  const labelClass = (hasError?: boolean) =>
    [
      'block text-[13.5px] font-medium mb-1.5 transition-colors duration-150',
      hasError ? 'text-[#B91C1C]' : 'text-[#1E2E4D]',
    ].join(' ');

  const inputBaseClass = (hasError?: boolean, isPassword?: boolean) =>
    [
      'w-full h-11 rounded-xl border px-3.5 text-[14.5px] text-[#0F1D3A] placeholder:text-slate-400 transition-all duration-150',
      'focus:outline-none focus:ring-4',
      isPassword ? (hasError ? 'pr-[4.5rem]' : 'pr-10') : hasError ? 'pr-10' : '',
      hasError
        ? 'border-[#DC2626] bg-[#FEF2F2]/75 focus:border-[#DC2626] focus:ring-[#DC2626]/15'
        : 'border-[#D5E1F2] bg-[#FAFDFE] hover:border-[#93B4E8] focus:border-[#1D4ED8] focus:bg-white focus:ring-[#1D4ED8]/12',
    ].join(' ');

  const renderFieldError = (field: FieldName) => {
    const message = errors[field];
    if (!message) return null;
    return (
      <p
        id={`${formId}-${field}-error`}
        role="alert"
        className="mt-1.5 flex items-start gap-1.5 text-[12.5px] font-medium text-[#DC2626]"
      >
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </p>
    );
  };

  // Màn hình xác nhận phiên đăng nhập thành công từ PostgreSQL Backend
  if (session) {
    const { profile } = session;
    return (
      <section className="flex flex-col justify-center bg-white px-6 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-11">
        <div className="mx-auto w-full max-w-[468px] space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 text-[13px] font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Đã xác thực thành công với Backend VADIRAS FLOW
          </div>

          <div>
            <h2 className="font-display text-[1.7rem] font-bold tracking-[-0.02em] text-[#0F1D3A]">
              Xin chào, {profile.full_name}
            </h2>
            <p className="mt-1 text-[14px] text-slate-500">{profile.email}</p>
          </div>

          <div className="rounded-2xl border border-[#DCE6F5] bg-[#F8FBFF] p-4 space-y-2.5 text-[13.5px]">
            {profile.scope === 'enterprise' ? (
              <>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Mã đăng nhập</span>
                  <span className="font-mono font-semibold text-[#12389E]">
                    {profile.login_code || profile.email}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Tổ chức</span>
                  <span className="font-medium text-[#0F1D3A]">
                    {profile.organization_code || profile.organization_slug}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Phòng ban</span>
                  <span className="font-medium text-[#0F1D3A]">
                    {profile.department
                      ? `${profile.department.short_code || profile.department.code} · ${profile.department.name}`
                      : 'Khách hàng bên ngoài'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Vai trò (từ CSDL)</span>
                  <span className="font-mono text-[12.5px] font-semibold text-[#1D4ED8]">
                    {profile.roles.join(', ')}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#E2ECF9]">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-600 mb-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#1D4ED8]" />
                    Quyền hạn đang hiệu lực ({profile.permissions.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {profile.permissions.map((perm) => (
                      <span
                        key={perm}
                        className="rounded-md bg-white border border-[#D5E1F2] px-2 py-0.5 font-mono text-[11px] text-slate-700"
                      >
                        {perm}
                      </span>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Loại tài khoản</span>
                  <span className="font-semibold text-[#12389E]">Personal Workspace</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Không gian cá nhân</span>
                  <span className="font-medium text-[#0F1D3A]">{profile.workspace_name}</span>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5">
            <a
              href={`${API_BASE_URL}/docs`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-1.5 h-11 rounded-xl bg-[#1D4ED8] px-4 text-[14px] font-semibold text-white hover:bg-[#1E40AF] transition-colors"
            >
              Mở Swagger API
              <ExternalLink className="h-4 w-4" />
            </a>
            <a
              href="http://localhost:8080"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 h-11 rounded-xl border border-[#D5E1F2] bg-white px-4 text-[14px] font-semibold text-[#0F1D3A] hover:bg-slate-50 transition-colors"
            >
              Temporal UI
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 h-11 rounded-xl border border-slate-200 text-[14px] font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Đăng xuất &amp; thử tài khoản khác
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby={`${formId}-heading`}
      className="flex flex-col justify-center bg-white px-6 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-10"
    >
      <div className="mx-auto w-full max-w-[468px]">
        {/* Header + Chuyển đổi nhanh Đăng nhập / Tạo tài khoản */}
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2
              id={`${formId}-heading`}
              className="font-display text-[1.7rem] sm:text-[1.85rem] font-bold tracking-[-0.02em] text-[#0F1D3A]"
            >
              {authMode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
            </h2>
            <p className="mt-1 text-[14px] text-slate-500">
              {authMode === 'login'
                ? 'Chọn loại tài khoản để kết nối vào VADIRAS FLOW.'
                : 'Chọn loại tài khoản và hoàn thiện thông tin.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleAuthModeSwitch(authMode === 'login' ? 'register' : 'login')}
            className="shrink-0 mt-1 rounded-lg border border-[#D5E1F2] bg-[#F8FBFF] px-3 py-1.5 text-[12.5px] font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
          >
            {authMode === 'login' ? 'Tạo tài khoản' : 'Đã có tài khoản?'}
          </button>
        </header>

        {/* Account type toggle cards */}
        <div
          role="radiogroup"
          aria-label="Chọn loại tài khoản"
          className="mt-5 grid grid-cols-2 gap-3"
        >
          <button
            ref={personalRadioRef}
            type="button"
            role="radio"
            aria-checked={accountType === 'personal'}
            tabIndex={accountType === 'personal' ? 0 : -1}
            onClick={() => handleAccountTypeSwitch('personal')}
            onKeyDown={handleRadioKeyDown}
            className={[
              'group relative flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all duration-200 cursor-pointer',
              accountType === 'personal'
                ? 'border-[#1D4ED8] bg-[#EFF6FF] shadow-[0_6px_18px_rgba(29,78,216,0.10)]'
                : 'border-[#DCE6F5] bg-white hover:border-[#93C5FD] hover:bg-[#F8FBFF]',
            ].join(' ')}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span
                className={[
                  'inline-flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-200',
                  accountType === 'personal'
                    ? 'bg-[#1D4ED8] text-white'
                    : 'bg-[#EEF4FC] text-[#3B5998]',
                ].join(' ')}
              >
                <User className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span
                aria-hidden="true"
                className={[
                  'inline-flex h-5 w-5 items-center justify-center rounded-full border',
                  accountType === 'personal'
                    ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                    : 'border-slate-300 bg-white',
                ].join(' ')}
              >
                {accountType === 'personal' && <Check className="h-3 w-3 stroke-[3]" />}
              </span>
            </div>
            <span
              className={[
                'mt-2.5 font-display text-[15px] font-bold',
                accountType === 'personal' ? 'text-[#12389E]' : 'text-[#0F1D3A]',
              ].join(' ')}
            >
              Personal
            </span>
            <span className="mt-0.5 text-[12px] text-slate-500">Cá nhân / Khách hàng</span>
          </button>

          <button
            ref={businessRadioRef}
            type="button"
            role="radio"
            aria-checked={accountType === 'business'}
            tabIndex={accountType === 'business' ? 0 : -1}
            onClick={() => handleAccountTypeSwitch('business')}
            onKeyDown={handleRadioKeyDown}
            className={[
              'group relative flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all duration-200 cursor-pointer',
              accountType === 'business'
                ? 'border-[#1D4ED8] bg-[#EFF6FF] shadow-[0_6px_18px_rgba(29,78,216,0.10)]'
                : 'border-[#DCE6F5] bg-white hover:border-[#93C5FD] hover:bg-[#F8FBFF]',
            ].join(' ')}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span
                className={[
                  'inline-flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-200',
                  accountType === 'business'
                    ? 'bg-[#1D4ED8] text-white'
                    : 'bg-[#EEF4FC] text-[#3B5998]',
                ].join(' ')}
              >
                <Building2 className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span
                aria-hidden="true"
                className={[
                  'inline-flex h-5 w-5 items-center justify-center rounded-full border',
                  accountType === 'business'
                    ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                    : 'border-slate-300 bg-white',
                ].join(' ')}
              >
                {accountType === 'business' && <Check className="h-3 w-3 stroke-[3]" />}
              </span>
            </div>
            <span
              className={[
                'mt-2.5 font-display text-[15px] font-bold',
                accountType === 'business' ? 'text-[#12389E]' : 'text-[#0F1D3A]',
              ].join(' ')}
            >
              Business
            </span>
            <span className="mt-0.5 text-[12px] text-slate-500">Nhân sự doanh nghiệp</span>
          </button>
        </div>

        {/* Backend Error Alert */}
        {serverError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-[13px] font-medium text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{serverError}</span>
          </div>
        )}

        {/* Business Register Notice (chưa mở API đăng ký doanh nghiệp) */}
        {businessRegisterNotice && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-3 text-[13px] text-[#1E3A8A]"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
            <div>
              <p className="font-semibold text-[#0F2C82]">
                Tài khoản Doanh nghiệp được cấp bởi Quản trị viên tổ chức
              </p>
              <p className="mt-0.5 text-[#1E3A8A]/85">
                Hệ thống chưa mở tự đăng ký Business. Hãy chuyển sang tab{' '}
                <button
                  type="button"
                  onClick={() => handleAuthModeSwitch('login')}
                  className="font-semibold underline cursor-pointer"
                >
                  Đăng nhập
                </button>{' '}
                và dùng mã định danh như <code className="font-mono font-bold">VDR-E-0002</code>.
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${authMode}-${accountType}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-4"
            >
              {/* Business 3-part identification: <ORG>-<DEPT>-<EMP> */}
              {accountType === 'business' && (
                <div className="space-y-3 pb-3.5 border-b border-[#E5EEF9]">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor={`${formId}-companyCode`} className={labelClass(Boolean(errors.companyCode))}>
                        Mã công ty
                      </label>
                      <input
                        id={`${formId}-companyCode`}
                        type="text"
                        value={values.companyCode}
                        onChange={(e) => updateField('companyCode', e.target.value.toUpperCase())}
                        onBlur={() => handleBlur('companyCode')}
                        placeholder="VDR"
                        className={`${inputBaseClass(Boolean(errors.companyCode))} font-mono uppercase`}
                      />
                      {renderFieldError('companyCode')}
                    </div>

                    <div>
                      <label htmlFor={`${formId}-departmentCode`} className={labelClass(Boolean(errors.departmentCode))}>
                        Phòng ban
                      </label>
                      <select
                        id={`${formId}-departmentCode`}
                        value={values.departmentCode}
                        onChange={(e) => updateField('departmentCode', e.target.value)}
                        onBlur={() => handleBlur('departmentCode')}
                        className={`${inputBaseClass(Boolean(errors.departmentCode))} font-mono text-[13px]`}
                      >
                        {DEPARTMENT_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      {renderFieldError('departmentCode')}
                    </div>

                    <div>
                      <label htmlFor={`${formId}-employeeId`} className={labelClass(Boolean(errors.employeeId))}>
                        Mã nhân viên
                      </label>
                      <input
                        id={`${formId}-employeeId`}
                        type="text"
                        value={values.employeeId}
                        onChange={(e) => updateField('employeeId', e.target.value.toUpperCase())}
                        onBlur={() => handleBlur('employeeId')}
                        placeholder="0002"
                        className={`${inputBaseClass(Boolean(errors.employeeId))} font-mono uppercase`}
                      />
                      {renderFieldError('employeeId')}
                    </div>
                  </div>

                  {loginCodePreview && (
                    <div className="flex items-center justify-between rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-1.5 text-[12.5px]">
                      <span className="text-slate-600">Mã đăng nhập gửi tới Backend:</span>
                      <span className="font-mono font-bold text-[#12389E]">{loginCodePreview}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Full Name (only in register mode) */}
              {authMode === 'register' && (
                <div>
                  <label htmlFor={`${formId}-fullName`} className={labelClass(Boolean(errors.fullName))}>
                    Họ và tên
                  </label>
                  <input
                    id={`${formId}-fullName`}
                    type="text"
                    value={values.fullName}
                    onChange={(e) => updateField('fullName', e.target.value)}
                    onBlur={() => handleBlur('fullName')}
                    placeholder="Nhập họ và tên đầy đủ"
                    className={inputBaseClass(Boolean(errors.fullName))}
                  />
                  {renderFieldError('fullName')}
                </div>
              )}

              {/* Email (shown for Personal login, and for all Register modes) */}
              {(accountType === 'personal' || authMode === 'register') && (
                <div>
                  <label htmlFor={`${formId}-email`} className={labelClass(Boolean(errors.email))}>
                    {accountType === 'business' ? 'Email công việc' : 'Email'}
                  </label>
                  <input
                    id={`${formId}-email`}
                    type="email"
                    value={values.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    onBlur={() => handleBlur('email')}
                    placeholder={
                      accountType === 'business'
                        ? 'Nhập địa chỉ email công việc'
                        : 'Nhập địa chỉ email của bạn'
                    }
                    autoComplete="email"
                    className={inputBaseClass(Boolean(errors.email))}
                  />
                  {renderFieldError('email')}
                </div>
              )}

              {/* Password (+ Confirm Password in register mode) */}
              <div className={authMode === 'register' ? 'grid grid-cols-1 sm:grid-cols-2 gap-4' : ''}>
                <div>
                  <label htmlFor={`${formId}-password`} className={labelClass(Boolean(errors.password))}>
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <input
                      id={`${formId}-password`}
                      type={showPassword ? 'text' : 'password'}
                      value={values.password}
                      onChange={(e) => updateField('password', e.target.value)}
                      onBlur={() => handleBlur('password')}
                      placeholder={authMode === 'register' && accountType === 'personal' ? 'Tối thiểu 12 ký tự' : 'Nhập mật khẩu'}
                      autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                      className={inputBaseClass(Boolean(errors.password), true)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-[#1D4ED8] hover:bg-[#EFF6FF] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {renderFieldError('password')}
                </div>

                {authMode === 'register' && (
                  <div>
                    <label htmlFor={`${formId}-confirmPassword`} className={labelClass(Boolean(errors.confirmPassword))}>
                      Nhập lại mật khẩu
                    </label>
                    <div className="relative">
                      <input
                        id={`${formId}-confirmPassword`}
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={values.confirmPassword}
                        onChange={(e) => updateField('confirmPassword', e.target.value)}
                        onBlur={() => handleBlur('confirmPassword')}
                        placeholder="Nhập lại mật khẩu"
                        autoComplete="new-password"
                        className={inputBaseClass(Boolean(errors.confirmPassword), true)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? 'Ẩn mật khẩu nhập lại' : 'Hiện mật khẩu nhập lại'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-[#1D4ED8] hover:bg-[#EFF6FF] cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {renderFieldError('confirmPassword')}
                  </div>
                )}
              </div>

              {/* Terms checkbox (register mode only) */}
              {authMode === 'register' && (
                <div className="pt-1">
                  <div className="flex items-start gap-2.5">
                    <input
                      id={`${formId}-acceptedTerms`}
                      type="checkbox"
                      checked={values.acceptedTerms}
                      onChange={(e) => updateField('acceptedTerms', e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#1D4ED8] cursor-pointer"
                    />
                    <label htmlFor={`${formId}-acceptedTerms`} className="text-[13px] leading-relaxed text-slate-600 cursor-pointer">
                      Tôi đồng ý với{' '}
                      <button type="button" onClick={() => setPolicyTopic('terms')} className="font-medium text-[#1D4ED8] underline cursor-pointer">
                        Điều khoản sử dụng
                      </button>{' '}
                      và{' '}
                      <button type="button" onClick={() => setPolicyTopic('privacy')} className="font-medium text-[#1D4ED8] underline cursor-pointer">
                        Chính sách bảo mật
                      </button>{' '}
                      của VADIRAS.
                    </label>
                  </div>
                  {renderFieldError('acceptedTerms')}
                </div>
              )}

              {/* Primary CTA */}
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 font-display text-[15px] font-semibold text-white shadow-[0_8px_20px_rgba(29,78,216,0.22)] hover:bg-[#1E40AF] disabled:opacity-60 transition-all cursor-pointer"
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {authMode === 'login'
                    ? accountType === 'business'
                      ? 'Đăng nhập doanh nghiệp'
                      : 'Đăng nhập'
                    : accountType === 'business'
                      ? 'Kiểm tra đăng ký doanh nghiệp'
                      : 'Tạo tài khoản Personal'}
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
        </form>

        {/* Quick Demo Credentials helper (Login mode) */}
        {authMode === 'login' && (
          <div className="mt-5 pt-4 border-t border-[#E5EEF9]">
            <p className="text-[12px] font-semibold text-slate-500 mb-2">
              Điền nhanh tài khoản Demo (mật khẩu <code className="font-mono">VadirasDemo#2026</code>):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_BUSINESS_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyBusinessPreset(p.org, p.dept, p.emp)}
                  className="rounded-lg border border-[#DCE6F5] bg-[#F8FBFF] px-2.5 py-1 font-mono text-[11.5px] font-medium text-[#1E3A8A] hover:border-[#93C5FD] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
              <button
                type="button"
                onClick={applyPersonalDemo}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11.5px] font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Khách hàng Acme
              </button>
            </div>
          </div>
        )}
      </div>

      <PolicyModal topic={policyTopic} onClose={() => setPolicyTopic(null)} />
    </section>
  );
}
