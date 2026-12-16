# Backup and restore

No automated backup verification is implemented in code. The procedure below
is the operational baseline for a Render/VPS deployment. Test it on a staging
database before depending on it.

## What to back up

1. PostgreSQL database (`pg_dump` custom format).
2. Signing keys / `AGENT_TOKEN_PRIVATE_KEY_PEM` / key reference, and
   `CREDENTIAL_ENCRYPTION_KEY` stored in the secret manager or Render env vars.
3. `.env.example`-based configuration values (never plaintext secrets in git).
4. Audit archive directory `AUDIT_ARCHIVE_PATH` if configured.
5. Built artifacts are reproducible from git; no need to back up.

## Backup

```bash
pg_dump "$DATABASE_URL" -Fc -f agenttrust-$(date +%F).dump
```

Render managed PostgreSQL: use the Render dashboard backup/export or connect
with the external database URL and run `pg_dump`. Render plan features determine
retention/PITR availability.

Store dumps encrypted and access-controlled.

## Restore

1. Create an empty PostgreSQL database.
2. Restore:

```bash
pg_restore --clean --if-exists -d "$DATABASE_URL" agenttrust-YYYY-MM-DD.dump
```

3. Verify Alembic revision:

```bash
cd database && alembic current
```

4. Restore signing/encryption secrets to the target environment. If the
   encryption key changed, encrypted credentials cannot be decrypted.
5. Run migrations if the dump predates the target schema:
   `alembic upgrade head`.
6. Start control plane and verify `/health`, `/ready`, login, audit integrity
   endpoint and a policy simulation.
7. Verify audit chain integrity with
   `GET /api/v1/audit/verify/integrity`.

## Notes

- Do not restore a production dump into a development machine with weaker
  controls without redacting data.
- Contact messages (`contact_messages`) are included in the dump.
- Redis is not a source of truth and does not need backup; rate-limit and
  idempotency state is ephemeral.
