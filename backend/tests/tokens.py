"""Tokens for the tests, signed with a P-256 key made once per session. The
backend gets TEST_KEYS in place of Supabase's published keys, so no test
fetches keys or reaches the network. The three test people and the outsider
have the same ids as the stand-in sign-in's (scripts/stand-in-auth.mjs)."""

import json
import time

import jwt
from accountable.auth import PublishedKeys
from accountable.people import Person
from cryptography.hazmat.primitives.asymmetric import ec
from jwt.algorithms import ECAlgorithm

SUPABASE_URL = "https://stand-in.supabase.test"  # never fetched
ISSUER = f"{SUPABASE_URL}/auth/v1"
KID = "test-key"

KEY = ec.generate_private_key(ec.SECP256R1())
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())

PRIYA = Person("00000000-0000-4000-a000-000000000001", "priya@accountable.example", "Priya Shah")
TOM = Person("00000000-0000-4000-a000-000000000002", "tom@accountable.example", "Tom Becker")
JO = Person("00000000-0000-4000-a000-000000000003", "jo@accountable.example", None)
# Can sign in to the Supabase project, but hasn't been given access (decision 13).
OUTSIDER = Person("00000000-0000-4000-a000-000000000004", "outsider@accountable.example", "Sam Ortiz")

# The app_metadata Supabase gives everyone who signs in with a password, and the
# same with the access flag an admin sets.
SIGNED_UP = {"provider": "email", "providers": ["email"]}
GIVEN_ACCESS = {**SIGNED_UP, "accountable_access": True}


def published(key: ec.EllipticCurvePrivateKey = KEY, kid: str = KID) -> dict:
    """A key as Supabase publishes it at /auth/v1/.well-known/jwks.json."""
    jwk = json.loads(ECAlgorithm.to_jwk(key.public_key()))
    return {**jwk, "kid": kid, "alg": "ES256", "use": "sig"}


PUBLISHED = {"keys": [published()]}
TEST_KEYS = PublishedKeys(fetch=lambda: PUBLISHED)


def token(
    person: Person = PRIYA,
    *,
    key: ec.EllipticCurvePrivateKey = KEY,
    kid: str = KID,
    algorithm: str = "ES256",
    **claims,
) -> str:
    """A token for the person, like Supabase's, with access unless the person is
    the outsider. A claim passed as None is left out."""
    now = int(time.time())
    metadata = {"display_name": person.display_name} if person.display_name else {}
    payload = {
        "iss": ISSUER,
        "aud": "authenticated",
        "sub": person.id,
        "email": person.email,
        "iat": now,
        "exp": now + 3600,
        "role": "authenticated",
        "app_metadata": SIGNED_UP if person == OUTSIDER else GIVEN_ACCESS,
        "user_metadata": metadata,
        **claims,
    }
    payload = {name: value for name, value in payload.items() if value is not None}
    return jwt.encode(payload, key, algorithm=algorithm, headers={"kid": kid})


def headers(person: Person = PRIYA, **claims) -> dict[str, str]:
    return {"Authorization": f"Bearer {token(person, **claims)}"}
