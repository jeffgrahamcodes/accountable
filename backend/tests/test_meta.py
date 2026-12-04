def test_meta_gives_today_and_the_six_stages(client):
    reply = client.get("/api/meta")
    assert reply.status_code == 200
    body = reply.json()
    assert body["today"] == "2026-12-03"
    assert [(s["key"], s["label"], s["probability"]) for s in body["stages"]] == [
        ("new", "New", 10),
        ("qualified", "Qualified", 25),
        ("proposal", "Proposal", 50),
        ("negotiation", "Negotiation", 75),
        ("won", "Won", 100),
        ("lost", "Lost", 0),
    ]
    assert [s["open"] for s in body["stages"]] == [True, True, True, True, False, False]
