# Spec: Quality and testing

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers quality: the targets for speed, the console, the browser and the look, what each test file proves, and the checks by eye.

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
- **No errors in the console.** The browser's console shows no errors or warnings on any page, in either mode, in normal use.
- **The browser.** Google Chrome, current version. Other modern browsers should work but aren't tested.
- **The look.** Every screen follows the brand, the visual design and the design reference in `design.md`.
- **Checked by a person.** Passing tests is necessary but not enough. A screen isn't done until someone has used it in Chrome the way a salesperson would, checked it by eye and seen a clean console.

---

# Part 2: Design

## Testing

`npm test` runs three suites in turn, carrying on after a failure, then prints a PASS or FAIL summary and exits 1 if any failed. The backend and frontend unit tests must each cover at least 80% of their code (statements and branches for the backend; statements, branches, functions and lines for the frontend).

### Backend unit tests (pytest, `backend/tests/`)

Each test gets a fresh database file in a temporary folder, and today fixed at Thursday, December 3, 2026, 3:00 PM. Each dashboard figure is tested against a small hand-worked data set, not the sample data.

| File | Covers |
|---|---|
| `test_meta.py` | Today's date and the six stages with their labels and usual probabilities |
| `test_records.py` | Create, read, list, update and delete for each record; the lists' figures; lateness |
| `test_validation.py` | Required fields, ranges, emails, stages and statuses give 422 with their messages; a null for a field every record needs; websites; duplicate names give 409; unknown ids give 404; an activity on both or neither record |
| `test_main_contact.py` | Decision 3 |
| `test_deletes.py` | Each delete rule, with no row left pointing to a deleted record |
| `test_stage_changes.py` | Probabilities, close dates (decision 4), stage-change entries, and the form's own probability and close date |
| `test_positions.py` | Dropping before a card or at the bottom, moves within a column, renumbering, Won with older deals hidden, new deals at the top |
| `test_activities.py` | Logging, editing, marking done, and the overdue and due windows at their edges |
| `test_timelines.py` | Each timeline's contents and order, ties broken by save order, each entry once |
| `test_dashboard.py` | Every dashboard figure, including a half that rounds up, the funnel's edge cases and the 12-month window |
| `test_seed.py` | The sample data's exact counts and promises, repeatability, the `full` size, and rebuilding an older schema |
| `test_persistence.py` | Data survives a new engine on the same file; a missing file is created and seeded, an existing one left alone |
| `test_hosts.py` | Requests to this computer's host names are answered, and any other host is refused |

### Frontend unit tests (Vitest, beside the code)

