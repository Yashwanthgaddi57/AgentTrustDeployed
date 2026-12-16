# Known limitations

This release is **not** a completed implementation of every requested
enterprise feature. The table below is the honest boundary.

## Not implemented

- TOTP MFA enrollment/login, recovery codes.
- Enterprise OIDC and SAML SSO, SCIM provisioning.
- PostgreSQL row-level security (tenant isolation is application-enforced).
- Integration marketplace connectors (ServiceNow, Jira, GitHub, Slack, Teams,
  SharePoint, AWS, PostgreSQL, Splunk, Dynatrace, custom connectors).
- Quick Connect 10-step wizard, framework code generation, connectivity tests
  for frameworks beyond the existing SDK adapters.
- Shadow Mode policy comparison, Observe/Shadow/Enforce/Emergency stop modes.
- Explainable risk scoring and history.
- AI-assisted policy creation and provider abstraction.
- Delegated agent-to-agent authorization chains and revocation.
- Multi-level/team approval chains, escalation rules, Slack/Teams/webhook
  approval delivery.
- Advanced budget forecasting, currency conversion, external API cost
  accounting.
- Billing/subscriptions/pricing, Razorpay/Stripe abstractions, entitlements.
- Enterprise RCA LangGraph demonstration and sandbox services.
- OpenTelemetry/Prometheus/Grafana full instrumentation.
- Kubernetes manifests and Helm charts.
- Automated backup/restore verification and WAL/point-in-time recovery.

## Partial

- Email/Slack notifications exist at helper level; no per-user notification
  preferences or delivery retry log UI.
- Session management exists (list, revoke one, revoke all); no trusted-device
  naming or geo/IP anomaly flags.
- Secret encryption uses a single Fernet key; no KMS provider abstraction or
  automatic key rotation.
- MCP server management exists; no OAuth flow or tool schema change reapproval
  beyond existing implementation.
- Dashboard navigation is existing ("Operate / Governance / Workspace"); the
  full requested sidebar Information Architecture and global command palette
  coverage of new pages are not present.

## Caveats

- Render deployment uses separate web and API domains; the new same-origin
  Next.js BFF solves cookie handling without third-party cookies. It requires
  `BACKEND_URL` on the web service. This has been tested locally, not on Render.
- The local `.env` in the workspace originally detected `APP_ENV=production` with
  localhost URLs; local manual runs used `APP_ENV=development`. Do not copy
  that local env file to a server.
- No independent security review, penetration test or load test has been done.
- Unsupported integrations must not be advertised as working.

See `IMPLEMENTATION_STATUS.md` for the feature-by-feature classification and
`PRODUCTION_READINESS.md` for deployment blockers.
