"""AgentTrust enforcement gateway (FastAPI).

The gateway is the only component allowed to execute protected tools. Agents
authenticate with a short-lived RS256 credential and never receive downstream
service credentials.
"""

from __future__ import annotations

import asyncio
import logging
import time
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from agenttrust.core.config import get_settings
from agenttrust.core.db import get_db
from agenttrust.core.enforcement import authenticate_agent
from agenttrust.core.exceptions import AgentTrustError, AuthenticationError
from agenttrust.core.gateway_protocol import AuthorizeRequest, ExecuteRequest
from agenttrust.core.logging_utils import configure_logging
from agenttrust.core.redis_client import redis_available

from agenttrust_gateway import __version__
from agenttrust_gateway.service import discover_tools, run_authorize, run_execute

logger = logging.getLogger("agenttrust.gateway")
SETTINGS = get_settings()

_EXECUTION_SEMAPHORE = asyncio.Semaphore(50)


@asynccontextmanager
async def lifespan(app: FastAPI):
    configure_logging()
    SETTINGS.validate_for_startup()
    logger.info("gateway_started", extra={"decision": "startup"})
    yield
    logger.info("gateway_stopped")


app = FastAPI(
    title="AgentTrust Gateway",
    version=__version__,
    description="Runtime authorization and enforcement for AI agent tool calls.",
    lifespan=lifespan,
    docs_url=None if SETTINGS.is_production else "/docs",
    openapi_url=None if SETTINGS.is_production else "/openapi.json",
    redoc_url=None if SETTINGS.is_production else "/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[SETTINGS.frontend_url],
    allow_credentials=False,
    allow_methods=["POST", "GET"],
    allow_headers=["authorization", "content-type", "x-correlation-id"],
)


class LimitBodySizeMiddleware:
    """Cap the request body and replay it to the app.

    A pure ASGI middleware: the body is read once here, checked against the
    limit, then replayed through a fresh receive callable. Using the ASGI
    layer instead of ``@app.middleware("http")`` keeps the replayed body
    visible to FastAPI, which is where the request model is parsed.
    """

    def __init__(self, app, max_bytes: int):
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        for name, value in scope.get("headers", []):
            if name == b"content-length":
                try:
                    declared = int(value)
                except ValueError:
                    await JSONResponse(
                        status_code=400,
                        content={"code": "INVALID_CONTENT_LENGTH", "message": "Invalid Content-Length header."},
                    )(scope, receive, send)
                    return
                if declared > self.max_bytes:
                    await self._too_large(scope, receive, send)
                    return

        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            if message["type"] != "http.request":
                continue
            body.extend(message.get("body", b""))
            if len(body) > self.max_bytes:
                await self._too_large(scope, receive, send)
                return
            if not message.get("more_body", False):
                break

        replayed = False

        async def replay() -> dict:
            nonlocal replayed
            if replayed:
                return {"type": "http.disconnect"}
            replayed = True
            return {"type": "http.request", "body": bytes(body), "more_body": False}

        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                headers.extend(
                    [
                        (b"x-content-type-options", b"nosniff"),
                        (b"x-frame-options", b"DENY"),
                        (b"referrer-policy", b"no-referrer"),
                    ]
                )
                message = {**message, "headers": headers}
            await send(message)

        await self.app(scope, replay, send_with_headers)

    async def _too_large(self, scope, receive, send):
        await JSONResponse(
            status_code=413,
            content={"code": "PAYLOAD_TOO_LARGE", "message": "Request body exceeds the gateway limit."},
        )(scope, receive, send)


app.add_middleware(LimitBodySizeMiddleware, max_bytes=SETTINGS.gateway_max_payload_bytes)


@app.exception_handler(AgentTrustError)
async def agenttrust_error_handler(request: Request, exc: AgentTrustError):
    return JSONResponse(status_code=exc.status_code, content=exc.to_dict())


@app.exception_handler(Exception)
async def unhandled_error_handler(request: Request, exc: Exception):
    logger.exception("unhandled_gateway_error")
    return JSONResponse(
        status_code=500,
        content={"code": "INTERNAL_ERROR", "message": "An unexpected error occurred."},
    )


def _bearer(request: Request) -> str:
    header = request.headers.get("authorization", "")
    if not header.lower().startswith("bearer "):
        raise AuthenticationError("Missing Bearer agent credential.")
    token = header[7:].strip()
    if not token:
        raise AuthenticationError("Empty agent credential.")
    return token


def _client_meta(request: Request) -> tuple[str, str]:
    ip = request.client.host if request.client else ""
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        ip = forwarded.split(",")[0].strip()
    return ip, request.headers.get("user-agent", "")[:300]


@app.get("/health")
async def health():
    return {"status": "ok", "service": "agenttrust-gateway", "version": __version__}


@app.get("/ready")
async def ready(db: Session = Depends(get_db)):
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "unavailable"
    redis_status = "ok" if redis_available() else "unavailable"
    ok = db_status == "ok"
    return JSONResponse(
        status_code=200 if ok else 503,
        content={
            "status": "ready" if ok else "degraded",
            "database": db_status,
            "redis": redis_status,
            "policy_engine": SETTINGS.policy_engine,
        },
    )


@app.post("/api/v1/gateway/authorize")
async def authorize(
    payload: AuthorizeRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    started = time.perf_counter()
    token = _bearer(request)
    agent, claims = authenticate_agent(db, token)
    ip, ua = _client_meta(request)
    result = await run_authorize(
        db,
        agent=agent,
        claims=claims,
        tool_name=payload.tool,
        action=payload.action,
        resource=payload.resource,
        arguments=payload.arguments,
        correlation_id=payload.correlation_id,
        requested_amount_cents=payload.requested_amount_cents,
        currency=payload.currency,
        source_ip=ip,
        user_agent=ua,
    )
    db.commit()
    result["total_latency_ms"] = int((time.perf_counter() - started) * 1000)
    return result


@app.post("/api/v1/gateway/execute")
async def execute(
    payload: ExecuteRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    started = time.perf_counter()
    token = _bearer(request)
    agent, claims = authenticate_agent(db, token)
    ip, ua = _client_meta(request)
    async with _EXECUTION_SEMAPHORE:
        result = await run_execute(
            db,
            agent=agent,
            claims=claims,
            tool_name=payload.tool,
            action=payload.action,
            resource=payload.resource,
            arguments=payload.arguments,
            idempotency_key=payload.idempotency_key,
            correlation_id=payload.correlation_id,
            approval_token=payload.approval_token,
            requested_amount_cents=payload.requested_amount_cents,
            currency=payload.currency,
            source_ip=ip,
            user_agent=ua,
        )
    db.commit()
    result["total_latency_ms"] = int((time.perf_counter() - started) * 1000)
    return result


@app.get("/api/v1/gateway/tools")
async def tools(request: Request, db: Session = Depends(get_db)):
    token = _bearer(request)
    agent, _claims = authenticate_agent(db, token)
    return {"tools": discover_tools(db, agent)}
