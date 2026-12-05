/* Light, Dark or System (theme.md, decision 12): System by default, following the
   device; Light and Dark from the menu under your initials; the choice kept by the
   browser, signing out included; and every part of the app following the mode. */

import type { Locator, Page } from '@playwright/test';
import { expect, open, test } from './fixtures';
import { apiGet, chooseTheme, dialog, openMenu, save, signOut, toast } from './helpers';

const LIGHT_PAGE = 'rgb(240, 244, 245)';
const DARK_PAGE = 'rgb(4, 35, 46)';
const BLACK = 'rgb(0, 0, 0)';

const html = (page: Page) => page.locator('html');
const background = (target: Locator) => target.evaluate((el) => getComputedStyle(el).backgroundColor);
const pageBackground = (page: Page) => background(page.locator('body'));
const searchBox = (page: Page) => page.getByRole('combobox', { name: 'Search organizations, contacts and deals' });

async function expectMode(page: Page, mode: 'light' | 'dark') {
  await expect(html(page)).toHaveAttribute('data-theme', mode);
  expect(await pageBackground(page)).toBe(mode === 'dark' ? DARK_PAGE : LIGHT_PAGE);
}

async function expectChecked(page: Page, theme: string) {
  await openMenu(page);
  await expect(page.getByRole('menuitemradio', { name: theme })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
}

/* Records the mode at "interactive", when the HTML is parsed but the app's modules,
   and so its styles, haven't run yet. */
async function recordEarlyMode(page: Page) {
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
}
const earlyMode = async (page: Page) => JSON.parse((await page.evaluate(() => sessionStorage.getItem('early')))!);

test('System is the default, and follows the device, also when it switches while open', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await open(page, '/');
  await expectMode(page, 'dark');
  await expectChecked(page, 'System');

  await page.emulateMedia({ colorScheme: 'light' });
  await expectMode(page, 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expectMode(page, 'dark');
});

test('an unknown saved value means System', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('accountable.theme', 'dusk'));
  await page.emulateMedia({ colorScheme: 'dark' });
  await open(page, '/');
  await expectMode(page, 'dark');
  await expectChecked(page, 'System');
});

test('Light and Dark from the menu change every color at once, and stop following the device', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page, '/');
  await expectMode(page, 'light');

  await openMenu(page);
  // The current section's fill fades on hover, so it shows whether the switch waits for transitions.
  const fillAfterChoosing = await page.evaluate(() => {
    const dark = [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find(
      (item) => item.textContent === 'Dark',
    )!;
    dark.click();
    return getComputedStyle(document.querySelector('[aria-current="page"]')!).backgroundColor;
  });
  expect(fillAfterChoosing).toBe(DARK_PAGE);
  await expectMode(page, 'dark');
  expect(await background(page.getByRole('complementary'))).toBe(BLACK);

  await page.emulateMedia({ colorScheme: 'light' });
  await expectMode(page, 'dark');
  await chooseTheme(page, 'Light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expectMode(page, 'light');
  await expectChecked(page, 'Light');
});

test('the choice is kept after a reload, on another page and after signing out', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page, '/');
  await chooseTheme(page, 'Dark');

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expectMode(page, 'dark');
  await expectChecked(page, 'Dark');

  await open(page, '/pipeline');
  await expectMode(page, 'dark');

  await signOut(page);
  await expectMode(page, 'dark');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expectMode(page, 'dark');
});

test('a dark page is dark before the app loads, so it never flashes light', async ({ page }) => {
  await open(page, '/');
  await chooseTheme(page, 'Dark');
  await recordEarlyMode(page);
  await open(page, '/deals');
  expect(await earlyMode(page)).toEqual({ theme: 'dark', colorScheme: 'dark', appStarted: false });
});

test.describe('signed out', () => {
  test.use({ signedInAs: null, colorScheme: 'dark' });

  test('the sign-in screen opens in System, dark on a dark device, with no flash of light', async ({ page }) => {
    await recordEarlyMode(page);
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    expect(await earlyMode(page)).toEqual({ theme: 'dark', colorScheme: 'dark', appStarted: false });
    await expectMode(page, 'dark');
    expect(await background(page.getByRole('main'))).toBe(BLACK);
  });

  test('a light choice saved earlier opens the sign-in screen light, on a dark device', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('accountable.theme', 'light'));
    await recordEarlyMode(page);
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    expect(await earlyMode(page)).toEqual({ theme: 'light', colorScheme: 'light', appStarted: false });
    await expectMode(page, 'light');
  });
});

test('every section, a dialog, a message, the menu and the search results follow dark mode, with a clean console', async ({
  page,
}) => {
  const deals = await apiGet<{ id: number; contact_id: number | null; organization_id: number }[]>(page, '/deals');
  const deal = deals.find((d) => d.contact_id)!;
  await open(page, '/');
  await chooseTheme(page, 'Dark');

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

  await openMenu(page);
  expect(await background(page.getByRole('menu'))).toBe(BLACK);
  await page.keyboard.press('Escape');

  await searchBox(page).fill('harbor');
  await expect(page.getByRole('listbox')).toBeVisible();
  expect(await background(page.getByRole('listbox').locator('..'))).toBe(BLACK);
  await page.keyboard.press('Escape');

  await open(page, '/organizations');
  await page.getByRole('button', { name: 'Add organization' }).click();
  expect(await background(dialog(page))).toBe(BLACK);
  await dialog(page).getByLabel('Name').fill('Nightjar Analytics');
  await save(page);
  await toast(page, 'Organization added');
  expect(await background(page.locator('[data-sonner-toast]').first())).toBe(BLACK);
});
