import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DealDetail } from '../api/types';
import { App } from '../App';
import { endSession } from '../lib/auth';
import { deal, META, PRIYA, SAMPLE_DATA_WHO } from '../test/render';
import { SignIn } from './SignIn';

const TOKEN_URL = 'https://supabase.test/auth/v1/token?grant_type=password';

const SIGNED_IN = {
  access_token: 'access-1',
  token_type: 'bearer',
  expires_in: 3600,
  refresh_token: 'refresh-1',
  user: { id: PRIYA.id, email: PRIYA.email, user_metadata: { display_name: PRIYA.name } },
};

/* Supabase Auth answering with this reply, or held until the test answers. */
function stubSignIn(reply?: () => Promise<Response>) {
  let answer: (reply: Response) => void = () => {};
  const held = new Promise<Response>((resolve) => {
    answer = resolve;
  });
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input) !== TOKEN_URL) return new Promise<Response>(() => {});
    return reply ? reply() : held;
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, answer: (body: unknown) => answer(new Response(JSON.stringify(body), { status: 200 })) };
}

const json = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });

function renderSignIn() {
  act(() => endSession(null));
  render(<SignIn />);
}

const email = () => screen.getByLabelText('Email');
const password = () => screen.getByLabelText('Password');
const button = () => screen.getByRole('button', { name: /^Sign(ing)? in$/ });

async function fillIn(address = 'priya@accountable.example', secret = 'stand-in-password') {
  if (address) await userEvent.type(email(), address);
  if (secret) await userEvent.type(password(), secret);
  await userEvent.click(button());
}

afterEach(() => vi.unstubAllGlobals());

describe('the sign-in screen', () => {
  it('has the product name, the tagline, Email and Password, and the no-account line', () => {
    renderSignIn();
    expect(screen.getByRole('heading', { level: 1, name: 'Accountable' })).toBeInTheDocument();
    expect(screen.getByText('Customers, deals and follow-ups in one place')).toBeInTheDocument();
    expect(email()).toHaveFocus();
    expect(email()).toHaveAttribute('autocomplete', 'username');
    expect(password()).toHaveAttribute('type', 'password');
    expect(button()).toHaveTextContent('Sign in');
    expect(screen.getByText('No account? Ask whoever runs Accountable to add you.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('asks for an empty field beside it and sends nothing', async () => {
    const { fetchMock } = stubSignIn();
    renderSignIn();
    await fillIn('', '');
    expect(screen.getByText('Enter your email')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(email()).toHaveAttribute('aria-invalid', 'true');
    expect(email()).toHaveAccessibleDescription('Enter your email');

    await fillIn('  ', 'stand-in-password');
    expect(screen.getByText('Enter your email')).toBeInTheDocument();
    expect(screen.queryByText('Enter your password')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reads Signing in, and cannot be pressed again, while signing in', async () => {
    const { fetchMock, answer } = stubSignIn();
    renderSignIn();
    await fillIn();
    expect(button()).toHaveTextContent('Signing in');
    expect(button()).toBeDisabled();
    await userEvent.click(button());
    expect(fetchMock).toHaveBeenCalledOnce();
    await act(async () => answer(SIGNED_IN));
  });

  it.each([
    [
      'a wrong email or password',
      json(400, { error_code: 'invalid_credentials' }),
      "That email and password don't match an account.",
    ],
    [
      'too many tries',
      json(429, { error_code: 'over_request_rate_limit' }),
      'Too many tries. Wait a few minutes, then try again.',
    ],
    [
      'no connection',
      () => Promise.reject(new TypeError('Failed to fetch')),
      "Can't reach the sign-in service. Check your internet connection, then try again.",
    ],
  ])('says so above the button for %s, and lets them try again', async (_case, reply, message) => {
    stubSignIn(reply);
    renderSignIn();
    await fillIn();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(button()).toHaveTextContent('Sign in');
    expect(button()).toBeEnabled();
    expect(email()).toHaveValue('priya@accountable.example');
  });

  it('says why the last session ended', () => {
    render(<SignIn />);
    act(() => endSession('Your session has ended. Sign in again.'));
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has ended. Sign in again.');
  });
});

describe('signing in', () => {
  it('opens the page the address asked for', async () => {
    const { answer } = stubSignIn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const subscription: DealDetail = {
      ...deal(5, 'Harbor Point: annual subscription', 1),
      activity_count: 0,
      stage_change_count: 0,
      ...SAMPLE_DATA_WHO,
    };
    client.setQueryData(['meta'], META);
    client.setQueryData(['deals', 5], subscription);
    act(() => endSession(null));
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/deals/5']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await fillIn();
    await act(async () => answer(SIGNED_IN));

    expect(await screen.findByRole('heading', { level: 1, name: 'Harbor Point: annual subscription' })).toBeVisible();
  });
});
