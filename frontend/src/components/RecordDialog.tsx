/* Adding and editing happen in a dialog over the current page, with the same
   fields for both. Every dialog has a Description, so Radix logs no warning. */

import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import styles from './RecordDialog.module.css';

interface Props {
  title: string;
  description: string;
  /** The id of the field that has focus when the dialog opens. */
  initialFocusId: string;
  onClose: () => void;
  children: ReactNode;
}

export function RecordDialog({ title, description, initialFocusId, onClose, children }: Props) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay}>
          <Dialog.Content
            className={styles.content}
            onOpenAutoFocus={(event) => {
              // Radix's default would focus the first field and select its text.
              event.preventDefault();
              document.getElementById(initialFocusId)?.focus();
            }}
          >
            <Dialog.Title className={styles.title}>{title}</Dialog.Title>
            <Dialog.Description className={styles.description}>{description}</Dialog.Description>
            {children}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function DialogFooter({ saving, submitLabel = 'Save' }: { saving: boolean; submitLabel?: string }) {
  return (
    <div className={styles.footer}>
      <Dialog.Close asChild>
        <button type="button" className="btn btn-secondary">
          Cancel
        </button>
      </Dialog.Close>
      <button type="submit" className="btn btn-primary" disabled={saving}>
        {submitLabel}
      </button>
    </div>
  );
}

interface FieldProps {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
  /** For controls that aren't labelled by htmlFor, such as pickers and radio groups. */
  labelId?: string;
  wide?: boolean;
}

export function Field({ id, label, required = false, error, children, labelId, wide = false }: FieldProps) {
  return (
    <div className={wide ? `${styles.field} ${styles.wide}` : styles.field}>
      <label className={styles.label} htmlFor={labelId ? undefined : id} id={labelId}>
        {label}
        {required ? (
          <span className={styles.required} aria-hidden="true">
            {' '}
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p className={styles.error} id={`${id}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const formStyles = styles;
