# Plan: building the Accountable MVP

This plan builds what `docs/intent.md` asks for and `docs/spec.md` specifies. The spec is the source of truth for behavior and look. This plan says which files to make, in what order, what could go wrong and which tests prove it works. Where the spec leaves a detail open, the plan decides it under "Conventions" below, so the frontend and backend agree.

The look follows the brand skill in `.claude/skills/brand/` and the chosen design in the spec:

- The shell and dashboard follow mockup A: `docs/mockups/a-dashboard.html` and `.png`.
- The board follows mockup C: `docs/mockups/c-pipeline.html` and `.png`, inside A's shell.
- `docs/mockups/tokens.css` already holds the brand tokens as CSS custom properties.

## Files that change

Nothing exists yet apart from the docs, so almost every file is new. `README.md` stays as it is (`docs/TECH_STACK.md` says so). `.gitignore` already covers `*.db`, `tmp/`, `node_modules/`, `.venv/` and the Playwright output, so it doesn't change.

```
package.json                  npm workspace root; scripts dev, seed, test, test:backend, test:frontend, test:e2e
package-lock.json             written by npm
pyproject.toml                Python 3.12 project "accountable"; hatchling builds backend/accountable; pytest settings
uv.lock                       written by uv
.python-version               3.12

scripts/
  dev.mjs                     first-run installs, then starts both servers with concurrently
  wait-for-api.mjs            waits until GET /api/meta answers, so the browser opens on a working app
  test.mjs                    runs the three suites in turn, prints a summary, exits 1 if any failed

backend/accountable/
  __init__.py
  config.py                   database path, ports and environment settings
  clock.py                    today() and now(), honoring ACCOUNTABLE_TODAY
  stages.py                   the six stages: keys, labels, usual probabilities, open and closed sets
  schema.py                   the five tables, indexes and check constraints (SQLAlchemy Core)
  db.py                       engine, connections, creating the file and tables, first-start seeding
  models.py                   Pydantic request and response models, with plain-English messages
  errors.py                   the error shape and handlers for 404, 409 and 422
  money.py                    expected revenue in whole dollars, the shared rounding rule
  organizations.py            queries and changes for organizations, including delete rules
  contacts.py                 the same for contacts
  deals.py                    the same for deals: stage rules, positions, the main contact rule
  activities.py               logging, editing, marking done and deleting activities
  timelines.py                deal, contact and organization timelines
  pipeline.py                 the board: open deals and deals closed in the last 30 days
  dashboard.py                every dashboard figure
  seed_data.py                word lists: organization names, industries, job titles, activity texts
  seed.py                     seed(size), and the command line for npm run seed
  api.py                      FastAPI routers for everything under /api
  main.py                     the app: routers, error handlers, startup

backend/tests/
  conftest.py                 a fresh database file per test, a fixed today, a TestClient, small record builders
  test_meta.py
  test_records.py
  test_validation.py
  test_main_contact.py
  test_deletes.py
  test_stage_changes.py
  test_positions.py
  test_activities.py
  test_timelines.py
  test_dashboard.py
  test_seed.py
  test_persistence.py

frontend/
  package.json                React, Vite, TypeScript, the libraries in the spec, Vitest
  index.html                  links the favicon, so Chrome never logs a 404 for one
  public/favicon.svg          the mark: three narrowing bars in Sea Green, Marigold and Coral
  vite.config.ts              port 5173, the /api proxy to ACCOUNTABLE_API_PORT, warmup and pre-bundled
                              libraries, the Vitest setup
  tsconfig.json
  src/main.tsx                fonts, global styles, QueryClient, router, Toaster
  src/test/setup.ts           Testing Library matchers, and the browser features jsdom lacks that
                              cmdk and Radix need: ResizeObserver, scrollIntoView, pointer capture
  src/App.tsx                 routes for every address in the spec
  src/styles/tokens.css       brand tokens, copied from docs/mockups/tokens.css
  src/styles/global.css       base type, focus ring, reduced motion
  src/api/client.ts           fetch wrapper: error messages, server-unreachable detection
  src/api/types.ts            types for every API reply
  src/api/hooks.ts            TanStack Query hooks for each endpoint and each change
  src/lib/format.ts           money, short money, dates, timeline times
  src/lib/expected.ts         expected revenue, the same rule as backend/accountable/money.py
  src/lib/board.ts            moving a card between columns, and column and board totals
  src/lib/rowText.ts          the searchable text of a table row
  src/components/             AppShell, Sidebar, PageHeader, ServerDown, DataTable, RecordDialog,
                              OrganizationForm, ContactForm, DealForm, ActivityForm, Picker,
                              DeleteDialog, Timeline, LogActivity, StageChip, StatusChip, LateLabel,
                              StageProgress, Money, DateText, FigureTile, EmptyState, CountUp
  src/pages/                  Dashboard, Organizations, OrganizationPage, Contacts, ContactPage,
                              Deals, DealPage, Pipeline
  src/dashboard/              RevenueLine, WonLostBars, Funnel, OpenPipeline, FollowUps, RecentActivity
  src/pipeline/               Board, Column, DealCard, useBoardMove
  each of the above has a CSS Module beside it, and the tests sit beside the code they test

e2e/
  playwright.config.ts        installed Chrome, one worker, its own servers, ports and database
  fixtures.ts                 console guard, fixed browser clock, fresh sample data before every test
  app.spec.ts
  organizations.spec.ts
  contacts.spec.ts
  deals.spec.ts
  pipeline.spec.ts
  timelines.spec.ts
  dashboard.spec.ts
  pages.spec.ts
  speed.spec.ts

docs/STATUS.md                updated at the end of each phase, and with how to run the app
docs/plan.md                  this file
```

