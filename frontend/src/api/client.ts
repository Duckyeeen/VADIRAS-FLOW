/**
 * VADIRAS FLOW — Portable API, Auth Storage & Authenticated SSE Adapter
 * Aligned 100% with FastAPI Backend Core `/api/v1`:
 * - Unified error envelope: { error: { code, message, details, correlation_id } }
 * - Scope-aware JWT storage, refresh & logout (`enterprise`, `user`, `personal`)
 * - Automatic Idempotency-Key generation & 200/201/202 handling
 * - Authenticated SSE via fetch ReadableStream (never native EventSource)
 */

import type { JwtScope } from '../types/backend';

export const API_CONFIG = {
  baseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1',
  useMockData: (import.meta.env.VITE_USE_MOCK_DATA ?? 'true') !== 'false',
} as const;

export interface BackendErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    details?: unknown[];
    correlation_id?: string;
  };
  detail?: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown[];
  readonly correlationId?: string;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    details?: unknown[];
    correlationId?: string;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.details = params.details ?? [];
    this.correlationId = params.correlationId;
  }
}

export interface StoredAuthSession {
  scope: JwtScope;
  accessToken: string;
  refreshToken: string;
  organizationSlug?: string | null;
}

const SESSION_KEY = 'vadiras_auth_session_v1';

export function getStoredSession(): StoredAuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredAuthSession;
  } catch {
    return null;
  }
}

