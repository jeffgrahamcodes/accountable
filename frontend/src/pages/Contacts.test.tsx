import type { QueryKey } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ContactDetail } from '../api/types';
import { contact, organization, renderWithData, SAMPLE_DATA_WHO, stubFetch } from '../test/render';
import { Contacts } from './Contacts';

const CONTACTS = [
  contact(10, 'Dana Ruiz', 1, {
    organization_name: 'Harbor Point Logistics',
    email: 'dana.ruiz@harborpoint.example',
    phone: '(617) 555-0142',
    status: 'customer',
  }),
  contact(11, 'Priya Raman', 2, {
    organization_name: 'Fernwood Dental',
    job_title: 'Practice Manager',
    email: 'priya?raman@fernwood.example',
    phone: '(503) 555-0199',
  }),
  contact(12, 'Sam Kerr', 3, { organization_name: 'Calder Freight', job_title: 'Fleet Manager', status: 'qualified' }),
  contact(13, 'Lena Martins', null, { job_title: null }),
];

const ORGS = [
  organization(1, 'Harbor Point Logistics'),
  organization(2, 'Fernwood Dental'),
  organization(3, 'Calder Freight'),
];

const samDetail: ContactDetail = {
  ...CONTACTS[2],
  deal_count: 1,
  activity_count: 4,
  deals: [],
  ...SAMPLE_DATA_WHO,
};

function Address() {
  return <p>At {useLocation().pathname}</p>;
}

function renderTable(contacts: typeof CONTACTS | null = CONTACTS) {
  const data: [QueryKey, unknown][] = [[['organizations'], ORGS]];
  if (contacts) data.push([['contacts'], contacts]);
  return renderWithData(
    <Routes>
      <Route path="/" element={<Contacts />} />
      <Route path="*" element={<Address />} />
    </Routes>,
    data,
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

const filters = () => screen.getByRole('group', { name: 'Filter by status' });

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

describe('the Contacts table', () => {
  it('lists every contact by name, with the count in the heading', () => {
    renderTable();
    expect(screen.getByRole('heading', { level: 1, name: 'Contacts' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '4 contacts' })).toBeInTheDocument();
    expect(names()).toEqual(['Dana Ruiz', 'Lena Martins', 'Priya Raman', 'Sam Kerr']);
    expect(cellsOf('Dana Ruiz')).toEqual([
      'Dana Ruiz',
      'Harbor Point Logistics',
      'Operations Director',
      'dana.ruiz@harborpoint.example',
      '(617) 555-0142',
      'Customer',
      '',
    ]);
    expect(cellsOf('Lena Martins')).toEqual(['Lena Martins', '', '', '', '', 'Lead', '']);
  });

  it('says it is loading until the contacts arrive', async () => {
    const calls = stubFetch(() => CONTACTS);
    renderTable(null);
    expect(screen.getByRole('heading', { name: 'Loading contacts' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: '4 contacts' })).toBeInTheDocument();
    expect(calls).toEqual([{ method: 'GET', path: '/contacts', body: undefined }]);
  });

  it('links to the organization and mails exactly the address shown', () => {
    renderTable();
    expect(screen.getByRole('link', { name: 'Fernwood Dental' })).toHaveAttribute('href', '/organizations/2');
    expect(screen.getByRole('link', { name: 'dana.ruiz@harborpoint.example' })).toHaveAttribute(
      'href',
      'mailto:dana.ruiz@harborpoint.example',
    );
    expect(screen.getByRole('link', { name: 'priya?raman@fernwood.example' })).toHaveAttribute(
      'href',
      'mailto:priya%3Framan@fernwood.example',
    );
  });

  it('filters by status, with a count on each filter', async () => {
    renderTable();
    const counts = within(filters())
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(counts).toEqual(['All 4', 'Lead 2', 'Qualified 1', 'Customer 1']);
    expect(within(filters()).getByRole('button', { name: /All/ })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(filters()).getByRole('button', { name: /Lead/ }));
    expect(names()).toEqual(['Lena Martins', 'Priya Raman']);
    expect(screen.getByRole('heading', { name: '2 contacts' })).toBeInTheDocument();
  });

  it('searches status names and organizations', async () => {
    const user = userEvent.setup();
    renderTable();
    const search = screen.getByRole('searchbox', { name: 'Search contacts' });
    await user.type(search, 'customer');
    expect(names()).toEqual(['Dana Ruiz']);
    await user.clear(search);
    await user.type(search, 'calder');
    expect(names()).toEqual(['Sam Kerr']);
  });

  it.each([
    ['Organization', ['Sam Kerr', 'Priya Raman', 'Dana Ruiz', 'Lena Martins']],
    ['Job title', ['Sam Kerr', 'Dana Ruiz', 'Priya Raman', 'Lena Martins']],
    ['Email', ['Dana Ruiz', 'Priya Raman', 'Lena Martins', 'Sam Kerr']],
    ['Phone', ['Priya Raman', 'Dana Ruiz', 'Lena Martins', 'Sam Kerr']],
    ['Status', ['Lena Martins', 'Priya Raman', 'Sam Kerr', 'Dana Ruiz']],
  ])('sorts by %s, leaving blanks last', async (column, order) => {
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
    expect(names()).toEqual(['Sam Kerr', 'Priya Raman', 'Lena Martins', 'Dana Ruiz']);
  });

  it("opens a contact's page when its row is clicked", async () => {
    renderTable();
    await userEvent.click(screen.getByText('Sam Kerr'));
    expect(screen.getByText('At /contacts/12')).toBeInTheDocument();
  });

  it('follows the organization link rather than opening the contact', async () => {
    renderTable();
    await userEvent.click(screen.getByRole('link', { name: 'Calder Freight' }));
    expect(screen.getByText('At /organizations/3')).toBeInTheDocument();
  });

  it('starts a new contact at Lead, whatever the filter shows', async () => {
    const calls = stubFetch();
    renderTable();
    await userEvent.click(within(filters()).getByRole('button', { name: /Customer/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Add contact' }));
    const dialog = screen.getByRole('dialog', { name: 'Add contact' });
    expect(within(dialog).getByRole('radio', { name: 'Lead' })).toBeChecked();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('edits a contact from its row', async () => {
    stubFetch();
    renderTable();
    await userEvent.click(screen.getByRole('button', { name: 'Edit Dana Ruiz' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit contact' });
    expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Dana Ruiz');
    expect(within(dialog).getByRole('combobox', { name: /Organization/ })).toHaveTextContent('Harbor Point Logistics');
    expect(within(dialog).getByRole('radio', { name: 'Customer' })).toBeChecked();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks before deleting a contact from its row', async () => {
    const calls = stubFetch(() => samDetail);
    renderTable();
    await userEvent.click(screen.getByRole('button', { name: 'Delete Sam Kerr' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete contact' });
    expect(await within(dialog).findByText('Delete Sam Kerr?')).toBeInTheDocument();
    expect(within(dialog).getByText('Their 4 activities will be deleted.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(calls).toEqual([{ method: 'GET', path: '/contacts/12', body: undefined }]);
  });
});
