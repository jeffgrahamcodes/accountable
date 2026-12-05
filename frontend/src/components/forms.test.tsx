import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActivityEntry, Deal } from '../api/types';
import { contact, organization, renderWithData, stubFetch } from '../test/render';
import { ActivityForm } from './ActivityForm';
import { ContactForm } from './ContactForm';
import { DealForm } from './DealForm';
import { LogActivity } from './LogActivity';
import { OrganizationForm } from './OrganizationForm';

const ORGS = [
  organization(1, 'Harbor Point Logistics'),
  organization(2, 'Fernwood Dental', { industry: 'Healthcare' }),
];
const CONTACTS = [
  contact(10, 'Dana Ruiz', 1),
  contact(11, 'Priya Raman', 1),
  contact(12, 'Sam Kerr', 2),
  contact(13, 'Lena Martins', null),
];
const LISTS: [readonly unknown[], unknown][] = [
  [['organizations'], ORGS],
  [['contacts'], CONTACTS],
];

afterEach(() => vi.unstubAllGlobals());

const save = () => userEvent.click(screen.getByRole('button', { name: 'Save' }));

describe('required fields', () => {
  it('organization: Enter a name', async () => {
    const calls = stubFetch();
    renderWithData(<OrganizationForm onClose={vi.fn()} />, LISTS);
    await save();
    expect(await screen.findByText('Enter a name')).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('contact: Enter a name', async () => {
    const calls = stubFetch();
    renderWithData(<ContactForm onClose={vi.fn()} />, LISTS);
    await save();
    expect(await screen.findByText('Enter a name')).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('deal: name, organization, value and close date', async () => {
    const calls = stubFetch();
    renderWithData(<DealForm onClose={vi.fn()} />, LISTS);
    await save();
    expect(await screen.findByText('Enter a name')).toBeInTheDocument();
    expect(screen.getByText('Pick an organization')).toBeInTheDocument();
    expect(screen.getByText('Enter a value in US dollars, such as 48,500')).toBeInTheDocument();
    expect(screen.getByText('Enter a close date')).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('activity: Enter a description', async () => {
    const calls = stubFetch();
    const entry: ActivityEntry = {
      key: 'activity-5',
      kind: 'activity',
      id: 5,
      at: '2026-12-02T15:00:00Z',
      type: 'call',
      description: 'Discovery call',
      follow_up_date: null,
      done: false,
      follow_up_state: null,
      record: { kind: 'deal', id: 3, name: 'Harbor Point: annual subscription' },
      by: null,
    };
    renderWithData(<ActivityForm activity={entry} onClose={vi.fn()} />);
    await userEvent.clear(screen.getByLabelText(/Description/));
    await save();
    expect(await screen.findByText('Enter a description')).toBeInTheDocument();
    expect(calls).toEqual([]);
  });
});

describe('email and website checks', () => {
  it('refuses a bad email', async () => {
    const calls = stubFetch();
    renderWithData(<ContactForm onClose={vi.fn()} />, LISTS);
    await userEvent.type(screen.getByLabelText(/Name/), 'Dana Ruiz');
    await userEvent.type(screen.getByLabelText('Email'), 'dana@harbor');
    await save();
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('refuses a website that is not http or https, and adds https:// to one without a scheme', async () => {
    const calls = stubFetch();
    const onClose = vi.fn();
    renderWithData(<OrganizationForm onClose={onClose} />, LISTS);
    await userEvent.type(screen.getByLabelText(/Name/), 'Calder Freight');
    await userEvent.type(screen.getByLabelText('Website'), 'javascript:alert(1)');
    await save();
    expect(await screen.findByText('Enter a website starting with http:// or https://')).toBeInTheDocument();
    expect(calls).toEqual([]);

    await userEvent.clear(screen.getByLabelText('Website'));
    await userEvent.type(screen.getByLabelText('Website'), 'calderfreight.example');
    await save();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls[0]).toMatchObject({
      method: 'POST',
      path: '/organizations',
      body: { name: 'Calder Freight', website: 'https://calderfreight.example', industry: null, notes: null },
    });
  });
});

describe('the deal form', () => {
  async function fillRequired(user = userEvent.setup()) {
    await user.type(screen.getByLabelText(/Name/), 'Harbor Point: renewal');
    await user.click(screen.getByRole('combobox', { name: /Organization/ }));
    await user.click(await screen.findByRole('option', { name: /Harbor Point Logistics/ }));
    await user.type(screen.getByLabelText(/Expected close date/), '2027-01-15');
    return user;
  }

  it('refuses a value or probability out of range', async () => {
    const calls = stubFetch();
    renderWithData(<DealForm onClose={vi.fn()} />, LISTS);
    const user = await fillRequired();
    await user.type(screen.getByLabelText(/Value/), '10,000,001');
    await user.clear(screen.getByLabelText(/Probability/));
    await user.type(screen.getByLabelText(/Probability/), '101');
    await save();
    expect(await screen.findByText('Enter a value from $0 to $10,000,000')).toBeInTheDocument();
    expect(screen.getByText('Enter a probability from 0 to 100')).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it.each(['48500', '48,500', '$48,500'])('accepts %s as $48,500', async (typed) => {
    const calls = stubFetch();
    const onClose = vi.fn();
    renderWithData(<DealForm onClose={onClose} />, LISTS);
    const user = await fillRequired();
    await user.type(screen.getByLabelText(/Value/), typed);
    await save();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls[0].body).toMatchObject({ value: 48_500, organization_id: 1, stage: 'new', probability: 10 });
  });

  it.each(['48.5k', 'abc', '-5', '48,50'])('refuses %s', async (typed) => {
    const calls = stubFetch();
    renderWithData(<DealForm onClose={vi.fn()} />, LISTS);
    const user = await fillRequired();
    await user.type(screen.getByLabelText(/Value/), typed);
    await save();
    expect(await screen.findByText('Enter a value in US dollars, such as 48,500')).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it("shows no main contacts until an organization is picked, then only that organization's", async () => {
    stubFetch();
    const user = userEvent.setup();
    renderWithData(<DealForm onClose={vi.fn()} />, LISTS);
    await user.click(screen.getByRole('combobox', { name: /Main contact/ }));
    expect(await screen.findByText('Pick an organization first.')).toBeInTheDocument();
    expect(within(screen.getByRole('listbox')).queryAllByRole('option')).toEqual([]);
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('combobox', { name: /Organization/ }));
    await user.click(await screen.findByRole('option', { name: /Harbor Point Logistics/ }));
    await user.click(screen.getByRole('combobox', { name: /Main contact/ }));
    const options = within(await screen.findByRole('listbox')).getAllByRole('option');
    expect(options.map((o) => within(o).getAllByText(/./)[0].textContent)).toEqual(['Dana Ruiz', 'Priya Raman']);
  });

  it('fills in 100% and today when Won is picked', async () => {
    stubFetch();
    const user = userEvent.setup();
    renderWithData(<DealForm onClose={vi.fn()} />, LISTS);
    await user.selectOptions(screen.getByLabelText(/Stage/), 'won');
    expect(screen.getByLabelText(/Probability/)).toHaveValue('100');
    expect(screen.getByLabelText(/Probability/)).toBeDisabled();
    expect(screen.getByLabelText(/Close date/)).toHaveValue('2026-12-03');
    await user.selectOptions(screen.getByLabelText(/Stage/), 'proposal');
    expect(screen.getByLabelText(/Probability/)).toHaveValue('50');
    expect(screen.getByLabelText(/Probability/)).toBeEnabled();
  });

  it('fills in fields from context', () => {
    stubFetch();
    renderWithData(
      <DealForm defaults={{ organization_id: 1, contact_id: 11, stage: 'proposal' }} onClose={vi.fn()} />,
      LISTS,
    );
    expect(screen.getByRole('combobox', { name: /Organization/ })).toHaveTextContent('Harbor Point Logistics');
    expect(screen.getByRole('combobox', { name: /Main contact/ })).toHaveTextContent('Priya Raman');
    expect(screen.getByLabelText(/Stage/)).toHaveValue('proposal');
    expect(screen.getByLabelText(/Probability/)).toHaveValue('50');
  });

  it('clears a main contact who does not work at a newly picked organization', async () => {
    stubFetch();
    const user = userEvent.setup();
    renderWithData(<DealForm defaults={{ organization_id: 1, contact_id: 10 }} onClose={vi.fn()} />, LISTS);
    await user.click(screen.getByRole('combobox', { name: /Organization/ }));
    await user.click(await screen.findByRole('option', { name: /Fernwood Dental/ }));
    expect(screen.getByRole('combobox', { name: /Main contact/ })).toHaveTextContent('No main contact');
  });
});

describe('the contact form', () => {
  it('fills in the organization from context and defaults to Lead', () => {
    stubFetch();
    renderWithData(<ContactForm defaults={{ organization_id: 2 }} onClose={vi.fn()} />, LISTS);
    expect(screen.getByRole('combobox', { name: /Organization/ })).toHaveTextContent('Fernwood Dental');
    expect(screen.getByRole('radio', { name: 'Lead' })).toBeChecked();
  });
});

describe('a duplicate organization name', () => {
  it('is caught in any case before anything is sent', async () => {
    const calls = stubFetch();
    renderWithData(<OrganizationForm onClose={vi.fn()} />, LISTS);
    await userEvent.type(screen.getByLabelText(/Name/), 'harbor POINT logistics');
    await save();
    expect(
      await screen.findByText('An organization called Harbor Point Logistics already exists.'),
    ).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it("isn't an organization's own name", async () => {
    const calls = stubFetch();
    const onClose = vi.fn();
    renderWithData(<OrganizationForm organization={ORGS[0]} onClose={onClose} />, LISTS);
    await userEvent.clear(screen.getByLabelText(/Name/));
    await userEvent.type(screen.getByLabelText(/Name/), 'HARBOR Point Logistics');
    await save();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls[0]).toMatchObject({ method: 'PATCH', path: '/organizations/1' });
  });
});

describe('a main contact who has since moved organization', () => {
  const deal: Deal = {
    id: 5,
    name: 'Harbor Point: annual subscription',
    organization_id: 1,
    organization_name: 'Harbor Point Logistics',
    contact_id: 13,
    contact_name: 'Lena Martins',
    stage: 'proposal',
    value: 48_500,
    probability: 50,
    close_date: '2026-12-18',
    position: 0,
    expected_revenue: 24_250,
    late: false,
  };

  it("stays when the deal's own organization is picked again", async () => {
    const calls = stubFetch();
    const user = userEvent.setup();
    renderWithData(<DealForm deal={deal} onClose={vi.fn()} />, LISTS);
    await user.click(screen.getByRole('combobox', { name: /Organization/ }));
    await user.click(await screen.findByRole('option', { name: /Harbor Point Logistics/ }));
    expect(screen.getByRole('combobox', { name: /Main contact/ })).toHaveTextContent('Lena Martins');
    await save();
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toMatchObject({ organization_id: 1, contact_id: 13 });
  });

  it('is cleared when the deal moves to another organization', async () => {
    stubFetch();
    const user = userEvent.setup();
    renderWithData(<DealForm deal={deal} onClose={vi.fn()} />, LISTS);
    await user.click(screen.getByRole('combobox', { name: /Organization/ }));
    await user.click(await screen.findByRole('option', { name: /Fernwood Dental/ }));
    expect(screen.getByRole('combobox', { name: /Main contact/ })).toHaveTextContent('No main contact');
  });
});

describe('Log activity', () => {
  afterEach(() => vi.useRealTimers());

  it('logs at the moment Log activity is pressed, not when the page opened', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 3, 9, 0, 0));
    const calls = stubFetch();
    renderWithData(<LogActivity on={{ contact_id: 10 }} />);
    vi.setSystemTime(new Date(2026, 11, 3, 9, 40, 12));
    await userEvent.type(screen.getByLabelText(/Description/), 'Discovery call');
    await userEvent.click(screen.getByRole('button', { name: 'Log activity' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toMatchObject({
      contact_id: 10,
      description: 'Discovery call',
      occurred_at: new Date(2026, 11, 3, 9, 40, 12).toISOString(),
    });
  });

  it('keeps a date and time the person chose', async () => {
    const calls = stubFetch();
    renderWithData(<LogActivity on={{ deal_id: 3 }} />);
    fireEvent.change(screen.getByLabelText(/Date and time/), { target: { value: '2026-12-02T16:15' } });
    await userEvent.type(screen.getByLabelText(/Description/), 'Pricing call');
    await userEvent.click(screen.getByRole('button', { name: 'Log activity' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toMatchObject({ deal_id: 3, occurred_at: new Date(2026, 11, 2, 16, 15).toISOString() });
  });
});
