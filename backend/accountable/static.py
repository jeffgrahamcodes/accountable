"""Serving the built frontend, frontend/dist/, beside the API (deploy.md):

- files under /assets/ are cached for a year, because their names change with
  their contents
- every other path not under /api gets index.html, with no caching, so the app's
  own addresses work on a refresh and a deploy shows on the next one; a file
  Vite copied from public/, such as the favicon, is served as it is
- a path under /api that isn't a route gets the JSON 404, never the page"""

from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from starlette.exceptions import HTTPException
from starlette.staticfiles import StaticFiles

A_YEAR = "public, max-age=31536000, immutable"
NO_CACHE = "no-cache"


class _Assets(StaticFiles):
    def file_response(self, *args, **kwargs):
        response = super().file_response(*args, **kwargs)
        response.headers["Cache-Control"] = A_YEAR
        return response


def _is_api(path: str) -> bool:
    return path == "api" or path.startswith("api/")


def serve(app: FastAPI, dist: Path) -> None:
    dist = dist.resolve()
    app.mount("/assets", _Assets(directory=dist / "assets", check_dir=False), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def page(path: str) -> FileResponse:
        if _is_api(path):
            raise HTTPException(404)
        file = (dist / path).resolve()
        if path and file.is_file() and file.is_relative_to(dist):
            return FileResponse(file, headers={"Cache-Control": NO_CACHE})
        return FileResponse(dist / "index.html", headers={"Cache-Control": NO_CACHE})
