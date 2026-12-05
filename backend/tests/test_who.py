"""Who added and last changed each record and activity, and who moved each deal
(decision 9). Priya Shah adds things through `client` and `make`; Tom Becker and
Jo, who has no display name, change them with their own tokens."""

import pytest
import tokens
from accountable.schema import activities, contacts, deals
from accountable.seed import seed
from sqlalchemy import select

TOM = tokens.headers(tokens.TOM)
JO = tokens.headers(tokens.JO)


def who(reply) -> tuple:
    body = reply.json() if hasattr(reply, "json") else reply
    return (body["added_by"], body["changed_by"])


def updated_by(engine, table, record_id: int) -> str | None:
    with engine.connect() as conn:
        return conn.scalar(select(table.c.updated_by).where(table.c.id == record_id))


@pytest.mark.parametrize(
    ("path", "change"),
    [
        ("organizations", {"notes": "Renewal in March"}),
        ("contacts", {"phone": "555-0100"}),
        ("deals", {"value": 9_000}),
    ],
)
def test_who_added_and_last_changed_each_record(client, make, path, change):
    org = make.org("Harbor Point")
    added = {"organizations": org, "contacts": make.contact("Dana Ruiz", org["id"]), "deals": make.deal(org["id"])}[
        path
    ]
    assert who(added) == ("Priya Shah", None)
    assert who(client.get(f"/api/{path}/{added['id']}")) == ("Priya Shah", None)

    changed = client.patch(f"/api/{path}/{added['id']}", json=change, headers=TOM)
    assert who(changed) == ("Priya Shah", "Tom Becker")
    assert who(client.get(f"/api/{path}/{added['id']}")) == ("Priya Shah", "Tom Becker")


def test_names_are_the_email_for_someone_with_no_display_name(client):
    org = client.post("/api/organizations", json={"name": "Fernwood Dental"}, headers=JO).json()
    assert who(org) == ("jo@accountable.example", None)


def test_who_logged_and_last_changed_an_activity(client, make, engine):
    org = make.org()
    deal = make.deal(org["id"])
    logged = make.activity(deal_id=deal["id"], follow_up_date="2026-12-08")
    entry = client.get(f"/api/deals/{deal['id']}/timeline").json()[0]
    assert (entry["kind"], entry["by"]) == ("activity", "Priya Shah")
    assert updated_by(engine, activities, logged["id"]) is None

    client.patch(f"/api/activities/{logged['id']}", json={"done": True}, headers=TOM)
    assert updated_by(engine, activities, logged["id"]) == tokens.TOM.id
    client.patch(f"/api/activities/{logged['id']}", json={"done": False}, headers=JO)
    assert updated_by(engine, activities, logged["id"]) == tokens.JO.id
    # Editing an activity never changes who logged it.
    assert client.get(f"/api/deals/{deal['id']}/timeline").json()[0]["by"] == "Priya Shah"


def stage_entries(client, deal_id: int) -> list[tuple]:
    timeline = client.get(f"/api/deals/{deal_id}/timeline").json()
    return [(e["from_stage"], e["to_stage"], e["by"]) for e in timeline if e["kind"] == "stage_change"]


def test_who_moved_a_deal_by_dragging_its_card(client, make):
    deal = make.deal(make.org()["id"])
    moved = client.post(f"/api/deals/{deal['id']}/move", json={"stage": "proposal"}, headers=TOM)
    assert who(moved) == ("Priya Shah", "Tom Becker")
    assert stage_entries(client, deal["id"]) == [("new", "proposal", "Tom Becker")]


def test_who_moved_a_deal_in_its_form(client, make):
    deal = make.deal(make.org()["id"])
    changed = client.patch(f"/api/deals/{deal['id']}", json={"stage": "won"}, headers=JO)
    assert who(changed) == ("Priya Shah", "jo@accountable.example")
    assert stage_entries(client, deal["id"]) == [("new", "won", "jo@accountable.example")]


def test_moving_a_card_within_its_column_is_a_change_to_its_deal(client, make):
    org = make.org()
    lower = make.deal(org["id"], "Harbor Point: implementation")
    upper = make.deal(org["id"], "Harbor Point: annual subscription")
    moved = client.post(f"/api/deals/{lower['id']}/move", json={"stage": "new", "before_id": upper["id"]}, headers=TOM)
    assert who(moved) == ("Priya Shah", "Tom Becker")
    assert stage_entries(client, lower["id"]) == []


def test_renumbering_the_other_cards_changes_nobodys_updated_by(client, make, engine):
    org = make.org()
    first = make.deal(org["id"], "Harbor Point: annual subscription")
    second = make.deal(org["id"], "Harbor Point: implementation")
    mover = make.deal(org["id"], "Harbor Point: seat expansion", stage="qualified")
    client.post(f"/api/deals/{mover['id']}/move", json={"stage": "new", "before_id": second["id"]}, headers=TOM)
    assert updated_by(engine, deals, first["id"]) is None
    assert updated_by(engine, deals, second["id"]) is None
    assert who(client.get(f"/api/deals/{first['id']}")) == ("Priya Shah", None)


def test_unlinking_contacts_from_a_deleted_organization_changes_nobodys_updated_by(client, make, engine):
    org = make.org()
    contact = make.contact("Dana Ruiz", org["id"])
    assert client.delete(f"/api/organizations/{org['id']}", headers=TOM).status_code == 204
    assert client.get(f"/api/contacts/{contact['id']}").json()["organization_id"] is None
    assert updated_by(engine, contacts, contact["id"]) is None


def test_clearing_a_deleted_main_contact_changes_nobodys_updated_by(client, make, engine):
    org = make.org()
    contact = make.contact("Dana Ruiz", org["id"])
    deal = make.deal(org["id"], contact_id=contact["id"])
    assert client.delete(f"/api/contacts/{contact['id']}", headers=TOM).status_code == 204
    assert client.get(f"/api/deals/{deal['id']}").json()["contact_id"] is None
    assert updated_by(engine, deals, deal["id"]) is None


def test_the_sample_data_has_no_names(client, engine):
    seed("sample", engine)
    for path in ("organizations", "contacts", "deals"):
        assert who(client.get(f"/api/{path}/1")) == (None, None)
    assert {e["by"] for e in client.get("/api/organizations/1/timeline").json()} == {None}
    assert {e["by"] for e in client.get("/api/dashboard").json()["recent"]} == {None}


def test_recent_activity_names_who_logged_or_moved(client, make):
    deal = make.deal(make.org()["id"])
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "qualified"}, headers=TOM)
    make.activity(deal_id=deal["id"])
    recent = client.get("/api/dashboard").json()["recent"]
    assert {(e["kind"], e["by"]) for e in recent} == {("activity", "Priya Shah"), ("stage_change", "Tom Becker")}


def test_a_change_after_the_seed_rebuilt_the_tables_still_records_its_person(client, make, engine):
    make.org("Before the seed")  # Priya's row is now remembered for this database
    seed("sample", engine)  # which drops it
    org = client.post("/api/organizations", json={"name": "After the seed"}).json()
    assert who(org) == ("Priya Shah", None)
