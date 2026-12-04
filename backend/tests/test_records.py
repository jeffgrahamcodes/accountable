"""Organizations, contacts and deals: create, read, list, update and delete, and the lists' figures."""


def test_organization_crud(client, make):
    org = make.org("Harbor Point Logistics", website="harborpoint.example", industry="Logistics", notes="Two depots")
    assert org["website"] == "https://harborpoint.example"
    assert client.get(f"/api/organizations/{org['id']}").json()["name"] == "Harbor Point Logistics"
    assert [o["name"] for o in client.get("/api/organizations").json()] == ["Harbor Point Logistics"]

    reply = client.patch(f"/api/organizations/{org['id']}", json={"industry": "Freight"})
    assert reply.status_code == 200
    assert reply.json()["industry"] == "Freight"
    assert reply.json()["name"] == "Harbor Point Logistics"

    assert client.delete(f"/api/organizations/{org['id']}").status_code == 204
    assert client.get(f"/api/organizations/{org['id']}").status_code == 404
    assert client.get("/api/organizations").json() == []


def test_contact_crud(client, make):
    org = make.org()
    contact = make.contact("Dana Ruiz", org["id"], email="dana@harborpoint.example", job_title="Operations Director")
    assert contact["status"] == "lead"
    assert contact["organization_name"] == "Harbor Point Logistics"
    assert client.get(f"/api/contacts/{contact['id']}").json()["email"] == "dana@harborpoint.example"
    assert [c["name"] for c in client.get("/api/contacts").json()] == ["Dana Ruiz"]

    reply = client.patch(f"/api/contacts/{contact['id']}", json={"status": "customer", "phone": "(312) 555-0142"})
    assert reply.json()["status"] == "customer"
    assert reply.json()["phone"] == "(312) 555-0142"

    assert client.delete(f"/api/contacts/{contact['id']}").status_code == 204
    assert client.get(f"/api/contacts/{contact['id']}").status_code == 404


def test_deal_crud(client, make):
    org = make.org()
    deal = make.deal(org["id"], value=48_500, close_date="2026-12-18")
    assert deal["stage"] == "new"
    assert deal["probability"] == 10
    assert deal["organization_name"] == "Harbor Point Logistics"
    assert client.get(f"/api/deals/{deal['id']}").json()["value"] == 48_500
    assert [d["name"] for d in client.get("/api/deals").json()] == ["Harbor Point: annual subscription"]

    reply = client.patch(f"/api/deals/{deal['id']}", json={"name": "Harbor Point: renewal", "value": 52_000})
    assert reply.json()["name"] == "Harbor Point: renewal"
    assert reply.json()["value"] == 52_000

    assert client.delete(f"/api/deals/{deal['id']}").status_code == 204
    assert client.get(f"/api/deals/{deal['id']}").status_code == 404


def test_lists_carry_their_figures(client, make):
    org = make.org()
    other = make.org("Fernwood Dental")
    dana = make.contact("Dana Ruiz", org["id"])
    make.contact("Priya Raman", org["id"])
    make.deal(org["id"], "A", value=40_000, stage="proposal", contact_id=dana["id"])  # 50%: 20,000 expected
    make.deal(org["id"], "B", value=10_000, stage="new")
    make.deal(org["id"], "C", value=99_000, stage="won")
    make.activity(contact_id=dana["id"])
    make.activity(contact_id=dana["id"])

    orgs = {o["name"]: o for o in client.get("/api/organizations").json()}
    assert orgs["Harbor Point Logistics"]["contact_count"] == 2
    assert orgs["Harbor Point Logistics"]["deal_count"] == 3
    assert orgs["Harbor Point Logistics"]["open_deal_count"] == 2
    assert orgs["Harbor Point Logistics"]["open_value"] == 50_000
    assert orgs["Fernwood Dental"]["contact_count"] == 0
    assert orgs["Fernwood Dental"]["open_value"] == 0
    assert other["deal_count"] == 0

    contacts = {c["name"]: c for c in client.get("/api/contacts").json()}
    assert contacts["Dana Ruiz"]["organization_name"] == "Harbor Point Logistics"
    assert contacts["Dana Ruiz"]["deal_count"] == 1
    assert contacts["Dana Ruiz"]["activity_count"] == 2
    assert contacts["Priya Raman"]["deal_count"] == 0

    deals = {d["name"]: d for d in client.get("/api/deals").json()}
    assert deals["A"]["organization_name"] == "Harbor Point Logistics"
    assert deals["A"]["contact_name"] == "Dana Ruiz"
    assert deals["A"]["expected_revenue"] == 20_000
    assert deals["B"]["contact_name"] is None
    assert deals["C"]["expected_revenue"] == 99_000

    detail = client.get(f"/api/organizations/{org['id']}").json()
    assert detail["expected_revenue"] == 20_000 + 1_000
    assert detail["won_value_12m"] == 99_000
    assert [c["name"] for c in detail["contacts"]] == ["Dana Ruiz", "Priya Raman"]
    assert sorted(d["name"] for d in detail["deals"]) == ["A", "B", "C"]


def test_a_deal_is_late_only_when_open_and_past_its_close_date(client, make):
    org = make.org()
    make.deal(org["id"], "open, yesterday", stage="proposal", close_date="2026-12-02")
    make.deal(org["id"], "open, today", stage="proposal", close_date="2026-12-03")
    make.deal(org["id"], "open, tomorrow", stage="proposal", close_date="2026-12-04")
    make.deal(org["id"], "won, old", stage="won", close_date="2026-06-01")
    make.deal(org["id"], "lost, old", stage="lost", close_date="2026-06-01")
    late = {d["name"]: d["late"] for d in client.get("/api/deals").json()}
    assert late == {
        "open, yesterday": True,
        "open, today": False,
        "open, tomorrow": False,
        "won, old": False,
        "lost, old": False,
    }


def test_single_records_carry_the_counts_the_delete_dialogs_need(client, make):
    org = make.org()
    dana = make.contact("Dana Ruiz", org["id"])
    deal = make.deal(org["id"], contact_id=dana["id"])
    make.activity(contact_id=dana["id"])
    make.activity(deal_id=deal["id"])
    make.move(deal["id"], "qualified")

    o = client.get(f"/api/organizations/{org['id']}").json()
    assert (o["contact_count"], o["deal_count"]) == (1, 1)
    c = client.get(f"/api/contacts/{dana['id']}").json()
    assert (c["deal_count"], c["activity_count"]) == (1, 1)
    assert [d["name"] for d in c["deals"]] == ["Harbor Point: annual subscription"]
    d = client.get(f"/api/deals/{deal['id']}").json()
    assert (d["activity_count"], d["stage_change_count"]) == (1, 1)
