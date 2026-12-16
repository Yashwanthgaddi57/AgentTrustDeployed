"""Client support for downstream MCP servers.

The control plane uses this module for connection tests and tool discovery.
The gateway uses it to call a discovered tool *after* an ALLOW decision, so
agents never open MCP connections themselves.

Only transports and credentials that an administrator registered in the
integration registry reach this code. Credentials are decrypted here, used for
the handshake and never returned to a caller.
"""

from __future__ import annotations

import json
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from typing import Any, AsyncIterator

from agenttrust.core.crypto import decrypt_secret

MAX_RESULT_CHARS = 100_000
HTTP_TRANSPORTS = {"STREAMABLE_HTTP", "SSE"}


@dataclass
class MCPServerConfig:
    transport: str = "STREAMABLE_HTTP"
    endpoint: str = ""
    command: str = ""
    command_args: list[str] = field(default_factory=list)
    headers: dict[str, str] = field(default_factory=dict)
    timeout_ms: int = 20000

    @property
    def timeout_seconds(self) -> float:
        return max(self.timeout_ms, 100) / 1000.0


def credential_headers(auth_type: str, encrypted_credential: str) -> dict[str, str]:
    """Build auth headers from an encrypted credential. Never logs the value."""
    kind = (auth_type or "NONE").upper()
    if kind == "NONE" or not encrypted_credential:
        return {}
    value = decrypt_secret(encrypted_credential)
    if not value:
        return {}
    if kind == "BEARER":
        return {"authorization": f"Bearer {value}"}
    return {"x-api-key": value}


def server_to_config(server: Any) -> MCPServerConfig:
    """Build a client config from a stored ``MCPServer`` row."""
    return MCPServerConfig(
        transport=(server.transport or "STREAMABLE_HTTP").upper(),
        endpoint=server.endpoint or "",
        command=server.command or "",
        command_args=list(server.command_args or []),
        headers=credential_headers(server.auth_type, server.encrypted_credential or ""),
        timeout_ms=int(server.timeout_ms or 20000),
    )


@asynccontextmanager
async def mcp_session(config: MCPServerConfig) -> AsyncIterator[tuple[Any, Any]]:
    """Open one MCP client session and yield its read/write streams."""
    transport = config.transport.upper()
    timeout = config.timeout_seconds

    if transport == "STREAMABLE_HTTP":
        import httpx2
        from mcp.client.streamable_http import streamable_http_client

        async with httpx2.AsyncClient(
            headers=config.headers, timeout=timeout, follow_redirects=False
        ) as client:
            async with streamable_http_client(config.endpoint, http_client=client) as (read, write):
                yield read, write
        return

    if transport == "SSE":
        from mcp.client.sse import sse_client

        async with sse_client(config.endpoint, headers=config.headers, timeout=timeout) as (read, write):
            yield read, write
        return

    if transport == "STDIO":
        from mcp import StdioServerParameters
        from mcp.client.stdio import stdio_client

        params = StdioServerParameters(command=config.command, args=list(config.command_args or []))
        async with stdio_client(params) as (read, write):
            yield read, write
        return

    raise ValueError(f"Unsupported MCP transport: {config.transport}")


async def list_mcp_tools(config: MCPServerConfig) -> tuple[list[dict], dict, dict]:
    """Initialize a session and return (tools, server_info, capabilities)."""
    from mcp import ClientSession
    from mcp.types import PaginatedRequestParams

    tool_specs: list[dict] = []
    info: dict = {}
    capabilities: dict = {}

    async with mcp_session(config) as (read, write):
        async with ClientSession(read, write, read_timeout_seconds=config.timeout_seconds) as session:
            init = await session.initialize()
            cursor = None
            while True:
                params = PaginatedRequestParams(cursor=cursor) if cursor else None
                page = await session.list_tools(params=params)
                for tool in page.tools:
                    tool_specs.append(
                        {
                            "name": tool.name,
                            "description": tool.description or "",
                            "input_schema": tool.input_schema
                            or {"type": "object", "properties": {}},
                        }
                    )
                cursor = getattr(page, "next_cursor", None)
                if not cursor:
                    break
            if init.server_info is not None:
                info = init.server_info.model_dump(mode="json")
            if init.capabilities is not None:
                capabilities = init.capabilities.model_dump(mode="json")
    return tool_specs, info, capabilities


def _maybe_json(text: str) -> Any:
    try:
        return json.loads(text)
    except (TypeError, ValueError):
        return text


def normalize_tool_result(result: Any) -> dict[str, Any]:
    """Turn an MCP ``CallToolResult`` into JSON-safe data."""
    structured = getattr(result, "structuredContent", None)
    if structured is None:
        structured = getattr(result, "structured_content", None)

    parts: list[str] = []
    for item in getattr(result, "content", None) or []:
        text = getattr(item, "text", None)
        parts.append(str(text) if text is not None else str(item))
    parts = [part[:MAX_RESULT_CHARS] for part in parts]

    if structured:
        payload: Any = structured
    elif len(parts) == 1:
        payload = _maybe_json(parts[0])
    elif parts:
        payload = parts
    else:
        payload = None

    return {
        "is_error": bool(getattr(result, "isError", False) or getattr(result, "is_error", False)),
        "result": payload,
        "content": parts,
    }


async def call_mcp_tool(
    *,
    config: MCPServerConfig,
    tool_name: str,
    arguments: dict,
) -> dict[str, Any]:
    """Call one tool on a downstream MCP server and normalize the result.

    Raises the SDK/transport exception on failure so the caller records it.
    """
    from mcp import ClientSession

    async with mcp_session(config) as (read, write):
        async with ClientSession(read, write, read_timeout_seconds=config.timeout_seconds) as session:
            await session.initialize()
            result = await session.call_tool(tool_name, arguments or {})
    return normalize_tool_result(result)
