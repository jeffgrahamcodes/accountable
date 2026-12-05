# Spec: Quality and testing

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers quality: the targets for speed, the console, the browser and the look, the one-second limit on unit tests, what each test file proves, and the checks by eye, the ones against Supabase included.

## Decisions

### Worth knowing

- **Speed.** At full volume a table holds up to 2,000 rows and the board a few hundred open cards. Tables draw only the rows on screen. The board is the part most likely to feel slow, so the full-volume test drags a card there.

---

# Part 1: Requirements

## Quality

- **Speed.** With the full volume (500 organizations, 2,000 contacts, 1,000 deals and 10,000 activities) on a typical laptop:
  - Every page shows its data within 1 second of opening.
  - Search and sort respond within a tenth of a second.
  - A dropped card's totals change at once.
  - The top bar's search shows its results within 0.3 seconds of the last key.

  These are measured on this computer, with the local file and the stand-in sign-in. On Render each page also waits on the network, and the first visit after the free plan has slept waits for it to start (`deploy.md`).
- **No errors in the console.** The browser's console shows no errors or warnings on any page, the sign-in screen included, in either mode, in normal use. Signing in with a wrong password is the one exception (`auth.md`).
- **The browser.** Google Chrome, current version. Other modern browsers should work but aren't tested.
- **The look.** Every screen follows the brand, the visual design and the design reference in `design.md`.
- **Quick unit tests.** Every backend and frontend unit test, old and new, runs in under a second on this computer, so the suites stay quick on CI's much slower machine.
- **Checked by a person.** Passing tests is necessary but not enough. A screen isn't done until someone has used it in Chrome the way a salesperson would, checked it by eye and seen a clean console.

---

# Part 2: Design

## Testing

`npm test` runs three suites in turn, carrying on after a failure, then prints a PASS or FAIL summary and exits 1 if any failed. The backend and frontend unit tests must each cover at least 80% of their code (statements and branches for the backend; statements, branches, functions and lines for the frontend).

No test reaches Supabase or the internet. The test scripts never load `.env`, and they remove the Supabase settings from the environment they pass on (`running.md`).

Outside CI, a unit test that takes more than a second fails: Vitest's test timeout is one second, and a pytest hook in `conftest.py` fails a slower test. CI, on a much slower machine, doesn't apply the limit.

### Backend unit tests (pytest, `backend/tests/`)

Each test gets a fresh database file in a temporary folder, and today fixed at Thursday, December 3, 2026, 3:00 PM. Each dashboard figure is tested against a small hand-worked data set, not the sample data. Requests carry tokens signed with a key the tests make, which they give the backend in place of Supabase's published keys, so no test reaches the network. Unless a test says otherwise, the tokens are Priya Shah's.

