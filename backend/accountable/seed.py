"""The sample data. fill() adds it to a new database at first start. seed(size)
drops a local SQLite file's tables, builds them again with the migrations and
fills them, all in one transaction, so a running app never sees half the data.

Two random streams, both seeded the same way every time:
- `rs` makes every structural choice: names, values, stages, statuses, which
  deals are late and which records get follow-ups
- `rd` picks the dates, which are offsets from today
So the data is the same each time apart from its dates. Faker, seeded too,
makes people's names only. The build steps take their turns on the streams in a
fixed order, so changing that order changes the data.

Command line: python -m accountable.seed [--size sample|full] [--db PATH]. It
stops when DATABASE_URL points at Postgres, so it never touches the team's data.
"""

import argparse
import random
import re
import sys
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from itertools import pairwise
from pathlib import Path
from typing import NamedTuple

from faker import Faker
from sqlalchemy import Connection, Engine, MetaData, Table, func, insert, select

from . import clock, config, db, migrate, schema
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
from .stages import CLOSED, FUNNEL, KEYS, OPEN, USUAL_PROBABILITY

SEED = 42
MAX_CONTACTS_PER_ORGANIZATION = 5
PRODUCTS_BY_NAME = {product[0]: product for product in PRODUCTS}
LOST_FROM_WEIGHTS = {"new": 15, "qualified": 30, "proposal": 30, "negotiation": 25}
ACTIVITY_KINDS = ("call", "email", "note")
ACTIVITY_TEXTS = {"call": CALLS, "email": EMAILS, "note": NOTES}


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


# ---------- The records being built. Fields with init=False are filled in by later steps. ----------


@dataclass
class Organization:
    id: int
    name: str
    short: str  # used in deal names
    domain: str
    industry: str
    notes: str | None
    prospect: bool  # no deals yet

    def row(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "website": f"https://{self.domain}",
            "industry": self.industry,
            "notes": self.notes,
        }


@dataclass
class Contact:
    id: int
    name: str
    email: str
    phone: str
    job_title: str
    organization_id: int | None
    status: str = field(init=False)  # set once deals are known

    def row(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "phone": self.phone,
            "job_title": self.job_title,
            "organization_id": self.organization_id,
            "status": self.status,
        }


@dataclass
class Deal:
    id: int
    name: str
    organization_id: int
    contact_id: int | None
    stage: str
    value: int
    probability: int
    path: list[str] = field(init=False)  # the stages it moved through, ending at its stage
    start: date = field(init=False)
    close_date: date = field(init=False)
    position: int = field(init=False)  # its place in its board column

    def row(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "organization_id": self.organization_id,
            "contact_id": self.contact_id,
            "stage": self.stage,
            "value": self.value,
            "probability": self.probability,
            "close_date": self.close_date,
            "position": self.position,
        }


@dataclass
class StageChange:
    deal_id: int
    from_stage: str
    to_stage: str
    changed_at: datetime  # naive local
    id: int = field(init=False)  # numbered in time order

    def row(self) -> dict:
        return {
            "id": self.id,
            "deal_id": self.deal_id,
            "from_stage": self.from_stage,
            "to_stage": self.to_stage,
            "changed_at": clock.to_utc(self.changed_at),
        }


@dataclass
class Activity:
    deal_id: int | None
    contact_id: int | None
    type: str
    description: str
    occurred_at: datetime  # naive local
    follow_up_date: date | None
    done: bool
    id: int = field(init=False)  # numbered in time order

    def row(self) -> dict:
        return {
            "id": self.id,
            "deal_id": self.deal_id,
            "contact_id": self.contact_id,
            "type": self.type,
            "description": self.description,
            "occurred_at": clock.to_utc(self.occurred_at),
            "follow_up_date": self.follow_up_date,
            "done": self.done,
        }


@dataclass
class SampleData:
    organizations: list[Organization]
    contacts: list[Contact]
    deals: list[Deal]
    stage_changes: list[StageChange]
    activities: list[Activity]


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


