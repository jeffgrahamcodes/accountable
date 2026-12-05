/* Small helpers for the tables, dialogs and pickers. Only the rows on screen
   exist in the page, so tests find rows by searching and read totals from the
   count in the heading. */

import { expect, type Locator, type Page } from '@playwright/test';
import type { Session } from './fixtures';
import { API_PORT, SESSION_KEY, WEB_ORIGIN } from './settings';

export const API = `http://127.0.0.1:${API_PORT}/api`;

/* The session the page's browser holds, read from its storage, so it works
   before the first page has loaded too. Null when signed out. */
export async function storedSession(page: Page): Promise<Session | null> {
  const { origins } = await page.context().storageState();
  const stored = origins
    .find((o) => o.origin === WEB_ORIGIN)
    ?.localStorage.find((item) => item.name === SESSION_KEY)?.value;
  return stored ? (JSON.parse(stored) as Session) : null;
}

/* Reads from the API with the page's access token, as the page itself would. */
export async function apiGet<T>(page: Page, path: string): Promise<T> {
  const session = await storedSession(page);
  if (!session) throw new Error('apiGet needs a signed-in page');
  const reply = await page.request.get(`${API}${path}`, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  expect(reply.ok()).toBe(true);
  return (await reply.json()) as T;
}

export async function search(page: Page, noun: string, text: string) {
  const box = page.getByRole('searchbox', { name: `Search ${noun}` });
  await box.fill(text);
}

export function row(page: Page, text: string | RegExp): Locator {
  return page.getByRole('row').filter({ hasText: text });
}

export function dataRows(page: Page): Locator {
  return page.locator('tbody tr');
}

export function count(page: Page, text: string): Locator {
  return page.getByRole('heading', { name: text, exact: true });
}

export function dialog(page: Page): Locator {
  return page.getByRole('dialog');
}

/* Picks an item from a searchable picker in the open dialog. */
export async function pick(page: Page, label: RegExp, item: string) {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('listbox').locator('..').getByPlaceholder('Search').fill(item);
  await page
    .getByRole('option', { name: new RegExp(item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) })
    .first()
    .click();
}

export async function save(page: Page) {
  await dialog(page).getByRole('button', { name: 'Save' }).click();
}

export async function toast(page: Page, text: string) {
  await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
}

export async function openTable(page: Page, path: string, heading: string) {
  await page.goto(path);
  await expect(count(page, heading)).toBeVisible();
}

/* Opens the menu under the signed-in person's initials. */
export async function openMenu(page: Page) {
  await page.getByRole('button', { name: /^Your menu/ }).click();
  await expect(page.getByRole('menu')).toBeVisible();
}

export async function chooseTheme(page: Page, theme: 'Light' | 'Dark' | 'System') {
  await openMenu(page);
  await page.getByRole('menuitemradio', { name: theme }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
}

export async function signOut(page: Page) {
  await openMenu(page);
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
}
