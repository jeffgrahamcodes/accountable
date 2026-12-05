import type { QueryKey } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrganizationDetail, TimelineEntry } from '../api/types';
import { contact, deal, organization, renderWithData, SAMPLE_DATA_WHO, stubFetch } from '../test/render';
import { OrganizationPage } from './OrganizationPage';

const HARBOR: OrganizationDetail = {
  ...organization(1, 'Harbor Point Logistics', {
    website: 'https://harborpoint.example',
    notes: 'Renews every January. Prefers calls to email.',
    contact_count: 2,
    deal_count: 2,
    open_deal_count: 1,
    open_value: 48_500,
  }),
  expected_revenue: 24_250,
  won_value_12m: 31_000,
  contacts: [
    contact(10, 'Dana Ruiz', 1, { status: 'customer' }),
    contact(11, 'Priya Raman', 1, { job_title: 'Finance Lead' }),
  ],
  deals: [
    deal(5, 'Harbor Point: annual subscription', 1, { stage: 'proposal', value: 48_500 }),
    deal(6, 'Harbor Point: pilot', 1, { stage: 'won', value: 31_000 }),
  ],
  added_by: 'Priya Shah',
  changed_by: null,
};

// No industry, website, notes, contacts or deals.
const BARE: OrganizationDetail = {
  ...organization(1, 'Calder Freight', { industry: null }),
  expected_revenue: 0,
  won_value_12m: 0,
  contacts: [],
  deals: [],
  ...SAMPLE_DATA_WHO,
};

const TIMELINE: TimelineEntry[] = [
  {
    key: 'stage_change-3',
    kind: 'stage_change',
    id: 3,
    at: '2026-12-02T16:00:00Z',
    from_stage: 'qualified',
    to_stage: 'proposal',
    record: { kind: 'deal', id: 5, name: 'Harbor Point: annual subscription' },
    by: 'Tom Becker',
  },
  {
    key: 'activity-8',
    kind: 'activity',
    id: 8,
    at: '2026-12-01T15:00:00Z',
    type: 'call',
    description: 'Discovery call about the renewal',
    follow_up_date: null,
    done: false,
    follow_up_state: null,
    record: { kind: 'contact', id: 10, name: 'Dana Ruiz' },
    by: null,
  },
];

const LISTS: [QueryKey, unknown][] = [
  [['organizations'], [HARBOR]],
  [['contacts'], HARBOR.contacts],
];

function Address() {
  return <p>At {useLocation().pathname}</p>;
}

function renderPage(data: [QueryKey, unknown][]) {
  return renderWithData(
    <Routes>
      <Route path="/" element={<Navigate to="/organizations/1" replace />} />
      <Route path="/organizations/:id" element={<OrganizationPage />} />
      <Route path="*" element={<Address />} />
    </Routes>,
    data,
  );
}

function renderHarbor(detail: OrganizationDetail = HARBOR) {
  return renderPage([[['organizations', 1], detail], [['organizations', 1, 'timeline'], TIMELINE], ...LISTS]);
}

const cells = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    );

const figure = (label: string) => screen.getByRole('group', { name: label });

afterEach(() => vi.unstubAllGlobals());

