import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TimelineEntry } from '../api/types';
import { renderWithData } from '../test/render';
import { RecentActivity } from './RecentActivity';

/* Times in local time, so they read the same in any time zone. Today is Dec 3, 2026. */
const at = (month: number, day: number, hour: number, minute = 0) =>
  new Date(2026, month - 1, day, hour, minute).toISOString();

const ENTRIES: TimelineEntry[] = [
  {
    key: 'activity-7',
    kind: 'activity',
    id: 7,
    at: at(12, 3, 10, 30),
    type: 'call',
    description: 'Walked through the renewal terms',
    follow_up_date: null,
    done: false,
    follow_up_state: null,
    record: { kind: 'deal', id: 5, name: 'Harbor Point: annual subscription' },
    by: 'Priya Shah',
  },
  {
    key: 'stage-3',
    kind: 'stage_change',
    id: 3,
    at: at(12, 2, 16, 15),
    from_stage: 'proposal',
    to_stage: 'negotiation',
    record: { kind: 'deal', id: 5, name: 'Harbor Point: annual subscription' },
    by: 'Tom Becker',
  },
  {
    key: 'activity-6',
    kind: 'activity',
    id: 6,
    at: at(11, 28, 14),
    type: 'email',
    description: 'Sent the onboarding checklist',
    follow_up_date: null,
    done: false,
    follow_up_state: null,
    record: { kind: 'contact', id: 10, name: 'Dana Ruiz' },
    by: null,
  },
];

describe('RecentActivity', () => {
  it('lists the entries in the order given, each with its kind, its record as a link, its time and who', () => {
    renderWithData(<RecentActivity entries={ENTRIES} />);
    const items = within(screen.getByRole('list', { name: 'Recent activity' })).getAllByRole('listitem');
    expect(items).toHaveLength(3);

    expect(items[0]).toHaveTextContent('Walked through the renewal terms');
    expect(items[0]).toHaveTextContent('Call on Harbor Point: annual subscription');
    expect(within(items[0]).getByRole('link')).toHaveAttribute('href', '/deals/5');
    expect(items[0]).toHaveTextContent('Today, 10:30 AM · Priya Shah');

    expect(items[1]).toHaveTextContent('Moved from Proposal to Negotiation');
    expect(items[1]).toHaveTextContent('Stage change on Harbor Point: annual subscription');
    expect(items[1]).toHaveTextContent('Yesterday, 4:15 PM · Tom Becker');

    expect(items[2]).toHaveTextContent('Sent the onboarding checklist');
    expect(items[2]).toHaveTextContent('Email with Dana Ruiz');
    expect(within(items[2]).getByRole('link', { name: 'Dana Ruiz' })).toHaveAttribute('href', '/contacts/10');
    // The sample data shows no name.
    expect(items[2]).toHaveTextContent(/Nov 28, 2:00 PM$/);
    expect(items[2]).not.toHaveTextContent('·');
  });

  it('says so when there is no activity yet', () => {
    renderWithData(<RecentActivity entries={[]} />);
    expect(screen.getByText('No activity yet. Log a call, email or note to start the timeline.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});
