# Deployment

## Local development

See `ENVIRONMENT_SETUP.md` for variables.

```bash
# Control plane (after DB is reachable)
cd apps/control-plane
../../.venv/Scripts/python.exe -m uvicorn agenttrust_control_plane.main:app --port 8000

# Gateway
cd apps/gateway
../../.venv/Scripts/python.exe -m uvicorn agenttrust_gateway.main:app --port 8080

# Web (build first)
cd apps/web
npm run build
PORT=3000 BACKEND_URL=http://localhost:8000 npm start
```

The web BFF reads `BACKEND_URL` at runtime and forwards `/api/backend/*` to it.
Locally, `BACKEND_URL=http://localhost:8000` works with no CORS/cookie issues
because the browser only talks to the web origin.

## Alembic

```bash
cd database
../.venv/Scripts/python.exe -m alembic upgrade head
```

The control-plane Dockerfile runs `alembic upgrade head` before starting.

## Render (current production project)

Services already created: `agenttrust-web-3se2.onrender.com`,
`agenttrust-control-plane.onrender.com`, `agenttrust-gateway-hcgu.onrender.com`,
managed PostgreSQL and Key Value.

**Do not deploy from this branch without explicit owner permission.**

When approved:

1. Merge the branch to `main` and push to the `deployed` remote
   (`https://github.com/Yashwanthgaddi57/AgentTrustDeployed.git`).
2. Confirm web service environment has `BACKEND_URL` = control-plane URL
   (`https://agenttrust-control-plane.onrender.com`) or an equivalent
   `CONTROL_PLANE_URL` / `NEXT_PUBLIC_API_URL`.
3. Confirm control-plane environment keeps `APP_ENV=production`,
   `CREDENTIAL_ENCRYPTION_KEY`, token signing keys, DB and Redis URLs.
4. Optional email/contact env: `EMAIL_TRANSPORT=smtp`, `SMTP_*`, `EMAIL_FROM`,
   `CONTACT_EMAIL`, `CONTACT_NOTIFY_EMAIL`.
5. Confirm `render.yaml` or the Render dashboard build commands match the
   current service settings. Blueprint creation is not required.
6. Health checks: control plane `/health` and `/ready`; gateway `/health`.
7. Verify login sets HttpOnly cookies on the web domain and `/dashboard` loads.

## Production safety notes

- Never commit `.env`, `.freebuff/`, generated keys or mail credentials.
- Render free PostgreSQL expires; check renewal before relying on it.
- If a Render API key was pasted into chat, rotate/revoke it.
- Production security paths fail closed when required dependencies (DB/token
  key/material) are missing; startup validation is in `config.py`.