## Order of work

Work through the phases in order. Each phase ends with its tests passing and `docs/STATUS.md` updated. The backend comes first so the frontend is built against real data from the start. The board, the riskiest part, comes after the shared frontend pieces it depends on and before the dashboard, so there's time to get it right.

### Conventions

These settle details the spec leaves open. Both ends follow them.

- **Ports.** Development uses backend `127.0.0.1:8000` and Vite `5173`. The end-to-end tests use `8100` and `5180`, so `npm test` works while `npm run dev` is running. Every port is strict: if it's taken, the server stops with a message saying which port, rather than moving to another.
- **Environment settings:**
  - `ACCOUNTABLE_DB` is the database file. It defaults to `data/accountable.db`. A relative path is taken from the repo root, whatever folder the process starts in, and the folder is created if it's missing.
  - `ACCOUNTABLE_TODAY` is a local date and time, such as `2026-12-03T15:00:00`. It freezes the backend's clock at that moment, as Playwright's `setFixedTime` freezes the browser's. Every "now" in a test is then the same instant at both ends, and tests can check times exactly.
  - `ACCOUNTABLE_API_PORT` tells Vite's proxy where the backend is. It defaults to 8000.
  - These are never set inline in an npm script, as in `X=1 command`, because Windows' `cmd` can't run that. The Node scripts and the Playwright config pass them instead.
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
- **Funnel stage reached** (decision 2):
  - An open deal reached its current stage. A won deal reached Won.
  - A lost deal reached the stage it was lost from: the `from_stage` of its latest move to Lost. A deal created straight into Lost has no stage change, so it counts as reaching New.
  - A deal counts at every stage up to the one it reached, so a skipped stage counts as passed.
  - Only open deals and deals closed in the last 12 months are counted.
- **Positions.** Moving a card renumbers the columns it left and joined, from 0 at the top, with no gaps. New deals, and deals whose stage is changed in the form, go to position 0.
- **Timeline order.** Entries are newest first by their time. Ties, which are common under a frozen clock, go to the entry saved later (by `created_at`, then id). So a deal moved and then an activity logged at the same instant show the activity on top.
- **No failed requests in normal use.** Chrome logs every 4xx or 5xx reply as a console error, and the app must have a clean console. The frontend therefore checks everything it can before sending:
  - required fields and ranges
  - a duplicate organization name, against the organizations it has already loaded
  - the main contact, which the picker limits to the organization's contacts
  - an organization that still has deals, whose delete is never sent
  The backend still enforces every rule, for safety and for races between two tabs.
- **Refetching after a change.** Every successful change marks every query stale, so whatever is on screen refetches. Fine-grained invalidation was decided against (see Risks).
- **Instant updates.** Moving a card and marking a follow-up done update the screen at once, and put it back if the save fails. They follow TanStack Query's pattern for this:
  - Changes of the same kind share a mutation `scope`, so they're sent one at a time, in order.
  - Starting one cancels any fetch of the same data that's in flight.
  - The data is refetched only when no change of that kind is still waiting. A refetch from one drag can then never overwrite the next drag.
- **Delete dialogs** fetch the record when they open, to get the real counts of linked records. The lists stay lean.

### Phase 1: Skeleton, the one command and the test harness

Get the riskiest plumbing working first: one command on any OS, and `npm test` running three suites.

1. Root `package.json` with `frontend/` as an npm workspace.
   - Dev dependencies: `concurrently` and `@playwright/test`.
   - Scripts:
     - `dev`: `node scripts/dev.mjs`
     - `seed`: `uv run python -m accountable.seed`
     - `test`: `node scripts/test.mjs`
     - `test:backend`: `uv run pytest`
     - `test:frontend`: `npm test -w frontend`
     - `test:e2e`: `playwright test -c e2e/playwright.config.ts`
2. `pyproject.toml` for Python 3.12. It uses hatchling, packaging `backend/accountable` so `uv sync` installs it editable.
   - Dependencies: FastAPI, Uvicorn, SQLAlchemy, Pydantic and Faker. Dev group: pytest and httpx.
   - pytest's `testpaths` is `backend/tests`.
   - Run `uv lock` to write `uv.lock`.
3. Backend skeleton: `config.py`, `clock.py`, `stages.py`, `errors.py`, `main.py` with `GET /api/meta`, and `api.py`.
4. Frontend skeleton:
   - Vite, React and TypeScript, with React Router 7. Version 7 avoids version 6's future-flag warnings in the console.
   - The fonts come from Fontsource (Instrument Sans, Instrument Serif and JetBrains Mono), imported in `main.tsx` so they work offline.
   - `tokens.css` and `global.css`.
   - The `AppShell` with mockup A's white sidebar: the mark, the product name, the serif tagline, and the five sections under Sales with the current one marked.
   - A placeholder page for every address in the spec.
   - The QueryClient, and the `ServerDown` message from the spec.
   - `public/favicon.svg`, linked from `index.html`.
   - `vite.config.ts`:
     - `server.warmup` prepares the app's entry files when the server starts.
     - `optimizeDeps.include` lists every library, so Vite never finds a new one on first use and reloads the page mid-session or mid-test.
