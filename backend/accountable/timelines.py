"""Timelines: activities and stage changes merged, newest first.

Ties, common under a frozen clock, go to the entry saved later (created_at,
then id). Each entry appears once, names the record it's on, and carries `by`:
who logged the activity or moved the deal, or None for the sample data."""

from sqlalchemy import Connection, or_, select

from . import clock, people
from .activities import follow_up_state
from .errors import not_found
from .schema import activities, contacts, deals, organizations, stage_changes
from .schema import people as people_table


def _activity_entries(conn: Connection, where, *, limit: int | None = None) -> list[dict]:
    logged_by = people_table.alias("logged_by")
    query = (
        select(
            activities,
            contacts.c.name.label("contact_name"),
            deals.c.name.label("deal_name"),
            people.name(logged_by).label("by"),
        )
        .select_from(
            activities.outerjoin(contacts, contacts.c.id == activities.c.contact_id)
            .outerjoin(deals, deals.c.id == activities.c.deal_id)
            .outerjoin(logged_by, logged_by.c.id == activities.c.created_by)
        )
        .where(where)
    )
    if limit is not None:
        query = query.order_by(
            activities.c.occurred_at.desc(), activities.c.created_at.desc(), activities.c.id.desc()
        ).limit(limit)
    today = clock.today()
    entries = []
    for row in conn.execute(query):
        if row.deal_id is not None:
            record = {"kind": "deal", "id": row.deal_id, "name": row.deal_name}
        else:
            record = {"kind": "contact", "id": row.contact_id, "name": row.contact_name}
        entries.append(
            {
                "key": f"activity-{row.id}",
                "kind": "activity",
                "id": row.id,
                "at": clock.iso(row.occurred_at),
                "type": row.type,
                "description": row.description,
                "follow_up_date": row.follow_up_date.isoformat() if row.follow_up_date else None,
                "done": row.done,
                "follow_up_state": follow_up_state(row.follow_up_date, row.done, today),
                "record": record,
                "by": row.by,
                "_order": (row.occurred_at, row.created_at, row.id),
            }
        )
    return entries


def _stage_entries(conn: Connection, where, *, limit: int | None = None) -> list[dict]:
    moved_by = people_table.alias("moved_by")
    query = (
        select(stage_changes, deals.c.name.label("deal_name"), people.name(moved_by).label("by"))
        .select_from(
            stage_changes.join(deals, deals.c.id == stage_changes.c.deal_id).outerjoin(
                moved_by, moved_by.c.id == stage_changes.c.changed_by
            )
        )
        .where(where)
    )
    if limit is not None:
        query = query.order_by(
            stage_changes.c.changed_at.desc(), stage_changes.c.created_at.desc(), stage_changes.c.id.desc()
        ).limit(limit)
    return [
        {
            "key": f"stage-{row.id}",
            "kind": "stage_change",
            "id": row.id,
            "at": clock.iso(row.changed_at),
            "from_stage": row.from_stage,
            "to_stage": row.to_stage,
            "record": {"kind": "deal", "id": row.deal_id, "name": row.deal_name},
            "by": row.by,
            "_order": (row.changed_at, row.created_at, row.id),
        }
        for row in conn.execute(query)
    ]


def _merge(*groups: list[dict], limit: int | None = None) -> list[dict]:
    entries = [entry for group in groups for entry in group]
    entries.sort(key=lambda e: e["_order"], reverse=True)
    if limit is not None:
        entries = entries[:limit]
    for entry in entries:
        del entry["_order"]
    return entries


def _exists(conn: Connection, table, record_id: int, what: str) -> None:
    if conn.scalar(select(table.c.id).where(table.c.id == record_id)) is None:
        raise not_found(what)


def deal_timeline(conn: Connection, deal_id: int) -> list[dict]:
    _exists(conn, deals, deal_id, "deal")
    return _merge(
        _activity_entries(conn, activities.c.deal_id == deal_id),
        _stage_entries(conn, stage_changes.c.deal_id == deal_id),
    )


def contact_timeline(conn: Connection, contact_id: int) -> list[dict]:
    """Their own activities, plus the whole history of each deal they're the main contact for now."""
    _exists(conn, contacts, contact_id, "contact")
    their_deals = select(deals.c.id).where(deals.c.contact_id == contact_id)
    return _merge(
        _activity_entries(conn, or_(activities.c.contact_id == contact_id, activities.c.deal_id.in_(their_deals))),
        _stage_entries(conn, stage_changes.c.deal_id.in_(their_deals)),
    )


def organization_timeline(conn: Connection, organization_id: int) -> list[dict]:
    """Its contacts' activities, plus its deals' activities and stage changes, each entry once."""
    _exists(conn, organizations, organization_id, "organization")
    its_contacts = select(contacts.c.id).where(contacts.c.organization_id == organization_id)
    its_deals = select(deals.c.id).where(deals.c.organization_id == organization_id)
    return _merge(
        _activity_entries(conn, or_(activities.c.contact_id.in_(its_contacts), activities.c.deal_id.in_(its_deals))),
        _stage_entries(conn, stage_changes.c.deal_id.in_(its_deals)),
    )


def recent(conn: Connection, limit: int = 10) -> list[dict]:
    """The newest timeline entries dated now or earlier, across every record."""
    now = clock.now()
    return _merge(
        _activity_entries(conn, activities.c.occurred_at <= now, limit=limit),
        _stage_entries(conn, stage_changes.c.changed_at <= now, limit=limit),
        limit=limit,
    )
