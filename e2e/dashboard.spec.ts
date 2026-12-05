import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { apiGet, dialog, save, toast } from './helpers';

interface Dashboard {
  summary: { overdue: number; due: number };
  open_pipeline: { value: number; count: number };
  expected_revenue: number;
  won_this_month: { value: number; count: number };
  win_rate: { won: number; closed: number; percent: number };
  months: { month: string; current: boolean; revenue: number; won: number }[];
  funnel: { stage: string; count: number; value: number }[];
}
interface Deal {
  id: number;
  name: string;
  stage: string;
  value: number;
  late: boolean;
}
interface Contact {
  id: number;
  name: string;
}

const money = (n: number) => `$${n.toLocaleString('en-US')}`;
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const tile = (page: Page, label: string) =>
  page.getByRole('region', { name: 'Key figures' }).getByRole('group', { name: label });

async function openDashboard(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Key figures' })).toBeVisible();
}

test('the summary line and the four figures match /api/dashboard', async ({ page }) => {
  const d = await apiGet<Dashboard>(page, '/dashboard');
  await openDashboard(page);
  await expect(
    page.getByText(
      `Thursday, December 3. ${plural(d.summary.overdue, 'follow-up')} overdue, ${d.summary.due} due this week.`,
    ),
  ).toBeVisible();
  await expect(tile(page, 'Open pipeline')).toContainText(money(d.open_pipeline.value));
  await expect(tile(page, 'Open pipeline')).toContainText(`${d.open_pipeline.count} open deals`);
  await expect(tile(page, 'Expected revenue')).toContainText(money(d.expected_revenue));
  await expect(tile(page, 'Won this month')).toContainText(money(d.won_this_month.value));
  await expect(tile(page, 'Won this month')).toContainText(plural(d.won_this_month.count, 'deal'));
  await expect(tile(page, 'Win rate')).toContainText(`${d.win_rate.percent}%`);
  await expect(tile(page, 'Win rate')).toContainText(
    `${d.win_rate.won} of ${d.win_rate.closed} closed, last 12 months`,
  );
  // The sample data's promises.
  expect(d.summary).toEqual({ overdue: 8, due: 12 });
  expect(d.open_pipeline.count).toBe(70);
  expect(d.win_rate).toEqual({ won: 85, closed: 130, percent: 65 });
});

test('marking a deal won changes Won this month and the win rate', async ({ page }) => {
  const before = await apiGet<Dashboard>(page, '/dashboard');
  const deal = (await apiGet<Deal[]>(page, '/deals')).find((d) => d.stage === 'negotiation' && !d.late)!;
  await page.goto(`/deals/${deal.id}`);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog(page).getByLabel('Stage').selectOption('won');
  await save(page);
  await toast(page, 'Changes saved');

  await page.getByRole('link', { name: 'Dashboard' }).click();
  const won = before.won_this_month.count + 1;
  await expect(tile(page, 'Won this month')).toContainText(money(before.won_this_month.value + deal.value));
  await expect(tile(page, 'Won this month')).toContainText(plural(won, 'deal'));
  const rate = Math.round(((before.win_rate.won + 1) * 100) / (before.win_rate.closed + 1));
  await expect(tile(page, 'Win rate')).toContainText(`${rate}%`);
  await expect(tile(page, 'Win rate')).toContainText(
    `${before.win_rate.won + 1} of ${before.win_rate.closed + 1} closed`,
  );
});

test('adding an overdue follow-up changes the summary line', async ({ page }) => {
  const contact = (await apiGet<Contact[]>(page, '/contacts'))[0];
  await page.goto(`/contacts/${contact.id}`);
  await page.getByLabel('Description').fill('Chase the budget sign-off');
  await page.getByLabel('Follow-up date').fill('2026-12-01');
  await page.getByRole('button', { name: 'Log activity' }).click();
  await toast(page, 'Activity logged');
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByText('Thursday, December 3. 9 follow-ups overdue, 12 due this week.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Overdue' })).toContainText('Chase the budget sign-off');
});

test('the line chart, bar chart, funnel and open pipeline all render', async ({ page }) => {
  const d = await apiGet<Dashboard>(page, '/dashboard');
  await openDashboard(page);
  const line = page.getByTestId('revenue-chart');
  await expect(line.locator('.recharts-line-curve')).toHaveCount(2);
  await expect(line.locator('.recharts-area-area')).toHaveCount(1);
  await expect(line.locator('.recharts-cartesian-axis-tick-value')).toContainText(['Jan', 'Dec']);
  const best = Math.max(...d.months.filter((m) => !m.current).map((m) => m.revenue));
  await expect(line).toContainText(money(best));
  await expect(line).toContainText(`${money(d.months.at(-1)!.revenue)} so far`);

  const bars = page.getByTestId('won-lost-chart');
  await expect.poll(() => bars.locator('.recharts-bar-rectangle path').count()).toBeGreaterThan(12);

  const funnel = page.getByTestId('funnel');
  for (const row of d.funnel) await expect(funnel).toContainText(money(row.value));
  await expect(funnel).toContainText('100%');

  await expect(page.getByTestId('open-pipeline-bar').locator('div')).toHaveCount(4);
  await expect(page.getByRole('cell', { name: 'All open' })).toBeVisible();
});

test('hovering the line shows the month and the exact amount', async ({ page }) => {
  const d = await apiGet<Dashboard>(page, '/dashboard');
  await openDashboard(page);
  const complete = d.months.filter((m) => !m.current);
  const best = complete.reduce((a, b) => (b.revenue > a.revenue ? b : a));
  const dot = page.getByTestId('revenue-chart').locator('.recharts-reference-dot').first();
  await dot.hover();
  const label = new Date(`${best.month}-01T12:00:00`).toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const tip = page.getByTestId('revenue-chart').locator('.recharts-tooltip-wrapper');
  await expect(tip).toContainText(label);
  await expect(tip).toContainText(`${money(best.revenue)} won`);
});

test('clicking the open pipeline opens the board', async ({ page }) => {
  await openDashboard(page);
  await page.getByRole('link', { name: 'Open the board' }).first().click();
  await expect(page).toHaveURL('/pipeline');
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible();
  await page.goBack();
  await page.getByTestId('open-pipeline-bar').click();
  await expect(page).toHaveURL('/pipeline');
});
