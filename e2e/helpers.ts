/* Small helpers for the tables, dialogs and pickers. Only the rows on screen
   exist in the page, so tests find rows by searching and read totals from the
   count in the heading. */

import { expect, type Locator, type Page } from '@playwright/test';
import { API_PORT } from './settings';

export const API = `http://127.0.0.1:${API_PORT}/api`;

export async function apiGet<T>(page: Page, path: string): Promise<T> {
  const reply = await page.request.get(`${API}${path}`);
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
