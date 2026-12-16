# Implementation status

Last updated: 2026-12-16 (branch `development/enterprise-upgrade`).

This file states only what was implemented and checked. It separates verified
behavior from code that still needs external systems or manual checks.

## Baseline (before this pass)

- Root test suite: **69 passed, 1 skipped** (SQLite, Redis pointed at a closed
  port so in-process fallbacks are used).
- Python SDK suite ran earlier in the repository history; this pass re-ran it
  after the LangGraph change (**14 passed**).
- Web production build and typecheck passed.
- No production data or Render service was changed in this pass.

## Phase 1 completed in this pass

### 1. LangGraph / LangChain adapter argument schema

- `packages/python-sdk/agenttrust_sdk/adapters/langgraph.py` now converts the
  stored MCP JSON input schema into a Pydantic `args_schema` for
  `StructuredTool.from_function`.
- Validated against `langchain-core 1.9.5` and `langgraph 1.3.3` (installed in
  the local virtualenv). Recent `langchain-core` rejects a raw `dict` schema;
  the adapter therefore builds a model instead.
- Nested objects are serialized back to plain JSON before the gateway request.
  Unset optional values are not sent; declared defaults are preserved.
- Regression tests in `packages/python-sdk/tests/test_langgraph_adapter.py`
  cover required URL, string, numeric, nested object, array, optional fields,
  multiple arguments, invalid input, schema preservation, and ALLOW / DENY /
  REQUIRE_APPROVAL responses. They use a mock HTTP transport, not a live
  Microsoft Learn call.

### 2. Password recovery

- Added `/forgot-password` page and linked it from the login page.
- Fixed `/reset-password` page: correct proxy path, correct backend field name
  (`new_password`), client-side strength validation, matching field check,
  clear success/expired/invalid states, duplicate-submit guard.
- Backend changes:
  - request reset returns the same response whether or not the email exists;
  - tokens expire after 30 minutes and are single-use;
  - password reset and password change revoke all refresh sessions;
  - access tokens now carry a session id and are rejected after revocation;
  - reset/verify/login/register endpoints have rate limits;
  - password policy now requires a symbol in addition to length, case and digit.
- Fixed `/verify-email` page; it now calls the real POST endpoint once.
- Fixed `api.ts` auth helpers that used wrong paths and wrong payload fields.

### 3. Contact page

- Removed `hello@example.com` and the mailto-only form.
- Added `ContactMessage` model, Alembic migration `a9c3e5f7b1d2`, and
  `POST /api/v1/contact`.
- Form data is validated, rate limited, stored in PostgreSQL and optionally
  emailed to `CONTACT_NOTIFY_EMAIL` (falling back to `CONTACT_EMAIL`).
- Hidden honeypot field drops bot submissions without storing or forwarding.
- The contact card reads `CONTACT_EMAIL` at request time. If it is unset, the
  page shows "Use the form on this page to reach the team." No address is
  hardcoded.

### 4. Dashboard session security

- Added a same-origin Next.js backend-for-frontend route
  `apps/web/src/app/api/backend/[...path]/route.ts`.
- Dashboard access and refresh tokens are stored only in `HttpOnly`, `SameSite=Lax`
  cookies, `Secure` on HTTPS. Tokens are stripped from JSON returned to the
  browser.
- Access token auto-refresh is handled by the proxy/client; refresh tokens still
  rotate on every use, and replay revokes the session.
- Added double-submit CSRF protection: `agenttrust_csrf` cookie plus
  `x-csrf-token` header required for state-changing requests.
- Added `apps/web/src/middleware.ts` to issue the CSRF cookie.
- Removed token storage from browser `localStorage`. Only the selected
  organization id remains in local storage; it is not a credential.
- Added Account Security tab in Settings: change password, list sessions,
  revoke one session, sign out all devices.
- Bearer-token authentication is unchanged for SDKs, CLI, gateway clients and
  other machine callers. Existing backend auth endpoints remain backward
  compatible.
- Fixed audit export to use the cookie proxy instead of a localStorage token.
- Fixed invitation acceptance page (removed `require()`, added form
  `preventDefault`, corrected helper).

### 5. Roles

- Added `ADMINISTRATOR` and `SECURITY_ADMIN` aliases with the same permission
  sets as `ADMIN` and `SECURITY_ENGINEER`. Existing roles stay valid.
- Fixed the Settings member role dropdown, which offered the invalid role
  `ANALYST` and omitted valid roles.

## Existing feature classification

