"""Logging, editing, marking done and deleting activities, and the follow-up windows."""

import pytest


def test_logging_an_activity_on_a_contact_and_on_a_deal(client, make):
    org = make.org()
    dana = make.contact("Dana Ruiz", org["id"])
    deal = make.deal(org["id"])
    on_contact = make.activity(contact_id=dana["id"], type="note", description="Budget approved for Q1")
    on_deal = make.activity(deal_id=deal["id"], type="email", follow_up_date="2026-12-08")
    assert (on_contact["contact_id"], on_contact["deal_id"], on_contact["type"]) == (dana["id"], None, "note")
    assert (on_deal["deal_id"], on_deal["follow_up_date"], on_deal["done"]) == (deal["id"], "2026-12-08", False)
    assert on_deal["occurred_at"] == "2026-12-02T10:00:00Z"


def test_a_time_without_a_zone_is_taken_as_local_time(client, make):
    org = make.org()
    deal = make.deal(org["id"])
    local = make.activity(deal_id=deal["id"], occurred_at="2026-12-03T15:00:00")
    assert local["occurred_at"] == client.get("/api/meta").json()["now"]


def test_editing_an_activity_except_the_record_its_on(client, make):
    org = make.org()
    dana = make.contact("Dana Ruiz", org["id"])
    deal = make.deal(org["id"])
    activity = make.activity(contact_id=dana["id"])
    reply = client.patch(
        f"/api/activities/{activity['id']}",
        json={
            "type": "email",
            "description": "Sent the order form",
            "occurred_at": "2026-12-01T09:30:00Z",
            "follow_up_date": "2026-12-10",
            "contact_id": None,
            "deal_id": deal["id"],
        },
    )
    assert reply.status_code == 200
    edited = reply.json()
    assert (edited["type"], edited["description"]) == ("email", "Sent the order form")
    assert (edited["occurred_at"], edited["follow_up_date"]) == ("2026-12-01T09:30:00Z", "2026-12-10")
    assert (edited["contact_id"], edited["deal_id"]) == (dana["id"], None)
    # A follow-up date can be taken off again.
    assert (
        client.patch(f"/api/activities/{activity['id']}", json={"follow_up_date": None}).json()["follow_up_date"]
        is None
    )
    # An empty description is refused.
    assert client.patch(f"/api/activities/{activity['id']}", json={"description": " "}).status_code == 422


def test_marking_done_and_not_done(client, make):
    org = make.org()
    deal = make.deal(org["id"])
    activity = make.activity(deal_id=deal["id"], follow_up_date="2026-12-01")
    assert activity["follow_up_state"] == "overdue"
    done = client.patch(f"/api/activities/{activity['id']}", json={"done": True}).json()
    assert (done["done"], done["follow_up_state"]) == (True, "done")
    undone = client.patch(f"/api/activities/{activity['id']}", json={"done": False}).json()
    assert (undone["done"], undone["follow_up_state"]) == (False, "overdue")


@pytest.mark.parametrize(
    ("follow_up_date", "state"),
    [
        ("2026-11-20", "overdue"),
        ("2026-12-02", "overdue"),
        ("2026-12-03", "due"),  # today
        ("2026-12-10", "due"),  # today plus 7, the last day of the window
        ("2026-12-11", "later"),  # day 8
        (None, None),
    ],
)
def test_follow_up_windows(client, make, follow_up_date, state):
    org = make.org()
    deal = make.deal(org["id"])
    assert make.activity(deal_id=deal["id"], follow_up_date=follow_up_date)["follow_up_state"] == state


def test_done_follow_ups_are_neither_overdue_nor_due(client, make):
    org = make.org()
    deal = make.deal(org["id"])
    for day in ("2026-11-20", "2026-12-03", "2026-12-20"):
        assert make.activity(deal_id=deal["id"], follow_up_date=day, done=True)["follow_up_state"] == "done"
