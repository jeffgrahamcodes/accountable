import type { QueryKey } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DealDetail, StageKey, TimelineEntry } from '../api/types';
import { contact, deal, organization, renderWithData, stubFetch } from '../test/render';
import { DealPage } from './DealPage';

const ANNUAL: DealDetail = {
  ...deal(5, 'Harbor Point: annual subscription', 1, {
    organization_name: 'Harbor Point Logistics',
    contact_id: 10,
    contact_name: 'Dana Ruiz',
    stage: 'proposal',
    value: 48_500,
    probability: 50,
    expected_revenue: 24_250,
    close_date: '2026-12-18',
  }),
  activity_count: 1,
  stage_change_count: 2,
  added_by: 'Priya Shah',
  changed_by: null,
};

const TIMELINE: TimelineEntry[] = [
  {
    key: 'activity-8',
    kind: 'activity',
    id: 8,
    at: '2026-12-02T15:00:00Z',
    type: 'call',
    description: 'Walked through the pricing',
    follow_up_date: null,
    done: false,
    follow_up_state: null,
    record: { kind: 'deal', id: 5, name: 'Harbor Point: annual subscription' },
    by: 'Priya Shah',
  },
];

const LISTS: [QueryKey, unknown][] = [
  [['organizations'], [organization(1, 'Harbor Point Logistics')]],
  [['contacts'], [contact(10, 'Dana Ruiz', 1)]],
];

function Address() {
  return <p>At {useLocation().pathname}</p>;
}

function renderPage(data: [QueryKey, unknown][]) {
  return renderWithData(
    <Routes>
      <Route path="/" element={<Navigate to="/deals/5" replace />} />
      <Route path="/deals/:id" element={<DealPage />} />
      <Route path="*" element={<Address />} />
    </Routes>,
    data,
  );
}

function renderDeal(extra: Partial<DealDetail> = {}) {
  return renderPage([[['deals', 5], { ...ANNUAL, ...extra }], [['deals', 5, 'timeline'], TIMELINE], ...LISTS]);
}

const figure = (label: string) => screen.getByRole('group', { name: label });
const header = () => screen.getByRole('banner');

afterEach(() => vi.unstubAllGlobals());

