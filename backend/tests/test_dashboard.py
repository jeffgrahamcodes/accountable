"""Each dashboard figure against a small hand-worked data set. Today is Thursday,
December 3, 2026, so the last 12 months run from January 1, 2026."""

from accountable.money import expected


def dash(client) -> dict:
    reply = client.get("/api/dashboard")
    assert reply.status_code == 200, reply.text
    return reply.json()


def closed(client, make, org_id, name, stage, close_date, value=10_000):
    return make.deal(org_id, name, stage=stage, close_date=close_date, value=value)


def test_expected_revenue_rounds_halves_up():
    assert expected(48_500, 25) == 12_125
    assert expected(1_001, 50) == 501  # 500.5 rounds up
    assert expected(1_003, 50) == 502  # 501.5 rounds up, where round() would give 502 too
    assert expected(1_005, 10) == 101  # 100.5 rounds up, where round() would give 100
    assert expected(999, 0) == 0
    assert expected(999, 100) == 999


def test_open_pipeline_value_count_and_expected_revenue(client, make):
    org = make.org()
    make.deal(org["id"], "A", value=1_005, stage="new")  # 100.5 -> 101
    make.deal(org["id"], "B", value=40_000, stage="proposal")  # 20,000
    make.deal(org["id"], "C", value=10_000, stage="negotiation", probability=80)  # 8,000
    closed(client, make, org["id"], "D", "won", "2026-12-01", 99_000)  # not open
    d = dash(client)
    assert d["open_pipeline"] == {"value": 51_005, "count": 3}
    assert d["expected_revenue"] == 101 + 20_000 + 8_000


def test_won_this_month_counts_only_this_months_wins(client, make):
    org = make.org()
    closed(client, make, org["id"], "A", "won", "2026-12-01", 20_000)
    closed(client, make, org["id"], "B", "won", "2026-12-03", 15_000)
    closed(client, make, org["id"], "C", "won", "2026-11-30", 50_000)
    closed(client, make, org["id"], "D", "lost", "2026-12-02", 70_000)
    assert dash(client)["won_this_month"] == {"value": 35_000, "count": 2}


def test_win_rate_over_the_last_12_months_leaves_out_a_deal_closed_12_months_ago(client, make):
    org = make.org()
    closed(client, make, org["id"], "A", "won", "2026-01-01")
    closed(client, make, org["id"], "B", "won", "2026-06-15")
    closed(client, make, org["id"], "C", "lost", "2026-09-01")
    closed(client, make, org["id"], "D", "won", "2025-12-31")  # 12 months ago: left out
    closed(client, make, org["id"], "E", "lost", "2025-12-15")  # left out
    make.deal(org["id"], "Open")  # not closed
    assert dash(client)["win_rate"] == {"won": 2, "closed": 3, "percent": 67}


def test_win_rate_with_nothing_closed(client, make):
    assert dash(client)["win_rate"] == {"won": 0, "closed": 0, "percent": None}


def test_revenue_and_counts_for_each_of_the_12_months_with_empty_months_as_zero(client, make):
    org = make.org()
    closed(client, make, org["id"], "A", "won", "2026-01-10", 10_000)
    closed(client, make, org["id"], "B", "won", "2026-01-20", 5_500)
    closed(client, make, org["id"], "C", "lost", "2026-01-25")
    closed(client, make, org["id"], "D", "won", "2026-12-02", 7_000)
    closed(client, make, org["id"], "E", "lost", "2026-06-30")
    closed(client, make, org["id"], "F", "won", "2025-12-31", 99_000)  # before the window
    months = dash(client)["months"]
    assert [m["month"] for m in months] == [f"2026-{m:02d}" for m in range(1, 13)]
    assert months[0] == {"month": "2026-01", "current": False, "revenue": 15_500, "won": 2, "lost": 1}
    assert months[5] == {"month": "2026-06", "current": False, "revenue": 0, "won": 0, "lost": 1}
    assert months[11] == {"month": "2026-12", "current": True, "revenue": 7_000, "won": 1, "lost": 0}
    assert all(m == {"month": m["month"], "current": False, "revenue": 0, "won": 0, "lost": 0} for m in months[1:5])


def test_the_funnel(client, make):
    org = make.org()
    # Open deals reach their current stage.
    make.deal(org["id"], "at new", value=1_000)
    make.deal(org["id"], "at proposal", value=2_000, stage="proposal")
    # A deal that skipped Qualified still counts as having passed it.
    skipped = make.deal(org["id"], "skipped", value=4_000)
    make.move(skipped["id"], "negotiation")
    # A won deal reaches Won.
    won = make.deal(org["id"], "won", value=8_000)
    make.move(won["id"], "qualified")
    make.move(won["id"], "won")
    # A lost deal counts up to the stage it was lost from.
    lost = make.deal(org["id"], "lost from qualified", value=16_000)
    make.move(lost["id"], "qualified")
    make.move(lost["id"], "lost")
    # A deal created straight into Lost counts at New.
    make.deal(org["id"], "straight to lost", value=32_000, stage="lost", close_date="2026-11-01")
    # Old closed deals are left out.
    make.deal(org["id"], "old win", value=64_000, stage="won", close_date="2025-11-01")
    make.deal(org["id"], "old loss", value=128_000, stage="lost", close_date="2025-11-01")

    funnel = {row["stage"]: (row["count"], row["value"]) for row in dash(client)["funnel"]}
    assert list(funnel) == ["new", "qualified", "proposal", "negotiation", "won"]
    assert funnel["new"] == (6, 1_000 + 2_000 + 4_000 + 8_000 + 16_000 + 32_000)
    assert funnel["qualified"] == (4, 2_000 + 4_000 + 8_000 + 16_000)
    assert funnel["proposal"] == (3, 2_000 + 4_000 + 8_000)
    assert funnel["negotiation"] == (2, 4_000 + 8_000)
    assert funnel["won"] == (1, 8_000)


