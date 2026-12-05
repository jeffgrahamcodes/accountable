"""The top bar's search (search.md): part of a name in any case, for every
letter; % and _ matched as themselves; nothing under two characters; at most
5 of each kind; names that start with the text first, then A to Z."""

import pytest


def search(client, text: str) -> dict:
    reply = client.get("/api/search", params={"q": text})
    assert reply.status_code == 200, reply.text
    return reply.json()


def names(found: list[dict]) -> list[str]:
    return [r["name"] for r in found]


@pytest.fixture
def harbor(make) -> dict:
    org = make.org("Harbor Point Logistics", industry="Logistics")
    contact = make.contact("Dana Ruiz", org["id"], status="qualified")
    deal = make.deal(org["id"], "Harbor Point: annual subscription", stage="proposal")
    return {"org": org, "contact": contact, "deal": deal}


def test_part_of_a_name_in_any_case_finds_each_kind(client, harbor):
    assert names(search(client, "POINT LOG")["organizations"]) == ["Harbor Point Logistics"]
    assert names(search(client, "ruIZ")["contacts"]) == ["Dana Ruiz"]
    assert names(search(client, "Annual")["deals"]) == ["Harbor Point: annual subscription"]
    found = search(client, "harbor")
    assert (names(found["organizations"]), names(found["contacts"]), names(found["deals"])) == (
        ["Harbor Point Logistics"],
        [],
        ["Harbor Point: annual subscription"],
    )


def test_case_is_ignored_for_letters_beyond_a_to_z(client, make):
    make.org("École Saint-Laurent")
    make.contact("Åsa Lindqvist")
    assert names(search(client, "ÉCOLE SAINT")["organizations"]) == ["École Saint-Laurent"]
    assert names(search(client, "åSA")["contacts"]) == ["Åsa Lindqvist"]


def test_the_name_index_folds_the_same_letters_as_search(client, make):
    make.org("école saint-laurent")
    reply = client.post("/api/organizations", json={"name": "ÉCOLE SAINT-LAURENT"})
    assert reply.status_code == 409


def test_percent_and_underscore_match_themselves(client, make):
    make.org("100% Natural Foods")
    make.org("1000 Natural Foods")
    make.org("Plan_B Labs")
    make.org("PlanXB Labs")
    assert names(search(client, "0% nat")["organizations"]) == ["100% Natural Foods"]
    assert names(search(client, "n_b")["organizations"]) == ["Plan_B Labs"]
    assert names(search(client, "%%")["organizations"]) == []


@pytest.mark.parametrize("text", ["", "h", "  h  ", "\t"])
def test_nothing_under_two_characters(client, harbor, text):
    assert search(client, text) == {"organizations": [], "contacts": [], "deals": []}


def test_no_text_at_all_finds_nothing(client, harbor):
    assert client.get("/api/search").json() == {"organizations": [], "contacts": [], "deals": []}


def test_the_text_is_trimmed(client, harbor):
    assert names(search(client, "  harbor point  ")["organizations"]) == ["Harbor Point Logistics"]


def test_names_that_start_with_the_text_come_first_then_a_to_z_and_5_of_each(client, make):
    for name in ("North Harbor", "Harborview", "Bay Harbor", "harbor lights", "Harbor Point", "Zeta Harbor"):
        make.org(name)
    assert names(search(client, "harbor")["organizations"]) == [
        "harbor lights",
        "Harbor Point",
        "Harborview",
        "Bay Harbor",
        "North Harbor",
    ]


def test_each_result_carries_its_details(client, harbor, make):
    make.contact("Dana Whitlock")  # an independent consultant, with no organization
    found = search(client, "dana")
    assert found["contacts"] == [
        {
            "id": harbor["contact"]["id"],
            "name": "Dana Ruiz",
            "organization_name": "Harbor Point Logistics",
            "status": "qualified",
        },
        {"id": found["contacts"][1]["id"], "name": "Dana Whitlock", "organization_name": None, "status": "lead"},
    ]
    found = search(client, "harbor point")
    assert found["organizations"] == [
        {"id": harbor["org"]["id"], "name": "Harbor Point Logistics", "industry": "Logistics"}
    ]
    assert found["deals"] == [
        {
            "id": harbor["deal"]["id"],
            "name": "Harbor Point: annual subscription",
            "organization_name": "Harbor Point Logistics",
            "stage": "proposal",
        }
    ]
