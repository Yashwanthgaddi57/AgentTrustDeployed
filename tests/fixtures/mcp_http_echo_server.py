"""Minimal streamable-HTTP MCP server used by the integration tests.

It exposes the same two tools as the stdio fixture so the test suite can prove
that discovery and gateway execution also work over HTTP.
"""

from __future__ import annotations

import sys

from mcp.server.mcpserver import MCPServer

server = MCPServer(name="agenttrust-test-http-mcp", version="1.0.0")


@server.tool()
def echo(text: str) -> str:
    """Return the text unchanged."""
    return text


@server.tool()
def add(a: int, b: int) -> dict:
    """Add two integers."""
    return {"sum": a + b, "server": "agenttrust-test-http-mcp"}


if __name__ == "__main__":
    server.run("streamable-http", host="127.0.0.1", port=int(sys.argv[1]))