describe('an organization page', () => {
  it('shows the name, industry and website, with Edit and Delete', () => {
    renderHarbor();
    expect(screen.getByRole('heading', { level: 1, name: 'Harbor Point Logistics' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Organizations' })).toHaveAttribute('href', '/organizations');
    expect(screen.getByText('Logistics')).toBeInTheDocument();
    const website = screen.getByRole('link', { name: 'harborpoint.example' });
    expect(website).toHaveAttribute('href', 'https://harborpoint.example');
    expect(website).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('shows its open deals, open value, expected revenue and revenue won', () => {
    renderHarbor();
    expect(figure('Open deals')).toHaveTextContent('1');
    expect(figure('Open value')).toHaveTextContent('$48,500');
    expect(figure('Expected revenue')).toHaveTextContent('$24,250');
    expect(figure('Revenue won, last 12 months')).toHaveTextContent('$31,000');
  });

  it('shows its notes, and its contacts and deals as short tables that link to them', () => {
    renderHarbor();
    expect(screen.getByText('Renews every January. Prefers calls to email.')).toBeInTheDocument();
    const [contacts, deals] = screen.getAllByRole('table');
    expect(cells(contacts)).toEqual([
      ['Dana Ruiz', 'Operations Director', 'Customer'],
      ['Priya Raman', 'Finance Lead', 'Lead'],
    ]);
    expect(within(contacts).getByRole('link', { name: 'Dana Ruiz' })).toHaveAttribute('href', '/contacts/10');
    expect(cells(deals)).toEqual([
      ['Harbor Point: annual subscription', 'Proposal', '$48,500'],
      ['Harbor Point: pilot', 'Won', '$31,000'],
    ]);
    expect(within(deals).getByRole('link', { name: 'Harbor Point: pilot' })).toHaveAttribute('href', '/deals/6');
  });

  it('says when it has no notes, contacts or deals yet', () => {
    renderPage([
      [['organizations', 1], BARE],
      [['organizations', 1, 'timeline'], []],
    ]);
    expect(screen.getByRole('heading', { level: 1, name: 'Calder Freight' })).toBeInTheDocument();
    expect(screen.getByText('No notes yet.')).toBeInTheDocument();
    expect(screen.getByText('No contacts yet.')).toBeInTheDocument();
    expect(screen.getByText('No deals yet.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('0 entries')).toBeInTheDocument();
    expect(screen.getByText('No activity yet. Log a call, email or note to start the timeline.')).toBeInTheDocument();
  });

  it("shows its timeline, rolled up from its contacts' and deals' records", () => {
    renderHarbor();
    expect(screen.getByText('2 entries')).toBeInTheDocument();
    const entries = within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem');
    expect(entries[0]).toHaveTextContent('Moved from Qualified to Proposal');
    expect(within(entries[0]).getByRole('link', { name: 'Harbor Point: annual subscription' })).toHaveAttribute(
      'href',
      '/deals/5',
    );
    expect(entries[1]).toHaveTextContent('Discovery call about the renewal');
    expect(within(entries[1]).getByRole('link', { name: 'Dana Ruiz' })).toHaveAttribute('href', '/contacts/10');
  });

  it('loads its timeline when it is not already loaded', async () => {
    const calls = stubFetch(() => TIMELINE);
    renderPage([[['organizations', 1], HARBOR], ...LISTS]);
    expect(screen.getByText('Loading the timeline')).toBeInTheDocument();
    expect(await screen.findByText('2 entries')).toBeInTheDocument();
    expect(calls).toEqual([{ method: 'GET', path: '/organizations/1/timeline', body: undefined }]);
  });

  it('adds a contact with the organization filled in', async () => {
    stubFetch();
    renderHarbor();
    await userEvent.click(screen.getByRole('button', { name: 'Add contact' }));
    const dialog = screen.getByRole('dialog', { name: 'Add contact' });
    expect(within(dialog).getByRole('combobox', { name: /Organization/ })).toHaveTextContent('Harbor Point Logistics');
  });

  it('adds a deal with the organization filled in', async () => {
    stubFetch();
    renderHarbor();
    await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
    const dialog = screen.getByRole('dialog', { name: 'Add deal' });
    expect(within(dialog).getByRole('combobox', { name: /Organization/ })).toHaveTextContent('Harbor Point Logistics');
  });

  it('edits the organization', async () => {
    stubFetch();
    renderHarbor();
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit organization' });
    expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Harbor Point Logistics');
  });

  it.each(['Edit', 'Add contact', 'Add deal'])('closes the %s dialog on Cancel without saving', async (button) => {
    const calls = stubFetch();
    renderHarbor();
    await userEvent.click(screen.getByRole('button', { name: button }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('closes a blocked delete, staying on the page', async () => {
    const calls = stubFetch();
    renderHarbor();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('alertdialog', { name: "Can't delete Harbor Point Logistics" });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Harbor Point Logistics' })).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('goes back to the Organizations table once it is deleted', async () => {
    const calls = stubFetch(() => ({}));
    renderHarbor({ ...HARBOR, deal_count: 0, deals: [] });
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete organization' });
    expect(dialog).toHaveTextContent('Delete Harbor Point Logistics?');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('At /organizations')).toBeInTheDocument();
    expect(calls).toEqual([{ method: 'DELETE', path: '/organizations/1', body: undefined }]);
  });

  it('says so when the organization is not found', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ message: 'Organization not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    );
    renderPage([[['organizations', 1, 'timeline'], []]]);
    expect(await screen.findByRole('heading', { name: 'Organization not found' })).toBeInTheDocument();
    expect(screen.getByText(/It may have been deleted./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to organizations' })).toHaveAttribute('href', '/organizations');
  });
});

describe('who added and changed an organization', () => {
  const who = () => within(screen.getByRole('banner'));

  it('shows who added it and who last changed it, under the header', () => {
    renderHarbor({ ...HARBOR, ...{ changed_by: 'Tom Becker' } });
    expect(who().getByText('Added by Priya Shah. Last changed by Tom Becker.')).toBeInTheDocument();
  });

  it('shows who last changed it only once someone has', () => {
    renderHarbor({ ...HARBOR, ...{ changed_by: null } });
    expect(who().getByText('Added by Priya Shah.')).toBeInTheDocument();
    expect(who().queryByText(/Last changed by/)).not.toBeInTheDocument();
  });

  it('says the sample data added it', () => {
    renderHarbor(BARE);
    expect(who().getByText('Added with the sample data.')).toBeInTheDocument();
  });
});
