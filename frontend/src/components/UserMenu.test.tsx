import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSession } from '../lib/auth';
import { THEME_KEY } from '../lib/theme';
import { JO, signInAs, testSession } from '../test/render';
import { UserMenu } from './UserMenu';

const root = document.documentElement;

afterEach(() => vi.unstubAllGlobals());

const choice = (name: string) => screen.getByRole('menuitemradio', { name });

/* Renders the menu and finds your initials, before opening hides the rest of the page from the accessibility tree. */
function renderMenu() {
  render(<UserMenu />);
  return screen.getByRole('button', { name: /^Your menu/ });
}

async function openMenu() {
  const trigger = renderMenu();
  await userEvent.click(trigger);
  return { trigger, menu: screen.getByRole('menu') };
}

describe('the menu under your initials', () => {
  it('shows your initials, and your name with your email under it', async () => {
    const { trigger, menu } = await openMenu();
    expect(trigger).toHaveTextContent('PS');
    expect(trigger).toHaveAttribute('aria-label', 'Your menu: Priya Shah');
    expect(menu).toHaveTextContent('Priya Shah');
    expect(menu).toHaveTextContent('priya@accountable.example');
  });

  it('shows just the email, and its first letter, for someone with no display name', async () => {
    act(() => signInAs(testSession(JO)));
    const { trigger, menu } = await openMenu();
    expect(trigger).toHaveTextContent(/^J$/);
    expect(screen.getByText('jo@accountable.example')).toBeInTheDocument();
    expect(menu.querySelectorAll('p')).toHaveLength(1);
  });

  it('offers Light, Dark and System, with the current choice checked', async () => {
    await openMenu();
    expect(screen.getByText('Theme')).toBeInTheDocument();
    expect(screen.getAllByRole('menuitemradio').map((item) => item.textContent)).toEqual(['Light', 'Dark', 'System']);
    expect(choice('System')).toHaveAttribute('aria-checked', 'true');
    expect(choice('Dark')).toHaveAttribute('aria-checked', 'false');
  });

  it('switches the page to the chosen theme, saves it and closes', async () => {
    const { trigger } = await openMenu();
    await userEvent.click(choice('Dark'));
    expect(root).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await userEvent.click(trigger);
    expect(choice('Dark')).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(choice('Light'));
    expect(root).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });

  it('signs out', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const session = renderHook(() => useSession()).result;
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
    expect(session.current).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/v1\/logout\?scope=local$/),
      expect.anything(),
    );
  });

  it('opens, moves and closes from the keyboard', async () => {
    const trigger = renderMenu();
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    expect(choice('Light')).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(choice('Dark')).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Sign out' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(root).not.toHaveAttribute('data-theme', 'dark');

    await userEvent.keyboard(' ');
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });
});
