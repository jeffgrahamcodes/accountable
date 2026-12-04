"""Places in columns: dropped before a card, or at the bottom, with no gaps."""

from sqlalchemy import select

from accountable.schema import deals


def column(engine, stage) -> list[tuple[str, int]]:
    with engine.connect() as conn:
        rows = conn.execute(
            select(deals.c.name, deals.c.position).where(deals.c.stage == stage).order_by(deals.c.position)
        )
        return [(r.name, r.position) for r in rows]


def names(engine, stage) -> list[str]:
    return [name for name, _ in column(engine, stage)]


def board_names(client, stage) -> list[str]:
    return [d["name"] for d in client.get("/api/pipeline").json()["columns"][stage]]


def setup_columns(make):
    org = make.org()
    ids = {}
    # New deals go to the top, so create them bottom first.
    for name in ("N3", "N2", "N1"):
        ids[name] = make.deal(org["id"], name)["id"]
    for name in ("P3", "P2", "P1"):
        ids[name] = make.deal(org["id"], name, stage="proposal")["id"]
    return ids


def test_dropping_before_a_card_puts_the_deal_just_above_it(client, make, engine):
    ids = setup_columns(make)
    make.move(ids["N1"], "proposal", ids["P2"])
    assert names(engine, "proposal") == ["P1", "N1", "P2", "P3"]
    assert names(engine, "new") == ["N2", "N3"]
    assert board_names(client, "proposal") == ["P1", "N1", "P2", "P3"]


def test_no_card_means_the_bottom(client, make, engine):
    ids = setup_columns(make)
    make.move(ids["N2"], "proposal", None)
    assert names(engine, "proposal") == ["P1", "P2", "P3", "N2"]


def test_moving_up_and_down_within_its_own_column(client, make, engine):
    ids = setup_columns(make)
    make.move(ids["N3"], "new", ids["N1"])
    assert names(engine, "new") == ["N3", "N1", "N2"]
    make.move(ids["N3"], "new", None)
    assert names(engine, "new") == ["N1", "N2", "N3"]
    make.move(ids["N1"], "new", ids["N3"])
    assert names(engine, "new") == ["N2", "N1", "N3"]


def test_both_columns_are_renumbered_with_no_gaps(client, make, engine):
    ids = setup_columns(make)
    make.move(ids["N2"], "proposal", ids["P1"])
    assert column(engine, "new") == [("N1", 0), ("N3", 1)]
    assert column(engine, "proposal") == [("N2", 0), ("P1", 1), ("P2", 2), ("P3", 3)]


def test_dropping_in_won_above_a_recent_card_works_when_older_won_deals_are_hidden(client, make, engine):
    org = make.org()
    old = make.deal(org["id"], "Old win", stage="won", close_date="2026-08-01")
    recent = make.deal(org["id"], "Recent win", stage="won", close_date="2026-11-30")
    assert names(engine, "won") == ["Recent win", "Old win"]
    # Move the old one to the top so it sits between hidden and shown cards.
    make.move(old["id"], "won", recent["id"])
    assert board_names(client, "won") == ["Recent win"]  # the old one is hidden from the board

    deal = make.deal(org["id"], "Harbor Point: renewal", stage="negotiation")
    make.move(deal["id"], "won", recent["id"])
    assert names(engine, "won") == ["Old win", "Harbor Point: renewal", "Recent win"]
    assert board_names(client, "won") == ["Harbor Point: renewal", "Recent win"]


def test_a_new_deal_and_a_deal_whose_stage_changes_in_the_form_go_to_the_top(client, make, engine):
    ids = setup_columns(make)
    assert names(engine, "new") == ["N1", "N2", "N3"]
    client.patch(f"/api/deals/{ids['N3']}", json={"stage": "proposal"})
    assert names(engine, "proposal") == ["N3", "P1", "P2", "P3"]
    assert column(engine, "new") == [("N1", 0), ("N2", 1)]


def test_dropping_before_a_card_that_has_left_the_column_is_refused(client, make):
    ids = setup_columns(make)
    reply = client.post(f"/api/deals/{ids['N1']}/move", json={"stage": "proposal", "before_id": ids["N2"]})
    assert reply.status_code == 409
    assert "Refresh the board" in reply.json()["message"]
