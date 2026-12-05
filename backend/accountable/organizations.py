"""Organizations: lists with their figures, changes and the delete rule.
Who added and last changed each one follows decision 9."""

from sqlalchemy import Connection, Row, case, delete, func, insert, select, update
from sqlalchemy.exc import IntegrityError

from . import clock, people
from .contacts import list_contacts
from .deals import list_deals
from .errors import AppError, not_found
from .models import OrganizationIn, OrganizationPatch, given
from .money import group_expected
from .schema import contacts, deals, organizations
from .stages import OPEN


def _list_select():
    contact_counts = (
        select(contacts.c.organization_id.label("organization_id"), func.count().label("n"))
        .where(contacts.c.organization_id.is_not(None))
        .group_by(contacts.c.organization_id)
        .subquery()
    )
    is_open = deals.c.stage.in_(OPEN)
    deal_stats = (
        select(
            deals.c.organization_id.label("organization_id"),
            func.count().label("deal_count"),
            func.sum(case((is_open, 1), else_=0)).label("open_deal_count"),
            func.sum(case((is_open, deals.c.value), else_=0)).label("open_value"),
        )
        .group_by(deals.c.organization_id)
        .subquery()
    )
    return select(
        organizations.c.id,
        organizations.c.name,
        organizations.c.website,
        organizations.c.industry,
        organizations.c.notes,
        func.coalesce(contact_counts.c.n, 0).label("contact_count"),
        func.coalesce(deal_stats.c.deal_count, 0).label("deal_count"),
        func.coalesce(deal_stats.c.open_deal_count, 0).label("open_deal_count"),
        func.coalesce(deal_stats.c.open_value, 0).label("open_value"),
    ).select_from(
        organizations.outerjoin(contact_counts, contact_counts.c.organization_id == organizations.c.id).outerjoin(
            deal_stats, deal_stats.c.organization_id == organizations.c.id
        )
    )


def list_organizations(conn: Connection) -> list[dict]:
    query = _list_select().order_by(func.lower(organizations.c.name), organizations.c.id)
    return [dict(row._mapping) for row in conn.execute(query)]


def get_organization(conn: Connection, organization_id: int) -> dict:
    row = conn.execute(_list_select().where(organizations.c.id == organization_id)).first()
    if row is None:
        raise not_found("organization")
    org = dict(row._mapping)
    org_deals = list_deals(conn, deals.c.organization_id == organization_id)
    since = clock.twelve_months_start(clock.today()).isoformat()
    org["expected_revenue"] = group_expected(org_deals)
    org["won_value_12m"] = sum(d["value"] for d in org_deals if d["stage"] == "won" and d["close_date"] >= since)
    org["contacts"] = list_contacts(conn, contacts.c.organization_id == organization_id)
    org["deals"] = org_deals
    org.update(people.who(conn, organizations, organization_id))
    return org


def _row(conn: Connection, organization_id: int) -> Row:
    row = conn.execute(select(organizations).where(organizations.c.id == organization_id)).first()
    if row is None:
        raise not_found("organization")
    return row


def _check_unique(conn: Connection, name: str, *, without: int | None = None) -> None:
    """Organization names are unique, ignoring case."""
    query = select(organizations.c.name).where(func.lower(organizations.c.name) == func.lower(name))
    if without is not None:
        query = query.where(organizations.c.id != without)
    existing = conn.scalar(query)
    if existing is not None:
        raise AppError(409, f"An organization called {existing} already exists.")


def create_organization(conn: Connection, data: OrganizationIn, by: str) -> dict:
    _check_unique(conn, data.name)
    stamp = clock.real_now()
    try:
        organization_id = conn.execute(
            insert(organizations)
            .values(**data.model_dump(), created_at=stamp, updated_at=stamp, created_by=by)
            .returning(organizations.c.id)
        ).scalar_one()
    except IntegrityError as exc:
        raise AppError(409, f"An organization called {data.name} already exists.") from exc
    return get_organization(conn, organization_id)


def update_organization(conn: Connection, organization_id: int, patch: OrganizationPatch, by: str) -> dict:
    _row(conn, organization_id)
    values = given(patch)
    if "name" in values:
        _check_unique(conn, values["name"], without=organization_id)
    if values:
        values.update(updated_at=clock.real_now(), updated_by=by)
        try:
            conn.execute(update(organizations).where(organizations.c.id == organization_id).values(**values))
        except IntegrityError as exc:
            raise AppError(409, f"An organization called {values['name']} already exists.") from exc
    return get_organization(conn, organization_id)


def delete_organization(conn: Connection, organization_id: int) -> None:
    """Refused while it has deals. Otherwise its contacts are kept, with no organization."""
    org = _row(conn, organization_id)
    deal_count = conn.scalar(select(func.count()).where(deals.c.organization_id == organization_id))
    if deal_count:
        noun = "deal" if deal_count == 1 else "deals"
        them = "it" if deal_count == 1 else "them"
        raise AppError(
            409,
            f"{org.name} has {deal_count} {noun}. Move {them} to another organization or delete {them} first, "
            f"then delete {org.name}.",
            deal_count=deal_count,
        )
    # Unlinking isn't a change to the contacts (decision 9): updated_by stays.
    conn.execute(
        update(contacts)
        .where(contacts.c.organization_id == organization_id)
        .values(organization_id=None, updated_at=clock.real_now())
    )
    conn.execute(delete(organizations).where(organizations.c.id == organization_id))
