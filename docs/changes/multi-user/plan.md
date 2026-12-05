# Plan: sign-in, search and a user menu

This plan builds `docs/changes/multi-user/intent.md`. The spec already describes the product with this change in it: `auth.md`, `search.md` and `deploy.md` are new, and the other area files have their changes. So this plan says how to build it, in what order, what could go wrong, and which tests prove it. Where it departs from the spec, it says so under Risks, and the spec is updated to match in this change.

---

## Files that change

The files are grouped into ten parts. Each file belongs to one part only, so each part can be built by a different agent without two of them editing the same file. A part can have work in more than one phase: Order of work says when. New files are marked (new) and removed ones (deleted).

### What the parts agree on

The parts meet only at these points. An agent builds against them, not against another part's code.

- **The API.** Parts 2 and 6 build it. Parts 3, 4, 5 and 6 use it.
  - Every route under `/api` needs `Authorization: Bearer <access token>`. Without a valid one the reply is 401, `{"message": "Sign in to continue."}`.
  - `GET /api/me` returns `{"id", "email", "name"}`.
  - A single organization, contact or deal carries `added_by` and `changed_by`, each a name or null. That holds for GET and for the replies to POST and PATCH, which return the same record.
  - Every timeline entry, the dashboard's recent activity included, carries `by`, a name or null.
  - `GET /api/search?q=harbor` returns `{"organizations": [{id, name, industry}], "contacts": [{id, name, organization_name, status}], "deals": [{id, name, organization_name, stage}]}`.
- **Backend modules.**
  - `config` (Part 1): `database_url()`, `supabase_url()`, `timezone()` and `render_host()`.
  - `auth` (Part 2): `Person` (id, email, display_name), the FastAPI dependency `current_person`, and `auth.keys`, where the token's signing key is looked up. The tests put `TEST_KEYS` from `backend/tests/tokens.py` (Part 2) in its place, so no test fetches keys.
  - `seed.fill(conn, size)` (Part 1) adds the sample data on an open connection. First start and the seed both use it.
  - `search.find(conn, text) -> dict` (Part 6). `api.py`'s search route (Part 2) calls it.
  - `main.create_app(frontend_dist=None)` (Part 9). `main.app` stays the development app the tests use.
- **Frontend.**
  - `lib/auth.ts` (Part 3) exports `useSession()`, which returns the session or null. `session.person` is `{ id, email, name }`, with `name` null when there's no display name. It also exports `signIn(email, password)`, `signOut()`, `accessToken()` and `onSessionEnd(listener)`.
  - `<SearchBox />` (Part 6) and `<UserMenu />` (Part 8) take no props. `TopBar` (Part 7) places them.
  - Local storage keys: `accountable.session` (Part 3) and `accountable.theme` (Part 8).
- **The test people.** Priya Shah, Tom Becker and Jo (no display name), with the emails in `auth.md`, have the same fixed UUIDs in the stand-in (Part 5) and in `backend/tests/tokens.py` (Part 2).
- **The stand-in.** `node scripts/stand-in-auth.mjs --port <n>`. It exports `PEOPLE` and `PASSWORD` for the end-to-end tests, and starts a server only when run directly. It accepts any `apikey`. The dev and test scripts give the frontend `sb_publishable_stand_in`.

### Part 1. Database and settings (backend)

- `pyproject.toml`, `uv.lock`: three new dependencies, each one needed. The description no longer says "for one person, running locally".
  - `alembic`: migrations have to change the team's tables on later deploys. SQLAlchemy can create tables but can't change them.
  - `psycopg[binary]`: SQLAlchemy needs a driver to reach Postgres. The binary build brings its own libpq, so neither Render nor a laptop needs Postgres installed.
  - `pyjwt[crypto]`: checking an ES256 signature needs elliptic-curve crypto, which Python's standard library doesn't have. The extra brings in `cryptography`.
