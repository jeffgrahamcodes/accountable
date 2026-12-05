"""The built app serves frontend/dist/ beside the API (deploy.md): assets with a
year's cache, index.html with no cache for the app's addresses, never the page
for an /api path, and no docs pages. In development there's no frontend, and
there are docs pages."""

import pytest
import tokens
from accountable.main import create_app
from conftest import BASE_URL
from fastapi.testclient import TestClient

INDEX = "<!doctype html><title>Accountable</title><div id=root></div>"
ASSET = "console.log('the app')"


@pytest.fixture
def dist(tmp_path):
    folder = tmp_path / "dist"
    (folder / "assets").mkdir(parents=True)
    (folder / "index.html").write_text(INDEX)
    (folder / "assets" / "index-3f9a1c.js").write_text(ASSET)
    (folder / "favicon.svg").write_text("<svg/>")
    (tmp_path / "secret.txt").write_text("outside dist")
    return folder


@pytest.fixture
def built(dist):
    with TestClient(create_app(dist), base_url=BASE_URL, headers=tokens.headers()) as client:
        yield client


def test_assets_are_cached_for_a_year(built):
    reply = built.get("/assets/index-3f9a1c.js")
    assert (reply.status_code, reply.text) == (200, ASSET)
    assert reply.headers["cache-control"] == "public, max-age=31536000, immutable"


@pytest.mark.parametrize("path", ["/", "/organizations", "/organizations/12", "/deals/7", "/pipeline", "/no-such-page"])
def test_the_apps_addresses_get_index_html_with_no_cache(built, path):
    reply = built.get(path)
    assert (reply.status_code, reply.text) == (200, INDEX)
    assert reply.headers["cache-control"] == "no-cache"
    assert reply.headers["content-type"].startswith("text/html")


def test_files_from_public_are_served_but_nothing_outside_dist(built):
    assert built.get("/favicon.svg").text == "<svg/>"
    assert built.get("/..%2Fsecret.txt").text == INDEX
    assert built.get("/assets/..%2F..%2Fsecret.txt").status_code == 404


@pytest.mark.parametrize("path", ["/api", "/api/", "/api/nothing-here", "/api/docs", "/api/openapi.json"])
def test_an_api_path_that_isnt_a_route_gets_the_json_404_never_the_page(built, path):
    reply = built.get(path)
    assert (reply.status_code, reply.json()) == (404, {"message": "Not found."})


def test_the_api_still_answers_and_still_needs_a_token(built, dist):
    assert built.get("/api/meta").status_code == 200
    with TestClient(create_app(dist), base_url=BASE_URL) as signed_out:
        assert signed_out.get("/api/meta").status_code == 401


def test_in_development_there_is_no_frontend_and_there_are_docs_pages(client):
    assert client.get("/").status_code == 404
    assert client.get("/organizations").status_code == 404
    assert client.get("/api/docs").status_code == 200
    assert client.get("/api/openapi.json").json()["info"]["title"] == "Accountable"
