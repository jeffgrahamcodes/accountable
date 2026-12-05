# Spec: Running and keeping data

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers running Accountable and keeping its data: `npm run dev` (decision 6) and `npm run dev:local`, the settings in `.env`, the saved data, migrations and first start, the seed, test and check commands, the hooks and CI, and the ports. Render, `npm run build` and `npm start` are in `deploy.md`.

## Decisions

6\. **The one command.** Someone non-technical has to install Node.js and uv once, and put three settings from Supabase's dashboard in `.env`, before anything runs. `docs/STATUS.md` lists those installs, where to find each setting, and then one command, `npm run dev`. On its first run it installs the npm and Python packages it needs, then starts the app and opens it in the default browser, at the sign-in screen. Later runs skip the installs.

### Worth knowing

- **Only the Supabase commands read `.env`.** `npm run dev`, `npm run build` and `npm start` load it and pass its settings to the processes they start. The backend never reads `.env` itself, and `npm run dev:local`, `npm run seed` and the tests never load it, so they can't reach Supabase even when it's filled in. The test scripts also remove `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the environment they pass on, in case they were set in the shell.
- **Migrations.** Alembic's migrations in `backend/migrations/` build the tables and change them, on Postgres and SQLite alike. Every start runs any that haven't run yet, before the backend answers a request, so a deploy with a schema change brings the team's database up to date by itself.

---

# Part 1: Requirements

## Running and keeping data

- **`npm run dev`** starts the backend and the frontend together and opens the app in the browser, on the team's data in Supabase and signing in with Supabase. It works the same on Mac, Linux and Windows. Its first run installs what's missing. If a setting is missing from `.env`, it stops, names the setting, and mentions `npm run dev:local`. If a port it needs (8000 or 5173) is taken, it stops and says which.
- **`npm run dev:local`** runs the same app on the local SQLite file `data/accountable.db`, with the stand-in sign-in (decision 11) in place of Supabase. It needs no internet connection and touches nobody's data, so it's what ui-check uses, and it works offline. If a port it needs (8000, 5173 or 8001) is taken, it stops and says which.
- **Saved data.** The team's data lives in Postgres on Supabase. `npm run dev:local` keeps its data in `data/accountable.db`, which git ignores. Every change is saved when it's made and is still there after a refresh or a restart.
- **First start.** A new database, with no tables yet, is built by the migrations and filled with the sample data before the backend answers any request. A database that already has its tables is never filled, even when it's empty. For `npm run dev:local`, a missing file counts as a new database.
- **A local file from before migrations,** one that has the tables but no record of migrations, is refused at start with: "data/accountable.db was made before migrations. Run npm run seed to rebuild it with fresh sample data."
- **`npm run seed`** replaces all the data in the local SQLite file with fresh sample data, without asking. It works while `npm run dev:local` is running, and the next refresh shows the new data. It never reads `.env`, and it never touches the team's data: when `DATABASE_URL` in its environment points at Postgres, it stops with "npm run seed only resets the local SQLite file. DATABASE_URL points at Postgres, so nothing was changed." and exits with 1.
- **`npm test`** runs every test and fails if any test fails, or if unit test coverage is under 80%. The tests use their own ports, database file and stand-in sign-in, and never touch yours or Supabase, so they work while either dev command is running.
- **`npm run check`** runs the code checks (Prettier, ESLint, tsc, ruff, ty, a complexity limit of 15 per function and gitleaks), then `npm test`, and fails if any fails. `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting.
- **Committing** runs a pre-commit hook, installed with the packages, that formats the staged files and stages the result, then runs ESLint, ruff check, tsc, ty and gitleaks. It leaves the tests to `npm run check`, so it takes a second or two.
- **Claude Code** runs `npm run check:quick` when it finishes a turn and gets one chance to fix a failure. It can't edit `.env`.
- **CI** runs on every push to any branch. It scans for secrets with gitleaks before installing anything, then runs `npm run check:quick`, so it leaves out the end-to-end tests. Those run locally, with `npm run check` or `npm test`. It needs no secrets, because no test reaches Supabase.
- **The internet.** `npm run dev`, `npm start` and the team's app on Render need an internet connection, for Supabase. Once installed, `npm run dev:local` and the tests don't.

---

# Part 2: Design

## Conventions

Both ends follow these.

- **Ports.** Development uses backend `127.0.0.1:8000` and Vite `5173`, and `npm run dev:local` adds the stand-in sign-in on `8001`. The end-to-end tests use `8100`, `5180` and `8101`. `npm start` uses `8000`. Every port is strict: if it's taken, the server stops with a message saying which port, rather than moving to another.
- **Environment settings:**
  - `DATABASE_URL` is the team's database: Supabase's session pooler connection string (`deploy.md`). When it's set, the backend uses it and ignores `ACCOUNTABLE_DB`. It holds the database password, so it's a secret.
  - `SUPABASE_URL` is the Supabase project's address, `https://<project>.supabase.co`. The frontend signs in there, and the backend checks tokens against the keys published there. The backend won't start without it. `npm run dev:local` and the end-to-end tests point it at the stand-in.
  - `SUPABASE_PUBLISHABLE_KEY` is the project's publishable key, which starts `sb_publishable_`. The frontend sends it with every request to Supabase Auth. It's meant to be public, and it's built into the frontend.
  - `ACCOUNTABLE_TIMEZONE` is the team's time zone as an IANA name: `America/New_York`, set in `render.yaml` (decision 10). Without it, the backend uses the computer's own time zone. A name that isn't a time zone stops the backend at start, with a message saying so.
  - `ACCOUNTABLE_DB` is the SQLite file, used when `DATABASE_URL` isn't set. It defaults to `data/accountable.db`. A relative path is taken from the repo root, whatever folder the process starts in, and the folder is created if it's missing.
  - `ACCOUNTABLE_TODAY` is a local date and time, such as `2026-12-03T15:00:00`. It freezes the backend's clock at that moment.
  - `ACCOUNTABLE_API_PORT` tells Vite's proxy where the backend is. It defaults to 8000.
  - These are never set inline in an npm script, as in `X=1 command`, because Windows' `cmd` can't run that. The Node scripts and the Playwright config pass them instead.

## Backend rules

- **The SQLite connection** waits up to 15 seconds for a lock, so a seed running beside the app makes it wait rather than fail. Every transaction but a read takes the write lock as it begins (`BEGIN IMMEDIATE`). A save reads its person's row before it writes, and SQLite can't turn a read lock into a write lock while another save holds one, so two saves at once, as from two tabs, would otherwise fail rather than wait.
- **The Postgres connections** are kept in a pool and checked before use, so one the pooler closed while it sat idle is replaced rather than failing a request.
