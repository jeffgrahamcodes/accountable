# Spec: Architecture

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers how Accountable is built: its parts, the team's today (decision 10), the repo layout, the libraries, the conventions both ends follow, and the parts of the data model, backend rules, API and frontend that every area shares.

## Decisions

10\. **The team's today.** Today used to be the computer's local date, which is right on a laptop. On Render the server's clock runs in UTC, so today would turn over at 7 PM in New York and 4 PM in California, in winter. A deal won at 8 PM in New York would get tomorrow's close date, and follow-ups would turn overdue hours early. So today is the date in the team's time zone, set by `ACCOUNTABLE_TIMEZONE` as an IANA name. The team works in Eastern time, so `render.yaml` sets it to `America/New_York`. Without it, as in development and the tests, it's the computer's own time zone, as before.

### Smaller rules

- **Today** is the date and time in the team's time zone (decision 10). Overdue follow-ups, late deals, this month, the last 30 days, the last 12 months and the close date on Won or Lost all use it. Times still show in each browser's own time zone.
- **Two people, or two tabs:** the last save wins, and the others see it on their next refresh. The theme belongs to each browser, and another tab shows a new choice on its next refresh.

### Worth knowing

- **No raw SQL, and foreign keys.** SQLite doesn't enforce foreign keys unless a raw setting is sent on each connection, so the backend applies every delete rule itself, in one transaction, with SQLAlchemy Core. Postgres enforces the declared foreign keys as well, so a race the backend's own checks miss, such as a deal added to an organization while someone else deletes it, is refused with 409 rather than saving a broken link.
- **Two databases, one code path.** The backend runs the same SQLAlchemy Core statements on Postgres and SQLite. The tests run on SQLite only, so the places where the two differ are kept few and named: how a connection is made, migrations, row level security (`security.md`), search's `lower()` (`search.md`), holding the board during a change to card places (`pipeline.md`), and moving each id sequence past the sample data's ids, which it sets itself (`sample-data.md`).

---

# Part 2: Design

## Architecture

```
Browser (React app)  ------------------------>  Supabase Auth (signing in)
   |  page requests, and /api/* with the access token
Vite dev server  http://localhost:5173  (development and the tests)
   |  /api/*
FastAPI backend  http://127.0.0.1:8000  (on Render it also serves the built app)
   |  SQLAlchemy Core
Postgres on Supabase, or a SQLite file for npm run dev:local and the tests
```

- **The frontend** is a single-page React app. It gets all its data from the backend's JSON API under `/api`, and signs in with Supabase Auth directly. The team uses the built app, which FastAPI serves on Render and with `npm start` (`deploy.md`). Development and the tests use Vite's dev server, whose proxy passes `/api` to the backend, so there's one address to open and no cross-origin setup either way.
- **The backend** listens on 127.0.0.1 in development and with `npm start`, and on Render's port on Render. It answers only requests addressed to its own host names, and only with a valid token (see `security.md` and `auth.md`).
- **The rules live in the backend:** probabilities, close dates, stage-change entries, places in columns, delete rules, lateness, follow-up windows, every dashboard figure, search, and who did what. The frontend works out only what it must show instantly, which is the board's totals while a card moves. It works them out the same way.
- **Today.** The backend works out today from the clock in the team's time zone (decision 10), unless `ACCOUNTABLE_TODAY` is set, which the tests use. `GET /api/meta` gives the frontend today's date and the stages with their usual probabilities, so the frontend has no second copy of them.

### Repo layout

