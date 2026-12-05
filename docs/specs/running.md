# Spec: Running and keeping data

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers running Accountable and keeping its data: `npm run dev` (decision 6), the saved data and first start, the seed, test and check commands, the hooks and CI, the ports and the environment settings.

## Decisions

6\. **The one command.** Someone non-technical has to install Node.js and uv once before anything runs. `docs/STATUS.md` lists those installs and then one command, `npm run dev`. On its first run it installs the npm and Python packages it needs, then starts the app and opens the dashboard in the default browser. Later runs skip the installs.

### Worth knowing

- **No migrations.** The seed rebuilds the tables, so `npm run seed` also fixes a database file made before a schema change. Migrations come with Supabase's Postgres later.

---

# Part 1: Requirements

## Running and keeping data

- **`npm run dev`** starts the backend and the frontend together and opens the dashboard in the browser. It works the same on Mac, Linux and Windows. Its first run installs what's missing, and needs the internet for that. If a port it needs (8000 or 5173) is taken, it stops and says which.
- **Saved data.** The data lives in one SQLite file, `data/accountable.db`, which git ignores. Every change is saved when it's made and is still there after a refresh or a restart.
- **First start.** When the file doesn't exist, the backend creates it and fills it with the sample data before it answers any request.
- **`npm run seed`** replaces all the data with fresh sample data, without asking. It works while the app is running, and the next refresh shows the new data.
- **`npm test`** runs every test and fails if any test fails, or if unit test coverage is under 80%. The tests use their own ports and database file and never touch yours, so they work while `npm run dev` is running.
- **`npm run check`** runs the code checks (Prettier, ESLint, tsc, ruff, ty, a complexity limit of 15 per function and gitleaks), then `npm test`, and fails if any fails. `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting.
- **Committing** runs a pre-commit hook, installed with the packages, that formats the staged files and stages the result, then runs ESLint, ruff check, tsc, ty and gitleaks. It leaves the tests to `npm run check`, so it takes a second or two.
- **Claude Code** runs `npm run check:quick` when it finishes a turn and gets one chance to fix a failure. It can't edit `.env`.
- **CI** runs on every push to any branch. It scans for secrets with gitleaks before installing anything, then runs `npm run check:quick`, so it leaves out the end-to-end tests. Those run locally, with `npm run check` or `npm test`. It needs no secrets.
- **No internet** is needed once the app is installed.

---

# Part 2: Design

## Conventions

Both ends follow these.

- **Ports.** Development uses backend `127.0.0.1:8000` and Vite `5173`. The end-to-end tests use `8100` and `5180`. Every port is strict: if it's taken, the server stops with a message saying which port, rather than moving to another.
- **Environment settings:**
  - `ACCOUNTABLE_DB` is the database file. It defaults to `data/accountable.db`. A relative path is taken from the repo root, whatever folder the process starts in, and the folder is created if it's missing.
  - `ACCOUNTABLE_TODAY` is a local date and time, such as `2026-12-03T15:00:00`. It freezes the backend's clock at that moment.
  - `ACCOUNTABLE_API_PORT` tells Vite's proxy where the backend is. It defaults to 8000.
  - These are never set inline in an npm script, as in `X=1 command`, because Windows' `cmd` can't run that. The Node scripts and the Playwright config pass them instead.

## Backend rules

- **The database connection** waits up to 15 seconds for a lock, so a seed running beside the app makes it wait rather than fail.
