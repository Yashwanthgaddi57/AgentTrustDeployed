"""Security regressions: tools never cross a project or organization boundary.

A tool belongs to exactly one project. An agent may only use tools from its own
project, even when the tool shares an organization. These tests prove that the
rule holds at creation time, at assignment time, at discovery time and at
enforcement time.
"""

from __future__ import annotations

import asyncio
import uuid

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session as OrmSession

from tests.conftest import create_org, headers, register

pytestmark = pytest.mark.security


def _workspace(client):
    account = register(client)
    token = account["access_token"]
    org = create_org(client, token, "Isolation")
    org_id = org["organization"]["id"]
    auth = headers(token, org_id)
    default_project = org["default_project"]["id"]
    created = client.post(
        "/api/v1/projects",
        headers=auth,
        json={"name": f"Other Project {uuid.uuid4().hex[:6]}"},
    )
    assert created.status_code == 201, created.text
    return auth, org_id, default_project, created.json()["id"]


def _tool(client, auth, project_id, name):
    response = client.post(
        "/api/v1/tools",
        headers=auth,
        json={
            "name": name,
            "handler": "read_product_catalogue",
            "description": "Synthetic isolation test tool",
            "project_id": project_id,
            "tool_type": "MOCK",
            "action": "read",
            "input_schema": {"type": "object", "properties": {}},
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def _agent(client, auth, project_id, allowed_tools):
    response = client.post(
        "/api/v1/agents",
        headers=auth,
        json={
            "name": f"Isolation Agent {uuid.uuid4().hex[:6]}",
            "description": "Tenant isolation test agent",
            "project_id": project_id,
            "environment": "development",
            "allowed_tools": allowed_tools,
        },
    )
    return response


def _published_policy(client, auth, tool_name):
    created = client.post(
        "/api/v1/policies",
        headers=auth,
        json={
            "name": f"Isolation Policy {uuid.uuid4().hex[:6]}",
            "description": "Allow the foreign tool by name",
            "rules": [
                {
                    "id": "allow-by-name",
                    "effect": "ALLOW",
                    "priority": 10,
                    "conditions": [{"field": "tool.name", "op": "eq", "value": tool_name}],
                }
            ],
        },
    )
    assert created.status_code == 201, created.text
    body = created.json()
    published = client.post(
        f"/api/v1/policies/versions/{body['latest_version']['id']}/publish",
        headers=auth,
    )
    assert published.status_code == 200, published.text
    return body["id"]


def test_agent_cannot_be_created_with_a_tool_from_another_project(client):
    auth, _org_id, project_a, project_b = _workspace(client)
    foreign = _tool(client, auth, project_b, f"foreign_{uuid.uuid4().hex[:6]}")

    denied = _agent(client, auth, project_a, [foreign["name"]])
    assert denied.status_code == 422, denied.text
    assert "not found in this project" in denied.text

    # The same lookup by tool id must also stay inside the project.
    denied_by_id = _agent(client, auth, project_a, [foreign["id"]])
    assert denied_by_id.status_code == 422, denied_by_id.text


def test_tool_assignment_rejects_a_tool_from_another_project(client):
    auth, _org_id, project_a, project_b = _workspace(client)
    foreign = _tool(client, auth, project_b, f"foreign_{uuid.uuid4().hex[:6]}")
    agent = _agent(client, auth, project_a, [])
    assert agent.status_code == 201, agent.text

    denied = client.post(
        f"/api/v1/agents/{agent.json()['id']}/tools",
        headers=auth,
        json={"tool_id": foreign["id"]},
    )
    assert denied.status_code == 403, denied.text


def test_enforcement_denies_a_tool_registered_in_another_project(client):
    auth, _org_id, project_a, project_b = _workspace(client)
    foreign = _tool(client, auth, project_b, f"foreign_{uuid.uuid4().hex[:6]}")
    agent = _agent(client, auth, project_a, [])
    assert agent.status_code == 201, agent.text
    agent_id = agent.json()["id"]

    policy_id = _published_policy(client, auth, foreign["name"])
    assigned = client.post(
        f"/api/v1/policies/{policy_id}/assign",
        headers=auth,
        json={"agent_id": agent_id},
    )
    assert assigned.status_code == 200, assigned.text

    # Even with an explicit ALLOW rule for the tool name, the gateway must not
    # resolve a tool that belongs to another project.
    from agenttrust.core.db import get_engine
    from agenttrust.core.models import Agent
    from agenttrust_gateway.service import run_execute

    with OrmSession(get_engine()) as session:
        agent_row = session.scalar(select(Agent).where(Agent.id == agent_id))
        assert agent_row is not None
        result = asyncio.run(
            run_execute(
                session,
                agent=agent_row,
                claims={"scope": ""},
                tool_name=foreign["name"],
                action="invoke",
                resource=foreign["name"],
                arguments={},
                idempotency_key=None,
                correlation_id=None,
                approval_token=None,
                requested_amount_cents=None,
                currency="USD",
                source_ip="127.0.0.1",
                user_agent="pytest",
            )
        )
        session.commit()

    assert result["decision"] == "DENY", result
    assert result["reason_code"] == "TOOL_NOT_FOUND", result
    assert result["execution_status"] == "NOT_EXECUTED", result


def test_discovery_hides_tools_from_other_projects(client):
    auth, org_id, project_a, project_b = _workspace(client)
    foreign = _tool(client, auth, project_b, f"foreign_{uuid.uuid4().hex[:6]}")
    agent = _agent(client, auth, project_a, [])
    assert agent.status_code == 201, agent.text

    # Simulate a stale or malicious assignment row pointing across projects.
    from agenttrust.core.db import get_engine
    from agenttrust.core.models import Agent, AgentToolAssignment
    from agenttrust_gateway.service import discover_tools

    with OrmSession(get_engine()) as session:
        agent_row = session.scalar(select(Agent).where(Agent.id == agent.json()["id"]))
        assert agent_row is not None
        session.add(
            AgentToolAssignment(
                org_id=org_id, agent_id=agent_row.id, tool_id=foreign["id"]
            )
        )
        session.commit()
        names = {tool["name"] for tool in discover_tools(session, agent_row)}

    assert foreign["name"] not in names
