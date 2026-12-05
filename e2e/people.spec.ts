/* Who did what (decision 9), with two stand-in people in their own browsers:
   Priya adds a deal and logs an activity, then Tom edits the deal and moves it.
   Jo, who has no display name, shows as their email. The sample data shows no name. */

import type { Browser, Page } from '@playwright/test';
import { expect, signIn, test } from './fixtures';
import { dialog, pick, save, search, toast } from './helpers';
import { PEOPLE, type Person, SESSION_KEY, TODAY, WEB_ORIGIN } from './settings';

const timeline = (page: Page) => page.getByRole('list', { name: 'Timeline' });
const recent = (page: Page) => page.getByRole('list', { name: 'Recent activity' });
const who = (page: Page) => page.getByText(/^(Added by|Added with the sample data)/);

/* Another person's browser, signed in through the stand-in, with the same frozen
   clock and the same clean-console rule as the test's own page. */
async function browserFor(browser: Browser, person: Person) {
  const session = await signIn(person);
  const context = await browser.newContext({
    storageState: {
      cookies: [],
      origins: [{ origin: WEB_ORIGIN, localStorage: [{ name: SESSION_KEY, value: JSON.stringify(session) }] }],
    },
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(TODAY));
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  return {
    page,
    async close() {
      await context.close();
      expect(problems, `${person.email}'s console should stay clean`).toEqual([]);
    },
  };
}

test('each record page, timeline and recent activity names who added, changed, logged and moved', async ({
  page,
  browser,
}) => {
  // Priya adds a deal and logs an activity on it.
  await page.goto('/deals');
  await page.getByRole('button', { name: 'Add deal' }).click();
  await dialog(page).getByLabel('Name').fill('Calder Freight: driver app');
  await pick(page, /^Organization/, 'Calder Freight');
  await dialog(page).getByLabel('Value').fill('24,000');
  await dialog(page).getByLabel('Expected close date').fill('2027-02-12');
  await save(page);
  await toast(page, 'Deal added');
  await search(page, 'deals', 'driver app');
  await page.getByRole('cell', { name: 'Calder Freight: driver app', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Calder Freight: driver app' })).toBeVisible();
  await expect(who(page)).toHaveText('Added by Priya Shah.');
  const url = page.url();

  await page.getByLabel('Description').fill('Scoped the driver app with their ops lead');
  await page.getByRole('button', { name: 'Log activity' }).click();
  const logged = timeline(page).getByRole('listitem').filter({ hasText: 'Scoped the driver app' });
  await expect(logged).toContainText('· Priya Shah');

  // Tom edits the deal and moves it to Qualified, in his own browser.
  const tom = await browserFor(browser, PEOPLE.tom);
  await tom.page.goto(url);
  await expect(who(tom.page)).toHaveText('Added by Priya Shah.');
  await tom.page.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog(tom.page).getByLabel('Value').fill('26,500');
  await dialog(tom.page).getByLabel('Stage').selectOption('qualified');
  await save(tom.page);
  await toast(tom.page, 'Changes saved');
  await expect(who(tom.page)).toHaveText('Added by Priya Shah. Last changed by Tom Becker.');
  await tom.close();

  // Priya sees both names on her next refresh: on the page, its timeline and the dashboard.
  await page.reload();
  await expect(who(page)).toHaveText('Added by Priya Shah. Last changed by Tom Becker.');
  const moved = timeline(page).getByRole('listitem').filter({ hasText: 'Moved from New to Qualified' });
  await expect(moved).toContainText('· Tom Becker');
  await expect(logged).toContainText('· Priya Shah');

  await page.goto('/');
  await expect(recent(page).getByRole('listitem').filter({ hasText: 'Moved from New to Qualified' })).toContainText(
    '· Tom Becker',
  );
  await expect(recent(page).getByRole('listitem').filter({ hasText: 'Scoped the driver app' })).toContainText(
    '· Priya Shah',
  );

  // Jo has no display name, so their email stands in for it.
  const jo = await browserFor(browser, PEOPLE.jo);
  await jo.page.goto(url);
  await jo.page.getByLabel('Description').fill('Sent the pricing for the driver app');
  await jo.page.getByRole('button', { name: 'Log activity' }).click();
  await expect(timeline(jo.page).getByRole('listitem').first()).toContainText('· jo@accountable.example');
  await jo.page.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog(jo.page).getByLabel('Value').fill('27,000');
  await save(jo.page);
  await toast(jo.page, 'Changes saved');
  await expect(who(jo.page)).toHaveText('Added by Priya Shah. Last changed by jo@accountable.example.');
  await jo.close();
});

test('the sample data shows no name', async ({ page }) => {
  await page.goto('/organizations/1');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(who(page)).toHaveText('Added with the sample data.');
  const entries = timeline(page).getByRole('listitem');
  await expect(entries.first()).toBeVisible();
  await expect(timeline(page)).not.toContainText('·');

  await page.goto('/');
  await expect(recent(page).getByRole('listitem').first()).toBeVisible();
  await expect(recent(page)).not.toContainText('·');
});
