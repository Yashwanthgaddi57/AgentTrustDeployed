"""Password recovery, rate limiting, session revocation and contact form tests."""

from __future__ import annotations

import re
from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from tests.conftest import register, unique_email

GOOD_PASSWORD = "TestPassw0rd!2026"
NEW_PASSWORD = "NewPassw0rd!2026"


def _capture_reset_token(monkeypatch):
    sent: list[dict] = []

    def fake_send_email(to, subject, text, **kwargs):
        sent.append({"to": to, "subject": subject, "text": text})

        class Result:
            delivered = False
            transport = "console"
            is_console = True

        return Result()

    monkeypatch.setattr("agenttrust_control_plane.routers.auth.send_email", fake_send_email)
    return sent


def _token_from_sent(sent: list[dict]) -> str:
    match = re.search(r"/reset-password\?token=([A-Za-z0-9_\-%]+)", sent[-1]["text"])
    assert match, sent[-1]["text"]
    return match.group(1)


def test_password_reset_request_is_enumeration_safe_and_delivers_email(client, monkeypatch):
    sent = _capture_reset_token(monkeypatch)
    email = unique_email("reset")
    register(client, email=email)

    existing = client.post("/api/v1/auth/request-password-reset", json={"email": email})
    unknown = client.post(
        "/api/v1/auth/request-password-reset", json={"email": unique_email("missing")}
    )
    assert existing.status_code == 200, existing.text
    assert unknown.status_code == 200, unknown.text
    assert existing.json() == unknown.json()
    assert sent and sent[-1]["to"] == email


def test_password_reset_changes_password_and_revokes_sessions(client, monkeypatch):
    sent = _capture_reset_token(monkeypatch)
    email = unique_email("flow")
    account = register(client, email=email, password=GOOD_PASSWORD)
    token = account["access_token"]
    auth = {"authorization": f"Bearer {token}"}
    assert client.get("/api/v1/auth/me", headers=auth).status_code == 200

    requested = client.post("/api/v1/auth/request-password-reset", json={"email": email})
    assert requested.status_code == 200
    reset_token = _token_from_sent(sent)

    weak = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": "short"},
    )
    assert weak.status_code == 422

    reset = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": NEW_PASSWORD},
    )
    assert reset.status_code == 200, reset.text

    # Existing access tokens and refresh sessions are invalid immediately.
    assert client.get("/api/v1/auth/me", headers=auth).status_code == 401
    sessions = client.get("/api/v1/auth/sessions", headers=auth)
    assert sessions.status_code == 401

    old_login = client.post("/api/v1/auth/login", json={"email": email, "password": GOOD_PASSWORD})
    assert old_login.status_code == 401
    new_login = client.post("/api/v1/auth/login", json={"email": email, "password": NEW_PASSWORD})
    assert new_login.status_code == 200, new_login.text

    # The reset token is single use.
    reused = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": GOOD_PASSWORD},
    )
    assert reused.status_code == 422


def test_expired_and_invalid_reset_tokens_are_rejected(client):
    invalid = client.post(
        "/api/v1/auth/reset-password",
        json={"token": "not-a-real-token", "new_password": NEW_PASSWORD},
    )
    assert invalid.status_code == 422

    from agenttrust.core.crypto import sha256_hex
    from agenttrust.core.db import get_session_factory
    from agenttrust.core.models import User

    email = unique_email("expired")
    register(client, email=email, password=GOOD_PASSWORD)
    session = get_session_factory()()
    try:
        user = session.scalar(select(User).where(User.email == email))
        user.password_reset_token_hash = sha256_hex("expired-token")
        user.password_reset_expires_at = datetime.now(UTC) - timedelta(minutes=1)
        session.commit()
    finally:
        session.close()

    expired = client.post(
        "/api/v1/auth/reset-password",
        json={"token": "expired-token", "new_password": NEW_PASSWORD},
    )
    assert expired.status_code == 422
    assert "expired" in expired.json()["message"].lower()


def test_password_recovery_is_rate_limited(client):
    email = unique_email("limited")
    register(client, email=email)
    statuses = []
    for _ in range(6):
        response = client.post("/api/v1/auth/request-password-reset", json={"email": email})
        statuses.append(response.status_code)
    assert statuses[:5] == [200] * 5
    assert statuses[5] == 429


def test_verify_email_rejects_bad_token(client):
    response = client.post("/api/v1/auth/verify-email?token=bad-token")
    assert response.status_code == 422


def test_contact_form_persists_and_notifies(client, monkeypatch):
    from agenttrust_control_plane.routers import contact as contact_router
    from agenttrust.core.db import get_session_factory
    from agenttrust.core.models import ContactMessage

    sent: list[dict] = []

    def fake_send_email(to, subject, text, **kwargs):
        sent.append({"to": to, "subject": subject, "text": text})

        class Result:
            delivered = True
            transport = "smtp"
            is_console = False

        return Result()

    monkeypatch.setattr(contact_router, "send_email", fake_send_email)
    monkeypatch.setattr(contact_router.SETTINGS, "contact_notify_email", "inbox@company.test")
    email = unique_email("contact")
    response = client.post(
        "/api/v1/contact",
        json={
            "name": "Ada Lovelace",
            "email": email,
            "subject": "Deployment question",
            "message": "We need help connecting a LangGraph agent to ServiceNow.",
        },
    )
    assert response.status_code == 201, response.text
    message_id = response.json()["id"]
    assert sent and sent[-1]["to"] == "inbox@company.test"

    session = get_session_factory()()
    try:
        row = session.get(ContactMessage, message_id)
        assert row is not None
        assert row.email == email
        assert row.status == "NEW"
        assert row.ip_hash and len(row.ip_hash) == 64
    finally:
        session.close()


def test_contact_form_validation_honeypot_and_rate_limit(client):
    from agenttrust.core.db import get_session_factory
    from agenttrust.core.models import ContactMessage

    bad = client.post(
        "/api/v1/contact",
        json={"name": "A", "email": "not-an-email", "subject": "x", "message": "short"},
    )
    assert bad.status_code == 422

    spam_email = unique_email("spam")
    trapped = client.post(
        "/api/v1/contact",
        json={
            "name": "Bot",
            "email": spam_email,
            "subject": "Buy things",
            "message": "This is a spam message sent by a bot.",
            "website": "https://spam.invalid",
        },
    )
    assert trapped.status_code == 201
    session = get_session_factory()()
    try:
        rows = session.scalars(select(ContactMessage).where(ContactMessage.email == spam_email)).all()
        assert rows == []
    finally:
        session.close()

    # The honeypot request already consumed one of the five hourly slots.
    statuses = []
    for index in range(5):
        response = client.post(
            "/api/v1/contact",
            json={
                "name": "Real User",
                "email": unique_email(f"limit{index}"),
                "subject": "Question",
                "message": "A legitimate message that is long enough.",
            },
        )
        statuses.append(response.status_code)
    assert statuses[:4] == [201] * 4
    assert statuses[4] == 429


def test_change_password_revokes_sessions(client):
    email = unique_email("change")
    account = register(client, email=email, password=GOOD_PASSWORD)
    token = account["access_token"]
    headers = {"authorization": f"Bearer {token}"}
    changed = client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"current_password": GOOD_PASSWORD, "new_password": NEW_PASSWORD},
    )
    assert changed.status_code == 200, changed.text
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401
    login = client.post("/api/v1/auth/login", json={"email": email, "password": NEW_PASSWORD})
    assert login.status_code == 200, login.text
