import { expect, seed, test } from './fixtures';
import { apiGet, count, dataRows, dialog, openTable, pick, row, save, search, toast } from './helpers';

interface Org {
  id: number;
  name: string;
  deal_count: number;
  contact_count: number;
}

test('add, search, sort, edit and delete an organization, each kept after a refresh', async ({ page }) => {
  await openTable(page, '/organizations', '60 organizations');

  // Add
  await page.getByRole('button', { name: 'Add organization' }).click();
  await dialog(page).getByLabel('Name').fill('Quillfeather Studios');
  await dialog(page).getByLabel('Website').fill('quillfeather.example');
  await dialog(page).getByLabel('Industry').fill('Professional services');
  await save(page);
  await toast(page, 'Organization added');
  await expect(count(page, '61 organizations')).toBeVisible();

  await page.reload();
  await expect(count(page, '61 organizations')).toBeVisible();
  await search(page, 'organizations', 'QUILLFEATHER');
  await expect(count(page, '1 organization')).toBeVisible();
  const added = row(page, 'Quillfeather Studios');
  await expect(added).toContainText('quillfeather.example');
  await expect(added.getByRole('link', { name: 'quillfeather.example' })).toHaveAttribute('target', '_blank');
  await expect(added.getByRole('link', { name: 'quillfeather.example' })).toHaveAttribute('rel', 'noopener noreferrer');

  // Sort
  await search(page, 'organizations', '');
  const names = (await apiGet<Org[]>(page, '/organizations')).map((o) => o.name);
  const sorted = [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  await expect(dataRows(page).first()).toContainText(sorted[0]);
  await page.getByRole('button', { name: 'Name' }).click();
  await page.getByRole('button', { name: 'Name' }).click();
  await expect(page.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'descending');
  await expect(dataRows(page).first()).toContainText(sorted.at(-1)!);
  await page.getByRole('button', { name: 'Name' }).click();
  await expect(dataRows(page).first()).toContainText(sorted[0]);

  // Edit
  await search(page, 'organizations', 'quillfeather');
  await row(page, 'Quillfeather Studios').getByRole('button', { name: 'Edit Quillfeather Studios' }).click();
  await dialog(page).getByLabel('Industry').fill('Hospitality');
  await save(page);
  await toast(page, 'Changes saved');
  await page.reload();
  await search(page, 'organizations', 'quillfeather');
  await expect(row(page, 'Quillfeather Studios')).toContainText('Hospitality');

  // Delete
  await row(page, 'Quillfeather Studios').getByRole('button', { name: 'Delete Quillfeather Studios' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('Delete Quillfeather Studios?');
  await expect(confirm).toContainText("This can't be undone.");
  await expect(confirm.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Delete' }).click();
  await toast(page, 'Organization deleted');
  await expect(page.getByText('No organizations match "quillfeather".')).toBeVisible();
  await page.reload();
  await expect(count(page, '60 organizations')).toBeVisible();
});

test('deleting one with deals is blocked; deleting one without deals keeps its contacts', async ({ page }) => {
  const orgs = await apiGet<Org[]>(page, '/organizations');
  const harbor = orgs.find((o) => o.name === 'Harbor Point Logistics')!;
  const greenway = orgs.find((o) => o.name === 'Greenway Conservancy')!;
  expect(harbor.deal_count).toBeGreaterThan(0);
  expect(greenway.deal_count).toBe(0);

  await openTable(page, '/organizations', '60 organizations');
  await search(page, 'organizations', 'Harbor Point');
  await row(page, 'Harbor Point Logistics').getByRole('button', { name: 'Delete Harbor Point Logistics' }).click();
  const blocked = page.getByRole('alertdialog');
  await expect(blocked).toContainText(
    `Harbor Point Logistics has ${harbor.deal_count} deals. Move them to another organization or delete them first, then delete Harbor Point Logistics.`,
  );
  await expect(blocked.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await blocked.getByRole('button', { name: 'Close' }).click();
  await expect(blocked).toHaveCount(0);

  await search(page, 'organizations', 'Greenway');
  await row(page, 'Greenway Conservancy').getByRole('button', { name: 'Delete Greenway Conservancy' }).click();
  const confirm = page.getByRole('alertdialog');
  const people = greenway.contact_count === 1 ? '1 contact' : `${greenway.contact_count} contacts`;
  await expect(confirm).toContainText(`Its ${people} will be kept, with no organization.`);
  await confirm.getByRole('button', { name: 'Delete' }).click();
  await toast(page, 'Organization deleted');

  await openTable(page, '/contacts', '180 contacts');
  await search(page, 'contacts', '@greenway.example');
  await expect(dataRows(page)).toHaveCount(greenway.contact_count);
  for (const r of await dataRows(page).all()) {
    await expect(r.locator('td').nth(1)).toHaveText('');
  }
});

test('a duplicate name is refused before anything is sent', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/api/organizations')) posts.push(r.url());
  });
  await openTable(page, '/organizations', '60 organizations');
  await page.getByRole('button', { name: 'Add organization' }).click();
  await dialog(page).getByLabel('Name').fill('harbor point LOGISTICS');
  await save(page);
  await expect(dialog(page)).toContainText('An organization called Harbor Point Logistics already exists.');
  expect(posts).toEqual([]);
});

test('its page shows its contacts, deals and timeline, and Add contact and Add deal fill in the organization', async ({
  page,
}) => {
  const orgs = await apiGet<Org[]>(page, '/organizations');
  const harbor = orgs.find((o) => o.name === 'Harbor Point Logistics')!;
  await page.goto('/organizations');
  await search(page, 'organizations', 'Harbor Point');
  await row(page, 'Harbor Point Logistics').getByText('Harbor Point Logistics', { exact: true }).click();
  await expect(page).toHaveURL(`/organizations/${harbor.id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Harbor Point Logistics' })).toBeVisible();
  await expect(page.getByRole('heading', { name: `Contacts${harbor.contact_count}` })).toBeVisible();
  await expect(page.getByRole('heading', { name: `Deals${harbor.deal_count}` })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Timeline' }).getByRole('listitem').first()).toBeVisible();

  await page.getByRole('button', { name: 'Add contact' }).click();
  await expect(dialog(page).getByRole('combobox', { name: /Organization/ })).toHaveText(/Harbor Point Logistics/);
  await dialog(page).getByLabel('Name').fill('Morgan Ellis');
  await save(page);
  await toast(page, 'Contact added');
  await expect(page.getByRole('heading', { name: `Contacts${harbor.contact_count + 1}` })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Morgan Ellis' })).toBeVisible();

  await page.getByRole('button', { name: 'Add deal' }).click();
  await expect(dialog(page).getByRole('combobox', { name: /^Organization/ })).toHaveText(/Harbor Point Logistics/);
  await dialog(page).getByLabel('Name').fill('Harbor Point: analytics add-on');
  await pick(page, /Main contact/, 'Morgan Ellis');
  await dialog(page).getByLabel('Value').fill('$12,500');
  await dialog(page).getByLabel('Expected close date').fill('2027-02-15');
  await save(page);
  await toast(page, 'Deal added');
  await expect(page.getByRole('link', { name: 'Harbor Point: analytics add-on' })).toBeVisible();
});

test('running the seed command brings back a deleted organization', async ({ page }) => {
  await openTable(page, '/organizations', '60 organizations');
  await search(page, 'organizations', 'Greenway');
  await row(page, 'Greenway Conservancy').getByRole('button', { name: 'Delete Greenway Conservancy' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await toast(page, 'Organization deleted');
  await page.reload();
  await expect(count(page, '59 organizations')).toBeVisible();

  seed('sample');
  await page.reload();
  await expect(count(page, '60 organizations')).toBeVisible();
  await search(page, 'organizations', 'Greenway');
  await expect(row(page, 'Greenway Conservancy')).toBeVisible();
});
