"""Deals: lists, changes, the stage rules, board places and the main contact rule.
Who added, last changed and moved each one follows decision 9."""

import zlib
from datetime import date

from sqlalchemy import Connection, Row, bindparam, delete, func, insert, select, update

from . import clock, people
from .errors import AppError, invalid, not_found
from .models import DealIn, DealPatch, given
from .money import expected
from .schema import activities, contacts, deals, organizations, stage_changes
from .stages import LABELS, OPEN, USUAL_PROBABILITY

# ---------- Reading ----------


def _list_select():
    return select(
        deals.c.id,
        deals.c.name,
        deals.c.organization_id,
        organizations.c.name.label("organization_name"),
        deals.c.contact_id,
        contacts.c.name.label("contact_name"),
        deals.c.stage,
        deals.c.value,
        deals.c.probability,
        deals.c.close_date,
        deals.c.position,
    ).select_from(
        deals.join(organizations, organizations.c.id == deals.c.organization_id).outerjoin(
            contacts, contacts.c.id == deals.c.contact_id
        )
    )


def is_late(stage: str, close_date: date, today: date) -> bool:
    return stage in OPEN and close_date < today


def item(row: Row, today: date) -> dict:
    d = dict(row._mapping)
    d["expected_revenue"] = expected(d["value"], d["probability"])
    d["late"] = is_late(d["stage"], d["close_date"], today)
    d["close_date"] = d["close_date"].isoformat()
    return d


def list_deals(conn: Connection, *where) -> list[dict]:
    today = clock.today()
    query = _list_select().where(*where).order_by(deals.c.close_date, deals.c.id)
    return [item(row, today) for row in conn.execute(query)]


def get_deal(conn: Connection, deal_id: int) -> dict:
    row = conn.execute(_list_select().where(deals.c.id == deal_id)).first()
    if row is None:
        raise not_found("deal")
    d = item(row, clock.today())
    d["activity_count"] = conn.scalar(select(func.count()).where(activities.c.deal_id == deal_id))
    d["stage_change_count"] = conn.scalar(select(func.count()).where(stage_changes.c.deal_id == deal_id))
    d.update(people.who(conn, deals, deal_id))
    return d


def _row(conn: Connection, deal_id: int) -> Row:
    row = conn.execute(select(deals).where(deals.c.id == deal_id)).first()
    if row is None:
        raise not_found("deal")
    return row


# ---------- Board places ----------


def column_ids(conn: Connection, stage: str, *, without: int | None = None) -> list[int]:
    query = select(deals.c.id).where(deals.c.stage == stage).order_by(deals.c.position, deals.c.id)
    return [i for i in conn.scalars(query) if i != without]


def renumber(conn: Connection, ids: list[int]) -> None:
    """Number a column from 0 at the top, with no gaps. Renumbering isn't a change
    to the other cards (decision 9), so their updated_by stays."""
    if not ids:
        return
    conn.execute(
        update(deals).where(deals.c.id == bindparam("_id")).values(position=bindparam("_position")),
        [{"_id": deal_id, "_position": i} for i, deal_id in enumerate(ids)],
    )


def _place_at_top(conn: Connection, deal_id: int, stage: str) -> None:
    renumber(conn, [deal_id, *column_ids(conn, stage, without=deal_id)])


# The key of the board's lock on Postgres. Any fixed number would do.
BOARD_LOCK = zlib.crc32(b"accountable board places")


def _hold_board(conn: Connection) -> None:
    """Holds the board until this change is saved, so two people's changes to card
    places are saved one after the other and positions never repeat or skip. Locking
    rows wouldn't do: an empty column has none to lock. On Postgres it's a lock held
    for the transaction. SQLite needs none, because a save holds its write lock from
    the start (db.py)."""
    if conn.dialect.name == "postgresql":
        conn.execute(select(func.pg_advisory_xact_lock(BOARD_LOCK)))


# ---------- The stage rules, shared by the move and the form ----------


def change_stage(
    conn: Connection,
    deal: Row,
    to_stage: str,
    by: str,
    *,
    probability: int | None = None,
    close_date: date | None = None,
) -> dict:
    """Apply the stage-change rules and add the "Moved from X to Y" entry, by
    whoever moved the deal.

    Returns the deal's new stage, probability and (when it changes) close date:
    - an open stage takes the given probability, or its usual one, and keeps the close date
    - Won or Lost take 100% or 0%, and the given close date or today
    """
    values: dict = {"stage": to_stage}
    if to_stage in OPEN:
        values["probability"] = probability if probability is not None else USUAL_PROBABILITY[to_stage]
        if close_date is not None:
            values["close_date"] = close_date
    else:
        values["probability"] = USUAL_PROBABILITY[to_stage]
        values["close_date"] = close_date or clock.today()
    stamp = clock.real_now()
    conn.execute(
        insert(stage_changes).values(
            deal_id=deal.id,
            from_stage=deal.stage,
            to_stage=to_stage,
            changed_at=clock.now(),
            changed_by=by,
            created_at=stamp,
            updated_at=stamp,
        )
    )
    return values


# ---------- The main contact rule ----------


def _organization_name(conn: Connection, organization_id: int) -> str:
    name = conn.scalar(select(organizations.c.name).where(organizations.c.id == organization_id))
    if name is None:
        raise invalid("organization_id", "Pick an organization")
    return name