def build(size: Size, today: date, now: datetime) -> SampleData:
    """Every record of the sample data. now is naive local time."""
    rs = random.Random(SEED)
    dates = _Dates(random.Random(SEED + 1), today, now)
    fake = Faker("en_US")
    fake.seed_instance(SEED)

    orgs = _organizations(size, rs)
    people = _contacts(size, orgs, rs, fake)
    deal_list = _deals(size, orgs, people, rs)
    _set_statuses(size, people, deal_list, rs)
    for deal in deal_list:
        deal.path = _path(deal.stage, rs)
    changes = _schedule(size, deal_list, rs, dates)
    _set_board_positions(deal_list)
    acts = _activities(size, deal_list, people, rs, dates)
    return SampleData(orgs, people, deal_list, changes, acts)


def _spread(total: int, buckets: int, most: int, rs: random.Random) -> list[int]:
    """How many of total things each bucket gets: one each, the rest at random, at most `most` in any."""
    counts = [1] * buckets
    for _ in range(total - buckets):
        i = rs.randrange(buckets)
        while counts[i] >= most:
            i = (i + 1) % buckets
        counts[i] += 1
    return counts


# ---------- Organizations ----------


class _OrganizationName(NamedTuple):
    name: str
    short: str
    industry: str
    domain: str


def _organization_names(size: Size, rs: random.Random) -> tuple[list[_OrganizationName], set[str]]:
    """The organizations' names, and which of them are prospects."""
    if size.organizations == len(ORGANIZATIONS):
        fixed = [
            _OrganizationName(name, short, industry, f"{_slug(short)}.example")
            for name, short, industry in ORGANIZATIONS
        ]
        return fixed, PROSPECTS
    made_up = [_made_up_organization_name(i) for i in range(size.organizations)]
    return made_up, {n.name for n in rs.sample(made_up, size.prospects)}


def _made_up_organization_name(i: int) -> _OrganizationName:
    """The full data set's i-th name, unique by construction."""
    industry = INDUSTRIES[i % len(INDUSTRIES)]
    round_ = i // len(INDUSTRIES)
    part = NAME_PARTS[round_ % len(NAME_PARTS)]
    suffixes = INDUSTRY_SUFFIXES[industry]
    name = f"{part} {suffixes[round_ % len(suffixes)]}"
    return _OrganizationName(name, part, industry, f"{_slug(name)}.example")


def _organizations(size: Size, rs: random.Random) -> list[Organization]:
    names, prospects = _organization_names(size, rs)
    return [
        Organization(
            id=i,
            name=n.name,
            short=n.short,
            domain=n.domain,
            industry=n.industry,
            notes=rs.choice(ORGANIZATION_NOTES) if rs.random() < 0.4 else None,
            prospect=n.name in prospects,
        )
        for i, n in enumerate(names, start=1)
    ]


# ---------- Contacts: 1 to 5 at each organization, plus independent consultants ----------


def _contacts(size: Size, orgs: list[Organization], rs: random.Random, fake: Faker) -> list[Contact]:
    per_org = _spread(size.contacts - size.consultants, len(orgs), MAX_CONTACTS_PER_ORGANIZATION, rs)
    employers: list[Organization | None] = [org for org, n in zip(orgs, per_org) for _ in range(n)]
    employers += [None] * size.consultants
    return [_contact(i, org, rs, fake) for i, org in enumerate(employers, start=1)]


def _contact(contact_id: int, org: Organization | None, rs: random.Random, fake: Faker) -> Contact:
    first, last = fake.first_name(), fake.last_name()
    if org is None:
        email = f"{_slug(first)}@{_slug(last)}consulting.example"
        title = rs.choice(CONSULTANT_TITLES)
    else:
        email = f"{_slug(first)}.{_slug(last)}@{org.domain}"
        title = rs.choice(JOB_TITLES)
    return Contact(
        id=contact_id,
        name=f"{first} {last}",
        email=email,
        phone=f"({rs.randint(201, 989)}) 555-01{rs.randrange(100):02d}",
        job_title=title,
        organization_id=org.id if org else None,
    )


