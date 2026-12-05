import { QueryClient, QueryClientProvider, type QueryKey } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type { ContactDetail, DealDetail, OrganizationDetail } from './api/types';
import { contact, deal, META, organization } from './test/render';

afterEach(() => vi.unstubAllGlobals());

const HARBOR_POINT: OrganizationDetail = {
  ...organization(1, 'Harbor Point Logistics'),
  expected_revenue: 0,
  won_value_12m: 0,
  contacts: [],
  deals: [],
};
const DANA: ContactDetail = { ...contact(10, 'Dana Ruiz', 1), deals: [] };
const SUBSCRIPTION: DealDetail = {
  ...deal(5, 'Harbor Point: annual subscription', 1),
  activity_count: 0,
  stage_change_count: 0,
};

const RECORDS: [QueryKey, unknown][] = [
  [['meta'], META],
  [['organizations', 1], HARBOR_POINT],
  [['contacts', 10], DANA],
  [['deals', 5], SUBSCRIPTION],
];

/* A fetch that holds every request until the test answers it, so a page with no
   data given shows as it does while loading. */
function heldFetch() {
  const answers = new Map<string, (body: unknown) => void>();
  const fetchMock = vi.fn(
    (input: RequestInfo | URL) =>
      new Promise<Response>((resolve) => {
        answers.set(String(input), (body) => resolve(new Response(JSON.stringify(body), { status: 200 })));
      }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return answers;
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
  ])('%s shows %s, with its section marked', (path, title, section) => {
    renderAt(path);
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
  it('shows the sidebar at once, and a page once the server has said what today is', async () => {
    const answers = renderAt('/reports/q4', []);
    expect(sections().getAllByRole('link')).toHaveLength(5);
    expect(screen.getByRole('main')).toBeEmptyDOMElement();

    answers.get('/api/meta')!(META);
    expect(await within(screen.getByRole('main')).findByRole('heading', { level: 1 })).toHaveTextContent(
      'Page not found',
    );
  });
});
