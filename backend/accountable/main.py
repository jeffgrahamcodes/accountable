"""The FastAPI app: routes, error handlers and startup."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import api, db, errors

# The backend listens on 127.0.0.1 only, but a web page can still reach it through
# the browser by pointing its own domain at 127.0.0.1 (DNS rebinding). Its requests
# then carry that domain as their Host, so any host but this computer's is refused.
# Vite's proxy passes on the browser's Host, which is localhost or 127.0.0.1.
ALLOWED_HOSTS = ["127.0.0.1", "localhost", "[::1]"]


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.ensure_database()
    yield


app = FastAPI(title="Accountable", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=ALLOWED_HOSTS)
errors.install(app)
app.include_router(api.router)
