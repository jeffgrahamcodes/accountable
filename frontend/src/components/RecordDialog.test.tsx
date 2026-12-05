import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FormEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DialogFooter, Field, RecordDialog } from './RecordDialog';

interface Options {
  saving?: boolean;
  nameError?: string;
  submitLabel?: string;
}

function renderDialog({ saving = false, nameError, submitLabel }: Options = {}) {
  const onClose = vi.fn();
  const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
  render(
    <RecordDialog
      title="Edit organization"
      description="Change the organization's details."
      initialFocusId="org-website"
      onClose={onClose}
    >
      <form onSubmit={onSubmit}>
        <Field id="org-name" label="Name" required error={nameError}>
          <input id="org-name" defaultValue="Harbor Point Logistics" />
        </Field>
        <Field id="org-website" label="Website">
          <input id="org-website" defaultValue="harborpoint.com" />
        </Field>
        <Field id="org-industry" label="Industry" labelId="org-industry-label" wide>
          <button type="button" aria-labelledby="org-industry-label">
            Logistics
          </button>
        </Field>
        <DialogFooter saving={saving} submitLabel={submitLabel} />
      </form>
    </RecordDialog>,
  );
  return { onClose, onSubmit };
}

describe('RecordDialog', () => {
  it('opens over the page with its title and description, and focus on the chosen field', () => {
    renderDialog();
    const dialog = screen.getByRole('dialog', { name: 'Edit organization' });
    expect(dialog).toHaveAccessibleDescription("Change the organization's details.");
    expect(screen.getByRole('textbox', { name: 'Website' })).toHaveFocus();
  });

  it('closes without saving on Escape', async () => {
    const { onClose, onSubmit } = renderDialog();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('closes without saving on Cancel', async () => {
    const { onClose, onSubmit } = renderDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('saves from its Save button', async () => {
    const { onSubmit } = renderDialog();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('cannot be saved twice while a save is under way', () => {
    renderDialog({ saving: true });
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
  });
});

describe('a field', () => {
  it('is labelled, with the required mark shown but not read out', () => {
    renderDialog();
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Harbor Point Logistics');
    expect(screen.getByText('*')).toHaveAttribute('aria-hidden', 'true');
  });

  it('labels a picker that points at its label', () => {
    renderDialog();
    expect(screen.getByRole('button', { name: 'Industry' })).toHaveTextContent('Logistics');
  });

  it('shows its error beside it', () => {
    renderDialog({ nameError: 'Enter a name' });
    expect(screen.getByRole('textbox', { name: 'Name' }).parentElement).toHaveTextContent('Enter a name');
    expect(screen.getByRole('textbox', { name: 'Website' }).parentElement).not.toHaveTextContent('Enter a name');
  });
});

describe('the dialog footer', () => {
  it('can name its button for the action', async () => {
    const { onSubmit } = renderDialog({ submitLabel: 'Log activity' });
    await userEvent.click(screen.getByRole('button', { name: 'Log activity' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
