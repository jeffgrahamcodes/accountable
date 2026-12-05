/* Signing in, staying signed in and signing out (docs/specs/auth.md), against
   the stand-in sign-in (decision 11). Signing out is in the menu under your
   initials (shell.md). */

import type { Page } from '@playwright/test';
import { expect, open, signIn, test } from './fixtures';
import { API, apiGet, count, signOut, storedSession } from './helpers';
import { OUTSIDER, PASSWORD, PEOPLE, PUBLISHABLE_KEY, SESSION_KEY, SUPABASE_URL, TODAY } from './settings';

const SECTIONS = [
  '/',
  '/organizations',
  '/organizations/1',
  '/contacts',
  '/contacts/1',
  '/deals',
  '/deals/1',
  '/pipeline',
];

// Every route under /api, with a body each change would accept.
const ROUTES: [method: string, path: string, body?: object][] = [
  ['GET', '/meta'],
  ['GET', '/me'],
  ['GET', '/organizations'],
  ['POST', '/organizations', { name: 'Signed out' }],
  ['GET', '/organizations/1'],
  ['PATCH', '/organizations/1', { name: 'Signed out' }],
  ['DELETE', '/organizations/1'],
  ['GET', '/organizations/1/timeline'],
  ['GET', '/contacts'],
  ['POST', '/contacts', { name: 'Signed out' }],
  ['GET', '/contacts/1'],
  ['PATCH', '/contacts/1', { name: 'Signed out' }],
  ['DELETE', '/contacts/1'],
  ['GET', '/contacts/1/timeline'],
  ['GET', '/deals'],
  ['POST', '/deals', { name: 'Signed out', organization_id: 1, value: 1000, close_date: '2026-12-31' }],
  ['GET', '/deals/1'],
  ['PATCH', '/deals/1', { name: 'Signed out' }],
  ['DELETE', '/deals/1'],
  ['POST', '/deals/1/move', { stage: 'won', before_id: null }],
  ['GET', '/deals/1/timeline'],
  ['GET', '/pipeline'],
  ['POST', '/activities', { type: 'note', contact_id: 1, description: 'Signed out', occurred_at: TODAY }],
  ['PATCH', '/activities/1', { description: 'Signed out' }],
  ['DELETE', '/activities/1'],
  ['GET', '/search?q=harbor'],
  ['GET', '/dashboard'],
];

const RENEWAL = '/auth/v1/token?grant_type=refresh_token';
const SIGN_IN_TO_CONTINUE = 'Sign in to continue.';
const NO_ACCESS = "This account hasn't been given access to Accountable. Ask whoever runs it to add you.";
const isApi = (url: string) => new URL(url).pathname.startsWith('/api/');

function signInButton(page: Page) {
  return page.getByRole('button', { name: 'Sign in' });
}

async function expectSignInScreen(page: Page) {
  await expect(signInButton(page)).toBeVisible();
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
  await expect(page.getByText('No account? Ask whoever runs Accountable to add you.')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(0);
}

async function fillAndSignIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await signInButton(page).click();
}