5. `scripts/dev.mjs`, which uses only Node's built-in modules until the installs are done:
   - Runs `npm install` when `node_modules` is missing or older than `package-lock.json`.
   - Runs `uv sync` when `.venv` is missing or older than `uv.lock`. A missing Node.js or uv gets a plain message pointing to `docs/STATUS.md`.
   - Starts two commands with concurrently: the backend (`uv run uvicorn accountable.main:app --host 127.0.0.1 --port 8000`), and `node scripts/wait-for-api.mjs && npm run dev -w frontend -- --open`.
   - Ctrl+C stops both. If either stops, the other stops too.
6. `scripts/test.mjs` runs the backend, frontend and end-to-end suites in that order, even after a failure. It prints which passed and exits 1 if any failed.
7. `e2e/playwright.config.ts`:
   - `channel: 'chrome'`, one worker and no retries.
   - Two `webServer` entries on ports 8100 and 5180, with:
     - `cwd` set to the repo root, because Playwright otherwise starts them in `e2e/`
     - `ACCOUNTABLE_DB=tmp/e2e.db` and `ACCOUNTABLE_TODAY=2026-12-03T15:00:00`, passed through `env`
     - `reuseExistingServer: false`
     - the backend counted as ready when `/api/meta` answers
   - A missing `tmp/e2e.db` is seeded when the backend first starts, so no global setup is needed.
8. `e2e/fixtures.ts`:
   - It fails a test on any console error, console warning or page error.
     - A test that causes a failed request on purpose, such as a failing move or a stopped server, names the messages it expects, and only those are let through.
   - It fixes the browser clock with `page.clock.setFixedTime()` at the same moment as `ACCOUNTABLE_TODAY`. That fixes `Date` and leaves the timers dnd-kit and animations use running normally. `page.clock.install()` would replace every timer with a fake one, which is more than these tests need.
   - It runs the seed command against `tmp/e2e.db` before every test, automatically. Every test then starts from the same sample data, whatever ran before it, the full-volume speed test included.
9. One smoke test per suite, so `npm test` is green from the start.
10. `docs/STATUS.md` gets "How to run": install Node.js 24 or later and uv once, then `npm run dev`. Also `npm run seed` and `npm test`.

Done when, on a fresh clone, `npm run dev` installs everything, starts both servers and opens the shell in the browser. `npm test` must run all three suites and pass.

### Phase 2: Database and records

1. `schema.py`:
   - The five tables, exactly as in the spec's data model, with `created_at` and `updated_at`.
   - Foreign keys are declared, ready for Postgres later.
   - The indexes the spec lists.
   - Check constraints for stages, statuses, activity types, value and probability ranges, and the rule that an activity belongs to exactly one contact or deal.
2. `db.py`:
   - One engine per database path, with SQLite's connect `timeout` set to 15 seconds, so a seed running beside the app waits instead of failing.
   - On startup, a missing file is created with its tables. Seeding is added in Phase 4.
   - No raw SQL and no `PRAGMA`.
3. `models.py`:
   - Request models with the spec's required fields and ranges.
   - Websites get `https://` when no scheme is given, and only `http` and `https` are accepted.
   - `errors.py` turns Pydantic's errors into the spec's plain-English field messages, such as "Enter a name" and "Enter a valid email address".
4. `organizations.py`, `contacts.py` and `deals.py`: list, get, create, update and delete, each change in one transaction.
   - The lists include the spec's figures, worked out in one query each with no query per row:
     - organizations: contact count, deal count, open deal count and open value
     - contacts: organization name, deal count and activity count
     - deals: organization and contact names, expected revenue and whether it's late
   - Organization names are unique ignoring case. A duplicate gets 409: "An organization called Harbor Point Logistics already exists."
   - The main contact rule (decision 3):
     - A deal's main contact must be one of its organization's contacts, or the request is refused with 422.
     - Changing a deal's organization clears a main contact who doesn't belong to the new one.
     - A contact who moves organization stays the main contact on their deals.
   - Delete rules, exactly as in the spec's Backend rules, each in one transaction. An organization with deals gets 409 with its deal count.
   - The single-record replies include the counts the delete dialogs need: an organization's contacts and deals, a contact's deals and activities, and a deal's activities and stage changes.
5. The API routes for these in `api.py`.

Done when the Phase 2 backend tests in Proof pass.

### Phase 3: Stage changes, board places, activities and timelines

1. `money.py`, with the expected revenue rule.
2. The stage rules in `deals.py`, in one function used by both the move and the form:
   - The new stage's usual probability, or the form's own for an open stage.
   - 100% or 0% for Won or Lost, and today as the close date.
   - A "Moved from X to Y" entry at now.
   - Moving back to an open stage keeps the close date.
   - Creating a deal adds no entry. A deal created at Won or Lost gets 100% or 0% and today's date unless one is given.
3. `POST /api/deals/{id}/move` takes the stage and the id of the card it was dropped before, or none for the bottom. Using an id, not a number, keeps this right in the Won and Lost columns, where older cards are hidden. Moving within the same column changes only the places.
4. `pipeline.py`: `GET /api/pipeline` returns the open deals, plus the deals closed in the last 30 days, in column order. Each card carries what the spec says cards show.
5. `activities.py`: log on a contact or a deal, edit everything except the record it's on, mark done or not done, and delete.
6. `timelines.py`: the deal, contact and organization timelines, as the spec's "What each timeline includes" describes.
   - Each entry appears once and carries the record it's on.
   - A contact's timeline follows today's links: the whole history of each deal they're the main contact for now.

Done when the Phase 3 backend tests in Proof pass.

### Phase 4: Dashboard figures and sample data

