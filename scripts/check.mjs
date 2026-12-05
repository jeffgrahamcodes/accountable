// npm run check: formatting, lint, types, secrets and every test, in turn,
// even after a failure. Prints which passed and exits 1 if any failed.
// With --quick (npm run check:quick) it leaves out the end-to-end tests.

import { runSteps, TEST_SUITES } from './steps.mjs';

const quick = process.argv.includes('--quick');

const checks = [
  { name: 'Prettier (frontend)', command: 'npx prettier --check .' },
  { name: 'ESLint (frontend, complexity 15)', command: 'npx eslint .' },
  { name: 'tsc (frontend)', command: 'npm run typecheck -w frontend' },
  { name: 'ruff format (backend)', command: 'uv run ruff format --check backend' },
  { name: 'ruff check (backend, complexity 15)', command: 'uv run ruff check backend' },
  { name: 'ty (backend)', command: 'uv run ty check backend' },
  {
    // Every commit, with gitleaks' default rules, so even a committed .env is caught.
    name: 'gitleaks (git history)',
    command: 'gitleaks git --no-banner --redact .',
    env: { GITLEAKS_CONFIG_TOML: '[extend]\nuseDefault = true' },
  },
  // The files on disk, committed or not, allowing the git-ignored .env (see .gitleaks.toml).
  { name: 'gitleaks (working tree)', command: 'gitleaks dir --no-banner --redact .' },
];

runSteps([...checks, ...TEST_SUITES.filter((suite) => !(quick && suite.endToEnd))]);
