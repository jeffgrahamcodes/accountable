import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Dashboard, FollowUp } from '../api/types';
import { renderWithData } from '../test/render';
import { FollowUps } from './FollowUps';

const item = (id: number, description: string, date: string, kind: 'deal' | 'contact' = 'deal'): FollowUp => ({
  id,
  type: 'call',
  description,
  follow_up_date: date,
  record: { kind, id: id * 10, name: kind === 'deal' ? 'Harbor Point: annual subscription' : 'Dana Ruiz' },
});

const groups: Dashboard['follow_ups'] = {
  overdue: [
    item(1, 'Send revised pricing', '2026-11-20'),
    item(2, 'Check in after budget meeting', '2026-11-23', 'contact'),
  ],
  today: [item(3, 'Send the kickoff agenda', '2026-12-03')],
  next: [item(4, 'Confirm the seat count', '2026-12-07'), item(5, 'Check on legal review', '2026-12-10')],
};

describe('FollowUps', () => {
  it('shows Overdue, Today and Next 7 days in that order, oldest first, with their counts', () => {
    renderWithData(<FollowUps groups={groups} onDone={vi.fn()} />);
    const sections = screen.getAllByRole('region');
    expect(sections.map((s) => s.getAttribute('aria-label'))).toEqual(['Overdue', 'Today', 'Next 7 days']);
    expect(within(sections[0]).getByRole('heading')).toHaveTextContent('Overdue 2');
    expect(
      within(sections[0])
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      expect.stringContaining('Send revised pricing'),
      expect.stringContaining('Check in after budget meeting'),
    ]);
    expect(within(sections[0]).getByText('Nov 20')).toBeInTheDocument();
    expect(within(sections[1]).getByRole('listitem')).toHaveTextContent(/Send the kickoff agenda.*Today$/);
    expect(within(sections[2]).getByText('Dec 10')).toBeInTheDocument();
    expect(within(sections[0]).getByRole('link', { name: 'Dana Ruiz' })).toHaveAttribute('href', '/contacts/20');
  });

  it('leaves out an empty group', () => {
    renderWithData(<FollowUps groups={{ ...groups, today: [] }} onDone={vi.fn()} />);
    expect(screen.getAllByRole('region').map((s) => s.getAttribute('aria-label'))).toEqual(['Overdue', 'Next 7 days']);
  });

  it('says so when there are none', () => {
    renderWithData(<FollowUps groups={{ overdue: [], today: [], next: [] }} onDone={vi.fn()} />);
    expect(screen.getByText('No follow-ups due in the next 7 days.')).toBeInTheDocument();
  });

  it('marks one done from its checkbox', async () => {
    const onDone = vi.fn();
    renderWithData(<FollowUps groups={groups} onDone={onDone} />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mark done: Send the kickoff agenda' }));
    expect(onDone).toHaveBeenCalledWith(groups.today[0]);
  });
});