1. `dashboard.py`: `GET /api/dashboard` returns every figure in one reply:
   - the overdue and due counts for the summary line
   - the four figures
   - revenue won and deals won and lost for each of the last 12 months, with zero-filled months
   - the funnel, as in Conventions
   - the open pipeline by stage
   - follow-ups grouped as Overdue, Today and Next 7 days, oldest first
   - the 10 newest timeline entries dated now or earlier
2. `seed_data.py` and `seed.py`.
   - `seed(size)` drops the tables, creates them again from `schema.py` and fills them, all in one transaction (SQLite's table changes are transactional).
     - Rebuilding the tables means `npm run seed` also fixes a database file made before a schema change. There are no migrations in the MVP.
   - The data comes from `random.Random(42)` and Faker seeded the same way.
   - Every date is an offset from today, so the data is the same each time apart from its dates.
   - The `sample` size has exact counts, so the tests can check them:
     - 60 organizations across the spec's ten industries
     - 180 contacts: 70 leads, 45 qualified and 65 customers, with 6 independent consultants with no organization
     - 200 deals: 85 won, 45 lost and 70 open (New 20, Qualified 18, Proposal 17, Negotiation 15), with 6 of the open deals late
     - about 1,200 activities: 8 follow-ups overdue, 12 due in the next 7 days with at least 2 today, about 15 due later, and older ones done
   - The rest follows the spec's Sample data section:
     - Customers work at organizations with won deals.
     - Values run from $5,000 to $150,000 in steps of $500, with implementation mostly under $40,000.
     - A few won deals close this month, between the 1st and today.
     - Stage histories match each deal's stage. A few skip a stage, and lost deals are lost from different stages.
     - Websites and emails use `.example`.
     - Nothing in the past is dated after now.
     - Positions: the Won and Lost columns are ordered newest close date first, and the open columns by close date.
     - Organization names come from the fixed lists in `seed_data.py`, not from Faker. Faker can change its output between versions, so tests that need a known record use these names or records they create themselves.
   - The `full` size makes 500 organizations, 2,000 contacts, 1,000 deals and 10,000 activities the same way. Organization names are built from word lists so they're unique.
   - The command line is `python -m accountable.seed [--size sample|full] [--db PATH]`. It works while the app is running.
3. First start: when the database file doesn't exist, the backend creates it and seeds the sample data before it serves requests.

Done when the Phase 4 backend tests in Proof pass and `npm run seed` refills `data/accountable.db`.

### Phase 5: Frontend foundations

1. `api/client.ts`:
   - Errors carry the backend's `message` and `fields`.
   - A network failure, or a reply without the JSON error shape, counts as the server being unreachable. That shows the `ServerDown` message once TanStack Query's retries have failed.
2. `api/hooks.ts`: one hook per endpoint and per change, with the refetch rule from Conventions.
3. `lib/format.ts`, `lib/expected.ts`, and the `Money` and `DateText` components, as the spec's formats describe. "Today" and the current year come from `GET /api/meta`.
4. `StageChip`, `StatusChip`, `LateLabel` and `StageProgress`, in the spec's stage and status colors.
5. `DataTable`, one component for all three tables:
   - TanStack Table, with TanStack Virtual drawing only the rows on screen. Rows are 44px tall and the headings stay fixed.
   - Search over `lib/rowText.ts`, the text each row shows, including stage and status names, ignoring case.
   - Sort cycles ascending, descending, then the default order.
   - The count sits in the heading.
   - The filter buttons, each with its count.
   - The empty state, such as: No contacts match "harbor".
6. `RecordDialog` with the four forms:
   - React Hook Form and Zod, with the spec's error messages.
   - A duplicate organization name is caught before saving, from the organizations already loaded (Conventions).
   - The value field accepts `48500`, `48,500` or `$48,500`, and saves whole dollars.
   - `Picker` is cmdk inside a Radix Popover. The main contact list shows only the chosen organization's contacts.
   - Industry suggestions use a native `datalist`.
   - Fields are filled in from context, the deal defaults apply, and Escape or Cancel closes without saving.
   - Every Radix dialog has a `Dialog.Description`, so Radix logs no warning.
7. `DeleteDialog`:
   - The spec's wording, with real counts, leaving out any line whose count is zero, and "This can't be undone."
   - Focus starts on Cancel.
   - An organization with deals gets a Close button only.
8. Sonner messages, such as "Deal added", "Changes saved" and "Contact deleted".
9. Motion: 150 to 200ms changes, all turned off by the reduce-motion setting. Animations time themselves with `requestAnimationFrame`'s timestamps, never `Date.now()`, which is frozen in the end-to-end tests.
10. `src/test/setup.ts`, so cmdk and Radix work under jsdom.

Done when the Phase 5 frontend tests in Proof pass.

### Phase 6: Tables, record pages and timelines

1. The Organizations, Contacts and Deals pages, each one white panel as the spec's Screens section describes.
   - The Add button sits in the page header.
   - Rows open the record. Each row has Edit and Delete. Emails are mailto links, and websites open in a new tab with `rel="noopener noreferrer"`.
   - A row opens its record on click. It isn't wrapped in a link, because a link inside a link is invalid and React warns about it. Clicks on the row's own links and buttons don't open the record.
   - Only the rows on screen exist in the page, so the end-to-end tests find rows by searching and read totals from the count in the heading.
   - Late deals show their close date in Raspberry with the Late label.
   - The contacts filter: All, Lead, Qualified and Customer.
   - The deals filter (decision 7):
     - Open, Won, Lost and All, opening on Open, sorted by close date, soonest first.
     - A search that finds nothing in the chosen filter offers to search all deals.
2. The organization, contact and deal pages, with the headers, figures, linked records and two-column layout the spec describes.
   - Deleting from a record's own page goes back to its table.
   - The deal page has the six-stage row, for display only.
3. `Timeline` and `LogActivity`:
   - Type icons, follow-up dates marked overdue, due or done, and a done checkbox.
   - Stage changes show both stage colors.
   - Rolled-up entries link to the record they're on: "on Harbor Point: annual subscription" or "with Dana Ruiz".
   - The empty state: "No activity yet. Log a call, email or note to start the timeline."

Done when the end-to-end tests for success criteria 2, 3 and 5 pass.

### Phase 7: The pipeline board

The riskiest step. It follows mockup C (`docs/mockups/c-pipeline.png`).

1. The page header gives the totals as a sentence in the serif: "70 open deals worth $2,728,000, with $1,040,300 expected." The board fits the window's height, and each column scrolls on its own.
2. The columns are `--tint` lanes on the page background. Each header has:
   - the stage dot, the name in the serif at 22px and the count
   - the add button, which opens Add deal at that stage
   - the total value, with the expected revenue for an open column, or "Last 30 days" for Won and Lost
3. Each card shows, top to bottom:
   - the organization, the deal name and the value
   - the probability as a thin bar in the stage color, with the percentage beside it
   - the close date, the Late label when late, and the main contact's initials
   Clicking a card opens the deal. A new deal appears at the top of its column.
4. Dragging uses dnd-kit's sortable pattern for several columns.
   - The cards in a column make way, leaving a gap where the card will land.
   - A `DragOverlay` carries the lifted card with the deeper shadow.
   - The pointer sensor starts a drag only after 5px of movement, so a click opens the deal instead of starting a drag.
   - The keyboard sensor starts and ends on Space only (spec), and Escape cancels. Enter is left alone, so it still opens the deal from a focused card.
5. `useBoardMove` moves a card using `lib/board.ts`.
   - The new columns and every total are worked out at once, before the request is sent.
   - Then `POST /api/deals/{id}/move` is sent with the id of the card it was dropped before.
   - On failure, the board goes back to how it was and a message gives the backend's reason.
   - Moves follow the instant-update rules in Conventions: one at a time, in order, with the board refetched only once none is waiting. Two quick drags in a row therefore both land where they were dropped.
6. `CountUp` makes totals count to their new value, unless reduce-motion is on.

Done when the board tests in Proof pass, including dragging with mouse steps and moving a card with the keyboard.

### Phase 8: The dashboard

It follows mockup A (`docs/mockups/a-dashboard.png`) and the spec's chosen design.

1. The page title with Add deal, then the summary line in the serif, such as "Thursday, December 3. 8 follow-ups overdue, 12 due this week."
2. The four figure tiles. Values are in JetBrains Mono at 28px.
3. The revenue line, 8 of 12 columns wide, beside the follow-ups.
   - Recharts, in Sea Green at 2.5px, with a light flat fill and no gradient.
   - The current month is drawn dashed and labelled "so far". The highest month is labelled with its amount.
   - Hovering shows the month and the exact amount.
   - It has a fixed height, and its `ResponsiveContainer` gets an `initialDimension`, so Recharts never measures a zero-size box and logs a warning.
4. The follow-ups:
   - Grouped as Overdue, Today and Next 7 days, scrolling inside a panel of the revenue chart's height.
   - Marking one done takes it off the list at once, and puts it back if the save fails.
   - If there are none: "No follow-ups due in the next 7 days."
5. The bar chart, the funnel and the open pipeline in a row of three.
   - The bar chart shows won in Sea Green and lost in Sea Mist, side by side.
   - The funnel and the open pipeline are plain HTML bars, as in the mockup.
   - Clicking the open pipeline opens the board.
6. Recent activity across the full width, in two columns of five, each entry linking to its record.

Done when the dashboard tests in Proof pass.

### Phase 9: Speed, look and finish

1. Run the full-volume speed test. Fix what's slow, such as a query run once per row, a table not drawing only the rows on screen, or board cards re-rendering on every drag move.
2. Visit every page and record page, and clear every console error and warning.
3. Compare the dashboard and the board with the mockups using Playwright screenshots at 1440 by 900, and fix what differs.
4. Finish `docs/STATUS.md`: how to run, what's done, and what's left for the person checking it (success criterion 8).

Done when `npm test` passes in full.

## Risks

Ranked from most to least likely to cost time.

**The riskiest step is Phase 7, the board.** Risks 1 and 2 are both there. A close second is risk 6: the one command on Windows and Linux can't be run on the Mac this is built on.

1. **The drag-and-drop board.** Moving between columns, dropping anywhere, keeping the place after a refresh, the gap while dragging, keyboard moves, totals updated before the server replies, putting things back after a failed save, and quick drags in a row. Each is simple alone, but together they're the hardest part of the build.
   - Positions are based on the card dropped before, not a number, so cards hidden from the Won and Lost columns can't throw the order off.
   - The column-moving logic lives in `lib/board.ts`, a plain function with unit tests, not inside drag handlers.
   - Moves are sent one at a time, in order. A refetch is held back until none is waiting, so a reply to one drag can't undo the next (Conventions).
   - Clicks and drags could be confused. The pointer sensor needs 5px of movement before it drags, and the keyboard sensor uses Space, not Enter.
   - dnd-kit listens for real pointer movement, so the end-to-end tests drag with `page.mouse` in several steps rather than `dragTo`. One test moves a card with the keyboard, and one drags twice in quick succession.
   - The board comes after the shared frontend pieces, so it gets their full attention.
2. **Totals that disagree.** The frontend works out the board's totals while a card moves, and the backend works them out again. Any difference in rounding shows as a jump after the reply.
   - One integer rule for expected revenue (Conventions) is used in both, and the same hand-worked cases are tested in pytest and Vitest.
3. **Failed requests in the console.** Chrome logs every 4xx and 5xx reply as a console error, and the spec allows none. A duplicate organization name, refused with 409 by the backend, would be enough to break that.
   - The frontend checks first, so normal use sends no request that fails (Conventions).
   - The tests that cause a failure on purpose name the messages they expect.
   - A missing favicon would log a 404 on every page, so the app ships one.
4. **Other console warnings.** The likely sources:
   - Radix dialogs without a description
   - Recharts measuring a container of zero size
   - React Router 6's future-flag warnings, avoided by using version 7
   - a link inside a link in table rows
   - missing React keys
   - the font files failing to load
   The console guard in every end-to-end test catches these as they appear.
5. **Dates and times.**
   - Today is local, times are stored in UTC, and follow-up and close dates are plain dates.
   - The risks are off-by-one days near midnight, daylight saving changes, and the browser's clock disagreeing with the backend's in tests.
   - All day-based rules compare plain local dates, and only timeline times use UTC.
   - In tests, both clocks are frozen at the same instant, so nothing logged "now" in the browser is ever in the backend's future. Ties in timeline order are broken by save order, from the real clock.
   - Animations use `requestAnimationFrame` timestamps, so a frozen `Date` doesn't stop them.
   - The tests include the last day of the 7-day window and the first day after it.
6. **One command on Mac, Linux and Windows.** It's only run on macOS here, so the other two systems rest on how the scripts are written:
   - npm scripts run in `cmd` on Windows. Anything beyond a single command goes in a Node script, and no npm script sets an environment variable inline.
   - Child processes are started with the shell, so `npm` and `uv` resolve on Windows.
   - The browser is opened by Vite's `--open`, which handles all three systems, and only after `wait-for-api.mjs` has seen the backend answer. On first start, seeding happens before the backend answers.
   - Ports are strict, so a port already in use fails with a clear message.
   - The first run needs the internet for the installs. After that, nothing does.
7. **Speed, and Vite's first load.** The app always runs on Vite's dev server.
   - The first page load in a session prepares the app's modules, and a library first used on a later page makes Vite reload the page. Both could fail the 1-second target and make tests flaky. `server.warmup` and `optimizeDeps.include` remove the reload, and the speed test times pages after one warm-up visit.
   - At full volume: 2,000-row tables, about 500 open and recent cards on the board, and a dashboard reading 10,000 activities.
     - The lists and dashboard use grouped queries on the spec's indexes.
     - Tables draw only the rows on screen, and cards are memoized.
   - The speed test measures inside the page, so Playwright's own overhead doesn't count against the tenth-of-a-second target.
8. **Database files made before a schema change.** Without migrations, a column added during the build would break an existing `data/accountable.db` or `tmp/e2e.db` with "no such column".
   - The seed rebuilds the tables, so `npm run seed` fixes either, and the end-to-end tests reseed before every test.
   - `docs/STATUS.md` says to run `npm run seed` after updating the app.
9. **The definitions behind the figures.** The funnel, the win rate window ("this month and the 11 before it") and "won this month" each have edge cases. Examples: a lost deal created straight into Lost, a deal moved back from Won, a close date corrected into another month.
   - Conventions fixes the funnel. Each figure is tested against small hand-worked data sets, not the sample data.
10. **SQLite.**
    - SQLite doesn't enforce foreign keys without a raw setting, so a missed delete rule would leave orphans silently. Each delete rule is tested for orphans afterwards.
    - `npm run seed` writes while the app may be reading. The seed is one transaction, and the connect timeout makes the app wait for it rather than fail.
11. **Flaky end-to-end tests.**
    - All tests share one database file, so they run on one worker, and every test starts from freshly seeded sample data.
    - Faker's names can change between versions, so tests rely only on the fixed organization names or on records they create.
    - The tests need Google Chrome installed. If it isn't, Playwright's error names the channel, and `docs/STATUS.md` says to install Chrome.
12. **What this could break.** Little, since the app is new.
    - The mockups in `docs/mockups/` stay as they are, as the reference for the look.
    - The tests never touch `data/accountable.db`, because they use their own database files.
    - pytest, Vitest and Playwright each look only in their own folder, so nothing in `course/` or `community_contributions/` is picked up as a test.
    - `npm run seed` replaces all the data without asking, as the spec says. That's the one easy way for someone to lose their own data.

Decided against, and why:

- **A clock that runs forward in tests.** It let the backend's times get ahead of the browser's, which put entries in the wrong order. Both clocks are frozen, with ties broken by save order.
- **Testing against a production build** (`vite build` and `vite preview`). It's steadier, but people only ever run the dev server, so the tests use what people run, warmed up.
- **Checking rules only in the backend.** Every refusal would log a failed request in the console. The frontend checks first, and the backend still enforces every rule.
- **Database migrations.** The seed rebuilds the tables instead. Migrations come with Supabase's Postgres later.
- **Fine-grained refetching after each change.** Marking everything stale is simpler and can't miss a screen. Only what's on screen refetches.
- **Fractional or ranked positions.** Renumbering a column is simple, and columns are small.
- **A test-only reset endpoint.** The end-to-end tests reset through the same seed command people use, so the app has no route that wipes data.
- **Pixel-comparison screenshot tests.** They break on font rendering differences between machines. The look is checked against the mockups by eye, with Playwright screenshots, in Phase 9 and the Test stage.
- **Recharts for the funnel and the open pipeline.** Plain HTML bars match the mockup and are easier to label. Recharts draws the line and bar charts.
- **camelCase JSON.** snake_case end to end avoids an alias layer in both Pydantic and TypeScript.
- **Running the end-to-end tests in parallel.** It's possible later (the course's optional step), but each worker would need its own servers and database.

