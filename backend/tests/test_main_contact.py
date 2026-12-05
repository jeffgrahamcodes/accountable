"""Decision 3: a deal's main contact must be one of its organization's contacts."""


def test_a_main_contact_from_another_organization_is_refused(client, make):
    harbor = make.org("Harbor Point Logistics")
    fernwood = make.org("Fernwood Dental")
    sam = make.contact("Sam Kerr", fernwood["id"])
    body = {
        "name": "X",
        "organization_id": harbor["id"],
        "contact_id": sam["id"],
        "value": 5000,
        "close_date": "2026-12-18",
    }
    reply = client.post("/api/deals", json=body)
    assert reply.status_code == 422
    assert reply.json()["fields"] == {"contact_id": "Pick a main contact who works at Harbor Point Logistics"}

    deal = make.deal(harbor["id"])
    reply = client.patch(f"/api/deals/{deal['id']}", json={"contact_id": sam["id"]})
    assert reply.status_code == 422
    # A contact with no organization can't be a main contact either.
    loner = make.contact("Lena Martins")
    assert client.patch(f"/api/deals/{deal['id']}", json={"contact_id": loner["id"]}).status_code == 422


def test_changing_the_organization_clears_a_main_contact_from_the_old_one(client, make):
    harbor = make.org("Harbor Point Logistics")
    fernwood = make.org("Fernwood Dental")
    dana = make.contact("Dana Ruiz", harbor["id"])
    deal = make.deal(harbor["id"], contact_id=dana["id"])
    moved = client.patch(f"/api/deals/{deal['id']}", json={"organization_id": fernwood["id"]}).json()
    assert moved["organization_id"] == fernwood["id"]
    assert moved["contact_id"] is None


def test_changing_the_organization_keeps_a_main_contact_who_belongs_to_the_new_one(client, make):
    harbor = make.org("Harbor Point Logistics")
    fernwood = make.org("Fernwood Dental")
    dana = make.contact("Dana Ruiz", harbor["id"])
    deal = make.deal(harbor["id"], contact_id=dana["id"])
    # Dana moves to Fernwood and stays the main contact; then the deal follows her there.
    client.patch(f"/api/contacts/{dana['id']}", json={"organization_id": fernwood["id"]})
    moved = client.patch(
        f"/api/deals/{deal['id']}", json={"organization_id": fernwood["id"], "contact_id": dana["id"]}
    ).json()
    assert moved["contact_id"] == dana["id"]


def test_picking_a_new_organization_and_one_of_its_contacts_together_works(client, make):
    harbor = make.org("Harbor Point Logistics")
    fernwood = make.org("Fernwood Dental")
    sam = make.contact("Sam Kerr", fernwood["id"])
    deal = make.deal(harbor["id"])
    moved = client.patch(f"/api/deals/{deal['id']}", json={"organization_id": fernwood["id"], "contact_id": sam["id"]})
    assert moved.status_code == 200
    assert moved.json()["contact_id"] == sam["id"]


def test_a_contact_who_moves_organization_stays_the_main_contact_on_their_deals(client, make):
    harbor = make.org("Harbor Point Logistics")
    fernwood = make.org("Fernwood Dental")
    dana = make.contact("Dana Ruiz", harbor["id"])
    deal = make.deal(harbor["id"], contact_id=dana["id"])
    client.patch(f"/api/contacts/{dana['id']}", json={"organization_id": fernwood["id"]})
    assert client.get(f"/api/deals/{deal['id']}").json()["contact_id"] == dana["id"]
    # Editing the deal from its form, which sends the main contact back unchanged, still works.
    reply = client.patch(
        f"/api/deals/{deal['id']}",
        json={"name": "Harbor Point: renewal", "organization_id": harbor["id"], "contact_id": dana["id"]},
    )
    assert reply.status_code == 200
    assert reply.json()["contact_id"] == dana["id"]
