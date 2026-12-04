"""The FastAPI app: routes, error handlers and startup."""

from contextlib import asynccontextmanager

from fastapi import FastAPI

from . import api, db, errors


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.ensure_database()
    yield


app = FastAPI(title="Accountable", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json")
errors.install(app)
app.include_router(api.router)