| File | Covers |
|---|---|
| `test_meta.py` | Today's date, in the team's time zone (decision 10) and in the computer's without one; a frozen moment read in the team's time zone, and a deal won at 8 PM in New York closing that day on a server in UTC; the six stages with their labels and usual probabilities; the backend stopping at start without `SUPABASE_URL` or with an unknown time zone |
| `test_auth.py` | Every route, listed from the app's own schema, refuses with 401 and its message, and changes nothing, a request with no token, a malformed one, one signed by another key, an expired one by the real clock, one for another issuer or audience, one without a `sub` or an email, or one signed with HS256; every route refuses a good token without access with its own 401 message, and adds no one, whether the token has no access flag, a false or text one, or one only in `user_metadata` (decision 13); a good token is accepted whatever the app's frozen clock says, and within 30 seconds of its expiry; the person comes from the token even when the request names someone else; `GET /me`; people rows are added and updated from the token, and not rewritten when nothing changed; keys are fetched once, again for an unknown key at most once a minute, a failed fetch keeps the keys held and is tried again after 5 seconds, a token gets a 503, not a 401, while the keys can't be fetched, and a newly published key is accepted |
| `test_who.py` | Who added and last changed each record and activity, and who moved a deal, by drag and in the form; moving a card within its column counting as a change to its deal; decision 9's side effects changing nobody's `updated_by`; replies giving names, or emails for people with no name; recent activity's names; the sample data's empty names; a change made after the seed rebuilt the tables still recording its person |
| `test_search.py` | Part of a name in any case, letters beyond A to Z included, and the unique name index folding the same letters; `%` and `_` matched as themselves; nothing under two characters, the text trimmed; at most 5 of each kind; names that start with the text first, then A to Z; the details each result carries |
| `test_records.py` | Create, read, list, update and delete for each record; the lists' figures; lateness |
| `test_validation.py` | Required fields, ranges, emails, stages and statuses give 422 with their messages; a null for a field every record needs; websites; duplicate names give 409; unknown ids give 404; an activity on both or neither record |
| `test_main_contact.py` | Decision 3 |
| `test_deletes.py` | Each delete rule, with no row left pointing to a deleted record |
| `test_stage_changes.py` | Probabilities, close dates (decision 4), stage-change entries, and the form's own probability and close date |
| `test_positions.py` | Dropping before a card or at the bottom, moves within a column, renumbering, Won with older deals hidden, new deals at the top |
| `test_activities.py` | Logging, editing, marking done, and the overdue and due windows at their edges |
| `test_timelines.py` | Each timeline's contents and order, ties broken by save order, each entry once |
| `test_dashboard.py` | Every dashboard figure, including a half that rounds up, the funnel's edge cases and the 12-month window |
| `test_seed.py` | The sample data's exact counts and promises, no author on any of it, repeatability, the `full` size, rebuilding through the migrations, rebuilding a file from before migrations, `npm run seed` stopping with its message and exit code 1 when `DATABASE_URL` points at Postgres, with the file left untouched, and `seed()` refusing a Postgres engine without connecting |
| `test_migrations.py` | Alembic finds no difference between the migrations and the tables the code declares, and the unique index on `lower(name)` exists; a new database gets the sample data once, and a start that fails half-way leaves it new; one that has its tables, even empty, never gets it and keeps its data; a file from before migrations is refused with its message, and stops the backend at start |
| `test_persistence.py` | Data survives a new engine on the same file; a missing file is created, migrated and filled with the sample data, an existing one left alone; two saves that each read before writing wait for each other rather than one failing |
| `test_hosts.py` | Requests to this computer's host names, and to Render's when `RENDER_EXTERNAL_HOSTNAME` is set, are answered, and any other host is refused |
| `test_static.py` | The built app: assets with a year's cache, `index.html` with no cache for the app's addresses, files from `public/` served but nothing outside `frontend/dist/`, `/api` paths never answered with the page, the API still needing a token, and no docs pages; in development, no frontend and the docs pages |

### Frontend unit tests (Vitest, beside the code)

