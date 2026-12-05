"""Every dashboard figure, in one reply."""

from collections import defaultdict
from datetime import date, timedelta
from typing import TypedDict

from sqlalchemy import Connection, and_, select

from . import clock, timelines
from .activities import DUE_DAYS
from .money import expected, group_expected
from .schema import activities, contacts, deals, stage_changes
from .stages import FUNNEL, OPEN


class FunnelStep(TypedDict):
    stage: str
    count: int
    value: int


def _month_key(day: date) -> str:
    return f"{day.year:04d}-{day.month:02d}"


def _percent(part: int, whole: int) -> int | None:
    """A whole-number percentage, halves rounded up."""
    if whole == 0:
        return None
    return (part * 200 + whole) // (whole * 2)


def _reached_index(deal: dict, lost_from: dict[int, str]) -> int:
    """How far down the funnel a deal got (plan: Conventions, "Funnel stage reached").
    An open deal reached its stage, a won deal Won, and a lost deal the stage it was
    lost from. A deal created straight into Lost counts as reaching New."""
    stage = deal["stage"]
    if stage == "lost":
        stage = lost_from.get(deal["id"], "new")
        if stage == "lost":
            stage = "new"
    return FUNNEL.index(stage)


def _follow_ups(conn: Connection, today: date) -> dict:
    window_end = today + timedelta(days=DUE_DAYS)
    query = (
        select(
            activities.c.id,
            activities.c.type,
            activities.c.description,
            activities.c.follow_up_date,
            activities.c.contact_id,
            activities.c.deal_id,
            contacts.c.name.label("contact_name"),
            deals.c.name.label("deal_name"),
        )
        .select_from(
            activities.outerjoin(contacts, contacts.c.id == activities.c.contact_id).outerjoin(
                deals, deals.c.id == activities.c.deal_id
            )
        )
        .where(
            activities.c.follow_up_date.is_not(None),
            activities.c.done.is_(False),
            activities.c.follow_up_date <= window_end,
        )
        .order_by(activities.c.follow_up_date, activities.c.occurred_at, activities.c.id)
    )
    groups: dict[str, list[dict]] = {"overdue": [], "today": [], "next": []}
    for row in conn.execute(query):
        if row.deal_id is not None:
            record = {"kind": "deal", "id": row.deal_id, "name": row.deal_name}
        else:
            record = {"kind": "contact", "id": row.contact_id, "name": row.contact_name}
        group = "overdue" if row.follow_up_date < today else "today" if row.follow_up_date == today else "next"
        groups[group].append(
            {
                "id": row.id,
                "type": row.type,
                "description": row.description,
                "follow_up_date": row.follow_up_date.isoformat(),
                "record": record,
            }
        )
    return groups


def dashboard(conn: Connection) -> dict:
    today = clock.today()
    year_start = clock.twelve_months_start(today)
    this_month = clock.month_start(today)
    next_month = clock.month_start(today, -1)

    all_deals = [
        dict(row._mapping)
        for row in conn.execute(
            select(deals.c.id, deals.c.stage, deals.c.value, deals.c.probability, deals.c.close_date)
        )
    ]
    open_deals = [d for d in all_deals if d["stage"] in OPEN]
    recent_closed = [
        d for d in all_deals if d["stage"] in ("won", "lost") and year_start <= d["close_date"] < next_month
    ]

    # The four figures
    won_this_month = [d for d in recent_closed if d["stage"] == "won" and d["close_date"] >= this_month]
    won_12 = sum(1 for d in recent_closed if d["stage"] == "won")

    # Revenue won, and deals won and lost, for each of the last 12 months
    months = []
    by_month: dict[str, dict] = defaultdict(lambda: {"revenue": 0, "won": 0, "lost": 0})
    for d in recent_closed:
        bucket = by_month[_month_key(d["close_date"])]
        if d["stage"] == "won":
            bucket["revenue"] += d["value"]
            bucket["won"] += 1
        else:
            bucket["lost"] += 1
    for back in range(11, -1, -1):
        start = clock.month_start(today, back)
        key = _month_key(start)
        months.append({"month": key, "current": back == 0, **by_month[key]})

    # The funnel: open deals and deals closed in the last 12 months
    lost_ids = [d["id"] for d in recent_closed if d["stage"] == "lost"]
    lost_from: dict[int, str] = {}
    if lost_ids:
        moves = conn.execute(
            select(stage_changes.c.deal_id, stage_changes.c.from_stage)
            .where(and_(stage_changes.c.to_stage == "lost", stage_changes.c.deal_id.in_(lost_ids)))
            .order_by(stage_changes.c.changed_at, stage_changes.c.created_at, stage_changes.c.id)
        )
        for move in moves:
            lost_from[move.deal_id] = move.from_stage  # the latest move to Lost wins
    funnel: list[FunnelStep] = [{"stage": stage, "count": 0, "value": 0} for stage in FUNNEL]
    for d in open_deals + recent_closed:
        for i in range(_reached_index(d, lost_from) + 1):
            funnel[i]["count"] += 1
            funnel[i]["value"] += d["value"]

    # The open pipeline by stage
    open_by_stage = []
    for stage in OPEN:
        group = [d for d in open_deals if d["stage"] == stage]
        open_by_stage.append(
            {
                "stage": stage,
                "count": len(group),
                "value": sum(d["value"] for d in group),
                "expected": sum(expected(d["value"], d["probability"]) for d in group),
            }
        )

    follow_ups = _follow_ups(conn, today)
    return {
        "today": today.isoformat(),
        "summary": {
            "overdue": len(follow_ups["overdue"]),
            "due": len(follow_ups["today"]) + len(follow_ups["next"]),
        },
        "open_pipeline": {"value": sum(d["value"] for d in open_deals), "count": len(open_deals)},
        "expected_revenue": group_expected(open_deals),
        "won_this_month": {"value": sum(d["value"] for d in won_this_month), "count": len(won_this_month)},
        "win_rate": {"won": won_12, "closed": len(recent_closed), "percent": _percent(won_12, len(recent_closed))},
        "months": months,
        "funnel": funnel,
        "open_by_stage": open_by_stage,
        "follow_ups": follow_ups,
        "recent": timelines.recent(conn, 10),
    }