- `backend/accountable/config.py`: `database_url()` turns `DATABASE_URL` into a `postgresql+psycopg://` URL, or else gives the SQLite file from `ACCOUNTABLE_DB` as now. `supabase_url()` drops a trailing slash and raises a clear error when the setting is missing. `timezone()` reads `ACCOUNTABLE_TIMEZONE` and `render_host()` reads `RENDER_EXTERNAL_HOSTNAME`. An empty value counts as not set.
- `backend/accountable/clock.py`: today in the team's time zone (decision 10). `ACCOUNTABLE_TODAY` is read in that zone too.
- `backend/accountable/db.py`: one engine per URL. SQLite stays as it is, plus a `lower()` that folds every letter, registered as deterministic on every connection (`search.md`). Postgres gets `pool_pre_ping` and a small pool. `ensure_database()` calls `migrate.prepare()`. `create_tables()` goes, because the tests and the seed now build tables with the migrations.
- `backend/accountable/schema.py`: the `people` table, `created_by` and `updated_by` on organizations, contacts, deals and activities, and `changed_by` on stage changes. Each is a foreign key to `people.id`, with an index.
- `backend/accountable/migrate.py` (new): runs Alembic on a connection inside a transaction, with Alembic's settings built in code, so there's no `alembic.ini`. `prepare(engine)` works in one transaction and handles three cases:
  - A database with none of the tables is built and filled with `seed.fill()`.
  - One with its tables and `alembic_version` is brought up to date.
  - One with tables but no `alembic_version` is refused with `running.md`'s message.
- `backend/migrations/env.py`, `backend/migrations/script.py.mako` (new): run on the connection `migrate.py` passes in, with `render_as_batch` on SQLite so later migrations can change columns.
- `backend/migrations/versions/0001_tables.py` (new): the six tables, with the indexes and check constraints `schema.py` declares. On Postgres it also turns on row level security for each table and for `alembic_version`.
- `backend/accountable/seed.py`:
  - `fill(conn, size)` adds the sample data. On Postgres it then moves each table's id sequence past the largest id, because the sample data sets its ids itself.
  - `seed(size, engine)` refuses any engine that isn't SQLite. It drops every table, `alembic_version` included, runs the migrations and fills them, in one transaction.
  - `main()` stops with the message and exit code 1 when `DATABASE_URL` points at Postgres, before opening anything.
- `backend/tests/conftest.py`: removes `DATABASE_URL` and sets `SUPABASE_URL` to a test address that's never fetched. It migrates one template database per session and copies it for each test. It puts `tokens.TEST_KEYS` in `auth.keys`, and `client` carries Priya Shah's token.
- `backend/tests/test_migrations.py` (new), `backend/tests/test_persistence.py`, `backend/tests/test_seed.py`, `backend/tests/test_meta.py`.

### Part 2. Sign-in and who did what (backend)

- `backend/accountable/auth.py` (new):
  - It reads the bearer token and checks it as `auth.md` says: ES256 only, the key named by `kid`, `iss`, `aud`, `exp` by the real clock with 30 seconds of leeway (PyJWT reads `time.time()`, never `clock.py`), and a `sub` and an `email`. Anything wrong raises `AppError(401, "Sign in to continue.")`. Added after the review: a good token without `accountable_access: true` in its `app_metadata` raises a 401 with the no-access message (decision 13).
  - `PublishedKeys` fetches `SUPABASE_URL/auth/v1/.well-known/jwks.json` on first use and keeps the keys. It fetches again only for a `kid` it doesn't hold, and at most once a minute.
  - `current_person` returns the `Person` and keeps their `people` row up to date.
- `backend/accountable/people.py` (new):
  - `remember(conn, person)` adds or updates a row. A first insert that loses a race runs inside a savepoint and becomes an update, the same on both databases.
  - What each row holds is remembered for each database, so most requests neither read nor write `people`.
  - `name(alias)` is the one place a name is worked out: the display name, or the email.
- `backend/accountable/api.py`:
  - Every route depends on `current_person`, `/meta` included.
  - Each change first checks its person's row inside its own transaction, then passes the person's id on.
  - New routes: `GET /me`, and `GET /search`, which calls `search.find()` (Phase 2).
- `backend/accountable/organizations.py`, `contacts.py`, `activities.py`: `created_by` when a record is added and `updated_by` when it's changed (decision 9), plus `added_by` and `changed_by` on the single record's reply. The side effects keep their `updated_at` and leave `updated_by` alone. Marking an activity done or not done counts as a change.
- `backend/accountable/deals.py`: the same, plus `changed_by` on every stage change, from the board or the form. A move locks the deals in the columns it changes with `FOR UPDATE`, which SQLite leaves out (`pipeline.md`).
- `backend/accountable/timelines.py`: `by` on each entry. For an activity it's whoever logged it (`created_by`), and for a stage change whoever moved the deal (`changed_by`).
- `backend/tests/tokens.py` (new): one P-256 key made once per session, `TEST_KEYS`, the three test people, `token(person, **claims)` for good and bad tokens, and `headers(person)`.
- `backend/tests/test_auth.py` (new), `backend/tests/test_who.py` (new).
- The existing backend tests `test_records.py`, `test_validation.py`, `test_main_contact.py`, `test_deletes.py`, `test_stage_changes.py`, `test_positions.py`, `test_activities.py`, `test_timelines.py` and `test_dashboard.py` change only where a new field in a reply breaks an assertion.

