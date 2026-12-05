"""The sample data's promises: exact counts, believable histories, nothing in the
future that should be in the past, no author, and the same data each time apart
from dates. The seed rebuilds a local file through the migrations, and never
touches Postgres."""

from collections import Counter
from datetime import date, datetime
from itertools import pairwise

import pytest
from accountable import clock, db, migrate
from accountable.schema import activities, contacts, deals, organizations, stage_changes
from accountable.seed import POSTGRES_REFUSAL, RefusedPostgres, main, seed
from sqlalchemy import Column, Integer, MetaData, String, Table, create_engine, insert, inspect, select


def rows(engine, table) -> list[dict]:
    with engine.connect() as conn:
        return [dict(r._mapping) for r in conn.execute(select(table).order_by(table.c.id))]


@pytest.fixture(scope="module")
def sample(tmp_path_factory):
    """One sample data set for the read-only checks, seeded at the tests' today."""
    mp = pytest.MonkeyPatch()
    mp.setenv("ACCOUNTABLE_TODAY", "2026-12-03T15:00:00")
    engine = db.engine_for(tmp_path_factory.mktemp("seed") / "sample.db")
    seed("sample", engine)
    data = {t.name: rows(engine, t) for t in (organizations, contacts, deals, activities, stage_changes)}
    engine.dispose()
    mp.undo()
    return data


TODAY = date(2026, 12, 3)


def test_the_exact_counts(sample):
    assert len(sample["organizations"]) == 60
    assert len({o["industry"] for o in sample["organizations"]}) == 10
    assert len(sample["contacts"]) == 180
    assert Counter(c["status"] for c in sample["contacts"]) == {"lead": 70, "qualified": 45, "customer": 65}
    assert sum(1 for c in sample["contacts"] if c["organization_id"] is None) == 6
    per_org = Counter(c["organization_id"] for c in sample["contacts"] if c["organization_id"])
    assert set(per_org.values()) <= {1, 2, 3, 4, 5} and len(per_org) == 60
    assert len(sample["deals"]) == 200
    assert Counter(d["stage"] for d in sample["deals"]) == {
        "won": 85,
        "lost": 45,
        "new": 20,
        "qualified": 18,
        "proposal": 17,
        "negotiation": 15,
    }
    open_stages = ("new", "qualified", "proposal", "negotiation")
    assert sum(1 for d in sample["deals"] if d["stage"] in open_stages and d["close_date"] < TODAY) == 6
    assert len(sample["activities"]) == 1200

    follow_ups = [a for a in sample["activities"] if a["follow_up_date"] and not a["done"]]
    assert sum(1 for a in follow_ups if a["follow_up_date"] < TODAY) == 8
    due = [a for a in follow_ups if TODAY <= a["follow_up_date"] <= date(2026, 12, 10)]
    assert len(due) == 12
    assert sum(1 for a in due if a["follow_up_date"] == TODAY) >= 2
    assert 10 <= sum(1 for a in follow_ups if a["follow_up_date"] > date(2026, 12, 10)) <= 20


def test_every_stage_has_deals_and_a_few_won_this_month(sample):
    assert {d["stage"] for d in sample["deals"]} == {"new", "qualified", "proposal", "negotiation", "won", "lost"}
    this_month = [d for d in sample["deals"] if d["stage"] == "won" and d["close_date"] >= date(2026, 12, 1)]
    assert 1 <= len(this_month) <= 5


def test_customers_work_at_organizations_with_won_deals(sample):
    won_orgs = {d["organization_id"] for d in sample["deals"] if d["stage"] == "won"}
    assert all(c["organization_id"] in won_orgs for c in sample["contacts"] if c["status"] == "customer")


def test_values_run_from_5000_to_150000_in_steps_of_500(sample):
    values = [d["value"] for d in sample["deals"]]
    assert all(5_000 <= v <= 150_000 and v % 500 == 0 for v in values)
    implementation = [d["value"] for d in sample["deals"] if d["name"].endswith(": implementation")]
    assert sum(1 for v in implementation if v < 40_000) > len(implementation) * 0.7


