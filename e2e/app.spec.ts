import { expect, test } from './fixtures';
import { apiGet, count } from './helpers';

test('/ opens on the dashboard, with sample data on every section', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Open pipeline' })).toContainText('70 open deals');
  await expect(page.getByRole('list', { name: 'Recent activity' }).getByRole('listitem')).toHaveCount(10);

  const sections: [string, string, string][] = [
    ['Organizations', '/organizations', '60 organizations'],
    ['Contacts', '/contacts', '180 contacts'],
    ['Deals', '/deals', '70 deals'],
  ];
  for (const [name, path, heading] of sections) {
    await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name }).click();
    await expect(page).toHaveURL(path);
    await expect(count(page, heading)).toBeVisible();
  }
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Pipeline' }).click();
  await expect(page.getByTestId('board-totals')).toContainText('70 open deals');
});

test('the sidebar lists the five sections in order, with the current one marked', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Sections' });
  await expect(nav.getByRole('link')).toHaveText(['Dashboard', 'Organizations', 'Contacts', 'Deals', 'Pipeline']);
  await expect(nav.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('Sales', { exact: true })).toBeVisible();
  await nav.getByRole('link', { name: 'Deals' }).click();
  await expect(nav.getByRole('link', { name: 'Deals' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current', 'page');
});

test('every section and record page has its own address; a refresh keeps the place, and Back works', async ({
  page,
}) => {
  const [org] = await apiGet<{ id: number; name: string }[]>(page, '/organizations');
  const [contact] = await apiGet<{ id: number; name: string }[]>(page, '/contacts');
  const [deal] = await apiGet<{ id: number; name: string }[]>(page, '/deals');
  const places: [string, string][] = [
    ['/', 'Dashboard'],
    ['/organizations', 'Organizations'],
    [`/organizations/${org.id}`, org.name],
    ['/contacts', 'Contacts'],
    [`/contacts/${contact.id}`, contact.name],
    ['/deals', 'Deals'],
    [`/deals/${deal.id}`, deal.name],
    ['/pipeline', 'Pipeline'],
  ];
  for (const [path, title] of places) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  }
  for (const [path, title] of [...places].reverse().slice(1)) {
    await page.goBack();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  }
});

test('the top bar, with the search box at its left, sits above every page title', async ({ page }) => {
  const [org] = await apiGet<{ id: number }[]>(page, '/organizations');
  for (const path of [
    '/',
    '/organizations',
    `/organizations/${org.id}`,
    '/contacts',
    '/deals',
    '/pipeline',
    '/nowhere',
  ]) {
    await page.goto(path);
    const title = page.getByRole('heading', { level: 1 });
    await expect(title).toBeVisible();
    const search = page.getByRole('combobox', { name: 'Search organizations, contacts and deals' });
    await expect(search).toBeVisible();
    const [box, heading, main] = await Promise.all([
      search.boundingBox(),
      title.boundingBox(),
      page.getByRole('main').boundingBox(),
    ]);
    expect(box!.height).toBe(40);
    expect(box!.x).toBe(main!.x + 40);
    expect(box!.y + box!.height).toBeLessThanOrEqual(heading!.y);
  }
});

test("with the API blocked, the page says it can't reach the server", async ({ page, consoleGuard }) => {
  consoleGuard.allow(/Failed to load resource/);
  // Only the backend's paths: Vite serves the app's own modules from /src/api/ too.
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => route.abort(),
  );
  await page.goto('/');
  await expect(page.getByRole('alert')).toHaveText(
    "Can't reach the Accountable server. Check your internet connection, then refresh.",
  );
  // The sidebar still works around it.
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
});
