"""The app's clock. Business times (today, activity times, stage changes and
close dates) come from here, and ACCOUNTABLE_TODAY freezes it for tests.
created_at and updated_at use real_now() instead, so they always record the
order things were saved in.

Local time is the team's time zone, ACCOUNTABLE_TIMEZONE, or without it the
computer's own (decision 10). On Render the server's clock runs in UTC, so
without it today would turn over at 7 PM in New York."""

from datetime import UTC, date, datetime

from . import config


def _as_local(moment: datetime) -> datetime:
    """A naive local time, or an aware one, as an aware time in the team's time zone."""
    zone = config.timezone()
    if moment.tzinfo is None:
        return moment.replace(tzinfo=zone) if zone else moment.astimezone()
    return moment.astimezone(zone)


def _frozen() -> datetime | None:
    raw = config.frozen_now()
    if raw is None:
        return None
    return _as_local(datetime.fromisoformat(raw))


def local_now() -> datetime:
    """Now, as an aware datetime in the team's time zone."""
    return _frozen() or _as_local(datetime.now(UTC))


def now() -> datetime:
    """Now in UTC, naive, the way times are stored."""
    return to_utc(local_now())


def today() -> date:
    """Today's date in the team's time zone."""
    return local_now().date()


def real_now() -> datetime:
    """The real clock in UTC, naive. Used only for created_at and updated_at."""
    return datetime.now(UTC).replace(tzinfo=None)


def to_utc(moment: datetime) -> datetime:
    """An aware or local-naive datetime as naive UTC."""
    return _as_local(moment).astimezone(UTC).replace(tzinfo=None)


def to_local_date(stored: datetime) -> date:
    """The local date, in the team's time zone, of a stored (naive UTC) time."""
    return _as_local(stored.replace(tzinfo=UTC)).date()


def iso(stored: datetime) -> str:
    """A stored (naive UTC) time as ISO 8601 with a Z."""
    return stored.replace(tzinfo=None).isoformat(timespec="seconds") + "Z"


def month_start(day: date, months_back: int = 0) -> date:
    """The first day of the month months_back before day's month."""
    index = day.year * 12 + (day.month - 1) - months_back
    return date(index // 12, index % 12 + 1, 1)


def twelve_months_start(day: date) -> date:
    """The start of "the last 12 months": this month and the 11 before it."""
    return month_start(day, 11)
