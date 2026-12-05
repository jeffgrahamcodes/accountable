"""The JSON API under /api. Every route needs the signed-in person's token
(auth.py). Each change runs in one transaction, which first checks its
person's row, then records them as who did it."""

from typing import Annotated

from fastapi import APIRouter, Depends, Response

from . import (
    activities,
    clock,
    contacts,
    dashboard,
    db,
    deals,
    organizations,
    people,
    pipeline,
    search,
    stages,
    timelines,
)
from .auth import Person, current_person
from .models import (
    ActivityIn,
    ActivityPatch,
    ContactIn,
    ContactPatch,
    DealIn,
    DealPatch,
    MoveIn,
    OrganizationIn,
    OrganizationPatch,
)

router = APIRouter(prefix="/api", dependencies=[Depends(current_person)])

# FastAPI runs current_person once per request, for the router and the route alike.
SignedIn = Annotated[Person, Depends(current_person)]


@router.get("/me")
def me(person: SignedIn):
    return {"id": person.id, "email": person.email, "name": person.name}


@router.get("/meta")
def meta():
    return {
        "today": clock.today().isoformat(),
        "now": clock.iso(clock.now()),
        "stages": stages.meta(),
    }


# ---------- Organizations ----------


@router.get("/organizations")
def list_organizations():
    with db.read() as conn:
        return organizations.list_organizations(conn)


@router.post("/organizations", status_code=201)
def create_organization(data: OrganizationIn, person: SignedIn):
    with db.write() as conn:
        by = people.remember(conn, person)
        return organizations.create_organization(conn, data, by)


@router.get("/organizations/{organization_id}")
def get_organization(organization_id: int):
    with db.read() as conn:
        return organizations.get_organization(conn, organization_id)


@router.patch("/organizations/{organization_id}")
def update_organization(organization_id: int, patch: OrganizationPatch, person: SignedIn):
    with db.write() as conn:
        by = people.remember(conn, person)
        return organizations.update_organization(conn, organization_id, patch, by)


@router.delete("/organizations/{organization_id}", status_code=204)
def delete_organization(organization_id: int):
    with db.write() as conn:
        organizations.delete_organization(conn, organization_id)
    return Response(status_code=204)


# ---------- Contacts ----------


@router.get("/contacts")
def list_contacts():
    with db.read() as conn:
        return contacts.list_contacts(conn)


@router.post("/contacts", status_code=201)
def create_contact(data: ContactIn, person: SignedIn):
    with db.write() as conn:
        by = people.remember(conn, person)
        return contacts.create_contact(conn, data, by)


@router.get("/contacts/{contact_id}")
def get_contact(contact_id: int):
    with db.read() as conn:
        return contacts.get_contact(conn, contact_id)


@router.patch("/contacts/{contact_id}")
def update_contact(contact_id: int, patch: ContactPatch, person: SignedIn):
    with db.write() as conn:
        by = people.remember(conn, person)
        return contacts.update_contact(conn, contact_id, patch, by)


@router.delete("/contacts/{contact_id}", status_code=204)
def delete_contact(contact_id: int):
    with db.write() as conn:
        contacts.delete_contact(conn, contact_id)
    return Response(status_code=204)


# ---------- Deals ----------


@router.get("/deals")
def list_deals():
    with db.read() as conn:
        return deals.list_deals(conn)


@router.post("/deals", status_code=201)
def create_deal(data: DealIn, person: SignedIn):
    with db.write() as conn:
        by = people.remember(conn, person)
        return deals.create_deal(conn, data, by)


@router.get("/deals/{deal_id}")
def get_deal(deal_id: int):
    with db.read() as conn:
        return deals.get_deal(conn, deal_id)


@router.patch("/deals/{deal_id}")
def update_deal(deal_id: int, patch: DealPatch, person: SignedIn):
    with db.write() as conn:
        by = people.remember(conn, person)
        return deals.update_deal(conn, deal_id, patch, by)


@router.delete("/deals/{deal_id}", status_code=204)
def delete_deal(deal_id: int):
    with db.write() as conn:
        deals.delete_deal(conn, deal_id)
    return Response(status_code=204)


@router.post("/deals/{deal_id}/move")
def move_deal(deal_id: int, data: MoveIn, person: SignedIn):
    with db.write() as conn:
        by = people.remember(conn, person)
        return deals.move_deal(conn, deal_id, data.stage, data.before_id, by)


@router.get("/deals/{deal_id}/timeline")
def deal_timeline(deal_id: int):
    with db.read() as conn:
        return timelines.deal_timeline(conn, deal_id)


@router.get("/contacts/{contact_id}/timeline")
def contact_timeline(contact_id: int):
    with db.read() as conn:
        return timelines.contact_timeline(conn, contact_id)


@router.get("/organizations/{organization_id}/timeline")
def organization_timeline(organization_id: int):
    with db.read() as conn:
        return timelines.organization_timeline(conn, organization_id)


# ---------- The board ----------


@router.get("/pipeline")
def get_pipeline():
    with db.read() as conn:
        return pipeline.board(conn)


# ---------- Activities ----------


@router.post("/activities", status_code=201)
def create_activity(data: ActivityIn, person: SignedIn):
    with db.write() as conn:
        by = people.remember(conn, person)
        return activities.create_activity(conn, data, by)


@router.patch("/activities/{activity_id}")
def update_activity(activity_id: int, patch: ActivityPatch, person: SignedIn):
    with db.write() as conn:
        by = people.remember(conn, person)
        return activities.update_activity(conn, activity_id, patch, by)


@router.delete("/activities/{activity_id}", status_code=204)
def delete_activity(activity_id: int):
    with db.write() as conn:
        activities.delete_activity(conn, activity_id)
    return Response(status_code=204)


# ---------- Search ----------


@router.get("/search")
def search_records(q: str = ""):
    with db.read() as conn:
        return search.find(conn, q)


# ---------- The dashboard ----------


@router.get("/dashboard")
def get_dashboard():
    with db.read() as conn:
        return dashboard.dashboard(conn)
