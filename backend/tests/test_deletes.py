"""The delete rules, each in one transaction, with no row left pointing at a deleted record."""

from sqlalchemy import select

from accountable.schema import activities, contacts, deals, organizations, stage_changes


def orphans(engine) -> list[str]:
    """Every link that points at a record that doesn't exist."""
    found = []
    with engine.connect() as conn:
        org_ids = set(conn.scalars(select(organizations.c.id)))
        contact_ids = set(conn.scalars(select(contacts.c.id)))
        deal_ids = set(conn.scalars(select(deals.c.id)))
        for row in conn.execute(select(contacts.c.id, contacts.c.organization_id)):
            if row.organization_id is not None and row.organization_id not in org_ids:
                found.append(f"contact {row.id} -> organization {row.organization_id}")
        for row in conn.execute(select(deals.c.id, deals.c.organization_id, deals.c.contact_id)):
            if row.organization_id not in org_ids:
                found.append(f"deal {row.id} -> organization {row.organization_id}")
            if row.contact_id is not None and row.contact_id not in contact_ids:
                found.append(f"deal {row.id} -> contact {row.contact_id}")
        for row in conn.execute(select(activities.c.id, activities.c.contact_id, activities.c.deal_id)):
            if row.contact_id is not None and row.contact_id not in contact_ids:
                found.append(f"activity {row.id} -> contact {row.contact_id}")
            if row.deal_id is not None and row.deal_id not in deal_ids:
                found.append(f"activity {row.id} -> deal {row.deal_id}")
        for row in conn.execute(select(stage_changes.c.id, stage_changes.c.deal_id)):
            if row.deal_id not in deal_ids:
                found.append(f"stage change {row.id} -> deal {row.deal_id}")
    return found


def count(engine, table) -> int:
    with engine.connect() as conn:
        return len(conn.execute(select(table.c.id)).all())


def test_an_organization_with_deals_gives_409_with_the_deal_count_and_nothing_changes(client, make, engine):
    org = make.org("Harbor Point Logistics")
    dana = make.contact("Dana Ruiz", org["id"])
    for name in ("A", "B", "C", "D"):
        make.deal(org["id"], name)
    reply = client.delete(f"/api/organizations/{org['id']}")
    assert reply.status_code == 409
    assert reply.json()["message"] == (
        "Harbor Point Logistics has 4 deals. Move them to another organization or delete them first, "
        "then delete Harbor Point Logistics."
    )
    assert reply.json()["deal_count"] == 4
    assert client.get(f"/api/organizations/{org['id']}").status_code == 200
    assert client.get(f"/api/contacts/{dana['id']}").json()["organization_id"] == org["id"]
    assert count(engine, deals) == 4


def test_an_organization_without_deals_is_deleted_and_its_contacts_kept(client, make, engine):
    org = make.org("Harbor Point Logistics")
    dana = make.contact("Dana Ruiz", org["id"])
    priya = make.contact("Priya Raman", org["id"])
    assert client.delete(f"/api/organizations/{org['id']}").status_code == 204
    for person in (dana, priya):
        kept = client.get(f"/api/contacts/{person['id']}").json()
        assert kept["organization_id"] is None
        assert kept["organization_name"] is None
    assert orphans(engine) == []


def test_a_contact_is_deleted_their_deals_kept_and_their_activities_deleted(client, make, engine):
    org = make.org()
    dana = make.contact("Dana Ruiz", org["id"])
    priya = make.contact("Priya Raman", org["id"])
    deal = make.deal(org["id"], contact_id=dana["id"])
    make.activity(contact_id=dana["id"])
    make.activity(contact_id=dana["id"])
    kept_activity = make.activity(contact_id=priya["id"])
    deal_activity = make.activity(deal_id=deal["id"])

    assert client.delete(f"/api/contacts/{dana['id']}").status_code == 204
    kept_deal = client.get(f"/api/deals/{deal['id']}").json()
    assert kept_deal["contact_id"] is None
    assert kept_deal["activity_count"] == 1
    assert count(engine, activities) == 2
    with engine.connect() as conn:
        assert set(conn.scalars(select(activities.c.id))) == {kept_activity["id"], deal_activity["id"]}
    assert orphans(engine) == []


def test_a_deal_is_deleted_with_its_activities_and_stage_changes(client, make, engine):
    org = make.org()
    dana = make.contact("Dana Ruiz", org["id"])
    deal = make.deal(org["id"], contact_id=dana["id"])
    other = make.deal(org["id"], "Other")
    make.activity(deal_id=deal["id"])
    make.activity(deal_id=other["id"])
    make.move(deal["id"], "qualified")
    make.move(deal["id"], "proposal")
    make.move(other["id"], "qualified")

    assert client.delete(f"/api/deals/{deal['id']}").status_code == 204
    assert count(engine, activities) == 1
    assert count(engine, stage_changes) == 1
    assert client.get(f"/api/contacts/{dana['id']}").status_code == 200
    assert orphans(engine) == []


def test_an_activity_is_deleted(client, make, engine):
    org = make.org()
    deal = make.deal(org["id"])
    gone = make.activity(deal_id=deal["id"])
    make.activity(deal_id=deal["id"])
    assert client.delete(f"/api/activities/{gone['id']}").status_code == 204
    assert count(engine, activities) == 1
    assert client.delete(f"/api/activities/{gone['id']}").status_code == 404
