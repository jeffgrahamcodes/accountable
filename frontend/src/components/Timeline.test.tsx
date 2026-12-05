import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActivityEntry, StageEntry } from '../api/types';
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
  by: null,
};

/* Local times, so the dates read the same in any time zone. Today is Dec 3, 2026. */
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).toISOString();

const call: ActivityEntry = {
  key: 'activity-7',
  kind: 'activity',
  id: 7,
  at: at(2, 10),
  type: 'call',
  description: 'Walked through the renewal terms',
  follow_up_date: null,
  done: false,
  follow_up_state: null,
  record: { kind: 'deal', id: 5, name: 'Harbor Point: annual subscription' },
  by: 'Priya Shah',
};

const email: ActivityEntry = {
  ...call,
  key: 'activity-8',
  id: 8,
  at: at(1, 9),
  type: 'email',
  description: 'Sent the onboarding checklist',
  record: { kind: 'contact', id: 10, name: 'Dana Ruiz' },
  by: 'jo@accountable.example',
};

const moved: StageEntry = {
  key: 'stage-3',
  kind: 'stage_change',
  id: 3,
  at: at(1, 16),
  from_stage: 'proposal',
  to_stage: 'negotiation',
  record: { kind: 'deal', id: 5, name: 'Harbor Point: annual subscription' },
  by: 'Tom Becker',
};

const entry = (description: string) =>
  within(screen.getByRole('list', { name: 'Timeline' }))
    .getAllByRole('listitem')
    .find((item) => item.textContent?.includes(description));

describe('a timeline', () => {
  it('says it is loading until the entries arrive', () => {
    renderWithData(<Timeline entries={undefined} self={{ kind: 'deal', id: 5 }} />);
    expect(screen.getByText('Loading the timeline')).toBeInTheDocument();
  });

  it('says so when there are no entries', () => {
    renderWithData(<Timeline entries={[]} self={{ kind: 'deal', id: 5 }} />);
    expect(screen.getByText('No activity yet. Log a call, email or note to start the timeline.')).toBeInTheDocument();
  });

  it("shows each entry's text, kind and time, newest first as given, with who logged it or moved the deal", () => {
    renderWithData(<Timeline entries={[call, moved]} self={{ kind: 'deal', id: 5 }} />);
    const items = within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Walked through the renewal termsCallYesterday, 10:00 AM · Priya Shah');
    expect(items[1]).toHaveTextContent('Moved from Proposal to NegotiationStage changeDec 1, 4:00 PM · Tom Becker');
  });

  it('shows the email of someone with no name, and no name for the sample data', () => {
    renderWithData(<Timeline entries={[email, { ...call, by: null }]} self={{ kind: 'contact', id: 10 }} />);
    expect(entry('Sent the onboarding')).toHaveTextContent(/Dec 1, 9:00 AM · jo@accountable\.example$/);
    expect(entry('Walked through')).toHaveTextContent(/Yesterday, 10:00 AM$/);
    expect(entry('Walked through')).not.toHaveTextContent('·');
  });

  it('offers no Edit or Delete on a stage change', () => {
    renderWithData(<Timeline entries={[call, moved]} self={{ kind: 'deal', id: 5 }} />);
    expect(within(entry('Moved from')!).queryByRole('button')).not.toBeInTheDocument();
    expect(within(entry('Walked through')!).getAllByRole('button')).toHaveLength(2);
  });

  it("links each rolled-up entry to the record it's on", () => {
    renderWithData(<Timeline entries={[call, moved, email]} self={{ kind: 'organization', id: 1 }} />);
    expect(entry('Walked through')).toHaveTextContent('Call on Harbor Point: annual subscription');
    expect(entry('Moved from')).toHaveTextContent('Stage change on Harbor Point: annual subscription');
    expect(entry('Sent the onboarding')).toHaveTextContent('Email with Dana Ruiz');
    expect(within(entry('Sent the onboarding')!).getByRole('link', { name: 'Dana Ruiz' })).toHaveAttribute(
      'href',
      '/contacts/10',
    );
    expect(
      within(entry('Walked through')!).getByRole('link', { name: 'Harbor Point: annual subscription' }),
    ).toHaveAttribute('href', '/deals/5');
  });

  it("doesn't link entries on the record whose page it is", () => {
    renderWithData(<Timeline entries={[call, moved, email]} self={{ kind: 'deal', id: 5 }} />);
    expect(within(entry('Walked through')!).queryByRole('link')).not.toBeInTheDocument();
    expect(within(entry('Moved from')!).queryByRole('link')).not.toBeInTheDocument();
    expect(within(entry('Sent the onboarding')!).getByRole('link', { name: 'Dana Ruiz' })).toBeInTheDocument();
  });

  it('edits an activity in a dialog, and closes it on Cancel', async () => {
    renderWithData(<Timeline entries={[call]} self={{ kind: 'deal', id: 5 }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit call: Walked through the renewal terms' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit call' });
    expect(within(dialog).getByLabelText(/Description/)).toHaveValue('Walked through the renewal terms');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks before deleting an activity, and closes on Cancel', async () => {
    renderWithData(<Timeline entries={[call]} self={{ kind: 'deal', id: 5 }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Delete call: Walked through the renewal terms' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Delete this call from Dec 2?');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});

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

  it('shows as overdue the moment a follow-up whose date has passed is unticked', async () => {
    heldFetch();
    renderWithData(
      <Timeline
        entries={[{ ...followUp, follow_up_date: '2026-11-25', done: true, follow_up_state: 'done' }]}
        self={{ kind: 'contact', id: 10 }}
      />,
    );
    expect(screen.getByText('Done')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mark not done: Send the security review' }));
    expect(screen.getByText('Overdue')).toBeInTheDocument();
  });

  it('shows with no mark the moment a follow-up more than 7 days off is unticked', async () => {
    heldFetch();
    renderWithData(
      <Timeline
        entries={[{ ...followUp, follow_up_date: '2026-12-20', done: true, follow_up_state: 'done' }]}
        self={{ kind: 'contact', id: 10 }}
      />,
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mark not done: Send the security review' }));
    expect(screen.getByRole('checkbox', { name: 'Mark done: Send the security review' })).not.toBeChecked();
    expect(entry('Follow up')).not.toHaveTextContent(/Overdue|Due|Done/);
  });

  it('shows its date with no mark when it is more than 7 days off', () => {
    renderWithData(
      <Timeline
        entries={[{ ...followUp, follow_up_date: '2026-12-20', follow_up_state: 'later' }]}
        self={{ kind: 'contact', id: 10 }}
      />,
    );
    expect(entry('Follow up')).toHaveTextContent('Follow up Dec 20');
    expect(entry('Follow up')).not.toHaveTextContent(/Overdue|Due|Done/);
    expect(screen.getByRole('checkbox', { name: 'Mark done: Send the security review' })).not.toBeChecked();
  });

  it('has no follow-up line or checkbox when there is no follow-up date', () => {
    renderWithData(<Timeline entries={[call]} self={{ kind: 'deal', id: 5 }} />);
    expect(screen.queryByText(/Follow up/)).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});
