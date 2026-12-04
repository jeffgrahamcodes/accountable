"""seed(size): drop the tables, create them again from schema.py and fill them
with sample data, all in one transaction, so a running app never sees half the
data and an old database file gets the current tables.

Two random streams, both seeded the same way every time:
- `rs` makes every structural choice: names, values, stages, statuses, which
  deals are late and which records get follow-ups
- `rd` picks the dates, which are offsets from today
So the data is the same each time apart from its dates. Faker, seeded too,
makes people's names only.

Command line: python -m accountable.seed [--size sample|full] [--db PATH]
"""

import argparse
import random
import re
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from pathlib import Path

from faker import Faker
from sqlalchemy import Engine, insert

from . import clock, config, db
from .schema import activities, contacts, deals, metadata, organizations, stage_changes
from .seed_data import (
    CALLS,
    CONSULTANT_TITLES,
    EMAILS,
    FOLLOW_UPS,
    INDUSTRIES,
    INDUSTRY_SUFFIXES,
    JOB_TITLES,
    NAME_PARTS,
    NOTES,
    ORGANIZATION_NOTES,
    ORGANIZATIONS,
    PRODUCTS,
    PROSPECTS,
)
from .stages import FUNNEL, KEYS, OPEN, USUAL_PROBABILITY

SEED = 42


@dataclass(frozen=True)
class Size:
    organizations: int
    contacts: int
    consultants: int
    statuses: dict[str, int]
    stages: dict[str, int]
    late: int
    won_this_month: int
    lost_this_month: int
    won_by_month: list[int]  # months back 1 to 11
    lost_by_month: list[int]
    activities: int
    overdue: int
    due_today: int
    due_next: int
    due_later: int
    prospects: int
    today_activities: int = 6
    recent_activities: int = 12
    names: list[tuple[str, str, str]] = field(default_factory=list)


SIZES = {
    "sample": Size(
        organizations=60,
        contacts=180,
        consultants=6,
        statuses={"lead": 70, "qualified": 45, "customer": 65},
        stages={"new": 20, "qualified": 18, "proposal": 17, "negotiation": 15, "won": 85, "lost": 45},
        late=6,
        won_this_month=3,
        lost_this_month=2,
        won_by_month=[10, 10, 9, 9, 8, 8, 7, 7, 6, 5, 3],
        lost_by_month=[5, 5, 5, 4, 4, 4, 4, 4, 4, 3, 1],
        activities=1200,
        overdue=8,
        due_today=3,
        due_next=9,
        due_later=15,
        prospects=len(PROSPECTS),
    ),
    "full": Size(
        organizations=500,
        contacts=2000,
        consultants=30,
        statuses={"lead": 780, "qualified": 500, "customer": 720},
        stages={"new": 100, "qualified": 90, "proposal": 85, "negotiation": 75, "won": 425, "lost": 225},
        late=30,
        won_this_month=15,
        lost_this_month=10,
        won_by_month=[50, 50, 45, 45, 40, 40, 35, 35, 30, 25, 15],
        lost_by_month=[25, 25, 25, 20, 20, 20, 20, 20, 20, 15, 5],
        activities=10_000,
        overdue=40,
        due_today=10,
        due_next=50,
        due_later=75,
        prospects=40,
        today_activities=20,
        recent_activities=60,
    ),
}


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", text.lower())


