# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Tests

`npm test` runs every test and exits 1 if any fail. Run it before calling a piece of work done.

It runs three suites in turn, carrying on after a failure, then prints a PASS or FAIL summary:

- Backend unit tests: pytest, in `backend/tests/` (`npm run test:backend`)
- Frontend unit tests: Vitest, beside the code in `frontend/src/` (`npm run test:frontend`)
- End-to-end tests: Playwright Test with the installed Google Chrome, in `e2e/` (`npm run test:e2e`)

The end-to-end tests start their own servers on ports 8100 and 5180 with their own database (`tmp/e2e.db`), so nothing else needs to be running and your data is never touched. They fail on any browser console error or warning. A leftover `.only` fails the run rather than skipping the other tests.
