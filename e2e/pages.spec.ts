/* The automated part of checking every screen: the sign-in screen, every section
   and a record page of each kind, with a clean console (the fixture fails the test
   otherwise) and the brand fonts. */

import { expect, test } from './fixtures';
import { apiGet } from './helpers';

test.describe('signed out', () => {
  test.use({ signedInAs: null });

  test('the sign-in screen, with a clean console and the brand fonts', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
    const tagline = page.getByText(/^Customers, deals and follow-ups in one place$/);
    const fonts = {
      body: await page.evaluate(() => getComputedStyle(document.body).fontFamily),
      button: await page.getByRole('button', { name: 'Sign in' }).evaluate((el) => getComputedStyle(el).fontFamily),
      tagline: await tagline.evaluate((el) => getComputedStyle(el).fontFamily),
    };
    expect(fonts.body).toContain('Instrument Sans');
    expect(fonts.button).toContain('Instrument Sans');
    expect(fonts.tagline).toContain('Instrument Serif');
  });
});

test('every section and a record page of each kind, with a clean console and the brand fonts', async ({ page }) => {
  const deals = await apiGet<{ id: number; name: string; contact_id: number | null; organization_id: number }[]>(
    page,
    '/deals',
  );
  const deal = deals.find((d) => d.contact_id)!;
  const paths = [
    '/',
    '/organizations',
    `/organizations/${deal.organization_id}`,
    '/contacts',
    `/contacts/${deal.contact_id}`,
    '/deals',
    `/deals/${deal.id}`,
    '/pipeline',
  ];
  for (const path of paths) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
  }

  await page.goto('/');
  await expect(page.getByRole('group', { name: 'Open pipeline' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(() => ({
    body: getComputedStyle(document.body).fontFamily,
    summary: getComputedStyle(document.querySelector('h1 + p')!).fontFamily,
    figure: getComputedStyle(document.querySelector('[role="group"] > div:nth-child(2)')!).fontFamily,
    loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')),
  }));
  expect(fonts.body).toContain('Instrument Sans');
  expect(fonts.summary).toContain('Instrument Serif');
  expect(fonts.figure).toContain('JetBrains Mono');
  expect(new Set(fonts.loaded)).toEqual(new Set(['Instrument Sans', 'Instrument Serif', 'JetBrains Mono']));
});
