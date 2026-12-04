import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { toast } from 'sonner';
import { ApiError, errorMessage } from '../api/client';

/* Puts the backend's field messages beside their fields, and anything else in a message. */
export function showSaveError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
  conflictField?: Path<T>,
) {
  if (error instanceof ApiError) {
    const known = Object.entries(error.fields).filter(([field]) => fields.includes(field));
    known.forEach(([field, message]) => setError(field as Path<T>, { type: 'server', message }));
    if (error.status === 409 && conflictField) {
      setError(conflictField, { type: 'server', message: error.message });
      return;
    }
    if (known.length) return;
  }
  toast.error(errorMessage(error));
}
