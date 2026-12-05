import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useParams } from 'react-router';
import { Toaster } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pipeline as PipelineData } from '../api/types';
import { STAGE_KEYS } from '../api/types';
import { Pipeline } from '../pages/Pipeline';
import { deal, META, renderWithData } from '../test/render';

const harbor = deal(1, 'Harbor Point: annual subscription', 1, {
  organization_name: 'Harbor Point Logistics',
  contact_name: 'Dana Ruiz',
});
const fernwood = deal(2, 'Fernwood: pilot', 2, {
  organization_name: 'Fernwood Dental',
  value: 8_000,
  close_date: '2026-11-20',
  late: true,
});
const calder = deal(3, 'Calder: fleet tracking', 3, {
  organization_name: 'Calder Freight',
  stage: 'qualified',
  value: 20_000,
  probability: 25,
});
const ridgeline = deal(4, 'Ridgeline: renewal', 4, {
  organization_name: 'Ridgeline Outfitters',
  stage: 'negotiation',
  value: 40_000,
  probability: 75,
});
const northwind = deal(5, 'Northwind: onboarding', 5, {
  organization_name: 'Northwind Clinics',
  stage: 'won',
  value: 30_000,
  probability: 100,
  close_date: '2026-11-28',
});

const BOARD: PipelineData = {
  closed_since: '2026-11-03',
  columns: {
    new: [harbor, fernwood],
    qualified: [calder],
    proposal: [],
    negotiation: [ridgeline],
    won: [northwind],
    lost: [],
  },
};

/* A stand-in for the backend that holds each move until the test replies to it. */
function fakeServer() {
  const moves: { path: string; body: unknown; reply: (status: number, body: unknown) => void }[] = [];
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input).replace(/^\/api/, '');
      if (init?.method !== 'POST') return json(200, path === '/meta' ? META : BOARD);
      return new Promise<Response>((resolve) => {
        const body: unknown = JSON.parse(String(init.body));
        moves.push({ path, body, reply: (status, reply) => resolve(json(status, reply)) });
      });
    }),
  );
  return moves;
}

/* jsdom has no layout, so this gives the board one: the columns side by side,
   each card below the one above it, and the lifted card where it was picked up.
   It expects Column's markup: a section[data-stage] whose card list is a DIV
   child holding the [data-deal-id] cards, and dnd-kit's DragOverlay as a
   position: fixed wrapper with inline left, top, width and height. Real mouse
   drags are left to the end-to-end tests in e2e/pipeline.spec.ts. */
function layOut(element: Element): DOMRect {
  const column = element.closest('section[data-stage]');
  if (column instanceof HTMLElement) {
    const left = STAGE_KEYS.findIndex((stage) => stage === column.dataset.stage) * 160;
    const cards = [...column.querySelectorAll('[data-deal-id]')];
    if (cards.includes(element)) return new DOMRect(left, 100 + cards.indexOf(element) * 80, 150, 70);
    const isCardList = element.parentElement === column && element.tagName === 'DIV';
    if (isCardList) return new DOMRect(left, 90, 150, Math.max(1, cards.length) * 80 + 20);
  }
  // The lifted card sits in the overlay that dnd-kit places where the card was picked up.
  const overlay = element.parentElement;
  if (overlay?.style.position === 'fixed') {
    const { left, top, width, height } = overlay.style;
    return new DOMRect(parseFloat(left), parseFloat(top), parseFloat(width), parseFloat(height));
  }
  return new DOMRect();
}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return layOut(this);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function OpenedDeal() {
  const { id } = useParams();
  return <h1>Deal {id}</h1>;
}

function renderBoard(board: PipelineData = BOARD) {
  return renderWithData(
    <>
      <Routes>
        <Route path="/" element={<Pipeline />} />
        <Route path="/deals/:id" element={<OpenedDeal />} />
      </Routes>
      <Toaster />
    </>,
    [
      [['pipeline'], board],
      [['organizations'], []],
      [['contacts'], []],
    ],
  );
}

