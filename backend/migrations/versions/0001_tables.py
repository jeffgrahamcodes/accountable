"""The six tables, with their indexes and check constraints, and on Postgres
row level security on each table and on alembic_version (security.md).

Revision ID: 0001
Revises:
Create Date: 2026-12-05
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
STATUSES = ("lead", "qualified", "customer")
ACTIVITY_TYPES = ("note", "call", "email")
TABLES = ("people", "organizations", "contacts", "deals", "activities", "stage_changes")


def _stamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    ]


def _who() -> list[sa.Column]:
    return [
        sa.Column("created_by", sa.String(), sa.ForeignKey("people.id"), nullable=True),
        sa.Column("updated_by", sa.String(), sa.ForeignKey("people.id"), nullable=True),
    ]


def _index(table: str, *columns: str) -> None:
    op.create_index(f"ix_{table}_{'_'.join(columns)}", table, list(columns))


def _people() -> None:
    op.create_table(
        "people",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("email", sa.String(), nullable=False),
        sa.Column("display_name", sa.String(), nullable=True),
        *_stamps(),
    )


def _organizations() -> None:
    op.create_table(
        "organizations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("website", sa.String(), nullable=True),
        sa.Column("industry", sa.String(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        *_stamps(),
        *_who(),
    )
    op.create_index("ux_organizations_name", "organizations", [sa.text("lower(name)")], unique=True)
    _index("organizations", "created_by")
    _index("organizations", "updated_by")


def _contacts() -> None:
    op.create_table(
        "contacts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("email", sa.String(), nullable=True),
        sa.Column("phone", sa.String(), nullable=True),
        sa.Column("job_title", sa.String(), nullable=True),
        sa.Column("organization_id", sa.Integer(), sa.ForeignKey("organizations.id"), nullable=True),
        sa.Column("status", sa.String(), nullable=False),
        *_stamps(),
        *_who(),
        sa.CheckConstraint(sa.column("status").in_(STATUSES), name="ck_contacts_status"),
    )
    for column in ("organization_id", "created_by", "updated_by"):
        _index("contacts", column)


def _deals() -> None:
    value, probability = sa.column("value"), sa.column("probability")
    op.create_table(
        "deals",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("organization_id", sa.Integer(), sa.ForeignKey("organizations.id"), nullable=False),
        sa.Column("contact_id", sa.Integer(), sa.ForeignKey("contacts.id"), nullable=True),
        sa.Column("stage", sa.String(), nullable=False),
        sa.Column("value", sa.Integer(), nullable=False),
        sa.Column("probability", sa.Integer(), nullable=False),
        sa.Column("close_date", sa.Date(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        *_stamps(),
        *_who(),
        sa.CheckConstraint(sa.column("stage").in_(STAGES), name="ck_deals_stage"),
        sa.CheckConstraint(sa.and_(value >= 0, value <= 10_000_000), name="ck_deals_value"),
        sa.CheckConstraint(sa.and_(probability >= 0, probability <= 100), name="ck_deals_probability"),
    )
    for column in ("organization_id", "contact_id", "created_by", "updated_by"):
        _index("deals", column)
    _index("deals", "stage", "position")


def _activities() -> None:
    contact_id, deal_id = sa.column("contact_id"), sa.column("deal_id")
    op.create_table(
        "activities",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("type", sa.String(), nullable=False),
        sa.Column("contact_id", sa.Integer(), sa.ForeignKey("contacts.id"), nullable=True),
        sa.Column("deal_id", sa.Integer(), sa.ForeignKey("deals.id"), nullable=True),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("occurred_at", sa.DateTime(), nullable=False),
        sa.Column("follow_up_date", sa.Date(), nullable=True),
        sa.Column("done", sa.Boolean(), nullable=False, server_default=sa.false()),
        *_stamps(),
        *_who(),
        sa.CheckConstraint(sa.column("type").in_(ACTIVITY_TYPES), name="ck_activities_type"),
        sa.CheckConstraint(
            sa.or_(
                sa.and_(contact_id.is_not(None), deal_id.is_(None)),
                sa.and_(contact_id.is_(None), deal_id.is_not(None)),
            ),
            name="ck_activities_one_record",
        ),
    )
    for column in ("contact_id", "deal_id", "occurred_at", "follow_up_date", "created_by", "updated_by"):
        _index("activities", column)


def _stage_changes() -> None:
    op.create_table(
        "stage_changes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("deal_id", sa.Integer(), sa.ForeignKey("deals.id"), nullable=False),
        sa.Column("from_stage", sa.String(), nullable=False),
        sa.Column("to_stage", sa.String(), nullable=False),
        sa.Column("changed_at", sa.DateTime(), nullable=False),
        sa.Column("changed_by", sa.String(), sa.ForeignKey("people.id"), nullable=True),
        *_stamps(),
        sa.CheckConstraint(sa.column("from_stage").in_(STAGES), name="ck_stage_changes_from"),
        sa.CheckConstraint(sa.column("to_stage").in_(STAGES), name="ck_stage_changes_to"),
    )
    for column in ("deal_id", "changed_at", "changed_by"):
        _index("stage_changes", column)


def _shut_out_the_data_api() -> None:
    """Supabase's Data API offers every table in the public schema to anyone with
    the publishable key. Row level security with no policies refuses it all. The
    backend connects as the tables' owner, which it doesn't apply to."""
    for table in (*TABLES, "alembic_version"):
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")


def upgrade() -> None:
    _people()
    _organizations()
    _contacts()
    _deals()
    _activities()
    _stage_changes()
    if op.get_bind().dialect.name == "postgresql":
        _shut_out_the_data_api()


def downgrade() -> None:
    for table in reversed(TABLES):
        op.drop_table(table)
