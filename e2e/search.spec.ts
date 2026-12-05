/* The top bar's search (search.md): part of a name in any case finds an
   organization, a contact and a deal, from any page. A result opens by click or
   by keyboard, and a search that finds nothing says so. A result's name keeps
   its space: a long organization name is cut short first, and the chip always
   shows whole. */

import type { Locator, Page } from '@playwright/test';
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
  organization_name: string;
}

const box = (page: Page) => page.getByRole('combobox', { name: 'Search organizations, contacts and deals' });
const results = (page: Page) => page.getByRole('listbox');

function longestOrganization<T extends { organization_name: string | null }>(records: T[]): T {
  const length = (record: T) => record.organization_name?.length ?? 0;
  return records.reduce((longest, record) => (length(record) > length(longest) ? record : longest));
}

function isCut(text: Locator): Promise<boolean> {
  return text.evaluate((element) => element.scrollWidth > element.clientWidth);
}

/* Whether any part of a result row reaches past the row's right edge, where it would be cut off. */
function sticksOut(option: Locator): Promise<boolean> {
  return option.evaluate((row) => {
    const edge = row.getBoundingClientRect().right;
    return [...row.querySelectorAll('*')].some((part) => part.getBoundingClientRect().right > edge + 0.5);
  });
}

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

test('a long organization name gives way, so the chip beside it shows whole', async ({ page }) => {
  const contact = longestOrganization(await apiGet<Contact[]>(page, '/contacts'));
  const deal = longestOrganization(await apiGet<Deal[]>(page, '/deals'));

  await page.goto('/');
  for (const name of [contact.name, deal.name]) {
    await box(page).fill(name);
    const option = results(page).getByRole('option').filter({ hasText: name }).first();
    await expect(option).toBeVisible();
    expect(await sticksOut(option), name).toBe(false);
  }
});

test("a deal's name keeps its space, and its long organization name is cut short instead", async ({ page }) => {
  const deals = await apiGet<Deal[]>(page, '/deals');
  const organization = longestOrganization(deals).organization_name;
  const deal = deals
    .filter((d) => d.organization_name === organization)
    .reduce((shortest, d) => (d.name.length < shortest.name.length ? d : shortest));

  await page.goto('/');
  await box(page).fill(deal.name);
  const option = results(page).getByRole('option').filter({ hasText: deal.name }).first();
  await expect(option).toBeVisible();
  expect(await isCut(option.getByText(deal.name, { exact: true }))).toBe(false);
  expect(await isCut(option.getByText(organization, { exact: true }))).toBe(true);
});
