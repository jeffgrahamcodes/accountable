"""Expected revenue in whole dollars. One rule, shared with frontend/src/lib/expected.ts.

A deal's expected revenue is (value x probability + 50) // 100, so halves round
up. Python's round() rounds halves to even, so it is never used here.
"""

from collections.abc import Iterable

from .stages import OPEN


def expected(value: int, probability: int) -> int:
    return (value * probability + 50) // 100


def group_expected(deals: Iterable[dict]) -> int:
    """The sum of the open deals' expected revenue."""
    return sum(expected(d["value"], d["probability"]) for d in deals if d["stage"] in OPEN)
