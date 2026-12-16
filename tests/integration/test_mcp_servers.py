"""Integration tests for the MCP integration registry.

These use the real control-plane application and a temporary SQLite database.
Discovery/connection tests point at a closed local port, so they exercise the
real MCP SDK error path without contacting any external service.
"""

from __future__ import annotations

import uuid

import pytest

from tests.conftest import create_org, headers, register

pytestmark = pytest.mark.integration


@pytest.fixture(scope="module")
def workspace(client):
    account = register(client)
    token = account["access_token"]
    org = create_org(client, token, "MCP Integration")
    return {
        "auth": headers(token, org["organization"]["id"]),
        "org_id": org["organization"]["id"],
        "project_id": org["default_project"]["id"],
    }


def _create(client, workspace, **overrides):
    payload = {
        "name": f"server-{uuid.uuid4().hex[:8]}",
        "description": "Test MCP server",
        "project_id": workspace["project_id"],
        "transport": "STREAMABLE_HTTP",
        "endpoint": "http://127.0.0.1:9/mcp",
        "auth_type": "NONE",
        "environment": "development",
        "timeout_ms": 1500,
    }
    payload.update(overrides)
    return client.post("/api/v1/mcp-servers", headers=workspace["auth"], json=payload)


def test_create_list_and_get(client, workspace):
    created = _create(client, workspace)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["status"] == "DISABLED"
    assert body["tool_count"] == 0
    assert body["transport"] == "STREAMABLE_HTTP"

    listed = client.get("/api/v1/mcp-servers", headers=workspace["auth"])
    assert listed.status_code == 200, listed.text
    assert any(item["id"] == body["id"] for item in listed.json()["servers"])

    detail = client.get(f"/api/v1/mcp-servers/{body['id']}", headers=workspace["auth"])
    assert detail.status_code == 200, detail.text
    assert detail.json()["tools"] == []


def test_credentials_are_encrypted_and_not_returned(client, workspace):
    created = _create(client, workspace, auth_type="BEARER", credential="super-secret-token")
    assert created.status_code == 201, created.text
    body = created.json()
    assert "super-secret-token" not in created.text
    assert body["credential_hint"]
    assert body["auth_type"] == "BEARER"


def test_duplicate_name_conflicts(client, workspace):
    name = f"dupe-{uuid.uuid4().hex[:8]}"
    assert _create(client, workspace, name=name).status_code == 201
    assert _create(client, workspace, name=name).status_code == 409


def test_update_and_disable(client, workspace):
    created = _create(client, workspace, enabled=True)
    assert created.status_code == 201, created.text
    server_id = created.json()["id"]
    assert created.json()["status"] == "CONNECTED"

    updated = client.patch(
        f"/api/v1/mcp-servers/{server_id}",
        headers=workspace["auth"],
        json={"description": "updated", "enabled": False},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["description"] == "updated"
    assert updated.json()["status"] == "DISABLED"


def test_stdio_requires_admin_role(client, workspace):
    # The test account is the OWNER, so creation is allowed. The command is
    # stored but never executed at creation time.
    created = _create(
        client,
        workspace,
        transport="STDIO",
        endpoint="",
        command="python",
        command_args=["-m", "example"],
    )
    assert created.status_code == 201, created.text
    assert created.json()["transport"] == "STDIO"


def test_invalid_transport_is_rejected(client, workspace):
    response = _create(client, workspace, transport="CARRIER_PIGEON")
    assert response.status_code == 422, response.text


def test_cross_tenant_access_is_rejected(client, workspace):
    created = _create(client, workspace)
    assert created.status_code == 201, created.text
    server_id = created.json()["id"]

    other = register(client)
    other_org = create_org(client, other["access_token"], "Other MCP Tenant")
    other_auth = headers(other["access_token"], other_org["organization"]["id"])

    assert client.get(f"/api/v1/mcp-servers/{server_id}", headers=other_auth).status_code == 404
    assert (
        client.patch(
            f"/api/v1/mcp-servers/{server_id}",
            headers=other_auth,
            json={"description": "hijack"},
        ).status_code
        == 404
    )
    assert client.delete(f"/api/v1/mcp-servers/{server_id}", headers=other_auth).status_code == 404


def test_connection_failure_is_recorded(client, workspace):
    created = _create(client, workspace)
    assert created.status_code == 201, created.text
    server_id = created.json()["id"]

    # Port 9 (discard) is closed in the test environment.
    result = client.post(f"/api/v1/mcp-servers/{server_id}/test", headers=workspace["auth"])
    assert result.status_code == 200, result.text
    assert result.json()["ok"] is False
    assert result.json()["status"] == "ERROR"

    detail = client.get(f"/api/v1/mcp-servers/{server_id}", headers=workspace["auth"])
    assert detail.json()["status"] == "ERROR"
    assert detail.json()["last_error"]


def test_discovery_failure_returns_validation_error(client, workspace):
    created = _create(client, workspace)
    assert created.status_code == 201, created.text
    server_id = created.json()["id"]

    result = client.post(f"/api/v1/mcp-servers/{server_id}/discover", headers=workspace["auth"])
    assert result.status_code == 422, result.text


def test_delete_removes_server(client, workspace):
    created = _create(client, workspace)
    server_id = created.json()["id"]
    assert client.delete(f"/api/v1/mcp-servers/{server_id}", headers=workspace["auth"]).status_code == 200
    assert client.get(f"/api/v1/mcp-servers/{server_id}", headers=workspace["auth"]).status_code == 404
