# API reference

Base paths: control plane `/api/v1`, gateway `/api/v1/gateway`. Interactive
OpenAPI is available in non-production at `/docs` and `/openapi.json`.

## Authentication

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/v1/auth/register` | Creates a user and session. Rate limited. |
| POST | `/api/v1/auth/login` | Email/password; rate limited. |
| POST | `/api/v1/auth/demo-login` | Only when `DEMO_MODE=true`. |
| POST | `/api/v1/auth/refresh` | Rotates refresh session. |
| POST | `/api/v1/auth/logout` | Revokes refresh session. |
| GET | `/api/v1/auth/me` | Current user and memberships. |
| POST | `/api/v1/auth/request-password-reset` | Generic response whether account exists or not. Rate limited. |
| POST | `/api/v1/auth/reset-password` | Body `{token, new_password}`. Single use, 30-minute expiry, revokes all sessions. |
| POST | `/api/v1/auth/change-password` | Body `{current_password, new_password}`. Revokes all sessions. |
| POST | `/api/v1/auth/verify-email?token=...` | Verifies the email token. Rate limited. |
| GET | `/api/v1/auth/sessions` | Lists the user's sessions. |
| DELETE | `/api/v1/auth/sessions/{session_id}` | Revokes one session. |
| POST | `/api/v1/auth/sessions/revoke-all` | Revokes all user sessions. |
| GET | `/api/v1/auth/jwks` | Public agent-token verification keys. |

Dashboard clients must use the web same-origin proxy `/api/backend/api/v1/...`
with cookies + `x-csrf-token`. Non-browser clients use `Authorization: Bearer`
on the control-plane or gateway as applicable.

## Contact

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/v1/contact` | Public form. Body `{name, email, subject, message, website?}`. `website` is a honeypot. Rate limited per IP. Stores a message and optionally emails the configured mailbox. |

## Agents, tools, policies, approvals, budgets, audit, MCP, testing

These routers already existed in the repository and are unchanged except where
noted in `IMPLEMENTATION_STATUS.md`. Key prefixes:

- `/api/v1/organizations`, `/api/v1/members`, `/api/v1/projects`
- `/api/v1/agents`, `/api/v1/tools`
- `/api/v1/policies` (draft, publish, versions, simulate)
- `/api/v1/approvals`
- `/api/v1/budgets`, `/api/v1/usage`
- `/api/v1/audit` (events, export, integrity verification)
- `/api/v1/mcp-servers` (register, test, discover, enable, disable)
- `/api/v1/test-suites`, `/api/v1/test-runs`
- `/api/v1/incidents`, `/api/v1/notifications`
- `/api/v1/playground`, `/api/v1/analytics`
- `/api/v1/gateway` on the control plane for admin status/kill-switch
- Gateway: `POST /api/v1/gateway/execute`, `POST /api/v1/gateway/authorize`,
  `GET /api/v1/gateway/tools`, `GET /health`, `GET /ready`.

## Error shape

```json
{"code": "ERROR_CODE", "message": "Human readable message", "details": {}}
```

Rate limit errors use HTTP 429 and code `RATE_LIMITED`. Authentication failures
use 401; permission failures use 403; tenant/foreign resources return 404 to
avoid leaking existence. CSRF failures at the web proxy return 403 with code
`CSRF_FAILED`.