## Proof

`npm test` runs all of these. Each line is a test, or a small group of tests in the named file.

### Backend unit tests (pytest, `backend/tests/`)

Each test gets a fresh database file in a temporary folder, and today fixed at Thursday, December 3, 2026, 3:00 PM.

**`test_meta.py`**
- `/api/meta` gives today's date and the six stages with their labels and usual probabilities.

**`test_records.py`**
- Organizations, contacts and deals can each be created, read, listed, updated and deleted.
- The lists carry their figures: organization contact count, deal count, open deal count and open value; contact organization name, deal count and activity count; deal organization and contact names, expected revenue and lateness.
- A deal is late only when it's open and its close date is before today. A won or lost deal with an old date isn't late.

**`test_validation.py`**
- Each required field missing gives 422 with its message.
- Value outside $0 to $10,000,000, probability outside 0 to 100, a bad email, a bad stage or a bad status each gives 422 with its message.
- A website without a scheme gets `https://`. `javascript:` and `ftp:` are refused.
- A duplicate organization name, in any case, gives 409.
- An unknown id gives 404.
- An activity on both a contact and a deal, or on neither, gives 422.

**`test_main_contact.py`**
- A main contact from another organization is refused.
- Changing a deal's organization clears a main contact from the old one, and keeps one who belongs to both.
- A contact who moves organization stays the main contact on their deals.

