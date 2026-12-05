/**
 * VADIRAS FLOW — Auth, Context Switcher & Account Management API Adapter
 * Strictly matches FastAPI Backend Core `/api/v1/auth/*` (`extra="forbid"` safe payloads).
 */

import type { JwtScope } from '../types/backend';
import {
  apiRequest,
  clearAllClientAuthState,
  setStoredSession,
  type StoredAuthSession,
} from './client';

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in_seconds?: number;
  scope?: JwtScope;
}

export interface GenericAcceptedOut {
  accepted?: boolean;
  message: string;
}

export interface EmailVerificationStatusOut {
  email: string;
  email_verified: boolean;
}

export interface UserContextsOut {
  personal_workspace: { workspace_id: string; name: string } | null;
  organizations: {
    organization_id: string;
    organization_slug: string;
    organization_name: string;
    membership_id: string;
    user_kind: string;
    roles: string[];
  }[];
  customer_projects: {
    project_id: string;
    project_code: string;
    project_name: string;
    organization_id: string;
    organization_name: string;
    project_role: 'CUSTOMER_ADMIN' | 'CUSTOMER_MEMBER' | 'CUSTOMER_VIEWER';
  }[];
}

function saveTokenSession(
  res: TokenResponse,
  fallbackScope: JwtScope,
  organizationSlug?: string | null,
): StoredAuthSession {
  const session: StoredAuthSession = {
    scope: res.scope ?? fallbackScope,
    accessToken: res.access_token,
    refreshToken: res.refresh_token,
    organizationSlug: organizationSlug ?? null,
  };
  setStoredSession(session);
  return session;
}

export async function loginPersonal(body: {
  email: string;
  password: string;
}): Promise<StoredAuthSession> {
  const res = await apiRequest<TokenResponse>('/auth/personal/login', {
    method: 'POST',
    body: { email: body.email.trim(), password: body.password },
    skipAuthRefresh: true,
  });
  return saveTokenSession(res, 'personal');
}

export async function loginCustomerAccount(body: {
  email: string;
  password: string;
}): Promise<StoredAuthSession> {
  const res = await apiRequest<TokenResponse>('/auth/account/login', {
    method: 'POST',
    body: { email: body.email.trim(), password: body.password },
    skipAuthRefresh: true,
  });
  return saveTokenSession(res, 'user');
}

export async function loginEnterprise(body: {
  email?: string;
  login_code?: string;
  password: string;
  organization_slug?: string;
}): Promise<StoredAuthSession> {
  const payload: Record<string, string> = { password: body.password };
  if (body.email?.trim()) payload.email = body.email.trim();
  if (body.login_code?.trim()) payload.login_code = body.login_code.trim();
  if (body.organization_slug?.trim()) payload.organization_slug = body.organization_slug.trim();

  const res = await apiRequest<TokenResponse>('/auth/login', {
    method: 'POST',
    body: payload,
    skipAuthRefresh: true,
  });
  return saveTokenSession(res, 'enterprise', body.organization_slug);
}

export async function registerPersonal(body: {
  full_name: string;
  email: string;
  password: string;
}): Promise<GenericAcceptedOut> {
  return apiRequest<GenericAcceptedOut>('/auth/personal/register', {
    method: 'POST',
    body: {
      full_name: body.full_name.trim(),
      email: body.email.trim(),
      password: body.password,
    },
    skipAuthRefresh: true,
  });
}

export async function registerCustomerAccount(body: {
  full_name: string;
  email: string;
  password: string;
}): Promise<GenericAcceptedOut> {
  return apiRequest<GenericAcceptedOut>('/auth/account/register', {
    method: 'POST',
    body: {
      full_name: body.full_name.trim(),
      email: body.email.trim(),
      password: body.password,
    },
    skipAuthRefresh: true,
  });
}

export async function verifyEmailToken(token: string): Promise<EmailVerificationStatusOut> {
  return apiRequest<EmailVerificationStatusOut>('/auth/email-verification/verify', {
    method: 'POST',
    body: { token: token.trim() },
  });
}

export async function resendEmailVerification(): Promise<GenericAcceptedOut> {
  return apiRequest<GenericAcceptedOut>('/auth/email-verification/resend', {
    method: 'POST',
    body: {},
  });
}

export async function requestPasswordReset(email: string): Promise<GenericAcceptedOut> {
  return apiRequest<GenericAcceptedOut>('/auth/password-reset/request', {
    method: 'POST',
    body: { email: email.trim() },
    skipAuthRefresh: true,
  });
}

export async function confirmPasswordReset(body: {
  token: string;
  new_password: string;
}): Promise<GenericAcceptedOut> {
  return apiRequest<GenericAcceptedOut>('/auth/password-reset/confirm', {
    method: 'POST',
    body: { token: body.token.trim(), new_password: body.new_password },
    skipAuthRefresh: true,
  });
}

export async function changeAccountEmail(body: {
  new_email: string;
  current_password: string;
}): Promise<EmailVerificationStatusOut> {
  return apiRequest<EmailVerificationStatusOut>('/auth/account/email', {
    method: 'PATCH',
    body: { new_email: body.new_email.trim(), current_password: body.current_password },
  });
}

export async function changeAccountPassword(body: {
  current_password: string;
  new_password: string;
}): Promise<GenericAcceptedOut> {
  const res = await apiRequest<GenericAcceptedOut>('/auth/password/change', {
    method: 'POST',
    body: {
      current_password: body.current_password,
      new_password: body.new_password,
    },
  });
  // Backend revokes all refresh tokens — force local session wipe immediately
  clearAllClientAuthState();
  return res;
}

export async function logoutAllPersonalDevices(): Promise<GenericAcceptedOut> {
  const res = await apiRequest<GenericAcceptedOut>('/auth/personal/logout-all', {
    method: 'POST',
    body: {},
  });
  clearAllClientAuthState();
  return res;
}

export async function fetchUserContexts(): Promise<UserContextsOut> {
  return apiRequest<UserContextsOut>('/auth/contexts');
}

export async function switchAuthContext(params: {
  target_scope: JwtScope;
  organization_slug?: string | null;
}): Promise<StoredAuthSession> {
  const payload: Record<string, string | null> = {
    target_scope: params.target_scope,
  };
  if (params.organization_slug !== undefined) {
    payload.organization_slug = params.organization_slug;
  }
  const res = await apiRequest<TokenResponse>('/auth/contexts/switch', {
    method: 'POST',
    body: payload,
  });
  return saveTokenSession(res, params.target_scope, params.organization_slug);
}