### Part 3. Sign-in (frontend)

- `frontend/vite.config.ts`: `define` passes `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in by name, and nothing else from the environment.
- `frontend/src/env.d.ts` (new): the types of those two settings.
- `frontend/src/lib/auth.ts`, `lib/auth.test.ts` (new): everything about the session, as `auth.md` describes it.
  - Signing in, and Supabase's replies turned into the screen's messages.
  - The session kept as `accountable.session`, with an expiry worked out from the browser's time when the token arrives.
  - Renewal a minute before the expiry, and on opening when it has already passed. `accessToken()` waits for a renewal in flight.
  - Signing out, and another tab's change picked up through the `storage` event.
  - A failed renewal ends the session with "Your session has ended. Sign in again."
- `frontend/src/components/SignIn.tsx`, `SignIn.module.css`, `SignIn.test.tsx` (new): the sign-in screen in `auth.md`, which uses `Mark` from `Sidebar.tsx` without changing that file.
- `frontend/src/api/client.ts`, `client.test.ts`: the token on every request, nothing sent without a session, and a 401 ends the session with its message. The unreachable message becomes "Check your internet connection, then refresh."
- `frontend/src/api/queryClient.ts`, `queryClient.test.ts`: the whole cache cleared when the session ends.
- `frontend/src/App.tsx`, `App.test.tsx`: signed out, `SignIn` takes the place of every page, above `AppShell`, so nothing is sent to `/api`.
- `frontend/src/main.tsx`, `main.test.tsx`: when the session ends, the query cache is cleared before the sign-in screen shows.
- `frontend/src/test/setup.ts`: every test starts signed in as a test person, unless it signs out.

### Part 4. Who did what (frontend)

- `frontend/src/api/types.ts`: `added_by` and `changed_by` on the three detail types, and `by` on both kinds of timeline entry.
- `frontend/src/components/RecordWho.tsx`, `RecordWho.module.css` (new): "Added by Priya Shah. Last changed by Tom Becker.", or "Added with the sample data."
- `frontend/src/pages/OrganizationPage.tsx`, `ContactPage.tsx`, `DealPage.tsx` and their `.test.tsx` files: `RecordWho` under the header.
- `frontend/src/components/Timeline.tsx`, `Timeline.module.css`, `Timeline.test.tsx`: "Today, 10:30 AM · Priya Shah". The sample data shows no name.
- `frontend/src/dashboard/RecentActivity.tsx`, `RecentActivity.test.tsx`, `Dashboard.module.css`: the same after each recent entry's time.
- `frontend/src/test/render.tsx`, only if a builder needs the new fields.
- `e2e/people.spec.ts` (new).

### Part 5. Stand-in sign-in, scripts and the end-to-end harness

- `scripts/stand-in-auth.mjs` (new): decision 11, using only Node's built-in modules.
  - A new P-256 key at each start, published at the JWKS address.
  - `token?grant_type=password`, `token?grant_type=refresh_token` and `logout`, in Supabase's shapes, including its 400 for a wrong password.
  - CORS, because the browser calls it from another port.
  - Tokens that last an hour, with Supabase's claims.
- `scripts/env.mjs` (new): reads `.env` with Node's `util.parseEnv`, so no `dotenv` is needed. A value already in the environment wins. It names any setting that's missing.
- `scripts/dev.mjs`:
  - `npm run dev` loads `.env`. Without the three settings it stops, names the missing one and mentions `npm run dev:local`. It checks that ports 8000 and 5173 are free before it starts anything.
  - With `--local` it reads no `.env` and removes the three Supabase settings. It starts the stand-in on 8001, points `SUPABASE_URL` at it for the backend and for Vite, and checks ports 8000, 5173 and 8001.
- `scripts/wait-for-api.mjs`: a 401 from `/api/meta` counts as the backend being up.
- `scripts/steps.mjs`: removes `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the environment it passes to every check and test.
- `scripts/build.mjs`, `scripts/start.mjs` (new, Phase 4): `npm run build` and `npm start`, as `deploy.md` describes them.
- `package.json`: `dev:local`, `build` and `start`, and a new description.
- `e2e/settings.ts`: the stand-in's port, 8101, and its people and password, imported from the stand-in.
- `e2e/playwright.config.ts`: a third web server, the stand-in. The backend gets `SUPABASE_URL`, and `DATABASE_URL` set empty. Vite gets `SUPABASE_URL` and the stand-in's key.
- `e2e/fixtures.ts`: unless a test opts out, it signs in as Priya Shah through the stand-in and hands the session to the browser with Playwright's `storageState`, before the page loads. The seed's environment leaves out `DATABASE_URL`.
- `e2e/helpers.ts`: `apiGet` sends the page's access token.
- `e2e/auth.spec.ts` (new), `e2e/pages.spec.ts`.
- `e2e/organizations.spec.ts`, `contacts.spec.ts`, `deals.spec.ts`, `pipeline.spec.ts`, `timelines.spec.ts`, `dashboard.spec.ts`: these shouldn't need changes. Any fix they need is made in this part.

