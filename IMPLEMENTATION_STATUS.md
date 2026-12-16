# Implementation status

Last updated: 2026-12-14. This file states what was changed, what was checked and what is still missing. It does not claim behavior that was not observed.

## This pass

### 1. MCP integration dependencies were missing (blocking failure)

`tests/integration/test_mcp_execution.py` failed 5/5 with
`ModuleNotFoundError: No module named 'mcp'`. The core module
`agenttrust.core.mcp_client` imports the MCP client SDK lazily, but no package
declared the dependency. Neither Docker image would have installed it, so MCP
discovery and execution failed in every environment.

- Added `mcp>=2.0,<3` and `httpx2>=2.14` to `packages/core/pyproject.toml`.
- Reinstalled `-e packages/core`; the 5 MCP tests now pass.

### 2. Cross-project tool access (tenant isolation defect)

`resolve_tool()` in `packages/core/agenttrust/core/enforcement.py` looked for a
tool in the agent's project and then fell back to `matches[0]`, i.e. **any tool
with the same name in the same organization**. An agent could therefore use a
tool that belongs to another project. The defect was reachable through three
paths:

- policy simulation / test runs / playground (shared enforcement module),
- the gateway execution path,
- agent creation and tool assignment, which accepted tools by organization
  only.

Changes:

| File | Change |
| --- | --- |
| `packages/core/agenttrust/core/enforcement.py` | `resolve_tool` requires `Tool.project_id == agent.project_id`. No fallback. |
| `apps/gateway/agenttrust_gateway/service.py` | `discover_tools` lists only same-project tools. `_mcp_config` also checks the MCP server's project. |
| `apps/control-plane/.../routers/agents.py` | Agent creation resolves tools inside the target project (by name or `tool_*` id). Tool assignment returns 403 when the tool is in another project. |

Behavior kept: tools still resolve by name inside a project; organization-wide
policy assignment is unchanged because policies are an organization resource.

### 3. New security regression tests

`tests/security/test_tenant_isolation.py` (4 tests) proves:

1. An agent cannot be created with a tool from another project (by name or id).
2. A tool from another project cannot be assigned to an agent (403).
3. Enforcement returns `DENY / TOOL_NOT_FOUND` even when a published ALLOW rule
   matches the tool name, and the action is not executed.
4. Tool discovery hides a foreign-project tool even when a stale assignment row
   exists in the database.

## Checks run

All checks were run on this machine against a migrated, seeded local PostgreSQL
and Redis. Services ran with `APP_ENV=development DEMO_MODE=true`.

| Check | Result |
| --- | --- |
| `python -m pytest` (SQLite) | **69 passed, 1 skipped** |
| `python -m pytest` (PostgreSQL) | **70 passed** |
| `pytest packages/python-sdk integrations/mcp packages/cli` | **10 passed** |
| `tests/integration/test_mcp_execution.py` | 6 passed (stdio and live HTTP) |
| `tests/security/test_tenant_isolation.py` | 4 passed |
| `tests/security/test_approval_concurrency.py` | 1 passed, 1 passes on PostgreSQL |
| TypeScript SDK (`node --test`) | **3 passed** |
| Live e2e proof (`scripts/e2e_proof.py`) | **27 passed, 0 failed** |
| Web `npm run typecheck` and `npm run build` | passed |
| Playwright (`npx playwright test`) | **14 passed** |
| `ruff check --select E9,F63,F7,F82` | clean |

## Web fixes found by the browser test

- The header put `id="security"` and `id="integrations"` on navigation links.
  The homepage already uses `#security` for a section, so the page had duplicate
  ids. The nav ids were removed.
- The header had no signup button, but the homepage test expects a "Start free"
  link. Added a primary "Start free" link to `/register` next to "Sign in".
- The Playground page crashed when the scenario endpoint returned no `agents`
  array. It now uses empty arrays as the fallback.
- The Audit log and Settings pages had the same unsafe `data?.collection.length`
  pattern. Both now default to empty arrays.
- The browser suite now covers every main dashboard page. Its API stubs return
  the real response shapes, not `{}`.

## This pass (hardening)

### 4. Approval decision race

`POST /api/v1/approvals/{id}/approve` loaded the approval without a row lock.
Two approvers could both read `PENDING`, both record a decision and both issue a
valid approval token. Only the last token hash was stored, so one approver would
receive a token that no longer worked.

- `_get_approval()` now accepts `for_update`. The approve and reject endpoints
  load the row with `SELECT ... FOR UPDATE`.
- `tests/security/test_approval_concurrency.py` checks the lock is requested and,
  on PostgreSQL, that ten concurrent approvers produce exactly one success, one
  decision row and one token. The lock test fails when the lock is removed.

### 5. Live HTTP MCP execution

Before this pass, stdio MCP was tested end to end but HTTP MCP was tested only
against a closed port.

- Added `tests/fixtures/mcp_http_echo_server.py` and a test that starts it on a
  free loopback port, registers it as `STREAMABLE_HTTP`, discovers `add`, and
  runs it through the gateway after an ALLOW decision.
- The test suite sets `GATEWAY_ALLOW_PRIVATE_EGRESS=true` because the test server
  listens on loopback. The production default stays `false`.
- Confirmed result: `{"sum": 5, "server": "agenttrust-test-http-mcp"}`.

### 6. PostgreSQL test runs

`tests/conftest.py` now honours an existing `DATABASE_URL` instead of always
forcing SQLite. CI already sets a PostgreSQL URL, so CI now runs the suite on
PostgreSQL. Locally, the full suite passed on both SQLite and PostgreSQL.

## Still open (not implemented or not verified)

These items remain from the master directive and are not done:

- SSO/SAML, SCIM, enforced MFA — no identity-provider credentials available.
- Email/Slack/Teams notification delivery — in-app only; transports are stubs.
- PostgreSQL row-level security — isolation is application-enforced only. No
  RLS policies exist in the migrations.
- HttpOnly cookie sessions and CSRF protection for the dashboard — tokens are
  still kept in `localStorage`.
- External audit checkpoints / WORM anchoring — hash chain only.
- OPA/Cedar adapter, Helm chart, HA control plane.
- Independent security audit or penetration test — none.
- Framework adapters beyond OpenAI and LangGraph — not advertised as working.

## Blockers

- No external service credentials (IdP, SMTP, Slack, ServiceNow, Splunk) in this
  environment. Integrations that need them stay unverified.
- Redis is not exercised: the suite points at a closed port, so in-process
  fallbacks are used. Redis-specific behavior (shared rate limits, locks) is
  unverified.
