"""MCP integration registry tables.

Revision ID: 7a1c2f9d4e10
Revises: 4619fdbf9aeb
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "7a1c2f9d4e10"
down_revision = "4619fdbf9aeb"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "mcp_servers",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column(
            "org_id",
            sa.String(length=64),
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("project_id", sa.String(length=64), nullable=True),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("transport", sa.String(length=24), nullable=False, server_default="STREAMABLE_HTTP"),
        sa.Column("endpoint", sa.String(length=500), nullable=False, server_default=""),
        sa.Column("command", sa.String(length=500), nullable=False, server_default=""),
        sa.Column("command_args", sa.JSON(), nullable=False, server_default="[]"),
        sa.Column("auth_type", sa.String(length=24), nullable=False, server_default="NONE"),
        sa.Column("encrypted_credential", sa.Text(), nullable=False, server_default=""),
        sa.Column("credential_hint", sa.String(length=120), nullable=False, server_default=""),
        sa.Column("environment", sa.String(length=32), nullable=False, server_default="development"),
        sa.Column("timeout_ms", sa.Integer(), nullable=False, server_default="20000"),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="DISABLED"),
        sa.Column("capabilities", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column("server_info", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column("last_connected_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_by", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("org_id", "name", name="uq_mcp_server_org_name"),
    )
    op.create_index("ix_mcp_servers_org_id", "mcp_servers", ["org_id"])
    op.create_index("ix_mcp_servers_project_id", "mcp_servers", ["project_id"])
    op.create_index("ix_mcp_servers_status", "mcp_servers", ["status"])

    op.create_table(
        "mcp_discovered_tools",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("org_id", sa.String(length=64), nullable=False),
        sa.Column(
            "server_id",
            sa.String(length=64),
            sa.ForeignKey("mcp_servers.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("input_schema", sa.JSON(), nullable=False, server_default="{}"),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="DISCOVERED"),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("server_id", "name", name="uq_mcp_tool_server_name"),
    )
    op.create_index("ix_mcp_discovered_tools_org_id", "mcp_discovered_tools", ["org_id"])
    op.create_index("ix_mcp_discovered_tools_server_id", "mcp_discovered_tools", ["server_id"])


def downgrade() -> None:
    op.drop_index("ix_mcp_discovered_tools_server_id", table_name="mcp_discovered_tools")
    op.drop_index("ix_mcp_discovered_tools_org_id", table_name="mcp_discovered_tools")
    op.drop_table("mcp_discovered_tools")
    op.drop_index("ix_mcp_servers_status", table_name="mcp_servers")
    op.drop_index("ix_mcp_servers_project_id", table_name="mcp_servers")
    op.drop_index("ix_mcp_servers_org_id", table_name="mcp_servers")
    op.drop_table("mcp_servers")