| File | Covers |
|---|---|
| `lib/format.test.ts` | Money, axis money, counts and percentages, dates, months, timeline times, date and time fields, mailto links, and a person's initials, from the email when there's no name |
| `lib/expected.test.ts` | The same expected-revenue cases as `test_dashboard.py` |
| `lib/board.test.ts` | Moving cards between and within columns, the stage, probability and lateness a move gives, the totals, and undoing one move on its own |
| `lib/meta.test.tsx` | The stages and statuses from the server, and the fallbacks before it answers |
| `lib/validation.test.ts` | Money typed into the value field, emails, websites and optional text |
| `lib/motion.test.ts` | Following the system's reduce-motion setting |
| `lib/theme.test.ts` | Reading the saved choice, System by default and for an unknown value, System following the device and its changes, choosing each of the three, saving the choice, and carrying on when storage fails |
| `lib/auth.test.ts` | Signing in, the message for each of Supabase's replies, renewing the token a minute before it expires, even with the browser's clock frozen, and on opening, requests waiting for a renewal in flight, a renewal that can't reach Supabase keeping the session and trying again, never handing out an expired token meanwhile, sharing the session between tabs, signing out, and a failed renewal ending the session |
| `styles/tokens.test.ts` | Every token has a light and a dark value; the text tokens meet their contrast in both modes; no other file under `src/` names a color |
| `api/client.test.ts` | JSON requests and replies, error messages, the server-down flag, the token on every request, nothing sent while signed out, a 401 ending the session, but not one that arrives after the token was renewed or someone else signed in, nothing sent with an expired token while Supabase can't be reached to renew it, and a 503 keeping the session |
| `api/queryClient.test.ts` | What a change marks stale, no retries on an error reply, and the whole cache cleared on signing out |
| `api/hooks.test.ts` | Fetching a record only when wanted, saving activities, a follow-up marked done at once and put back on failure, and undoing one follow-up marked done |
| `App.test.tsx`, `main.test.tsx` | Every address under the top bar, Page not found, the sidebar's links, waiting for the server's today, starting on the dashboard, the sign-in screen at every address when signed out, with nothing sent to `/api`, and the cache cleared before the sign-in screen shows |
| `components/AppShell.test.tsx`, `components/ServerDown.test.tsx` | The top bar on every page, and the server-down message after three failed tries |
| `components/SignIn.test.tsx` | The fields, the empty-field messages, the button while signing in, each error message, and opening the page that was asked for |
| `components/UserMenu.test.tsx` | Your initials, name and email, or just the email; the three theme choices with the current one checked; choosing one; Sign out; opening, moving and closing from the keyboard |
| `components/SearchBox.test.tsx` | Nothing under two characters, the three groups with their details, a group without matches left out, the empty message, opening a record by click and by keyboard, Up and Down, Escape twice, the last results kept while the next load but not shown for a new search, and an older reply never replacing a newer one |
| `components/DataTable.test.tsx` | Search, the count, sort, the empty state, filter counts and the search-all offer |
| `components/forms.test.tsx` | Each form's checks, the main contact picker and decision 3, stage defaults, context, duplicate names, the value field, and Log activity's time |
| `components/RecordDialog.test.tsx` | Focus on the first field, Escape and Cancel, saving once, labels, and errors beside their field |
| `components/formErrors.test.ts` | Where a failed save's messages go |
| `components/DeleteDialog.test.tsx` | Each record's wording with real counts, zero counts left out, Close only when blocked, and focus |
| `components/Timeline.test.tsx` | Loading and empty states, editing and deleting an activity, the done checkbox changing at once and going back on failure, and who logged each entry or moved the deal, with no name for the sample data |
| `components/Sidebar.test.tsx` | The five sections in order, with the current one marked, and no mode toggle |
| `components/chips.test.tsx` and the other small components | Stage, status and Late labels, the stage progress, money, dates and times, counting figures, figure tiles and page headers |
| `pages/Organizations.test.tsx`, `pages/Contacts.test.tsx`, `pages/Deals.test.tsx` | Each table's columns, links, filters, search and sort, and adding, editing and deleting from it |
| `pages/OrganizationPage.test.tsx`, `pages/ContactPage.test.tsx`, `pages/DealPage.test.tsx` | Each record page's header, who added and last changed it, figures, details, short tables and timeline, and its add, edit, delete and Log activity |
| `pages/Dashboard.test.tsx` | The figures, the panel titles, a follow-up marked done, and Add deal |
| `pages/Pipeline.test.tsx`, `pages/NotFound.test.tsx` | The board page while it loads, and an unknown address |
| `pipeline/Board.test.tsx` | The columns, totals and cards, opening a deal by click and Enter, adding in a column, and keyboard moves |
| `pipeline/useBoardMove.test.tsx` | A move shown at once and then sent, quick moves sent in order, and a failed move put back on its own |
| `dashboard/FollowUps.test.tsx` | The three groups in order, and the empty message |
| `dashboard/RevenueLine.test.tsx`, `dashboard/WonLostBars.test.tsx` | Month labels, the highest and current month, and the exact figures on hover and from the keyboard |
| `dashboard/Funnel.test.tsx`, `dashboard/OpenPipeline.test.tsx`, `dashboard/RecentActivity.test.tsx` | The funnel's shares, the open pipeline's link to the board, and recent activity with who logged each entry |

### End-to-end tests (Playwright Test, installed Chrome, `e2e/`)

