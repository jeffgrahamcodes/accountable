"""The stage rules, from a move on the board and from the deal's form."""

from datetime import date


def timeline(client, deal_id):
    return client.get(f"/api/deals/{deal_id}/timeline").json()


def test_a_move_takes_the_new_stages_usual_probability(client, make):
    org = make.org()
    deal = make.deal(org["id"])
    for stage, probability in [("qualified", 25), ("proposal", 50), ("negotiation", 75), ("new", 10)]:
        assert make.move(deal["id"], stage)["probability"] == probability


def test_a_hand_set_probability_stays_until_the_stage_changes(client, make):
    org = make.org()
    deal = make.deal(org["id"], stage="proposal")
    assert client.patch(f"/api/deals/{deal['id']}", json={"probability": 65}).json()["probability"] == 65
    assert client.patch(f"/api/deals/{deal['id']}", json={"name": "Renamed"}).json()["probability"] == 65
    assert client.get(f"/api/deals/{deal['id']}").json()["probability"] == 65
    assert make.move(deal["id"], "negotiation")["probability"] == 75


def test_a_deal_created_with_its_own_probability_keeps_it(client, make):
    org = make.org()
    assert make.deal(org["id"], stage="qualified", probability=30)["probability"] == 30


def test_won_gives_100_and_today_and_lost_gives_0_and_today(client, make):
    org = make.org()
    won = make.move(make.deal(org["id"], "A", close_date="2027-02-01")["id"], "won")
    lost = make.move(make.deal(org["id"], "B", close_date="2027-02-01")["id"], "lost")
    assert (won["probability"], won["close_date"]) == (100, "2026-12-03")
    assert (lost["probability"], lost["close_date"]) == (0, "2026-12-03")


def test_a_closed_deal_moved_back_to_an_open_stage_keeps_its_close_date_and_shows_as_late(client, make):
    org = make.org()
    deal = make.deal(org["id"], stage="won", close_date="2026-11-20")
    back = make.move(deal["id"], "negotiation")
    assert back["probability"] == 75
    assert back["close_date"] == "2026-11-20"
    assert back["late"] is True


def test_the_forms_stage_change_uses_its_probability_for_an_open_stage(client, make):
    org = make.org()
    deal = make.deal(org["id"])
    reply = client.patch(f"/api/deals/{deal['id']}", json={"stage": "proposal", "probability": 60}).json()
    assert (reply["stage"], reply["probability"]) == ("proposal", 60)
    # Without a probability, the stage's usual one.
    reply = client.patch(f"/api/deals/{deal['id']}", json={"stage": "negotiation"}).json()
    assert reply["probability"] == 75


def test_the_forms_stage_change_ignores_its_probability_for_won_or_lost(client, make):
    org = make.org()
    deal = make.deal(org["id"], close_date="2027-01-15")
    won = client.patch(f"/api/deals/{deal['id']}", json={"stage": "won", "probability": 40}).json()
    assert (won["probability"], won["close_date"]) == (100, "2026-12-03")
    other = make.deal(org["id"], "Other")
    lost = client.patch(f"/api/deals/{other['id']}", json={"stage": "lost", "probability": 40}).json()
    assert (lost["probability"], lost["close_date"]) == (0, "2026-12-03")
    # A won deal's probability can't be set by hand.
    assert client.patch(f"/api/deals/{deal['id']}", json={"probability": 50}).json()["probability"] == 100


def test_the_form_can_record_a_win_with_an_earlier_close_date(client, make):
    org = make.org()
    deal = make.deal(org["id"], close_date="2027-01-15")
    won = client.patch(f"/api/deals/{deal['id']}", json={"stage": "won", "close_date": "2026-11-27"}).json()
    assert won["close_date"] == "2026-11-27"


def test_the_form_can_record_a_win_on_the_saved_close_date(client, make):
    # A deal that really closed on its expected date, recorded a few days later.
    org = make.org()
    deal = make.deal(org["id"], close_date="2026-11-28")
    won = client.patch(f"/api/deals/{deal['id']}", json={"stage": "won", "close_date": "2026-11-28"}).json()
    assert (won["stage"], won["close_date"]) == ("won", "2026-11-28")


def test_a_move_adds_one_entry_at_now_and_moving_within_a_column_adds_none(client, make):
    org = make.org()
    a = make.deal(org["id"], "A")
    b = make.deal(org["id"], "B")
    make.move(a["id"], "proposal")
    entries = timeline(client, a["id"])
    assert len(entries) == 1
    assert entries[0]["kind"] == "stage_change"
    assert (entries[0]["from_stage"], entries[0]["to_stage"]) == ("new", "proposal")
    assert entries[0]["at"] == client.get("/api/meta").json()["now"]

    make.move(b["id"], "new", None)  # within its own column
    assert timeline(client, b["id"]) == []


def test_the_forms_stage_change_adds_an_entry(client, make):
    org = make.org()
    deal = make.deal(org["id"])
    client.patch(f"/api/deals/{deal['id']}", json={"stage": "qualified"})
    entries = timeline(client, deal["id"])
    assert [(e["from_stage"], e["to_stage"]) for e in entries] == [("new", "qualified")]
    # Saving the form without changing the stage adds none.
    client.patch(f"/api/deals/{deal['id']}", json={"stage": "qualified", "name": "Renamed"})
    assert len(timeline(client, deal["id"])) == 1


def test_creating_a_deal_adds_no_entry_and_one_created_at_won_gets_100_and_today(client, make):
    org = make.org()
    deal = make.deal(org["id"], stage="won", close_date=None)
    assert (deal["probability"], deal["close_date"]) == (100, "2026-12-03")
    assert timeline(client, deal["id"]) == []
    lost = make.deal(org["id"], "Lost one", stage="lost", close_date=None)
    assert (lost["probability"], lost["close_date"]) == (0, "2026-12-03")
    # A date given when creating a closed deal is kept.
    earlier = make.deal(org["id"], "Earlier", stage="won", close_date="2026-11-02")
    assert earlier["close_date"] == "2026-11-02"


def test_the_close_date_of_a_closed_deal_can_be_changed_afterwards(client, make):
    org = make.org()
    deal = make.move(make.deal(org["id"])["id"], "won")
    assert deal["close_date"] == date(2026, 12, 3).isoformat()
    changed = client.patch(f"/api/deals/{deal['id']}", json={"close_date": "2026-11-26"}).json()
    assert (changed["stage"], changed["close_date"], changed["probability"]) == ("won", "2026-11-26", 100)