const column = (name: string) => screen.getByRole('region', { name });
const card = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name},`) });
const cardsIn = (name: string) =>
  within(column(name))
    .queryAllByRole('button')
    .filter((button) => button.getAttribute('aria-roledescription') === 'deal card')
    .map((button) => button.getAttribute('aria-label')?.split(', ')[0]);
const announced = () => screen.getByRole('status');

describe('the pipeline board', () => {
  it('has a column for each stage, in order', () => {
    renderBoard();
    const board = screen.getByRole('region', { name: 'Deals by stage' });
    expect(
      within(board)
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']);
  });

  it('sums the open deals in the header, leaving out Won and Lost', () => {
    renderBoard();
    expect(screen.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeInTheDocument();
    expect(screen.getByTestId('board-totals')).toHaveTextContent('4 open deals worth $80,000, with $37,000 expected.');
  });

  it('says "deal" for a single open deal', () => {
    renderBoard({ ...BOARD, columns: { ...BOARD.columns, new: [harbor], qualified: [], negotiation: [] } });
    expect(screen.getByTestId('board-totals')).toHaveTextContent('1 open deal worth $12,000, with $1,200 expected.');
  });

  it("shows an open column's count, value and expected revenue", () => {
    renderBoard();
    const open = column('New');
    expect(within(open).getByText('2')).toBeInTheDocument();
    expect(within(open).getByTestId('column-value')).toHaveTextContent('$20,000');
    expect(within(open).getByTestId('column-expected')).toHaveTextContent('$2,000');
    expect(within(open).getByText(/expected$/)).toBeInTheDocument();
  });

  it('shows a closed column with its count and value over the last 30 days, and no expected revenue', () => {
    renderBoard();
    const won = column('Won');
    expect(within(won).getByText('1')).toBeInTheDocument();
    expect(within(won).getByTestId('column-value')).toHaveTextContent('$30,000');
    expect(within(won).getByText('Last 30 days')).toBeInTheDocument();
    expect(within(won).queryByTestId('column-expected')).not.toBeInTheDocument();
  });

  it('says so in a column with no deals', () => {
    renderBoard();
    expect(within(column('Proposal')).getByText('No deals at this stage.')).toBeInTheDocument();
    expect(within(column('New')).queryByText('No deals at this stage.')).not.toBeInTheDocument();
  });

  it("shows each card's organization, name, value, probability, close date and main contact", () => {
    renderBoard();
    expect(cardsIn('New')).toEqual(['Harbor Point: annual subscription', 'Fernwood: pilot']);
    const shown = within(card('Harbor Point: annual subscription'));
    expect(shown.getByText('Harbor Point Logistics')).toBeInTheDocument();
    expect(shown.getByText('$12,000')).toBeInTheDocument();
    expect(shown.getByTitle('Probability 10%')).toHaveTextContent('10%');
    expect(shown.getByText('Jan 15, 2027')).toBeInTheDocument();
    expect(shown.getByTitle('Main contact: Dana Ruiz')).toHaveTextContent('DR');
    expect(shown.queryByText('Late')).not.toBeInTheDocument();
  });

  it('marks a late card, and gives a close date this year without the year', () => {
    renderBoard();
    const late = within(card('Fernwood: pilot'));
    expect(late.getByText('Late')).toBeInTheDocument();
    expect(late.getByText('Nov 20')).toBeInTheDocument();
    expect(late.queryByTitle(/Main contact/)).not.toBeInTheDocument();
  });

  it('opens a deal when its card is clicked', async () => {
    renderBoard();
    await userEvent.click(card('Calder: fleet tracking'));
    expect(screen.getByRole('heading', { name: 'Deal 3' })).toBeInTheDocument();
  });

  it('opens a deal on Enter from its focused card', async () => {
    renderBoard();
    card('Harbor Point: annual subscription').focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('heading', { name: 'Deal 1' })).toBeInTheDocument();
  });

  it('adds a deal from the header, at New', async () => {
    renderBoard();
    await userEvent.click(screen.getByRole('button', { name: 'Add deal' }));
    const dialog = screen.getByRole('dialog', { name: 'Add deal' });
    expect(within(dialog).getByLabelText(/^Stage/)).toHaveDisplayValue('New');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it("adds a deal at a column's stage from its header", async () => {
    renderBoard();
    await userEvent.click(screen.getByRole('button', { name: 'Add deal at Negotiation' }));
    const dialog = screen.getByRole('dialog', { name: 'Add deal' });
    expect(within(dialog).getByLabelText(/^Stage/)).toHaveDisplayValue('Negotiation');
    expect(within(dialog).getByLabelText('Probability (%)')).toHaveValue('75');
  });
});

describe('moving a card with the keyboard', () => {
  // With reduce motion on, the figures change at once instead of counting up.
  beforeEach(() => {
    const matchMedia = window.matchMedia;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...matchMedia(query),
      matches: query === '(prefers-reduced-motion: reduce)',
    }));
  });

  async function pickUp(name: string) {
    const user = userEvent.setup();
    card(name).focus();
    await user.keyboard('[Space]');
    return user;
  }

  it('moves to the next column, changing every total before the server replies', async () => {
    const moves = fakeServer();
    renderBoard();
    const user = await pickUp('Harbor Point: annual subscription');
    await user.keyboard('[ArrowRight]');
    expect(announced()).toHaveTextContent('Harbor Point: annual subscription is in Qualified.');
    await user.keyboard('[Space]');
    expect(announced()).toHaveTextContent('Dropped Harbor Point: annual subscription in Qualified.');

    expect(cardsIn('New')).toEqual(['Fernwood: pilot']);
    expect(cardsIn('Qualified')).toEqual(['Harbor Point: annual subscription', 'Calder: fleet tracking']);
    expect(within(card('Harbor Point: annual subscription')).getByText('25%')).toBeInTheDocument();
    expect(screen.getByTestId('board-totals')).toHaveTextContent('4 open deals worth $80,000, with $38,800 expected.');
    expect(within(column('Qualified')).getByTestId('column-value')).toHaveTextContent('$32,000');
    expect(within(column('Qualified')).getByTestId('column-expected')).toHaveTextContent('$8,000');
    expect(within(column('New')).getByTestId('column-value')).toHaveTextContent('$8,000');
    expect(within(column('New')).getByTestId('column-expected')).toHaveTextContent('$800');

    await waitFor(() => expect(moves).toHaveLength(1));
    expect(moves[0]).toMatchObject({ path: '/deals/1/move', body: { stage: 'qualified', before_id: 3 } });
  });

  it('moves into an empty column', async () => {
    const moves = fakeServer();
    renderBoard();
    const user = await pickUp('Harbor Point: annual subscription');
    await user.keyboard('[ArrowRight][ArrowRight]');
    await user.keyboard('[Space]');
    expect(announced()).toHaveTextContent('Dropped Harbor Point: annual subscription in Proposal.');

    expect(cardsIn('Proposal')).toEqual(['Harbor Point: annual subscription']);
    expect(within(column('Proposal')).queryByText('No deals at this stage.')).not.toBeInTheDocument();
    await waitFor(() => expect(moves).toHaveLength(1));
    expect(moves[0].body).toEqual({ stage: 'proposal', before_id: null });
  });

  it('changes only its place when it moves within its column', async () => {
    const moves = fakeServer();
    renderBoard();
    const user = await pickUp('Harbor Point: annual subscription');
    await user.keyboard('[ArrowDown]');
    await user.keyboard('[Space]');
    expect(announced()).toHaveTextContent('Dropped Harbor Point: annual subscription in New.');

    expect(cardsIn('New')).toEqual(['Fernwood: pilot', 'Harbor Point: annual subscription']);
    expect(within(card('Harbor Point: annual subscription')).getByText('10%')).toBeInTheDocument();
    await waitFor(() => expect(moves).toHaveLength(1));
    expect(moves[0].body).toEqual({ stage: 'new', before_id: null });
  });

  it('sends nothing when a card is dropped where it was', async () => {
    const moves = fakeServer();
    renderBoard();
    const user = await pickUp('Harbor Point: annual subscription');
    expect(announced()).toHaveTextContent('Harbor Point: annual subscription is in New.');
    await user.keyboard('[Space]');
    expect(announced()).toHaveTextContent('Dropped Harbor Point: annual subscription in New.');
    expect(cardsIn('New')).toEqual(['Harbor Point: annual subscription', 'Fernwood: pilot']);
    expect(moves).toEqual([]);
  });

  it('does not open the deal on Enter while the card is picked up', async () => {
    const moves = fakeServer();
    renderBoard();
    const user = await pickUp('Harbor Point: annual subscription');
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('heading', { name: 'Deal 1' })).not.toBeInTheDocument();
    await user.keyboard('[ArrowRight]');
    await user.keyboard('[Space]');
    expect(announced()).toHaveTextContent('Dropped Harbor Point: annual subscription in Qualified.');
    await waitFor(() => expect(moves).toHaveLength(1));
  });

  it('puts the card back on Escape', async () => {
    const moves = fakeServer();
    renderBoard();
    const user = await pickUp('Harbor Point: annual subscription');
    await user.keyboard('[ArrowRight]');
    expect(cardsIn('Qualified')).toContain('Harbor Point: annual subscription');
    await user.keyboard('[Escape]');

    expect(announced()).toHaveTextContent(
      "Moving Harbor Point: annual subscription was cancelled. It's back where it was.",
    );
    expect(cardsIn('New')).toEqual(['Harbor Point: annual subscription', 'Fernwood: pilot']);
    expect(cardsIn('Qualified')).toEqual(['Calder: fleet tracking']);
    expect(moves).toEqual([]);
  });

  it('puts the card back, with the totals, and says why when the move fails', async () => {
    const moves = fakeServer();
    renderBoard();
    const user = await pickUp('Harbor Point: annual subscription');
    await user.keyboard('[ArrowRight]');
    await user.keyboard('[Space]');
    await waitFor(() => expect(moves).toHaveLength(1));
    expect(cardsIn('Qualified')).toContain('Harbor Point: annual subscription');

    moves[0].reply(409, { message: 'That place in Qualified has changed. Refresh the board and try again.' });
    expect(
      await screen.findByText(
        "Couldn't move the deal. That place in Qualified has changed. Refresh the board and try again.",
      ),
    ).toBeInTheDocument();
    expect(cardsIn('New')).toEqual(['Harbor Point: annual subscription', 'Fernwood: pilot']);
    expect(cardsIn('Qualified')).toEqual(['Calder: fleet tracking']);
    expect(screen.getByTestId('board-totals')).toHaveTextContent('4 open deals worth $80,000, with $37,000 expected.');
  });
});
