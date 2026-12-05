import type { QueryKey } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { DealDetail } from '../api/types';
import { contact, deal, organization, renderWithData, SAMPLE_DATA_WHO, stubFetch } from '../test/render';
import { Deals } from './Deals';

const DEALS = [
  deal(1, 'Harbor Point: annual subscription', 1, {
    organization_name: 'Harbor Point Logistics',
    contact_id: 10,
    contact_name: 'Dana Ruiz',
    stage: 'proposal',
    value: 48_500,
    probability: 50,
    close_date: '2026-12-18',
  }),
  deal(2, 'Fernwood: imaging suite', 2, {
    organization_name: 'Fernwood Dental',
    stage: 'negotiation',
    value: 22_000,
    probability: 75,
    close_date: '2026-11-20',
    late: true,
  }),
  deal(3, 'Calder: route planning', 3, {
    organization_name: 'Calder Freight',
    contact_id: 12,
    contact_name: 'Sam Kerr',
    stage: 'won',
    value: 31_000,
    probability: 100,
    close_date: '2026-10-02',
  }),
  deal(4, 'Harbor Point: pilot', 1, {
    organization_name: 'Harbor Point Logistics',
    stage: 'lost',
    value: 9_000,
    probability: 0,
    close_date: '2026-09-15',
  }),
  deal(5, 'Northwind: fleet tracking', 4, {
    organization_name: 'Northwind Haulage',
    contact_id: 13,
    contact_name: 'Lena Martins',
    stage: 'new',
    value: 15_000,
    probability: 10,
    close_date: '2027-02-01',
  }),
];

const LISTS: [QueryKey, unknown][] = [
  [['organizations'], [organization(1, 'Harbor Point Logistics'), organization(2, 'Fernwood Dental')]],
  [['contacts'], [contact(10, 'Dana Ruiz', 1)]],
];

const pilotDetail: DealDetail = { ...DEALS[3], activity_count: 3, stage_change_count: 2, ...SAMPLE_DATA_WHO };

function Address() {
  return <p>At {useLocation().pathname}</p>;
}

function renderTable(deals: typeof DEALS | null = DEALS) {
  return renderWithData(
    <Routes>
      <Route path="/" element={<Deals />} />
      <Route path="*" element={<Address />} />
    </Routes>,
    deals ? [[['deals'], deals], ...LISTS] : LISTS,
  );
}

// Each body row's cells, as text; the heading row has none.
const rows = () =>
  screen
    .getAllByRole('row')
    .map((row) =>
      within(row)
        .queryAllByRole('cell')
        .map((cell) => cell.textContent),
    )
    .filter((cells) => cells.length > 0);
const names = () => rows().map((cells) => cells[0]);
const cellsOf = (name: string) => rows().find((cells) => cells[0] === name);

const filter = (label: RegExp) =>
  within(screen.getByRole('group', { name: 'Filter by stage' })).getByRole('button', { name: label });

// jsdom has no layout, so give the scroll box a size for the virtual rows.
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1200 });
});
afterAll(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
});
afterEach(() => vi.unstubAllGlobals());