class _Dates:
    """Dates and times, as offsets from the app's today and now."""

    def __init__(self, rd: random.Random, today: date, now: datetime):
        self.rd = rd
        self.today = today
        self.now = now  # naive local

    def f(self) -> float:
        return self.rd.random()

    def days(self, n: int) -> int:
        """A whole number of days from 0 to n - 1."""
        return int(self.f() * n)

    def time_on(self, day: date) -> datetime:
        """A business-hours time on a day; never later than now."""
        if day < self.today:
            return datetime.combine(day, time(8, 30)) + timedelta(minutes=5 * self.days(114))
        start = datetime.combine(day, time(8, 0))
        if self.now - start < timedelta(minutes=10):
            start = datetime.combine(day, time(0, 0))
        span = max(int((self.now - start).total_seconds() // 60) - 1, 0)
        return start + timedelta(minutes=int(self.f() * span))

    def in_month(self, months_back: int) -> date:
        """A day in a month of the last 12; this month only up to today."""
        if months_back == 0:
            return self.today.replace(day=1 + self.days(self.today.day))
        start = clock.month_start(self.today, months_back)
        length = (clock.month_start(self.today, months_back - 1) - start).days
        return start + timedelta(days=self.days(length))


def build(size: Size, today: date, now: datetime) -> dict[str, list[dict]]:
    """Every row, as plain dicts. now is naive local time."""
    rs = random.Random(SEED)
    dates = _Dates(random.Random(SEED + 1), today, now)
    fake = Faker("en_US")
    fake.seed_instance(SEED)

    # ---------- Organizations ----------
    if size.organizations == len(ORGANIZATIONS):
        names = [(name, short, industry, _slug(short)) for name, short, industry in ORGANIZATIONS]
        prospect_names = PROSPECTS
    else:
        names = []
        for i in range(size.organizations):
            industry = INDUSTRIES[i % len(INDUSTRIES)]
            part = NAME_PARTS[(i // len(INDUSTRIES)) % len(NAME_PARTS)]
            suffix = INDUSTRY_SUFFIXES[industry][(i // len(INDUSTRIES)) % len(INDUSTRY_SUFFIXES[industry])]
            name = f"{part} {suffix}"
            names.append((name, part, industry, _slug(name)))
        prospect_names = {n[0] for n in rs.sample(names, size.prospects)}
    orgs = []
    for i, (name, short, industry, domain) in enumerate(names, start=1):
        orgs.append(
            {
                "id": i,
                "name": name,
                "short": short,
                "website": f"https://{domain}.example",
                "domain": f"{domain}.example",
                "industry": industry,
                "notes": rs.choice(ORGANIZATION_NOTES) if rs.random() < 0.4 else None,
                "prospect": name in prospect_names,
            }
        )

    # ---------- Contacts: 1 to 5 at each organization, plus independent consultants ----------
    per_org = [1] * len(orgs)
    for _ in range(size.contacts - size.consultants - len(orgs)):
        i = rs.randrange(len(orgs))
        while per_org[i] >= 5:
            i = (i + 1) % len(orgs)
        per_org[i] += 1
    people = []
    owners = [org for org, n in zip(orgs, per_org) for _ in range(n)] + [None] * size.consultants
    for i, org in enumerate(owners, start=1):
        first, last = fake.first_name(), fake.last_name()
        if org is None:
            email = f"{_slug(first)}@{_slug(last)}consulting.example"
            title = rs.choice(CONSULTANT_TITLES)
        else:
            email = f"{_slug(first)}.{_slug(last)}@{org['domain']}"
            title = rs.choice(JOB_TITLES)
        people.append(
            {
                "id": i,
                "name": f"{first} {last}",
                "email": email,
                "phone": f"({rs.randint(201, 989)}) 555-01{rs.randrange(100):02d}",
                "job_title": title,
                "organization_id": org["id"] if org else None,
                "status": None,  # set once deals are known
            }
        )
    by_org: dict[int, list[dict]] = {}
    for person in people:
        if person["organization_id"]:
            by_org.setdefault(person["organization_id"], []).append(person)

    # ---------- Deals ----------
    active = [org for org in orgs if not org["prospect"]]
    total = sum(size.stages.values())
    deals_per_org = [1] * len(active)
    for _ in range(total - len(active)):
        i = rs.randrange(len(active))
        while deals_per_org[i] >= len(PRODUCTS):
            i = (i + 1) % len(active)
        deals_per_org[i] += 1
    stage_list = [stage for stage in KEYS for _ in range(size.stages[stage])]
    rs.shuffle(stage_list)
    products = {p[0]: p for p in PRODUCTS}
    rows = []
    for org, count in zip(active, deals_per_org):
        first = "annual subscription" if rs.random() < 0.85 else "implementation"
        rest = [p[0] for p in PRODUCTS if p[0] != first]
        for product in [first, *rs.sample(rest, count - 1)]:
            _, low, high, mostly_under = products[product]
            if mostly_under and rs.random() < 0.85:
                high = mostly_under - 500
            stage = stage_list[len(rows)]
            probability = USUAL_PROBABILITY[stage]
            if stage in OPEN and rs.random() < 0.12:
                probability = max(5, min(95, probability + rs.choice([-10, -5, 5, 10])))
            team = by_org.get(org["id"], [])
            contact = rs.choice(team) if team and rs.random() < 0.9 else None
            rows.append(
                {
                    "id": len(rows) + 1,
                    "name": f"{org['short']}: {product}",
                    "organization_id": org["id"],
                    "contact_id": contact["id"] if contact else None,
                    "stage": stage,
                    "value": 500 * rs.randint(low // 500, high // 500),
                    "probability": probability,
                }
            )
    deal_rows = rows

    # ---------- Contact statuses: customers work at organizations with won deals ----------
    won_orgs = {d["organization_id"] for d in deal_rows if d["stage"] == "won"}
    pool = [p for p in people if p["organization_id"] in won_orgs]
    if len(pool) < size.statuses["customer"]:
        raise RuntimeError("Not enough contacts at organizations with won deals")
    customers = {p["id"] for p in rs.sample(pool, size.statuses["customer"])}
    others = ["lead"] * size.statuses["lead"] + ["qualified"] * size.statuses["qualified"]
    rs.shuffle(others)
    for person in people:
        person["status"] = "customer" if person["id"] in customers else others.pop()

    # ---------- Stage paths: a few skip a stage; lost deals are lost from different stages ----------
    def path_to(index: int) -> list[str]:
        path = list(FUNNEL[: index + 1])
        if index >= 2 and rs.random() < 0.12:
            path.pop(rs.randint(1, index - 1))
        return path

    lost_from_weights = [("new", 15), ("qualified", 30), ("proposal", 30), ("negotiation", 25)]
    for deal in deal_rows:
        stage = deal["stage"]
        if stage in OPEN:
            deal["path"] = path_to(FUNNEL.index(stage))
        elif stage == "won":
            deal["path"] = [*path_to(3), "won"]
        else:
            lost_from = rs.choices([s for s, _ in lost_from_weights], [w for _, w in lost_from_weights])[0]
            deal["path"] = [*path_to(FUNNEL.index(lost_from)), "lost"]

    # Which closed deals fall in which month, and which open deals are late.
    def month_slots(this_month: int, by_month: list[int]) -> list[int]:
        slots = [0] * this_month + [m for m, n in enumerate(by_month, start=1) for _ in range(n)]
        rs.shuffle(slots)
        return slots

    won_slots = month_slots(size.won_this_month, size.won_by_month)
    lost_slots = month_slots(size.lost_this_month, size.lost_by_month)
    open_ids = [d["id"] for d in deal_rows if d["stage"] in OPEN]
    late_ids = set(rs.sample(open_ids, size.late))

    # ---------- Dates and stage changes ----------
    earliest = today - timedelta(days=380)
    changes = []
    for deal in deal_rows:
        stage = deal["stage"]
        if stage in ("won", "lost"):
            month = (won_slots if stage == "won" else lost_slots).pop()
            close = dates.in_month(month)
            start = max(earliest, close - timedelta(days=20 + dates.days(110)))
            last = close
        elif deal["id"] in late_ids:
            close = today - timedelta(days=1 + dates.days(20))
            start = close - timedelta(days=30 + dates.days(90))
            last = today - timedelta(days=dates.days(15))
        else:
            close = today + timedelta(days=1 + dates.days(120))
            start = today - timedelta(days=5 + dates.days(150))
            last = today - timedelta(days=dates.days(25))
        deal["close_date"] = close
        deal["start"] = start
        steps = len(deal["path"]) - 1
        if steps == 0:
            continue
        last = max(last, start + timedelta(days=steps))
        span = (last - start).days
        days = sorted(start + timedelta(days=max(1, int(span * (j + dates.f() * 0.6) / steps))) for j in range(steps - 1))
        moments = sorted(dates.time_on(min(d, last - timedelta(days=1))) for d in days)
        moments.append(dates.time_on(last))
        if len(moments) > 1 and moments[-1] <= moments[-2]:
            moments[-2] = moments[-1] - timedelta(hours=1)
        for (from_stage, to_stage), moment in zip(zip(deal["path"], deal["path"][1:]), moments):
            changes.append({"deal_id": deal["id"], "from_stage": from_stage, "to_stage": to_stage, "changed_at": moment})

    # ---------- Places on the board ----------
    for stage in KEYS:
        column = [d for d in deal_rows if d["stage"] == stage]
        if stage in OPEN:
            column.sort(key=lambda d: (d["close_date"], d["id"]))
        else:
            column.sort(key=lambda d: (-d["close_date"].toordinal(), d["id"]))
        for position, deal in enumerate(column):
            deal["position"] = position

    # ---------- Activities ----------
    deals_by_id = {d["id"]: d for d in deal_rows}
    open_deals = [d for d in deal_rows if d["stage"] in OPEN]
    warm_people = [p for p in people if p["status"] != "customer"]
    acts = []

    def follow_up_target() -> dict:
        if rs.random() < 0.7:
            return {"deal_id": rs.choice(open_deals)["id"], "contact_id": None}
        return {"deal_id": None, "contact_id": rs.choice(warm_people)["id"]}

    def add(target: dict, kind: str, text: str, day: date, follow_up: date | None, done: bool) -> None:
        if target["deal_id"] is not None:
            day = max(day, deals_by_id[target["deal_id"]]["start"])
        day = min(day, today)
        acts.append(
            {
                **target,
                "type": kind,
                "description": text,
                "occurred_at": dates.time_on(day),
                "follow_up_date": follow_up,
                "done": done,
            }
        )

    follow_up_texts = list(FOLLOW_UPS)
    rs.shuffle(follow_up_texts)
    plan = (
        [("overdue", i) for i in range(size.overdue)]
        + [("today", i) for i in range(size.due_today)]
        + [("next", i) for i in range(size.due_next)]
        + [("later", i) for i in range(size.due_later)]
    )
    for n, (group, _) in enumerate(plan):
        target = follow_up_target()
        kind = rs.choice(["call", "email", "note"])
        text = follow_up_texts[n % len(follow_up_texts)]
        if group == "overdue":
            due = today - timedelta(days=1 + dates.days(14))
            logged = due - timedelta(days=1 + dates.days(9))
        elif group == "today":
            due = today
            logged = today - timedelta(days=1 + dates.days(6))
        elif group == "next":
            due = today + timedelta(days=1 + dates.days(7))
            logged = today - timedelta(days=dates.days(5))
        else:
            due = today + timedelta(days=8 + dates.days(40))
            logged = today - timedelta(days=dates.days(10))
        add(target, kind, text, logged, due, False)

    texts = {"call": CALLS, "email": EMAILS, "note": NOTES}
    remaining = size.activities - len(acts)
    for n in range(remaining):
        if rs.random() < 0.75:
            deal = rs.choice(deal_rows)
            target = {"deal_id": deal["id"], "contact_id": None}
            window_start = deal["start"]
            window_end = deal["close_date"] if deal["stage"] in ("won", "lost") else today
            window_end = min(window_end, today)
        else:
            target = {"deal_id": None, "contact_id": rs.choice(people)["id"]}
            window_start, window_end = today - timedelta(days=360), today
        kind = rs.choices(["call", "email", "note"], [4, 4, 2])[0]
        text = rs.choice(texts[kind])
        with_follow_up = rs.random() < 0.2
        if n < size.today_activities:
            day = today
        elif n < size.today_activities + size.recent_activities:
            day = today - timedelta(days=1 + dates.days(3))
        else:
            span = max((window_end - window_start).days, 0)
            day = window_start + timedelta(days=dates.days(span + 1))
        follow_up = None
        if with_follow_up:
            follow_up = day + timedelta(days=2 + dates.days(12))
            if follow_up >= today:
                follow_up = None  # only older follow-ups, all done
        add(target, kind, text, day, follow_up, follow_up is not None)

    acts.sort(key=lambda a: a["occurred_at"])
    for i, act in enumerate(acts, start=1):
        act["id"] = i
    for i, change in enumerate(sorted(changes, key=lambda c: c["changed_at"]), start=1):
        change["id"] = i

    return {"organizations": orgs, "contacts": people, "deals": deal_rows, "stage_changes": changes, "activities": acts}


def seed(size: str = "sample", engine: Engine | None = None) -> None:
    """Replace all the data with fresh sample data, in one transaction."""
    engine = engine or db.get_engine()
    local_now = clock.local_now()
    data = build(SIZES[size], local_now.date(), local_now.replace(tzinfo=None))
    stamp = clock.real_now()
    stamps = {"created_at": stamp, "updated_at": stamp}

    org_rows = [
        {k: o[k] for k in ("id", "name", "website", "industry", "notes")} | stamps for o in data["organizations"]
    ]
    contact_rows = [
        {k: p[k] for k in ("id", "name", "email", "phone", "job_title", "organization_id", "status")} | stamps
        for p in data["contacts"]
    ]
    deal_rows = [
        {
            k: d[k]
            for k in ("id", "name", "organization_id", "contact_id", "stage", "value", "probability", "close_date", "position")
        }
        | stamps
        for d in data["deals"]
    ]
    change_rows = [{**c, "changed_at": clock.to_utc(c["changed_at"])} | stamps for c in data["stage_changes"]]
    activity_rows = [{**a, "occurred_at": clock.to_utc(a["occurred_at"])} | stamps for a in data["activities"]]

    with engine.begin() as conn:
        metadata.drop_all(conn)
        metadata.create_all(conn)
        conn.execute(insert(organizations), org_rows)
        conn.execute(insert(contacts), contact_rows)
        conn.execute(insert(deals), deal_rows)
        if change_rows:
            conn.execute(insert(stage_changes), change_rows)
        conn.execute(insert(activities), activity_rows)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="python -m accountable.seed", description="Replace all the data with sample data.")
    parser.add_argument("--size", choices=sorted(SIZES), default="sample")
    parser.add_argument("--db", help="database file (default: ACCOUNTABLE_DB or data/accountable.db)")
    args = parser.parse_args(argv)
    path = Path(args.db) if args.db else config.db_path()
    if not path.is_absolute():
        path = config.REPO_ROOT / path
    seed(args.size, db.engine_for(path))
    print(f"Replaced all the data in {path} with the {args.size} data set.")


if __name__ == "__main__":
    main()
