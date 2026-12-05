# Spec: Security

Part of the spec: `docs/spec.md` sums up the whole product, defines its terms and indexes the area files. This file covers security: who the backend answers, how tokens, input and shown text are checked, keeping Supabase's Data API out of the tables, links, and secrets. How signing in works is in `auth.md`.

---

# Part 2: Design

## Security

- **Everyone signs in.** Every route under `/api` needs a valid Supabase access token from someone given access, checked on every request (`auth.md`). Without one the reply is 401 and nothing is read or changed. Signed out, the frontend shows only the sign-in screen and sends nothing to `/api`.
- **Only people given access get in.** A valid token isn't enough on its own: Supabase lets anyone sign up to the project unless sign-ups are off, and the publishable key is public. The token must also carry `accountable_access: true` in its `app_metadata`, which only an admin can set, unlike `user_metadata`, which a person can change themselves (decision 13). Sign-ups are turned off in the project as well (`docs/STATUS.md`, Adding people).
- **The person comes from the token,** never from the request, so nobody can act as someone else.
- **The browser holds only the publishable key,** which Supabase means to be public. The database password, in `DATABASE_URL`, never leaves the backend.
- **Supabase's Data API is shut out.** Supabase offers every table in the `public` schema through its Data API to anyone holding the publishable key. So every Accountable table, and Alembic's `alembic_version`, has row level security turned on, with no policies, and the Data API can't read or change any of them. The backend connects as the tables' owner, which row level security doesn't apply to. The migration that makes a table turns it on, on Postgres.
- **No test door.** The backend trusts only the keys published at its own `SUPABASE_URL`. The stand-in sign-in (decision 11) is a separate script that never runs on Render, and the backend has no setting that skips the token check.
- **Where it listens.** In development and with `npm start`, the backend listens on 127.0.0.1 only. On Render it listens on all addresses, as Render needs, behind Render's HTTPS.
- **It answers only requests addressed to it.** A request whose Host isn't `127.0.0.1`, `localhost`, `[::1]` or the service's own onrender.com name (`RENDER_EXTERNAL_HOSTNAME`, set by Render) is refused with 400, so a web page can't reach a local backend through the browser by pointing its own domain at 127.0.0.1 (DNS rebinding). Vite's proxy passes on the browser's Host, which is one of these.
- **The session is kept in local storage,** where any script on the page could read it. That's acceptable because no stored text is ever rendered as HTML and the app loads no scripts from other sites.
- **Sign-in attempts** are limited by Supabase Auth's own rate limits.
- **FastAPI's docs pages** are served only in development, never by the built app.
- **Every input is checked** by Pydantic, and every database statement is built by SQLAlchemy Core, never from strings. The one exception is fixed statements in migrations that SQLAlchemy has nothing for, such as turning on row level security. Nothing from a request ever reaches them.
- **Shown text is escaped** by React, and no stored text is ever rendered as HTML.
- **Website links** are only `http` or `https`, and they open with `rel="noopener noreferrer"`. Email addresses are encoded into their mailto links, so an address can't add fields such as `cc` or `subject`.
- **One secret.** `DATABASE_URL` is Accountable's one secret, because it holds the database password. It lives in the git-ignored `.env` and in Render's settings, never in the repo, `render.yaml` or the browser. `SUPABASE_URL` and the publishable key aren't secret, and the stand-in's test password is a test value that opens nothing real. `npm run check` scans the git history and the working tree with gitleaks, and the pre-commit hook scans each commit's staged changes; only the git-ignored `.env` may hold secrets. Claude Code's hooks stop it from editing `.env`.
