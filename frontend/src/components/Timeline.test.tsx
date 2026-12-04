import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActivityEntry } from '../api/types';
import { renderWithData } from '../test/render';
import { Timeline } from './Timeline';

afterEach(() => vi.unstubAllGlobals());

const followUp: ActivityEntry = {
  key: 'activity-5',
  kind: 'activity',
  id: 5,
  at: '2026-12-01T15:00:00Z',
  type: 'call',
  description: 'Send the security review',
  follow_up_date: '2026-12-01',
  done: false,
  follow_up_state: 'overdue',
  record: { kind: 'contact', id: 10, name: 'Dana Ruiz' },
};

/* A fetch whose reply the test sends when it's ready. */
function heldFetch() {
  let reply: (status: number, body: unknown) => void = () => {};
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          reply = (status, body) =>
            resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
        }),
    ),
  );
  return (status: number, body: unknown) => reply(status, body);
}

describe('a follow-up in a timeline', () => {
  it('shows as done the moment it is ticked, and goes back if the save fails', async () => {
    const reply = heldFetch();
    renderWithData(<Timeline entries={[followUp]} self={{ kind: 'contact', id: 10 }} />);
    expect(screen.getByText('Overdue')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('checkbox', { name: 'Mark done: Send the security review' }));
    expect(screen.getByRole('checkbox', { name: 'Mark not done: Send the security review' })).toBeChecked();
    expect(screen.getByText('Done')).toBeInTheDocument();

    reply(409, { message: 'That activity has changed.' });
    expect(await screen.findByRole('checkbox', { name: 'Mark done: Send the security review' })).not.toBeChecked();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
  });

  it('shows as a follow-up again the moment it is unticked', async () => {
    heldFetch();
    renderWithData(
      <Timeline
        entries={[{ ...followUp, follow_up_date: '2026-12-08', done: true, follow_up_state: 'done' }]}
        self={{ kind: 'contact', id: 10 }}
      />,
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mark not done: Send the security review' }));
    expect(screen.getByRole('checkbox', { name: 'Mark done: Send the security review' })).not.toBeChecked();
    expect(screen.getByText('Due')).toBeInTheDocument();
  });
});
