/* Light and dark mode: the toggle at the bottom of the sidebar, the choice kept
   by the browser, and every part of the app following it (spec.md, App shell). */

import type { Locator, Page } from '@playwright/test';
import { expect, open, test } from './fixtures';
import { apiGet, dialog, save, toast } from './helpers';

const LIGHT_PAGE = 'rgb(240, 244, 245)';
const DARK_PAGE = 'rgb(4, 35, 46)';
const BLACK = 'rgb(0, 0, 0)';

const background = (target: Locator) => target.evaluate((el) => getComputedStyle(el).backgroundColor);
const pageBackground = (page: Page) => background(page.locator('body'));

async function switchToDark(page: Page) {
  await page.getByRole('button', { name: 'Dark mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
}

test('opens in light mode, with the toggle offering dark mode', async ({ page }) => {
  await open(page, '/');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  expect(await pageBackground(page)).toBe(LIGHT_PAGE);
  await expect(page.getByRole('complementary').getByRole('button', { name: 'Dark mode' })).toBeVisible();
});

test('the toggle switches every color at once, and dark mode is kept after a reload and on another page', async ({
  page,
}) => {
  await open(page, '/');
  // The current section's fill fades on hover, so it shows whether the switch waits for transitions.
  const fillAfterClick = await page.evaluate(() => {
    const toggle = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Dark mode')!;
    toggle.click();
    return getComputedStyle(document.querySelector('[aria-current="page"]')!).backgroundColor;
  });
  expect(fillAfterClick).toBe(DARK_PAGE);
  expect(await pageBackground(page)).toBe(DARK_PAGE);
  expect(await background(page.getByRole('complementary'))).toBe(BLACK);
  await expect(page.getByRole('button', { name: 'Light mode' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await pageBackground(page)).toBe(DARK_PAGE);
  await expect(page.getByRole('button', { name: 'Light mode' })).toBeVisible();

  await open(page, '/pipeline');
  expect(await pageBackground(page)).toBe(DARK_PAGE);
});

test('a dark page is dark before the app loads, so it never flashes light', async ({ page }) => {
  await open(page, '/');
  await switchToDark(page);
  // At "interactive" the HTML is parsed but the app's modules, and so its styles, haven't run yet.
  await page.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      if (document.readyState !== 'interactive') return;
      const root = document.documentElement;
      sessionStorage.setItem(
        'early',
        JSON.stringify({
          theme: root.getAttribute('data-theme'),
          colorScheme: getComputedStyle(root).colorScheme,
          appStarted: document.getElementById('root')!.childElementCount > 0,
        }),
      );
    });
  });
  await open(page, '/deals');
  const early = JSON.parse((await page.evaluate(() => sessionStorage.getItem('early')))!);
  expect(early).toEqual({ theme: 'dark', colorScheme: 'dark', appStarted: false });
});

test('an unknown saved mode opens in light mode', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('accountable.theme', 'dusk'));
  await open(page, '/');
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  expect(await pageBackground(page)).toBe(LIGHT_PAGE);
});

test('every section, a dialog and a message follow dark mode, with a clean console', async ({ page }) => {
  const deals = await apiGet<{ id: number; contact_id: number | null; organization_id: number }[]>(page, '/deals');
  const deal = deals.find((d) => d.contact_id)!;
  await open(page, '/');
  await switchToDark(page);

  for (const path of [
    '/',
    '/organizations',
    `/organizations/${deal.organization_id}`,
    '/contacts',
    `/contacts/${deal.contact_id}`,
    '/deals',
    `/deals/${deal.id}`,
    '/pipeline',
  ]) {
    await open(page, path);
    await page.waitForLoadState('networkidle');
    expect(await pageBackground(page), path).toBe(DARK_PAGE);
  }

  await open(page, '/organizations');
  await page.getByRole('button', { name: 'Add organization' }).click();
  expect(await background(dialog(page))).toBe(BLACK);
  await dialog(page).getByLabel('Name').fill('Nightjar Analytics');
  await save(page);
  await toast(page, 'Organization added');
  expect(await background(page.locator('[data-sonner-toast]').first())).toBe(BLACK);
});

test('switching back to light mode is kept too', async ({ page }) => {
  await open(page, '/');
  await switchToDark(page);
  await page.getByRole('button', { name: 'Light mode' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  expect(await pageBackground(page)).toBe(LIGHT_PAGE);

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await pageBackground(page)).toBe(LIGHT_PAGE);
  await expect(page.getByRole('button', { name: 'Dark mode' })).toBeVisible();
});