def _set_statuses(size: Size, people: list[Contact], deal_list: list[Deal], rs: random.Random) -> None:
    """Customers work at organizations with won deals; everyone else is a lead or qualified."""
    won_orgs = {d.organization_id for d in deal_list if d.stage == "won"}
    pool = [p for p in people if p.organization_id in won_orgs]
    if len(pool) < size.statuses["customer"]:
        raise RuntimeError("Not enough contacts at organizations with won deals")
    customers = {p.id for p in rs.sample(pool, size.statuses["customer"])}
    others = ["lead"] * size.statuses["lead"] + ["qualified"] * size.statuses["qualified"]
    rs.shuffle(others)
    for person in people:
        person.status = "customer" if person.id in customers else others.pop()


# ---------- Deals ----------


def _deals(size: Size, orgs: list[Organization], people: list[Contact], rs: random.Random) -> list[Deal]:
    """Every organization that isn't a prospect gets at least one deal, each for a different product."""
    active = [org for org in orgs if not org.prospect]
    per_org = _spread(sum(size.stages.values()), len(active), len(PRODUCTS), rs)
    stages = [stage for stage in KEYS for _ in range(size.stages[stage])]
    rs.shuffle(stages)
    teams = _teams(people)
    deal_list: list[Deal] = []
    for org, count in zip(active, per_org):
        for product in _products(count, rs):
            team = teams.get(org.id, [])
            deal_list.append(_deal(len(deal_list) + 1, org, product, stages[len(deal_list)], team, rs))
    return deal_list


def _teams(people: list[Contact]) -> dict[int, list[Contact]]:
    """The contacts at each organization."""
    teams: dict[int, list[Contact]] = {}
    for person in people:
        if person.organization_id is not None:
            teams.setdefault(person.organization_id, []).append(person)
    return teams


def _products(count: int, rs: random.Random) -> list[str]:
    """count different products, starting with a subscription or, less often, an implementation."""
    first = "annual subscription" if rs.random() < 0.85 else "implementation"
    rest = [name for name in PRODUCTS_BY_NAME if name != first]
    return [first, *rs.sample(rest, count - 1)]


