"""Public contact form endpoint.

Messages are stored in the database and, when a notification mailbox is
configured, delivered by email. No contact address is hardcoded.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from agenttrust.core.config import get_settings
from agenttrust.core.crypto import sha256_hex
from agenttrust.core.db import get_db
from agenttrust.core.mailer import send_email
from agenttrust.core.models import ContactMessage
from agenttrust.core.rate_limiter import consume_rate_limit

router = APIRouter(prefix="/api/v1", tags=["contact"])
SETTINGS = get_settings()


class ContactRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    subject: str = Field(min_length=1, max_length=200)
    message: str = Field(min_length=10, max_length=5000)
    # Honeypot. Real users never fill this hidden field.
    website: str = Field(default="", max_length=200)


@router.post("/contact", status_code=201)
def submit_contact(payload: ContactRequest, request: Request, db: Session = Depends(get_db)):
    ip = request.client.host if request.client else "unknown"
    consume_rate_limit(
        f"contact:ip:{sha256_hex(ip)}",
        limit=SETTINGS.contact_rate_limit_per_hour,
        window_seconds=3600,
        message="Too many contact requests. Try again later.",
    )

    # Spam trap: pretend success so automated senders get no signal, but store
    # and forward nothing.
    if payload.website.strip():
        return {"ok": True, "message": "Thanks. Your message was received."}

    record = ContactMessage(
        name=payload.name.strip(),
        email=payload.email.lower().strip(),
        subject=payload.subject.strip(),
        message=payload.message.strip(),
        ip_hash=sha256_hex(ip),
        user_agent=request.headers.get("user-agent", "")[:300],
    )
    db.add(record)
    db.commit()

    notify_to = SETTINGS.contact_notify_email or SETTINGS.contact_email
    if notify_to:
        send_email(
            notify_to,
            f"[AgentTrust contact] {record.subject}",
            (
                f"New contact form message\n\n"
                f"Name: {record.name}\n"
                f"Email: {record.email}\n"
                f"Subject: {record.subject}\n"
                f"Message ID: {record.id}\n\n"
                f"{record.message}\n"
            ),
        )
    return {
        "ok": True,
        "message": "Thanks. Your message was received.",
        "id": record.id,
    }
