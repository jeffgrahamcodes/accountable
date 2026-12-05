# Status

## How to run

Install these once:

- [Node.js](https://nodejs.org) 24 or later
- [uv](https://docs.astral.sh/uv/getting-started/installation/), the Python package manager
- [Google Chrome](https://www.google.com/chrome/), for the end-to-end tests
- [gitleaks](https://github.com/gitleaks/gitleaks#installing), for `npm run check` (`brew install gitleaks` on a Mac)

### The Supabase settings

The team's data and sign-ins are in a Supabase project. Put three settings from its dashboard in a file called `.env` in this folder. Git ignores it, and only you edit it:

```
DATABASE_URL=postgresql://postgres.<project>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

- `DATABASE_URL`: Connect (top of the project), then the **Session pooler** connection string, on port 5432, with the database password filled in. It's the one secret.
- `SUPABASE_URL`: Project Settings, Data API, the project URL.
- `SUPABASE_PUBLISHABLE_KEY`: Project Settings, API Keys, the publishable key, which starts `sb_publishable_`.

Under Project Settings, JWT Keys, the signing key in use must be ECC (P-256). Older projects sign with a shared secret, which the backend refuses: rotate to an ECC key there first.

### Adding people

There's no sign-up page, and the Supabase project mustn't allow sign-ups either. Once, in Authentication, Sign In / Providers, turn off **Allow new users to sign up**.

Add each person in Authentication, Users, Add user, Create new user, with their email and a password, and Auto Confirm User ticked. Then give them access, and the display name Accountable shows, in the SQL editor, with their name and email:

```sql
update auth.users
set raw_app_meta_data = raw_app_meta_data || '{"accountable_access": true}',
    raw_user_meta_data = raw_user_meta_data || '{"display_name": "Priya Shah"}'
where email = 'priya@yourcompany.com';
```

Without access, Accountable refuses them even though Supabase lets them sign in (decision 13). Someone without a display name shows as their email. A new name, or access taken away, shows once they next sign in, or within the hour.

### Running it

```
npm run dev
```

The first run installs the packages it needs, starts the backend and the frontend and opens the sign-in screen at http://localhost:5173. It needs the internet, for Supabase. If a setting is missing from `.env`, it stops and names it. The first start on a new Supabase database builds the tables and fills them with the sample data. Press Ctrl+C to stop.

```
npm run dev:local
```

The same app on the local file `data/accountable.db`, with a stand-in for Supabase's sign-in. It reads no `.env`, needs no internet and never touches the team's data. Sign in as `priya@accountable.example` (Priya Shah), `tom@accountable.example` (Tom Becker) or `jo@accountable.example` (no display name), each with the stand-in's test password, `stand-in-password`. `outsider@accountable.example` signs in too, but hasn't been given access, so Accountable refuses them. A `data/accountable.db` from before this change is refused with a message: run `npm run seed` to rebuild it.

Other commands:

- `npm run seed` replaces all the data in the local file with fresh sample data. It works while `npm run dev:local` is running; refresh the browser to see it. It never touches Supabase: when `DATABASE_URL` is set in the shell, it stops and changes nothing.
- `npm run build` builds the frontend into `frontend/dist/`, and `npm start` builds it and runs the built app the way Render does, at http://localhost:8000, on Supabase with the settings in `.env`.
- `npm test` runs the backend, frontend and end-to-end tests, and fails if unit test coverage is under 80%. The tests use their own ports (8100, 5180 and 8101), their own database (`tmp/e2e.db`) and the stand-in sign-in, so they never touch your data or Supabase and work while either dev command is running.
- `npm run check` runs the code checks and then `npm test`; `npm run check:quick` skips the end-to-end tests. `npm run format` fixes the formatting.
- `git commit` runs a pre-commit hook, installed along with the packages, that formats the staged files and then runs lint, types and gitleaks on them.

If a port is taken (8000 or 5173, and 8001 for `npm run dev:local`), the command stops and says which port. Close whatever is using it and run it again.

### Deploying to Render

`render.yaml` describes one free web service. In Render, choose New, Blueprint, and pick this repo. Render asks for `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`: enter the same values as in `.env`. Before creating it, set the service's region in `render.yaml` to the one nearest the Supabase project (it says `virginia`). Render then deploys each change to `main`, and the team uses the onrender.com address it gives. The free plan sleeps after 15 minutes without a visit, and the next visit waits about a minute while it starts.

## Plan: done

`docs/changes/mvp/intent.md` is agreed. The interview settled deletes (linked records are kept and unlinked, and an organization with deals can't be deleted), which links are required, rolled-up timelines, the close date set on Won or Lost, the stage probabilities, the board's Won and Lost columns, the dashboard's 12-month period and 7-day follow-up window, the sample data's business and the data volume.

## Design: done

`docs/spec.md` is agreed: requirements in Part 1, design in Part 2, and the concerns at the top settled, with every recommendation taken.

Three mockups of the dashboard and the pipeline are in `docs/mockups/`, each as HTML with a screenshot beside it at 1440 wide. They share one set of sample data (`mockup.js`) and the brand tokens (`tokens.css`).

- **A** (`a-*`): white sidebar, roomy, in the spec's order. Revenue line with a light fill, follow-ups beside it, then bars, funnel and pipeline in a row, recent activity across the bottom. Serif only for the tagline and summary line.
- **B** (`b-*`): Midnight sidebar, dense. The whole dashboard fits one 1440 by 900 screen, with follow-ups and recent activity scrolling in a right-hand column. The board shows a card mid-drag with the gap where it'll land.
- **C** (`c-*`): sidebar on the page background, serif used most: a large summary headline, serif panel titles and a sentence of board totals. Follow-ups run down the right like an agenda; the funnel's bars are joined by connectors; cards show probability as a meter.

Chosen: mockup A's dashboard and mockup C's pipeline, with the board inside A's shell. See "Chosen design" in `docs/spec.md`.

## Build: done

`docs/changes/mvp/plan.md` is implemented, all nine phases. `npm test` passes: 128 backend tests (pytest), 61 frontend tests (Vitest) and 41 end-to-end tests (Playwright in Chrome), with every end-to-end test failing on any console error or warning.

- Phase 1, skeleton and test harness: done. `npm run dev` installs, starts both servers and opens the shell. `npm test` runs pytest, Vitest and Playwright and passes.
- Phase 2, database and records: done. Five tables in SQLAlchemy Core, organizations, contacts and deals with their list figures, the main contact rule and the delete rules.
- Phase 3, stage changes, board places, activities and timelines: done. One function applies the stage rules for both the board and the form; cards are placed by the card they're dropped before.
- Phase 4, dashboard figures and sample data: done. `GET /api/dashboard` returns every figure. `npm run seed` rebuilds the tables and fills them (60 organizations, 180 contacts, 200 deals, 1,200 activities); a missing database file is seeded on first start. The backend has 128 pytest tests.
- Phase 5, frontend foundations: done. The API client and hooks, money and date formats, chips, one DataTable for all three tables (sort, search, filters, virtual rows), the four forms with checks that mirror the backend's, and the delete dialog with real counts. 57 Vitest tests.
- Phase 6, tables, record pages and timelines: done. The three tables, the organization, contact and deal pages, the timelines and Log activity. End-to-end tests for organizations, contacts and deals pass (criteria 2 and 3); the timeline tests that also check the dashboard come with Phase 8.
- Phase 7, the pipeline board: done. Mockup C's board with dnd-kit: drag between and within columns with a gap where the card will land, keyboard moves on Space, totals that change on drop before the server replies, a failed move put back with a message, and quick drags saved one at a time in order. 11 end-to-end tests, stable over repeated runs.
- Phase 8, the dashboard: done. Mockup A's dashboard: the summary line, four figures, the revenue line (current month dashed, best month labelled, exact amounts on hover), won and lost bars, the funnel, the open pipeline bar and table, follow-ups that mark done at once, and recent activity. Dashboard and timeline end-to-end tests pass.
- Phase 9, speed, look and finish: done. At full volume every page shows its data in about 0.5 to 0.6 seconds, search and sort respond in 13 to 50ms, and a dropped card's totals change about 45ms after the drop. The dashboard and board were measured against mockups A and C in Playwright at 1440 by 900. Every panel, chart area and card now sits at the mockup's position and size to the pixel. The board is 8px further right than in C because it's in A's sidebar, as the spec says. The last pass fixed the summary line's height, both charts' axes, tick steps and bar widths, the dashed month's dashes, the pipeline table's stage names, the spacing in "Moved from" lines and the board's bottom edge.

### Decided during the build

These differ from, or add to, what `docs/changes/mvp/plan.md` says:

- **Library versions.** npm's latest React Router is 8 and TanStack Table is 9. The plan names React Router 7, and Table 9 rewrote its API, so both are pinned: React Router 7 and TanStack Table 8.
- **`httpx2`, not `httpx`,** for FastAPI's TestClient, because the current Starlette warns that `httpx` is deprecated there.
- **`--bypass-lock` on the test frontend.** Vite 8 allows one dev server per project. The flag lets `npm test` run while `npm run dev` is running, as the plan requires.
- **The seed's one transaction** uses Python 3.12's `sqlite3` `autocommit=False`, which puts table drops and creates inside the transaction without raw SQL.
- **No React StrictMode.** People only run the dev server, where StrictMode renders everything twice. At full volume that doubled the time for the board's totals to change after a drop.
- **The lifted card isn't tilted,** and cards next to a dropped one don't animate their move. The tilt confused dnd-kit's keyboard moves between columns, and the neighbour animation briefly drew a card above its column.

## Review: in progress

The `mvp` branch was reviewed against `main` with `docs/REVIEW.md` (bugs, security, and a match with `docs/spec.md` and `docs/changes/mvp/plan.md`). `npm test` passed before the review. Findings:

Important:

1. **The deal form drops a close date equal to the saved one** (`backend/accountable/deals.py`). Picking Won fills in today; setting the date back to the deal's saved close date (a deal that really closed on its expected date) saved today instead.
2. **Log activity's time is the moment the page opened** (`frontend/src/components/LogActivity.tsx`). An activity logged 40 minutes later saved the old time, and across midnight it was dated the day before. The time was also cut to the minute, so an activity logged seconds after a drag could sort below the stage change.
3. **The backend accepts any Host header** (`backend/accountable/main.py`). A web page using DNS rebinding could reach `127.0.0.1:8000` and read or change every record, contacts' emails and phones included.

Not blocking:

4. **Re-picking the deal's own organization clears a main contact who has since moved organization** (`frontend/src/components/DealForm.tsx`), against decision 3.
5. **A failed queued change briefly undoes the later ones** (`frontend/src/pipeline/useBoardMove.ts`, `frontend/src/api/hooks.ts`). Each failure restored its own snapshot, wiping the instant changes of moves or follow-ups still waiting.
6. **A timeline's done checkbox isn't instant** (`frontend/src/components/Timeline.tsx`). It waited for the save and refetch, against the spec's instant updates.
7. **The delete dialog loses focus for an organization with deals** (`frontend/src/components/DeleteDialog.tsx`). Cancel was swapped for a new Close button once the counts loaded.
8. **Add contact took its status from the table's filter** (`frontend/src/pages/Contacts.tsx`). The spec says Lead.
9. **"Search all deals" was offered when no deal matches at all** (`frontend/src/components/DataTable.tsx`).
10. **An email with `?` added fields to its mailto link** (`frontend/src/pages/Contacts.tsx`), such as `dana@x.example?cc=...`.

### Left for the person checking it

Success criterion 8 needs a person: start the app with `npm run dev`, use every section and every action in Chrome the way a salesperson would, check each screen by eye against `docs/mockups/a-dashboard.png` and `docs/mockups/c-pipeline.png`, and keep the browser's console open to confirm it stays clean.

Not tested here: the one command on Windows and Linux. The scripts are written for them (Node scripts, no inline environment variables, child processes started with the shell), but they've only been run on macOS.

## Harness: in progress

- **Docs reorganized.** The MVP's `intent.md` and `plan.md` moved to `docs/changes/mvp/`. `docs/spec.md` now describes the whole product as it stands, including the problem it solves, the plan's conventions, the review fixes and the decisions made during the build. `AGENTS.md` says to read the spec first and only the current branch's change folder, and `docs/REVIEW.md` flags code the spec doesn't describe.
- **Coding standards.** `docs/STANDARDS.md` says how code is written here. `AGENTS.md` points to it, and `docs/REVIEW.md` checks every change against it.
- **Checks.** `npm run check` runs Prettier and ESLint (typescript-eslint, React Hooks and jsx-a11y recommended rules), tsc, ruff format and check, ty, a complexity limit of 15 per function, gitleaks, and `npm test` with at least 80% unit test coverage. `npm run check:quick` skips the end-to-end tests and `npm run format` fixes the formatting. Everything they found was fixed without loosening a rule:
  - Prettier and ruff reformatted the code, mostly by expanding one-line CSS rules.
  - The seed's `build` (complexity 49) is split into single-purpose steps over typed dataclasses. The sample data is byte-identical to before.
  - ContactForm, DealForm, OrganizationForm, DeleteDialog, DataTable and ContactPage were split into smaller pieces to get under 15.
  - The forms focus their first field through RecordDialog instead of `autoFocus`, with the same field focused as before.
  - LogActivity reads its "time chosen" ref only in event handlers.
  - Picker's combobox names the popup it controls, and DealCard states its button role.
  - The backend's 37 type errors are fixed. The PATCH models refuse an explicit null with a validator instead of `# type: ignore` (now tested), new rows' ids come from `RETURNING`, and the stages are typed.
  - Frontend unit tests went from 76 to 374, and coverage from 46% to about 97% of statements. The backend has 147 tests at 95% coverage.
- **Versions.** ESLint stays on 9, because eslint-plugin-jsx-a11y doesn't support 10 yet. typescript-eslint doesn't run on TypeScript 7, which has no JavaScript API, so npm installs TypeScript 6 at the root for it, as its peer dependency. tsc still runs TypeScript 7 from `frontend/`.
- **One ESLint warning remains**: react-hooks/incompatible-library on TanStack Table's `useReactTable`. It's about React Compiler, which this app doesn't use, and it's a warning, so the check passes.
- **Hooks.**
  - A lefthook pre-commit hook (`lefthook.yml`) formats the staged files and stages the result, then runs ESLint, ruff check, tsc, ty and gitleaks. It skips the tests, so a commit takes 1 to 2 seconds. Only the staged part of a partly staged file is formatted and committed.
  - In Claude Code, a Stop hook (`.claude/hooks/check-on-stop.mjs`) runs `npm run check:quick`, about 25 seconds, when Claude finishes a turn. A failure goes back to Claude once; at the next stop it lets Claude stop and tells the user if the check still fails.
  - A PreToolUse hook (`.claude/hooks/protect-env.mjs`) blocks Claude's edits to any `.env` file, and any shell command that names one.
  - All three were tested with deliberate failures in a throwaway clone, and the `.env` guard live in a session.
- **CI.** `.github/workflows/ci.yml` runs one `check` job on every push to any branch.
  - It installs gitleaks 8.30.1, checking the download's SHA-256, and scans the history and the files first.
  - Then it sets up Node 24 and uv (setup-uv pinned to v10.4.2, which installs the latest uv) and runs `npm run check:quick`, which leaves out the end-to-end tests. Run `npm run check` locally to cover them.
  - It first ran `npm run check`, with the runner's Google Chrome, and uploaded Playwright's HTML report when it failed. The end-to-end tests, the upload step and Playwright's CI-only HTML report were taken out when it moved to `npm run check:quick`.
  - It has no secrets. Its shell steps were replayed locally in a fresh clone with `CI=true` and UTC, and passed, when it still ran `npm run check`. It hasn't run on GitHub yet.
- **Improving the harness.** `docs/IMPROVE.md` is a short routine for Deploy, after the review fixes and before the merge: learn from what went wrong on the change and fold it back into AGENTS.md, docs/REVIEW.md or the checks. `AGENTS.md` points to it.

## Dark mode: built

`docs/changes/dark-mode/plan.md` is implemented on the `dark-mode` branch, Phases 0 to 5. `npm run check` passes: 147 backend tests, 391 frontend tests and 47 end-to-end tests.

- Phase 0, a light baseline: done. A temporary Playwright spec recorded every page, the sidebar above the toggle, a dialog with its picker open, a delete dialog and a chart tooltip. The three spec test rows now match the plan.
- Phase 1, every color in tokens: done. About 35 raw colors moved into `tokens.css`, and text and icons on bright fills use `--midnight` or `--white` instead of `--ink`. Light mode matched the baseline to the pixel.
- Phase 2, the dark values: done. The `:root[data-theme='dark']` set holds the spec's values. `styles/tokens.test.ts` checks every contrast pair in both modes and fails if any file under `src/` outside `tokens.css` names a color.
- Phase 3, the toggle: done. `lib/theme.ts`, ThemeToggle at the bottom of the sidebar, and a few lines in `index.html` that set the saved mode before the app loads.
- Phase 4, end-to-end: done. `e2e/theme.spec.ts` has 6 tests. Removing the transition rule or the `index.html` script makes the matching test fail.
- Phase 5, by eye and screenshots: done. Every section, dialog, picker, tooltip, success and error message, a dragged card and a 1280 by 720 window, in both modes, with a clean console. The baseline matched again, and the temporary spec and its snapshots are deleted. `dashboard-light`, `dashboard-dark`, `pipeline-light` and `pipeline-dark` are in `docs/changes/dark-mode/`, taken at 1440 by 900 from a throwaway database with today frozen at December 3, 2026, 3:00 PM.

### Decided during the build

- **The pixel comparison had one flake.** About one run in three, 9 pixels at the ends of the won/lost chart's gridlines shift by a fraction of a pixel. The chart's width settles a little differently between runs. It's the same in both modes and isn't a color change.
- **`tokens.test.ts` reads the files from disk,** because Vitest hands CSS imports over empty, even with `?raw`.
- **Messages get `--panel` as their background directly,** next to the existing overrides on Sonner's toasts, instead of through Sonner's own color variables.
- **Light mode's `color-scheme`** moved from `global.css` to `tokens.css`, beside dark mode's.
- **The sidebar is a full-height column,** so the toggle stays at the bottom of the window. Nothing above the toggle moved.

### Review fixes

- **The Stage dropdown's arrow followed light mode only.** It was an inline SVG background with `#456C79` written as `%23456C79`, which the no-raw-color check missed. It's now Lucide's ChevronDown in `--ink-muted`, beside the select in a `.select` wrapper, and the check also finds `%23` colors. In dark mode the arrow is now `#7F9CA6`. In light mode the arrow's pixels are unchanged, and only 13 pixels on the select's rounded corners differ, by 1 in one color channel.

### Improving the harness

`docs/IMPROVE.md` was followed for the first time. Prettier failed three times on this change, twice in the build and once in the review fix, so AGENTS.md now says to run `npm run format` before `npm run check`. The review found three places where a test didn't prove what spec.md or the plan said it did, so AGENTS.md now says to keep spec.md's test rows and the plan's Proof in step with the tests. IMPROVE.md now looks at every session of the change, and keeps a "Seen once" list so the next round can tell when a mistake comes back.

### Left for the person checking it

- Look at dark mode in a real Chrome window. The scrollbars and the date picker's pop-up calendar don't appear in headless screenshots.
- Compare Negotiation's dark blue with New's Cerulean on the board and in the funnel. They're further apart than they look in small screenshots, but both are blue.

## Subagents: built, not yet tried

Two project subagents are in `.claude/agents/`, both on Sonnet. Claude Code loads them when a session starts, so restart it before trying them.

- **reviewer** reviews a branch, a commit or the uncommitted work with `docs/REVIEW.md`, and reports Important findings, then Not blocking, then at most five Nits. Its tools are Read, Grep, Glob and Bash. A PreToolUse hook in its file (`.claude/hooks/reviewer-read-only.mjs`) lets its Bash run only commands that read: `git` diff, log, show, grep, status and the like, `git branch` listing, `grep`, `rg`, `find`, `cat`, `head`, `tail`, `wc`, `ls`, `diff`, `cd`, `echo` and `pwd`. It blocks redirects other than to `/dev/null`, `$(...)`, backticks, `${...}`, braces, `git -c`, `git diff --output`, `find -exec` and `-delete`, and `rg --pre`. It was tried with 46 commands, read and write, and let through only the ones that read.
- **ui-check** opens the running app with the Playwright MCP server at 1440 by 900, screenshots each page in both modes, reads the console, and reports what's broken, off-brand or different from the spec, comparing the dashboard and board with mockups A and C. The brand skill is loaded into it. It has no Edit, Write or Bash, and leaves out the Playwright tools that drag, upload or run code. Its instructions keep it from changing the app's data. The Playwright MCP server saves a relative file name from the project root, so a PreToolUse hook (`.claude/hooks/ui-check-files.mjs`) refuses any file outside `.playwright-mcp/`.

Agent-file hooks only run once the project folder is trusted.

## Spec split by area: done

`docs/spec.md` is now a short summary: the problem, what Accountable is, its terms, and indexes of the area files and the eight decisions. The detail moved word for word into 15 area files in `docs/specs/`: shell, theme, records, organizations, contacts, deals, activities, pipeline, dashboard, sample data, running, architecture, design, security and testing. Each keeps its own decisions and smaller rules, under the original's Part 1 (Requirements) and Part 2 (Design). Only cross-references changed, such as "in Part 1" becoming the file that now holds it.

AGENTS.md says to read `docs/spec.md` first, then only the area files a change touches, and to update every spec file a change affects in the same change. `docs/REVIEW.md`'s spec passes, and the reviewer and ui-check subagents, now cover the area files.

Three code comments still point at sections of the old `spec.md` (`frontend/src/styles/tokens.css`, `frontend/src/styles/tokens.test.ts` and `e2e/theme.spec.ts`). They're left for a change that touches that code.

## Multi-user: built, waiting on the checks against Supabase and Render

`docs/changes/multi-user/intent.md` is agreed. The spec now describes the product with sign-in, search, the user menu and Render: three new area files (`auth.md`, `search.md`, `deploy.md`), four new decisions (9 to 12), and changes to the other area files.

`docs/changes/multi-user/plan.md` groups the files into ten parts that don't share a file, and orders the work in four phases: sign-in and the database, search, the user menu, then Render.

- Phase 1, sign-in and the database: built. `npm run check` passes: 197 backend tests, 449 frontend tests and 57 end-to-end tests. Alembic builds the tables, a new database gets the sample data once, and `npm run seed` refuses Postgres. Every `/api` route checks the Supabase token, and records, activities and stage changes record who did them. The sign-in screen, the session and its renewal, and who on record pages and timelines are in the frontend. The stand-in sign-in serves `npm run dev:local` and the end-to-end tests. Waiting on the person's Supabase setup (plan, Phase 1 step 7).
- Phase 2, search: built. `npm run check` passes: 209 backend tests, 457 frontend tests and 62 end-to-end tests. `GET /api/search` matches part of a name in any case, with a SQLite `lower()` that folds every letter as Postgres's does. The top bar above every page holds the search box. At full volume its results show 180 to 200ms after the last key, 150ms of it the wait for typing to stop.
- Phase 3, the user menu: built. `npm run check` passes: 472 frontend tests and 67 end-to-end tests. The menu under your initials holds your name and email, Light, Dark or System, and Sign out. System is the default and follows the device as it switches. The sidebar's toggle is gone. Signing out ends the session at the sign-in service, signs out every open tab, and clears every piece of data the app was holding. ui-check now runs against `npm run dev:local` and signs in as a stand-in person.
- Phase 4, Render: built, waiting on the person's checks against Supabase and Render. `npm run check` passes: 232 backend tests, 472 frontend tests and 67 end-to-end tests. Today is in `ACCOUNTABLE_TIMEZONE` (decision 10). `uvicorn --factory accountable.main:built_app` serves `frontend/dist/` beside the API, with no docs pages, and answers Render's host name. `render.yaml` describes the free web service. `npm run build` and `npm start` work as `deploy.md` says. The built app was run on this computer against the stand-in sign-in and a scratch database: signing in, search, a reload and a clean console in Chrome.

### Decided during the build

These differ from, or add to, what `docs/changes/multi-user/plan.md` says. The spec's area files are updated to match.

- **Parts 3, 4 and 5 were built by two parallel agents** against the plan's agreed points, while Parts 1 and 2 were built in the main session, then integrated.
- **The e2e backend seeds its database before it starts,** so an old `tmp/e2e.db` from before migrations doesn't stop the run.
- **Renewal fires when its timer does,** without asking the clock again. Under the end-to-end tests' frozen clock, asking again never said the time had come. `lib/auth.test.ts` now renews with a frozen clock too.
- **A renewal that can't reach Supabase keeps the session** and tries again 15 seconds later, so waking a laptop doesn't sign anyone out. A refusal from Supabase still ends it (`auth.md`).
- **Signing out ends this browser's session only** (`scope=local`), not the person's sessions on their other devices (`auth.md`).
- **The stand-in gives a refresh token reused within 10 seconds the current one,** as Supabase does, so two tabs renewing at once both stay signed in (`auth.md`).
- **Search keeps the last results only while the text is typed on or trimmed.** A new search after the box was cleared waits for its own results rather than showing the last search's (`search.md`).
- **Moving a card within its column** sets the moved deal's `updated_by` and `updated_at`, since decision 9 counts moving its card as a change.
- **An unknown `ACCOUNTABLE_TIMEZONE` stops the backend at start,** as a missing `SUPABASE_URL` does (`running.md`).
- **FastAPI's ReDoc page is off** in development too. The docs pages are at `/api/docs` only.
- **A long organization name gives way in a search result.** ui-check found the contact's status chip cut off when the organization name was long. The chip now never shrinks. A result's name keeps its space, and the organization name gives way first, down to a few letters, so deals whose names start with their organization's stay easy to tell apart. `search.spec.ts` checks both with the sample data's longest organization name (`search.md`).
- **Only people given access get in** (decision 13). The reviewer found that anyone could sign themselves up to the Supabase project with the public publishable key, and then use Accountable. The backend now also needs `accountable_access: true` in the token's `app_metadata`, which only an admin can set, and refuses anyone without it with its own 401 message. Adding people says to turn off Supabase's sign-ups and how to give access. The stand-in has an outsider without access, and `test_auth.py` and `auth.spec.ts` prove the refusal (`auth.md`, `security.md`).
- **The independent review's five Important findings are fixed** (`docs/INDEPENDENT_REVIEW.md`):
  - **One lock for the board.** Moving, adding and deleting a deal, and changing its stage in its form, hold the whole board on Postgres with an advisory lock for the transaction, in place of locking the deals in the columns, which missed an empty column (`pipeline.md`). It runs only on Postgres, which no test reaches, so it was checked by hand against a throwaway local Postgres in Docker: two moves, and two new deals, into an empty column at once both got position 0 before the fix, and 0 and 1 after it.
  - **A late 401 ends only the session it was for.** One that arrives after the token was renewed, or someone else signed in, here or in another tab, leaves the new session alone (`auth.md`).
  - **No request goes out with an expired token.** When Supabase can't be reached to renew it, the request fails with the sign-in service's message and the session stays, rather than the backend's 401 ending it (`auth.md`).
  - **The keys that can't be fetched give a 503, not a 401,** so the browser keeps the session, and a failed fetch is tried again after 5 seconds rather than a minute (`auth.md`). This was also the earlier review's first smaller finding.
  - **SQLite saves take the write lock as they begin** (`BEGIN IMMEDIATE`), so two saves at once wait for each other rather than the second failing with "database is locked" (`running.md`). Reads still begin as before.
- **The Render region** in `render.yaml` is `virginia`, nearest the team in New York. Change it to the Supabase project's region before creating the service.

### Left for the person

- **Phase 1, step 7:** in Supabase, check the JWT signing key is ECC (P-256), turn off sign-ups, add two people with access and display names (Adding people), fill in `.env`, then run `npm run dev`: sign in, add and change a record, log an activity and check the names. Check that the security advisor lists no table without row level security, `alembic_version` included, and that someone added without access is refused with its message. Anyone added before the access check needs the SQL in Adding people before they can use Accountable.
- **Phase 4, step 4:** run `npm start` and go through `testing.md`'s checks against Supabase (criterion 6), then create the Render service from `render.yaml`, enter the three settings, and do the same checks on the onrender.com address. The first deploy's build log shows `node --version` (plan, Risk 14).
- **Then (Phase 4, step 6):** the reviewer has reviewed the branch, and its Important finding is fixed (Decided during the build). Of its two smaller findings, the failed key fetch is fixed with the independent review's, and one is open: a person can change their own display name, so "Added by" can name someone else. The independent review's nit is open too: the replies to adding and changing an activity don't carry `added_by` and `changed_by`, which the plan promised. ui-check checks `npm run dev:local` in both modes, and `docs/IMPROVE.md` is followed before the merge.
