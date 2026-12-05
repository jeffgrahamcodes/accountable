/* The top bar's search (search.md): part of a name in any case finds an
   organization, a contact and a deal, from any page. A result opens by click or
   by keyboard, and a search that finds nothing says so. */

import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { apiGet } from './helpers';

interface Contact {
  id: number;
  name: string;
  organization_name: string | null;
}
interface Deal {
  id: number;
  name: string;
}

const box = (page: Page) => page.getByRole('combobox', { name: 'Search organizations, contacts and deals' });
const results = (page: Page) => page.getByRole('listbox');

test('finds an organization, a contact and a deal by part of a name in any case, from more than one page', async ({
  page,
}) => {
  const contact = (await apiGet<Contact[]>(page, '/contacts')).find((c) => c.organization_name)!;
  const surname = contact.name.split(' ').at(-1)!;
  const deal = (await apiGet<Deal[]>(page, '/deals')).find((d) => d.name.startsWith('Calder Freight'))!;

  await page.goto('/pipeline');
  await box(page).fill('hARBOR poi');
  const org = results(page).getByRole('option', { name: /^Harbor Point Logistics/ });
  await expect(org).toContainText('Logistics');
  await expect(results(page).getByText('Organizations', { exact: true })).toBeVisible();

  await page.goto('/contacts');
  await box(page).fill(surname.toUpperCase());
  const person = results(page).getByRole('option', { name: new RegExp(`^${contact.name}`) });
  await expect(person).toContainText(contact.organization_name!);

  await page.goto(`/deals/${deal.id}`);
  await box(page).fill('calder freight:');
  await expect(results(page).getByRole('option', { name: new RegExp(`^${deal.name}`) })).toBeVisible();
  await expect(results(page).getByText('Deals', { exact: true })).toBeVisible();
});

test('opens a result by click, and by keyboard', async ({ page }) => {
  await page.goto('/');
  await box(page).fill('harbor point log');
  await results(page)
    .getByRole('option', { name: /^Harbor Point Logistics/ })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Harbor Point Logistics' })).toBeVisible();
  await expect(box(page)).toHaveValue('');
  await expect(results(page)).toHaveCount(0);

  await box(page).fill('calder');
  const first = results(page).getByRole('option').first();
  await expect(first).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  const second = results(page).getByRole('option').nth(1);
  await expect(second).toHaveAttribute('aria-selected', 'true');
  const name = (await second.locator('span').first().textContent())!;
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();

  await box(page).fill('calder');
  await expect(results(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(results(page)).toHaveCount(0);
  await expect(box(page)).toHaveValue('calder');
  await page.keyboard.press('Escape');
  await expect(box(page)).toHaveValue('');
});

test('says when nothing matches', async ({ page }) => {
  await page.goto('/organizations');
  await box(page).fill('zzqx');
  await expect(page.getByText('No organizations, contacts or deals match "zzqx".')).toBeVisible();
});
