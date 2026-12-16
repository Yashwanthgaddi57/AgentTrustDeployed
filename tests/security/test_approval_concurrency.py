"""Approval decisions must not race.

Two approvers can press "approve" at the same moment. Only one decision may
win, only one approval token may be issued, and the request must not be decided
twice. The control plane makes this true by loading the approval row with a
database lock (``SELECT ... FOR UPDATE``).
"""

from __future__ import annotations

import asyncio
import os
import uuid
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from agenttrust.core.db import session_scope
from agenttrust.core.models import ApprovalDecision, ApprovalRequest, OrganizationMember
from tests.conftest import create_org, headers, register

pytestmark = pytest.mark.integration


def _second_approver(client, org_id: str) -> str:
    account = register(client, name="Second Approver")
    with session_scope() as db:
        db.add(
            OrganizationMember(
                id=f"om_{uuid.uuid4().hex[:12]}",
                org_id=org_id,
                user_id=account["user"]["id"],
                role="ADMIN",
            )
        )
    return account["access_token"]


def _pending_approval(org_id: str, project_id: str) -> str:
    approval_id = f"apr_{uuid.uuid4().hex[:12]}"
    with session_scope() as db:
        db.add(
            ApprovalRequest(
                id=approval_id,
                org_id=org_id,
                project_id=project_id,
                agent_id=f"agt_{uuid.uuid4().hex[:8]}",
                tool_id=f"tool_{uuid.uuid4().hex[:8]}",
                tool_name="create_purchase_order",
                action="invoke",
                resource="purchase_order",
                parameters_redacted={"amount": 2500},
                parameters_digest=uuid.uuid4().hex,
                required_approvals=1,
                approvals_received=0,
                status="PENDING",
                expires_at=datetime.now(UTC) + timedelta(hours=1),
            )
        )
    return approval_id


def _workspace(client):
    owner = register(client, name="Owner")
    org = create_org(client, owner["access_token"], "Approval Race")
    org_id = org["organization"]["id"]
    return owner, org_id, org["default_project"]["id"]


def test_decision_loads_the_approval_row_with_a_lock(client, monkeypatch):
    """The approve endpoint must ask the database to lock the approval row."""
    from sqlalchemy.orm import Session

    original_get = Session.get
    locked: list[bool] = []

    def spy_get(self, entity, ident, *args, **kwargs):
        if getattr(entity, "__name__", "") == "ApprovalRequest":
            locked.append(kwargs.get("with_for_update") is True)
        return original_get(self, entity, ident, *args, **kwargs)

    monkeypatch.setattr(Session, "get", spy_get)

    owner, org_id, project_id = _workspace(client)
    approval_id = _pending_approval(org_id, project_id)
    response = client.post(
        f"/api/v1/approvals/{approval_id}/approve",
        headers=headers(owner["access_token"], org_id),
        json={"reason": "lock probe"},
    )
    assert response.status_code == 200, response.text
    assert True in locked, "approval was loaded without a row lock"


@pytest.mark.skipif(
    not os.environ.get("DATABASE_URL", "").startswith("postgresql"),
    reason="row locks are only enforced by PostgreSQL",
)
def test_concurrent_approvers_get_one_decision(client):
    owner, org_id, project_id = _workspace(client)
    approvers = [_second_approver(client, org_id) for _ in range(9)]
    approval_id = _pending_approval(org_id, project_id)

    approver_headers = [headers(owner["access_token"], org_id)] + [
        headers(token, org_id) for token in approvers
    ]

    from agenttrust_control_plane.main import app

    async def decide_all() -> list[int]:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:

            async def decide(auth_headers: dict[str, str]) -> int:
                response = await ac.post(
                    f"/api/v1/approvals/{approval_id}/approve",
                    headers=auth_headers,
                    json={"reason": "concurrent approval probe"},
                )
                return response.status_code

            return list(await asyncio.gather(*(decide(h) for h in approver_headers)))

    results = asyncio.run(decide_all())
    assert results.count(200) == 1, results
    assert results.count(409) == len(approver_headers) - 1, results

    with session_scope() as db:
        approval = db.get(ApprovalRequest, approval_id)
        assert approval is not None
        assert approval.status == "APPROVED"
        assert approval.approvals_received == 1
        assert approval.approval_token_hash is not None
        decisions = (
            db.query(ApprovalDecision)
            .filter(ApprovalDecision.approval_request_id == approval_id)
            .count()
        )
        assert decisions == 1