### Part 6. Search

- `backend/accountable/search.py` (new): `find(conn, text)`, which trims the text and returns three empty lists under two characters. One query per kind matches `lower(name)` with `contains(..., autoescape=True)`. Python then puts the names that start with the text first, then the rest A to Z, and keeps 5 of each.
- `backend/tests/test_search.py` (new).
- `frontend/src/api/search.ts` (new): the `SearchResults` type, and `useSearch(text)`, which asks 150ms after the last key, keys each search by its text and keeps the last results on screen while the next ones load.
- `frontend/src/components/SearchBox.tsx`, `SearchBox.module.css`, `SearchBox.test.tsx` (new): cmdk inside a Radix popover, with cmdk's own filtering turned off.
- `e2e/search.spec.ts` (new), `e2e/speed.spec.ts`: the top bar's search target.

### Part 7. The shell and top bar

- `frontend/src/components/TopBar.tsx`, `TopBar.module.css` (new): 40px tall, with `SearchBox` at its left and `UserMenu` at its right.
- `frontend/src/components/AppShell.tsx`, `AppShell.module.css`, `AppShell.test.tsx`: the top bar above every page, 24px above the title.
- `frontend/src/components/ServerDown.tsx`, `ServerDown.test.tsx`: "Check your internet connection, then refresh."
- `frontend/src/components/Sidebar.tsx`, `Sidebar.module.css`, `Sidebar.test.tsx`: the mode toggle comes out.
- `frontend/src/components/ThemeToggle.tsx`, `ThemeToggle.test.tsx` (deleted).
- `e2e/app.spec.ts`: the top bar on every page.

### Part 8. The user menu and theme

- `frontend/src/lib/theme.ts`, `lib/theme.test.ts`:
  - Light, Dark or System, with System as the default and for any unknown value.
  - `data-theme` is always set to `light` or `dark`. Under System it follows `prefers-color-scheme` and its changes.
  - A hook gives the menu the current choice.
- `frontend/index.html`: the early script works out System from `matchMedia` and always sets `data-theme`.
- `frontend/src/lib/format.ts`, `lib/format.test.ts`: a person's initials, from the name or from the email's first letter.
- `frontend/src/components/UserMenu.tsx`, `UserMenu.module.css`, `UserMenu.test.tsx` (new): a Radix dropdown menu, with the name and email, the theme as a radio group and Sign out, as `shell.md` describes it.
- `e2e/theme.spec.ts`: rewritten for the menu and System. Its pointer to the old `spec.md` is fixed.

### Part 9. Serving the built app and Render

- `backend/accountable/main.py`:
  - `create_app(frontend_dist=None)`. `app` is the development app, and `built_app()` is the factory that `npm start` and Render run with `uvicorn --factory`.
  - Startup stops without `SUPABASE_URL`.
  - The allowed hosts add `render_host()`. The docs pages are served only in development.
- `backend/accountable/static.py` (new): serves `frontend/dist/` as `deploy.md` says: assets cached for a year, `index.html` with no caching for the app's addresses, and never the page for an `/api` path.
- `render.yaml` (new): one free web service. It lists the three Supabase settings with `sync: false` and sets `ACCOUNTABLE_TIMEZONE` to `America/New_York`.
- `backend/tests/test_static.py` (new), `backend/tests/test_hosts.py`.

### Part 10. Docs and the harness

- `docs/STATUS.md`:
  - How to run: the Supabase settings and where to find each one, adding people and their display names, `npm run dev:local`, and the stand-in's password.
  - Progress, phase by phase.