def test_the_open_pipeline_by_stage(client, make):
    org = make.org()
    make.deal(org["id"], "A", value=10_000, stage="new")
    make.deal(org["id"], "B", value=20_000, stage="new")
    make.deal(org["id"], "C", value=1_001, stage="proposal")
    make.deal(org["id"], "D", value=40_000, stage="negotiation", probability=70)
    rows = {row["stage"]: row for row in dash(client)["open_by_stage"]}
    assert list(rows) == ["new", "qualified", "proposal", "negotiation"]
    assert rows["new"] == {"stage": "new", "count": 2, "value": 30_000, "expected": 3_000}
    assert rows["qualified"] == {"stage": "qualified", "count": 0, "value": 0, "expected": 0}
    assert rows["proposal"] == {"stage": "proposal", "count": 1, "value": 1_001, "expected": 501}
    assert rows["negotiation"] == {"stage": "negotiation", "count": 1, "value": 40_000, "expected": 28_000}


def test_follow_ups_are_grouped_oldest_first_with_done_ones_left_out(client, make):
    org = make.org()
    dana = make.contact("Dana Ruiz", org["id"])
    deal = make.deal(org["id"])
    a = make.activity(deal_id=deal["id"], description="Send pricing", follow_up_date="2026-11-30")
    b = make.activity(contact_id=dana["id"], description="Check in", follow_up_date="2026-11-20")
    make.activity(deal_id=deal["id"], description="Done already", follow_up_date="2026-11-25", done=True)
    c = make.activity(deal_id=deal["id"], description="Today's", follow_up_date="2026-12-03")
    d = make.activity(contact_id=dana["id"], description="Day 7", follow_up_date="2026-12-10")
    e = make.activity(deal_id=deal["id"], description="Day 2", follow_up_date="2026-12-05")
    make.activity(deal_id=deal["id"], description="Day 8", follow_up_date="2026-12-11")
    make.activity(deal_id=deal["id"], description="No follow-up")

    result = dash(client)
    groups = result["follow_ups"]
    assert [f["id"] for f in groups["overdue"]] == [b["id"], a["id"]]
    assert [f["id"] for f in groups["today"]] == [c["id"]]
    assert [f["id"] for f in groups["next"]] == [e["id"], d["id"]]
    assert groups["overdue"][0]["record"] == {"kind": "contact", "id": dana["id"], "name": "Dana Ruiz"}
    assert groups["overdue"][1]["record"]["kind"] == "deal"
    assert result["summary"] == {"overdue": 2, "due": 3}


def test_recent_activity_is_the_10_newest_entries_and_leaves_out_the_future(client, make):
    org = make.org()
    deal = make.deal(org["id"])
    logged = [
        make.activity(deal_id=deal["id"], description=f"Call {i}", occurred_at=f"2026-11-{10 + i:02d}T15:00:00Z")
        for i in range(12)
    ]
    make.activity(deal_id=deal["id"], description="Tomorrow's call", occurred_at="2026-12-04T15:00:00Z")
    make.move(deal["id"], "qualified")
    recent = dash(client)["recent"]
    assert len(recent) == 10
    assert recent[0]["kind"] == "stage_change"
    assert [e["id"] for e in recent[1:]] == [a["id"] for a in reversed(logged)][:9]
    assert all(e.get("description") != "Tomorrow's call" for e in recent)


def test_marking_a_deal_won_changes_won_this_month_and_the_win_rate(client, make):
    org = make.org()
    closed(client, make, org["id"], "Lost", "lost", "2026-10-01")
    deal = make.deal(org["id"], value=25_000, stage="negotiation")
    before = dash(client)
    assert before["won_this_month"] == {"value": 0, "count": 0}
    assert before["win_rate"]["percent"] == 0
    make.move(deal["id"], "won")
    after = dash(client)
    assert after["won_this_month"] == {"value": 25_000, "count": 1}
    assert after["win_rate"] == {"won": 1, "closed": 2, "percent": 50}


def test_adding_a_follow_up_changes_the_summary_counts(client, make):
    org = make.org()
    deal = make.deal(org["id"])
    assert dash(client)["summary"] == {"overdue": 0, "due": 0}
    make.activity(deal_id=deal["id"], follow_up_date="2026-12-01")
    make.activity(deal_id=deal["id"], follow_up_date="2026-12-04")
    assert dash(client)["summary"] == {"overdue": 1, "due": 1}
