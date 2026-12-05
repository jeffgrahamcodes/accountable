# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It sums up the whole product as it stands today and indexes the area files in `docs/specs/`, one per product area, which hold the detail. Then read only the area files the current change touches. Together they're the source of truth for how it works and looks.

- `docs/STANDARDS.md`: how code is written in this repo. Follow it in every change
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far
- `docs/IMPROVE.md`: how to improve the harness. Follow it at Deploy, after the review fixes and before the merge

Each change has a folder, `docs/changes/<branch name>/`, holding its `intent.md` (what the change is for) and `plan.md` (how it's built). Read only the folder for the current branch (`git branch --show-current`). The other folders are records of past changes, so don't read them.

Update `docs/STATUS.md` when you finish a piece of work. When a change adds or changes behavior, update every spec file it affects in the same change: the area file for each area it changes, and `docs/spec.md` when the summary or an index changes, such as a new area file or decision. Then the spec still describes the whole product.

## Checks

`npm run check` runs every check and exits 1 if any fail. Run it before calling a piece of work done, and fix what it finds without weakening a rule (no disable comments, ignores or lowered thresholds); if a rule doesn't suit the code, ask first.

It runs, in turn and carrying on after a failure, then prints a PASS or FAIL summary:

- Prettier and ESLint (typescript-eslint, React Hooks and jsx-a11y recommended rules) for the frontend, e2e tests and scripts
- ruff format and ruff check for the backend
- A maximum cyclomatic complexity of 15 per function: ESLint's `complexity` and ruff's C901
- tsc for the frontend and ty for the backend
- gitleaks over the git history and the working tree, allowing the git-ignored `.env` (`.gitleaks.toml`)
- `npm test`, with at least 80% unit test coverage for the backend and the frontend

`npm run check:quick` runs the same without the end-to-end tests. `npm run format` fixes the formatting. Run it before `npm run check`: unformatted code is the most common failure, and each one costs a full run.

Hooks run some of this for you:

- A git pre-commit hook (lefthook, `lefthook.yml`, installed by `npm install`) formats the staged files and stages the result, then runs ESLint, ruff check, tsc, ty and gitleaks. It skips the tests.
- In Claude Code, a Stop hook runs `npm run check:quick` when you finish a turn and sends any failure back to you. It blocks only once, so if something still fails, say so in your reply.
- In Claude Code, a PreToolUse hook blocks any edit to `.env`, and any shell command that names it. Ask the user to make the change.

CI (`.github/workflows/ci.yml`) runs on every push to any branch: gitleaks first, then `npm run check:quick`. It leaves out the end-to-end tests, so run `npm run check` yourself to cover them.

## Tests

`npm test` runs every test and exits 1 if any fail, or if unit test coverage is under 80%.

It runs three suites in turn, carrying on after a failure, then prints a PASS or FAIL summary:

- Backend unit tests: pytest, in `backend/tests/` (`npm run test:backend`)
- Frontend unit tests: Vitest, beside the code in `frontend/src/` (`npm run test:frontend`)
- End-to-end tests: Playwright Test with the installed Google Chrome, in `e2e/` (`npm run test:e2e`)

The end-to-end tests start their own servers on ports 8100 and 5180 with their own database (`tmp/e2e.db`), so nothing else needs to be running and your data is never touched. They fail on any browser console error or warning. A leftover `.only` fails the run rather than skipping the other tests.

The test tables in `docs/specs/testing.md` say what each test file proves, and the plan's Proof says what the change's tests will prove. When you add or change a test, make its row in `testing.md` say what it actually proves, and check that the tests prove everything Proof promised.

## Subagents

Two project subagents are in `.claude/agents/`. Both run on Sonnet and never change any code:

- `reviewer` reviews a branch or a commit with `docs/REVIEW.md` and reports its findings by severity. A hook (`.claude/hooks/reviewer-read-only.mjs`) lets its Bash run only commands that read.
- `ui-check` checks the running app in the browser with the Playwright MCP server (`.mcp.json`) against the brand skill and the spec, and reports anything off-brand or broken. Start the app with `npm run dev:local` first, so it signs in with the stand-in and uses the local file, never the team's data on Supabase. A hook (`.claude/hooks/ui-check-files.mjs`) keeps its screenshots in `.playwright-mcp/`, which git ignores.
