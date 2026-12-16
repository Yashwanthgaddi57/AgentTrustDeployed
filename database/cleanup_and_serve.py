"""Temporary Render start command: remove demo/synthetic data and create a clean production workspace."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
DATABASE = APP / "database"
sys.path.insert(0, str(APP / "packages" / "core"))
os.chdir(DATABASE)

from sqlalchemy import delete, select  # noqa: E402

from agenttrust.core.auth import hash_password  # noqa: E402
from agenttrust.core.db import create_db_engine, session_scope  # noqa: E402
from agenttrust.core.models import (  # noqa: E402
    AuditEvent,
    Environment,
    Organization,
    OrganizationMember,
    Project,
    SecurityAlert,
    User,
    UserSession,
)
from seeds.seed import _delete_demo_org, _seed_lookups  # noqa: E402


def cleanup() -> None:
    engine = create_db_engine()
    admin_email = os.environ["PROD_ADMIN_EMAIL"]
    admin_password = os.environ["PROD_ADMIN_PASSWORD"]
    with session_scope() as session:
        _seed_lookups(session)
        org = session.scalar(select(Organization).where(Organization.slug == "agenttrust-demo"))
        if org is not None:
            org_id = org.id
            _delete_demo_org(session, "agenttrust-demo")
            session.execute(delete(AuditEvent).where(AuditEvent.org_id == org_id))
            session.execute(delete(SecurityAlert).where(SecurityAlert.org_id == org_id))
            session.flush()
        for email in ("demo@agenttrust.dev", "security@agenttrust.dev"):
            user = session.scalar(select(User).where(User.email == email))
            if user is not None:
                session.execute(delete(UserSession).where(UserSession.user_id == user.id))
                session.execute(delete(OrganizationMember).where(OrganizationMember.user_id == user.id))
                session.delete(user)
                session.flush()

        admin = session.scalar(select(User).where(User.email == admin_email))
        if admin is None:
            admin = User(
                email=admin_email,
                hashed_password=hash_password(admin_password),
                full_name="Yashwanth Gaddi",
                email_verified=True,
            )
            session.add(admin)
            session.flush()
        else:
            admin.email_verified = True
            admin.hashed_password = hash_password(admin_password)
            admin.is_active = True

        workspace = session.scalar(select(Organization).where(Organization.slug == "agenttrust"))
        if workspace is None:
            workspace = Organization(
                name="AgentTrust",
                slug="agenttrust",
                owner_id=admin.id,
                is_demo=False,
                settings={"firewall": {}, "gateway": {"kill_switch": False}},
            )
            session.add(workspace)
            session.flush()
        member = session.scalar(
            select(OrganizationMember).where(
                OrganizationMember.org_id == workspace.id,
                OrganizationMember.user_id == admin.id,
            )
        )
        if member is None:
            session.add(
                OrganizationMember(
                    org_id=workspace.id, user_id=admin.id, role="OWNER", status="ACTIVE"
                )
            )
        else:
            member.role = "OWNER"
            member.status = "ACTIVE"

        project = session.scalar(
            select(Project).where(Project.org_id == workspace.id, Project.slug == "default")
        )
        if project is None:
            project = Project(
                org_id=workspace.id,
                name="Default Project",
                slug="default",
                description="Default project for this workspace.",
                created_by=admin.id,
            )
            session.add(project)
            session.flush()
        environment = session.scalar(
            select(Environment).where(
                Environment.org_id == workspace.id,
                Environment.project_id == project.id,
                Environment.name == "production",
            )
        )
        if environment is None:
            session.add(
                Environment(
                    org_id=workspace.id,
                    project_id=project.id,
                    name="production",
                    risk_classification="HIGH",
                )
            )
        print("Cleanup complete: demo data removed, production workspace ready.", flush=True)


cleanup()
subprocess.check_call(["alembic", "upgrade", "head"])
os.execvp(
    "uvicorn",
    [
        "uvicorn",
        "agenttrust_control_plane.main:app",
        "--host",
        "0.0.0.0",
        "--port",
        os.environ.get("PORT", "8000"),
    ],
)
