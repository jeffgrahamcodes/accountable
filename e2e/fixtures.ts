/* Every test:
   - starts from freshly seeded sample data in tmp/e2e.db
   - has the browser's clock fixed at the same moment as ACCOUNTABLE_TODAY
     (setFixedTime fixes Date and leaves timers running for dnd-kit and animations)
   - starts signed in as Priya Shah through the stand-in sign-in, unless it opts
     out with test.use({ signedInAs: null }) or picks someone else
   - fails on any console error, console warning or page error, apart from the
     messages a test names with consoleGuard.allow() because it causes them on purpose */

import { test as base, expect, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import {
  DB,
  PASSWORD,
  PEOPLE,
  type Person,
  PUBLISHABLE_KEY,
  ROOT,
  SESSION_KEY,
  SUPABASE_URL,
  TODAY,
  WEB_ORIGIN,
} from './settings';

export { expect };

export function seed(size: 'sample' | 'full' = 'sample') {
  // The seed refuses to run when DATABASE_URL names Postgres, so it's left out.
  const env: NodeJS.ProcessEnv = { ...process.env, ACCOUNTABLE_TODAY: TODAY };
  delete env.DATABASE_URL;
  execSync(`uv run python -m accountable.seed --size ${size} --db ${DB}`, { cwd: ROOT, env, stdio: 'pipe' });
}

/* The session the frontend keeps in local storage. */
export interface Session {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  person: Person;
}

/* Signs a person in through the stand-in, the way the sign-in screen does. The
   browser's clock is frozen at TODAY, so the session's expiry is counted from it,
   as the frontend would count it (plan, Risk 10). `life` is how long the session
   has from then, in milliseconds, and defaults to the token's own life. */
export async function signIn(person: Person, life?: number): Promise<Session> {
  const reply = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: person.email, password: PASSWORD }),
  });
  if (!reply.ok) throw new Error(`The stand-in refused ${person.email}: ${reply.status} ${await reply.text()}`);
  const body = await reply.json();
  return {
    access_token: body.access_token,
    refresh_token: body.refresh_token,
    expires_at: new Date(TODAY).getTime() + (life ?? body.expires_in * 1000),
    person: { id: body.user.id, email: body.user.email, name: body.user.user_metadata?.display_name ?? null },
  };
}

export interface ConsoleGuard {
  allow(pattern: RegExp): void;
}

interface Options {
  /* Who the test starts signed in as, or null to start signed out. */
  signedInAs: Person | null;
  /* How long the handed-over session has left, in milliseconds from TODAY. */
  sessionLife: number | undefined;
}

export const test = base.extend<Options & { consoleGuard: ConsoleGuard }>({
  signedInAs: [PEOPLE.priya, { option: true }],
  sessionLife: [undefined, { option: true }],

  // The session goes into the browser's storage before the first page loads.
  storageState: async ({ signedInAs, sessionLife }, use) => {
    if (!signedInAs) {
      await use({ cookies: [], origins: [] });
      return;
    }
    const session = await signIn(signedInAs, sessionLife);
    await use({
      cookies: [],
      origins: [{ origin: WEB_ORIGIN, localStorage: [{ name: SESSION_KEY, value: JSON.stringify(session) }] }],
    });
  },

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
