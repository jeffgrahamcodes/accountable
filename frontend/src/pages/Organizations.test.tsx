import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { OrganizationDetail } from '../api/types';
import { organization, renderWithData, SAMPLE_DATA_WHO, stubFetch } from '../test/render';
import { Organizations } from './Organizations';

const ORGS = [
  organization(1, 'Harbor Point Logistics', {
    website: 'https://harborpoint.example/',
    contact_count: 3,
    open_deal_count: 2,
    open_value: 60_500,
  }),
  organization(2, 'Fernwood Dental', {
    industry: 'Healthcare',
    website: 'http://fernwood.example',
    contact_count: 5,
    open_deal_count: 0,
    open_value: 0,
  }),
  organization(3, 'Calder Freight', {
    industry: 'Transport',
    contact_count: 2,
    open_deal_count: 1,
    open_value: 9_000,
  }),
];

const calderDetail: OrganizationDetail = {
  ...ORGS[2],
  expected_revenue: 900,
  won_value_12m: 0,
  contacts: [],
  deals: [],
  ...SAMPLE_DATA_WHO,
};

function Address() {
  return <p>At {useLocation().pathname}</p>;
}

function renderTable(organizations: typeof ORGS | null = ORGS) {
  return renderWithData(
    <Routes>
      <Route path="/" element={<Organizations />} />
      <Route path="*" element={<Address />} />
    </Routes>,
    organizations ? [[['organizations'], organizations]] : [],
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

describe('the Organizations table', () => {
  it('lists every organization by name, with the count in the heading', () => {
    renderTable();
    expect(screen.getByRole('heading', { level: 1, name: 'Organizations' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '3 organizations' })).toBeInTheDocument();
    expect(names()).toEqual(['Calder Freight', 'Fernwood Dental', 'Harbor Point Logistics']);
    expect(cellsOf('Harbor Point Logistics')).toEqual([
      'Harbor Point Logistics',
      'Logistics',
      'harborpoint.example',
      '3',
      '2',
      '$60,500',
      '',
    ]);
    expect(cellsOf('Calder Freight')).toEqual(['Calder Freight', 'Transport', '', '2', '1', '$9,000', '']);
  });

  it('says it is loading until the organizations arrive', async () => {
    const calls = stubFetch(() => ORGS);
    renderTable(null);
    expect(screen.getByRole('heading', { name: 'Loading organizations' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: '3 organizations' })).toBeInTheDocument();
    expect(calls).toEqual([{ method: 'GET', path: '/organizations', body: undefined }]);
  });

  it('shows a website without its scheme, as a link that opens in a new tab', () => {
    renderTable();
    const harbor = screen.getByRole('link', { name: 'harborpoint.example' });
    expect(harbor).toHaveAttribute('href', 'https://harborpoint.example/');
    expect(harbor).toHaveAttribute('target', '_blank');
    expect(harbor).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: 'fernwood.example' })).toHaveAttribute('href', 'http://fernwood.example');
  });

  it('searches the website and open value as they are shown', async () => {
    const user = userEvent.setup();
    renderTable();
    const search = screen.getByRole('searchbox', { name: 'Search organizations' });
    await user.type(search, 'fernwood.example');
    expect(names()).toEqual(['Fernwood Dental']);
    await user.clear(search);
    await user.type(search, '$9,000');
    expect(names()).toEqual(['Calder Freight']);
    await user.clear(search);
    await user.type(search, 'https');
    expect(screen.getByText('No organizations match "https".')).toBeInTheDocument();
  });

  it.each([
    ['Industry', ['Fernwood Dental', 'Harbor Point Logistics', 'Calder Freight']],
    ['Website', ['Fernwood Dental', 'Harbor Point Logistics', 'Calder Freight']],
    ['Contacts', ['Calder Freight', 'Harbor Point Logistics', 'Fernwood Dental']],
    ['Open deals', ['Fernwood Dental', 'Calder Freight', 'Harbor Point Logistics']],
    ['Open value', ['Fernwood Dental', 'Calder Freight', 'Harbor Point Logistics']],
  ])('sorts by %s', async (column, order) => {
    const user = userEvent.setup();
    renderTable();
    await user.click(screen.getByRole('button', { name: column }));
    expect(names()).toEqual(order);
    expect(screen.getByRole('columnheader', { name: column })).toHaveAttribute('aria-sort', 'ascending');
  });

  it('sorts by name, Z to A on a second click', async () => {
    const user = userEvent.setup();
    renderTable();
    await user.click(screen.getByRole('button', { name: 'Name' }));
    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(names()).toEqual(['Harbor Point Logistics', 'Fernwood Dental', 'Calder Freight']);
  });

  it("opens an organization's page when its row is clicked", async () => {
    renderTable();
    await userEvent.click(screen.getByText('Calder Freight'));
    expect(screen.getByText('At /organizations/3')).toBeInTheDocument();
  });

  it("doesn't open the page when its website is clicked", async () => {
    renderTable();
    await userEvent.click(screen.getByRole('link', { name: 'fernwood.example' }));
    expect(screen.getByRole('heading', { name: '3 organizations' })).toBeInTheDocument();
  });

  it('adds an organization in a dialog, and Cancel closes it without saving', async () => {
    const calls = stubFetch();
    renderTable();
    await userEvent.click(screen.getByRole('button', { name: 'Add organization' }));
    const dialog = screen.getByRole('dialog', { name: 'Add organization' });
    expect(within(dialog).getByLabelText(/Name/)).toHaveValue('');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('edits an organization from its row', async () => {
    stubFetch();
    renderTable();
    await userEvent.click(screen.getByRole('button', { name: 'Edit Harbor Point Logistics' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit organization' });
    expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Harbor Point Logistics');
    expect(within(dialog).getByLabelText('Website')).toHaveValue('https://harborpoint.example/');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks before deleting an organization from its row', async () => {
    const calls = stubFetch(() => calderDetail);
    renderTable();
    await userEvent.click(screen.getByRole('button', { name: 'Delete Calder Freight' }));
    const dialog = screen.getByRole('alertdialog');
    expect(await within(dialog).findByText('Delete Calder Freight?')).toBeInTheDocument();
    expect(within(dialog).getByText('Its 2 contacts will be kept, with no organization.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(calls).toEqual([{ method: 'GET', path: '/organizations/3', body: undefined }]);
  });
});
