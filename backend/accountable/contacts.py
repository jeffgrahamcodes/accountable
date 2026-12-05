"""Contacts: lists, changes and the delete rule. Who added and last changed
each one follows decision 9."""

from sqlalchemy import Connection, Row, delete, func, insert, select, update

from . import clock, people
from .deals import list_deals
from .errors import invalid, not_found
from .models import ContactIn, ContactPatch, given
from .schema import activities, contacts, deals, organizations


def _list_select():
    deal_counts = (
        select(deals.c.contact_id.label("contact_id"), func.count().label("n"))
        .where(deals.c.contact_id.is_not(None))
        .group_by(deals.c.contact_id)
        .subquery()
    )
    activity_counts = (
        select(activities.c.contact_id.label("contact_id"), func.count().label("n"))
        .where(activities.c.contact_id.is_not(None))
        .group_by(activities.c.contact_id)
        .subquery()
    )
    return select(
        contacts.c.id,
        contacts.c.name,
        contacts.c.email,
        contacts.c.phone,
        contacts.c.job_title,
        contacts.c.organization_id,
        organizations.c.name.label("organization_name"),
        contacts.c.status,
        func.coalesce(deal_counts.c.n, 0).label("deal_count"),
        func.coalesce(activity_counts.c.n, 0).label("activity_count"),
    ).select_from(
        contacts.outerjoin(organizations, organizations.c.id == contacts.c.organization_id)
        .outerjoin(deal_counts, deal_counts.c.contact_id == contacts.c.id)
        .outerjoin(activity_counts, activity_counts.c.contact_id == contacts.c.id)
    )


def list_contacts(conn: Connection, *where) -> list[dict]:
    query = _list_select().where(*where).order_by(func.lower(contacts.c.name), contacts.c.id)
    return [dict(row._mapping) for row in conn.execute(query)]


def get_contact(conn: Connection, contact_id: int) -> dict:
    row = conn.execute(_list_select().where(contacts.c.id == contact_id)).first()
    if row is None:
        raise not_found("contact")
    contact = dict(row._mapping)
    contact["deals"] = list_deals(conn, deals.c.contact_id == contact_id)
    contact.update(people.who(conn, contacts, contact_id))
    return contact


def _row(conn: Connection, contact_id: int) -> Row:
    row = conn.execute(select(contacts).where(contacts.c.id == contact_id)).first()
    if row is None:
        raise not_found("contact")
    return row


def _check_organization(conn: Connection, organization_id: int | None) -> None:
    if organization_id is None:
        return
    if conn.scalar(select(organizations.c.id).where(organizations.c.id == organization_id)) is None:
        raise invalid("organization_id", "Pick an organization that still exists")


def create_contact(conn: Connection, data: ContactIn, by: str) -> dict:
    _check_organization(conn, data.organization_id)
    stamp = clock.real_now()
    contact_id = conn.execute(
        insert(contacts)
        .values(**data.model_dump(), created_at=stamp, updated_at=stamp, created_by=by)
        .returning(contacts.c.id)
    ).scalar_one()
    return get_contact(conn, contact_id)


def update_contact(conn: Connection, contact_id: int, patch: ContactPatch, by: str) -> dict:
    _row(conn, contact_id)
    values = given(patch)
    if "organization_id" in values:
        # A contact who moves organization stays the main contact on their deals.
        _check_organization(conn, values["organization_id"])
    if values:
        values.update(updated_at=clock.real_now(), updated_by=by)
        conn.execute(update(contacts).where(contacts.c.id == contact_id).values(**values))
    return get_contact(conn, contact_id)


def delete_contact(conn: Connection, contact_id: int) -> None:
    """Their deals are kept with no main contact, and their activities are deleted."""
    _row(conn, contact_id)
    # Clearing the main contact isn't a change to the deals (decision 9): updated_by stays.
    conn.execute(
        update(deals).where(deals.c.contact_id == contact_id).values(contact_id=None, updated_at=clock.real_now())
    )
    conn.execute(delete(activities).where(activities.c.contact_id == contact_id))
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))
