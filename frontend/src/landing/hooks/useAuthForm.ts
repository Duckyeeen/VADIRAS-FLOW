import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  loginCustomerAccount,
  loginEnterprise,
  loginPersonal,
  registerPersonal,
} from '../../api/auth';
import { API_CONFIG, ApiError, getErrorUserMessage } from '../../api/client';
import {
  AUTH_COPY,
  AUTH_DEPARTMENTS,
  type AccountType,
  type AuthMode,
} from '../data/authData';

export interface AuthFormValues {
  fullName: string;
  companyCode: string;
  department: string;
  employeeId: string;
  email: string;
  password: string;
}

export interface AuthFormErrors {
  fullName?: string;
  companyCode?: string;
  employeeId?: string;
  email?: string;
  password?: string;
}

export interface AuthSuccessSummary {
  readonly mode: AuthMode;
  readonly accountType: AccountType;
  readonly identifier: string;
  readonly email?: string;
  readonly message?: string;
  readonly isBusinessProvisionNotice?: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function deriveFullNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? 'User';
  const cleaned = local
    .replace(/[._-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return cleaned.length >= 2 ? cleaned : 'VADIRAS User';
}

export function useAuthForm(
  initialMode: AuthMode = 'register',
  onAuthenticated?: (targetPath: string) => void
) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [accountType, setAccountType] = useState<AccountType>('personal');
  const [showPassword, setShowPassword] = useState(false);
  const [values, setValues] = useState<AuthFormValues>({
    fullName: '',
    companyCode: 'VDR',
    department: AUTH_DEPARTMENTS[0].code,
    employeeId: '0002',
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<AuthFormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<AuthSuccessSummary | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setErrors({});
    setServerError(null);
    setSubmitted(null);
  }, [initialMode]);

  const isEmailValid = useMemo(
    () => EMAIL_PATTERN.test(values.email.trim()),
    [values.email]
  );

  const requiresEmail = accountType === 'personal' || mode === 'register';

  const updateField = useCallback(
    <K extends keyof AuthFormValues>(field: K, value: AuthFormValues[K]) => {
      setValues((prev) => ({
        ...prev,
        [field]: field === 'companyCode' ? String(value).toUpperCase() : value,
      }));
      setErrors((prev) => ({ ...prev, [field]: undefined }));
      setServerError(null);
    },
    []
  );

  const switchMode = useCallback((nextMode: AuthMode) => {
    setMode(nextMode);
    setErrors({});
    setServerError(null);
    setSubmitted(null);
  }, []);

  const toggleMode = useCallback(() => {
    setMode((prev) => (prev === 'register' ? 'login' : 'register'));
    setErrors({});
    setServerError(null);
    setSubmitted(null);
  }, []);

  const selectAccountType = useCallback((nextType: AccountType) => {
    setAccountType(nextType);
    setErrors({});
    setServerError(null);
    setSubmitted(null);
  }, []);

  const togglePasswordVisibility = useCallback(() => {
    setShowPassword((prev) => !prev);
  }, []);

  const resetSubmission = useCallback(() => {
    setSubmitted(null);
    setServerError(null);
  }, []);

  const handleSubmit = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setServerError(null);
      const nextErrors: AuthFormErrors = {};

      if (mode === 'register' && accountType === 'personal') {
        if (values.fullName.trim().length < 2) {
          nextErrors.fullName = AUTH_COPY.errors.fullNameRequired;
        }
      }

      if (accountType === 'business') {
        if (!values.companyCode.trim()) {
          nextErrors.companyCode = AUTH_COPY.errors.companyRequired;
        }
        if (!values.employeeId.trim()) {
          nextErrors.employeeId = AUTH_COPY.errors.employeeRequired;
        }
      }

      if (requiresEmail) {
        if (!values.email.trim()) {
          nextErrors.email = AUTH_COPY.errors.emailRequired;
        } else if (!EMAIL_PATTERN.test(values.email.trim())) {
          nextErrors.email = AUTH_COPY.errors.emailInvalid;
        }
      }

      if (!values.password) {
        nextErrors.password = AUTH_COPY.errors.passwordRequired;
      } else if (mode === 'register' && values.password.length < 12) {
        nextErrors.password = AUTH_COPY.errors.passwordTooShort;
      }

      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        return;
      }

