export const API_BASE = "/api/backend";

export const GATEWAY_BASE =
  process.env.NEXT_PUBLIC_GATEWAY_URL ?? "http://localhost:8080";

const ORG_KEY = "agenttrust.org_id";
const CSRF_COOKIE = "agenttrust_csrf";

export class ApiError extends Error {
  status: number;
  code: string;
  details: Record<string, unknown>;

  constructor(message: string, status: number, code = "HTTP_ERROR", details: Record<string, unknown> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

export function getOrgId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ORG_KEY);
}

export function setOrgId(orgId: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ORG_KEY, orgId);
}

/** Clear non-sensitive client state. Session cookies are cleared by the server. */
export function clearSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ORG_KEY);
}

type ApiOptions = {
  method?: string;
  body?: unknown;
  auth?: boolean;
  orgScoped?: boolean;
  headers?: Record<string, string>;
  redirectOnAuthError?: boolean;
};

let refreshPromise: Promise<boolean> | null = null;

/** Rotate the session through the HttpOnly refresh cookie. */
export async function refreshSession(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const response = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-csrf-token": readCookie(CSRF_COOKIE) ?? "",
          },
          credentials: "include",
          body: "{}",
          cache: "no-store",
        });
        return response.ok;
      } catch {
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

function buildHeaders(options: ApiOptions): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-csrf-token": readCookie(CSRF_COOKIE) ?? "",
    ...(options.headers ?? {}),
  };
  if (options.orgScoped !== false) {
    const orgId = getOrgId();
    if (orgId) headers["x-organization-id"] = orgId;
  }
  return headers;
}

async function requestWithRefresh(
  path: string,
  options: ApiOptions,
  init: RequestInit,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, credentials: "include", cache: "no-store" });
  } catch (error) {
    throw new ApiError(
      "The AgentTrust API is unreachable. Is the control plane running?",
      0,
      "NETWORK_ERROR",
      { cause: String(error) },
    );
  }

  if (
    response.status === 401 &&
    options.auth !== false &&
    !path.startsWith("/api/v1/auth/")
  ) {
    const refreshed = await refreshSession();
    if (refreshed) {
      try {
        response = await fetch(`${API_BASE}${path}`, { ...init, credentials: "include", cache: "no-store" });
      } catch (error) {
        throw new ApiError(
          "The AgentTrust API is unreachable. Is the control plane running?",
          0,
          "NETWORK_ERROR",
          { cause: String(error) },
        );
      }
    }
  }

  if (
    response.status === 401 &&
    options.auth !== false &&
    options.redirectOnAuthError !== false &&
    !path.startsWith("/api/v1/auth/") &&
    typeof window !== "undefined" &&
    !window.location.pathname.startsWith("/login")
  ) {
    clearSession();
    window.location.href = "/login";
  }
  return response;
}

async function parseError(response: Response): Promise<ApiError> {
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { message: text.slice(0, 500) };
  }
  const data = (payload ?? {}) as Record<string, unknown>;
  return new ApiError(
    String(data.message ?? `Request failed with HTTP ${response.status}`),
    response.status,
    String(data.code ?? "HTTP_ERROR"),
    (data.details as Record<string, unknown>) ?? {},
  );
}

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers = buildHeaders(options);
  const init: RequestInit = {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  };
  const response = await requestWithRefresh(path, options, init);
  if (!response.ok) {
    throw await parseError(response);
  }
  const text = await response.text();
  if (!text) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return { message: text.slice(0, 500) } as T;
  }
}

/** Fetch a file through the same-origin proxy (for audit exports). */
export async function apiDownload(path: string): Promise<Response> {
  const options: ApiOptions = { method: "GET" };
  const response = await requestWithRefresh(path, options, {
    method: "GET",
    headers: buildHeaders(options),
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  return response;
}

/* ------------------------- Public auth helpers ------------------------- */

export async function requestPasswordReset(email: string): Promise<{
  ok: boolean;
  message: string;
  reset_token?: string;
}> {
  return api("/api/v1/auth/request-password-reset", {
    method: "POST",
    body: { email },
    auth: false,
    orgScoped: false,
  });
}

export async function resetPassword(token: string, newPassword: string): Promise<{ ok: boolean }> {
  return api("/api/v1/auth/reset-password", {
    method: "POST",
    body: { token, new_password: newPassword },
    auth: false,
    orgScoped: false,
  });
}

export async function verifyEmail(token: string): Promise<{ ok: boolean }> {
  return api(`/api/v1/auth/verify-email?token=${encodeURIComponent(token)}`, {
    method: "POST",
    auth: false,
    orgScoped: false,
  });
}

export async function acceptInvitation(
  token: string,
): Promise<{ ok: boolean; orgId: string; role: string }> {
  const data = await api<{ ok: boolean; org_id: string; role: string }>(
    "/api/v1/organizations/invitations/accept",
    { method: "POST", body: { token }, auth: false, orgScoped: false },
  );
  return { ok: data.ok, orgId: data.org_id, role: data.role };
}

export async function submitContact(payload: {
  name: string;
  email: string;
  subject: string;
  message: string;
  website?: string;
}): Promise<{ ok: boolean; message: string }> {
  return api("/api/v1/contact", {
    method: "POST",
    body: payload,
    auth: false,
    orgScoped: false,
  });
}