**`test_deletes.py`**
- An organization with deals gives 409 with the deal count, and nothing changes.
- An organization without deals is deleted, and its contacts are kept with no organization.
- A contact is deleted, their deals are kept with no main contact, and their activities are deleted.
- A deal is deleted with its activities and stage changes.
- An activity is deleted.
- After each delete, no row points to a deleted record.

**`test_stage_changes.py`**
- A move takes the new stage's usual probability.
- A hand-set probability stays until the stage changes.
- Won gives 100% and today as the close date. Lost gives 0% and today.
- A closed deal moved back to an open stage takes that stage's probability and keeps its close date, so it shows as late.
- The form's stage change uses the form's probability for an open stage, and ignores it for Won or Lost.
- A move adds one "Moved from X to Y" entry at now. Moving within a column adds none.
- Creating a deal adds no entry. A deal created at Won gets 100% and today.
- The close date of a closed deal can be changed afterwards.

**`test_positions.py`**
- Dropping before a card puts the deal just above it. No card means the bottom.
- Moving up and down within its own column works.
- Both columns are renumbered with no gaps.
- Dropping in Won above a recent card works when older won deals are hidden.
- A new deal, and a deal whose stage changes in the form, goes to the top.

**`test_activities.py`**
- Logging an activity on a contact and on a deal.
- Editing an activity, except the record it's on.
- Marking done and not done.
- Follow-ups are overdue before today, due from today to today plus 7, and not due on day 8. Done follow-ups are neither.

