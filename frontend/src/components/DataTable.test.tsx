import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rowText } from '../lib/rowText';
import { type DataColumn, DataTable, type FilterOption } from './DataTable';

interface Person {
  id: number;
  name: string;
  organization: string;
  status: 'lead' | 'qualified' | 'customer';
  deals: number;
}

const STATUS = { lead: 'Lead', qualified: 'Qualified', customer: 'Customer' };

const PEOPLE: Person[] = [
  { id: 1, name: 'Dana Ruiz', organization: 'Harbor Point Logistics', status: 'customer', deals: 2 },
  { id: 2, name: 'Priya Raman', organization: 'Fernwood Dental', status: 'lead', deals: 0 },
  { id: 3, name: 'Marcus Bell', organization: 'Calder Freight', status: 'qualified', deals: 5 },
  { id: 4, name: 'alan Pierce', organization: 'Harbor Point Logistics', status: 'lead', deals: 1 },
];

const columns: DataColumn<Person>[] = [
  { id: 'name', header: 'Name', width: '1fr', cell: (p) => p.name, sortValue: (p) => p.name },
  {
    id: 'organization',
    header: 'Organization',
    width: '1fr',
    cell: (p) => p.organization,
    sortValue: (p) => p.organization,
  },
  { id: 'status', header: 'Status', width: '120px', cell: (p) => STATUS[p.status], sortValue: (p) => p.status },
  {
    id: 'deals',
    header: 'Deals',
    width: '80px',
    align: 'right',
    cell: (p) => p.deals,
    sortValue: (p) => p.deals,
    sort: 'number',
  },
];

const filters: FilterOption<Person>[] = [
  { key: 'all', label: 'All', noun: 'contacts', test: () => true },
  { key: 'lead', label: 'Lead', noun: 'leads', test: (p) => p.status === 'lead' },
  { key: 'qualified', label: 'Qualified', noun: 'qualified contacts', test: (p) => p.status === 'qualified' },
  { key: 'customer', label: 'Customer', noun: 'customers', test: (p) => p.status === 'customer' },
];

const byName = (a: Person, b: Person) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

function Table({ onOpen = vi.fn(), searchAll = false }: { onOpen?: (p: Person) => void; searchAll?: boolean }) {
  const [filter, setFilter] = useState('all');
  return (
    <div style={{ height: 600, display: 'flex' }}>
      <DataTable
        rows={PEOPLE}
        columns={columns}
        rowKey={(p) => p.id}
        rowLabel={(p) => p.name}
        text={(p) => rowText([p.name, p.organization, STATUS[p.status], p.deals])}
        noun={{ one: 'contact', many: 'contacts' }}
        defaultOrder={byName}
        onOpen={onOpen}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        filter={{ label: 'Filter by status', options: filters, value: filter, onChange: setFilter }}
        searchAll={searchAll ? { label: 'Search all contacts', onClick: () => setFilter('all') } : undefined}
      />
    </div>
  );
}

const names = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent);

// jsdom has no layout, so give the scroll box a size for the virtual rows.
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1200 });
});
afterAll(() => {
  // Remove the overrides, so Element.prototype's own getters apply again.
  Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
});

describe('DataTable', () => {
  it('shows every row in the default order, with the count in the heading', () => {
    render(<Table />);
    expect(screen.getByRole('heading', { name: '4 contacts' })).toBeInTheDocument();
    expect(names()).toEqual(['alan Pierce', 'Dana Ruiz', 'Marcus Bell', 'Priya Raman']);
  });

  it('searches any shown text, including status names, ignoring case', async () => {
    const user = userEvent.setup();
    render(<Table />);
    const search = screen.getByRole('searchbox', { name: 'Search contacts' });
    await user.type(search, 'HARBOR');
    expect(names()).toEqual(['alan Pierce', 'Dana Ruiz']);
    expect(screen.getByRole('heading', { name: '2 contacts' })).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, 'qualified');
    expect(names()).toEqual(['Marcus Bell']);
    expect(screen.getByRole('heading', { name: '1 contact' })).toBeInTheDocument();
  });

  it('sorts ascending, descending, then back to the default order', async () => {
    const user = userEvent.setup();
    render(<Table />);
    const deals = screen.getByRole('button', { name: 'Deals' });
    await user.click(deals);
    expect(names()).toEqual(['Priya Raman', 'alan Pierce', 'Dana Ruiz', 'Marcus Bell']);
    expect(screen.getByRole('columnheader', { name: /Deals/ })).toHaveAttribute('aria-sort', 'ascending');
    await user.click(deals);
    expect(names()).toEqual(['Marcus Bell', 'Dana Ruiz', 'alan Pierce', 'Priya Raman']);
    expect(screen.getByRole('columnheader', { name: /Deals/ })).toHaveAttribute('aria-sort', 'descending');
    await user.click(deals);
    expect(names()).toEqual(['alan Pierce', 'Dana Ruiz', 'Marcus Bell', 'Priya Raman']);
    expect(screen.getByRole('columnheader', { name: /Deals/ })).not.toHaveAttribute('aria-sort');
  });

  it('sorts text ignoring case', async () => {
    const user = userEvent.setup();
    render(<Table />);
    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(names()).toEqual(['alan Pierce', 'Dana Ruiz', 'Marcus Bell', 'Priya Raman']);
    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(names()).toEqual(['Priya Raman', 'Marcus Bell', 'Dana Ruiz', 'alan Pierce']);
  });

  it('names the search in the empty state', async () => {
    const user = userEvent.setup();
    render(<Table />);
    await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'zebra');
    expect(screen.getByText('No contacts match "zebra".')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '0 contacts' })).toBeInTheDocument();
  });

  it('offers to search all only when a record outside the filter matches', async () => {
    const user = userEvent.setup();
    render(<Table searchAll />);
    const group = screen.getByRole('group', { name: 'Filter by status' });
    await user.click(within(group).getByRole('button', { name: /Qualified/ }));
    const search = screen.getByRole('searchbox', { name: 'Search contacts' });
    await user.type(search, 'harbor');
    await user.click(screen.getByRole('button', { name: 'Search all contacts' }));
    expect(names()).toEqual(['alan Pierce', 'Dana Ruiz']);

    await user.click(within(group).getByRole('button', { name: /Qualified/ }));
    await user.clear(search);
    await user.type(search, 'zebra');
    expect(screen.getByText('No qualified contacts match "zebra".')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Search all contacts' })).not.toBeInTheDocument();
  });

  it('gives each filter its count, following the search', async () => {
    const user = userEvent.setup();
    render(<Table />);
    const group = screen.getByRole('group', { name: 'Filter by status' });
    const counts = () =>
      within(group)
        .getAllByRole('button')
        .map((b) => b.textContent);
    expect(counts()).toEqual(['All 4', 'Lead 2', 'Qualified 1', 'Customer 1']);
    await user.click(within(group).getByRole('button', { name: /Lead/ }));
    expect(names()).toEqual(['alan Pierce', 'Priya Raman']);
    expect(within(group).getByRole('button', { name: /Lead/ })).toHaveAttribute('aria-pressed', 'true');
    await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'harbor');
    expect(counts()).toEqual(['All 2', 'Lead 1', 'Qualified 0', 'Customer 1']);
    expect(names()).toEqual(['alan Pierce']);
  });

  it('opens a row on click, but not when its own buttons are clicked', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<Table onOpen={onOpen} />);
    await user.click(screen.getByText('Marcus Bell'));
    expect(onOpen).toHaveBeenCalledWith(PEOPLE[2]);
    await user.click(screen.getByRole('button', { name: 'Edit Dana Ruiz' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
