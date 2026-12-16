# Test report

Date: 2026-12-16. Environment: local Windows development machine, local
PostgreSQL and Redis, SQLite used by pytest; no production system contacted.

## Results

| Suite / check | Command | Result |
| --- | --- | --- |
| Root pytest baseline (before changes) | `python -m pytest -q` | 69 passed, 1 skipped |
| Root pytest after changes | `python -m pytest -q` | **78 passed, 1 skipped** |
| Python SDK tests | `python -m pytest packages/python-sdk/tests -q` | **14 passed** (8 new LangGraph adapter tests) |
| TypeScript SDK tests | `cd packages/typescript-sdk && npm test` | **3 passed** |
| Web typecheck | `cd apps/web && npm run typecheck` | Passed |
| Web production build | `cd apps/web && npm run build` | Passed |
| Alembic local upgrade | `cd database && python -m alembic upgrade head` | Applied `e41b7c2a9d13 -> a9c3e5f7b1d2` |
| Existing Playwright smoke suite against new build | temporary Playwright config on local port 3102 | **14 passed** |
| Manual browser flow script (Playwright) | local production build + local control plane | Passed |

## New regression coverage

- `tests/integration/test_auth_and_contact.py`:
  - password reset response is identical for known and unknown emails;
  - reset email delivered to mailer (captured in test);
  - weak password rejected;
  - reset succeeds, old password fails, new password works, old access token
    returns 401, reset token cannot be reused;
  - expired and invalid reset tokens rejected;
  - password reset request rate limited (6th returns 429);
  - invalid email verification token rejected;
  - contact form persists a `ContactMessage` and calls notification mailer;
  - contact validation rejects bad input, honeypot blocks persistence,
    hourly rate limit returns 429 on the 6th attempt;
  - change password revokes sessions.
- `packages/python-sdk/tests/test_langgraph_adapter.py`:
  - MCP schema required/property/nested preservation;
  - string, integer, boolean, nested object, array, optional and multiple args;
  - invalid input rejected before gateway call;
  - ALLOW, DENY and REQUIRE_APPROVAL decisions returned to LangChain;
  - `as_langgraph_tools` uses gateway tool list; empty schema works.

## Browser flow verified locally

1. Contact form submitted from `/contact` and success message shown.
2. Login page "Forgot password?" navigates to `/forgot-password`; request shows
   the generic success message.
3. Registration redirects to `/onboarding`; creating a workspace redirects to
   `/dashboard`.
4. Cookies after registration: `agenttrust_csrf` (readable, SameSite=Lax),
   `agenttrust_at` and `agenttrust_rt` (HttpOnly, SameSite=Lax).
5. `localStorage` keys after registration: none. No JWT appears in page text.
6. Dashboard reload keeps the session.
7. Settings -> Account security shows Change password and Sessions; sessions
   list and revoke buttons render.

## Not executed / not verified

- Root suite on PostgreSQL (SQLite was used in this pass).
- Redis-backed rate limits (Redis unavailable path was used in tests; local
  manual checks used actual Redis on 6379 and passed).
- Live Microsoft Learn MCP tool calls.
- Real SMTP delivery.
- Render deployment or production data.
- Load/performance testing.
- `scripts/e2e_proof.py` and CLI tests not re-run in this pass.