| File | Covers |
|---|---|
| `lib/format.test.ts` | Money, axis money, counts and percentages, dates, months, timeline times, date and time fields, and mailto links |
| `lib/expected.test.ts` | The same expected-revenue cases as `test_dashboard.py` |
| `lib/board.test.ts` | Moving cards between and within columns, the stage, probability and lateness a move gives, the totals, and undoing one move on its own |
| `lib/meta.test.tsx` | The stages and statuses from the server, and the fallbacks before it answers |
| `lib/validation.test.ts` | Money typed into the value field, emails, websites and optional text |
| `lib/motion.test.ts` | Following the system's reduce-motion setting |
| `lib/theme.test.ts` | Reading the page's mode, switching it, saving the choice, and carrying on when storage fails |
| `styles/tokens.test.ts` | Every token has a light and a dark value; the text tokens meet their contrast in both modes; no other file under `src/` names a color |
| `api/client.test.ts` | JSON requests and replies, error messages, and the server-down flag |
| `api/queryClient.test.ts` | What a change marks stale, and no retries on an error reply |
| `api/hooks.test.ts` | Fetching a record only when wanted, saving activities, a follow-up marked done at once and put back on failure, and undoing one follow-up marked done |
| `App.test.tsx`, `main.test.tsx` | Every address, Page not found, the sidebar's links, waiting for the server's today, and starting on the dashboard |
| `components/AppShell.test.tsx`, `components/ServerDown.test.tsx` | The server-down message after three failed tries |
| `components/DataTable.test.tsx` | Search, the count, sort, the empty state, filter counts and the search-all offer |
| `components/forms.test.tsx` | Each form's checks, the main contact picker and decision 3, stage defaults, context, duplicate names, the value field, and Log activity's time |
| `components/RecordDialog.test.tsx` | Focus on the first field, Escape and Cancel, saving once, labels, and errors beside their field |
| `components/formErrors.test.ts` | Where a failed save's messages go |
| `components/DeleteDialog.test.tsx` | Each record's wording with real counts, zero counts left out, Close only when blocked, and focus |
| `components/Timeline.test.tsx` | Loading and empty states, editing and deleting an activity, and the done checkbox changing at once and going back on failure |
| `components/Sidebar.test.tsx` | The five sections in order, with the current one marked |
| `components/ThemeToggle.test.tsx` | Its label in each mode, and switching |
| `components/chips.test.tsx` and the other small components | Stage, status and Late labels, the stage progress, money, dates and times, counting figures, figure tiles and page headers |
| `pages/Organizations.test.tsx`, `pages/Contacts.test.tsx`, `pages/Deals.test.tsx` | Each table's columns, links, filters, search and sort, and adding, editing and deleting from it |
| `pages/OrganizationPage.test.tsx`, `pages/ContactPage.test.tsx`, `pages/DealPage.test.tsx` | Each record page's header, figures, details, short tables and timeline, and its add, edit, delete and Log activity |
| `pages/Dashboard.test.tsx` | The figures, the panel titles, a follow-up marked done, and Add deal |
| `pages/Pipeline.test.tsx`, `pages/NotFound.test.tsx` | The board page while it loads, and an unknown address |
| `pipeline/Board.test.tsx` | The columns, totals and cards, opening a deal by click and Enter, adding in a column, and keyboard moves |
| `pipeline/useBoardMove.test.tsx` | A move shown at once and then sent, quick moves sent in order, and a failed move put back on its own |
| `dashboard/FollowUps.test.tsx` | The three groups in order, and the empty message |
| `dashboard/RevenueLine.test.tsx`, `dashboard/WonLostBars.test.tsx` | Month labels, the highest and current month, and the exact figures on hover and from the keyboard |
| `dashboard/Funnel.test.tsx`, `dashboard/OpenPipeline.test.tsx`, `dashboard/RecentActivity.test.tsx` | The funnel's shares, the open pipeline's link to the board, and recent activity |

### End-to-end tests (Playwright Test, installed Chrome, `e2e/`)

They start their own servers on ports 8100 and 5180 with their own database (`tmp/e2e.db`), on one worker with no retries. Every test starts from freshly seeded sample data, and today is frozen at December 3, 2026, 3:00 PM in both the backend (`ACCOUNTABLE_TODAY`) and the browser (Playwright's `setFixedTime`). Every test fails on a console error or warning, apart from failed requests a test causes on purpose and names. A leftover `.only` fails the run.

| File | Covers |
|---|---|
| `app.spec.ts` | Opening on the dashboard with sample data, the sidebar, addresses, refresh and Back, and the server-down message |
| `organizations.spec.ts` | Add, search, sort, edit and delete, kept after a refresh; the blocked delete; duplicate names; the organization page; the seed command bringing data back |
| `contacts.spec.ts` | Add a lead and change their status, search and sort, the status filter, delete, and the contact page |
| `deals.spec.ts` | Add, edit and delete, the Open filter with late deals first, searching all deals, and a stage change in the form |
| `pipeline.spec.ts` | Dragging with mouse steps, Won's close date, places kept after a refresh, totals before the reply, a failed move, the keyboard, click and Enter, quick drags, adding in a column, late cards and the 30-day columns |
| `timelines.spec.ts` | A logged follow-up in the timeline and on the dashboard, marking it done, a stage change in every rolled-up timeline and recent activity, editing and deleting an activity |
| `dashboard.spec.ts` | The figures against `/api/dashboard`, a deal won and an overdue follow-up changing them, the charts, the hover, and the open pipeline's link |
| `pages.spec.ts` | Every section and a record page of each kind, with a clean console and the brand fonts in use |
| `theme.spec.ts` | Light by default, and light when an unknown value is saved; the toggle switching the page's colors, all at once; the choice kept after a reload and on another page; no flash of light mode on load; every section, a dialog and a message in dark mode, with a clean console |
| `speed.spec.ts` | The speed targets at full volume, measured inside the page |

### Checks by eye

Not automated: the dashboard and the board compared with the design reference at 1440 by 900, the same two in dark mode checked against the dark tokens and decision 8, and someone using every section and action in Chrome with the console open, in both modes.

The ui-check subagent (`.claude/agents/ui-check.md`) can make a first pass: it screenshots each page of the running app in both modes into `.playwright-mcp/`, reads the console, and reports what's off-brand, broken or different from the spec. It doesn't replace the person's check.