describe('the Deals table', () => {
  it('opens on open deals, soonest close date first', () => {
    renderTable();
    expect(screen.getByRole('heading', { level: 1, name: 'Deals' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '3 deals' })).toBeInTheDocument();
    expect(filter(/Open/)).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(screen.getByRole('group', { name: 'Filter by stage' }))
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Open 3', 'Won 1', 'Lost 1', 'All 5']);
    expect(names()).toEqual([
      'Fernwood: imaging suite',
      'Harbor Point: annual subscription',
      'Northwind: fleet tracking',
    ]);
  });

  it('puts deals closing on the same day in name order', () => {
    renderTable([
      deal(6, 'Harbor Point: renewal', 1, { close_date: '2026-12-18' }),
      deal(7, 'Fernwood: imaging suite', 2, { close_date: '2026-12-18' }),
    ]);
    expect(names()).toEqual(['Fernwood: imaging suite', 'Harbor Point: renewal']);
  });

  it('says it is loading until the deals arrive', async () => {
    const calls = stubFetch(() => DEALS);
    renderTable(null);
    expect(screen.getByRole('heading', { name: 'Loading deals' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: '3 deals' })).toBeInTheDocument();
    expect(calls).toEqual([{ method: 'GET', path: '/deals', body: undefined }]);
  });

  it("shows each column, with a late deal's close date marked Late", () => {
    renderTable();
    expect(cellsOf('Harbor Point: annual subscription')).toEqual([
      'Harbor Point: annual subscription',
      'Harbor Point Logistics',
      'Dana Ruiz',
      'Proposal',
      '$48,500',
      '50%',
      'Dec 18, 2026',
      '',
    ]);
    expect(cellsOf('Fernwood: imaging suite')).toEqual([
      'Fernwood: imaging suite',
      'Fernwood Dental',
      '',
      'Negotiation',
      '$22,000',
      '75%',
      'LateNov 20, 2026',
      '',
    ]);
  });

  it('links to the organization and the main contact', async () => {
    renderTable();
    expect(screen.getByRole('link', { name: 'Fernwood Dental' })).toHaveAttribute('href', '/organizations/2');
    expect(screen.getByRole('link', { name: 'Dana Ruiz' })).toHaveAttribute('href', '/contacts/10');
    await userEvent.click(screen.getByRole('link', { name: 'Dana Ruiz' }));
    expect(screen.getByText('At /contacts/10')).toBeInTheDocument();
  });

  it('filters by Won, Lost and All', async () => {
    renderTable();
    await userEvent.click(filter(/Won/));
    expect(names()).toEqual(['Calder: route planning']);
    await userEvent.click(filter(/Lost/));
    expect(names()).toEqual(['Harbor Point: pilot']);
    await userEvent.click(filter(/All/));
    expect(names()).toEqual([
      'Harbor Point: pilot',
      'Calder: route planning',
      'Fernwood: imaging suite',
      'Harbor Point: annual subscription',
      'Northwind: fleet tracking',
    ]);
  });

  it('searches stage names and the Late label', async () => {
    const user = userEvent.setup();
    renderTable();
    const search = screen.getByRole('searchbox', { name: 'Search deals' });
    await user.type(search, 'late');
    expect(names()).toEqual(['Fernwood: imaging suite']);
    await user.clear(search);
    await user.type(search, 'negotiation');
    expect(names()).toEqual(['Fernwood: imaging suite']);
  });

  it('offers to search all deals when a deal outside the filter matches', async () => {
    const user = userEvent.setup();
    renderTable();
    await user.type(screen.getByRole('searchbox', { name: 'Search deals' }), 'pilot');
    expect(screen.getByText('No open deals match "pilot".')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Search all deals' }));
    expect(filter(/All/)).toHaveAttribute('aria-pressed', 'true');
    expect(names()).toEqual(['Harbor Point: pilot']);
  });

  it.each([
    [
      'Name',
      [
        'Calder: route planning',
        'Fernwood: imaging suite',
        'Harbor Point: annual subscription',
        'Harbor Point: pilot',
        'Northwind: fleet tracking',
      ],
    ],
    [
      'Organization',
      [
        'Calder: route planning',
        'Fernwood: imaging suite',
        'Harbor Point: pilot',
        'Harbor Point: annual subscription',
        'Northwind: fleet tracking',
      ],
    ],
    [
      'Main contact',
      [
        'Harbor Point: annual subscription',
        'Northwind: fleet tracking',
        'Calder: route planning',
        'Harbor Point: pilot',
        'Fernwood: imaging suite',
      ],
    ],
    [
      'Stage',
      [
        'Northwind: fleet tracking',
        'Harbor Point: annual subscription',
        'Fernwood: imaging suite',
        'Calder: route planning',
        'Harbor Point: pilot',
      ],
    ],
    [
      'Value',
      [
        'Harbor Point: pilot',
        'Northwind: fleet tracking',
        'Fernwood: imaging suite',
        'Calder: route planning',
        'Harbor Point: annual subscription',
      ],
    ],
    [
      'Probability',
      [
        'Harbor Point: pilot',
        'Northwind: fleet tracking',
        'Harbor Point: annual subscription',
        'Fernwood: imaging suite',
        'Calder: route planning',
      ],
    ],
  ])('sorts all deals by %s', async (column, order) => {
    const user = userEvent.setup();
    renderTable();
    await user.click(filter(/All/));
    await user.click(screen.getByRole('button', { name: column }));
    expect(names()).toEqual(order);
    expect(screen.getByRole('columnheader', { name: column })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('sorts by close date, latest first on a second click', async () => {
    const user = userEvent.setup();
    renderTable();
    await user.click(screen.getByRole('button', { name: 'Close date' }));
    await user.click(screen.getByRole('button', { name: 'Close date' }));
    expect(names()).toEqual([
      'Northwind: fleet tracking',
      'Harbor Point: annual subscription',
      'Fernwood: imaging suite',
    ]);
  });

  it("opens a deal's page when its row is clicked", async () => {
    renderTable();
    await userEvent.click(screen.getByText('Fernwood: imaging suite'));
    expect(screen.getByText('At /deals/2')).toBeInTheDocument();
  });

  it('adds a deal in a dialog, and Cancel closes it without saving', async () => {
    const calls = stubFetch();
    renderTable();
    await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
    const dialog = screen.getByRole('dialog', { name: 'Add deal' });
    expect(within(dialog).getByLabelText(/Stage/)).toHaveValue('new');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('edits a deal from its row', async () => {
    stubFetch();
    renderTable();
    await userEvent.click(screen.getByRole('button', { name: 'Edit Harbor Point: annual subscription' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit deal' });
    expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Harbor Point: annual subscription');
    expect(within(dialog).getByLabelText(/Stage/)).toHaveValue('proposal');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks before deleting a deal from its row', async () => {
    const calls = stubFetch(() => pilotDetail);
    renderTable();
    await userEvent.click(filter(/Lost/));
    await userEvent.click(screen.getByRole('button', { name: 'Delete Harbor Point: pilot' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete deal' });
    expect(await within(dialog).findByText('Delete Harbor Point: pilot?')).toBeInTheDocument();
    expect(within(dialog).getByText('Its 3 activities and 2 stage changes will be deleted.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(calls).toEqual([{ method: 'GET', path: '/deals/4', body: undefined }]);
  });
});