- `docs/TECH_STACK.md`: Supabase and Render are no longer "later".
- `AGENTS.md`: ui-check runs against `npm run dev:local`.
- `.claude/agents/ui-check.md`:
  - Start from `npm run dev:local` and sign in as a stand-in person.
  - The theme is now in the menu.
  - Check the sign-in screen, the top bar, the search results and the menu too.
  - Read `auth.md` and `search.md`.
- `docs/specs/testing.md`: each test row says what its test proves, from what each part reports.
- `docs/specs/auth.md`, `search.md`, `security.md` and `architecture.md`: only the departures listed under Risks. `docs/spec.md` changes only if its summary or index does.

**Not changing:** `models.py` already ignores unknown fields, so a request can't name who did something. Also unchanged: `errors.py`, `dashboard.py`, `pipeline.py`, CI (`.github/workflows/ci.yml`), `lefthook.yml`, `eslint.config.js`, `.gitleaks.toml` and `README.md`. The frontend gains no npm packages.

---

## Order of work

There are four phases. Each one ends with `npm run format`, then `npm run check` passing, and `docs/STATUS.md` updated. The first three are the order asked for. The fourth deploys what they built, because Render needs all three.

### Phase 1: Sign-in and the database

Parts 1, 2, 3, 4 and 5 start together, building against the agreed points above.

1. **Part 1:**
   - The settings in `config.py`.
   - The `people` table and the who columns in `schema.py`.
   - The first migration, `migrate.py` and first start.
   - `seed.py`'s `fill()` and its refusals.
   - Engines for Postgres.
   - `conftest.py`'s template database and its sign-in wiring.
   - `test_migrations.py`, plus `test_seed.py` and `test_persistence.py` updated.
2. **Part 2:**
   - `tokens.py` first, since `conftest.py` imports it.
   - Then `auth.py`, `people.py`, the dependency on every route, and `GET /me`.
   - Who is recorded in each record module, and `by` in the timelines.
   - The lock during a move.
   - `test_auth.py` and `test_who.py`, and the existing tests brought in line.
3. **Part 3:** `lib/auth.ts`, the sign-in screen, the token in the API client, the gate in `App.tsx`, clearing the cache, and the signed-in default in `test/setup.ts`.
4. **Part 4:** the new fields in `types.ts`, `RecordWho` on the three record pages, and who on timeline entries and in recent activity.
5. **Part 5:**
   - The stand-in, `env.mjs`, `npm run dev` with `.env`, and `npm run dev:local`.
   - Stripping the settings in `steps.mjs`, and the 401 counting as up in `wait-for-api.mjs`.
   - The end-to-end harness signed in through the stand-in.
   - `auth.spec.ts` without the sign-out tests, which need the menu, and the sign-in screen in `pages.spec.ts`.
6. **Part 4:** `people.spec.ts`, once Parts 2, 3 and 5 are in.
7. **The person sets up Supabase:**
   - In the project, check that the JWT signing keys are ECC (P-256).
   - Turn off sign-ups: Authentication, Sign In / Providers, Allow new users to sign up.
   - Add two people, with access and display names (`STATUS.md`, Adding people).
   - Fill in `.env`. Claude Code can't edit it.
   - Run `npm run dev`: sign in, add and change a record, log an activity and check the names.
   - Check that Supabase's security advisor lists no table without row level security.
   - Check that someone added without access is refused with its message.

**Done when:** criteria 1, 3 and 7 pass, and criterion 2 passes apart from signing out, which comes with the menu. Until Phase 3 the only way to sign out is to clear the browser's storage.

### Phase 2: Search

1. **Part 1:** the SQLite `lower()` that folds every letter, in `db.py`.
2. **Part 6**, alongside step 1:
   - `search.py` and `test_search.py`.
   - `api/search.ts` and `SearchBox`.
   - `search.spec.ts`, and the search target in `speed.spec.ts`.
3. **Part 2:** the `GET /search` route in `api.py`.
4. **Part 7:** `TopBar` holding `SearchBox`, the shell's new spacing, the server-down message, and the top bar in `app.spec.ts`.

**Done when:** criterion 4 passes and the search meets its speed target at full volume.

### Phase 3: The user menu

1. **Part 8:**
   - System in `lib/theme.ts` and `index.html`.
   - Initials for a person in `format.ts`.
   - `UserMenu`.
   - `theme.spec.ts` rewritten.
2. **Part 7**, after step 1's `UserMenu` is in: `UserMenu` added to the top bar, the toggle taken out of the sidebar, and `ThemeToggle` deleted.
3. **Part 5:** the sign-out tests in `auth.spec.ts`: from the menu, in every open tab, with nothing of the last person's data shown.
4. **Part 10:** `ui-check.md` and `AGENTS.md`.