export function setStoredSession(session: StoredAuthSession | null): void {
  try {
    if (!session) {
      window.sessionStorage.removeItem(SESSION_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage quota/privacy errors
  }
}

export function clearAllClientAuthState(): void {
  setStoredSession(null);
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export function getErrorUserMessage(err: unknown): {
  title: string;
  description?: string;
  code?: string;
} {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'REFRESH_TOKEN_REUSED':
      case 'INVALID_REFRESH_TOKEN':
      case 'REFRESH_TOKEN_EXPIRED':
        return {
          code: err.code,
          title: 'Phiên đăng nhập đã hết hạn',
          description: 'Vui lòng đăng nhập lại để tiếp tục làm việc.',
        };
      case 'EMAIL_VERIFICATION_REQUIRED':
        return {
          code: err.code,
          title: 'Cần xác minh email để tiếp tục',
          description: 'Vui lòng kiểm tra hộp thư hoặc bấm "Gửi lại email xác minh".',
        };
      case 'EMAIL_VERIFICATION_RATE_LIMITED':
        return {
          code: err.code,
          title: 'Bạn vừa gửi yêu cầu xác minh email',
          description: 'Vui lòng đợi một lát trước khi gửi lại.',
        };
      case 'SELF_APPROVAL_FORBIDDEN':
        return {
          code: err.code,
          title: 'Không thể tự phê duyệt yêu cầu của chính mình',
          description: 'Vui lòng chuyển cho người có thẩm quyền khác xác nhận.',
        };
      case 'APPROVER_ROLE_INSUFFICIENT':
      case 'PERMISSION_DENIED':
        return {
          code: err.code,
          title: 'Bạn chưa có quyền thực hiện thao tác này',
          description: 'Liên hệ quản trị viên nếu bạn cần được cấp thêm quyền.',
        };
      case 'PERSONAL_NODE_FORBIDDEN':
        return {
          code: err.code,
          title: 'Quy trình cá nhân chỉ hỗ trợ các bước an toàn',
          description: 'Bước kết nối hệ thống doanh nghiệp không khả dụng trong không gian cá nhân.',
        };
      case 'PARAMETER_HASH_MISMATCH':
      case 'APPROVAL_ALREADY_DECIDED':
      case 'APPROVAL_EXPIRED':
        return {
          code: err.code,
          title: 'Yêu cầu phê duyệt đã thay đổi hoặc hết hạn',
          description: 'Hệ thống đang làm mới dữ liệu mới nhất trước khi quyết định.',
        };
      case 'NOT_FOUND':
      case 'REQUEST_NOT_FOUND':
      case 'WORKFLOW_RUN_NOT_FOUND':
        return {
          code: err.code,
          title: 'Không tìm thấy dữ liệu yêu cầu',
          description: 'Nội dung này có thể đã được đóng hoặc không thuộc phạm vi của bạn.',
        };
      case 'VALIDATION_ERROR':
        return {
          code: err.code,
          title: 'Thông tin nhập vào chưa đúng định dạng',
          description: 'Vui lòng kiểm tra lại các trường bắt buộc và thử lại.',
        };
      default:
        return {
          code: err.code,
          title: err.message || 'Không thể xử lý yêu cầu lúc này',
        };
    }
  }
  return {
    title: err instanceof Error ? err.message : 'Đã xảy ra sự cố ngoài ý muốn',
  };
}

const REFRESH_ENDPOINT_BY_SCOPE: Record<JwtScope, string> = {
  enterprise: '/auth/refresh',
  user: '/auth/account/refresh',
  personal: '/auth/personal/refresh',
};

const LOGOUT_ENDPOINT_BY_SCOPE: Record<JwtScope, string> = {
  enterprise: '/auth/logout',
  user: '/auth/account/logout',
  personal: '/auth/personal/logout',
};

let onSessionRevokedHandler: ((reason?: string) => void) | null = null;

export function registerSessionRevokedHandler(fn: (reason?: string) => void): void {
  onSessionRevokedHandler = fn;
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  const payload = (await response.json().catch(() => ({}))) as BackendErrorEnvelope;
  const code = payload.error?.code || `HTTP_${response.status}`;
  const message =
    payload.error?.message ||
    (typeof payload.detail === 'string' ? payload.detail : `HTTP ${response.status}`);
  return new ApiError({
    status: response.status,
    code,
    message,
    details: Array.isArray(payload.error?.details) ? payload.error.details : [],
    correlationId: payload.error?.correlation_id,
  });
}

let activeRefreshPromise: Promise<StoredAuthSession | null> | null = null;
let activeRefreshSourceToken: string | null = null;

async function performRefreshAccessToken(session: StoredAuthSession): Promise<StoredAuthSession | null> {
  const refreshPath = REFRESH_ENDPOINT_BY_SCOPE[session.scope];
  const res = await fetch(`${API_CONFIG.baseUrl}${refreshPath}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ refresh_token: session.refreshToken }),
  });

  if (!res.ok) {
    const err = await parseErrorResponse(res);
    if (
      err.code === 'REFRESH_TOKEN_REUSED' ||
      err.code === 'INVALID_REFRESH_TOKEN' ||
      err.code === 'REFRESH_TOKEN_EXPIRED'
    ) {
      clearAllClientAuthState();
      onSessionRevokedHandler?.(err.code);
    }
    return null;
  }

  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    scope?: JwtScope;
  };

  const next: StoredAuthSession = {
    scope: data.scope ?? session.scope,
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? session.refreshToken,
    organizationSlug: session.organizationSlug,
  };
  setStoredSession(next);
  return next;
}

async function tryRefreshAccessToken(session: StoredAuthSession): Promise<StoredAuthSession | null> {
  // Single-flight refresh lock prevents concurrent 401 calls from reusing a rotated refresh token
  const current = getStoredSession();
  if (current && current.accessToken !== session.accessToken && current.scope === session.scope) {
    return current;
  }
  if (activeRefreshPromise && activeRefreshSourceToken === session.refreshToken) {
    return activeRefreshPromise;
  }
  activeRefreshSourceToken = session.refreshToken;
  activeRefreshPromise = performRefreshAccessToken(session).finally(() => {
    activeRefreshPromise = null;
    activeRefreshSourceToken = null;
  });
  return activeRefreshPromise;
}

export async function logoutCurrentScope(): Promise<void> {
  const session = getStoredSession();
  if (session && !API_CONFIG.useMockData) {
    const path = LOGOUT_ENDPOINT_BY_SCOPE[session.scope];
    await fetch(`${API_CONFIG.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({ refresh_token: session.refreshToken }),
    }).catch(() => undefined);
  }
  clearAllClientAuthState();
}

