"""Who's asking: every request under /api carries a Supabase access token, checked
here without calling Supabase (auth.md, Backend rules).

The token must be signed with ES256 by a key published at
SUPABASE_URL/auth/v1/.well-known/jwks.json, be for this project's issuer and the
"authenticated" audience, not have expired by the real clock, and carry a sub
and an email. Anything else is a 401. PyJWT reads time.time(), never clock.py,
which the tests freeze.

A good token also needs the access flag an admin sets in its app_metadata
(decision 13), or it's a 401 that says the account has no access. When the keys
can't be fetched, the token may well be good, so the reply is a 503, which
leaves the browser's session as it is."""

import json
import threading
import time
import urllib.request
from collections.abc import Callable

import jwt
from fastapi import Request

from . import config, people
from .errors import AppError
from .people import Person

__all__ = ["Person", "PublishedKeys", "check", "current_person", "keys"]

LEEWAY_SECONDS = 30
REFETCH_GAP_SECONDS = 60
RETRY_FAILED_FETCH_SECONDS = 5
SIGN_IN = "Sign in to continue."
KEYS_UNREACHABLE = "Can't check your sign-in just now. Try again in a moment."
NO_ACCESS = "This account hasn't been given access to Accountable. Ask whoever runs it to add you."
ACCESS_FLAG = "accountable_access"


def _fetch_published() -> dict:
    url = f"{config.supabase_url()}/auth/v1/.well-known/jwks.json"
    with urllib.request.urlopen(url, timeout=10) as reply:
        return json.load(reply)


class PublishedKeys:
    """The keys Supabase publishes, fetched on first use and kept. A token naming
    a key we don't hold fetches them again, at most once a minute, so tokens with
    made-up key ids can't make the backend hammer Supabase. A fetch that failed is
    tried again after 5 seconds, so a moment offline doesn't last a minute."""

    def __init__(self, fetch: Callable[[], dict] = _fetch_published):
        self._fetch = fetch
        self._keys: dict[str, jwt.PyJWK] = {}
        self._fetched_at: float | None = None
        self._lock = threading.Lock()
        # Supabase couldn't be reached, or its reply was unusable, the last time.
        self.last_fetch_failed = False

    def get(self, kid: str) -> jwt.PyJWK | None:
        with self._lock:
            if kid not in self._keys and self._may_fetch():
                self._refresh()
            return self._keys.get(kid)

    def _may_fetch(self) -> bool:
        if self._fetched_at is None:
            return True
        gap = RETRY_FAILED_FETCH_SECONDS if self.last_fetch_failed else REFETCH_GAP_SECONDS
        return time.monotonic() - self._fetched_at >= gap

    def _refresh(self) -> None:
        self._fetched_at = time.monotonic()
        try:
            published = jwt.PyJWKSet.from_dict(self._fetch())
        except (OSError, ValueError, jwt.PyJWTError):
            self.last_fetch_failed = True  # the keys we hold stay
            return
        self.last_fetch_failed = False
        self._keys = {key.key_id: key for key in published.keys if key.key_id}


keys = PublishedKeys()


def _refuse() -> AppError:
    return AppError(401, SIGN_IN)


def _bearer(header: str | None) -> str:
    scheme, _, token = (header or "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise _refuse()
    return token.strip()


def _display_name(claims: dict) -> str | None:
    metadata = claims.get("user_metadata")
    name = metadata.get("display_name") if isinstance(metadata, dict) else None
    if not isinstance(name, str):
        return None
    return name.strip() or None


def _has_access(claims: dict) -> bool:
    """Only an admin can change app_metadata. A person can change their own
    user_metadata, and anyone can sign up to the Supabase project unless sign-ups
    are off, so a valid token alone doesn't prove someone was let in."""
    metadata = claims.get("app_metadata")
    return isinstance(metadata, dict) and metadata.get(ACCESS_FLAG) is True


def _signing_key(token: str) -> jwt.PyJWK:
    """The published key the token names. A 401 when we hold no such key, or a 503
    when the keys couldn't be fetched to look for it."""
    header = jwt.get_unverified_header(token)
    kid = header.get("kid")
    if header.get("alg") != "ES256" or not isinstance(kid, str):
        raise _refuse()
    key = keys.get(kid)
    if key is None:
        raise AppError(503, KEYS_UNREACHABLE) if keys.last_fetch_failed else _refuse()
    return key


def check(token: str) -> Person:
    """The person a token belongs to, or a 401, or a 503 when the keys to check it
    couldn't be fetched."""
    try:
        key = _signing_key(token)
        claims = jwt.decode(
            token,
            key,
            algorithms=["ES256"],
            audience="authenticated",
            issuer=f"{config.supabase_url()}/auth/v1",
            leeway=LEEWAY_SECONDS,
            options={"require": ["exp", "iss", "aud", "sub", "email"]},
        )
    except jwt.PyJWTError as exc:
        raise _refuse() from exc
    sub, email = claims["sub"], claims["email"]
    if not (isinstance(sub, str) and sub and isinstance(email, str) and email):
        raise _refuse()
    if not _has_access(claims):
        raise AppError(401, NO_ACCESS)
    return Person(id=sub, email=email, display_name=_display_name(claims))


def current_person(request: Request) -> Person:
    """The FastAPI dependency every route under /api has: the person from the
    token, with their people row kept up to date."""
    person = check(_bearer(request.headers.get("authorization")))
    people.remember_once(person)
    return person
