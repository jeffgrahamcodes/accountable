"""Deal, contact and organization timelines: newest first, each entry once, naming its record."""


def keys(entries) -> list[str]:
    return [e["key"] for e in entries]


def test_a_deals_timeline_has_its_activities_and_stage_changes_newest_first(client, make):
    org = make.org()
    deal = make.deal(org["id"])
    older = make.activity(deal_id=deal["id"], occurred_at="2026-11-28T14:00:00Z")
    newer = make.activity(deal_id=deal["id"], occurred_at="2026-12-02T14:00:00Z")
    make.move(deal["id"], "qualified")  # at now, 2026-12-03 15:00 local
    entries = client.get(f"/api/deals/{deal['id']}/timeline").json()
    assert [e["kind"] for e in entries] == ["stage_change", "activity", "activity"]
    assert keys(entries)[1:] == [f"activity-{newer['id']}", f"activity-{older['id']}"]


def test_entries_at_the_same_instant_are_ordered_by_when_they_were_saved(client, make):
    org = make.org()
    deal = make.deal(org["id"])
    now = client.get("/api/meta").json()["now"]
    make.move(deal["id"], "qualified")
    logged = make.activity(deal_id=deal["id"], occurred_at=now)
    make.move(deal["id"], "proposal")
    entries = client.get(f"/api/deals/{deal['id']}/timeline").json()
    assert {e["at"] for e in entries} == {now}
    assert [e.get("to_stage") or e["key"] for e in entries] == ["proposal", f"activity-{logged['id']}", "qualified"]


def test_a_contacts_timeline_adds_the_whole_history_of_their_deals(client, make):
    org = make.org()
    dana = make.contact("Dana Ruiz", org["id"])
    priya = make.contact("Priya Raman", org["id"])
    deal = make.deal(org["id"])
    other = make.deal(org["id"], "Someone else's deal", contact_id=priya["id"])
    own = make.activity(contact_id=dana["id"], occurred_at="2026-11-30T10:00:00Z")
    early = make.activity(deal_id=deal["id"], occurred_at="2026-11-01T10:00:00Z")
    make.move(deal["id"], "qualified")
    make.activity(deal_id=other["id"])
    make.activity(contact_id=priya["id"])

    # Dana becomes the main contact later: the timeline follows today's links,
    # so it shows the deal's whole history, including what happened before.
    client.patch(f"/api/deals/{deal['id']}", json={"contact_id": dana["id"]})
    entries = client.get(f"/api/contacts/{dana['id']}/timeline").json()
    assert [e["kind"] for e in entries] == ["stage_change", "activity", "activity"]
    assert keys(entries)[1:] == [f"activity-{own['id']}", f"activity-{early['id']}"]


def test_an_organizations_timeline_has_each_entry_once(client, make):
    org = make.org()
    elsewhere = make.org("Fernwood Dental")
    dana = make.contact("Dana Ruiz", org["id"])
    deal = make.deal(org["id"], contact_id=dana["id"])  # main contact is one of its contacts
    a1 = make.activity(contact_id=dana["id"], occurred_at="2026-11-29T10:00:00Z")
    a2 = make.activity(deal_id=deal["id"], occurred_at="2026-11-30T10:00:00Z")
    make.move(deal["id"], "proposal")
    make.activity(contact_id=make.contact("Sam Kerr", elsewhere["id"])["id"])
    entries = client.get(f"/api/organizations/{org['id']}/timeline").json()
    assert len(entries) == 3
    assert len(set(keys(entries))) == 3
    assert keys(entries)[1:] == [f"activity-{a2['id']}", f"activity-{a1['id']}"]


def test_each_entry_names_the_record_its_on(client, make):
    org = make.org()
    dana = make.contact("Dana Ruiz", org["id"])
    deal = make.deal(org["id"], "Harbor Point: annual subscription", contact_id=dana["id"])
    make.activity(contact_id=dana["id"], occurred_at="2026-11-29T10:00:00Z")
    make.activity(deal_id=deal["id"], occurred_at="2026-11-30T10:00:00Z")
    make.move(deal["id"], "qualified")
    entries = client.get(f"/api/organizations/{org['id']}/timeline").json()
    assert [e["record"] for e in entries] == [
        {"kind": "deal", "id": deal["id"], "name": "Harbor Point: annual subscription"},
        {"kind": "deal", "id": deal["id"], "name": "Harbor Point: annual subscription"},
        {"kind": "contact", "id": dana["id"], "name": "Dana Ruiz"},
    ]