export async function apiRequest<T>(
  path: string,
  options?: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    token?: string;
    body?: unknown;
    idempotencyKey?: string;
    signal?: AbortSignal;
    skipAuthRefresh?: boolean;
  }
): Promise<T> {
  const stored = getStoredSession();
  const activeToken = options?.token ?? stored?.accessToken;

  const buildHeaders = (token?: string): Record<string, string> => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (options?.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (options?.idempotencyKey) {
      headers['Idempotency-Key'] = options.idempotencyKey;
    }
    return headers;
  };

  let response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
    method: options?.method ?? 'GET',
    headers: buildHeaders(activeToken),
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options?.signal,
  });

  if (response.status === 401 && stored && !options?.skipAuthRefresh) {
    const refreshed = await tryRefreshAccessToken(stored);
    if (refreshed) {
      response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
        method: options?.method ?? 'GET',
        headers: buildHeaders(refreshed.accessToken),
        body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: options?.signal,
      });
    }
  }

  if (!response.ok) {
    const apiErr = await parseErrorResponse(response);
    if (
      apiErr.status === 401 &&
      (apiErr.code === 'REFRESH_TOKEN_REUSED' ||
        apiErr.code === 'TOKEN_EXPIRED' ||
        apiErr.code === 'ACTOR_INACTIVE')
    ) {
      clearAllClientAuthState();
      onSessionRevokedHandler?.(apiErr.code);
    }
    throw apiErr;
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

export interface AuthenticatedSSEParams {
  /** Direct API path (e.g. `/workflow-runs/{id}/events`). Optional if `runId` is provided. */
  path?: string;
  runId?: string;
  scope?: 'enterprise' | 'personal';
  token?: string;
  signal: AbortSignal;
  /** Interval in ms between reconnect/poll cycles (default 4000ms). */
  pollingIntervalMs?: number;
  /** Initial `Last-Event-ID` header value when resuming a stream. */
  initialLastEventId?: string;
  /** Use `?once=true` polling cycle (default true because backend SSE closes after ~1s / 3 events). */
  useOncePolling?: boolean;
  onEvent: (eventType: string, payload: unknown, eventId?: string) => void;
  onStateChange?: (state: 'connecting' | 'live' | 'reconnecting' | 'disconnected') => void;
  onError?: (error: unknown) => void;
}

function sleepWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      resolve();
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function buildSseUrl(basePath: string, once: boolean): string {
  const separator = basePath.includes('?') ? '&' : '?';
  const hasOnce = /[?&]once=/.test(basePath);
  const pathWithOnce = hasOnce ? basePath : `${basePath}${separator}once=${once ? 'true' : 'false'}`;
  return `${API_CONFIG.baseUrl}${pathWithOnce}`;
}

/**
 * Authenticated SSE stream reader using fetch ReadableStream (never native EventSource).
 * - Sends `Authorization: Bearer <token>` and `Last-Event-ID` on reconnects
 * - Automatically deduplicates events by SSE `id:` or JSON `event_id`/`id` via `seenEventIds`
 * - Supports clean reconnect / `?once=true` polling (default `pollingIntervalMs = 4000`)
 *   because Backend Core SSE closes after ~1s / 3 events.
 */
export async function openAuthenticatedSSE(params: AuthenticatedSSEParams): Promise<void> {
  const basePath =
    params.path ??
    (params.scope === 'personal'
      ? `/personal/workflow-runs/${params.runId ?? ''}/events`
      : `/workflow-runs/${params.runId ?? ''}/events`);

  const pollingIntervalMs = Math.max(500, params.pollingIntervalMs ?? 4000);
  const useOncePolling = params.useOncePolling ?? true;
  const seenEventIds = new Set<string>();
  let lastEventId = params.initialLastEventId ?? '';
  let isFirstAttempt = true;

  const rememberEventId = (id: string): boolean => {
    if (seenEventIds.has(id)) return false;
    seenEventIds.add(id);
    if (seenEventIds.size > 2000) {
      const oldest = seenEventIds.values().next().value;
      if (oldest !== undefined) seenEventIds.delete(oldest);
    }
    return true;
  };

  while (!params.signal.aborted) {
    const stored = getStoredSession();
    let token = params.token ?? stored?.accessToken ?? '';
    const url = buildSseUrl(basePath, useOncePolling);

    if (isFirstAttempt) {
      params.onStateChange?.('connecting');
    }

    const buildHeaders = (bearer: string): Record<string, string> => {
      const headers: Record<string, string> = {
        Accept: 'text/event-stream',
      };
      if (bearer) {
        headers.Authorization = `Bearer ${bearer}`;
      }
      if (lastEventId) {
        headers['Last-Event-ID'] = lastEventId;
      }
      return headers;
    };

    try {
      let res = await fetch(url, {
        headers: buildHeaders(token),
        signal: params.signal,
      });

      if (res.status === 401 && stored && !params.token) {
        const refreshed = await tryRefreshAccessToken(stored);
        if (refreshed) {
          token = refreshed.accessToken;
          res = await fetch(url, {
            headers: buildHeaders(token),
            signal: params.signal,
          });
        }
      }

      if (!res.ok || !res.body) {
        const apiErr = await parseErrorResponse(res);
        params.onError?.(apiErr);
        if (apiErr.status === 401 || apiErr.status === 403 || apiErr.status === 404) {
          params.onStateChange?.('disconnected');
          throw apiErr;
        }
        params.onStateChange?.('reconnecting');
        isFirstAttempt = false;
        await sleepWithAbort(pollingIntervalMs, params.signal);
        continue;
      }

      isFirstAttempt = false;
      params.onStateChange?.('live');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      try {
        while (!params.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() ?? '';
          for (const block of blocks) {
            let eventName = 'message';
            let blockEventId = '';
            const dataLines: string[] = [];
            for (const rawLine of block.split(/\r?\n/)) {
              const line = rawLine.trimEnd();
              if (line.startsWith('id:')) {
                blockEventId = line.slice(3).trim();
              } else if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim());
              }
            }
            const dataLine = dataLines.join('\n');
            if (!dataLine) continue;

            let parsedPayload: unknown = dataLine;
            try {
              parsedPayload = JSON.parse(dataLine);
            } catch {
              parsedPayload = dataLine;
            }

            let resolvedEventId = blockEventId;
            if (!resolvedEventId && parsedPayload && typeof parsedPayload === 'object') {
              const obj = parsedPayload as Record<string, unknown>;
              const candidate = obj.event_id ?? obj.id;
              if (typeof candidate === 'string' && candidate.trim()) {
                resolvedEventId = candidate.trim();
              } else if (typeof candidate === 'number') {
                resolvedEventId = String(candidate);
              }
            }

            if (resolvedEventId) {
              lastEventId = resolvedEventId;
              if (!rememberEventId(resolvedEventId)) {
                continue;
              }
            }

            params.onEvent(eventName, parsedPayload, resolvedEventId || undefined);
          }
        }
      } finally {
        reader.releaseLock();
      }
    } catch (err) {
      if (params.signal.aborted) {
        break;
      }
      if (err instanceof ApiError && (err.status === 401 || err.status === 403 || err.status === 404)) {
        params.onStateChange?.('disconnected');
        throw err;
      }
      params.onError?.(err);
      params.onStateChange?.('reconnecting');
    }

    if (params.signal.aborted) break;
    await sleepWithAbort(pollingIntervalMs, params.signal);
  }

  params.onStateChange?.('disconnected');
}

/**
 * Convenience wrapper for Enterprise/Personal workflow run event streams.
 */
export async function streamWorkflowRunEvents(params: {
  runId: string;
  scope?: 'enterprise' | 'personal';
  token?: string;
  signal: AbortSignal;
  pollingIntervalMs?: number;
  initialLastEventId?: string;
  useOncePolling?: boolean;
  onEvent: (eventType: string, payload: unknown, eventId?: string) => void;
  onStateChange?: (state: 'connecting' | 'live' | 'reconnecting' | 'disconnected') => void;
  onError?: (error: unknown) => void;
}): Promise<void> {
  return openAuthenticatedSSE(params);
}
