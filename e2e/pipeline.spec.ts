import type { Locator, Page, Route } from '@playwright/test';
import { expect, test } from './fixtures';
import { apiGet, dialog, pick, row, save, search, toast } from './helpers';

type Stage = 'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';
interface Deal {
  id: number;
  name: string;
  stage: Stage;
  value: number;
  probability: number;
  close_date: string;
  late: boolean;
  expected_revenue: number;
}
interface Pipeline {
  closed_since: string;
  columns: Record<Stage, Deal[]>;
}

const money = (n: number) => `$${n.toLocaleString('en-US')}`;
const column = (page: Page, stage: Stage) => page.locator(`section[data-stage="${stage}"]`);
const cards = (page: Page, stage: Stage) => column(page, stage).locator('[data-deal-id]');
const card = (page: Page, id: number) => page.locator(`[data-deal-id="${id}"]`);
const ids = async (page: Page, stage: Stage) =>
  await cards(page, stage).evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-deal-id'))));
const sum = (deals: Deal[], f: (d: Deal) => number) => deals.reduce((s, d) => s + f(d), 0);

async function openBoard(page: Page) {
  await page.goto('/pipeline');
  await expect(cards(page, 'new').first()).toBeVisible();
}

/* A box once the layout has settled, so a card that's still sliding into place
   after the last drop isn't measured mid-way. */
async function settledBox(locator: Locator) {
  let last = await locator.boundingBox();
  for (let i = 0; i < 20; i++) {
    await locator.page().evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(null))));
    const next = await locator.boundingBox();
    if (next && last && next.x === last.x && next.y === last.y) return next;
    last = next;
  }
  return last!;
}

/* dnd-kit listens for real pointer movement, so drag with the mouse in steps.
   The lifted card is lined up with the target card: in another column it lands
   just above it, and in its own column it takes the target's place. */
async function drag(page: Page, source: Locator, target: Locator) {
  const from = await settledBox(source);
  const to = await settledBox(target);
  const x = from.x + from.width / 2;
  const y = from.y + 24;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 6, y + 6, { steps: 4 });
  const tx = to.x + to.width / 2;
  const ty = to.y + 24;
  await page.mouse.move(tx, ty, { steps: 20 });
  await page.mouse.move(tx, ty + 1, { steps: 3 });
  await page.mouse.up();
}

const moveResponse = (page: Page) =>
  page.waitForResponse((r) => r.url().includes('/move') && r.request().method() === 'POST');

test('dragging a card to another column changes its stage and probability, and the Deals table shows both', async ({
  page,
}) => {
  await openBoard(page);
  const board = await apiGet<Pipeline>(page, '/pipeline');
  const deal = board.columns.new[0];
  const target = board.columns.qualified[0];

  const saved = moveResponse(page);
  await drag(page, card(page, deal.id), card(page, target.id));
  expect((await saved).ok()).toBe(true);
  expect(await ids(page, 'qualified')).toEqual([deal.id, ...board.columns.qualified.map((d) => d.id)]);
  await expect(card(page, deal.id)).toContainText('25%');

  await page.goto('/deals');
  await search(page, 'deals', deal.name);
  await expect(row(page, deal.name).first()).toContainText('Qualified');
  await expect(row(page, deal.name).first()).toContainText('25%');
});

test('dragging to Won sets today as the close date', async ({ page }) => {
  await openBoard(page);
  const board = await apiGet<Pipeline>(page, '/pipeline');
  const deal = board.columns.negotiation.find((d) => !d.late)!;
  const saved = moveResponse(page);
  await drag(page, card(page, deal.id), card(page, board.columns.won[0].id));
  await saved;
  await expect(card(page, deal.id)).toContainText('Dec 3');
  await expect(card(page, deal.id)).toContainText('100%');
  const after = await apiGet<Deal>(page, `/deals/${deal.id}`);
  expect([after.stage, after.close_date, after.probability]).toEqual(['won', '2026-12-03', 100]);
});

