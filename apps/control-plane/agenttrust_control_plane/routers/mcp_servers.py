"""MCP integration registry.

Customers register downstream MCP servers here. Connection testing and tool
discovery use the official MCP SDK. Credentials are encrypted at rest and are
never returned to callers or agents.

Security notes
--------------
* Only members with ``tool:manage`` may create or change a connection.
* STDIO servers execute a local command, so they are restricted to OWNER and
  ADMIN roles. Ordinary users can never launch shell commands from the UI.
* Discovered tools are recorded but disabled until an administrator enables
  them. Discovery grants no permission by itself.
* Endpoint URLs are validated to be http(s) and are not fetched with a
  follow-anywhere redirect policy.
"""

from __future__ import annotations

import asyncio
import re
from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from agenttrust.core.crypto import encrypt_secret, mask_secret
from agenttrust.core.db import get_db
from agenttrust.core.exceptions import Conflict, NotFound, PermissionDenied, ValidationError
from agenttrust.core.mcp_client import HTTP_TRANSPORTS, list_mcp_tools, server_to_config
from agenttrust.core.models import (
    MCPDiscoveredTool,
    MCPServer,
    Project,
    Tool,
    ToolVersion,
)

from agenttrust_control_plane.deps import AuthContext, require_permission
from agenttrust_control_plane.presenters import iso

router = APIRouter(prefix="/api/v1/mcp-servers", tags=["mcp"])

TRANSPORTS = {"STREAMABLE_HTTP", "SSE", "STDIO"}
AUTH_TYPES = {"NONE", "BEARER", "API_KEY"}
STATUSES = {"CONNECTED", "DISABLED", "ERROR"}
TOOL_STATUSES = {"DISCOVERED", "ENABLED", "DISABLED"}
STDIO_ROLES = {"OWNER", "ADMIN"}


class CreateMCPServerRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str = ""
    project_id: str | None = None
    transport: str = "STREAMABLE_HTTP"
    endpoint: str = ""
    command: str = ""
    command_args: list[str] = Field(default_factory=list)
    auth_type: str = "NONE"
    credential: str = ""
    environment: str = "development"
    timeout_ms: int = Field(default=20000, ge=100, le=120000)
    enabled: bool = False


class UpdateMCPServerRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = None
    project_id: str | None = None
    endpoint: str | None = None
    command: str | None = None
    command_args: list[str] | None = None
    auth_type: str | None = None
    credential: str | None = None
    environment: str | None = None
    timeout_ms: int | None = Field(default=None, ge=100, le=120000)
    enabled: bool | None = None


class ToolStatusRequest(BaseModel):
    status: str


def _server_dict(server: MCPServer, tool_count: int | None = None) -> dict:
    return {
        "id": server.id,
        "name": server.name,
        "description": server.description,
        "project_id": server.project_id,
        "transport": server.transport,
        "endpoint": server.endpoint,
        "command": server.command,
        "command_args": server.command_args or [],
        "auth_type": server.auth_type,
        "credential_hint": server.credential_hint,
        "environment": server.environment,
        "timeout_ms": server.timeout_ms,
        "status": server.status,
        "capabilities": server.capabilities or {},
        "server_info": server.server_info or {},
        "last_connected_at": iso(server.last_connected_at),
        "last_error": server.last_error,
        "tool_count": tool_count,
        "created_at": iso(server.created_at),
        "updated_at": iso(server.updated_at),
    }


def _tool_dict(tool: MCPDiscoveredTool) -> dict:
    return {
        "id": tool.id,
        "server_id": tool.server_id,
        "name": tool.name,
        "description": tool.description,
        "input_schema": tool.input_schema or {},
        "status": tool.status,
        "gateway_tool_id": tool.gateway_tool_id,
        "last_seen_at": iso(tool.last_seen_at),
    }


def _get_server(db: Session, ctx: AuthContext, server_id: str) -> MCPServer:
    server = db.get(MCPServer, server_id)
    if server is None or server.org_id != ctx.org.id:
        raise NotFound("MCP server not found.")
    return server


def _validate(server: MCPServer) -> None:
    if server.transport not in TRANSPORTS:
        raise ValidationError(f"transport must be one of {sorted(TRANSPORTS)}")
    if server.auth_type not in AUTH_TYPES:
        raise ValidationError(f"auth_type must be one of {sorted(AUTH_TYPES)}")
    if server.transport in {"STREAMABLE_HTTP", "SSE"}:
        if not server.endpoint.startswith(("http://", "https://")):
            raise ValidationError("HTTP transports require an http(s) endpoint.")
    if server.transport == "STDIO" and not server.command:
        raise ValidationError("STDIO transports require an administrator-managed command.")


