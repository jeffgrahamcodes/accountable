import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SearchResults } from '../api/search';
import { renderWithData } from '../test/render';
import { SearchBox } from './SearchBox';

const NONE: SearchResults = { organizations: [], contacts: [], deals: [] };

const HARBOR: SearchResults = {
  organizations: [{ id: 1, name: 'Harbor Point Logistics', industry: 'Logistics' }],
  contacts: [{ id: 7, name: 'Dana Harbor', organization_name: 'Fernwood Dental', status: 'qualified' }],
  deals: [
    {
      id: 3,
      name: 'Harbor Point: annual subscription',
      organization_name: 'Harbor Point Logistics',
      stage: 'proposal',
    },
  ],
};

const HAR: SearchResults = { ...NONE, organizations: [{ id: 2, name: 'Hartley Mills', industry: 'Manufacturing' }] };

/* The backend's search, answering each text from `answers`, or holding the
   texts in `held` until the test answers them. */
function stubSearch(answers: Record<string, SearchResults>, held: string[] = []) {
  const asked: string[] = [];
  const waiting = new Map<string, () => void>();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const text = new URL(String(input), 'http://localhost').searchParams.get('q') ?? '';
      asked.push(text);
      const reply = () => new Response(JSON.stringify(answers[text] ?? NONE), { status: 200 });
      if (!held.includes(text)) return reply();
      return new Promise<Response>((resolve) => waiting.set(text, () => resolve(reply())));
    }),
  );
  return { asked, answer: (text: string) => waiting.get(text)?.() };
}

function Location() {
  return <output aria-label="Address">{useLocation().pathname}</output>;
}

function renderBox() {
  renderWithData(
    <>
      <SearchBox />
      <Location />
    </>,
  );
  return screen.getByRole('combobox', { name: 'Search organizations, contacts and deals' });
}

const option = (name: RegExp) => screen.getByRole('option', { name });
const address = () => screen.getByRole('status', { name: 'Address' });

afterEach(() => vi.unstubAllGlobals());

describe('the top bar search', () => {
  it('asks nothing and shows nothing under two characters', async () => {
    const { asked } = stubSearch({ h: HARBOR });
    const box = renderBox();
    expect(box).toHaveAttribute('placeholder', 'Search organizations, contacts and deals');
    await userEvent.type(box, ' h ');
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
    expect(asked).toEqual([]);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('shows the three groups, each result with its details', async () => {
    const { asked } = stubSearch({ harbor: HARBOR });
    await userEvent.type(renderBox(), 'harbor');
    const list = await screen.findByRole('listbox');
    expect(asked).toEqual(['harbor']);
    expect(within(list).getByText('Organizations')).toBeInTheDocument();
    expect(within(list).getByText('Contacts')).toBeInTheDocument();
    expect(within(list).getByText('Deals')).toBeInTheDocument();
    expect(option(/^Harbor Point Logistics/)).toHaveTextContent('Logistics');
    expect(option(/^Dana Harbor/)).toHaveTextContent('Fernwood Dental');
    expect(option(/^Dana Harbor/)).toHaveTextContent('Qualified');
    expect(option(/^Harbor Point: annual subscription/)).toHaveTextContent('Harbor Point Logistics');
    expect(option(/^Harbor Point: annual subscription/)).toHaveTextContent('Proposal');
  });

  it('leaves out a group without matches, and says when nothing matches', async () => {
    stubSearch({ hart: HAR });
    const box = renderBox();
    await userEvent.type(box, 'hart');
    await screen.findByRole('option', { name: /^Hartley Mills/ });
    expect(screen.queryByText('Contacts')).not.toBeInTheDocument();
    expect(screen.queryByText('Deals')).not.toBeInTheDocument();

    await userEvent.clear(box);
    await userEvent.type(box, 'zzz');
    expect(await screen.findByText('No organizations, contacts or deals match "zzz".')).toBeInTheDocument();
  });

  it('opens a record by click, and clears the box', async () => {
    stubSearch({ harbor: HARBOR });
    const box = renderBox();
    await userEvent.type(box, 'harbor');
    await userEvent.click(await screen.findByRole('option', { name: /^Dana Harbor/ }));
    expect(address()).toHaveTextContent('/contacts/7');
    expect(box).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('starts on the first result, moves with Up and Down, and opens the highlighted one with Enter', async () => {
    stubSearch({ harbor: HARBOR });
    const box = renderBox();
    await userEvent.type(box, 'harbor');
    expect(await screen.findByRole('option', { name: /^Harbor Point Logistics/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(option(/^Harbor Point: annual subscription/)).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{ArrowUp}');
    expect(option(/^Dana Harbor/)).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Enter}');
    expect(address()).toHaveTextContent('/contacts/7');
    expect(box).toHaveValue('');
  });

  it("doesn't show the last search's results for a new one", async () => {
    const search = stubSearch({ harbor: HARBOR, hart: HAR }, ['hart']);
    const box = renderBox();
    await userEvent.type(box, 'harbor');
    await userEvent.click(await screen.findByRole('option', { name: /^Dana Harbor/ }));
    await userEvent.type(box, 'hart');
    await waitFor(() => expect(search.asked).toEqual(['harbor', 'hart']));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await act(async () => search.answer('hart'));
    expect(await screen.findByRole('option', { name: /^Hartley Mills/ })).toBeInTheDocument();
  });

  it('closes the results on Escape, and clears the box on a second Escape', async () => {
    stubSearch({ harbor: HARBOR });
    const box = renderBox();
    await userEvent.type(box, 'harbor');
    await screen.findByRole('listbox');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(box).toHaveValue('harbor');
    await userEvent.keyboard('{Escape}');
    expect(box).toHaveValue('');
    expect(address()).toHaveTextContent('/');
  });

  it('keeps the last results while the next load, and never lets an older reply replace a newer one', async () => {
    const search = stubSearch({ ha: HARBOR, har: HAR }, ['ha', 'hart']);
    const box = renderBox();
    await userEvent.type(box, 'ha');
    await waitFor(() => expect(search.asked).toEqual(['ha']));
    await userEvent.type(box, 'r');
    await screen.findByRole('option', { name: /^Hartley Mills/ });

    await act(async () => search.answer('ha'));
    expect(option(/^Hartley Mills/)).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /^Harbor Point Logistics/ })).not.toBeInTheDocument();

    await userEvent.type(box, 't');
    await waitFor(() => expect(search.asked).toEqual(['ha', 'har', 'hart']));
    expect(option(/^Hartley Mills/)).toBeInTheDocument();
  });
});
