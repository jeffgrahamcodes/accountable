import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Pipeline as PipelineData } from '../api/types';
import { deal, renderWithData } from '../test/render';
import { Pipeline } from './Pipeline';

const BOARD: PipelineData = {
  closed_since: '2026-11-03',
  columns: {
    new: [deal(1, 'Harbor Point: annual subscription', 1)],
    qualified: [],
    proposal: [],
    negotiation: [],
    won: [],
    lost: [],
  },
};

afterEach(() => vi.unstubAllGlobals());

/* A fetch whose reply the test sends when it's ready. */
function heldFetch() {
  let reply: (body: unknown) => void = () => {};
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          reply = (body) =>
            resolve(new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }));
        }),
    ),
  );
  return (body: unknown) => reply(body);
}

describe('the pipeline page', () => {
  it('shows its title while the board loads, then the board', async () => {
    const reply = heldFetch();
    renderWithData(<Pipeline />);
    expect(screen.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Deals by stage' })).not.toBeInTheDocument();

    reply(BOARD);
    expect(await screen.findByRole('region', { name: 'Deals by stage' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Harbor Point: annual subscription,/ })).toBeInTheDocument();
    expect(screen.getByTestId('board-totals')).toHaveTextContent('1 open deal worth $12,000, with $1,200 expected.');
  });
});