async def _session_tools(server: MCPServer) -> tuple[list[dict], dict, dict]:
    """Open an MCP session and return tools, server info and capabilities.

    Raises the SDK/transport exception on failure so the caller can record it.
    """
    return await list_mcp_tools(server_to_config(server))


def _slug(value: str) -> str:
    text = re.sub(r"[^a-z0-9_]+", "_", (value or "").lower()).strip("_")
    return re.sub(r"_+", "_", text)


def _gateway_tool_name(db: Session, server: MCPServer, discovered: str) -> str:
    base = _slug(f"{server.name}_{discovered}")[:60].strip("_") or "mcp_tool"
    taken = db.scalar(select(Tool).where(Tool.org_id == server.org_id, Tool.name == base))
    if taken is None or taken.mcp_server_id == server.id:
        return base
    # Another tool owns this name: keep the name unique and stable.
    suffix = server.id[-6:]
    return f"{base[:56]}_{suffix}"


def _ensure_gateway_tool(db: Session, ctx: AuthContext, server: MCPServer, tool: MCPDiscoveredTool) -> Tool:
    """Provision the gateway tool that lets agents call this MCP tool.

    Provisioning grants no permission by itself: the tool is used only after
    normal policy evaluation and must still be assigned to an agent.
    """
    project_id = server.project_id
    if not project_id:
        project_id = db.scalar(
            select(Project.id)
            .where(Project.org_id == ctx.org.id)
            .order_by(Project.created_at)
            .limit(1)
        )
    if not project_id:
        raise ValidationError("Create a project before enabling MCP tools.")

    existing = db.get(Tool, tool.gateway_tool_id) if tool.gateway_tool_id else None
    if existing is not None and existing.org_id == ctx.org.id:
        existing.description = tool.description or existing.description
        existing.input_schema = tool.input_schema or existing.input_schema
        existing.endpoint = server.endpoint
        existing.status = "ACTIVE"
        return existing

    name = _gateway_tool_name(db, server, tool.name)
    gateway_tool = Tool(
        org_id=ctx.org.id,
        project_id=project_id,
        name=name,
        description=tool.description or f"MCP tool '{tool.name}' from {server.name}",
        tool_type="MCP",
        action="invoke",
        handler=tool.name,
        endpoint=server.endpoint,
        input_schema=tool.input_schema or {"type": "object", "properties": {}},
        required_scopes=[],
        risk_classification="MEDIUM",
        data_classification="internal",
        allowed_destinations=[server.endpoint] if server.transport in HTTP_TRANSPORTS else [],
        mcp_server_id=server.id,
        timeout_ms=server.timeout_ms,
        status="ACTIVE",
        created_by=ctx.user.id,
    )
    db.add(gateway_tool)
    db.flush()
    db.add(
        ToolVersion(
            org_id=ctx.org.id,
            tool_id=gateway_tool.id,
            version=gateway_tool.version,
            input_schema=gateway_tool.input_schema,
            output_schema={},
            created_by=ctx.user.id,
        )
    )
    tool.gateway_tool_id = gateway_tool.id
    return gateway_tool


def _require_stdio_role(ctx: AuthContext, transport: str) -> None:
    if transport.upper() == "STDIO" and ctx.member.role.upper() not in STDIO_ROLES:
        raise PermissionDenied("Only OWNER or ADMIN may register a STDIO command server.")


@router.get("")
def list_servers(
    ctx: AuthContext = Depends(require_permission("tool:read")),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(MCPServer).where(MCPServer.org_id == ctx.org.id).order_by(MCPServer.created_at.desc())
    ).all()
    counts = dict(
        db.execute(
            select(MCPDiscoveredTool.server_id, func.count())
            .where(MCPDiscoveredTool.org_id == ctx.org.id)
            .group_by(MCPDiscoveredTool.server_id)
        ).all()
    )
    return {"servers": [_server_dict(row, counts.get(row.id, 0)) for row in rows]}


