"""MCP discovery and execution end to end.

These tests start a real MCP server over stdio (``tests/fixtures/mcp_echo_server.py``)
and prove three things:

* discovery reads the real tool list,
* enabling a discovered tool provisions a gateway tool, and
* the gateway calls the downstream MCP tool after an ALLOW decision.
"""

from __future__ import annotations

import asyncio
import socket
import subprocess
import sys
import time
import uuid
from pathlib import Path

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session as OrmSession

from tests.conftest import create_org, headers, register

pytestmark = pytest.mark.integration

FIXTURE_SERVER = Path(__file__).resolve().parents[1] / "fixtures" / "mcp_echo_server.py"
FIXTURE_HTTP_SERVER = Path(__file__).resolve().parents[1] / "fixtures" / "mcp_http_echo_server.py"


@pytest.fixture(scope="module")
def workspace(client):
    account = register(client)
    token = account["access_token"]
    org = create_org(client, token, "MCP Execution")
    return {
        "auth": headers(token, org["organization"]["id"]),
        "org_id": org["organization"]["id"],
        "project_id": org["default_project"]["id"],
    }


@pytest.fixture(scope="module")
def http_mcp_endpoint():
    """Start a real streamable-HTTP MCP server on a free loopback port."""
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]

    process = subprocess.Popen(  # noqa: S603 - fixed interpreter and fixture path
        [sys.executable, str(FIXTURE_HTTP_SERVER), str(port)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        deadline = time.time() + 30
        while time.time() < deadline:
            with socket.socket() as probe:
                probe.settimeout(0.5)
                if probe.connect_ex(("127.0.0.1", port)) == 0:
                    break
            time.sleep(0.25)
        else:
            pytest.fail("HTTP MCP fixture server did not start")
        yield f"http://127.0.0.1:{port}/mcp"
    finally:
        process.terminate()
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            process.kill()


def _create_http_server(client, workspace, endpoint):
    response = client.post(
        "/api/v1/mcp-servers",
        headers=workspace["auth"],
        json={
            "name": f"HTTP MCP {uuid.uuid4().hex[:6]}",
            "description": "Local streamable HTTP MCP server used by tests.",
            "project_id": workspace["project_id"],
            "transport": "STREAMABLE_HTTP",
            "endpoint": endpoint,
            "auth_type": "NONE",
            "timeout_ms": 30000,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def _create_stdio_server(client, workspace):
    response = client.post(
        "/api/v1/mcp-servers",
        headers=workspace["auth"],
        json={
            "name": f"Echo MCP {uuid.uuid4().hex[:6]}",
            "description": "Local stdio MCP server used by tests.",
            "project_id": workspace["project_id"],
            "transport": "STDIO",
            "command": "python",
            "command_args": [str(FIXTURE_SERVER)],
            "auth_type": "NONE",
            "timeout_ms": 30000,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def _discover(client, workspace, server_id):
    response = client.post(f"/api/v1/mcp-servers/{server_id}/discover", headers=workspace["auth"])
    assert response.status_code == 200, response.text
    return response.json()


def _enable(client, workspace, server_id, tool_id):
    response = client.patch(
        f"/api/v1/mcp-servers/{server_id}/tools/{tool_id}",
        headers=workspace["auth"],
        json={"status": "ENABLED"},
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_discovery_reads_real_tools_and_enable_provisions_gateway_tool(client, workspace):
    server = _create_stdio_server(client, workspace)
    body = _discover(client, workspace, server["id"])
    names = {tool["name"] for tool in body["tools"]}
    assert {"echo", "add"} <= names
    add_tool = next(tool for tool in body["tools"] if tool["name"] == "add")
    assert add_tool["status"] == "DISCOVERED"
    assert add_tool["gateway_tool_id"] is None

    enabled = _enable(client, workspace, server["id"], add_tool["id"])
    assert enabled["status"] == "ENABLED"
    gateway_tool_id = enabled["gateway_tool_id"]
    assert gateway_tool_id

    tool = client.get(f"/api/v1/tools/{gateway_tool_id}", headers=workspace["auth"])
    assert tool.status_code == 200, tool.text
    data = tool.json()
    assert data["tool_type"] == "MCP"
    assert data["handler"] == "add"
    assert data["status"] == "ACTIVE"
    assert data["input_schema"]["properties"]

    disabled = client.patch(
        f"/api/v1/mcp-servers/{server['id']}/tools/{add_tool['id']}",
        headers=workspace["auth"],
        json={"status": "DISABLED"},
    )
    assert disabled.status_code == 200, disabled.text
    assert client.get(f"/api/v1/tools/{gateway_tool_id}", headers=workspace["auth"]).json()["status"] == "DISABLED"


def test_gateway_executes_enabled_mcp_tool(client, workspace):
    server = _create_stdio_server(client, workspace)
    tools = _discover(client, workspace, server["id"])["tools"]
    add_tool = next(tool for tool in tools if tool["name"] == "add")
    gateway_tool_id = _enable(client, workspace, server["id"], add_tool["id"])["gateway_tool_id"]
    gateway_tool = client.get(f"/api/v1/tools/{gateway_tool_id}", headers=workspace["auth"]).json()

    agent = client.post(
        "/api/v1/agents",
        headers=workspace["auth"],
        json={
            "name": f"MCP Agent {uuid.uuid4().hex[:6]}",
            "description": "Runs MCP tools through the gateway",
            "project_id": workspace["project_id"],
            "environment": "development",
            "risk_classification": "MEDIUM",
            "allowed_tools": [gateway_tool["name"]],
        },
    )
    assert agent.status_code == 201, agent.text
    agent_id = agent.json()["id"]

    policy = client.post(
        "/api/v1/policies",
        headers=workspace["auth"],
        json={
            "name": f"MCP Policy {uuid.uuid4().hex[:6]}",
            "description": "Allow the MCP add tool",
            "rules": [
                {
                    "id": "allow-mcp-add",
                    "effect": "ALLOW",
                    "priority": 50,
                    "conditions": [
                        {"field": "tool.name", "op": "eq", "value": gateway_tool["name"]},
                    ],
                }
            ],
        },
    )
    assert policy.status_code == 201, policy.text
    policy_body = policy.json()
    published = client.post(
        f"/api/v1/policies/versions/{policy_body['latest_version']['id']}/publish",
        headers=workspace["auth"],
    )
    assert published.status_code == 200, published.text
    assigned = client.post(
        f"/api/v1/policies/{policy_body['id']}/assign",
        headers=workspace["auth"],
        json={"agent_id": agent_id},
    )
    assert assigned.status_code == 200, assigned.text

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
                tool_name=gateway_tool["name"],
                action="invoke",
                resource=gateway_tool["name"],
                arguments={"a": 2, "b": 3},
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

    assert result["decision"] == "ALLOW", result
    assert result["execution_status"] == "EXECUTED", result
    assert result["result"] == {"sum": 5, "server": "agenttrust-test-mcp"}


def test_deleting_server_disables_bound_tools(client, workspace):
    server = _create_stdio_server(client, workspace)
    tools = _discover(client, workspace, server["id"])["tools"]
    echo_tool = next(tool for tool in tools if tool["name"] == "echo")
    gateway_tool_id = _enable(client, workspace, server["id"], echo_tool["id"])["gateway_tool_id"]

    assert client.delete(f"/api/v1/mcp-servers/{server['id']}", headers=workspace["auth"]).status_code == 200
    tool = client.get(f"/api/v1/tools/{gateway_tool_id}", headers=workspace["auth"])
    assert tool.status_code == 200, tool.text
    assert tool.json()["status"] == "DISABLED"


def test_tool_test_endpoint_checks_mcp_server(client, workspace):
    server = _create_stdio_server(client, workspace)
    tools = _discover(client, workspace, server["id"])["tools"]
    add_tool = next(tool for tool in tools if tool["name"] == "add")
    gateway_tool_id = _enable(client, workspace, server["id"], add_tool["id"])["gateway_tool_id"]

    checked = client.post(f"/api/v1/tools/{gateway_tool_id}/test", headers=workspace["auth"])
    assert checked.status_code == 200, checked.text
    body = checked.json()
    assert body["ok"] is True, body
    assert body["tools"] >= 2
    assert "add" in body["detail"]


def test_tool_test_endpoint_reports_unreachable_mcp_server(client, workspace):
    server = _create_stdio_server(client, workspace)
    tools = _discover(client, workspace, server["id"])["tools"]
    echo_tool = next(tool for tool in tools if tool["name"] == "echo")
    gateway_tool_id = _enable(client, workspace, server["id"], echo_tool["id"])["gateway_tool_id"]

    broken = client.patch(
        f"/api/v1/mcp-servers/{server['id']}",
        headers=workspace["auth"],
        json={"command": "python", "command_args": ["-c", "import sys; sys.exit(1)"]},
    )
    assert broken.status_code == 200, broken.text

    checked = client.post(f"/api/v1/tools/{gateway_tool_id}/test", headers=workspace["auth"])
    assert checked.status_code == 200, checked.text
    assert checked.json()["ok"] is False


def test_gateway_executes_mcp_tool_over_streamable_http(client, workspace, http_mcp_endpoint):
    server = _create_http_server(client, workspace, http_mcp_endpoint)

    tested = client.post(f"/api/v1/mcp-servers/{server['id']}/test", headers=workspace["auth"])
    assert tested.status_code == 200, tested.text
    assert tested.json()["ok"] is True, tested.text

    tools = _discover(client, workspace, server["id"])["tools"]
    add_tool = next(tool for tool in tools if tool["name"] == "add")
    gateway_tool_id = _enable(client, workspace, server["id"], add_tool["id"])["gateway_tool_id"]
    gateway_tool = client.get(f"/api/v1/tools/{gateway_tool_id}", headers=workspace["auth"]).json()

    agent = client.post(
        "/api/v1/agents",
        headers=workspace["auth"],
        json={
            "name": f"HTTP MCP Agent {uuid.uuid4().hex[:6]}",
            "description": "Runs an HTTP MCP tool through the gateway",
            "project_id": workspace["project_id"],
            "environment": "development",
            "risk_classification": "MEDIUM",
            "allowed_tools": [gateway_tool["name"]],
        },
    )
    assert agent.status_code == 201, agent.text
    agent_id = agent.json()["id"]

    policy = client.post(
        "/api/v1/policies",
        headers=workspace["auth"],
        json={
            "name": f"HTTP MCP Policy {uuid.uuid4().hex[:6]}",
            "description": "Allow the HTTP MCP add tool",
            "rules": [
                {
                    "id": "allow-http-mcp-add",
                    "effect": "ALLOW",
                    "priority": 50,
                    "conditions": [
                        {"field": "tool.name", "op": "eq", "value": gateway_tool["name"]},
                    ],
                }
            ],
        },
    )
    assert policy.status_code == 201, policy.text
    policy_body = policy.json()
    published = client.post(
        f"/api/v1/policies/versions/{policy_body['latest_version']['id']}/publish",
        headers=workspace["auth"],
    )
    assert published.status_code == 200, published.text
    assigned = client.post(
        f"/api/v1/policies/{policy_body['id']}/assign",
        headers=workspace["auth"],
        json={"agent_id": agent_id},
    )
    assert assigned.status_code == 200, assigned.text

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
                tool_name=gateway_tool["name"],
                action="invoke",
                resource=gateway_tool["name"],
                arguments={"a": 2, "b": 3},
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

    assert result["decision"] == "ALLOW", result
    assert result["execution_status"] == "EXECUTED", result
    assert result["result"] == {"sum": 5, "server": "agenttrust-test-http-mcp"}
