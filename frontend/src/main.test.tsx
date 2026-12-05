import { act, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { endSession } from './lib/auth';
import { META, signInAs, testSession, TOM } from './test/render';
// main.tsx starts the app as soon as it's loaded, so the test loads it once fetch
// is stubbed. Loading the rest of the app here, with this file, keeps that slow
// first load out of the test's timeout, which a busy machine could otherwise pass.
import './App';
import './api/queryClient';

afterEach(() => vi.unstubAllGlobals());

/* A server that answers GET /api/meta, unless told to hold it, and leaves everything else loading. */
function stubServer({ holdMeta = false } = {}) {
  const requests: string[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    requests.push(String(input));
    if (String(input) === '/api/meta' && !holdMeta) return new Response(JSON.stringify(META), { status: 200 });
    return new Promise<Response>(() => {});
  });
  vi.stubGlobal('fetch', fetchMock);
  return requests;
}

/* main.tsx renders into #root once, when it's first loaded, and stays for the whole file. */
async function startApp() {
  if (!document.getElementById('root')) document.body.innerHTML = '<div id="root"></div>';
  await act(async () => {
    await import('./main');
  });
}

describe('starting the app', () => {
  it('opens on the dashboard, ready to show messages', async () => {
    const requests = stubServer();
    await startApp();

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Dashboard');
    expect(screen.getByRole('region', { name: /Notifications/ })).toBeInTheDocument();
    expect(requests).toEqual(['/api/meta', '/api/dashboard']);
  });
});

describe('when the session ends', () => {
  it('shows the sign-in screen with its message, having dropped everything the app held', async () => {
    stubServer();
    await startApp();
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();

    act(() => endSession('Sign in to continue.'));
    expect(screen.getByRole('heading', { level: 1, name: 'Accountable' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Sign in to continue.');
    expect(screen.queryByRole('navigation', { name: 'Sections' })).not.toBeInTheDocument();

    // The next person signs in while the server is slow to answer. With the cache
    // dropped, nothing of the last session shows while the app waits.
    const requests = stubServer({ holdMeta: true });
    act(() => signInAs(testSession(TOM)));
    expect(screen.getByRole('navigation', { name: 'Sections' })).toBeInTheDocument();
    expect(within(screen.getByRole('main')).queryByRole('heading')).not.toBeInTheDocument();
    await vi.waitFor(() => expect(requests).toEqual(['/api/meta']));
  });
});