@router.post("", status_code=201)
def create_server(
    payload: CreateMCPServerRequest,
    ctx: AuthContext = Depends(require_permission("tool:manage")),
    db: Session = Depends(get_db),
):
    _require_stdio_role(ctx, payload.transport)
    if payload.project_id:
        project = db.get(Project, payload.project_id)
        if project is None or project.org_id != ctx.org.id:
            raise NotFound("Project not found.")
    if db.scalar(
        select(MCPServer).where(MCPServer.org_id == ctx.org.id, MCPServer.name == payload.name)
    ):
        raise Conflict("An MCP server with this name already exists.")

    server = MCPServer(
        org_id=ctx.org.id,
        project_id=payload.project_id,
        name=payload.name,
        description=payload.description,
        transport=payload.transport.upper(),
        endpoint=payload.endpoint,
        command=payload.command,
        command_args=payload.command_args,
        auth_type=payload.auth_type.upper(),
        encrypted_credential=encrypt_secret(payload.credential) if payload.credential else "",
        credential_hint=mask_secret(payload.credential) if payload.credential else "",
        environment=payload.environment,
        timeout_ms=payload.timeout_ms,
        status="CONNECTED" if payload.enabled else "DISABLED",
        created_by=ctx.user.id,
    )
    _validate(server)
    db.add(server)
    db.commit()
    return _server_dict(server, 0)


@router.get("/{server_id}")
def get_server(
    server_id: str,
    ctx: AuthContext = Depends(require_permission("tool:read")),
    db: Session = Depends(get_db),
):
    server = _get_server(db, ctx, server_id)
    tools = db.scalars(
        select(MCPDiscoveredTool)
        .where(MCPDiscoveredTool.server_id == server.id)
        .order_by(MCPDiscoveredTool.name)
    ).all()
    data = _server_dict(server, len(tools))
    data["tools"] = [_tool_dict(tool) for tool in tools]
    return data


@router.patch("/{server_id}")
def update_server(
    server_id: str,
    payload: UpdateMCPServerRequest,
    ctx: AuthContext = Depends(require_permission("tool:manage")),
    db: Session = Depends(get_db),
):
    server = _get_server(db, ctx, server_id)
    if payload.name is not None:
        server.name = payload.name
    if payload.description is not None:
        server.description = payload.description
    if payload.project_id is not None:
        if payload.project_id:
            project = db.get(Project, payload.project_id)
            if project is None or project.org_id != ctx.org.id:
                raise NotFound("Project not found.")
        server.project_id = payload.project_id or None
    if payload.endpoint is not None:
        server.endpoint = payload.endpoint
    if payload.command is not None or payload.command_args is not None:
        _require_stdio_role(ctx, "STDIO")
        if payload.command is not None:
            server.command = payload.command
        if payload.command_args is not None:
            server.command_args = payload.command_args
    if payload.auth_type is not None:
        server.auth_type = payload.auth_type.upper()
    if payload.credential is not None:
        server.encrypted_credential = encrypt_secret(payload.credential) if payload.credential else ""
        server.credential_hint = mask_secret(payload.credential) if payload.credential else ""
    if payload.environment is not None:
        server.environment = payload.environment
    if payload.timeout_ms is not None:
        server.timeout_ms = payload.timeout_ms
    if payload.enabled is not None:
        server.status = "CONNECTED" if payload.enabled else "DISABLED"
    _validate(server)
    db.commit()
    return _server_dict(server)


@router.delete("/{server_id}")
def delete_server(
    server_id: str,
    ctx: AuthContext = Depends(require_permission("tool:manage")),
    db: Session = Depends(get_db),
):
    server = _get_server(db, ctx, server_id)
    # Bound gateway tools stay for the audit trail but cannot be executed.
    for gateway_tool in db.scalars(select(Tool).where(Tool.mcp_server_id == server.id)).all():
        gateway_tool.status = "DISABLED"
    db.delete(server)
    db.commit()
    return {"ok": True}


@router.post("/{server_id}/test")
async def test_server(
    server_id: str,
    ctx: AuthContext = Depends(require_permission("tool:manage")),
    db: Session = Depends(get_db),
):
    server = _get_server(db, ctx, server_id)
    try:
        tools, server_info, capabilities = await asyncio.wait_for(
            _session_tools(server), timeout=server.timeout_ms / 1000.0 + 5
        )
    except TimeoutError:
        server.status = "ERROR"
        server.last_error = "Connection timed out."
        db.commit()
        return {"ok": False, "detail": "Connection timed out.", "status": "ERROR"}
    except Exception as exc:  # transport/SDK errors
        server.status = "ERROR"
        server.last_error = f"{type(exc).__name__}: {str(exc)[:300]}"
        db.commit()
        return {"ok": False, "detail": server.last_error, "status": "ERROR"}

    server.status = "CONNECTED"
    server.last_error = ""
    server.last_connected_at = datetime.now(UTC)
    server.server_info = server_info
    server.capabilities = capabilities
    db.commit()
    return {
        "ok": True,
        "detail": "MCP session initialized.",
        "status": "CONNECTED",
        "server_info": server_info,
        "capabilities": capabilities,
        "tool_count": len(tools),
    }


