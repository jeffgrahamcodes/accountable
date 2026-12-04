"""The JSON API under /api. Each change runs in one transaction."""

from fastapi import APIRouter, Response

from . import activities, clock, contacts, dashboard, db, deals, organizations, pipeline, stages, timelines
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

router = APIRouter(prefix="/api")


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
def create_organization(data: OrganizationIn):
    with db.write() as conn:
        return organizations.create_organization(conn, data)


@router.get("/organizations/{organization_id}")
def get_organization(organization_id: int):
    with db.read() as conn:
        return organizations.get_organization(conn, organization_id)


@router.patch("/organizations/{organization_id}")
def update_organization(organization_id: int, patch: OrganizationPatch):
    with db.write() as conn:
        return organizations.update_organization(conn, organization_id, patch)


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
def create_contact(data: ContactIn):
    with db.write() as conn:
        return contacts.create_contact(conn, data)


@router.get("/contacts/{contact_id}")
def get_contact(contact_id: int):
    with db.read() as conn:
        return contacts.get_contact(conn, contact_id)


@router.patch("/contacts/{contact_id}")
def update_contact(contact_id: int, patch: ContactPatch):
    with db.write() as conn:
        return contacts.update_contact(conn, contact_id, patch)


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
def create_deal(data: DealIn):
    with db.write() as conn:
        return deals.create_deal(conn, data)


@router.get("/deals/{deal_id}")
def get_deal(deal_id: int):
    with db.read() as conn:
        return deals.get_deal(conn, deal_id)


@router.patch("/deals/{deal_id}")
def update_deal(deal_id: int, patch: DealPatch):
    with db.write() as conn:
        return deals.update_deal(conn, deal_id, patch)


@router.delete("/deals/{deal_id}", status_code=204)
def delete_deal(deal_id: int):
    with db.write() as conn:
        deals.delete_deal(conn, deal_id)
    return Response(status_code=204)


@router.post("/deals/{deal_id}/move")
def move_deal(deal_id: int, data: MoveIn):
    with db.write() as conn:
        return deals.move_deal(conn, deal_id, data.stage, data.before_id)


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
def create_activity(data: ActivityIn):
    with db.write() as conn:
        return activities.create_activity(conn, data)


@router.patch("/activities/{activity_id}")
def update_activity(activity_id: int, patch: ActivityPatch):
    with db.write() as conn:
        return activities.update_activity(conn, activity_id, patch)


@router.delete("/activities/{activity_id}", status_code=204)
def delete_activity(activity_id: int):
    with db.write() as conn:
        activities.delete_activity(conn, activity_id)
    return Response(status_code=204)


# ---------- The dashboard ----------


@router.get("/dashboard")
def get_dashboard():
    with db.read() as conn:
        return dashboard.dashboard(conn)
