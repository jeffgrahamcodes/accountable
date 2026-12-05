import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { META } from './test/render';
// main.tsx starts the app as soon as it's loaded, so the test loads it once fetch
// is stubbed. Loading the rest of the app here, with this file, keeps that slow
// first load out of the test's timeout, which a busy machine could otherwise pass.
import './App';
import './api/queryClient';

afterEach(() => vi.unstubAllGlobals());

/* A server that answers GET /api/meta and leaves everything else loading. */
function stubServer() {
  const requests: string[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    requests.push(String(input));
    if (String(input) === '/api/meta') return new Response(JSON.stringify(META), { status: 200 });
    return new Promise<Response>(() => {});
  });
  vi.stubGlobal('fetch', fetchMock);
  return requests;
}

describe('starting the app', () => {
  it('opens on the dashboard, ready to show messages', async () => {
    const requests = stubServer();
    document.body.innerHTML = '<div id="root"></div>';
    await act(async () => {
      await import('./main');
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Dashboard');
    expect(screen.getByRole('region', { name: /Notifications/ })).toBeInTheDocument();
    expect(requests).toEqual(['/api/meta', '/api/dashboard']);
  });
});
