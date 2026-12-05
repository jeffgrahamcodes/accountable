import type { QueryKey } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContactDetail, TimelineEntry } from '../api/types';
import { contact, deal, organization, renderWithData, SAMPLE_DATA_WHO, stubFetch } from '../test/render';
import { ContactPage } from './ContactPage';

const DANA: ContactDetail = {
  ...contact(10, 'Dana Ruiz', 1, {
    organization_name: 'Harbor Point Logistics',
    email: 'dana.ruiz@harborpoint.example',
    phone: '(617) 555-0142',
    status: 'customer',
    deal_count: 2,
    activity_count: 1,
  }),
  deals: [
    deal(5, 'Harbor Point: annual subscription', 1, { stage: 'proposal', value: 48_500, close_date: '2026-12-18' }),
    deal(7, 'Harbor Point: renewal', 1, { stage: 'negotiation', close_date: '2026-11-20', late: true }),
  ],
  added_by: 'Priya Shah',
  changed_by: null,
};

// No email, phone, organization, job title or deals.
const LENA: ContactDetail = {
  ...contact(10, 'Lena Martins', null, { job_title: null }),
  deals: [],
  ...SAMPLE_DATA_WHO,
};

const TIMELINE: TimelineEntry[] = [
  {
    key: 'activity-8',
    kind: 'activity',
    id: 8,
    at: '2026-12-02T15:00:00Z',
    type: 'email',
    description: 'Sent the renewal quote',
    follow_up_date: null,
    done: false,
    follow_up_state: null,
    record: { kind: 'contact', id: 10, name: 'Dana Ruiz' },
    by: 'Priya Shah',
  },
  {
    key: 'stage_change-3',
    kind: 'stage_change',
    id: 3,
    at: '2026-12-01T16:00:00Z',
    from_stage: 'new',
    to_stage: 'proposal',
    record: { kind: 'deal', id: 5, name: 'Harbor Point: annual subscription' },
    by: null,
  },
];

const LISTS: [QueryKey, unknown][] = [
  [['organizations'], [organization(1, 'Harbor Point Logistics')]],
  [['contacts'], [DANA]],
];

function Address() {
  return <p>At {useLocation().pathname}</p>;
}

function renderPage(data: [QueryKey, unknown][]) {
  return renderWithData(
    <Routes>
      <Route path="/" element={<Navigate to="/contacts/10" replace />} />
      <Route path="/contacts/:id" element={<ContactPage />} />
      <Route path="*" element={<Address />} />
    </Routes>,
    data,
  );
}

function renderContact(detail: ContactDetail = DANA) {
  return renderPage([[['contacts', 10], detail], [['contacts', 10, 'timeline'], TIMELINE], ...LISTS]);
}

/* The Details panel, as { term: what it shows }. */
function details() {
  const terms = screen.getAllByRole('term').map((t) => t.textContent);
  const definitions = screen.getAllByRole('definition').map((d) => d.textContent);
  return Object.fromEntries(terms.map((term, i) => [term, definitions[i]]));
}

afterEach(() => vi.unstubAllGlobals());