@router.post("/{server_id}/discover")
async def discover_tools(
    server_id: str,
    ctx: AuthContext = Depends(require_permission("tool:manage")),
    db: Session = Depends(get_db),
):
    server = _get_server(db, ctx, server_id)
    try:
        tools, server_info, capabilities = await asyncio.wait_for(
            _session_tools(server), timeout=server.timeout_ms / 1000.0 + 5
        )
    except TimeoutError:
        server.status = "ERROR"
        server.last_error = "Discovery timed out."
        db.commit()
        raise ValidationError("Discovery timed out.") from None
    except Exception as exc:
        server.status = "ERROR"
        server.last_error = f"{type(exc).__name__}: {str(exc)[:300]}"
        db.commit()
        raise ValidationError(f"Discovery failed: {server.last_error}") from None

    existing = {
        tool.name: tool
        for tool in db.scalars(
            select(MCPDiscoveredTool).where(MCPDiscoveredTool.server_id == server.id)
        ).all()
    }
    linked_tools = {
        row.id: row
        for row in db.scalars(
            select(Tool).where(Tool.mcp_server_id == server.id)
        ).all()
    }
    seen: set[str] = set()
    for spec in tools:
        name = spec["name"][:200]
        seen.add(name)
        row = existing.get(name)
        if row is None:
            row = MCPDiscoveredTool(
                org_id=ctx.org.id,
                server_id=server.id,
                name=name,
                description=spec["description"],
                input_schema=spec["input_schema"],
                status="DISCOVERED",
            )
            db.add(row)
        else:
            # Schema changes are recorded but never silently grant access.
            row.description = spec["description"]
            row.input_schema = spec["input_schema"]
        row.last_seen_at = datetime.now(UTC)
        # Keep an enabled gateway tool in sync with the remote schema.
        gateway_tool = linked_tools.get(row.gateway_tool_id or "")
        if gateway_tool is not None:
            gateway_tool.description = spec["description"] or gateway_tool.description
            gateway_tool.input_schema = spec["input_schema"]
    # Tools that disappeared are disabled, not deleted, to keep the audit trail.
    for name, row in existing.items():
        if name not in seen and row.status != "DISABLED":
            row.status = "DISABLED"

    server.status = "CONNECTED"
    server.last_error = ""
    server.last_connected_at = datetime.now(UTC)
    server.server_info = server_info
    server.capabilities = capabilities
    db.commit()

    rows = db.scalars(
        select(MCPDiscoveredTool)
        .where(MCPDiscoveredTool.server_id == server.id)
        .order_by(MCPDiscoveredTool.name)
    ).all()
    return {"tools": [_tool_dict(row) for row in rows], "discovered": len(seen)}


@router.patch("/{server_id}/tools/{tool_id}")
def set_tool_status(
    server_id: str,
    tool_id: str,
    payload: ToolStatusRequest,
    ctx: AuthContext = Depends(require_permission("tool:manage")),
    db: Session = Depends(get_db),
):
    server = _get_server(db, ctx, server_id)
    tool = db.get(MCPDiscoveredTool, tool_id)
    if tool is None or tool.server_id != server.id or tool.org_id != ctx.org.id:
        raise NotFound("Discovered tool not found.")
    status = payload.status.upper()
    if status not in TOOL_STATUSES:
        raise ValidationError(f"status must be one of {sorted(TOOL_STATUSES)}")
    tool.status = status
    if status == "ENABLED":
        _ensure_gateway_tool(db, ctx, server, tool)
    elif tool.gateway_tool_id:
        gateway_tool = db.get(Tool, tool.gateway_tool_id)
        if gateway_tool is not None and gateway_tool.org_id == ctx.org.id:
            gateway_tool.status = "DISABLED"
    db.commit()
    return _tool_dict(tool)