**Done when:** criteria 2 and 5 pass in full.

### Phase 4: Render, and finishing

1. **Part 1:** decision 10 in `clock.py`, and the time zone in `test_meta.py`.
2. **Part 9:** `create_app()`, `static.py`, the hosts, `render.yaml`, `test_static.py` and `test_hosts.py`.
3. **Part 5:** `build.mjs`, `start.mjs`, and the `build` and `start` scripts.
4. **The person:**
   - Runs `npm start` and goes through `testing.md`'s checks against Supabase (criterion 6).
   - Creates the Render service from `render.yaml`, enters the three settings, and does the same checks on the onrender.com address. Creating the service is outward-facing, so the person does it.
5. **Part 10:** `STATUS.md`, `TECH_STACK.md`, `testing.md`, and the spec departures.
6. **Then:**
   - The reviewer subagent reviews the branch, and the fixes are made.
   - ui-check checks `npm run dev:local` in both modes.
   - `docs/IMPROVE.md` is followed before the merge.

---

## Risks

1. **The Supabase project may not sign tokens with ES256.** Older projects sign with a shared HS256 secret and publish no key, so every token would be refused. Phase 1's Supabase step checks the project's JWT signing keys first. Moving a project to ECC keys is a setting in Supabase's dashboard.
2. **The stand-in can drift from real Supabase.** Every automated test signs in through it, so a wrong reply shape or claim would pass the tests and fail in use. It's built from Supabase Auth's documented replies, and only real Supabase can confirm them: the checks by hand at the end of Phase 1 and Phase 4.
3. **The display name may be hard to set.** Supabase's "Add user" dialog may not offer user metadata. If it doesn't, `STATUS.md` gives the one-line SQL to run in Supabase's SQL editor, which sets `display_name` in `raw_user_meta_data`. Either way, the hand check confirms that the name in the token shows in the app.
4. **The sample data sets its own ids.** On Postgres that leaves each id sequence at 1, so the first record anyone adds would clash with a sample record. `fill()` moves each sequence past the largest id with SQLAlchemy's `func.setval`. That makes it one of the named places where Postgres and SQLite differ, which `architecture.md` lists.
5. **Remembered people rows go stale.** Every end-to-end test reseeds the database under a running backend, and `npm run seed` can do the same under `npm run dev:local`. A backend that remembered "Priya's row exists" would then record changes against a row that's gone: names would be missing, and Postgres would refuse the foreign key.
   - Each change checks its person's row inside its own transaction.
   - What's remembered only saves the reads, and it's kept for each database, so a new test file starts afresh.
6. **The tests run only on SQLite.** The differences are kept few and named, and each has a guard:
   - **`lower()`:** it's registered as deterministic on every connection, so the unique name index and its queries always agree.
   - **Collation:** Postgres can sort `lower(name)` differently from SQLite, so search sorts its matches in Python.
   - **`FOR UPDATE`:** SQLite leaves it out.
   - **Foreign keys:** only Postgres enforces them.

   These are exercised against Supabase only in the hand checks.
7. **Supabase's Data API could reach `alembic_version`.** It's in the `public` schema like the other tables, so anyone with the publishable key could read it or delete it, breaking migrations. The first migration turns on row level security for it too, and the Phase 1 check uses Supabase's security advisor to confirm it.
8. **Unit tests must stay under a second.** Running Alembic for each of about 200 tests would be slow. So `conftest.py` migrates a template once per session and copies it, the test key is made once per session, and no test fetches keys.
9. **Requests can make the backend fetch keys too often.** Tokens naming made-up `kid`s would each trigger a fetch from Supabase. Fetches are limited to one a minute.
10. **The browser's clock is frozen in the end-to-end tests.** The expiry is worked out from the browser's time, as `auth.md` says, so a frozen clock still renews on time. The session the fixture hands over is dated from the frozen time.
11. **The browser calls the stand-in from another origin.** Without CORS replies, including to the preflight for the `apikey` and `content-type` headers, signing in would fail with a console error. `auth.spec.ts` covers it.
12. **gitleaks may flag the stand-in's test password or key.** They're chosen to read as obvious test values. If gitleaks flags one anyway, the person is asked before anything is added to `.gitleaks.toml`.
13. **Claude Code can't touch `.env`.** The guard blocks any shell command that names it. So `env.mjs` is tested by the person running `npm run dev`, and `dev:local`, the tests and the seed never read `.env` at all.
14. **Render may not have both Node and Python.** One service needs Node 24 to build the frontend and Python 3.12 with uv to run the backend.
    - The service uses Render's Python runtime, with uv and `.python-version`. The first deploy's build log checks `node --version`.
    - If Node is missing or too old, the build installs Node 24.
    - If that fails too, the fallback is a Dockerfile. That's a change of approach, so the person is asked first.
    - `render.yaml` sets no health-check path, because Render's checks may not use the service's host name and the host check would refuse them.
