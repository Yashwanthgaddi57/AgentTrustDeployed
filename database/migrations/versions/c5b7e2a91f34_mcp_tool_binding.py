"""Bind MCP tools to gateway tools.

Revision ID: c5b7e2a91f34
Revises: 7a1c2f9d4e10
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "c5b7e2a91f34"
down_revision = "7a1c2f9d4e10"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tools", sa.Column("mcp_server_id", sa.String(length=64), nullable=True))
    op.create_index("ix_tools_mcp_server_id", "tools", ["mcp_server_id"])
    op.add_column(
        "mcp_discovered_tools",
        sa.Column("gateway_tool_id", sa.String(length=64), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("mcp_discovered_tools", "gateway_tool_id")
    op.drop_index("ix_tools_mcp_server_id", table_name="tools")
    op.drop_column("tools", "mcp_server_id")
