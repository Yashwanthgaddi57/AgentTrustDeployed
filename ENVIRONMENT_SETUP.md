# Environment setup

Copy `.env.example` to `.env` and fill real values. Never commit `.env`.

## Core

| Variable | Purpose |
| --- | --- |
| `APP_ENV` | `development` or `production`. Production enables strict startup validation. |
| `APP_SECRET_KEY` | HMAC signing key for user/refresh/approval/session tokens. Long random value. |
| `FRONTEND_URL` | Web origin used in reset/invite links and CORS. |
| `BACKEND_URL` | Used by the Next.js BFF (`/api/backend/*`) to reach the control plane. On Render set this to the control-plane HTTPS URL. |
| `DATABASE_URL` | PostgreSQL URL (psycopg v3). `postgres://` and `postgresql://` are normalized. |
| `REDIS_URL` | Redis for rate limits, revocation cache, idempotency. |
| `CREDENTIAL_ENCRYPTION_KEY` | Fernet key for encrypted tool/MCP credentials. Required in production. |
| `TOKEN_SIGNING_KEY_REFERENCE` or `AGENT_TOKEN_PRIVATE_KEY_PEM` / `AGENT_TOKEN_PUBLIC_KEY_PEM` | RS256 agent credential signing keys. |
| `JWKS_URL`, `AUTH_ISSUER`, `AUTH_AUDIENCE` | Token verification settings. |

## Sessions

Defaults: access token 900s, refresh token 604800s. Override with
`ACCESS_TOKEN_TTL_SECONDS`, `REFRESH_TOKEN_TTL_SECONDS`,
`AGENT_TOKEN_TTL_SECONDS`.

Dashboard cookies are named `agenttrust_at`, `agenttrust_rt` (HttpOnly) and
`agenttrust_csrf` (readable by JS for double-submit CSRF). They are scoped to
the web origin.

## Email and contact

| Variable | Purpose |
| --- | --- |
| `EMAIL_TRANSPORT` | `console` (default, logs only) or `smtp`. |
| `EMAIL_FROM`, `EMAIL_FROM_NAME` | Sender identity. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_STARTTLS`, `SMTP_SSL` | SMTP delivery settings. |
| `EMAIL_API_KEY` | Fallback SMTP password for providers that issue API keys. |
| `SLACK_WEBHOOK_URL` | Optional operational alert webhook. |
| `CONTACT_EMAIL` | Public email shown on the contact page (optional; read at runtime on the web server). |
| `CONTACT_NOTIFY_EMAIL` | Internal mailbox that receives contact form notifications (falls back to `CONTACT_EMAIL`). |
| `CONTACT_RATE_LIMIT_PER_HOUR` | Contact form limit per IP; default 5. |

## Optional AI, observability, gateway

`OPENAI_API_KEY`, `OPENAI_MODEL`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `LOG_LEVEL`,
`POLICY_ENGINE`, `POLICY_ENGINE_URL`, `POLICY_BUNDLE_PATH`,
`GATEWAY_REQUEST_TIMEOUT_MS`, `GATEWAY_MAX_PAYLOAD_BYTES`,
`GATEWAY_RATE_LIMIT_PER_MINUTE`, `GATEWAY_ALLOW_PRIVATE_EGRESS`,
`WORKER_INTERVAL_SECONDS`, audit retention/archive variables, and `DEMO_*`
(never enable in production).

## Optional SDK dependencies

```bash
pip install -e "packages/python-sdk[langgraph]"
```

## Frontend

From `apps/web`: `npm ci`, `npm run typecheck`, `npm run build`.
The browser calls `/api/backend`; `NEXT_PUBLIC_API_URL` is not used by the new
client. `NEXT_PUBLIC_GATEWAY_URL` is still used by the public status board.
