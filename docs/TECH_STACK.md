This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend keeps the data in a local SQLite database file, using SQLAlchemy Core with no raw SQL, and fills it with the sample data when the database is new.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

For now it runs locally. Later, Supabase will provide sign-in and the database, and the app will be deployed to Render.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together
- `npm test` runs all the tests and fails if any test fails
- `npm run seed` resets the database to the sample data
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

CI is GitHub Actions (`.github/workflows/ci.yml`): on every push to any branch, one `check` job runs gitleaks, then `npm run check` with the runner's Google Chrome, and uploads the Playwright report if it fails. It uses no secrets.

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use a database of their own, so running them never changes your data.
