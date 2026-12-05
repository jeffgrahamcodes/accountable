import type { UseFormSetError } from 'react-hook-form';
import { toast } from 'sonner';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, ServerUnreachableError } from '../api/client';
import { showSaveError } from './formErrors';

interface OrganizationFields {
  name: string;
  website: string;
}

const FIELDS = ['name', 'website'];

afterEach(() => vi.restoreAllMocks());

/* Shows a save error on a form with a name and a website, and reports where each message went. */
function show(error: unknown, conflictField?: 'name') {
  const besideFields: Record<string, string | undefined> = {};
  const setError = vi.fn<UseFormSetError<OrganizationFields>>((field, { message }) => {
    besideFields[field] = message;
  });
  const toasted = vi.spyOn(toast, 'error').mockReturnValue(0);
  showSaveError<OrganizationFields>(error, setError, FIELDS, conflictField);
  return { besideFields, toasts: toasted.mock.calls.map(([message]) => message) };
}

describe('a failed save', () => {
  it("puts the backend's field messages beside their fields", () => {
    const error = new ApiError(422, 'Check the highlighted fields', {
      name: 'Enter a name',
      website: 'Enter a website, such as harborpoint.com',
    });
    expect(show(error)).toEqual({
      besideFields: { name: 'Enter a name', website: 'Enter a website, such as harborpoint.com' },
      toasts: [],
    });
  });

  it('shows the message when none of its fields are on the form', () => {
    const error = new ApiError(422, 'Check the highlighted fields', { stage: 'Pick a stage' });
    expect(show(error)).toEqual({ besideFields: {}, toasts: ['Check the highlighted fields'] });
  });

  it('puts a conflict beside the field it is about', () => {
    const error = new ApiError(409, 'An organization with that name already exists');
    expect(show(error, 'name')).toEqual({
      besideFields: { name: 'An organization with that name already exists' },
      toasts: [],
    });
  });

  it('shows a conflict as a message when the form has no field for it', () => {
    const error = new ApiError(409, 'That activity has changed.');
    expect(show(error)).toEqual({ besideFields: {}, toasts: ['That activity has changed.'] });
  });

  it.each([
    [
      'the server being unreachable',
      new ServerUnreachableError(),
      "Can't reach the Accountable server. Check your internet connection, then refresh.",
    ],
    ['something unexpected', 'not an error', 'Something went wrong. Try again.'],
  ])('shows any other failure as a message, such as %s', (_case, error, message) => {
    expect(show(error)).toEqual({ besideFields: {}, toasts: [message] });
  });
});
