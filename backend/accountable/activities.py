"""Activities: logging, editing, marking done and deleting, and the follow-up
windows. Marking one done or not done is a change (decision 9)."""

from datetime import date, timedelta

from sqlalchemy import Connection, Row, delete, insert, select, update

from . import clock
from .errors import AppError, invalid, not_found
from .models import ActivityIn, ActivityPatch, given
from .schema import activities, contacts, deals

DUE_DAYS = 7


def follow_up_state(follow_up_date: date | None, done: bool, today: date) -> str | None:
    """overdue before today; due from today to today plus 7; later after that; done once marked done."""
    if follow_up_date is None:
        return None
    if done:
        return "done"
    if follow_up_date < today:
        return "overdue"
    if follow_up_date <= today + timedelta(days=DUE_DAYS):
        return "due"
    return "later"


def item(row: Row, today: date) -> dict:
    return {
        "id": row.id,
        "type": row.type,
        "contact_id": row.contact_id,
        "deal_id": row.deal_id,
        "description": row.description,
        "occurred_at": clock.iso(row.occurred_at),
        "follow_up_date": row.follow_up_date.isoformat() if row.follow_up_date else None,
        "done": row.done,
        "follow_up_state": follow_up_state(row.follow_up_date, row.done, today),
    }


def _row(conn: Connection, activity_id: int) -> Row:
    row = conn.execute(select(activities).where(activities.c.id == activity_id)).first()
    if row is None:
        raise not_found("activity")
    return row


def get_activity(conn: Connection, activity_id: int) -> dict:
    return item(_row(conn, activity_id), clock.today())


def create_activity(conn: Connection, data: ActivityIn, by: str) -> dict:
    if (data.contact_id is None) == (data.deal_id is None):
        raise AppError(422, "Log an activity on a contact or a deal, not both.", {})
    if (
        data.contact_id is not None
        and conn.scalar(select(contacts.c.id).where(contacts.c.id == data.contact_id)) is None
    ):
        raise invalid("contact_id", "Pick a contact that still exists")
    if data.deal_id is not None and conn.scalar(select(deals.c.id).where(deals.c.id == data.deal_id)) is None:
        raise invalid("deal_id", "Pick a deal that still exists")
    stamp = clock.real_now()
    activity_id = conn.execute(
        insert(activities)
        .values(
            type=data.type,
            contact_id=data.contact_id,
            deal_id=data.deal_id,
            description=data.description,
            occurred_at=clock.to_utc(data.occurred_at),
            follow_up_date=data.follow_up_date,
            done=data.done,
            created_at=stamp,
            updated_at=stamp,
            created_by=by,
        )
        .returning(activities.c.id)
    ).scalar_one()
    return get_activity(conn, activity_id)


def update_activity(conn: Connection, activity_id: int, patch: ActivityPatch, by: str) -> dict:
    """Everything can change except the record it's on."""
    _row(conn, activity_id)
    values = given(patch)
    if "occurred_at" in values:
        values["occurred_at"] = clock.to_utc(values["occurred_at"])
    if values:
        values.update(updated_at=clock.real_now(), updated_by=by)
        conn.execute(update(activities).where(activities.c.id == activity_id).values(**values))
    return get_activity(conn, activity_id)


def delete_activity(conn: Connection, activity_id: int) -> None:
    _row(conn, activity_id)
    conn.execute(delete(activities).where(activities.c.id == activity_id))
