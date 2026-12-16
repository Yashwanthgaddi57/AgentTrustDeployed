"""Minimal stdio MCP server used by the integration tests.

It exposes two tools so the test suite can prove that discovery, enabling and
gateway execution work against a real MCP server.
"""

from __future__ import annotations

from mcp.server.mcpserver import MCPServer

server = MCPServer(name="agenttrust-test-mcp", version="1.0.0")


@server.tool()
def echo(text: str) -> str:
    """Return the text unchanged."""
    return text


@server.tool()
def add(a: int, b: int) -> dict:
    """Add two integers."""
    return {"sum": a + b, "server": "agenttrust-test-mcp"}


if __name__ == "__main__":
    server.run("stdio")
