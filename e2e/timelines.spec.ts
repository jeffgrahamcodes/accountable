import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { apiGet, dialog, save, toast } from './helpers';

interface Contact {
  id: number;
  name: string;
  status: string;
}
interface Deal {
  id: number;
  name: string;
  stage: string;
  late: boolean;
  contact_id: number | null;
  contact_name: string | null;
  organization_id: number;
  organization_name: string;
}

const timeline = (page: Page) => page.getByRole('list', { name: 'Timeline' });
const recent = (page: Page) => page.getByRole('list', { name: 'Recent activity' });

test('a call with a follow-up logged on a contact tops their timeline and shows on the dashboard until marked done', async ({
  page,
}) => {
  const contact = (await apiGet<Contact[]>(page, '/contacts')).find((c) => c.status === 'lead')!;
  await page.goto(`/contacts/${contact.id}`);
  await expect(page.getByRole('heading', { level: 1, name: contact.name })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Call' })).toBeChecked();
  await expect(page.getByLabel('Date and time')).toHaveValue('2026-12-03T15:00');
  await page.getByLabel('Description').fill('Walked through the rollout plan');
  await page.getByLabel('Follow-up date').fill('2026-12-08');
  await page.getByRole('button', { name: 'Log activity' }).click();
  await toast(page, 'Activity logged');

  const first = timeline(page).getByRole('listitem').first();
  await expect(first).toContainText('Walked through the rollout plan');
  await expect(first).toContainText('Today, 3:00 PM');
  await expect(first).toContainText('Follow up Dec 8');
  await expect(first).toContainText('Due');
  await expect(page.getByLabel('Description')).toHaveValue('');

  await page.getByRole('link', { name: 'Dashboard' }).click();
  const next = page.getByRole('region', { name: 'Next 7 days' });
  await expect(next).toContainText('Walked through the rollout plan');
  await expect(next).toContainText(contact.name);
  await expect(page.getByText('8 follow-ups overdue, 13 due this week.')).toBeVisible();

  // Marking it done on the dashboard removes it at once.
  await next.getByRole('checkbox', { name: 'Mark done: Walked through the rollout plan' }).click();
  await expect(next).not.toContainText('Walked through the rollout plan');
  await expect(page.getByText('8 follow-ups overdue, 12 due this week.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('8 follow-ups overdue, 12 due this week.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Next 7 days' })).not.toContainText('Walked through the rollout plan');

  // In the timeline it shows as done, and unchecking it makes it a follow-up again.
  await page.goto(`/contacts/${contact.id}`);
  const entry = timeline(page).getByRole('listitem').filter({ hasText: 'Walked through the rollout plan' });
  await expect(entry).toContainText('Done');
  await entry.getByRole('checkbox').click();
  await expect(entry).toContainText('Due');
});

test("a stage change shows on the deal's timeline, its main contact's and its organization's, and in recent activity", async ({
  page,
}) => {
  const deal = (await apiGet<Deal[]>(page, '/deals')).find((d) => d.stage === 'proposal' && d.contact_id && !d.late)!;
  await page.goto(`/deals/${deal.id}`);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog(page).getByLabel('Stage').selectOption('negotiation');
  await save(page);
  await toast(page, 'Changes saved');
  await expect(timeline(page).getByRole('listitem').first()).toContainText('Moved from Proposal to Negotiation');

  await page.goto(`/contacts/${deal.contact_id}`);
  const onContact = timeline(page).getByRole('listitem').first();
  await expect(onContact).toContainText('Moved from Proposal to Negotiation');
  await expect(onContact.getByRole('link', { name: deal.name })).toBeVisible();

  await page.goto(`/organizations/${deal.organization_id}`);
  const onOrg = timeline(page).getByRole('listitem').first();
  await expect(onOrg).toContainText('Moved from Proposal to Negotiation');
  await expect(onOrg).toContainText(`on ${deal.name}`);

  await page.goto('/');
  const top = recent(page).getByRole('listitem').first();
  await expect(top).toContainText('Moved from Proposal to Negotiation');
  await expect(top).toContainText('Today, 3:00 PM');
  await top.getByRole('link', { name: deal.name }).click();
  await expect(page).toHaveURL(`/deals/${deal.id}`);
});

test('editing and deleting an activity', async ({ page }) => {
  const deal = (await apiGet<Deal[]>(page, '/deals')).find((d) => d.stage === 'qualified')!;
  await page.goto(`/deals/${deal.id}`);
  await page.getByRole('radio', { name: 'Note' }).check();
  await page.getByLabel('Description').fill('Legal wants a shorter notice period');
  await page.getByRole('button', { name: 'Log activity' }).click();
  await toast(page, 'Activity logged');

  const entry = timeline(page).getByRole('listitem').first();
  await expect(entry).toContainText('Legal wants a shorter notice period');
  await entry.hover();
  await entry.getByRole('button', { name: 'Edit note: Legal wants a shorter notice period' }).click();
  await expect(dialog(page)).toContainText(`On ${deal.name}.`);
  await dialog(page).getByRole('radio', { name: 'Email' }).check();
  await dialog(page).getByLabel('Description').fill('Sent legal our standard notice period');
  await dialog(page).getByLabel('Date and time').fill('2026-12-02T09:30');
  await save(page);
  await toast(page, 'Changes saved');

  const edited = timeline(page).getByRole('listitem').filter({ hasText: 'Sent legal our standard notice period' });
  await expect(edited).toContainText('Yesterday, 9:30 AM');
  await page.reload();
  await expect(edited).toContainText('Email');

  await edited.hover();
  await edited.getByRole('button', { name: /^Delete email/ }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Delete this email from Dec 2?');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await toast(page, 'Activity deleted');
  await expect(timeline(page)).not.toContainText('Sent legal our standard notice period');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: deal.name })).toBeVisible();
  await expect(page.getByText('Sent legal our standard notice period')).toHaveCount(0);
});