def _contact_organization(conn: Connection, contact_id: int) -> int | None:
    row = conn.execute(select(contacts.c.organization_id).where(contacts.c.id == contact_id)).first()
    if row is None:
        raise invalid("contact_id", "Pick a main contact who still exists")
    return row.organization_id


def _check_main_contact(conn: Connection, contact_id: int | None, organization_id: int, org_name: str) -> None:
    if contact_id is None:
        return
    if _contact_organization(conn, contact_id) != organization_id:
        raise invalid("contact_id", f"Pick a main contact who works at {org_name}")


# ---------- Changes ----------


def create_deal(conn: Connection, data: DealIn, by: str) -> dict:
    org_name = _organization_name(conn, data.organization_id)
    _check_main_contact(conn, data.contact_id, data.organization_id, org_name)
    if data.stage in OPEN:
        if data.close_date is None:
            raise invalid("close_date", "Enter a close date")
        probability = data.probability if data.probability is not None else USUAL_PROBABILITY[data.stage]
        close_date = data.close_date
    else:
        probability = USUAL_PROBABILITY[data.stage]
        close_date = data.close_date or clock.today()
    stamp = clock.real_now()
    _hold_board(conn)
    deal_id = conn.execute(
        insert(deals)
        .values(
            name=data.name,
            organization_id=data.organization_id,
            contact_id=data.contact_id,
            stage=data.stage,
            value=data.value,
            probability=probability,
            close_date=close_date,
            position=0,
            created_at=stamp,
            updated_at=stamp,
            created_by=by,
        )
        .returning(deals.c.id)
    ).scalar_one()
    _place_at_top(conn, deal_id, data.stage)
    return get_deal(conn, deal_id)


def update_deal(conn: Connection, deal_id: int, patch: DealPatch, by: str) -> dict:
    deal = _row(conn, deal_id)
    sent = given(patch)
    if sent.get("stage", deal.stage) != deal.stage:
        _hold_board(conn)
        deal = _row(conn, deal_id)  # as it is now, in case someone moved it meanwhile
    values: dict = {}

    for field in ("name", "value"):
        if field in sent:
            values[field] = sent[field]

    organization_id = sent.get("organization_id", deal.organization_id)
    org_changed = organization_id != deal.organization_id
    org_name = _organization_name(conn, organization_id)
    if org_changed:
        values["organization_id"] = organization_id

    # The main contact: a newly picked one must work at the deal's organization.
    # One who was already the main contact is kept, unless the deal moves to an
    # organization they don't work at, which clears them.
    if "contact_id" in sent and sent["contact_id"] != deal.contact_id:
        _check_main_contact(conn, sent["contact_id"], organization_id, org_name)
        values["contact_id"] = sent["contact_id"]
    elif (
        org_changed and deal.contact_id is not None and _contact_organization(conn, deal.contact_id) != organization_id
    ):
        values["contact_id"] = None

    to_stage = sent.get("stage", deal.stage)
    if to_stage != deal.stage:
        # A close date sent with the new stage is used as it is: the form fills in
        # today when Won or Lost is picked, and the person may change it, even back
        # to the saved date. Without one, Won and Lost take today.
        values.update(
            change_stage(
                conn, deal, to_stage, by, probability=sent.get("probability"), close_date=sent.get("close_date")
            )
        )
    else:
        if "probability" in sent and sent["probability"] is not None and deal.stage in OPEN:
            values["probability"] = sent["probability"]
        if "close_date" in sent:
            values["close_date"] = sent["close_date"]

    if values:
        values.update(updated_at=clock.real_now(), updated_by=by)
        conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))
    if to_stage != deal.stage:
        _place_at_top(conn, deal_id, to_stage)
        renumber(conn, column_ids(conn, deal.stage))
    return get_deal(conn, deal_id)


def move_deal(conn: Connection, deal_id: int, stage: str, before_id: int | None, by: str) -> dict:
    """Move a card to a stage, just above the card before_id, or to the bottom when it's None.
    Moving a card is a change to its deal, even within its column (decision 9)."""
    _hold_board(conn)
    deal = _row(conn, deal_id)
    if before_id == deal_id:
        raise invalid("before_id", "A card can't be dropped before itself")
    target = column_ids(conn, stage, without=deal_id)
    if before_id is None:
        target.append(deal_id)
    elif before_id in target:
        target.insert(target.index(before_id), deal_id)
    else:
        raise AppError(409, f"That place in {LABELS[stage]} has changed. Refresh the board and try again.")

    values = change_stage(conn, deal, stage, by) if stage != deal.stage else {}
    values.update(updated_at=clock.real_now(), updated_by=by)
    conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))
    if stage != deal.stage:
        renumber(conn, column_ids(conn, deal.stage))
    renumber(conn, target)
    return get_deal(conn, deal_id)


def delete_deal(conn: Connection, deal_id: int) -> None:
    _hold_board(conn)
    deal = _row(conn, deal_id)
    conn.execute(delete(activities).where(activities.c.deal_id == deal_id))
    conn.execute(delete(stage_changes).where(stage_changes.c.deal_id == deal_id))
    conn.execute(delete(deals).where(deals.c.id == deal_id))
    renumber(conn, column_ids(conn, deal.stage))