```
package.json            npm scripts; frontend/ is an npm workspace
pyproject.toml, uv.lock
render.yaml             Render's description of the web service
scripts/dev.mjs         first-run installs, then starts both servers: on Supabase, or with --local on the local file and the stand-in sign-in
scripts/env.mjs         reads the Supabase settings from the environment or .env, for the commands that use Supabase
scripts/build.mjs       npm run build: builds the frontend into frontend/dist/
scripts/start.mjs       npm start: builds the frontend and runs the built app the way Render does
scripts/stand-in-auth.mjs  a stand-in for Supabase Auth, for npm run dev:local and the end-to-end tests
scripts/wait-for-api.mjs  waits for the backend, so the browser opens on a working app
scripts/steps.mjs       runs commands in turn and prints a PASS or FAIL summary
scripts/test.mjs        npm test: the three test suites
scripts/check.mjs       npm run check: the code checks, then the test suites
eslint.config.js, .prettierrc.json, .gitleaks.toml  the frontend lint and format rules, and the secrets scan
lefthook.yml            the git pre-commit hook
.claude/agents/         Claude Code's subagents: reviewer and ui-check
.claude/hooks/          Claude Code's hooks: check:quick when a turn ends, the .env guard, and the subagents' guards
.github/workflows/ci.yml  CI: gitleaks, then npm run check:quick, on every push
backend/accountable/    the FastAPI app: database, rules, API, sign-in checks, sample data
backend/migrations/     Alembic's migrations
backend/tests/          pytest
frontend/               the React app, with its Vitest tests beside the code
frontend/dist/          the built frontend (git-ignored)
frontend/src/styles/tokens.css  every color in the app, with a light and a dark value
e2e/                    Playwright Test
data/                   the local database file (git-ignored)
docs/spec.md            the spec in summary, with an index of the area files
docs/specs/             the spec's detail, one file per product area
docs/changes/<branch>/  each change's intent.md and plan.md
docs/mockups/           the mockups, the reference for the look
```

## Libraries

| Need | Library |
|---|---|
| Routing | React Router 7 |
| Fetching, caching and instant updates | TanStack Query |
| Tables: sort, filter, search | TanStack Table 8 |
| Drawing only the rows on screen | TanStack Virtual |
| Drag-and-drop board | dnd-kit (core and sortable) |
| Charts | Recharts |
| Dialogs, menus, popovers, tooltips, checkboxes | Radix UI primitives, styled to the brand |
| Searchable pickers and the search box's results | cmdk, inside a Radix popover |
| Forms and validation | React Hook Form with Zod |
| Dates | date-fns |
| Icons | Lucide |
| Short messages | Sonner |
| Signing in | Supabase Auth's REST API, called with `fetch`: no library |
| Fonts, bundled with the app | Fontsource: Instrument Sans, Instrument Serif, JetBrains Mono |
| Styling | CSS Modules, with the brand in CSS custom properties, in a light and a dark set |
| Running both servers | concurrently |
| API, and serving the built frontend | FastAPI with Pydantic, served by Uvicorn |
| Database | SQLAlchemy Core, on Postgres through psycopg 3 and on SQLite |
| Migrations | Alembic |
| Checking tokens | PyJWT, with its `crypto` extra |
| Sample people's names and phone numbers | Faker, with a fixed seed |
| Tests | pytest with FastAPI's TestClient (on `httpx2`); Vitest with Testing Library; Playwright Test using installed Chrome |

- **Pinned versions.** React Router stays on 7 and TanStack Table on 8. Their newer majors are on npm, and Table 9 rewrote its API.
- **`httpx2`, not `httpx`,** because the current Starlette warns that `httpx` is deprecated for the TestClient.
- **psycopg 3** because SQLAlchemy needs a driver to reach Postgres. **Alembic** because SQLAlchemy's own tools can create tables but not change them. **PyJWT** because Python's standard library can't check an ES256 signature.
- **No Supabase library.** The frontend makes three requests to Supabase Auth and the backend checks tokens against published keys, so neither needs Supabase's client.

The colors are CSS custom properties, so dark mode is a second set of values, not a restyle. Dark mode needs no new library.

## Conventions

Both ends follow these.

- **Two kinds of time.**
  - Business times come from the app's clock, which may be frozen: today, activity times, stage-change times and close dates.
  - `created_at` and `updated_at` always come from the real clock. They're never shown, and they record the order things were saved in.
- **The API's JSON.**
  - Field names are snake_case, and the frontend types use them as they are.
  - Dates are `YYYY-MM-DD`. Times are ISO 8601 in UTC with a `Z`. The frontend shows them in local time.
  - Every error is `{"message": "...", "fields": {"name": "Enter a name"}}`, with `fields` only on 422.