15. **Supabase's free session pooler allows few connections.** The pool stays small, about 5 connections plus 5 overflow, with `pool_pre_ping`.
16. **Old local database files will be refused.** Every `data/accountable.db` from before this change has tables but no migration record, so `npm run dev:local` refuses it with its message until `npm run seed` rebuilds it. `STATUS.md` says so.

**Where this plan departs from the spec.** These need agreeing before the build. Part 10 updates the spec to match.

- **Renewing a token in the end-to-end tests.** `auth.md` says a stand-in setting gives tokens a shorter life. But one stand-in serves every end-to-end test, so a short life would renew constantly in all of them. Instead the test hands the browser a session that expires a minute and a second from now, so it renews about a second later. The stand-in then needs no such setting. `lib/auth.test.ts` proves the timing with fake timers.
- **Fetching keys** at most once a minute for an unknown `kid` (`auth.md`, Worth knowing).
- **The people row is checked inside each change** (`auth.md`, Backend rules).
- **Search sorts and keeps its 5 in Python,** after one matching query per kind (`search.md`, Backend rules).
- **Row level security covers `alembic_version`** (`security.md`).
- **Moving the id sequences** joins the named differences between the two databases (`architecture.md`).
- **The repo layout** gains `scripts/env.mjs` and `scripts/build.mjs` (`architecture.md`).

---

## Proof

Every existing test keeps passing, signed in as Priya Shah, and the ones below are new or changed. Every unit test runs in under a second. No test reaches Supabase or the internet, and CI needs no secrets.

### Backend unit tests (pytest)

| File | Proves | Criterion |
|---|---|---|
| `test_auth.py` (new) | Every route under `/api`, listed from the app's own routes so a new one can't be missed, answers 401 "Sign in to continue." and changes nothing when the token is missing, malformed, signed by another key, expired by the real clock (with `ACCOUNTABLE_TODAY` set far off), or for another issuer or audience, or when it lacks `sub` or `email`. A good token is accepted, within the 30 seconds' leeway. The person comes from the token even when the body names someone else. A people row is added on the first request, updated when the name or email changes, and not rewritten when nothing has changed. Keys are fetched once, again for an unknown `kid`, and no more than once a minute, with the fetch stubbed. `GET /me` returns the person. A good token without access is refused with its own message and adds no one (decision 13). | 2 |
| `test_who.py` (new) | Who added and last changed each organization, contact, deal and activity, and who moved a deal, by drag and in the form. Decision 9's side effects (renumbering, unlinking and clearing a main contact) change nobody's `updated_by`. Replies give names, or the email for someone with no name. The sample data has no names. A change made after the seed rebuilt the tables still records its person. | 3 |
| `test_search.py` (new) | Part of a name in any case, letters beyond A to Z included. `%` and `_` match themselves. Nothing under two characters. At most 5 of each kind. Names that start with the text come first, then A to Z. The details each result carries. | 4 |
| `test_migrations.py` (new) | Alembic finds no difference between the migrations and `schema.py`. A new database gets the sample data once, and a start that fails half-way leaves it new. One that has its tables, even empty, never gets it. A file from before migrations is refused with its message. | 7 |
| `test_seed.py` | The sample data has no author. Seeding rebuilds through the migrations. `npm run seed` stops with its message and exit code 1 when `DATABASE_URL` points at Postgres, leaving the file untouched. `seed()` refuses a Postgres engine without connecting. | 7 |
| `test_persistence.py` | A missing file is created, migrated and filled. An existing one is left alone. | 7 |
| `test_meta.py` | Today in `ACCOUNTABLE_TIMEZONE` (decision 10), and in the computer's own time zone without it. | 6 |
| `test_static.py` (new) | The built app serves assets with a year's cache, and `index.html` with no cache for the app's addresses. `/api` paths never get the page. There are no docs pages. In development there's no frontend, and there are docs pages. | 6 |
| `test_hosts.py` | This computer's host names are answered, and Render's when `RENDER_EXTERNAL_HOSTNAME` is set. Any other host is refused. | 6 |