test('dropping a card higher and lower in its own column keeps its place after a refresh', async ({ page }) => {
  await openBoard(page);
  const start = await ids(page, 'new');
  const [a, b, c] = start;

  let saved = moveResponse(page);
  await drag(page, card(page, a), card(page, c));
  await saved;
  const lower = [b, c, a, ...start.slice(3)];
  expect(await ids(page, 'new')).toEqual(lower);
  await page.reload();
  await expect(cards(page, 'new').first()).toBeVisible();
  expect(await ids(page, 'new')).toEqual(lower);

  saved = moveResponse(page);
  await drag(page, card(page, a), card(page, b));
  await saved;
  await page.reload();
  await expect(cards(page, 'new').first()).toBeVisible();
  expect(await ids(page, 'new')).toEqual(start);
});

test('the totals change before the server replies, and a failed move puts the card back with a message', async ({
  page,
  consoleGuard,
}) => {
  await openBoard(page);
  const board = await apiGet<Pipeline>(page, '/pipeline');
  const open = [
    ...board.columns.new,
    ...board.columns.qualified,
    ...board.columns.proposal,
    ...board.columns.negotiation,
  ];
  const deal = board.columns.proposal[0];
  const totals = page.getByTestId('board-totals');
  await expect(totals).toHaveText(
    `${open.length} open deals worth ${money(sum(open, (d) => d.value))}, with ${money(sum(open, (d) => d.expected_revenue))} expected.`,
  );

  // Hold the move back: the totals have already changed.
  let held: Route | null = null;
  await page.route('**/api/deals/*/move', (route) => {
    held = route;
  });
  await drag(page, card(page, deal.id), card(page, board.columns.won[0].id));
  const rest = open.filter((d) => d.id !== deal.id);
  await expect(totals).toHaveText(
    `${rest.length} open deals worth ${money(sum(rest, (d) => d.value))}, with ${money(sum(rest, (d) => d.expected_revenue))} expected.`,
  );
  const proposalLeft = board.columns.proposal.slice(1);
  await expect(column(page, 'proposal').getByTestId('column-value')).toHaveText(
    money(sum(proposalLeft, (d) => d.value)),
  );
  await expect(column(page, 'won').getByTestId('column-value')).toHaveText(
    money(sum(board.columns.won, (d) => d.value) + deal.value),
  );
  await expect.poll(() => held !== null).toBe(true);
  const saved = moveResponse(page);
  await held!.continue();
  await saved;
  await page.unroute('**/api/deals/*/move');

  // A failing move: the card goes back and a message says why.
  consoleGuard.allow(/status of 409/);
  await page.route('**/api/deals/*/move', (route) =>
    route.fulfill({
      status: 409,
      json: { message: 'That place in Lost has changed. Refresh the board and try again.' },
    }),
  );
  const other = board.columns.proposal[1];
  const before = await ids(page, 'proposal');
  await drag(page, card(page, other.id), card(page, board.columns.lost[0].id));
  await toast(page, "Couldn't move the deal. That place in Lost has changed. Refresh the board and try again.");
  await expect.poll(() => ids(page, 'proposal')).toEqual(before);
  await expect(column(page, 'lost').locator(`[data-deal-id="${other.id}"]`)).toHaveCount(0);
});

test('moving a card with the keyboard', async ({ page }) => {
  await openBoard(page);
  const board = await apiGet<Pipeline>(page, '/pipeline');
  const deal = board.columns.new[0];
  await card(page, deal.id).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await expect(column(page, 'qualified').locator(`[data-deal-id="${deal.id}"]`)).toHaveCount(1);
  const saved = moveResponse(page);
  await page.keyboard.press('Space');
  await saved;
  await page.reload();
  await expect(cards(page, 'qualified').first()).toBeVisible();
  expect(await ids(page, 'qualified')).toContain(deal.id);
  expect(await ids(page, 'new')).not.toContain(deal.id);
});

test('Escape cancels a keyboard move', async ({ page }) => {
  await openBoard(page);
  const before = await ids(page, 'new');
  await card(page, before[0]).focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect.poll(() => ids(page, 'new')).toEqual(before);
});

