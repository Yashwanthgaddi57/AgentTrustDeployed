# Architecture

AgentTrust separates control of AI agents from the tools they call.

## Components

| Component | Path | Role |
| --- | --- | --- |
| Web app | `apps/web` | Next.js 14 marketing site and dashboard. Calls the control plane only through the same-origin `/api/backend/*` route handler (BFF). |
| Control plane | `apps/control-plane` | FastAPI service for identity, organizations, agents, tools, policies, approvals, budgets, audit, analytics, incidents, testing, MCP server management and contact form. |
| Gateway | `apps/gateway` | Separate FastAPI authorization/execution gateway. Verifies agent RS256 credentials, evaluates policy through the core engine, and executes allowed tool calls. |
| Worker | `apps/worker` | Background jobs (notifications, retention and periodic work). |
| Core package | `packages/core` | Shared models, policy engine, enforcement, firewall, executor, audit chain, mailer, rate limiter and crypto. |
| Python SDK | `packages/python-sdk` | Sync/async client; adapters for LangGraph/LangChain, OpenAI and generic tools. |
| TypeScript SDK / CLI | `packages/typescript-sdk`, `packages/cli` | Node client and command-line tools. |
| MCP integration | `integrations/mcp` | MCP client/server integration package. |

## Dashboard session flow

1. Browser loads a page; Next.js middleware issues a readable `agenttrust_csrf`
   cookie.
2. Browser calls `/api/backend/api/v1/...` on the web origin.
3. The route handler validates CSRF for unsafe methods, then forwards the request
   to `BACKEND_URL`.
4. On login/register/refresh, the control plane returns access and refresh
   tokens. The route handler stores them in HttpOnly `agenttrust_at` and
   `agenttrust_rt` cookies and removes them from the JSON response.
5. On 401 the browser calls `/api/backend/api/v1/auth/refresh`; the BFF injects
   the refresh cookie, rotates it, and updates both cookies.
6. Logout revokes the session and clears cookies. Password reset/change revokes
   all user sessions; access tokens carry a session id and are rejected after
   revocation.

Machine clients (SDKs, CLI, gateway) continue to use `Authorization: Bearer`.

## Authorization flow

Agent request -> gateway verifies RS256 token against JWKS and revocation state
-> tool resolved within the agent's project -> deterministic policy evaluated
(default deny, deny overrides) -> firewall/budget/rate checks -> decision
recorded in the hash-chained audit ledger -> allowed calls executed with
gateway-held downstream credentials. Denied calls never reach execution.

## Data

PostgreSQL is the source of truth. Redis is used for rate-limit counters,
revocation cache, idempotency and short-lived locks, with in-process fallbacks
when unavailable for safe operations. Alembic manages schema migrations under
`database/migrations/versions/`.

## Known architectural gaps

PostgreSQL row-level security is not implemented; tenant isolation is enforced
in application queries. Integration connectors, Shadow Mode, risk scoring,
AI policy assistant, delegated agent authorization, billing and enterprise SSO
are not implemented in this release.