def _deal(deal_id: int, org: Organization, product: str, stage: str, team: list[Contact], rs: random.Random) -> Deal:
    low, high = _value_range(product, rs)
    probability = _probability(stage, rs)
    contact = rs.choice(team) if team and rs.random() < 0.9 else None
    return Deal(
        id=deal_id,
        name=f"{org.short}: {product}",
        organization_id=org.id,
        contact_id=contact.id if contact else None,
        stage=stage,
        value=500 * rs.randint(low // 500, high // 500),
        probability=probability,
    )


def _value_range(product: str, rs: random.Random) -> tuple[int, int]:
    _, low, high, mostly_under = PRODUCTS_BY_NAME[product]
    if mostly_under and rs.random() < 0.85:
        high = mostly_under - 500
    return low, high


def _probability(stage: str, rs: random.Random) -> int:
    """The stage's usual probability, nudged for a few open deals."""
    probability = USUAL_PROBABILITY[stage]
    if stage in OPEN and rs.random() < 0.12:
        probability = max(5, min(95, probability + rs.choice([-10, -5, 5, 10])))
    return probability


# ---------- Stage paths: a few skip a stage; lost deals are lost from different stages ----------


def _path(stage: str, rs: random.Random) -> list[str]:
    if stage in OPEN:
        return _path_to(FUNNEL.index(stage), rs)
    if stage == "won":
        return [*_path_to(FUNNEL.index("negotiation"), rs), "won"]
    lost_from = rs.choices(list(LOST_FROM_WEIGHTS), list(LOST_FROM_WEIGHTS.values()))[0]
    return [*_path_to(FUNNEL.index(lost_from), rs), "lost"]


def _path_to(index: int, rs: random.Random) -> list[str]:
    path = list(FUNNEL[: index + 1])
    if index >= 2 and rs.random() < 0.12:
        path.pop(rs.randint(1, index - 1))
    return path


# ---------- Dates and stage changes ----------


class _Window(NamedTuple):
    start: date
    close: date
    last_move: date  # the day of the latest stage change, before making room for every step


def _schedule(size: Size, deal_list: list[Deal], rs: random.Random, dates: _Dates) -> list[StageChange]:
    """Give every deal its start and close dates, and return the stage changes along its path."""
    close_months = {
        "won": _month_slots(size.won_this_month, size.won_by_month, rs),
        "lost": _month_slots(size.lost_this_month, size.lost_by_month, rs),
    }
    late_ids = set(rs.sample([d.id for d in deal_list if d.stage in OPEN], size.late))
    changes: list[StageChange] = []
    for deal in deal_list:
        window = _window(deal, close_months, late_ids, dates)
        deal.start, deal.close_date = window.start, window.close
        changes += _stage_changes(deal, window.last_move, dates)
    changes.sort(key=lambda c: c.changed_at)
    for i, change in enumerate(changes, start=1):
        change.id = i
    return changes


def _month_slots(this_month: int, by_month: list[int], rs: random.Random) -> list[int]:
    """How many months back each closed deal closes, in a random order."""
    slots = [0] * this_month + [m for m, n in enumerate(by_month, start=1) for _ in range(n)]
    rs.shuffle(slots)
    return slots


def _window(deal: Deal, close_months: dict[str, list[int]], late_ids: set[int], dates: _Dates) -> _Window:
    """A closed deal takes the next month from close_months; a late one closed before today."""
    today = dates.today
    if deal.stage in CLOSED:
        close = dates.in_month(close_months[deal.stage].pop())
        start = max(today - timedelta(days=380), close - timedelta(days=20 + dates.days(110)))
        return _Window(start, close, close)
    if deal.id in late_ids:
        close = today - timedelta(days=1 + dates.days(20))
        start = close - timedelta(days=30 + dates.days(90))
        return _Window(start, close, today - timedelta(days=dates.days(15)))
    close = today + timedelta(days=1 + dates.days(120))
    start = today - timedelta(days=5 + dates.days(150))
    return _Window(start, close, today - timedelta(days=dates.days(25)))


def _stage_changes(deal: Deal, last_move: date, dates: _Dates) -> list[StageChange]:
    steps = len(deal.path) - 1
    if steps == 0:
        return []
    last = max(last_move, deal.start + timedelta(days=steps))
    moments = _move_times(steps, deal.start, last, dates)
    return [
        StageChange(deal_id=deal.id, from_stage=from_stage, to_stage=to_stage, changed_at=moment)
        for (from_stage, to_stage), moment in zip(pairwise(deal.path), moments)
    ]


def _move_times(steps: int, start: date, last: date, dates: _Dates) -> list[datetime]:
    """steps times in order after start, spread out, the last of them on last."""
    span = (last - start).days
    days = sorted(start + timedelta(days=max(1, int(span * (j + dates.f() * 0.6) / steps))) for j in range(steps - 1))
    moments = sorted(dates.time_on(min(d, last - timedelta(days=1))) for d in days)
    moments.append(dates.time_on(last))
    if len(moments) > 1 and moments[-1] <= moments[-2]:
        moments[-2] = moments[-1] - timedelta(hours=1)
    return moments


# ---------- Places on the board ----------


def _set_board_positions(deal_list: list[Deal]) -> None:
    """Open columns run by close date, soonest first; closed ones newest first."""
    columns: dict[str, list[Deal]] = {}
    for deal in deal_list:
        columns.setdefault(deal.stage, []).append(deal)
    for stage, column in columns.items():
        if stage in OPEN:
            column.sort(key=lambda d: (d.close_date, d.id))
        else:
            column.sort(key=lambda d: (-d.close_date.toordinal(), d.id))
        for position, deal in enumerate(column):
            deal.position = position


# ---------- Activities ----------


@dataclass(frozen=True)
class _Target:
    """What an activity is logged against: a deal or a contact."""

    deal_id: int | None = None
    contact_id: int | None = None
    earliest: date = date.min  # a deal's activities come no earlier than its start


def _deal_target(deal: Deal) -> _Target:
    return _Target(deal_id=deal.id, earliest=deal.start)


def _contact_target(person: Contact) -> _Target:
    return _Target(contact_id=person.id)


def _activities(
    size: Size, deal_list: list[Deal], people: list[Contact], rs: random.Random, dates: _Dates
) -> list[Activity]:
    """The open follow-ups, then a history of done work to fill the rest, numbered in time order."""
    acts = _follow_ups(size, deal_list, people, rs, dates)
    acts += [_past_activity(n, size, deal_list, people, rs, dates) for n in range(size.activities - len(acts))]
    acts.sort(key=lambda a: a.occurred_at)
    for i, act in enumerate(acts, start=1):
        act.id = i
    return acts


def _activity(
    target: _Target, kind: str, text: str, day: date, follow_up: date | None, done: bool, dates: _Dates
) -> Activity:
    day = min(max(day, target.earliest), dates.today)
    return Activity(
        deal_id=target.deal_id,
        contact_id=target.contact_id,
        type=kind,
        description=text,
        occurred_at=dates.time_on(day),
        follow_up_date=follow_up,
        done=done,
    )


def _follow_ups(
    size: Size, deal_list: list[Deal], people: list[Contact], rs: random.Random, dates: _Dates
) -> list[Activity]:
    """Open follow-ups on open deals and on people who aren't customers yet: overdue, due soon and later."""
    open_deals = [d for d in deal_list if d.stage in OPEN]
    warm_people = [p for p in people if p.status != "customer"]
    texts = list(FOLLOW_UPS)
    rs.shuffle(texts)
    groups = (
        ["overdue"] * size.overdue + ["today"] * size.due_today + ["next"] * size.due_next + ["later"] * size.due_later
    )
    follow_ups = []
    for n, group in enumerate(groups):
        if rs.random() < 0.7:
            target = _deal_target(rs.choice(open_deals))
        else:
            target = _contact_target(rs.choice(warm_people))
        kind = rs.choice(ACTIVITY_KINDS)
        logged, due = _follow_up_days(group, dates)
        follow_ups.append(_activity(target, kind, texts[n % len(texts)], logged, due, False, dates))
    return follow_ups


def _follow_up_days(group: str, dates: _Dates) -> tuple[date, date]:
    """The day a follow-up in the group was logged, and the day it's due."""
    today = dates.today
    if group == "overdue":
        due = today - timedelta(days=1 + dates.days(14))
        return due - timedelta(days=1 + dates.days(9)), due
    if group == "today":
        return today - timedelta(days=1 + dates.days(6)), today
    if group == "next":
        due = today + timedelta(days=1 + dates.days(7))
        return today - timedelta(days=dates.days(5)), due
    due = today + timedelta(days=8 + dates.days(40))
    return today - timedelta(days=dates.days(10)), due


def _past_activity(
    n: int, size: Size, deal_list: list[Deal], people: list[Contact], rs: random.Random, dates: _Dates
) -> Activity:
    """The nth activity of the history: the first few from today, then the days just before, then any time."""
    target, window_start, window_end = _past_activity_subject(deal_list, people, rs, dates.today)
    kind = rs.choices(ACTIVITY_KINDS, [4, 4, 2])[0]
    text = rs.choice(ACTIVITY_TEXTS[kind])
    with_follow_up = rs.random() < 0.2
    if n < size.today_activities:
        day = dates.today
    elif n < size.today_activities + size.recent_activities:
        day = dates.today - timedelta(days=1 + dates.days(3))
    else:
        span = max((window_end - window_start).days, 0)
        day = window_start + timedelta(days=dates.days(span + 1))
    follow_up = _done_follow_up(day, dates) if with_follow_up else None
    return _activity(target, kind, text, day, follow_up, follow_up is not None, dates)


def _past_activity_subject(
    deal_list: list[Deal], people: list[Contact], rs: random.Random, today: date
) -> tuple[_Target, date, date]:
    """Who a past activity is about, and the first and last days it could have happened on."""
    if rs.random() < 0.75:
        deal = rs.choice(deal_list)
        end = deal.close_date if deal.stage in CLOSED else today
        return _deal_target(deal), deal.start, min(end, today)
    return _contact_target(rs.choice(people)), today - timedelta(days=360), today


def _done_follow_up(day: date, dates: _Dates) -> date | None:
    """A follow-up date a little after day, kept only when it's already passed: those are all done."""
    follow_up = day + timedelta(days=2 + dates.days(12))
    return follow_up if follow_up < dates.today else None


# ---------- Seeding ----------


class RefusedPostgres(RuntimeError):
    pass


POSTGRES_REFUSAL = (
    "npm run seed only resets the local SQLite file. DATABASE_URL points at Postgres, so nothing was changed."
)
RECORD_TABLES = (schema.organizations, schema.contacts, schema.deals, schema.stage_changes, schema.activities)


def fill(conn: Connection, size: str) -> None:
    """Add the sample data on an open connection, inside its transaction. It has
    no author (decision 9), so created_by, updated_by and changed_by stay empty."""
    local_now = clock.local_now()
    data = build(SIZES[size], local_now.date(), local_now.replace(tzinfo=None))
    stamp = clock.real_now()
    stamps = {"created_at": stamp, "updated_at": stamp}
    rows = {
        schema.organizations: [o.row() for o in data.organizations],
        schema.contacts: [c.row() for c in data.contacts],
        schema.deals: [d.row() for d in data.deals],
        schema.stage_changes: [c.row() for c in data.stage_changes],
        schema.activities: [a.row() for a in data.activities],
    }
    for table in RECORD_TABLES:
        if rows[table]:
            conn.execute(insert(table), [row | stamps for row in rows[table]])
    if conn.dialect.name == "postgresql":
        _move_id_sequences(conn)


def _move_id_sequences(conn: Connection) -> None:
    """The sample data sets its own ids, which leaves each Postgres id sequence
    at 1. Each moves past its table's largest id, so the next record added
    doesn't clash with a sample one."""
    for table in RECORD_TABLES:
        largest = select(func.max(table.c.id)).scalar_subquery()
        conn.execute(select(func.setval(func.pg_get_serial_sequence(table.name, "id"), largest)))


def seed(size: str = "sample", engine: Engine | None = None) -> None:
    """Replace all the data in a local SQLite file with fresh sample data: drop
    every table, build them again with the migrations and fill them, in one
    transaction. It refuses any other database, so it can't reach the team's."""
    engine = engine or db.get_engine()
    if engine.dialect.name != "sqlite":
        raise RefusedPostgres(POSTGRES_REFUSAL)
    with engine.begin() as conn:
        schema.metadata.drop_all(conn)
        Table(migrate.VERSION_TABLE, MetaData()).drop(conn, checkfirst=True)
        migrate.upgrade(conn)
        fill(conn, size)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        prog="python -m accountable.seed", description="Replace all the data in the local file with sample data."
    )
    parser.add_argument("--size", choices=sorted(SIZES), default="sample")
    parser.add_argument("--db", help="database file (default: ACCOUNTABLE_DB or data/accountable.db)")
    args = parser.parse_args(argv)
    if config.postgres_url() is not None:
        print(POSTGRES_REFUSAL, file=sys.stderr)
        raise SystemExit(1)
    path = Path(args.db) if args.db else config.db_path()
    if not path.is_absolute():
        path = config.REPO_ROOT / path
    seed(args.size, db.engine_for(path))
    print(f"Replaced all the data in {path} with the {args.size} data set.")


if __name__ == "__main__":
    main()
