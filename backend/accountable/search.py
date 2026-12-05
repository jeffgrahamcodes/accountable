"""The top bar's search (search.md): organizations, contacts and deals whose
names contain the text, ignoring case for every letter.

Each kind is one query matching lower(name) against the lowered text, with %
and _ escaped so they match themselves. SQLite gets a lower() that folds every
letter, as Postgres's does (db.py). The matches are then ordered in Python,
because the two databases can sort lower(name) differently: names that start
with the text first, then the rest, each A to Z, and 5 of each are kept."""

from sqlalchemy import Connection, Select, func, select

from .schema import contacts, deals, organizations

LIMIT = 5
SHORTEST = 2


def _matches(conn: Connection, query: Select, name, text: str) -> list[dict]:
    found = [dict(row._mapping) for row in conn.execute(query.where(func.lower(name).contains(text, autoescape=True)))]
    found.sort(key=lambda r: (not r["name"].lower().startswith(text), r["name"].lower(), r["id"]))
    return found[:LIMIT]


def find(conn: Connection, text: str) -> dict[str, list[dict]]:
    text = text.strip().lower()
    if len(text) < SHORTEST:
        return {"organizations": [], "contacts": [], "deals": []}
    return {
        "organizations": _matches(
            conn,
            select(organizations.c.id, organizations.c.name, organizations.c.industry),
            organizations.c.name,
            text,
        ),
        "contacts": _matches(
            conn,
            select(
                contacts.c.id,
                contacts.c.name,
                organizations.c.name.label("organization_name"),
                contacts.c.status,
            ).select_from(contacts.outerjoin(organizations, organizations.c.id == contacts.c.organization_id)),
            contacts.c.name,
            text,
        ),
        "deals": _matches(
            conn,
            select(
                deals.c.id,
                deals.c.name,
                organizations.c.name.label("organization_name"),
                deals.c.stage,
            ).select_from(deals.join(organizations, organizations.c.id == deals.c.organization_id)),
            deals.c.name,
            text,
        ),
    }
