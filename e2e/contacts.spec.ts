import { expect, test } from './fixtures';
import { apiGet, count, dataRows, dialog, openTable, pick, row, save, search, toast } from './helpers';

interface Contact {
  id: number;
  name: string;
  organization_id: number | null;
  organization_name: string | null;
  deal_count: number;
  status: string;
}
interface Deal {
  id: number;
  name: string;
  contact_id: number | null;
}

test('add a lead, then change them to qualified and to customer', async ({ page }) => {
  await openTable(page, '/contacts', '180 contacts');
  await page.getByRole('button', { name: 'Add contact' }).click();
  await dialog(page).getByLabel('Name').fill('Morgan Ellis');
  await dialog(page).getByLabel('Email').fill('morgan.ellis@harborpoint.example');
  await dialog(page).getByLabel('Job title').fill('Head of Operations');
  await pick(page, /Organization/, 'Harbor Point Logistics');
  await expect(dialog(page).getByRole('radio', { name: 'Lead' })).toBeChecked();
  await save(page);
  await toast(page, 'Contact added');
  await expect(count(page, '181 contacts')).toBeVisible();

  for (const status of ['Qualified', 'Customer']) {
    await page.reload();
    await search(page, 'contacts', 'morgan ellis');
    await row(page, 'Morgan Ellis').getByRole('button', { name: 'Edit Morgan Ellis' }).click();
    await dialog(page).getByRole('radio', { name: status }).check();
    await save(page);
    await toast(page, 'Changes saved');
    await page.reload();
    await search(page, 'contacts', 'morgan ellis');
    await expect(row(page, 'Morgan Ellis')).toContainText(status);
    await expect(row(page, 'Morgan Ellis')).toContainText('Harbor Point Logistics');
  }
});

test('search and sort', async ({ page }) => {
  const contacts = await apiGet<Contact[]>(page, '/contacts');
  await openTable(page, '/contacts', '180 contacts');
  await search(page, 'contacts', 'harborpoint.example');
  const atHarbor = contacts.filter((c) => c.organization_name === 'Harbor Point Logistics');
  await expect(count(page, `${atHarbor.length} ${atHarbor.length === 1 ? 'contact' : 'contacts'}`)).toBeVisible();

  // Search matches status names too, ignoring case.
  await search(page, 'contacts', 'QUALIFIED');
  await expect(count(page, '45 contacts')).toBeVisible();

  await search(page, 'contacts', '');
  const byOrg = contacts
    .filter((c) => c.organization_name)
    .sort((a, b) => b.organization_name!.localeCompare(a.organization_name!, 'en', { sensitivity: 'base' }));
  await page.getByRole('button', { name: 'Organization' }).click();
  await page.getByRole('button', { name: 'Organization' }).click();
  await expect(dataRows(page).first().locator('td').nth(1)).toHaveText(byOrg[0].organization_name!);
});

test('the status filter and its counts', async ({ page }) => {
  await openTable(page, '/contacts', '180 contacts');
  const filter = page.getByRole('group', { name: 'Filter by status' });
  await expect(filter.getByRole('button')).toHaveText(['All 180', 'Lead 70', 'Qualified 45', 'Customer 65']);
  await filter.getByRole('button', { name: /Lead/ }).click();
  await expect(count(page, '70 contacts')).toBeVisible();
  await expect(dataRows(page).first()).toContainText('Lead');
  await filter.getByRole('button', { name: /Customer/ }).click();
  await expect(count(page, '65 contacts')).toBeVisible();
});

test('delete keeps their deals, with no main contact', async ({ page }) => {
  const contacts = await apiGet<Contact[]>(page, '/contacts');
  const person = contacts.find((c) => c.deal_count >= 2)!;
  const theirDeals = (await apiGet<Deal[]>(page, '/deals')).filter((d) => d.contact_id === person.id);

  await openTable(page, '/contacts', '180 contacts');
  await search(page, 'contacts', person.name);
  await row(page, person.name)
    .first()
    .getByRole('button', { name: `Delete ${person.name}` })
    .first()
    .click();
  await expect(page.getByRole('alertdialog')).toContainText(
    `Their ${person.deal_count} deals will be kept, with no main contact.`,
  );
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await toast(page, 'Contact deleted');

  await page.goto(`/deals/${theirDeals[0].id}`);
  await expect(page.getByRole('heading', { level: 1, name: theirDeals[0].name })).toBeVisible();
  await expect(page.getByText('No main contact')).toBeVisible();
});

test('their page shows their organization and deals', async ({ page }) => {
  const contacts = await apiGet<Contact[]>(page, '/contacts');
  const person = contacts.find((c) => c.deal_count >= 1 && c.organization_id)!;
  const theirDeals = (await apiGet<Deal[]>(page, '/deals')).filter((d) => d.contact_id === person.id);

  await openTable(page, '/contacts', '180 contacts');
  await search(page, 'contacts', person.name);
  await row(page, person.name).first().getByText(person.name, { exact: true }).click();
  await expect(page).toHaveURL(`/contacts/${person.id}`);
  await expect(page.getByRole('heading', { level: 1, name: person.name })).toBeVisible();
  await expect(page.getByRole('link', { name: person.organization_name! }).first()).toBeVisible();
  const dealsPanel = page.getByRole('heading', { name: /^Deals/ }).locator('xpath=ancestor::section');
  for (const deal of theirDeals) await expect(dealsPanel.getByRole('link', { name: deal.name })).toBeVisible();

  await page.getByRole('link', { name: person.organization_name! }).first().click();
  await expect(page).toHaveURL(`/organizations/${person.organization_id}`);
  await page.goBack();
  await expect(page).toHaveURL(`/contacts/${person.id}`);
});
