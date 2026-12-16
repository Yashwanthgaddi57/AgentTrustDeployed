"""Shared enumerations.

Kept as plain strings so they map cleanly to PostgreSQL ``VARCHAR`` columns
and remain readable in the database and in audit exports.
"""

from __future__ import annotations

from enum import StrEnum


class Decision(StrEnum):
    ALLOW = "ALLOW"
    DENY = "DENY"
    REQUIRE_APPROVAL = "REQUIRE_APPROVAL"


class ExecutionStatus(StrEnum):
    NOT_EXECUTED = "NOT_EXECUTED"
    EXECUTED = "EXECUTED"
    FAILED = "FAILED"
    PENDING_APPROVAL = "PENDING_APPROVAL"


class OrgRole(StrEnum):
    OWNER = "OWNER"
    ADMIN = "ADMIN"
    ADMINISTRATOR = "ADMINISTRATOR"
    SECURITY_ENGINEER = "SECURITY_ENGINEER"
    SECURITY_ADMIN = "SECURITY_ADMIN"
    DEVELOPER = "DEVELOPER"
    POLICY_MANAGER = "POLICY_MANAGER"
    APPROVER = "APPROVER"
    AUDITOR = "AUDITOR"
    VIEWER = "VIEWER"


ROLE_RANK: dict[str, int] = {
    "VIEWER": 10,
    "AUDITOR": 20,
    "APPROVER": 30,
    "DEVELOPER": 40,
    "POLICY_MANAGER": 50,
    "SECURITY_ENGINEER": 60,
    "SECURITY_ADMIN": 60,
    "ADMIN": 70,
    "ADMINISTRATOR": 70,
    "OWNER": 80,
}


PERMISSIONS: dict[str, str] = {
    "org:read": "View organization",
    "org:manage": "Manage organization settings and members",
    "member:read": "View members",
    "member:manage": "Invite and remove members",
    "project:read": "View projects",
    "project:manage": "Create and modify projects",
    "agent:read": "View agents",
    "agent:manage": "Register, update, suspend and revoke agents",
    "credential:issue": "Issue and rotate agent credentials",
    "credential:revoke": "Revoke agent credentials",
    "tool:read": "View tools",
    "tool:manage": "Register and modify tools",
    "policy:read": "View policies",
    "policy:manage": "Create, edit and publish policies",
    "approval:read": "View approval requests",
    "approval:decide": "Approve or reject requests",
    "budget:read": "View budgets and usage",
    "budget:manage": "Configure budgets",
    "audit:read": "Read audit events",
    "audit:export": "Export audit data",
    "incident:read": "View security incidents",
    "incident:manage": "Resolve security incidents",
    "test:read": "View test suites and runs",
    "test:run": "Execute security test suites",
    "analytics:read": "View analytics",
    "admin:platform": "Platform super-administration",
}

ROLE_PERMISSIONS: dict[str, set[str]] = {
    "VIEWER": {"org:read", "member:read", "project:read", "agent:read", "tool:read", "policy:read", "audit:read", "budget:read"},
    "AUDITOR": {"org:read", "member:read", "project:read", "agent:read", "tool:read", "policy:read", "audit:read", "audit:export", "incident:read", "budget:read", "analytics:read", "approval:read"},
    "APPROVER": {"org:read", "member:read", "project:read", "agent:read", "tool:read", "policy:read", "approval:read", "approval:decide", "audit:read", "budget:read"},
    "DEVELOPER": {"org:read", "member:read", "project:read", "agent:read", "agent:manage", "credential:issue", "tool:read", "tool:manage", "policy:read", "audit:read", "approval:read", "budget:read", "test:read", "test:run", "analytics:read", "incident:read"},
    "POLICY_MANAGER": {"org:read", "member:read", "project:read", "project:manage", "agent:read", "tool:read", "policy:read", "policy:manage", "audit:read", "approval:read", "budget:read", "test:read", "test:run", "analytics:read", "incident:read"},
    "SECURITY_ENGINEER": {"org:read", "member:read", "project:read", "project:manage", "agent:read", "agent:manage", "credential:issue", "credential:revoke", "tool:read", "tool:manage", "policy:read", "policy:manage", "approval:read", "approval:decide", "audit:read", "audit:export", "incident:read", "incident:manage", "budget:read", "budget:manage", "test:read", "test:run", "analytics:read"},
    "ADMIN": {"org:read", "org:manage", "member:read", "member:manage", "project:read", "project:manage", "agent:read", "agent:manage", "credential:issue", "credential:revoke", "tool:read", "tool:manage", "policy:read", "policy:manage", "approval:read", "approval:decide", "audit:read", "audit:export", "incident:read", "incident:manage", "budget:read", "budget:manage", "test:read", "test:run", "analytics:read"},
    "OWNER": set(PERMISSIONS.keys()) - {"admin:platform"},
}

# Product-facing aliases for the same permission sets.
ROLE_PERMISSIONS["ADMINISTRATOR"] = set(ROLE_PERMISSIONS["ADMIN"])
ROLE_PERMISSIONS["SECURITY_ADMIN"] = set(ROLE_PERMISSIONS["SECURITY_ENGINEER"])



class AgentStatus(StrEnum):
    ACTIVE = "ACTIVE"
    SUSPENDED = "SUSPENDED"
    REVOKED = "REVOKED"
    PENDING = "PENDING"


class CredentialType(StrEnum):
    AGENT_JWT = "AGENT_JWT"
    REFRESH = "REFRESH"
    APPROVAL = "APPROVAL"


class ToolType(StrEnum):
    MOCK = "MOCK"
    HTTP = "HTTP"
    MCP = "MCP"
    PYTHON = "PYTHON"


class ToolStatus(StrEnum):
    ACTIVE = "ACTIVE"
    DISABLED = "DISABLED"


class PolicyStatus(StrEnum):
    DRAFT = "DRAFT"
    PUBLISHED = "PUBLISHED"
    ARCHIVED = "ARCHIVED"


class ApprovalStatus(StrEnum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    EXPIRED = "EXPIRED"
    CONSUMED = "CONSUMED"


class RiskLevel(StrEnum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class Severity(StrEnum):
    INFO = "INFO"
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class EnvironmentName(StrEnum):
    DEVELOPMENT = "development"
    STAGING = "staging"
    PRODUCTION = "production"
