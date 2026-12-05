/* The full volume (500 organizations, 2,000 contacts, 1,000 deals and 10,000
   activities): every page shows its data within 1 second, search and sort respond
   within a tenth of a second, and a dropped card's totals change at once.
   Pages are timed after one warm-up visit, because the first load in a session
   prepares the app's modules. Search, sort and drop are measured inside the page,
   so Playwright's own overhead doesn't count. */

import type { Locator, Page } from '@playwright/test';
import { expect, seed, test } from './fixtures';
import { apiGet } from './helpers';

test.setTimeout(120_000);

async function timeToData(page: Page, path: string, ready: (page: Page) => Locator) {
  const start = performance.now();
  await page.goto(path);
  await expect(ready(page)).toBeVisible({ timeout: 5_000 });
  return performance.now() - start;
}

/* Types into a table's search box inside the page and times it until the count changes and paints. */
async function timeSearch(page: Page, text: string) {
  return page.evaluate(async (query) => {
    const input = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    const heading = input.closest('section')!.querySelector('h2')!;
    const before = heading.textContent;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const start = performance.now();
    setValue.call(input, query);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise<void>((resolve) => {
      const check = () => (heading.textContent !== before ? resolve() : requestAnimationFrame(check));
      check();
    });
    await new Promise((resolve) => requestAnimationFrame(resolve));
    return performance.now() - start;
  }, text);
}

/* Clicks a column heading inside the page and times it until the table is sorted by it and painted. */
async function timeSort(page: Page, column: string) {
  return page.evaluate(async (name) => {
    const button = [...document.querySelectorAll<HTMLButtonElement>('th button')].find(
      (b) => b.textContent?.trim() === name,
    )!;
    const heading = button.closest('th')!;
    const start = performance.now();
    button.click();
    await new Promise<void>((resolve) => {
      const check = () =>
        heading.getAttribute('aria-sort') === 'ascending' ? resolve() : requestAnimationFrame(check);
      check();
    });
    await new Promise((resolve) => requestAnimationFrame(resolve));
    return performance.now() - start;
  }, column);
}

test('at full volume, pages show their data within 1 second and tables respond within 100ms', async ({ page }) => {
  seed('full');
  const deals = await apiGet<{ id: number; contact_id: number | null; organization_id: number }[]>(page, '/deals');
  const deal = deals.find((d) => d.contact_id)!;
  const pages: [string, (p: Page) => Locator][] = [
    ['/', (p) => p.getByRole('group', { name: 'Open pipeline' }).getByText('350 open deals')],
    ['/organizations', (p) => p.getByRole('heading', { name: '500 organizations' })],
    ['/contacts', (p) => p.getByRole('heading', { name: '2,000 contacts' })],
    ['/deals', (p) => p.getByRole('heading', { name: '350 deals' })],
    ['/pipeline', (p) => p.getByTestId('board-totals').getByText('350', { exact: true })],
    [`/organizations/${deal.organization_id}`, (p) => p.getByRole('list', { name: 'Timeline' })],
    [`/contacts/${deal.contact_id}`, (p) => p.getByRole('list', { name: 'Timeline' })],
    [`/deals/${deal.id}`, (p) => p.getByRole('list', { name: 'Timeline' })],
  ];

  for (const [path, ready] of pages) await timeToData(page, path, ready); // warm-up
  const timings: Record<string, number> = {};
  for (const [path, ready] of pages) timings[path] = Math.round(await timeToData(page, path, ready));
  console.log('Time to data (ms):', timings);
  for (const [path, ms] of Object.entries(timings)) expect(ms, `${path} took ${ms}ms`).toBeLessThan(1_000);

  const tableTimings: Record<string, number> = {};
  for (const [path, query, column] of [
    ['/contacts', 'harbor', 'Organization'],
    ['/organizations', 'logistics', 'Open value'],
    ['/deals', 'proposal', 'Value'],
  ] as const) {
    await page.goto(path);
    await expect(page.locator('tbody tr').first()).toBeVisible();
    tableTimings[`${path} sort`] = Math.round(await timeSort(page, column));
    tableTimings[`${path} search`] = Math.round(await timeSearch(page, query));
  }
  console.log('Search and sort (ms):', tableTimings);
  for (const [what, ms] of Object.entries(tableTimings)) expect(ms, `${what} took ${ms}ms`).toBeLessThan(100);
});

test("at full volume, a dropped card's totals change at once", async ({ page }) => {
  seed('full');
  await page.goto('/pipeline');
  const totals = page.getByTestId('board-totals');
  await expect(totals).toContainText('350 open deals');
  await page.evaluate(() => {
    const w = window as unknown as { __drop: number | null; __change: number | null };
    w.__drop = null;
    w.__change = null;
    document.addEventListener('pointerup', () => (w.__drop = performance.now()), { capture: true, once: true });
    new MutationObserver(() => {
      if (w.__drop !== null && w.__change === null) w.__change = performance.now();
    }).observe(document.querySelector('[data-testid="board-totals"]')!, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });

  const source = page.locator('section[data-stage="negotiation"] [data-deal-id]').first();
  const target = page.locator('section[data-stage="won"] [data-deal-id]').first();
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + 24);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 6, from.y + 30, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + 24, { steps: 20 });
  await page.mouse.up();

  await expect(totals).toContainText('349 open deals');
  const ms = await page.evaluate(() => {
    const w = window as unknown as { __drop: number; __change: number };
    return w.__change - w.__drop;
  });
  console.log(`Totals changed ${Math.round(ms)}ms after the drop`);
  expect(ms).toBeLessThan(100);
});
