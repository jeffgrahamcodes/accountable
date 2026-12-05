# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It describes the whole product as it stands today, and it's the source of truth for how it works and looks.

- `docs/STANDARDS.md`: how code is written in this repo. Follow it in every change
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Each change has a folder, `docs/changes/<branch name>/`, holding its `intent.md` (what the change is for) and `plan.md` (how it's built). Read only the folder for the current branch (`git branch --show-current`). The other folders are records of past changes, so don't read them.

Update `docs/STATUS.md` when you finish a piece of work. When a change adds or changes behavior, update `docs/spec.md` in the same change, so it still describes the whole product.

## Tests

`npm test` runs every test and exits 1 if any fail. Run it before calling a piece of work done.

It runs three suites in turn, carrying on after a failure, then prints a PASS or FAIL summary:

- Backend unit tests: pytest, in `backend/tests/` (`npm run test:backend`)
- Frontend unit tests: Vitest, beside the code in `frontend/src/` (`npm run test:frontend`)
- End-to-end tests: Playwright Test with the installed Google Chrome, in `e2e/` (`npm run test:e2e`)

The end-to-end tests start their own servers on ports 8100 and 5180 with their own database (`tmp/e2e.db`), so nothing else needs to be running and your data is never touched. They fail on any browser console error or warning. A leftover `.only` fails the run rather than skipping the other tests.
