import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeQueryClient } from '../api/queryClient';
import { AppShell } from './AppShell';

afterEach(() => vi.unstubAllGlobals());

/* Once the server is found unreachable the message stays until the page is
   refreshed, so this file holds only the test that finds it so. */
describe('the shell', () => {
  it("says so when the server can't be reached, after trying three times", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);
    render(
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<h1>Dashboard</h1>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const main = screen.getByRole('main');
    expect(await within(main).findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent(
      "Can't reach the Accountable server. Check it's still running, then refresh.",
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(within(main).queryByRole('heading', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Sections' })).toBeInTheDocument();
  });
});