      const identifier =
        accountType === 'business'
          ? `${values.companyCode.trim().toUpperCase()}-${values.department}-${values.employeeId.trim().toUpperCase()}`
          : values.email.trim();

      if (API_CONFIG.useMockData) {
        if (mode === 'login' && onAuthenticated) {
          onAuthenticated(
            accountType === 'business' ? '/business/dashboard' : '/personal/overview'
          );
          return;
        }
        setSubmitted({
          mode,
          accountType,
          identifier,
          email: requiresEmail ? values.email.trim() : undefined,
        });
        return;
      }

      // Live Backend API mode
      setIsSubmitting(true);
      try {
        if (mode === 'register') {
          if (mode === 'register' && accountType === 'personal') {
        if (values.fullName.trim().length < 2) {
          nextErrors.fullName = AUTH_COPY.errors.fullNameRequired;
        }
      }

      if (accountType === 'business') {
            setSubmitted({
              mode,
              accountType,
              identifier,
              email: values.email.trim(),
              isBusinessProvisionNotice: true,
              message:
                'Tài khoản nhân sự doanh nghiệp được cấp trực tiếp bởi Quản trị viên tổ chức theo quy chuẩn RBAC. Nếu bạn đã được cấp mã định danh này, hãy chuyển sang Đăng nhập doanh nghiệp.',
            });
            return;
          }

          const resolvedFullName =
            values.fullName.trim().length >= 2
              ? values.fullName.trim()
              : deriveFullNameFromEmail(values.email.trim());
          const res = await registerPersonal({
            full_name: resolvedFullName,
            email: values.email.trim(),
            password: values.password,
          });
          setSubmitted({
            mode,
            accountType,
            identifier,
            email: values.email.trim(),
            message:
              res.message ||
              'Yêu cầu đăng ký đã được tiếp nhận. Vui lòng kiểm tra hộp thư để xác minh địa chỉ email của bạn.',
          });
          return;
        }

        // Login mode
        if (accountType === 'business') {
          await loginEnterprise({
            login_code: identifier,
            password: values.password,
          });
          if (onAuthenticated) {
            onAuthenticated('/business/dashboard');
            return;
          }
        } else {
          // Personal / Customer unified login: try Personal first, fallback to Customer Account
          try {
            await loginPersonal({
              email: values.email.trim(),
              password: values.password,
            });
            if (onAuthenticated) {
              onAuthenticated('/personal/overview');
              return;
            }
          } catch (personalErr) {
            if (personalErr instanceof ApiError && personalErr.status === 401) {
              await loginCustomerAccount({
                email: values.email.trim(),
                password: values.password,
              });
              if (onAuthenticated) {
                onAuthenticated('/customer/projects');
                return;
              }
            } else {
              throw personalErr;
            }
          }
        }

        setSubmitted({
          mode,
          accountType,
          identifier,
          email: requiresEmail ? values.email.trim() : undefined,
        });
      } catch (err) {
        const parsed = getErrorUserMessage(err);
        setServerError(
          parsed.description ? `${parsed.title} — ${parsed.description}` : parsed.title
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [accountType, mode, onAuthenticated, requiresEmail, values]
  );

  const submitLabel = useMemo(() => {
    if (mode === 'register') {
      return accountType === 'business'
        ? AUTH_COPY.submitLabels.registerBusiness
        : AUTH_COPY.submitLabels.registerPersonal;
    }
    return accountType === 'business'
      ? AUTH_COPY.submitLabels.loginBusiness
      : AUTH_COPY.submitLabels.loginPersonal;
  }, [accountType, mode]);

  return {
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
  };
}
