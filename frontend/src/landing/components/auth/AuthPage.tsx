import React from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  AUTH_COPY,
  AUTH_DEPARTMENTS,
  type AuthMode,
} from '../../data/authData';
import { useAuthForm } from '../../hooks/useAuthForm';
import { EDITORIAL_EASE } from '../../lib/motion';
import { AmbientGlow } from '../AmbientGlow';
import { AuthShowcasePanel } from './AuthShowcasePanel';

export interface AuthPageProps {
  readonly initialMode?: AuthMode;
  readonly onBackToLanding: () => void;
  readonly onAuthenticated?: (targetPath: string) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'register',
  onBackToLanding,
  onAuthenticated,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const {
    mode,
    accountType,
    showPassword,
    values,
    errors,
    serverError,
    isSubmitting,
    isEmailValid,
    requiresEmail,
    submitted,
    submitLabel,
    updateField,
    switchMode,
    toggleMode,
    selectAccountType,
    togglePasswordVisibility,
    resetSubmission,
    handleSubmit,
  } = useAuthForm(initialMode, onAuthenticated);

  const isPersonal = accountType === 'personal';
  const isBusiness = accountType === 'business';
  const isRegister = mode === 'register';

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden bg-olive-black text-warm-white">
      {/* Subtle architectural grain */}
      <div
        aria-hidden="true"
        className="noise-overlay pointer-events-none fixed inset-0 z-0 opacity-40"
      />

      <div className="relative z-10 mx-auto grid min-h-[100dvh] w-full max-w-[1440px] grid-cols-1 lg:grid-cols-12">
        {/* LEFT COLUMN: Floating Rounded Misty Olive Mountain Showcase Card */}
        <div className="p-4 sm:p-5 lg:col-span-6 lg:p-5">
          <AuthShowcasePanel onBackToLanding={onBackToLanding} />
        </div>

