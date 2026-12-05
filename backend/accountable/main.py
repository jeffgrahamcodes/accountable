"""The FastAPI app: routes, error handlers and startup.

Two ways to start it (deploy.md):
- `app`, for development and the tests, serves only the API, with FastAPI's docs
  pages at /api/docs
- `built_app()`, the factory that npm start and Render run with uvicorn --factory,
  also serves the built frontend in frontend/dist/, and has no docs pages"""

import sys
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import api, config, db, errors, migrate, static

THIS_COMPUTER = ["127.0.0.1", "localhost", "[::1]"]


def allowed_hosts() -> list[str]:
    """The backend listens on 127.0.0.1, but a web page can still reach it through
    the browser by pointing its own domain at 127.0.0.1 (DNS rebinding). Its
    requests then carry that domain as their Host, so any host but this computer's,
    or on Render the service's own onrender.com name, is refused. Vite's proxy
    passes on the browser's Host, which is localhost or 127.0.0.1."""
    render = config.render_host()
    return [*THIS_COMPUTER, render] if render else THIS_COMPUTER


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Before the first request: the settings are checked, and the migrations run."""
    try:
        config.supabase_url()
        config.timezone()
        db.ensure_database()
    except (config.SettingError, migrate.MadeBeforeMigrations) as refused:
        print(f"\n{refused}\n", file=sys.stderr)
        raise SystemExit(1) from refused
    yield


def create_app(frontend_dist: Path | None = None) -> FastAPI:
    built = frontend_dist is not None
    app = FastAPI(
        title="Accountable",
        lifespan=lifespan,
        docs_url=None if built else "/api/docs",
        openapi_url=None if built else "/api/openapi.json",
        redoc_url=None,
    )
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts())
    errors.install(app)
    app.include_router(api.router)
    if frontend_dist is not None:
        static.serve(app, frontend_dist)
    return app


app = create_app()


def built_app() -> FastAPI:
    return create_app(config.REPO_ROOT / "frontend" / "dist")
