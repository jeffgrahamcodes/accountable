"""People: a row for everyone who has signed in, kept up to date from their
token, and the one place a person's name is worked out.

What each row holds is remembered for each database, so most requests neither
read nor write people. A change still checks its person's row inside its own
transaction, because a seed can drop the rows under a running backend."""

from dataclasses import dataclass

from sqlalchemy import Connection, FromClause, func, insert, select, update
from sqlalchemy.exc import IntegrityError

from . import clock, db
from .schema import people


@dataclass(frozen=True)
class Person:
    id: str
    email: str
    display_name: str | None

    @property
    def name(self) -> str:
        """Their display name, or their email when they have none, as name() below."""
        return self.display_name or self.email


# For each database URL: person id -> (email, display name) as the row holds them.
_known: dict[str, dict[str, tuple[str, str | None]]] = {}


def _known_here(conn: Connection) -> dict[str, tuple[str, str | None]]:
    return _known.setdefault(str(conn.engine.url), {})


def _values(person: Person) -> tuple[str, str | None]:
    return (person.email, person.display_name)


def _update(conn: Connection, person: Person) -> None:
    conn.execute(
        update(people)
        .where(people.c.id == person.id)
        .values(email=person.email, display_name=person.display_name, updated_at=clock.real_now())
    )


def _insert(conn: Connection, person: Person) -> None:
    """A first insert that loses a race to another request becomes an update.
    The savepoint keeps the failed insert from ending the whole transaction."""
    stamp = clock.real_now()
    try:
        with conn.begin_nested():
            conn.execute(
                insert(people).values(
                    id=person.id,
                    email=person.email,
                    display_name=person.display_name,
                    created_at=stamp,
                    updated_at=stamp,
                )
            )
    except IntegrityError:
        _update(conn, person)


def remember(conn: Connection, person: Person) -> str:
    """Add or update the person's row inside conn's transaction. Returns their id,
    for created_by, updated_by and changed_by."""
    row = conn.execute(select(people.c.email, people.c.display_name).where(people.c.id == person.id)).first()
    if row is None:
        _insert(conn, person)
    elif (row.email, row.display_name) != _values(person):
        _update(conn, person)
    _known_here(conn)[person.id] = _values(person)
    return person.id


def remember_once(person: Person) -> None:
    """On every request: write the row only when it's new or the token's name or
    email differ from what it was last seen to hold."""
    engine = db.get_engine()
    if _known.get(str(engine.url), {}).get(person.id) == _values(person):
        return
    with db.write() as conn:
        remember(conn, person)


def name(alias: FromClause):
    """A person's name in a query: their display name, or their email when they
    have none. Person.name is the same rule for the signed-in person."""
    return func.coalesce(alias.c.display_name, alias.c.email)


def who(conn: Connection, table, record_id: int) -> dict:
    """added_by and changed_by for one record: names, or None."""
    added, changed = people.alias("added"), people.alias("changed")
    row = conn.execute(
        select(name(added).label("added_by"), name(changed).label("changed_by"))
        .select_from(
            table.outerjoin(added, added.c.id == table.c.created_by).outerjoin(
                changed, changed.c.id == table.c.updated_by
            )
        )
        .where(table.c.id == record_id)
    ).one()
    return {"added_by": row.added_by, "changed_by": row.changed_by}