describe('a contact page', () => {
  it('shows the name, job title, organization and status, with Edit and Delete', () => {
    renderContact();
    expect(screen.getByRole('heading', { level: 1, name: 'Dana Ruiz' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Contacts' })).toHaveAttribute('href', '/contacts');
    const header = screen.getByRole('banner');
    expect(within(header).getByText('Operations Director')).toBeInTheDocument();
    expect(within(header).getByRole('link', { name: 'Harbor Point Logistics' })).toHaveAttribute(
      'href',
      '/organizations/1',
    );
    expect(within(header).getByText('Customer')).toBeInTheDocument();
    expect(within(header).getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(within(header).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('shows the email as a mailto link, the phone and the organization', () => {
    renderContact();
    expect(details()).toEqual({
      Email: 'dana.ruiz@harborpoint.example',
      Phone: '(617) 555-0142',
      Organization: 'Harbor Point Logistics',
      'Job title': 'Operations Director',
    });
    expect(screen.getByRole('link', { name: 'dana.ruiz@harborpoint.example' })).toHaveAttribute(
      'href',
      'mailto:dana.ruiz@harborpoint.example',
    );
  });

  it('shows the deals they are the main contact for, with late ones marked', () => {
    renderContact();
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent),
      ),
    ).toEqual([
      ['Harbor Point: annual subscription', 'Proposal', '$48,500', 'Dec 18'],
      ['Harbor Point: renewal', 'Negotiation', '$12,000', 'LateNov 20'],
    ]);
    expect(screen.getByRole('link', { name: 'Harbor Point: renewal' })).toHaveAttribute('href', '/deals/7');
  });

  it('says None for missing details, and when they are on no deal', () => {
    renderPage([
      [['contacts', 10], LENA],
      [['contacts', 10, 'timeline'], []],
    ]);
    expect(screen.getByRole('heading', { level: 1, name: 'Lena Martins' })).toBeInTheDocument();
    expect(details()).toEqual({ Email: 'None', Phone: 'None', Organization: 'No organization', 'Job title': 'None' });
    expect(screen.getByText('Not the main contact on any deal.')).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).queryByRole('link', { name: /Harbor/ })).not.toBeInTheDocument();
  });

  it('shows their timeline, linking only entries on their deals', () => {
    renderContact();
    const entries = within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem');
    expect(entries[0]).toHaveTextContent('Sent the renewal quote');
    expect(within(entries[0]).queryByRole('link')).not.toBeInTheDocument();
    expect(entries[1]).toHaveTextContent('Moved from New to Proposal');
    expect(within(entries[1]).getByRole('link', { name: 'Harbor Point: annual subscription' })).toHaveAttribute(
      'href',
      '/deals/5',
    );
  });

  it('logs an activity on the contact', async () => {
    const calls = stubFetch();
    renderContact();
    await userEvent.type(screen.getByLabelText(/Description/), 'Called about the renewal');
    await userEvent.click(screen.getByRole('button', { name: 'Log activity' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      method: 'POST',
      path: '/activities',
      body: { contact_id: 10, description: 'Called about the renewal' },
    });
  });

  it('adds a deal with their organization and them as main contact', async () => {
    stubFetch();
    renderContact();
    await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
    const dialog = screen.getByRole('dialog', { name: 'Add deal' });
    expect(within(dialog).getByRole('combobox', { name: /Organization/ })).toHaveTextContent('Harbor Point Logistics');
    expect(within(dialog).getByRole('combobox', { name: /Main contact/ })).toHaveTextContent('Dana Ruiz');
  });

  it('adds a deal with nothing filled in for a contact with no organization', async () => {
    stubFetch();
    renderPage([[['contacts', 10], LENA], [['contacts', 10, 'timeline'], []], ...LISTS]);
    await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
    const dialog = screen.getByRole('dialog', { name: 'Add deal' });
    expect(within(dialog).getByRole('combobox', { name: /Organization/ })).toHaveTextContent('Search organizations');
  });

  it('edits the contact', async () => {
    stubFetch();
    renderContact();
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit contact' });
    expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Dana Ruiz');
    expect(within(dialog).getByLabelText('Email')).toHaveValue('dana.ruiz@harborpoint.example');
  });

  it.each(['Edit', 'Add deal'])('closes the %s dialog on Cancel without saving', async (button) => {
    const calls = stubFetch();
    renderContact();
    await userEvent.click(screen.getByRole('button', { name: button }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('closes the delete dialog on Cancel, staying on the page', async () => {
    const calls = stubFetch();
    renderContact();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete contact' });
    expect(dialog).toHaveTextContent('Their 2 deals will be kept, with no main contact.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Dana Ruiz' })).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('goes back to the Contacts table once it is deleted', async () => {
    const calls = stubFetch(() => ({}));
    renderContact();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete contact' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('At /contacts')).toBeInTheDocument();
    expect(calls).toEqual([{ method: 'DELETE', path: '/contacts/10', body: undefined }]);
  });

  it('says so when the contact is not found', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ message: 'Contact not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    );
    renderPage([[['contacts', 10, 'timeline'], []]]);
    expect(await screen.findByRole('heading', { name: 'Contact not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to contacts' })).toHaveAttribute('href', '/contacts');
  });
});

describe('who added and changed a contact', () => {
  const who = () => within(screen.getByRole('banner'));

  it('shows who added it and who last changed it, under the header', () => {
    renderContact({ ...DANA, ...{ changed_by: 'Tom Becker' } });
    expect(who().getByText('Added by Priya Shah. Last changed by Tom Becker.')).toBeInTheDocument();
  });

  it('shows who last changed it only once someone has', () => {
    renderContact({ ...DANA, ...{ changed_by: null } });
    expect(who().getByText('Added by Priya Shah.')).toBeInTheDocument();
    expect(who().queryByText(/Last changed by/)).not.toBeInTheDocument();
  });

  it('says the sample data added it', () => {
    renderPage([[['contacts', 10], LENA], [['contacts', 10, 'timeline'], []], ...LISTS]);
    expect(who().getByText('Added with the sample data.')).toBeInTheDocument();
  });
});