### Frontend unit tests (Vitest)

| File | Proves | Criterion |
|---|---|---|
| `lib/auth.test.ts` (new) | Signing in, and the message for each of Supabase's replies: wrong password, too many tries, and unreachable. Renewing a minute before the expiry and on opening when it has passed, with fake timers. Requests waiting on a renewal. Sharing the session between tabs. Signing out. A failed renewal ending the session with its message. | 2 |
| `components/SignIn.test.tsx` (new) | The fields, the messages for empty fields with nothing sent, the button while signing in, each error message, and the page that was asked for opening afterwards. | 2 |
| `api/client.test.ts` | The token on every request, nothing sent while signed out, a 401 ending the session, and the new server-down message. | 2 |
| `api/queryClient.test.ts` | No retry on a 401, and the whole cache cleared when the session ends. | 2 |
| `App.test.tsx`, `main.test.tsx` | Signed out, every address shows the sign-in screen and nothing is sent to `/api`. Signed in, every address works as before. | 2 |
| `pages/OrganizationPage.test.tsx`, `ContactPage.test.tsx`, `DealPage.test.tsx` | Who added and last changed the record, "Last changed by" only once someone has, and "Added with the sample data." | 3 |
| `components/Timeline.test.tsx`, `dashboard/RecentActivity.test.tsx` | The name after each entry's time, and none for the sample data. | 3 |
| `components/SearchBox.test.tsx` (new) | Nothing under two characters. The three groups with their details. The empty message. Opening a record by click and by Enter. Up, Down and two Escapes. An older reply never replacing a newer one. | 4 |
| `lib/theme.test.ts` | System by default and for an unknown value. System following the device and its changes. Choosing each of the three. Saving the choice. Carrying on when storage fails. | 5 |
| `components/UserMenu.test.tsx` (new) | The initials, name and email, or just the email. The three theme choices with the current one checked. Choosing one. Sign out. Opening, moving and closing from the keyboard. | 2, 5 |
| `lib/format.test.ts` | A person's initials, from the email when there's no name. | 3 |
| `components/AppShell.test.tsx`, `components/ServerDown.test.tsx`, `components/Sidebar.test.tsx` | The top bar on every page, the new server-down message, and the sidebar without a toggle. | 2 |

`ThemeToggle.test.tsx` goes with the toggle. Its cases move to `lib/theme.test.ts` and `UserMenu.test.tsx`.

### End-to-end tests (Playwright, against the stand-in)

| File | Proves | Criterion |
|---|---|---|
| `auth.spec.ts` (new) | Signed out, every section shows the sign-in screen and every API route refuses. Signing in opens the address that was asked for. The wrong-password message, with its 400 named. Staying signed in after a reload. Renewing a token near its expiry, and one already expired on opening. Signing out from the menu in every open tab, with none of the last person's data showing for the next one. Someone who can sign in but has no access is refused and told why (decision 13). | 2 |
| `people.spec.ts` (new) | Priya adds a record and logs an activity, then Tom edits it and moves a deal. Each record page, timeline and recent activity shows the right names, Jo shows as their email, and the sample data shows no name. | 3 |
| `search.spec.ts` (new) | Finding an organization, a contact and a deal by part of a name in any case, from more than one page. Opening a result by click and by keyboard. The empty message. | 4 |
| `theme.spec.ts` | System by default and for an unknown saved value, following the device's setting and its change while open. Light and Dark from the menu. The choice kept after a reload, on another page, and after signing out. No flash of the other mode, the sign-in screen included. The menu, the search results and the sign-in screen in dark mode, with a clean console. | 5 |
| `app.spec.ts` | The top bar on every page, and the server-down message. | 2 |
| `pages.spec.ts` | The sign-in screen as well as every section, with a clean console and the brand fonts. | 2 |
| `speed.spec.ts` | The top bar's search shows its results within 0.3 seconds at full volume. | 4 |

### Checked by hand

No test may reach Supabase, so these are done by the person:

- **Criterion 1:** `npm run check` passes with the settings filled in `.env` and the computer offline.
- **Criterion 6:** `npm start`, signed in as a real person, then the same on Render after the deploy. Sign in and out, add, edit and move, search, choose each theme, and check the names on records and timelines.
- **Row level security:** Supabase's security advisor shows it on every table, `alembic_version` included.
- **Who gets in:** Supabase's sign-ups are off, and someone added without access is refused with its message (decision 13).
- **The look:** ui-check and a person's look in Chrome, in both modes: the sign-in screen, the top bar, the search results and the menu.
