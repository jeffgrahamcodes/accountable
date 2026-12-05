import { defineConfig } from '@playwright/test';
import { API_PORT, AUTH_PORT, DB, PUBLISHABLE_KEY, ROOT, SUPABASE_URL, TODAY, WEB_ORIGIN, WEB_PORT } from './settings';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: '../test-results',
  // All tests share one database file, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  // A leftover test.only would skip every other test, so it fails the run instead.
  forbidOnly: true,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [['list']],
  use: {
    baseURL: WEB_ORIGIN,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      // The stand-in sign-in, in place of Supabase Auth (decision 11).
      command: `node scripts/stand-in-auth.mjs --port ${AUTH_PORT}`,
      cwd: ROOT,
      url: `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`,
      reuseExistingServer: false,
      timeout: 30_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      // Seeded first, so the backend starts on a current database whatever the
      // last run left in it, such as a file made before migrations.
      command:
        `uv run python -m accountable.seed --db ${DB} && ` +
        `uv run uvicorn accountable.main:app --host 127.0.0.1 --port ${API_PORT} --log-level warning`,
      cwd: ROOT,
      // Signed out, /api/meta answers 401, which Playwright counts as up.
      url: `http://127.0.0.1:${API_PORT}/api/meta`,
      // DATABASE_URL is set empty, so the tests use their own file even when the shell names Postgres.
      env: { ACCOUNTABLE_DB: DB, ACCOUNTABLE_TODAY: TODAY, SUPABASE_URL, DATABASE_URL: '' },
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      // --bypass-lock: Vite allows one dev server per project unless told otherwise,
      // and the tests must run while npm run dev is running.
      command: `npm run dev -w frontend -- --port ${WEB_PORT} --strictPort --bypass-lock`,
      cwd: ROOT,
      url: WEB_ORIGIN,
      env: {
        ACCOUNTABLE_API_PORT: String(API_PORT),
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
      },
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
