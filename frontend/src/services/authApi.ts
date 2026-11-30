/**
 * Lớp gọi API xác thực thật tới Backend VADIRAS FLOW (`/api/v1/auth/*` và `/api/v1/personal/*`).
 */

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
).replace(/\/+$/, '');

export interface DepartmentProfile {
  id: string;
  organization_id: string;
  code: string;
  short_code: string | null;
  name: string;
  description: string;
  is_active: boolean;
}

export interface EnterpriseActorProfile {
  scope: 'enterprise';
  user_id: string;
  membership_id: string;
  organization_id: string;
  organization_slug: string;
  organization_code: string | null;
  employee_code: string | null;
  login_code: string | null;
  email: string;
  full_name: string;
  user_kind: string;
  customer_account_ref: string | null;
  department: DepartmentProfile | null;
  roles: string[];
  permissions: string[];
}

export interface PersonalActorProfile {
  scope: 'personal';
  user_id: string;
  email: string;
  full_name: string;
  workspace_id: string;
  workspace_name: string;
}

export type AuthenticatedSession = {
  accessToken: string;
  refreshToken: string;
  profile: EnterpriseActorProfile | PersonalActorProfile;
};

interface TokenPairResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in_seconds: number;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(
  path: string,
  options: {
    method?: string;
    body?: Record<string, unknown>;
    token?: string;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      `Không kết nối được tới máy chủ Backend (${API_BASE_URL}). Hãy kiểm tra Docker hoặc Uvicorn cổng 8000.`
    );
  }

  const text = await response.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const errObj = (parsed?.error as Record<string, unknown> | undefined) || undefined;
    const code = String(errObj?.code || `HTTP_${response.status}`);
    const message = String(
      errObj?.message || parsed?.detail || response.statusText || 'Yêu cầu thất bại.'
    );
    throw new ApiError(response.status, code, message);
  }

  return parsed as T;
}

export async function loginWithEnterpriseCode(
  loginCode: string,
  password: string
): Promise<AuthenticatedSession> {
  const tokens = await requestJson<TokenPairResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: {
      login_code: loginCode.trim().toUpperCase(),
      password,
    },
  });
  const me = await requestJson<Omit<EnterpriseActorProfile, 'scope'>>('/api/v1/auth/me', {
    token: tokens.access_token,
  });
  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    profile: { ...me, scope: 'enterprise' },
  };
}

export async function loginWithEmail(
  email: string,
  password: string
): Promise<AuthenticatedSession> {
  // Ưu tiên đăng nhập tài khoản Personal độc lập; nếu chưa có thì tự động thử đăng nhập tổ chức (khách hàng/email)
  try {
    const tokens = await requestJson<TokenPairResponse>('/api/v1/auth/personal/login', {
      method: 'POST',
      body: { email: email.trim().toLowerCase(), password },
    });
    const me = await requestJson<Record<string, unknown>>('/api/v1/personal/me', {
      token: tokens.access_token,
    });
    const ws = (me.workspace as Record<string, unknown> | undefined) || {};
    const usr = (me.user as Record<string, unknown> | undefined) || me;
    return {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      profile: {
        scope: 'personal',
        user_id: String(usr.id || me.user_id || ''),
        email: String(usr.email || me.email || email),
        full_name: String(usr.full_name || me.full_name || ''),
        workspace_id: String(ws.id || me.workspace_id || ''),
        workspace_name: String(ws.name || me.workspace_name || 'Personal Workspace'),
      },
    };
  } catch (personalErr) {
    if (personalErr instanceof ApiError && personalErr.status === 0) {
      throw personalErr;
    }
    const tokens = await requestJson<TokenPairResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: { email: email.trim().toLowerCase(), password },
    });
    const me = await requestJson<Omit<EnterpriseActorProfile, 'scope'>>('/api/v1/auth/me', {
      token: tokens.access_token,
    });
    return {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      profile: { ...me, scope: 'enterprise' },
    };
  }
}

export async function registerPersonalAccount(payload: {
  fullName: string;
  email: string;
  password: string;
}): Promise<AuthenticatedSession> {
  const tokens = await requestJson<TokenPairResponse>('/api/v1/auth/personal/register', {
    method: 'POST',
    body: {
      full_name: payload.fullName.trim(),
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
    },
  });
  const me = await requestJson<Record<string, unknown>>('/api/v1/personal/me', {
    token: tokens.access_token,
  });
  const ws = (me.workspace as Record<string, unknown> | undefined) || {};
  const usr = (me.user as Record<string, unknown> | undefined) || me;
  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    profile: {
      scope: 'personal',
      user_id: String(usr.id || me.user_id || ''),
      email: String(usr.email || me.email || payload.email),
      full_name: String(usr.full_name || me.full_name || payload.fullName),
      workspace_id: String(ws.id || me.workspace_id || ''),
      workspace_name: String(ws.name || me.workspace_name || 'Personal Workspace'),
    },
  };
}

export async function logoutSession(session: AuthenticatedSession): Promise<void> {
  const endpoint =
    session.profile.scope === 'personal'
      ? '/api/v1/auth/personal/logout'
      : '/api/v1/auth/logout';
  try {
    await requestJson<unknown>(endpoint, {
      method: 'POST',
      body: { refresh_token: session.refreshToken },
      token: session.accessToken,
    });
  } catch {
    // Luôn dọn phiên phía trình duyệt kể cả khi token đã hết hạn
  }
}