**`test_timelines.py`**
- A deal's timeline has its activities and stage changes, newest first.
- Entries at the same instant are ordered by when they were saved, latest first.
- A contact's timeline adds the whole history of the deals they're the main contact for now.
- An organization's timeline has its contacts' activities and its deals' activities and stage changes, each entry once, even when the deal's main contact is one of its contacts.
- Each entry names the record it's on.

**`test_dashboard.py`** (each against a small hand-worked data set)
- Open pipeline value and count, and expected revenue, including a value that rounds a half up.
- Won this month counts only this month's wins.
- Win rate and its "won of closed" counts over the last 12 months, with a deal closed 12 months ago left out.
- Revenue and won and lost counts for each of the 12 months, with empty months as zero.
- The funnel: a skipped stage counts as passed, a lost deal counts up to the stage it was lost from, a deal created straight into Lost counts at New, and old closed deals are left out.
- The open pipeline gives each stage's value, count and expected revenue.
- Follow-ups are grouped as Overdue, Today and Next 7 days, oldest first, with done ones left out.
- Recent activity is the 10 newest entries, and leaves out an activity dated in the future.
- Marking a deal won changes Won this month and the win rate. Adding a follow-up changes the summary counts.

**`test_seed.py`**
- The sample data has the exact counts in Phase 4: organizations, contacts by status, consultants, deals by stage, late deals, overdue and due follow-ups with at least 2 today.
- Every stage has deals.
- Customers work at organizations with won deals.
- Values are from $5,000 to $150,000 in steps of $500.
- Websites and emails end in `.example`.
- Stage histories end at each deal's stage.
- Every main contact belongs to the deal's organization.
- Nothing in the past is dated after now.
- Seeding twice with different todays gives the same names and values with shifted dates.
- `full` gives 500, 2,000, 1,000 and 10,000.
- Seeding replaces all the data.
- Seeding over a database made with an older schema rebuilds its tables.
- The Won and Lost columns are ordered newest close date first.

