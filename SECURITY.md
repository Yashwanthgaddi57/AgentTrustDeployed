# Security

See also `docs/SECURITY.md` and `docs/THREAT_MODEL.md` for the longer threat
model and operational notes.

## Implemented controls (verified in this pass where noted)

- **Deterministic authorization:** default deny; deny overrides allow; tool
  resolution is scoped to the agent's project.
- **Agent credentials:** short-lived RS256 tokens verified by the gateway; JWKS
  public endpoint; revocation stored in PostgreSQL and checked by the gateway.
- **Dashboard sessions:** HttpOnly, SameSite=Lax cookies set by the same-origin
  Next.js proxy; Secure on HTTPS; CSRF double-submit token on state-changing
  requests; access/refresh tokens stripped from browser JSON; refresh-token
  rotation and replay detection.
- **Session revocation:** logout revokes the current session; password change
  and password reset revoke all sessions; access tokens carry a session id and
  fail after revocation.
- **Password recovery:** hashed single-use tokens, 30-minute expiry, generic
  response for unknown emails, rate limits, strength policy requiring at least
  12 characters with upper, lower, number and symbol.
- **Authentication rate limits:** login, registration, password reset request
  and confirmation, demo login and email verification are rate limited (Redis
  when available, in-process fallback otherwise).
- **Contact form:** input validation, honeypot spam trap, hourly rate limit,
  storage in PostgreSQL and optional email notification. No hardcoded email.
- **Bearer tokens for machine clients:** unchanged for SDKs, CLI and gateway.
- **Tenant isolation:** application-level organization/project scoping,
  covered by security tests. **PostgreSQL RLS is not implemented.**
- **Secrets:** `.env` and `.freebuff/` are gitignored; credential encryption
  uses Fernet (`CREDENTIAL_ENCRYPTION_KEY`). No secret manager abstraction or
  key rotation workflow is implemented.

## Not implemented

- TOTP MFA and recovery codes (only database fields exist).
- Enterprise OIDC/SAML SSO and SCIM.
- PostgreSQL row-level security.
- External KMS/secret manager providers and automated key rotation.
- Independent penetration test or WAF/rate limiting at the edge.

## Reporting

Use the contact page with the subject "Security report" and keep details
private. Do not include production credentials or customer data in general
enquiries. Configure `CONTACT_NOTIFY_EMAIL` to route reports to a monitored
mailbox.
