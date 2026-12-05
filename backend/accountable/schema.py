"""The six tables, their indexes and check constraints, in SQLAlchemy Core.
The migrations in backend/migrations/ build them, and a test checks they match.

Postgres enforces the foreign keys. SQLite doesn't without a raw setting, so
the delete rules in organizations.py, contacts.py and deals.py keep the links
tidy themselves."""

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    and_,
    false,
    func,
    or_,
)

from .stages import ACTIVITY_TYPES, KEYS, STATUSES

metadata = MetaData()


def _stamps() -> list[Column]:
    return [
        Column("created_at", DateTime, nullable=False),
        Column("updated_at", DateTime, nullable=False),
    ]


def _who() -> list[Column]:
    """Who added the record and who last changed it (decision 9). Empty for the sample data."""
    return [
        Column("created_by", String, ForeignKey("people.id"), index=True),
        Column("updated_by", String, ForeignKey("people.id"), index=True),
    ]


# Everyone who has signed in. id is their Supabase user id, from the token's sub.
people = Table(
    "people",
    metadata,
    Column("id", String, primary_key=True),
    Column("email", String, nullable=False),
    Column("display_name", String),
    *_stamps(),
)


organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("website", String),
    Column("industry", String),
    Column("notes", Text),
    *_stamps(),
    *_who(),
)
Index("ux_organizations_name", func.lower(organizations.c.name), unique=True)

_status = Column("status", String, nullable=False)
contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("email", String),
    Column("phone", String),
    Column("job_title", String),
    Column("organization_id", Integer, ForeignKey("organizations.id"), index=True),
    _status,
    *_stamps(),
    *_who(),
    CheckConstraint(_status.in_(STATUSES), name="ck_contacts_status"),
)

_stage = Column("stage", String, nullable=False)
_value = Column("value", Integer, nullable=False)
_probability = Column("probability", Integer, nullable=False)
deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("organization_id", Integer, ForeignKey("organizations.id"), nullable=False, index=True),
    Column("contact_id", Integer, ForeignKey("contacts.id"), index=True),
    _stage,
    _value,
    _probability,
    Column("close_date", Date, nullable=False),
    Column("position", Integer, nullable=False),
    *_stamps(),
    *_who(),
    CheckConstraint(_stage.in_(KEYS), name="ck_deals_stage"),
    CheckConstraint(and_(_value >= 0, _value <= 10_000_000), name="ck_deals_value"),
    CheckConstraint(and_(_probability >= 0, _probability <= 100), name="ck_deals_probability"),
)
Index("ix_deals_stage_position", deals.c.stage, deals.c.position)

_type = Column("type", String, nullable=False)
_contact_id = Column("contact_id", Integer, ForeignKey("contacts.id"), index=True)
_deal_id = Column("deal_id", Integer, ForeignKey("deals.id"), index=True)
activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    _type,
    _contact_id,
    _deal_id,
    Column("description", Text, nullable=False),
    Column("occurred_at", DateTime, nullable=False, index=True),
    Column("follow_up_date", Date, index=True),
    Column("done", Boolean, nullable=False, default=False, server_default=false()),
    *_stamps(),
    *_who(),
    CheckConstraint(_type.in_(ACTIVITY_TYPES), name="ck_activities_type"),
    CheckConstraint(
        or_(
            and_(_contact_id.is_not(None), _deal_id.is_(None)),
            and_(_contact_id.is_(None), _deal_id.is_not(None)),
        ),
        name="ck_activities_one_record",
    ),
)

_from = Column("from_stage", String, nullable=False)
_to = Column("to_stage", String, nullable=False)
stage_changes = Table(
    "stage_changes",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("deal_id", Integer, ForeignKey("deals.id"), nullable=False, index=True),
    _from,
    _to,
    Column("changed_at", DateTime, nullable=False, index=True),
    Column("changed_by", String, ForeignKey("people.id"), index=True),
    *_stamps(),
    CheckConstraint(_from.in_(KEYS), name="ck_stage_changes_from"),
    CheckConstraint(_to.in_(KEYS), name="ck_stage_changes_to"),
)
