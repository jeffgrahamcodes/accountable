import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Dashboard as DashboardData, FollowUp } from '../api/types';
import { activity, META, renderWithData, stubFetch } from '../test/render';
import { Dashboard } from './Dashboard';

const followUp = (id: number, description: string, date: string): FollowUp => ({
  id,
  type: 'call',
  description,
  follow_up_date: date,
  record: { kind: 'deal', id: 5, name: 'Harbor Point: annual subscription' },
});

const months = (current: number): DashboardData['months'] =>
  Array.from({ length: 12 }, (_, i) => ({
    month: `2026-${String(i + 1).padStart(2, '0')}`,
    current: i === 11,
    revenue: i === 11 ? current : 40_000 + i * 1_000,
    won: 2,
    lost: 1,
  }));

const DASHBOARD: DashboardData = {
  today: '2026-12-03',
  summary: { overdue: 2, due: 3 },
  open_pipeline: { value: 482_000, count: 23 },
  expected_revenue: 196_400,
  won_this_month: { value: 18_500, count: 1 },
  win_rate: { won: 18, closed: 47, percent: 38 },
  months: months(18_500),
  funnel: [
    { stage: 'new', count: 40, value: 900_000 },
    { stage: 'qualified', count: 30, value: 700_000 },
    { stage: 'proposal', count: 20, value: 500_000 },
    { stage: 'negotiation', count: 10, value: 250_000 },
    { stage: 'won', count: 18, value: 410_000 },
  ],
  open_by_stage: [
    { stage: 'new', count: 8, value: 96_000, expected: 9_600 },
    { stage: 'qualified', count: 6, value: 150_000, expected: 37_500 },
    { stage: 'proposal', count: 5, value: 210_000, expected: 105_000 },
    { stage: 'negotiation', count: 4, value: 26_000, expected: 44_300 },
  ],
  follow_ups: {
    overdue: [
      followUp(1, 'Send revised pricing', '2026-11-20'),
      followUp(2, 'Check in after budget meeting', '2026-11-23'),
    ],
    today: [followUp(3, 'Send the kickoff agenda', '2026-12-03')],
    next: [followUp(4, 'Confirm the seat count', '2026-12-07'), followUp(5, 'Check on legal review', '2026-12-10')],
  },
  recent: [
    {
      key: 'stage-9',
      kind: 'stage_change',
      id: 9,
      at: new Date(2026, 11, 3, 9, 0).toISOString(),
      from_stage: 'proposal',
      to_stage: 'negotiation',
      record: { kind: 'deal', id: 5, name: 'Harbor Point: annual subscription' },
      by: null,
    },
  ],
};

/* jsdom does no layout, so every element is 0px wide and Recharts would draw
   nothing. Give elements the width a browser would. */
beforeEach(() => {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(720);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const figure = (label: string) => screen.getByRole('group', { name: label });
const panel = (title: string) => screen.getByRole('region', { name: title });

describe('Dashboard', () => {
  it('shows only the title and Add deal while the figures load', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    );
    renderWithData(<Dashboard />);
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add deal' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Key figures' })).not.toBeInTheDocument();
  });

  it("opens with the summary line: today's date and the follow-ups overdue and due", () => {
    renderWithData(<Dashboard />, [[['dashboard'], DASHBOARD]]);
    expect(screen.getByText('Thursday, December 3. 2 follow-ups overdue, 3 due this week.')).toBeInTheDocument();
  });

  it('shows the four figures', () => {
    renderWithData(<Dashboard />, [[['dashboard'], DASHBOARD]]);
    expect(within(screen.getByRole('region', { name: 'Key figures' })).getAllByRole('group')).toHaveLength(4);
    expect(figure('Open pipeline')).toHaveTextContent('Open pipeline$482,00023 open deals');
    expect(figure('Expected revenue')).toHaveTextContent('Expected revenue$196,400Value times probability');
    expect(figure('Won this month')).toHaveTextContent('Won this month$18,5001 deal');
    expect(figure('Win rate')).toHaveTextContent('Win rate38%18 of 47 closed, last 12 months');
  });

  it('shows a win rate of 0% when no deals closed in the last 12 months', () => {
    renderWithData(<Dashboard />, [[['dashboard'], { ...DASHBOARD, win_rate: { won: 0, closed: 0, percent: null } }]]);
    expect(figure('Win rate')).toHaveTextContent('Win rate0%No deals closed in the last 12 months');
  });

  it('gives every chart and list a title that says what it shows', () => {
    renderWithData(<Dashboard />, [[['dashboard'], DASHBOARD]]);
    expect(within(panel('Revenue won, last 12 months')).getByText('December so far is dashed')).toBeInTheDocument();
    expect(within(panel('Revenue won, last 12 months')).getByRole('application').textContent).toContain(
      '$18,500 so far',
    );
    expect(within(panel('Follow-ups')).getByText('2 overdue, 3 due')).toBeInTheDocument();
    expect(within(panel('Deals won and lost, last 12 months')).getByText('Lost')).toBeInTheDocument();
    expect(within(panel('Value reaching each stage')).getByTitle('Won: $410,000, 18 deals')).toBeInTheDocument();
    expect(within(panel('Open pipeline by stage')).getByRole('table')).toBeInTheDocument();
    expect(within(panel('Recent activity')).getByRole('listitem')).toHaveTextContent(
      'Moved from Proposal to Negotiation',
    );
  });

  it('opens the board from the pipeline panel', () => {
    renderWithData(<Dashboard />, [[['dashboard'], DASHBOARD]]);
    const links = within(panel('Open pipeline by stage')).getAllByRole('link', { name: 'Open the board' });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute('href', '/pipeline');
  });

  it('takes a follow-up marked done off the list, saves it, and shows the new counts', async () => {
    const after: DashboardData = {
      ...DASHBOARD,
      summary: { overdue: 2, due: 2 },
      follow_ups: { ...DASHBOARD.follow_ups, today: [] },
    };
    const calls = stubFetch((path) => {
      if (path === '/dashboard') return after;
      if (path === '/meta') return META;
      return activity(3, 'Send the kickoff agenda', { type: 'call', done: true });
    });
    renderWithData(<Dashboard />, [[['dashboard'], DASHBOARD]]);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Mark done: Send the kickoff agenda' }));
    await waitFor(() => expect(screen.queryByText('Send the kickoff agenda')).not.toBeInTheDocument());
    expect(calls).toContainEqual({ method: 'PATCH', path: '/activities/3', body: { done: true } });
    expect(await within(panel('Follow-ups')).findByText('2 overdue, 2 due')).toBeInTheDocument();
  });

  it('opens Add deal, and closes it on Cancel', async () => {
    renderWithData(<Dashboard />, [
      [['dashboard'], DASHBOARD],
      [['organizations'], []],
      [['contacts'], []],
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
    expect(screen.getByRole('dialog', { name: 'Add deal' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
