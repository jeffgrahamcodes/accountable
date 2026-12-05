import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePipeline } from '../api/hooks';
import type { Columns, Pipeline, StageKey } from '../api/types';
import { deal, META } from '../test/render';
import { useBoardMove } from './useBoardMove';

const harbor = deal(1, 'Harbor Point: annual subscription', 1);
const fernwood = deal(2, 'Fernwood: pilot', 2, { value: 8_000, expected_revenue: 800 });
const calder = deal(3, 'Calder: fleet tracking', 3, { stage: 'qualified', probability: 25 });
const ridgeline = deal(4, 'Ridgeline: renewal', 4, { stage: 'negotiation', probability: 75 });

const BOARD: Pipeline = {
  closed_since: '2026-11-03',
  columns: { new: [harbor, fernwood], qualified: [calder], proposal: [], negotiation: [ridgeline], won: [], lost: [] },
};

afterEach(() => vi.unstubAllGlobals());

/* A stand-in for the backend. It holds each move until the test replies to it,
   and answers a reload of the board with `board` as it is at that moment. */
function fakeServer() {
  const server = {
    board: BOARD,
    moves: [] as { path: string; body: unknown; reply: (status: number, body: unknown) => void }[],
    reloads: 0,
  };
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input).replace(/^\/api/, '');
      if (init?.method !== 'POST') {
        if (path === '/pipeline') server.reloads += 1;
        return json(200, path === '/meta' ? META : server.board);
      }
      return new Promise<Response>((resolve) => {
        const body: unknown = JSON.parse(String(init.body));
        server.moves.push({ path, body, reply: (status, reply) => resolve(json(status, reply)) });
      });
    }),
  );
  return server;
}

function newClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  });
  client.setQueryData(['meta'], META);
  return client;
}

function withToasts(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        {children}
        <Toaster />
      </QueryClientProvider>
    );
  };
}

/* The move hook, beside the board it changes, with toasts on screen. */
function renderMove() {
  const client = newClient();
  client.setQueryData(['pipeline'], BOARD);
  const { result } = renderHook(() => ({ board: usePipeline().data, move: useBoardMove() }), {
    wrapper: withToasts(client),
  });
  const columns = (): Columns => {
    if (!result.current.board) throw new Error('The board has not loaded');
    return result.current.board.columns;
  };
  const ids = () =>
    Object.fromEntries(Object.entries(columns()).map(([stage, deals]) => [stage, deals.map((d) => d.id)]));
  const find = (stage: StageKey, id: number) => columns()[stage].find((d) => d.id === id);
  const move = (id: number, stage: StageKey, beforeId: number | null, onApplied?: () => void) =>
    result.current.move.mutate({ id, stage, beforeId, onApplied });
  return { ids, find, move };
}

const START = { new: [1, 2], qualified: [3], proposal: [], negotiation: [4], won: [], lost: [] };

describe('moving a card', () => {
  it('changes the board at once, with the new stage probability, then sends the move', async () => {
    const server = fakeServer();
    const board = renderMove();
    const onApplied = vi.fn();
    board.move(1, 'qualified', 3, onApplied);

    await waitFor(() => expect(onApplied).toHaveBeenCalled());
    expect(board.ids()).toEqual({ ...START, new: [2], qualified: [1, 3] });
    expect(board.find('qualified', 1)).toMatchObject({ stage: 'qualified', probability: 25, expected_revenue: 3_000 });
    await waitFor(() => expect(server.moves).toHaveLength(1));
    expect(server.moves[0]).toMatchObject({ path: '/deals/1/move', body: { stage: 'qualified', before_id: 3 } });
  });

  it('sends quick moves one at a time, in order, and reloads the board only after the last', async () => {
    const server = fakeServer();
    const board = renderMove();
    board.move(1, 'qualified', 3);
    board.move(4, 'won', null);

    await waitFor(() =>
      expect(board.ids()).toEqual({ ...START, new: [2], qualified: [1, 3], negotiation: [], won: [4] }),
    );
    await waitFor(() => expect(server.moves).toHaveLength(1));
    expect(server.moves[0].path).toBe('/deals/1/move');

    // The server has saved the first move only, so a reload now would put the second card back.
    server.board = {
      ...BOARD,
      columns: { ...BOARD.columns, new: [fernwood], qualified: [{ ...harbor, stage: 'qualified' }, calder] },
    };
    server.moves[0].reply(200, {});
    await waitFor(() => expect(server.moves).toHaveLength(2));
    expect(server.moves[1]).toMatchObject({ path: '/deals/4/move', body: { stage: 'won', before_id: null } });
    expect(server.reloads).toBe(0);
    expect(board.ids().won).toEqual([4]);

    server.board = {
      ...server.board,
      columns: { ...server.board.columns, negotiation: [], won: [{ ...ridgeline, stage: 'won', probability: 100 }] },
    };
    server.moves[1].reply(200, {});
    await waitFor(() => expect(server.reloads).toBe(1));
    expect(board.ids()).toEqual({ ...START, new: [2], qualified: [1, 3], negotiation: [], won: [4] });
  });

  it('puts back only the card whose move failed, and says why', async () => {
    const server = fakeServer();
    const board = renderMove();
    board.move(1, 'qualified', 3);
    board.move(4, 'won', null);
    await waitFor(() => expect(server.moves).toHaveLength(1));

    server.moves[0].reply(409, {
      message: 'That place in Qualified has changed. Refresh the board and try again.',
    });
    expect(
      await screen.findByText(
        "Couldn't move the deal. That place in Qualified has changed. Refresh the board and try again.",
      ),
    ).toBeInTheDocument();
    expect(board.ids()).toEqual({ ...START, negotiation: [], won: [4] });
    expect(board.find('new', 1)).toEqual(harbor);
  });

  it('leaves a card where its later move put it when an earlier move of it fails', async () => {
    const server = fakeServer();
    const board = renderMove();
    board.move(1, 'qualified', 3);
    board.move(1, 'proposal', null);
    await waitFor(() => expect(server.moves).toHaveLength(1));

    server.moves[0].reply(409, { message: 'That place in Qualified has changed.' });
    expect(await screen.findByText("Couldn't move the deal. That place in Qualified has changed.")).toBeInTheDocument();
    expect(board.ids()).toEqual({ ...START, new: [2], proposal: [1] });
  });

  it('still sends a move, and says why it failed, when the board is not loaded', async () => {
    const server = fakeServer();
    const client = newClient();
    const { result } = renderHook(() => useBoardMove(), { wrapper: withToasts(client) });
    result.current.mutate({ id: 1, stage: 'qualified', beforeId: 3 });
    await waitFor(() => expect(server.moves).toHaveLength(1));

    server.moves[0].reply(404, { message: "That deal doesn't exist. It may have been deleted." });
    expect(
      await screen.findByText("Couldn't move the deal. That deal doesn't exist. It may have been deleted."),
    ).toBeInTheDocument();
    expect(client.getQueryData(['pipeline'])).toBeUndefined();
  });
});