def test_websites_and_emails_use_the_example_domain(sample):
    assert all(
        o["website"].startswith("https://") and o["website"].endswith(".example") for o in sample["organizations"]
    )
    assert all(c["email"].endswith(".example") for c in sample["contacts"])


def test_stage_histories_end_at_each_deals_stage(sample):
    history: dict[int, list[dict]] = {}
    for change in sorted(sample["stage_changes"], key=lambda c: c["changed_at"]):
        history.setdefault(change["deal_id"], []).append(change)
    skipped = 0
    lost_from = set()
    for deal in sample["deals"]:
        moves = history.get(deal["id"], [])
        if deal["stage"] == "new":
            assert moves == []
            continue
        assert moves, deal["name"]
        assert moves[0]["from_stage"] == "new"
        assert moves[-1]["to_stage"] == deal["stage"]
        for before, after in pairwise(moves):
            assert before["to_stage"] == after["from_stage"]
        if deal["stage"] in ("won", "lost"):
            assert clock.to_local_date(moves[-1]["changed_at"]) == deal["close_date"]
        if deal["stage"] == "lost":
            lost_from.add(moves[-1]["from_stage"])
        order = ["new", "qualified", "proposal", "negotiation", "won"]
        path = [moves[0]["from_stage"]] + [m["to_stage"] for m in moves if m["to_stage"] != "lost"]
        if any(order.index(b) - order.index(a) > 1 for a, b in pairwise(path)):
            skipped += 1
    assert skipped >= 3
    assert len(lost_from) >= 3


def test_every_main_contact_belongs_to_the_deals_organization(sample):
    org_of = {c["id"]: c["organization_id"] for c in sample["contacts"]}
    with_contact = [d for d in sample["deals"] if d["contact_id"] is not None]
    assert len(with_contact) > len(sample["deals"]) * 0.75
    assert all(org_of[d["contact_id"]] == d["organization_id"] for d in with_contact)


def test_nothing_in_the_past_is_dated_after_now(sample):
    now_utc = clock.to_utc(datetime(2026, 12, 3, 15, 0))
    assert all(a["occurred_at"] <= now_utc for a in sample["activities"])
    assert all(c["changed_at"] <= now_utc for c in sample["stage_changes"])
    assert all(d["close_date"] <= TODAY for d in sample["deals"] if d["stage"] in ("won", "lost"))
    assert all(a["follow_up_date"] < TODAY for a in sample["activities"] if a["done"])
    # The most recent activities are from today and the days just before.
    newest = sorted(sample["activities"], key=lambda a: a["occurred_at"])[-10:]
    assert all((TODAY - clock.to_local_date(a["occurred_at"])).days <= 3 for a in newest)


def test_won_and_lost_columns_are_ordered_newest_close_date_first(sample):
    for stage in ("won", "lost"):
        column = sorted((d for d in sample["deals"] if d["stage"] == stage), key=lambda d: d["position"])
        assert [d["position"] for d in column] == list(range(len(column)))
        dates = [d["close_date"] for d in column]
        assert dates == sorted(dates, reverse=True)
    for stage in ("new", "qualified", "proposal", "negotiation"):
        column = sorted((d for d in sample["deals"] if d["stage"] == stage), key=lambda d: d["position"])
        assert [d["close_date"] for d in column] == sorted(d["close_date"] for d in column)


