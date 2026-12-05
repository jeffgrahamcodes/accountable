# Spec: Deploying to Render

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers how the team's Accountable runs on Render, how `render.yaml` describes it, how the backend serves the built frontend, and `npm run build` and `npm start`, which run the built app on this computer the way Render does. The settings and the other commands are in `running.md`.

## Decisions

### Worth knowing

- **The free plan sleeps.** Render stops a free web service after 15 minutes without a request. The next visit waits while it starts again, which can take about a minute, and then it's quick.
- **The database address.** Supabase's direct database address is reached over IPv6, which Render can't use. So `DATABASE_URL` is Supabase's session pooler address, on `pooler.supabase.com` at port 5432, which works over IPv4 and gives each connection a normal session.
- **One region.** The Render service sits in the region nearest the Supabase project, so each database query is a short hop.

---

# Part 1: Requirements

## Deploying

- **The team uses Accountable at its onrender.com address,** such as `https://accountable.onrender.com`, over HTTPS. The name is chosen when the service is made.
- **It's one web service on Render's free plan,** described by `render.yaml` in the repo.
- **Each deploy** installs the packages, builds the frontend, then starts the backend. The backend runs any migrations that haven't run yet, then answers, serving the built frontend and the API from one address.
- **Render deploys each change to `main`.**
- **The Supabase settings** `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are entered in Render's dashboard. `render.yaml` names them without values, so none is ever written in the repo.
- **The team's time zone** isn't secret, so `render.yaml` sets it: `ACCOUNTABLE_TIMEZONE` is `America/New_York` (decision 10).
- **`npm run build`** builds the frontend into `frontend/dist/`, with the two Supabase settings from `.env`.
- **`npm start`** builds the frontend, then runs the built app on this computer the way Render does, with the settings in `.env`: one server at http://localhost:8000 serving the frontend and the API, signing in against Supabase. It opens no browser and has no stand-in.

---

# Part 2: Design

## Serving the built app

- **Two ways to start the backend.** In development it serves only the API, with FastAPI's docs pages at `/api/docs`. Started to serve the built app, by `npm start` or on Render, it also serves `frontend/dist/` and turns the docs pages off.
- **Serving `frontend/dist/`:**
  - Files under `/assets/` are cached for a year, because their names change with their contents.
  - Every other path not under `/api` gets `index.html`, with no caching, so the app's own addresses work on a refresh and a deploy shows on the next one.
  - A path under `/api` that isn't a route gets the JSON 404, never the page.
- **Where it listens.** On Render, on `0.0.0.0` at the port Render gives in `PORT`, behind Render's HTTPS. With `npm start`, on `127.0.0.1:8000`.
- **Its host names.** Besides this computer's, the backend answers the service's own onrender.com name, which Render gives in `RENDER_EXTERNAL_HOSTNAME` (`security.md`).
- **Migrations run at every start,** before the first request is answered. A new database then gets the sample data (`running.md`).

## render.yaml

- One web service on the free plan, in the region nearest the Supabase project.
- Its build installs the npm and Python packages, then runs `npm run build`. Its start command runs the backend at Render's port.
- `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are listed with `sync: false`, so Render asks for their values and the file holds none.
- `ACCOUNTABLE_TIMEZONE` is written in the file as `America/New_York`.
- The Node and Python versions match the ones the repo asks for: Node 24 or later, and the Python in `.python-version`.
