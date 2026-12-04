"""The board: the open deals and the deals closed in the last 30 days, in column order."""

from datetime import timedelta

from sqlalchemy import Connection, and_, or_

from . import clock
from .deals import list_deals
from .schema import deals
from .stages import CLOSED, KEYS, OPEN

RECENT_DAYS = 30


def board(conn: Connection) -> dict:
    today = clock.today()
    since = today - timedelta(days=RECENT_DAYS - 1)  # today and the 29 days before it
    cards = list_deals(
        conn,
        or_(deals.c.stage.in_(OPEN), and_(deals.c.stage.in_(CLOSED), deals.c.close_date >= since)),
    )
    columns: dict[str, list[dict]] = {key: [] for key in KEYS}
    for card in sorted(cards, key=lambda d: (d["position"], d["id"])):
        columns[card["stage"]].append(card)
    return {"closed_since": since.isoformat(), "columns": columns}
