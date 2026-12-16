"""The gateway body-size middleware must cap the body and still deliver it.

A previous version consumed the request stream and patched
``request._receive``, which never reached the FastAPI request model: every
authorize call failed with 422 "body: field required". These tests call the
middleware at the ASGI layer and assert that the body arrives intact.
"""

import asyncio
import json

from agenttrust_gateway.main import LimitBodySizeMiddleware


def _run(coro):
    return asyncio.run(coro)


def _make_receive(body: bytes):
    sent = False

    async def receive():
        nonlocal sent
        if sent:
            return {"type": "http.disconnect"}
        sent = True
        return {"type": "http.request", "body": body, "more_body": False}

    return receive


def test_body_reaches_downstream_app():
    received = {}

    async def app(scope, receive, send):
        message = await receive()
        received["body"] = message["body"]
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    sent_messages = []

    async def send(message):
        sent_messages.append(message)

    payload = json.dumps({"tool": "read_product_catalogue"}).encode()
    middleware = LimitBodySizeMiddleware(app, max_bytes=1024)
    scope = {
        "type": "http",
        "headers": [(b"content-type", b"application/json")],
        "method": "POST",
    }

    _run(middleware(scope, _make_receive(payload), send))

    assert received["body"] == payload
    assert sent_messages[0]["status"] == 200
    headers = dict(sent_messages[0]["headers"])
    assert headers[b"x-content-type-options"] == b"nosniff"


def test_oversized_body_is_rejected():
    reached_app = False

    async def app(scope, receive, send):  # pragma: no cover - must not run
        nonlocal reached_app
        reached_app = True

    sent_messages = []

    async def send(message):
        sent_messages.append(message)

    scope = {"type": "http", "headers": [], "method": "POST"}
    middleware = LimitBodySizeMiddleware(app, max_bytes=10)

    _run(middleware(scope, _make_receive(b"x" * 50), send))

    assert reached_app is False
    assert sent_messages[0]["status"] == 413


def test_declared_length_over_limit_is_rejected():
    async def app(scope, receive, send):  # pragma: no cover - must not run
        raise AssertionError("app should not be called")

    sent_messages = []

    async def send(message):
        sent_messages.append(message)

    scope = {
        "type": "http",
        "headers": [(b"content-length", b"5000")],
        "method": "POST",
    }
    middleware = LimitBodySizeMiddleware(app, max_bytes=1024)

    _run(middleware(scope, _make_receive(b"{}"), send))

    assert sent_messages[0]["status"] == 413