        {/* RIGHT COLUMN: Clean Dark Auth Form (Personal ↔ Business / Register ↔ Login) */}
        <div className="relative flex flex-col items-center justify-center px-6 py-10 sm:px-10 lg:col-span-6 lg:px-14">
          <AmbientGlow
            intensity="soft"
            duration={13}
            className="absolute top-1/2 left-1/2 h-[340px] w-[420px] -translate-x-1/2 -translate-y-1/2 bg-olive-green/35"
          />

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: EDITORIAL_EASE }}
            className="relative z-10 w-full max-w-[460px]"
          >
            {/* Header Row: Title + Top-Right Mode Switch Button */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <AnimatePresence mode="wait">
                  <motion.h2
                    key={mode}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
                    className="font-display text-[28px] font-light tracking-[-0.025em] text-pure-white sm:text-[31px]"
                  >
                    {isRegister ? AUTH_COPY.registerTitle : AUTH_COPY.loginTitle}
                  </motion.h2>
                </AnimatePresence>
                <p className="mt-1.5 text-[13.5px] font-light text-soft-sage/85">
                  {AUTH_COPY.subtitle}
                </p>
              </div>

              <button
                type="button"
                onClick={toggleMode}
                className="btn-secondary-rect mt-1 shrink-0 px-3.5 py-1.5 text-[12px]"
              >
                {isRegister
                  ? AUTH_COPY.switchToLoginButton
                  : AUTH_COPY.switchToRegisterButton}
              </button>
            </div>

            {/* Account Type Selector Cards: Personal vs Business */}
            <div className="mt-7 grid grid-cols-2 gap-3.5">
              {/* Personal Card */}
              <motion.button
                type="button"
                onClick={() => selectAccountType('personal')}
                whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                className={`relative flex flex-col items-start rounded-xl border p-4 text-left transition-all duration-250 focus:outline-none ${
                  isPersonal
                    ? 'border-luminous-lime/75 bg-olive-green/28 shadow-[0_0_28px_-10px_rgba(213,223,133,0.3)]'
                    : 'border-muted-sage/20 bg-dark-forest/55 hover:border-soft-sage/35 hover:bg-dark-forest/80'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                      isPersonal
                        ? 'border-luminous-lime/35 bg-olive-green/65 text-luminous-lime'
                        : 'border-muted-sage/20 bg-olive-black/55 text-soft-sage/70'
                    }`}
                  >
                    <User className="h-4 w-4" strokeWidth={1.7} />
                  </span>

                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border transition-all ${
                      isPersonal
                        ? 'border-luminous-lime bg-luminous-lime text-olive-black'
                        : 'border-muted-sage/35 bg-olive-black/40 text-transparent'
                    }`}
                  >
                    <Check className="h-3 w-3" strokeWidth={2.75} />
                  </span>
                </div>

                <div className="mt-4">
                  <div
                    className={`text-[14.5px] font-medium transition-colors ${
                      isPersonal ? 'text-pure-white' : 'text-warm-white/80'
                    }`}
                  >
                    {AUTH_COPY.accountTypes.personal.title}
                  </div>
                  <div className="mt-0.5 text-[12px] font-light text-soft-sage/80">
                    {AUTH_COPY.accountTypes.personal.subtitle}
                  </div>
                </div>
              </motion.button>

              {/* Business Card */}
              <motion.button
                type="button"
                onClick={() => selectAccountType('business')}
                whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
                className={`relative flex flex-col items-start rounded-xl border p-4 text-left transition-all duration-250 focus:outline-none ${
                  isBusiness
                    ? 'border-luminous-lime/75 bg-olive-green/28 shadow-[0_0_28px_-10px_rgba(213,223,133,0.3)]'
                    : 'border-muted-sage/20 bg-dark-forest/55 hover:border-soft-sage/35 hover:bg-dark-forest/80'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                      isBusiness
                        ? 'border-luminous-lime/35 bg-olive-green/65 text-luminous-lime'
                        : 'border-muted-sage/20 bg-olive-black/55 text-soft-sage/70'
                    }`}
                  >
                    <Building2 className="h-4 w-4" strokeWidth={1.7} />
                  </span>

                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border transition-all ${
                      isBusiness
                        ? 'border-luminous-lime bg-luminous-lime text-olive-black'
                        : 'border-muted-sage/35 bg-olive-black/40 text-transparent'
                    }`}
                  >
                    <Check className="h-3 w-3" strokeWidth={2.75} />
                  </span>
                </div>

                <div className="mt-4">
                  <div
                    className={`text-[14.5px] font-medium transition-colors ${
                      isBusiness ? 'text-pure-white' : 'text-warm-white/80'
                    }`}
                  >
                    {AUTH_COPY.accountTypes.business.title}
                  </div>
                  <div className="mt-0.5 text-[12px] font-light text-soft-sage/80">
                    {AUTH_COPY.accountTypes.business.subtitle}
                  </div>
                </div>
              </motion.button>
            </div>

            {/* Form or Success Confirmation */}
            <AnimatePresence mode="wait">
              {submitted ? (
                <motion.div
                  key="auth-success"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
                  className="liquid-glass mt-7 rounded-2xl border border-luminous-lime/35 p-6"
                >
                  <div className="flex items-start gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-luminous-lime/15 text-luminous-lime">
                      <CheckCircle2 className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="font-display text-[17px] font-normal text-pure-white">
                        {submitted.isBusinessProvisionNotice
                          ? 'Tài khoản doanh nghiệp do tổ chức cấp'
                          : submitted.mode === 'register'
                          ? 'Đã tiếp nhận đăng ký tài khoản'
                          : 'Xác thực thành công'}
                      </h3>
                      <p className="mt-1 text-[13px] font-light leading-relaxed text-warm-white/75">
                        {submitted.message ? (
                          submitted.message
                        ) : (
                          <>
                            Định danh{' '}
                            <span className="font-mono text-luminous-lime">
                              {submitted.identifier}
                            </span>{' '}
                            đã sẵn sàng kết nối vào không gian làm việc VADIRAS FLOW.
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-2.5">
                    {submitted.isBusinessProvisionNotice ? (
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="btn-primary-rect flex-1 py-2.5"
                      >
                        <span>Đăng nhập bằng mã {submitted.identifier}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : submitted.mode === 'register' ? (
                      <Link to="/verify-email" className="btn-primary-rect flex-1 py-2.5">
                        <span>Nhập mã xác minh email</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={onBackToLanding}
                        className="btn-primary-rect flex-1 py-2.5"
                      >
                        <span>Về trang chủ</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={resetSubmission}
                      className="btn-secondary-rect px-4 py-2.5"
                    >
                      Quay lại biểu mẫu
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.form
                  key="auth-form"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  onSubmit={handleSubmit}
                  noValidate
                  className="mt-6 space-y-4"
                >
                  {/* Business Mode: 3-Column Enterprise Credential Row */}
                  <AnimatePresence initial={false}>
                    {isBusiness ? (
                      <motion.div
                        key="business-fields"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
                        className="overflow-hidden"
                      >
                        <div className="grid grid-cols-1 gap-3 pb-1 sm:grid-cols-12">
                          {/* Mã công ty */}
                          <div className="sm:col-span-3">
                            <label
                              htmlFor="auth-company-code"
                              className="mb-1.5 block font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-soft-sage"
                            >
                              {AUTH_COPY.labels.companyCode}
                            </label>
                            <input
                              id="auth-company-code"
                              type="text"
                              value={values.companyCode}
                              onChange={(e) =>
                                updateField('companyCode', e.target.value)
                              }
                              placeholder={AUTH_COPY.placeholders.companyCode}
                              maxLength={8}
                              className={`w-full rounded-lg border bg-[#0C1009] px-3.5 py-2.5 font-mono text-[13.5px] text-pure-white placeholder:text-muted-sage/60 transition-colors focus:outline-none ${
                                errors.companyCode
                                  ? 'border-red-400/70 focus:border-red-400'
                                  : 'border-muted-sage/22 focus:border-luminous-lime/65'
                              }`}
                            />
                          </div>

                          {/* Phòng ban */}
                          <div className="sm:col-span-6">
                            <label
                              htmlFor="auth-department"
                              className="mb-1.5 block font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-soft-sage"
                            >
                              {AUTH_COPY.labels.department}
                            </label>
                            <div className="relative">
                              <select
                                id="auth-department"
                                value={values.department}
                                onChange={(e) =>
                                  updateField('department', e.target.value)
                                }
                                className="w-full appearance-none rounded-lg border border-muted-sage/22 bg-[#0C1009] py-2.5 pr-9 pl-3.5 text-[13.5px] text-pure-white transition-colors focus:border-luminous-lime/65 focus:outline-none"
                              >
                                {AUTH_DEPARTMENTS.map((dept) => (
                                  <option
                                    key={dept.code}
                                    value={dept.code}
                                    className="bg-dark-forest text-pure-white"
                                  >
                                    {dept.label}
                                  </option>
                                ))}
                              </select>
                              <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-soft-sage" />
                            </div>
                          </div>

                          {/* Mã nhân viên */}
                          <div className="sm:col-span-3">
                            <label
                              htmlFor="auth-employee-id"
                              className="mb-1.5 block font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-soft-sage"
                            >
                              {AUTH_COPY.labels.employeeId}
                            </label>
                            <input
                              id="auth-employee-id"
                              type="text"
                              value={values.employeeId}
                              onChange={(e) =>
                                updateField('employeeId', e.target.value)
                              }
                              placeholder={AUTH_COPY.placeholders.employeeId}
                              maxLength={8}
                              className={`w-full rounded-lg border bg-[#0C1009] px-3.5 py-2.5 font-mono text-[13.5px] text-pure-white placeholder:text-muted-sage/60 transition-colors focus:outline-none ${
                                errors.employeeId
                                  ? 'border-red-400/70 focus:border-red-400'
                                  : 'border-muted-sage/22 focus:border-luminous-lime/65'
                              }`}
                            />
                          </div>
                        </div>

                        {errors.companyCode || errors.employeeId ? (
                          <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-red-400">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>{errors.companyCode ?? errors.employeeId}</span>
                          </p>
                        ) : null}
                      </motion.div>
                    ) : null}
                  </AnimatePresence>

                  {/* FULL NAME Field (Personal Registration) */}
                  <AnimatePresence initial={false}>
                    {mode === 'register' && isPersonal ? (
                      <motion.div
                        key="fullname-field"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
                        className="overflow-hidden"
                      >
                        <label
                          htmlFor="auth-full-name"
                          className={`mb-1.5 block font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] ${
                            errors.fullName ? 'text-red-400' : 'text-soft-sage'
                          }`}
                        >
                          {AUTH_COPY.labels.fullName}
                        </label>
                        <input
                          id="auth-full-name"
                          type="text"
                          autoComplete="name"
                          value={values.fullName}
                          onChange={(e) => updateField('fullName', e.target.value)}
                          placeholder={AUTH_COPY.placeholders.fullName}
                          className={`w-full rounded-lg border bg-[#0C1009] px-3.5 py-2.5 text-[13.5px] text-pure-white placeholder:text-muted-sage/60 transition-colors focus:outline-none ${
                            errors.fullName
                              ? 'border-red-400/70 focus:border-red-400'
                              : 'border-muted-sage/22 focus:border-luminous-lime/65'
                          }`}
                        />
                        {errors.fullName ? (
                          <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-red-400">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>{errors.fullName}</span>
                          </p>
                        ) : null}
                      </motion.div>
                    ) : null}
                  </AnimatePresence>

                  {/* EMAIL Field (Always labeled simply "EMAIL" per user requirement) */}
                  <AnimatePresence initial={false}>
                    {requiresEmail ? (
                      <motion.div
                        key="email-field"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
                        className="overflow-hidden"
                      >
                        <label
                          htmlFor="auth-email"
                          className={`mb-1.5 block font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] ${
                            errors.email ? 'text-red-400' : 'text-soft-sage'
                          }`}
                        >
                          {AUTH_COPY.labels.email}
                        </label>
                        <div className="relative">
                          <input
                            id="auth-email"
                            type="email"
                            autoComplete="email"
                            value={values.email}
                            onChange={(e) => updateField('email', e.target.value)}
                            placeholder={AUTH_COPY.placeholders.email}
                            className={`w-full rounded-lg border bg-[#0C1009] py-2.5 pr-10 pl-3.5 text-[13.5px] text-pure-white placeholder:text-muted-sage/60 transition-colors focus:outline-none ${
                              errors.email
                                ? 'border-red-400/70 focus:border-red-400'
                                : 'border-muted-sage/22 focus:border-luminous-lime/65'
                            }`}
                          />
                          {isEmailValid ? (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-luminous-lime"
                            >
                              <CheckCircle2 className="h-4 w-4" strokeWidth={1.8} />
                            </span>
                          ) : null}
                        </div>
                        {errors.email ? (
                          <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-red-400">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>{errors.email}</span>
                          </p>
                        ) : null}
                      </motion.div>
                    ) : null}
                  </AnimatePresence>

                  {/* MẬT KHẨU Field */}
                  <div>
                    <label
                      htmlFor="auth-password"
                      className={`mb-1.5 block font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] ${
                        errors.password ? 'text-red-400' : 'text-soft-sage'
                      }`}
                    >
                      {AUTH_COPY.labels.password}
                    </label>
                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={
                          isRegister ? 'new-password' : 'current-password'
                        }
                        value={values.password}
                        onChange={(e) => updateField('password', e.target.value)}
                        placeholder={AUTH_COPY.placeholders.password}
                        className={`w-full rounded-lg border bg-[#0C1009] py-2.5 pr-10 pl-3.5 text-[13.5px] text-pure-white placeholder:text-muted-sage/60 transition-colors focus:outline-none ${
                          errors.password
                            ? 'border-red-400/70 focus:border-red-400'
                            : 'border-muted-sage/22 focus:border-luminous-lime/65'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={togglePasswordVisibility}
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute top-1/2 right-3 -translate-y-1/2 text-soft-sage/75 transition-colors hover:text-pure-white"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" strokeWidth={1.7} />
                        ) : (
                          <Eye className="h-4 w-4" strokeWidth={1.7} />
                        )}
                      </button>
                    </div>

                    {errors.password ? (
                      <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-red-400">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>{errors.password}</span>
                      </p>
                    ) : isRegister ? (
                      <p className="mt-2 flex items-center gap-1.5 text-[11.5px] font-light text-soft-sage/75">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-luminous-lime/80" />
                        <span>{AUTH_COPY.passwordHint}</span>
                      </p>
                    ) : null}
                  </div>

                  {/* Server Error Banner */}
                  {serverError ? (
                    <div className="flex items-start gap-2 rounded-xl border border-red-400/45 bg-red-500/15 px-3.5 py-2.5 text-[12.5px] text-red-200">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{serverError}</span>
                    </div>
                  ) : null}

                  {/* Primary Crisp White Full-Width CTA */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="btn-primary-rect group w-full py-3 text-[13.5px] disabled:opacity-50"
                    >
                      <span>{isSubmitting ? 'Đang xử lý...' : submitLabel}</span>
                      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </button>
                  </div>

                  {/* Footer Mode Switch & Legal Note */}
                  <div className="pt-3 text-center">
                    <p className="text-[13px] font-light text-warm-white/70">
                      {isRegister
                        ? AUTH_COPY.footer.hasAccount
                        : AUTH_COPY.footer.noAccount}{' '}
                      <button
                        type="button"
                        onClick={toggleMode}
                        className="font-normal text-luminous-lime transition-colors hover:text-pure-white"
                      >
                        {isRegister
                          ? AUTH_COPY.footer.loginAction
                          : AUTH_COPY.footer.registerAction}
                      </button>
                    </p>

                    <p className="mx-auto mt-3 max-w-sm text-[11px] font-light leading-relaxed text-muted-sage/80">
                      {AUTH_COPY.footer.termsPrefix}
                      <span className="underline decoration-muted-sage/45 underline-offset-2">
                        {AUTH_COPY.footer.termsLink}
                      </span>
                      {AUTH_COPY.footer.termsJoin}
                      <span className="underline decoration-muted-sage/45 underline-offset-2">
                        {AUTH_COPY.footer.privacyLink}
                      </span>
                      {AUTH_COPY.footer.termsSuffix}
                    </p>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </div>
    </div>
  );
};
