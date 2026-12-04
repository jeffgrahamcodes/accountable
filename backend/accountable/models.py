"""Request models, with the spec's required fields, ranges and plain-English messages.

Validators raise PydanticCustomError("accountable", ...), whose message errors.py
uses as it is. Pydantic's own errors get the field's message from errors.FIELD_MESSAGES."""

import re
from datetime import date, datetime
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field
from pydantic_core import PydanticCustomError

Stage = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]
Status = Literal["lead", "qualified", "customer"]
ActivityType = Literal["note", "call", "email"]

_SCHEME = re.compile(r"^[a-zA-Z][a-zA-Z0-9+.-]*://")
# Something like "javascript:" or "mailto:", but not a host and port like "example.com:8080".
_BARE_SCHEME = re.compile(r"^[a-zA-Z][a-zA-Z0-9+.-]*:(?!\d)")
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _fail(message: str):
    raise PydanticCustomError("accountable", message)


def _clean(value):
    """Strings are trimmed, and an empty one counts as not given."""
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def normalize_website(value):
    value = _clean(value)
    if value is None:
        return None
    if not isinstance(value, str):
        _fail("Enter a website, such as harborpoint.com")
    if _SCHEME.match(value):
        url = value
    elif _BARE_SCHEME.match(value):
        _fail("Enter a website starting with http:// or https://")
    else:
        url = f"https://{value}"
    parts = urlsplit(url)
    if parts.scheme.lower() not in ("http", "https"):
        _fail("Enter a website starting with http:// or https://")
    if not parts.hostname or any(c.isspace() for c in url):
        _fail("Enter a website, such as harborpoint.com")
    return url


def _email(value):
    value = _clean(value)
    if value is None:
        return None
    if not isinstance(value, str) or not _EMAIL.match(value):
        _fail("Enter a valid email address")
    return value


Text = Annotated[str, BeforeValidator(_clean)]
OptionalText = Annotated[str | None, BeforeValidator(_clean)]
Website = Annotated[str | None, BeforeValidator(normalize_website)]
Email = Annotated[str | None, BeforeValidator(_email)]
Value = Annotated[int, Field(ge=0, le=10_000_000)]
Probability = Annotated[int, Field(ge=0, le=100)]


class _In(BaseModel):
    model_config = ConfigDict(extra="ignore")


class OrganizationIn(_In):
    name: Text
    website: Website = None
    industry: OptionalText = None
    notes: OptionalText = None


class OrganizationPatch(_In):
    name: Text = None  # type: ignore[assignment]
    website: Website = None
    industry: OptionalText = None
    notes: OptionalText = None


class ContactIn(_In):
    name: Text
    email: Email = None
    phone: OptionalText = None
    job_title: OptionalText = None
    organization_id: int | None = None
    status: Status = "lead"


class ContactPatch(_In):
    name: Text = None  # type: ignore[assignment]
    email: Email = None
    phone: OptionalText = None
    job_title: OptionalText = None
    organization_id: int | None = None
    status: Status = None  # type: ignore[assignment]


class DealIn(_In):
    name: Text
    organization_id: int
    contact_id: int | None = None
    stage: Stage = "new"
    value: Value
    probability: Probability | None = None
    # Required for an open stage (checked in deals.py); Won and Lost default to today.
    close_date: date | None = None


class DealPatch(_In):
    name: Text = None  # type: ignore[assignment]
    organization_id: int = None  # type: ignore[assignment]
    contact_id: int | None = None
    stage: Stage = None  # type: ignore[assignment]
    value: Value = None  # type: ignore[assignment]
    probability: Probability | None = None
    close_date: date = None  # type: ignore[assignment]


class MoveIn(_In):
    stage: Stage
    before_id: int | None = None


class ActivityIn(_In):
    type: ActivityType
    contact_id: int | None = None
    deal_id: int | None = None
    description: Text
    occurred_at: datetime
    follow_up_date: date | None = None
    done: bool = False


class ActivityPatch(_In):
    """Everything except the record it's on, which never changes."""

    type: ActivityType = None  # type: ignore[assignment]
    description: Text = None  # type: ignore[assignment]
    occurred_at: datetime = None  # type: ignore[assignment]
    follow_up_date: date | None = None
    done: bool = None  # type: ignore[assignment]


def given(model: BaseModel) -> dict:
    """The fields a PATCH actually sent."""
    return model.model_dump(exclude_unset=True)