**`test_persistence.py`**
- Data written through one engine is all there through a new engine on the same file, as after a restart.
- A missing database file is created and seeded on startup. An existing file is left as it is.

### Frontend unit tests (Vitest, beside the code)

**`lib/format.test.ts`**
- Money shows as `$48,500`.
- Axis money shows as `$40k` and `$1.2M`.
- Dates show as `Dec 18` this year and `Jan 14, 2027` otherwise.
- Times show as `Today, 10:30 AM`, `Yesterday, 4:15 PM` and `Nov 28, 2:00 PM`.

**`lib/expected.test.ts`**
- The same hand-worked cases as `test_dashboard.py`, including the half that rounds up.

**`lib/board.test.ts`**
- Moving a card to another column, before a card or to the bottom, gives the right order in both columns.
- Moving within a column changes only the order.
- Column totals, and the board's count, value and expected revenue, change correctly.
- Won and Lost columns show count and value only.

**`components/DataTable.test.tsx`**
- Search matches any shown text, including stage and status names, ignoring case.
- The heading count follows the search.
- Sort goes ascending, descending, then back to the default.
- The empty state names the search.
- Filter counts are right.

**`components/forms.test.tsx`**
- Each form's required fields and messages.
- Email and website checks.
- Value and probability ranges.
- The main contact list is empty until an organization is picked, then shows only its contacts.
- Picking Won fills in 100% and today.
- Fields are filled in from context.
- A duplicate organization name, in any case, is caught before anything is sent.
- The value field accepts `48500`, `48,500` and `$48,500`, and refuses anything else.

**`components/DeleteDialog.test.tsx`**
- Each record's wording with real counts.
- A line is left out when its count is zero.
- Close only for an organization with deals.
- Focus starts on Cancel.

**`dashboard/FollowUps.test.tsx`**
- The three groups in order.
- The empty message when there are none.

### End-to-end tests (Playwright Test, installed Chrome, `e2e/`)

Every test fails on a console error or warning, apart from failed requests the test causes on purpose and names. Every test starts from freshly seeded sample data. Today is frozen at December 3, 2026, 3:00 PM in both the backend and the browser.

**`app.spec.ts`** (criterion 1)
- `/` opens on the dashboard, with sample data on every section.
- The sidebar lists the five sections in order, with the current one marked.
- Every section and record page has its own address. A refresh keeps the place, and Back works.
- With the API blocked, the page shows "Can't reach the Accountable server. Check it's still running, then refresh." The test names the failed-request messages it expects.

**`organizations.spec.ts`** (criteria 2 and 3)
- Add, search, sort, edit and delete an organization, and each change is still there after a refresh.
- Deleting one with deals is blocked, with its count. Deleting one without deals keeps its contacts.
- A duplicate name is refused before anything is sent, so the console stays clean.
- Its page shows its contacts, deals and timeline. Add contact and Add deal fill in the organization.
- Running the seed command brings back a deleted organization.

**`contacts.spec.ts`** (criteria 2 and 3)
- Add a lead, then change them to qualified and to customer.
- Search and sort.
- The status filter and its counts.
- Delete keeps their deals with no main contact.
- Their page shows their organization and deals.

**`deals.spec.ts`** (criteria 2 and 4)
- Add, edit and delete a deal.
- The Open, Won, Lost and All filter opens on Open, with late deals at the top showing Raspberry dates and Late.
- A search with no match offers to search all deals.
- Changing the stage in the form fills in the probability, and adds a timeline entry.

**`pipeline.spec.ts`** (criterion 4)
- Dragging a card to another column, with mouse steps, changes its stage and probability, and the Deals table shows both.
- Dragging to Won sets today as the close date.
- Dropping a card higher and lower in its own column keeps the place after a refresh.
- With the move request held back, the column and board totals have already changed. With the move request failing, the card goes back and a message shows.
- Moving a card with the keyboard works.
- Clicking a card opens the deal, and so does Enter on a focused card. Neither starts a drag.
- Two drags in quick succession both land where they were dropped, and stay there after a refresh.
- Add in a column opens Add deal at that stage, and the deal appears at the top.
- Late cards show the Late label.
- Won and Lost show only the last 30 days.

**`timelines.spec.ts`** (criterion 5)
- Logging a call with a follow-up on a contact puts it at the top of their timeline, and on the dashboard under Next 7 days.
- Marking it done on the dashboard removes it.
- A stage change shows on the deal's timeline, its main contact's and its organization's, and in recent activity.
- Editing and deleting an activity.

**`dashboard.spec.ts`** (criteria 6 and 7)
- The summary line and the four figures match `/api/dashboard`.
- Marking a deal won changes Won this month and the win rate.
- Adding an overdue follow-up changes the summary line.
- The line chart, bar chart, funnel and open pipeline all render.
- Hovering the line shows the month and the exact amount.
- Clicking the open pipeline opens the board.

**`pages.spec.ts`** (criterion 8, automated part)
- Visits every section and a record page of each kind.
- Checks there are no console errors, and that the brand fonts are in use.

**`speed.spec.ts`** (full volume)
- Seeds the full data set.
- Every page shows its data within 1 second.
- Table search and sort respond within a tenth of a second, measured inside the page.
- A dragged card's totals change at once.

### Checks by eye

These aren't automated, and are needed before the MVP is called done:

- The dashboard and the board compared with `docs/mockups/a-dashboard.png` and `docs/mockups/c-pipeline.png` at 1440 by 900 (Phase 9, and the Test stage).
- Success criterion 8: someone uses every section and every action in Chrome, checks each screen by eye, and sees a clean console.