def test_seeding_with_different_todays_gives_the_same_names_and_values_with_shifted_dates(tmp_path, monkeypatch):
    def seeded(name: str, today: str) -> dict:
        monkeypatch.setenv("ACCOUNTABLE_TODAY", today)
        engine = db.engine_for(tmp_path / name)
        seed("sample", engine)
        return {t.name: rows(engine, t) for t in (organizations, contacts, deals, activities)}

    a = seeded("a.db", "2026-12-03T15:00:00")
    b = seeded("b.db", "2027-03-16T09:30:00")
    assert [o["name"] for o in a["organizations"]] == [o["name"] for o in b["organizations"]]
    assert [(c["name"], c["email"], c["status"]) for c in a["contacts"]] == [
        (c["name"], c["email"], c["status"]) for c in b["contacts"]
    ]
    assert [(d["name"], d["value"], d["stage"]) for d in a["deals"]] == [
        (d["name"], d["value"], d["stage"]) for d in b["deals"]
    ]
    assert Counter(x["description"] for x in a["activities"]) == Counter(x["description"] for x in b["activities"])
    # Dates are offsets from today: the open deals' close dates move with it.
    shift = date(2027, 3, 16) - date(2026, 12, 3)
    open_a = sorted(
        d["close_date"] for d in a["deals"] if d["stage"] in ("new", "qualified", "proposal", "negotiation")
    )
    open_b = sorted(
        d["close_date"] for d in b["deals"] if d["stage"] in ("new", "qualified", "proposal", "negotiation")
    )
    assert [d + shift for d in open_a] == open_b


def test_full_gives_500_2000_1000_and_10000(tmp_path):
    engine = db.engine_for(tmp_path / "full.db")
    seed("full", engine)
    with engine.connect() as conn:
        counts = [len(conn.execute(select(t.c.id)).all()) for t in (organizations, contacts, deals, activities)]
        names = list(conn.scalars(select(organizations.c.name)))
    assert counts == [500, 2000, 1000, 10_000]
    assert len({n.lower() for n in names}) == 500


def test_seeding_replaces_all_the_data(client, make, engine):
    make.org("Someone's own organization")
    seed("sample", engine)
    names = [o["name"] for o in client.get("/api/organizations").json()]
    assert "Someone's own organization" not in names
    assert len(names) == 60


def test_seeding_over_a_database_made_with_an_older_schema_rebuilds_its_tables(tmp_path):
    path = tmp_path / "old.db"
    old = MetaData()
    Table("organizations", old, Column("id", Integer, primary_key=True), Column("name", String))
    Table("deals", old, Column("id", Integer, primary_key=True), Column("title", String))
    engine = db.engine_for(path)
    old.create_all(engine)
    with engine.begin() as conn:
        conn.execute(insert(old.tables["organizations"]).values(name="Old"))
    seed("sample", engine)
    columns = {c["name"] for c in inspect(engine).get_columns("deals")}
    assert {"stage", "value", "probability", "close_date", "position"} <= columns
    assert "notes" in {c["name"] for c in inspect(engine).get_columns("organizations")}


def test_the_sample_data_has_no_author(sample):
    for table in ("organizations", "contacts", "deals", "activities"):
        assert all(row["created_by"] is None and row["updated_by"] is None for row in sample[table]), table
    assert all(change["changed_by"] is None for change in sample["stage_changes"])


def test_seeding_rebuilds_the_tables_through_the_migrations(tmp_path):
    engine = db.engine_for(tmp_path / "seeded.db")
    seed("sample", engine)
    seed("sample", engine)
    with engine.connect() as conn:
        assert conn.exec_driver_sql(f"SELECT version_num FROM {migrate.VERSION_TABLE}").scalars().all() == ["0001"]
    assert "people" in inspect(engine).get_table_names()


def test_npm_run_seed_stops_when_database_url_points_at_postgres(tmp_path, monkeypatch, capsys):
    path = tmp_path / "local.db"
    seed("sample", db.engine_for(path))
    before = path.read_bytes()
    monkeypatch.setenv("DATABASE_URL", "postgresql://team:secret@db.example:5432/postgres")
    with pytest.raises(SystemExit) as stopped:
        main(["--db", str(path)])
    assert stopped.value.code == 1
    assert capsys.readouterr().err.strip() == POSTGRES_REFUSAL
    assert POSTGRES_REFUSAL == (
        "npm run seed only resets the local SQLite file. DATABASE_URL points at Postgres, so nothing was changed."
    )
    assert path.read_bytes() == before


def test_seed_refuses_a_postgres_engine_without_connecting():
    connections = []
    engine = create_engine("postgresql+psycopg://", creator=lambda: connections.append("tried"))
    with pytest.raises(RefusedPostgres):
        seed("sample", engine)
    assert connections == []
