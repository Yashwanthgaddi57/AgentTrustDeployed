import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const BACKEND =
  process.env.BACKEND_URL ??
  process.env.CONTROL_PLANE_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:8000";

const ACCESS_COOKIE = "agenttrust_at";
const REFRESH_COOKIE = "agenttrust_rt";
const CSRF_COOKIE = "agenttrust_csrf";
const ACCESS_MAX_AGE = 900;
const REFRESH_MAX_AGE = 604800;

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const TOKEN_RESPONSE_ROUTES = new Set([
  "api/v1/auth/login",
  "api/v1/auth/register",
  "api/v1/auth/demo-login",
  "api/v1/auth/refresh",
]);

function isAllowedPath(parts: string[]): boolean {
  if (parts.length === 1 && (parts[0] === "health" || parts[0] === "ready")) return true;
  return parts[0] === "api" && parts[1] === "v1";
}

function isSecureRequest(request: NextRequest): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  return forwarded === "https" || request.nextUrl.protocol === "https:";
}

function setCookie(
  response: NextResponse,
  name: string,
  value: string,
  request: NextRequest,
  options: { httpOnly: boolean; maxAge: number },
) {
  response.cookies.set(name, value, {
    httpOnly: options.httpOnly,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: options.maxAge,
  });
}

function clearAuthCookies(response: NextResponse, request: NextRequest) {
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: 0,
    });
  }
}

function ensureCsrfCookie(response: NextResponse, request: NextRequest) {
  if (!request.cookies.get(CSRF_COOKIE)?.value) {
    setCookie(response, CSRF_COOKIE, crypto.randomUUID(), request, {
      httpOnly: false,
      maxAge: REFRESH_MAX_AGE,
    });
  }
}

function jsonError(status: number, code: string, message: string, request: NextRequest): NextResponse {
  const response = NextResponse.json({ code, message }, { status });
  ensureCsrfCookie(response, request);
  return response;
}

async function handle(request: NextRequest, context: { params: { path: string[] } }) {
  const parts = context.params.path ?? [];
  if (parts.length === 0 || !isAllowedPath(parts)) {
    return jsonError(404, "NOT_FOUND", "Unknown API path.", request);
  }

  const method = request.method.toUpperCase();
  const route = parts.join("/");

  // CSRF double-submit check for every state-changing request.
  if (!SAFE_METHODS.has(method)) {
    const cookieToken = request.cookies.get(CSRF_COOKIE)?.value ?? "";
    const headerToken = request.headers.get("x-csrf-token") ?? "";
    if (!cookieToken || !headerToken || cookieToken !== headerToken) {
      return jsonError(403, "CSRF_FAILED", "Request could not be verified. Reload the page and try again.", request);
    }
  }

  if (method === "OPTIONS") {
    const response = new NextResponse(null, { status: 204 });
    ensureCsrfCookie(response, request);
    return response;
  }

  const upstreamUrl = `${BACKEND.replace(/\/$/, "")}/${parts.join("/")}${request.nextUrl.search}`;
  const upstreamHeaders: Record<string, string> = {
    accept: request.headers.get("accept") ?? "application/json",
  };
  const contentType = request.headers.get("content-type");
  if (contentType) upstreamHeaders["content-type"] = contentType;
  const orgHeader = request.headers.get("x-organization-id");
  if (orgHeader) upstreamHeaders["x-organization-id"] = orgHeader;

  let bodyText: string | null = null;
  const isLogout = route === "api/v1/auth/logout";
  const isRefresh = route === "api/v1/auth/refresh";

  if (isRefresh) {
    const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
    if (!refreshToken) {
      const response = jsonError(401, "NOT_AUTHENTICATED", "Session has expired.", request);
      clearAuthCookies(response, request);
      return response;
    }
    upstreamHeaders["content-type"] = "application/json";
    bodyText = JSON.stringify({ refresh_token: refreshToken });
  } else if (isLogout) {
    const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
    if (refreshToken) {
      upstreamHeaders["content-type"] = "application/json";
      bodyText = JSON.stringify({ refresh_token: refreshToken });
    }
  } else if (!SAFE_METHODS.has(method)) {
    const raw = await request.text();
    bodyText = raw.length > 0 ? raw : null;
  }

  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  if (accessToken && route !== "api/v1/auth/refresh" && route !== "api/v1/auth/logout") {
    upstreamHeaders.authorization = `Bearer ${accessToken}`;
  }

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      method: isRefresh || isLogout ? "POST" : method,
      headers: upstreamHeaders,
      body: bodyText ?? undefined,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return jsonError(502, "CONTROL_PLANE_UNAVAILABLE", "The AgentTrust API is unreachable. Try again.", request);
  }

  const buffer = await upstream.arrayBuffer();
  let responseBody: BodyInit | null = buffer.byteLength > 0 ? buffer : null;
  const responseHeaders = new Headers();
  for (const name of ["content-type", "content-disposition", "cache-control", "retry-after"]) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }

  let responseData: Record<string, unknown> | null = null;
  if ((TOKEN_RESPONSE_ROUTES.has(route) || isLogout) && (responseHeaders.get("content-type") ?? "").includes("json")) {
    try {
      responseData = JSON.parse(Buffer.from(buffer).toString("utf-8"));
    } catch {
      responseData = null;
    }
  }

  if (responseData && TOKEN_RESPONSE_ROUTES.has(route) && upstream.ok) {
    // Never return session tokens to browser JavaScript.
    const { access_token: _access, refresh_token: _refresh, ...safeData } = responseData as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    } & Record<string, unknown>;
    responseBody = JSON.stringify(safeData);
    responseHeaders.set("content-type", "application/json");
  } else if (responseData) {
    responseBody = JSON.stringify(responseData);
    responseHeaders.set("content-type", "application/json");
  }

  const response = new NextResponse(responseBody, {
    status: upstream.status,
    headers: responseHeaders,
  });
  ensureCsrfCookie(response, request);

  if (isRefresh && upstream.ok && responseData) {
    const access = responseData.access_token;
    const refresh = responseData.refresh_token;
    if (typeof access === "string") {
      const expires = typeof responseData.expires_in === "number" ? responseData.expires_in : ACCESS_MAX_AGE;
      setCookie(response, ACCESS_COOKIE, access, request, { httpOnly: true, maxAge: expires });
    }
    if (typeof refresh === "string") {
      setCookie(response, REFRESH_COOKIE, refresh, request, { httpOnly: true, maxAge: REFRESH_MAX_AGE });
    }
  } else if (TOKEN_RESPONSE_ROUTES.has(route) && upstream.ok && responseData) {
    const access = responseData.access_token;
    const refresh = responseData.refresh_token;
    if (typeof access === "string") {
      const expires = typeof responseData.expires_in === "number" ? responseData.expires_in : ACCESS_MAX_AGE;
      setCookie(response, ACCESS_COOKIE, access, request, { httpOnly: true, maxAge: expires });
    }
    if (typeof refresh === "string") {
      setCookie(response, REFRESH_COOKIE, refresh, request, { httpOnly: true, maxAge: REFRESH_MAX_AGE });
    }
  }

  if ((isRefresh && !upstream.ok) || isLogout) {
    clearAuthCookies(response, request);
  }

  return response;
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const OPTIONS = handle;