They start their own servers on ports 8100 and 5180, and the stand-in sign-in on 8101, with their own database (`tmp/e2e.db`), on one worker with no retries. Every test but those in `auth.spec.ts` starts signed in as Priya Shah through the stand-in. They never load `.env` or reach Supabase. Every test starts from freshly seeded sample data, and today is frozen at December 3, 2026, 3:00 PM in both the backend (`ACCOUNTABLE_TODAY`) and the browser (Playwright's `setFixedTime`). Every test fails on a console error or warning, apart from failed requests a test causes on purpose and names. A leftover `.only` fails the run.

| File | Covers |
|---|---|
| `app.spec.ts` | Opening on the dashboard with sample data, the sidebar, the top bar, addresses, refresh and Back, and the server-down message |
| `auth.spec.ts` | Signed out, every section shows the sign-in screen and every API route refuses, without a good token and with the outsider's; the outsider, who can sign in but has no access, is told so and signed out; signing in opens the address that was asked for; the wrong-password message, with its 400 named; staying signed in after a reload and in a new tab; renewing a token a minute before it expires, and one already expired on opening, before any request; signing out from the menu ending the session at the sign-in service, in every open tab, with none of the last person's data showing for the next one |
| `people.spec.ts` | Stand-in people in their own browsers: one adds a deal and logs an activity, another edits the deal and moves it in its form, and a third with no display name logs and edits; each record page, timeline and recent activity shows the right names, the email for the person with no name, and no name on the sample data |
| `search.spec.ts` | Finding an organization, a contact and a deal by part of a name in any case, from more than one page; opening a result by click and by keyboard; the empty message; a contact and a deal with the sample data's longest organization name showing nothing past their row's edge, so the chip shows whole; that organization's shortest-named deal showing its name whole, with the organization name cut short instead |
| `organizations.spec.ts` | Add, search, sort, edit and delete, kept after a refresh; the blocked delete; duplicate names; the organization page; the seed command bringing data back |
| `contacts.spec.ts` | Add a lead and change their status, search and sort, the status filter, delete, and the contact page |
| `deals.spec.ts` | Add, edit and delete, the Open filter with late deals first, searching all deals, and a stage change in the form |
| `pipeline.spec.ts` | Dragging with mouse steps, Won's close date, places kept after a refresh, totals before the reply, a failed move, the keyboard, click and Enter, quick drags, adding in a column, late cards and the 30-day columns |
| `timelines.spec.ts` | A logged follow-up in the timeline and on the dashboard, marking it done, a stage change in every rolled-up timeline and recent activity, editing and deleting an activity |
| `dashboard.spec.ts` | The figures against `/api/dashboard`, a deal won and an overdue follow-up changing them, the charts, the hover, and the open pipeline's link |
| `pages.spec.ts` | The sign-in screen, every section and a record page of each kind, with a clean console and the brand fonts in use |
| `theme.spec.ts` | System by default, and when an unknown value is saved, following the device's setting and its change while open; Light and Dark from the menu, switching the page's colors all at once; the choice kept after a reload, on another page and after signing out; no flash of the other mode on load, the sign-in screen included; every section, a dialog, the menu, search results and a message in dark mode, with a clean console |
| `speed.spec.ts` | The speed targets at full volume, the top bar's search included, measured inside the page |

### Checks by eye

Not automated: the dashboard and the board compared with the design reference at 1440 by 900, allowing for the top bar's 64px, the same two in dark mode checked against the dark tokens and decision 8, and someone using every section and action in Chrome with the console open, in both modes.

Against Supabase, by hand, because no test may reach it: the built app with `npm start`, signed in as a real person, then the same on Render after a deploy. Sign in and out, add, edit and move, search, choose each theme, and check the names on records and timelines.

The ui-check subagent (`.claude/agents/ui-check.md`) can make a first pass, against `npm run dev:local` and signed in as a stand-in person: it screenshots each page of the running app, the sign-in screen and the menu included, in both modes into `.playwright-mcp/`, reads the console, and reports what's off-brand, broken or different from the spec. It doesn't replace the person's check.