describe('a deal page', () => {
  it('shows the name, organization and stage, with Edit and Delete', () => {
    renderDeal();
    expect(screen.getByRole('heading', { level: 1, name: 'Harbor Point: annual subscription' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Deals' })).toHaveAttribute('href', '/deals');
    expect(within(header()).getByRole('link', { name: 'Harbor Point Logistics' })).toHaveAttribute(
      'href',
      '/organizations/1',
    );
    expect(within(header()).getByText('Proposal')).toBeInTheDocument();
    expect(within(header()).queryByText('Late')).not.toBeInTheDocument();
    expect(within(header()).getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(within(header()).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('shows the value, probability, expected revenue and expected close date of an open deal', () => {
    renderDeal();
    expect(figure('Value')).toHaveTextContent('$48,500');
    expect(figure('Probability')).toHaveTextContent('50%');
    expect(figure('Expected revenue')).toHaveTextContent('$24,250');
    expect(figure('Expected close date')).toHaveTextContent('Dec 18, 2026');
  });

  it('marks a late deal Late in the header and beside its close date', () => {
    renderDeal({ close_date: '2026-11-20', late: true });
    expect(within(header()).getByText('Late')).toBeInTheDocument();
    expect(figure('Expected close date')).toHaveTextContent('Nov 20, 2026Late');
  });

  it.each<[StageKey, string]>([
    ['won', '$48,500'],
    ['lost', '$0'],
  ])('counts a %s deal as %s expected revenue, by its close date', (stage, expected) => {
    renderDeal({ stage, probability: stage === 'won' ? 100 : 0, expected_revenue: 0 });
    expect(figure('Expected revenue')).toHaveTextContent(expected);
    expect(figure('Close date')).toHaveTextContent('Dec 18, 2026');
    expect(screen.queryByRole('group', { name: 'Expected close date' })).not.toBeInTheDocument();
  });

  it('shows the six stages, marking the one it has reached', () => {
    renderDeal();
    const steps = within(screen.getByRole('list', { name: 'Stage' })).getAllByRole('listitem');
    expect(steps.map((s) => s.textContent)).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']);
    expect(steps[2]).toHaveAttribute('aria-current', 'step');
    expect(steps.filter((s) => s.hasAttribute('aria-current'))).toHaveLength(1);
  });

  it('links to the main contact and the organization', () => {
    renderDeal();
    expect(screen.getAllByRole('term').map((t) => t.textContent)).toEqual(['Main contact', 'Organization']);
    const [mainContact, organizationLink] = screen
      .getAllByRole('definition')
      .map((definition) => within(definition).getByRole('link'));
    expect(mainContact).toHaveTextContent('Dana Ruiz');
    expect(mainContact).toHaveAttribute('href', '/contacts/10');
    expect(organizationLink).toHaveTextContent('Harbor Point Logistics');
    expect(organizationLink).toHaveAttribute('href', '/organizations/1');
  });

  it('says when there is no main contact', () => {
    renderDeal({ contact_id: null, contact_name: null });
    const [mainContact] = screen.getAllByRole('definition');
    expect(mainContact).toHaveTextContent('No main contact');
    expect(within(mainContact).queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows its timeline, without linking entries back to itself', () => {
    renderDeal();
    const entries = within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toHaveTextContent('Walked through the pricing');
    expect(within(entries[0]).queryByRole('link')).not.toBeInTheDocument();
  });

  it('loads its timeline when it is not already loaded', async () => {
    const calls = stubFetch(() => TIMELINE);
    renderPage([[['deals', 5], ANNUAL], ...LISTS]);
    expect(screen.getByText('Loading the timeline')).toBeInTheDocument();
    expect(await screen.findByText('Walked through the pricing')).toBeInTheDocument();
    expect(calls).toEqual([{ method: 'GET', path: '/deals/5/timeline', body: undefined }]);
  });

  it('logs an activity on the deal', async () => {
    const calls = stubFetch();
    renderDeal();
    await userEvent.type(screen.getByLabelText(/Description/), 'Sent the order form');
    await userEvent.click(screen.getByRole('button', { name: 'Log activity' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      method: 'POST',
      path: '/activities',
      body: { deal_id: 5, description: 'Sent the order form' },
    });
  });

  it('edits the deal, and Cancel closes it without saving', async () => {
    const calls = stubFetch();
    renderDeal();
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit deal' });
    expect(within(dialog).getByLabelText(/Name/)).toHaveValue('Harbor Point: annual subscription');
    expect(within(dialog).getByRole('combobox', { name: /Main contact/ })).toHaveTextContent('Dana Ruiz');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('closes the delete dialog on Cancel, staying on the page', async () => {
    const calls = stubFetch();
    renderDeal();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete deal' });
    expect(dialog).toHaveTextContent('Its 1 activity and 2 stage changes will be deleted.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Harbor Point: annual subscription' })).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('goes back to the Deals table once it is deleted', async () => {
    const calls = stubFetch(() => ({}));
    renderDeal();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete deal' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('At /deals')).toBeInTheDocument();
    expect(calls).toEqual([{ method: 'DELETE', path: '/deals/5', body: undefined }]);
  });

  it('says so when the deal is not found', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ message: 'Deal not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    );
    renderPage([[['deals', 5, 'timeline'], []]]);
    expect(await screen.findByRole('heading', { name: 'Deal not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to deals' })).toHaveAttribute('href', '/deals');
  });
});

describe('who added and changed a deal', () => {
  const who = () => within(screen.getByRole('banner'));

  it('shows who added it and who last changed it, under the header', () => {
    renderDeal({ changed_by: 'Tom Becker' });
    expect(who().getByText('Added by Priya Shah. Last changed by Tom Becker.')).toBeInTheDocument();
  });

  it('shows who last changed it only once someone has', () => {
    renderDeal({ changed_by: null });
    expect(who().getByText('Added by Priya Shah.')).toBeInTheDocument();
    expect(who().queryByText(/Last changed by/)).not.toBeInTheDocument();
  });

  it('says the sample data added it', () => {
    renderDeal({ added_by: null, changed_by: null });
    expect(who().getByText('Added with the sample data.')).toBeInTheDocument();
  });
});
