/* Every test:
   - starts from freshly seeded sample data in tmp/e2e.db
   - has the browser's clock fixed at the same moment as ACCOUNTABLE_TODAY
     (setFixedTime fixes Date and leaves timers running for dnd-kit and animations)
   - fails on any console error, console warning or page error, apart from the
     messages a test names with consoleGuard.allow() because it causes them on purpose */

import { test as base, expect, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import { DB, ROOT, TODAY } from './settings';

export { expect };

export function seed(size: 'sample' | 'full' = 'sample') {
  execSync(`uv run python -m accountable.seed --size ${size} --db ${DB}`, {
    cwd: ROOT,
    env: { ...process.env, ACCOUNTABLE_TODAY: TODAY },
    stdio: 'pipe',
  });
}

export interface ConsoleGuard {
  allow(pattern: RegExp): void;
}

export const test = base.extend<{ consoleGuard: ConsoleGuard }>({
  consoleGuard: [
    async ({ page }, use) => {
      seed('sample');
      await page.clock.setFixedTime(new Date(TODAY));

      const problems: string[] = [];
      const allowed: RegExp[] = [];
      page.on('console', (message) => {
        const type = message.type();
        if (type === 'error' || type === 'warning') {
          problems.push(`console ${type}: ${message.text()} (${message.location().url})`);
        }
      });
      page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));

      await use({ allow: (pattern) => allowed.push(pattern) });

      const unexpected = problems.filter((p) => !allowed.some((pattern) => pattern.test(p)));
      expect(unexpected, 'the console should stay clean').toEqual([]);
    },
    { auto: true },
  ],
});

/* Opens a page and waits until its data has loaded. */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}
