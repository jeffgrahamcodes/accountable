"""The six pipeline stages, their labels and usual probabilities."""

from typing import Final, TypedDict


class StageInfo(TypedDict):
    key: str
    label: str
    probability: int


STAGES: Final[list[StageInfo]] = [
    {"key": "new", "label": "New", "probability": 10},
    {"key": "qualified", "label": "Qualified", "probability": 25},
    {"key": "proposal", "label": "Proposal", "probability": 50},
    {"key": "negotiation", "label": "Negotiation", "probability": 75},
    {"key": "won", "label": "Won", "probability": 100},
    {"key": "lost", "label": "Lost", "probability": 0},
]

KEYS: Final = [s["key"] for s in STAGES]
LABELS: Final = {s["key"]: s["label"] for s in STAGES}
USUAL_PROBABILITY: Final = {s["key"]: s["probability"] for s in STAGES}
OPEN: Final = ("new", "qualified", "proposal", "negotiation")
CLOSED: Final = ("won", "lost")
FUNNEL: Final = ("new", "qualified", "proposal", "negotiation", "won")

STATUSES: Final = ("lead", "qualified", "customer")
ACTIVITY_TYPES: Final = ("note", "call", "email")


def is_open(stage: str) -> bool:
    return stage in OPEN


def meta() -> list[dict]:
    return [{**s, "open": s["key"] in OPEN} for s in STAGES]
