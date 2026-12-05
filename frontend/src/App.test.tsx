import { QueryClient, QueryClientProvider, type QueryKey } from '@tanstack/react-query';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { endSession } from './lib/auth';
import type { ContactDetail, DealDetail, OrganizationDetail } from './api/types';
import { contact, deal, META, organization, SAMPLE_DATA_WHO } from './test/render';

afterEach(() => vi.unstubAllGlobals());

const HARBOR_POINT: OrganizationDetail = {
  ...organization(1, 'Harbor Point Logistics'),
  expected_revenue: 0,
  won_value_12m: 0,
  contacts: [],
  deals: [],
  ...SAMPLE_DATA_WHO,
};
const DANA: ContactDetail = { ...contact(10, 'Dana Ruiz', 1), deals: [], ...SAMPLE_DATA_WHO };
const SUBSCRIPTION: DealDetail = {
  ...deal(5, 'Harbor Point: annual subscription', 1),
  activity_count: 0,
  stage_change_count: 0,
  ...SAMPLE_DATA_WHO,
};

const RECORDS: [QueryKey, unknown][] = [
  [['meta'], META],
  [['organizations', 1], HARBOR_POINT],
  [['contacts', 10], DANA],
  [['deals', 5], SUBSCRIPTION],
];

/* A fetch that holds every request until the test answers its address, so a page
   with no data given shows as it does while loading. An answer can come before
   or after the request. */
function heldFetch() {
  const replies = new Map<string, { reply: Promise<unknown>; answer: (body: unknown) => void }>();
  const held = (url: string) => {
    if (!replies.has(url)) {
      let answer: (body: unknown) => void = () => {};
      const reply = new Promise<unknown>((resolve) => {
        answer = resolve;
      });
      replies.set(url, { reply, answer });
    }
    return replies.get(url)!;
  };
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL) => new Response(JSON.stringify(await held(String(input)).reply), { status: 200 }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return { answer: (url: string, body: unknown) => held(url).answer(body), fetchMock };
}

function renderAt(path: string, data: [QueryKey, unknown][] = RECORDS) {
  const answers = heldFetch();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  for (const [key, value] of data) client.setQueryData(key, value);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return answers;
}

const pageTitle = () => within(screen.getByRole('main')).getByRole('heading', { level: 1 });
const sections = () => within(screen.getByRole('navigation', { name: 'Sections' }));
const topBarSearch = () =>
  within(screen.getByRole('main')).getByRole('combobox', { name: 'Search organizations, contacts and deals' });

describe('every section and record page has its own address', () => {
  it.each([
    ['/', 'Dashboard', 'Dashboard'],
    ['/organizations', 'Organizations', 'Organizations'],
    ['/organizations/1', 'Harbor Point Logistics', 'Organizations'],
    ['/contacts', 'Contacts', 'Contacts'],
    ['/contacts/10', 'Dana Ruiz', 'Contacts'],
    ['/deals', 'Deals', 'Deals'],
    ['/deals/5', 'Harbor Point: annual subscription', 'Deals'],
    ['/pipeline', 'Pipeline', 'Pipeline'],
  ])('%s shows %s under the top bar, with its section marked', (path, title, section) => {
    renderAt(path);
    expect(topBarSearch()).toBeInTheDocument();
    expect(pageTitle()).toHaveTextContent(title);
    expect(sections().getByRole('link', { current: 'page' })).toHaveTextContent(section);
  });

  it('shows Page not found for any other address, with a link to the dashboard', async () => {
    renderAt('/reports/q4');
    expect(pageTitle()).toHaveTextContent('Page not found');
    expect(sections().queryByRole('link', { current: 'page' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Go to the dashboard' }));
    expect(pageTitle()).toHaveTextContent('Dashboard');
  });

  it('moves between sections from the sidebar', async () => {
    renderAt('/');
    await userEvent.click(sections().getByRole('link', { name: 'Contacts' }));
    expect(pageTitle()).toHaveTextContent('Contacts');
    expect(sections().getByRole('link', { current: 'page' })).toHaveTextContent('Contacts');
  });
});

describe('the shell', () => {
  it('shows the sidebar and the top bar at once, and a page once the server has said what today is', async () => {
    const server = renderAt('/reports/q4', []);
    expect(sections().getAllByRole('link')).toHaveLength(5);
    expect(topBarSearch()).toBeInTheDocument();
    expect(within(screen.getByRole('main')).queryByRole('heading')).not.toBeInTheDocument();

    server.answer('/api/meta', META);
    expect(await within(screen.getByRole('main')).findByRole('heading', { level: 1 })).toHaveTextContent(
      'Page not found',
    );
  });
});

describe('signed out', () => {
  const ADDRESSES = ['/', '/organizations', '/organizations/1', '/contacts/10', '/deals', '/pipeline', '/reports/q4'];

  it.each(ADDRESSES)('%s shows the sign-in screen and nothing else, and sends nothing to /api', (path) => {
    act(() => endSession(null));
    const server = renderAt(path);
    expect(screen.getByRole('heading', { level: 1, name: 'Accountable' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Sections' })).not.toBeInTheDocument();
    expect(screen.queryByText('Harbor Point Logistics')).not.toBeInTheDocument();
    expect(server.fetchMock).not.toHaveBeenCalled();
  });
});
