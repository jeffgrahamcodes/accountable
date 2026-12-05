# Spec: Architecture

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers how Accountable is built: its parts, the repo layout, the libraries, the conventions both ends follow, and the parts of the data model, backend rules, API and frontend that every area shares.

## Decisions

### Smaller rules

- **Today** is the computer's local date and time zone. Overdue follow-ups, late deals, this month, the last 30 days, the last 12 months and the close date on Won or Lost all use it.
- **Two browser tabs:** the last save wins, and the other tab shows it on its next refresh. The same goes for switching between light and dark mode.

### Worth knowing

- **No raw SQL.** SQLite doesn't enforce foreign keys unless a raw setting is sent on each connection, so the backend applies every delete rule itself, in one transaction, with SQLAlchemy Core. The foreign keys are still declared, ready for Supabase's Postgres later.

---

# Part 2: Design

## Architecture

```
Browser (React app)
   |  page requests, and /api/* passed through by Vite's proxy
Vite dev server  http://localhost:5173
   |  /api/*
FastAPI backend  http://127.0.0.1:8000
   |  SQLAlchemy Core
SQLite file  data/accountable.db
```

- **The frontend** is a single-page React app. It gets all its data from the backend's JSON API under `/api`. Vite's proxy passes `/api` to the backend, so there's one address to open and no cross-origin setup. People always run it on Vite's dev server, and the tests use the dev server too.
- **The backend** listens on 127.0.0.1 only, and answers only requests addressed to this computer (see `security.md`).
- **The rules live in the backend:** probabilities, close dates, stage-change entries, places in columns, delete rules, lateness, follow-up windows and every dashboard figure. The frontend works out only what it must show instantly, which is the board's totals while a card moves. It works them out the same way.
- **Today.** The backend works out today from the computer's clock, unless `ACCOUNTABLE_TODAY` is set, which the tests use. `GET /api/meta` gives the frontend today's date and the stages with their usual probabilities, so the frontend has no second copy of them.

### Repo layout

```
package.json            npm scripts; frontend/ is an npm workspace
pyproject.toml, uv.lock
scripts/dev.mjs         first-run installs, then starts both servers
scripts/wait-for-api.mjs  waits for the backend, so the browser opens on a working app
scripts/steps.mjs       runs commands in turn and prints a PASS or FAIL summary
scripts/test.mjs        npm test: the three test suites
scripts/check.mjs       npm run check: the code checks, then the test suites
eslint.config.js, .prettierrc.json, .gitleaks.toml  the frontend lint and format rules, and the secrets scan
lefthook.yml            the git pre-commit hook
.claude/agents/         Claude Code's subagents: reviewer and ui-check
.claude/hooks/          Claude Code's hooks: check:quick when a turn ends, the .env guard, and the subagents' guards
.github/workflows/ci.yml  CI: gitleaks, then npm run check:quick, on every push
backend/accountable/    the FastAPI app: database, rules, API, sample data
backend/tests/          pytest
frontend/               the React app, with its Vitest tests beside the code
frontend/src/styles/tokens.css  every color in the app, with a light and a dark value
e2e/                    Playwright Test
data/                   the database file (git-ignored)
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
| Searchable pickers | cmdk, inside a Radix popover |
| Forms and validation | React Hook Form with Zod |
| Dates | date-fns |
| Icons | Lucide |
| Short messages | Sonner |
| Fonts, bundled for offline use | Fontsource: Instrument Sans, Instrument Serif, JetBrains Mono |
| Styling | CSS Modules, with the brand in CSS custom properties, in a light and a dark set |
| Running both servers | concurrently |
| API | FastAPI with Pydantic, served by Uvicorn |
| Database | SQLAlchemy Core with SQLite |
| Sample people's names and phone numbers | Faker, with a fixed seed |
| Tests | pytest with FastAPI's TestClient (on `httpx2`); Vitest with Testing Library; Playwright Test using installed Chrome |

- **Pinned versions.** React Router stays on 7 and TanStack Table on 8. Their newer majors are on npm, and Table 9 rewrote its API.
- **`httpx2`, not `httpx`,** because the current Starlette warns that `httpx` is deprecated for the TestClient.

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

  The backend still enforces every rule, for safety and for races between two tabs.
- **Refetching after a change.** Every successful change marks every query stale, so whatever is on screen refetches. The exceptions are a deleted record's own queries, which would only fail now, and the instant updates below.
- **Instant updates.** Moving a card and marking a follow-up done or not done update the screen at once, and put it back if the save fails. They follow TanStack Query's pattern for this:
  - Changes of the same kind share a mutation `scope`, so they're sent one at a time, in order.
  - Starting one cancels any fetch of the same data that's in flight.
  - Each remembers only its own change, so a failure undoes that change alone and leaves the ones after it on screen.
  - The data is refetched only when no change of that kind is still waiting. A refetch from one drag can then never overwrite the next drag.
- **Animations** time themselves with `requestAnimationFrame`'s timestamps, never `Date.now()`, which is frozen in the end-to-end tests.

## Data model

All tables have `id` (integer primary key), `created_at` and `updated_at`. Times are stored in UTC and shown in local time. Close dates and follow-up dates are plain dates.

Indexes cover every foreign key, `deals (stage, position)`, `activities.occurred_at`, `activities.follow_up_date` and `stage_changes.changed_at`. Check constraints hold the allowed values and the one-of rule for activities.

## Backend rules

Each change happens in one transaction.

## API

Everything is JSON under `/api`.

| Method and path | What it does |
|---|---|
| `GET /meta` | Today's date, and the stages with their labels and usual probabilities |

Errors:

- 422 for invalid input, with a message for each field.
- 404 for a record that doesn't exist.
- 409 for a duplicate organization name, such as "An organization called Harbor Point Logistics already exists.", or a blocked delete.

Every error carries a plain-English message the frontend can show as it is.

## Frontend

- **Data.** TanStack Query fetches everything, with the refetch and instant-update rules in Conventions. A failed fetch is retried twice when the server can't be reached, then the app shows the server-down message.
- **No React StrictMode.** People only run the dev server, where StrictMode renders everything twice. At full volume that doubled the time for the board's totals to change after a drop.
- **Vite** warms up the app's entry files when it starts, and pre-bundles every library, so it never reloads the page mid-session to bundle one.
- **Shared components:**
  - DataTable, one for all three tables
  - RecordDialog, a form per record type
  - DeleteDialog
  - Timeline and LogActivity
  - StageChip and StatusChip
  - Money and DateText, which hold the formats
  - The four dashboard charts
  - ThemeToggle, at the bottom of the sidebar