test.describe('signed out', () => {
  test.use({ signedInAs: null });

  test('every section shows the sign-in screen, keeps its address, and sends nothing to /api', async ({ page }) => {
    const apiRequests: string[] = [];
    page.on('request', (r) => {
      if (isApi(r.url())) apiRequests.push(r.url());
    });
    for (const path of [...SECTIONS, '/no-such-page']) {
      await page.goto(path);
      await expectSignInScreen(page);
      await expect(page).toHaveURL(path);
    }
    await page.waitForLoadState('networkidle');
    expect(apiRequests).toEqual([]);
  });

  test('every API route refuses without a good token or without access, and changes nothing', async ({ request }) => {
    const before = await signIn(PEOPLE.priya);
    const asPriya = { Authorization: `Bearer ${before.access_token}` };
    const organizations = await (await request.get(`${API}/organizations`, { headers: asPriya })).json();
    const deal = await (await request.get(`${API}/deals/1`, { headers: asPriya })).json();
    const outsider = await signIn(OUTSIDER);

    const refusals: [headers: Record<string, string>, message: string][] = [
      [{}, SIGN_IN_TO_CONTINUE],
      [{ Authorization: 'Bearer not-a-token' }, SIGN_IN_TO_CONTINUE],
      [{ Authorization: `Bearer ${outsider.access_token}` }, NO_ACCESS],
    ];
    for (const [headers, message] of refusals) {
      for (const [method, path, body] of ROUTES) {
        const reply = await request.fetch(`${API}${path}`, { method, headers, data: body });
        expect(reply.status(), `${method} ${path}`).toBe(401);
        expect(await reply.json(), `${method} ${path}`).toEqual({ message });
      }
    }

    expect(await (await request.get(`${API}/organizations`, { headers: asPriya })).json()).toEqual(organizations);
    expect(await (await request.get(`${API}/deals/1`, { headers: asPriya })).json()).toEqual(deal);
    expect((await request.get(`${API}/contacts/1`, { headers: asPriya })).status()).toBe(200);
  });

  test('signing in opens the address that was asked for, and keeps the session', async ({ page }) => {
    await page.goto('/pipeline');
    await expectSignInScreen(page);
    await fillAndSignIn(page, PEOPLE.priya.email, PASSWORD);
    await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible();
    await expect(page).toHaveURL('/pipeline');
    await expect(page.getByTestId('board-totals')).toContainText('70 open deals');

    const session = await storedSession(page);
    expect(session?.person).toEqual(PEOPLE.priya);
    expect(session?.expires_at).toBe(new Date(TODAY).getTime() + 3600_000);
  });

  test('someone the sign-in service knows but who has no access is told so and signed out', async ({
    page,
    consoleGuard,
  }) => {
    // The backend refuses their first requests with 401, which Chrome logs (decision 13).
    consoleGuard.allow(/status of 401 .*\/api\//);
    await page.goto('/organizations');
    await fillAndSignIn(page, OUTSIDER.email, PASSWORD);
    await expect(page.getByText(NO_ACCESS)).toBeVisible();
    await expectSignInScreen(page);
    await expect(page).toHaveURL('/organizations');
    expect(await storedSession(page)).toBeNull();
  });

  test('a wrong password says so, and the right one then signs in', async ({ page, consoleGuard }) => {
    // Supabase answers a wrong password with 400, which Chrome logs (auth.md, Worth knowing).
    consoleGuard.allow(/status of 400 .*\/auth\/v1\/token\?grant_type=password/);
    await page.goto('/organizations');
    const reply = page.waitForResponse((r) => r.url().includes('/auth/v1/token?grant_type=password'));
    await fillAndSignIn(page, PEOPLE.priya.email, 'not-the-password');
    expect((await reply).status()).toBe(400);
    await expect(page.getByText("That email and password don't match an account.")).toBeVisible();
    await expectSignInScreen(page);
    expect(await storedSession(page)).toBeNull();

    await page.getByLabel('Password').fill(PASSWORD);
    await signInButton(page).click();
    await expect(count(page, '60 organizations')).toBeVisible();
  });
});

test('a signed-in browser stays signed in after a reload and in a new tab', async ({ page, context }) => {
  await open(page, '/');
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  await expect(signInButton(page)).toHaveCount(0);

  const other = await context.newPage();
  await other.goto('/organizations');
  await expect(count(other, '60 organizations')).toBeVisible();
  await expect(signInButton(other)).toHaveCount(0);
  await other.close();
});

test.describe('a session a minute and a second from expiring', () => {
  test.use({ sessionLife: 61_000 });

  test('is renewed a minute early, and the next requests carry the new token', async ({ page }) => {
    const handed = (await storedSession(page))!;
    const renewal = page.waitForResponse((r) => r.url().includes(RENEWAL));
    await open(page, '/');

    const reply = await renewal;
    expect(reply.status()).toBe(200);
    const renewed = await reply.json();
    expect(renewed.access_token).not.toBe(handed.access_token);
    await expect.poll(async () => (await storedSession(page))?.access_token).toBe(renewed.access_token);
    expect((await storedSession(page))?.expires_at).toBe(new Date(TODAY).getTime() + 3600_000);

    const next = page.waitForRequest((r) => isApi(r.url()) && r.url().includes('/organizations'));
    await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Organizations' }).click();
    expect((await next).headers().authorization).toBe(`Bearer ${renewed.access_token}`);
    await expect(count(page, '60 organizations')).toBeVisible();
    expect((await apiGet<{ email: string }>(page, '/me')).email).toBe(PEOPLE.priya.email);
  });
});

test.describe('a session that has already expired', () => {
  test.use({ sessionLife: -60_000 });

  test('is renewed on opening, before any request goes to /api', async ({ page }) => {
    const handed = (await storedSession(page))!;
    const order: string[] = [];
    const tokens = new Set<string>();
    page.on('request', (r) => {
      if (r.url().includes(RENEWAL)) order.push('renewal');
      else if (isApi(r.url())) {
        order.push('api');
        tokens.add(r.headers().authorization);
      }
    });
    const renewal = page.waitForResponse((r) => r.url().includes(RENEWAL));
    await open(page, '/');
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();

    const renewed = await (await renewal).json();
    expect(order[0]).toBe('renewal');
    expect(order).toContain('api');
    expect([...tokens]).toEqual([`Bearer ${renewed.access_token}`]);
    expect(renewed.access_token).not.toBe(handed.access_token);
  });
});

test.describe('signing out', () => {
  test('from the menu ends the session at the sign-in service, forgets it and shows the sign-in screen', async ({
    page,
  }) => {
    const handed = (await storedSession(page))!;
    await open(page, '/organizations');
    await expect(count(page, '60 organizations')).toBeVisible();
    await signOut(page);

    await expectSignInScreen(page);
    await expect(page).toHaveURL('/organizations');
    expect(await page.evaluate((key) => localStorage.getItem(key), SESSION_KEY)).toBeNull();
    const renewal = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: handed.refresh_token }),
    });
    expect(renewal.status).toBe(400);
  });

  test('in one tab signs out every open tab at once', async ({ page, context }) => {
    await open(page, '/');
    const other = await context.newPage();
    await other.goto('/deals');
    await expect(count(other, '70 deals')).toBeVisible();

    await signOut(page);
    await expectSignInScreen(other);
    await expect(other).toHaveURL('/deals');
  });

  test("shows none of the last person's data to the next one, even for a moment", async ({ page }) => {
    await open(page, '/organizations');
    await expect(count(page, '60 organizations')).toBeVisible();
    await signOut(page);

    // The next person's requests are held, so anything on screen could only have come from the last session.
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(
      (url) => url.pathname.startsWith('/api/'),
      async (route) => {
        await held;
        await route.continue();
      },
    );
    await fillAndSignIn(page, PEOPLE.tom.email, PASSWORD);
    await expect(page.getByRole('button', { name: 'Your menu: Tom Becker' })).toHaveText('TB');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0);
    await expect(count(page, '60 organizations')).toHaveCount(0);
    await expect(page.locator('tbody tr')).toHaveCount(0);

    release();
    await expect(count(page, '60 organizations')).toBeVisible();
  });
});
