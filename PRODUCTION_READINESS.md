# Production readiness

Last updated: 2026-12-16.

## Ready in code (local checks)

- Core authorization engine, gateway, audit chain, approvals and budgets are
  exercised by existing automated tests.
- Dashboard pages build and pass the Playwright smoke suite.
- Dashboard sessions use HttpOnly cookies through a same-origin Next.js proxy,
  with CSRF protection and refresh-token rotation.
- Password recovery, email verification UI and contact form are implemented and
  tested locally against a real local PostgreSQL database.
- Contact messages persist; notification email is optional and configurable.
- LangGraph adapter preserves MCP tool argument schemas and is tested against
  installed `langchain-core 1.9.5` / `langgraph 1.3.3`.

## Not production-ready yet

1. **Not deployed.** This branch (`development/enterprise-upgrade`) has not been
   pushed, merged or deployed. Render services still run commit `f650a44`.
2. **Render environment values.** The web service needs `BACKEND_URL` pointing
   at the control-plane public URL so the new `/api/backend/*` proxy works. If
   it is missing, the proxy falls back to `CONTROL_PLANE_URL`,
   `NEXT_PUBLIC_API_URL` or `http://localhost:8000`. Verify before deploy.
3. **Email delivery.** `EMAIL_TRANSPORT=console` does not send mail. Set SMTP
   values and `CONTACT_NOTIFY_EMAIL` / `CONTACT_EMAIL` before relying on
   password reset or contact notifications.
4. **Database migration.** The new `contact_messages` migration must be applied
   on the target database. Control-plane startup runs `alembic upgrade head`.
5. **MFA, SSO/SAML, RLS** are not implemented. Do not claim them to customers.
6. **No independent security audit or load test.**
7. **Integration marketplace, Shadow Mode, risk scoring, AI policy assistant,
   delegated authorization, billing and the RCA demo are not implemented.**
8. **Backups/restore** are documented procedures only; no automated verification.

## Safe deployment checklist

- Review the branch and run the test suites in CI.
- Confirm web env `BACKEND_URL` reaches the control-plane service over HTTPS.
- Set `EMAIL_TRANSPORT=smtp` and SMTP credentials if email is required.
- Set `CONTACT_EMAIL` and/or `CONTACT_NOTIFY_EMAIL` if the contact page should
  show/send to a mailbox.
- Deploy to a staging service first; check `/health`, `/ready`, login, refresh,
  logout, contact form and password reset.
- Rotate any Render API key pasted into an earlier chat. Do not commit `.env`,
  `.freebuff/` or generated credentials.
- Merge/deploy only with explicit owner permission.
