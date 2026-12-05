This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend keeps the data in Postgres on Supabase, using SQLAlchemy Core with no raw SQL and Alembic for migrations, and fills it with the sample data when the database is new. A local SQLite file stands in for it in `npm run dev:local` and the tests.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

Supabase provides sign-in (Supabase Auth, with an email and password) and the database. The app is deployed to Render as one web service, described by `render.yaml`, where FastAPI serves the built frontend and the API.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together, on Supabase; `npm run dev:local` runs them on the local file with a stand-in sign-in
- `npm run build` builds the frontend, and `npm start` runs the built app the way Render does
- `npm test` runs all the tests and fails if any test fails
- `npm run seed` resets the local database file to the sample data
- `npm run check` runs every check below and every test, and fails if any fails; `npm run check:quick` leaves out the end-to-end tests
- `npm run format` fixes the formatting

Code checks:

1. Prettier and ESLint (typescript-eslint, React Hooks and jsx-a11y recommended rules) for the TypeScript, and tsc
2. ruff (format and check) and ty for the Python
3. A maximum cyclomatic complexity of 15 per function, in both languages
4. gitleaks for secrets, over the git history and the working tree
5. At least 80% unit test coverage for the backend (pytest-cov) and the frontend (Vitest's v8 coverage)

Hooks:

- A git pre-commit hook, run by lefthook (`lefthook.yml`), formats the staged files, then runs lint, types and gitleaks, without the tests
- Claude Code hooks (`.claude/settings.json`, scripts in `.claude/hooks/`) run `npm run check:quick` when Claude finishes a turn, and block any edit to `.env`

Subagents, in `.claude/agents/`, both on Sonnet:

- reviewer reviews a change with `docs/REVIEW.md`. Its hook lets its Bash run only commands that read
- ui-check checks the running app with the Playwright MCP server (`.mcp.json`) against the brand skill and the spec. Its hook keeps its screenshots in the git-ignored `.playwright-mcp/`

CI is GitHub Actions (`.github/workflows/ci.yml`): on every push to any branch, one `check` job runs gitleaks, then `npm run check:quick`, which leaves out the end-to-end tests. It uses no secrets.

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use a database of their own and a stand-in sign-in, so running them never changes your data or reaches Supabase.