test('clicking a card opens the deal, and so does Enter on a focused card; neither starts a drag', async ({ page }) => {
  const moves: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/move')) moves.push(r.url());
  });
  await openBoard(page);
  const board = await apiGet<Pipeline>(page, '/pipeline');
  const first = board.columns.proposal[0];
  await card(page, first.id).click();
  await expect(page).toHaveURL(`/deals/${first.id}`);
  await expect(page.getByRole('heading', { level: 1, name: first.name })).toBeVisible();

  await page.goBack();
  const second = board.columns.negotiation[0];
  await card(page, second.id).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`/deals/${second.id}`);
  expect(moves).toEqual([]);
});

test('two drags in quick succession both land where they were dropped, and stay after a refresh', async ({ page }) => {
  await openBoard(page);
  const board = await apiGet<Pipeline>(page, '/pipeline');
  const a = board.columns.new[0];
  const b = board.columns.new[1];
  // Slow the first reply down, so the second drag happens while it's still waiting.
  await page.route('**/api/deals/*/move', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.continue();
  });
  const replies: Promise<unknown>[] = [];
  page.on('response', (r) => {
    if (r.url().includes('/move')) replies.push(r.finished());
  });
  await drag(page, card(page, a.id), card(page, board.columns.qualified[0].id));
  await drag(page, card(page, b.id), card(page, board.columns.proposal[1].id));
  await expect.poll(() => replies.length, { timeout: 10_000 }).toBe(2);
  await Promise.all(replies);
  await page.waitForLoadState('networkidle');

  const expectPlaces = async () => {
    expect((await ids(page, 'qualified'))[0]).toBe(a.id);
    expect((await ids(page, 'proposal')).slice(0, 3)).toEqual([
      board.columns.proposal[0].id,
      b.id,
      board.columns.proposal[1].id,
    ]);
  };
  await expectPlaces();
  await page.reload();
  await expect(cards(page, 'new').first()).toBeVisible();
  await expectPlaces();
});

test('Add in a column opens Add deal at that stage, and the deal appears at the top', async ({ page }) => {
  await openBoard(page);
  await page.getByRole('button', { name: 'Add deal at Proposal' }).click();
  await expect(dialog(page).getByLabel('Stage')).toHaveValue('proposal');
  await expect(dialog(page).getByLabel(/Probability/)).toHaveValue('50');
  await dialog(page).getByLabel('Name').fill('Fernwood Dental: patient portal');
  await pick(page, /^Organization/, 'Fernwood Dental');
  await dialog(page).getByLabel('Value').fill('22,500');
  await dialog(page).getByLabel('Expected close date').fill('2027-02-10');
  await save(page);
  await toast(page, 'Deal added');
  await expect(cards(page, 'proposal').first()).toContainText('Fernwood Dental: patient portal');
});

test('late cards show the Late label', async ({ page }) => {
  await openBoard(page);
  const deals = await apiGet<Deal[]>(page, '/deals');
  const late = deals.filter((d) => d.late);
  expect(late.length).toBe(6);
  for (const deal of late) await expect(card(page, deal.id).getByText('Late', { exact: true })).toBeVisible();
  await expect(page.locator('[data-deal-id]').getByText('Late', { exact: true })).toHaveCount(6);
});

test('Won and Lost show only the last 30 days', async ({ page }) => {
  await openBoard(page);
  const deals = await apiGet<Deal[]>(page, '/deals');
  for (const stage of ['won', 'lost'] as const) {
    const recent = deals.filter((d) => d.stage === stage && d.close_date >= '2026-11-04');
    const older = deals.filter((d) => d.stage === stage && d.close_date < '2026-11-04');
    expect(older.length).toBeGreaterThan(0);
    await expect(cards(page, stage)).toHaveCount(recent.length);
    await expect(column(page, stage)).toContainText('Last 30 days');
    await expect(column(page, stage).getByTestId('column-value')).toHaveText(money(sum(recent, (d) => d.value)));
  }
});
