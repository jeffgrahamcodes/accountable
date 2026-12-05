import { defineConfig } from '@playwright/test';
import { API_PORT, DB, ROOT, TODAY, WEB_PORT } from './settings';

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
  // On CI, also an HTML report with the failed tests' traces, which the workflow uploads when the run fails.
  reporter: process.env.CI ? [['list'], ['html', { outputFolder: '../playwright-report', open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: `uv run uvicorn accountable.main:app --host 127.0.0.1 --port ${API_PORT} --log-level warning`,
      cwd: ROOT,
      url: `http://127.0.0.1:${API_PORT}/api/meta`,
      env: { ACCOUNTABLE_DB: DB, ACCOUNTABLE_TODAY: TODAY },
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
      url: `http://localhost:${WEB_PORT}`,
      env: { ACCOUNTABLE_API_PORT: String(API_PORT) },
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