- **Expected revenue.**
  - A deal's expected revenue is `(value × probability + 50) ÷ 100`, using integer division, in whole dollars. Halves round up.
  - A group's expected revenue is the sum of its open deals' expected revenue, so a column's total always equals the sum of its cards.
  - Python and TypeScript both use integer arithmetic for this. Python's `round()` rounds halves to even, so it's never used.
- **No failed requests in normal use.** Chrome logs every 4xx or 5xx reply as a console error, and the app must have a clean console. The frontend therefore checks everything it can before sending:
  - required fields and ranges
  - a duplicate organization name, against the organizations it has already loaded
  - the main contact, which the picker limits to the organization's contacts
  - an organization that still has deals, whose delete is never sent
  - a session, so nothing goes to `/api` while signed out, and a token renewed before it expires

  The backend still enforces every rule, for safety and for races between two tabs or two people. A wrong password at sign-in is the one failed request a person can cause (`auth.md`).
- **Refetching after a change.** Every successful change marks every query stale, so whatever is on screen refetches. The exceptions are a deleted record's own queries, which would only fail now, and the instant updates below.
- **Instant updates.** Moving a card and marking a follow-up done or not done update the screen at once, and put it back if the save fails. They follow TanStack Query's pattern for this:
  - Changes of the same kind share a mutation `scope`, so they're sent one at a time, in order.
  - Starting one cancels any fetch of the same data that's in flight.
  - Each remembers only its own change, so a failure undoes that change alone and leaves the ones after it on screen.
  - The data is refetched only when no change of that kind is still waiting. A refetch from one drag can then never overwrite the next drag.
- **Animations** time themselves with `requestAnimationFrame`'s timestamps, never `Date.now()`, which is frozen in the end-to-end tests.

## Data model

All tables have `id` (integer primary key), `created_at` and `updated_at`, apart from `people`, whose `id` is the Supabase user id (`auth.md`). Times are stored in UTC and shown in local time. Close dates and follow-up dates are plain dates.

Indexes cover every foreign key, `deals (stage, position)`, `activities.occurred_at`, `activities.follow_up_date` and `stage_changes.changed_at`. Check constraints hold the allowed values and the one-of rule for activities. On Postgres, every table has row level security turned on, with no policies (`security.md`). Alembic keeps its own `alembic_version` table.

## Backend rules

Each change happens in one transaction. Before anything else, every request's token is checked and its person found (`auth.md`).

## API

Everything is JSON under `/api`, and every route needs the signed-in person's token (`auth.md`).

| Method and path | What it does |
|---|---|
| `GET /meta` | Today's date, and the stages with their labels and usual probabilities |

Errors:

- 401 for a missing, invalid or expired token: "Sign in to continue."
- 401 for a good token from someone not given access (decision 13): "This account hasn't been given access to Accountable. Ask whoever runs it to add you."
- 503 when the keys to check a token can't be fetched from Supabase: "Can't check your sign-in just now. Try again in a moment."
- 422 for invalid input, with a message for each field.
- 404 for a record that doesn't exist.
- 409 for a duplicate organization name, such as "An organization called Harbor Point Logistics already exists.", a blocked delete, or a link to a record someone else has just deleted.

Every error carries a plain-English message the frontend can show as it is.

## Frontend

- **Data.** TanStack Query fetches everything, with the refetch and instant-update rules in Conventions. A failed fetch is retried twice when the server can't be reached, then the app shows the server-down message. A 401 reply isn't retried: it ends the session, unless the session has moved on since the request went out (`auth.md`).
- **No React StrictMode.** Development and the tests run on the dev server, where StrictMode renders everything twice. At full volume that doubled the time for the board's totals to change after a drop.
- **Vite** warms up the app's entry files when it starts, and pre-bundles every library, so it never reloads the page mid-session to bundle one.
- **Shared components:**
  - DataTable, one for all three tables
  - RecordDialog, a form per record type
  - DeleteDialog
  - Timeline and LogActivity
  - StageChip and StatusChip
  - Money and DateText, which hold the formats
  - The four dashboard charts
  - SignIn, the sign-in screen
  - TopBar, holding SearchBox and UserMenu