| Area | Status | Notes |
| --- | --- | --- |
| Deterministic policy engine, default deny, deny overrides | Working (tested) | Covered by existing unit and integration tests. |
| Gateway authorization and audit chain | Working (tested) | Existing integration tests pass; Redis locked-port fallback exercised. |
| Tenant isolation by organization/project | Working (tested) | Existing security tests pass. PostgreSQL RLS is not implemented. |
| Approvals (single use, digest bound, row lock) | Working (tested) | Existing concurrency test passes. Multi-level/team approval missing. |
| Budget engine and reservations | Working (tested) | Existing tests pass. Forecasting and external billing cost accounting missing. |
| MCP server management, discovery, execution | Working (tested) | Existing stdio/HTTP test server tests pass. Live Microsoft Learn MCP not re-tested in this pass. |
| Python SDK and LangGraph adapter | Working (tested) | Adapter fixed; tests use mock gateway transport. OpenAI adapter exists. |
| TypeScript SDK and CLI | Working (tested previously) | TypeScript SDK 3 tests pass in this pass; CLI not re-run in this pass. |
| Dashboard pages and marketing pages | Working (browser-tested) | 14 existing Playwright smoke tests pass; new cookie flow exercised in a separate browser script. |
| Password reset and contact form | Working (tested) | Backend tests plus browser flow. Real SMTP delivery not verified (no credentials). |
| Dashboard sessions (cookies, CSRF, rotation, session list) | Working (local browser/curl tested) | Not yet deployed or tested on Render. |
| MFA/TOTP, recovery codes | Missing | Model has `mfa_enabled`/secret fields only; no enrollment/login flow. |
| HIBP password check | Missing | Not implemented. |
| Enterprise OIDC / SAML | Missing | OAuth start route returns "not configured". |
| PostgreSQL row-level security | Missing | Tenant isolation is application-enforced only. |
| Secret manager providers / key rotation | Partial | Fernet encryption and key files exist; no external KMS provider abstraction or rotation workflow. |
| Shadow mode | Missing | No policy shadow mode or comparison endpoints/UI. |
| Explainable risk scoring | Missing | Risk classification fields exist, scoring engine does not. |
| Activity replay timeline | Partial | Audit log and request records exist; no interactive replay UI. |
| AI policy assistant | Missing | Optional OpenAI key setting exists; no assistant endpoint/UI. |
| Delegated agent-to-agent authorization | Missing | `delegating_user_id` field exists; no delegation chain enforcement. |
| Integration marketplace (ServiceNow, Jira, GitHub, Slack, Teams, SharePoint, AWS, Postgres, Splunk, Dynatrace) | Missing | Existing integrations page is MCP-focused. |
| Quick Connect 10-step onboarding | Partial | Workspace onboarding exists; framework wizard/code generator absent. |
| Notifications (email/Slack/Teams/webhooks) | Partial | Mailer and Slack helper exist; delivery intervals and notification preferences limited. |
| Billing/subscriptions/pricing | Missing | Billing tables were dropped in `e41b7c2a9d13`; not reintroduced. |
| Email verification delivery | Partial | Endpoint and UI fixed; SMTP delivery unverified. |
| RCA demo with LangGraph and sandbox services | Missing | Not implemented. |
| Observability (OpenTelemetry, Prometheus, Grafana) | Partial | Settings exist for OTLP endpoint; full tracing/metrics not verified. |
| Kubernetes/Helm | Missing | Not present. |
| Backup/restore automation | Missing | Procedure documented only. |

## Checks run in this pass

| Check | Result |
| --- | --- |
| Root `pytest` after changes | **78 passed, 1 skipped** |
| Python SDK `pytest packages/python-sdk/tests` | **14 passed** |
| TypeScript SDK `npm test` | **3 passed** |
| Web `npm run typecheck` | Passed |
| Web `npm run build` | Passed (47 routes, middleware built) |
| Alembic upgrade against local PostgreSQL | `e41b7c2a9d13 -> a9c3e5f7b1d2` applied |
| Existing Playwright smoke suite against the new production build | **14 passed** |
| Separate browser flow: contact form, forgot password link, register, workspace, dashboard reload, Account Security tab | Passed |
| Cookie check in browser | `agenttrust_at` and `agenttrust_rt` are HttpOnly SameSite=Lax; localStorage has no keys after registration; no JWT in page body |
| CSRF check | POST without CSRF token returns 403; logout clears cookies and `/me` returns 401 |

## Not run or not verified

- No load testing.
- No live Microsoft Learn MCP call in this pass (network/external service).
- No SMTP/email delivery test (transport defaults to console).
- No Render deployment or production data changes.
- No PostgreSQL integration test run in this pass; tests used SQLite. RLS is
  not present, so it was not tested.
- Existing `scripts/e2e_proof.py` was not run in this pass.
- No scan of secrets in built frontend bundles beyond confirming tokens are not
  in the DOM/localStorage and are HttpOnly cookies.

## Files changed or added in this pass

- `packages/python-sdk/agenttrust_sdk/adapters/langgraph.py`
- `packages/python-sdk/tests/test_langgraph_adapter.py`
- `packages/python-sdk/pyproject.toml`
- `packages/core/agenttrust/core/rate_limiter.py`
- `packages/core/agenttrust/core/config.py`
- `packages/core/agenttrust/core/auth.py`
- `packages/core/agenttrust/core/tokens.py`
- `packages/core/agenttrust/core/models.py`
- `packages/core/agenttrust/core/constants.py`
- `apps/control-plane/agenttrust_control_plane/routers/auth.py`
- `apps/control-plane/agenttrust_control_plane/routers/contact.py`
- `apps/control-plane/agenttrust_control_plane/deps.py`
- `apps/control-plane/agenttrust_control_plane/main.py`
- `database/migrations/versions/a9c3e5f7b1d2_contact_messages.py`
- `apps/web/src/app/api/backend/[...path]/route.ts`
- `apps/web/src/middleware.ts`
- `apps/web/src/lib/api.ts`
- `apps/web/src/lib/auth.tsx`
- `apps/web/src/app/(auth)/forgot-password/page.tsx`
- `apps/web/src/app/(auth)/reset-password/page.tsx`
- `apps/web/src/app/(auth)/verify-email/page.tsx`
- `apps/web/src/app/(auth)/login/page.tsx`
- `apps/web/src/app/(auth)/accept-invitation/page.tsx`
- `apps/web/src/app/(marketing)/contact/page.tsx`
- `apps/web/src/components/marketing/contact-form.tsx`
- `apps/web/src/app/(app)/dashboard/audit/page.tsx`
- `apps/web/src/app/(app)/dashboard/settings/page.tsx`
- `apps/web/src/components/app/topbar.tsx`
- `tests/conftest.py`
- `tests/integration/test_auth_and_contact.py`
- `.env.example`
- Documentation files listed in README.
