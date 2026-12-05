import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useOrganizations, useSaveContact } from '../api/hooks';
import type { Contact, ContactDetail, Status } from '../api/types';
import { STATUSES } from '../api/types';
import { STATUS_LABELS } from '../lib/meta';
import { blankToNull, isEmail } from '../lib/validation';
import { showSaveError } from './formErrors';
import { Picker } from './Picker';
import { DialogFooter, Field, formStyles, RecordDialog } from './RecordDialog';

interface ContactDefaults {
  organization_id?: number | null;
  status?: Status;
}

interface Props {
  contact?: Contact;
  defaults?: ContactDefaults;
  onClose: () => void;
  onSaved?: (contact: ContactDetail) => void;
}

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name'),
  email: z.string().refine((v) => v.trim() === '' || isEmail(v), 'Enter a valid email address'),
  phone: z.string(),
  job_title: z.string(),
  organization_id: z.number().nullable(),
  status: z.enum(STATUSES, { error: 'Pick a status' }),
});

type Values = z.infer<typeof schema>;
const FIELDS = ['name', 'email', 'phone', 'job_title', 'organization_id', 'status'] as const;

function startingValues(contact: Contact | undefined, defaults: ContactDefaults | undefined): Values {
  if (contact) {
    return {
      name: contact.name,
      email: contact.email ?? '',
      phone: contact.phone ?? '',
      job_title: contact.job_title ?? '',
      organization_id: contact.organization_id,
      status: contact.status,
    };
  }
  return {
    name: '',
    email: '',
    phone: '',
    job_title: '',
    organization_id: defaults?.organization_id ?? null,
    status: defaults?.status ?? 'lead',
  };
}

export function ContactForm({ contact, defaults, onClose, onSaved }: Props) {
  const organizations = useOrganizations();
  const save = useSaveContact(contact?.id);
  const items = useMemo(
    () => (organizations.data ?? []).map((o) => ({ value: o.id, label: o.name, hint: o.industry })),
    [organizations.data],
  );

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: startingValues(contact, defaults),
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({
        name: values.name.trim(),
        email: blankToNull(values.email),
        phone: blankToNull(values.phone),
        job_title: blankToNull(values.job_title),
        organization_id: values.organization_id,
        status: values.status,
      });
      toast.success(contact ? 'Changes saved' : 'Contact added');
      onSaved?.(saved);
      onClose();
    } catch (error) {
      showSaveError(error, form.setError, FIELDS);
    }
  });

  return (
    <RecordDialog
      title={contact ? 'Edit contact' : 'Add contact'}
      description={
        contact
          ? `Change ${contact.name}'s details.`
          : 'A person you deal with: a lead, a qualified contact or a customer.'
      }
      initialFocusId="contact-name"
      onClose={onClose}
    >
      <form className={formStyles.form} onSubmit={submit} noValidate>
        <Field id="contact-name" label="Name" required error={errors.name?.message} wide>
          <input
            id="contact-name"
            className="input"
            autoComplete="off"
            aria-invalid={Boolean(errors.name) || undefined}
            {...form.register('name')}
          />
        </Field>
        <Field id="contact-email" label="Email" error={errors.email?.message}>
          <input
            id="contact-email"
            className="input"
            type="email"
            autoComplete="off"
            aria-invalid={Boolean(errors.email) || undefined}
            {...form.register('email')}
          />
        </Field>
        <Field id="contact-phone" label="Phone">
          <input id="contact-phone" className="input" type="tel" autoComplete="off" {...form.register('phone')} />
        </Field>
        <Field id="contact-title" label="Job title">
          <input id="contact-title" className="input" autoComplete="off" {...form.register('job_title')} />
        </Field>
        <Field
          id="contact-org"
          labelId="contact-org-label"
          label="Organization"
          error={errors.organization_id?.message}
        >
          <Controller
            control={form.control}
            name="organization_id"
            render={({ field }) => (
              <Picker
                id="contact-org"
                labelId="contact-org-label"
                items={items}
                value={field.value}
                onChange={field.onChange}
                placeholder="No organization"
                emptyText="No organizations match."
                clearLabel="No organization"
              />
            )}
          />
        </Field>
        <Field
          id="contact-status"
          labelId="contact-status-label"
          label="Status"
          required
          error={errors.status?.message}
          wide
        >
          <div className={formStyles.segmented} role="radiogroup" aria-labelledby="contact-status-label">
            {STATUSES.map((status) => (
              <label key={status} className={formStyles.segment}>
                <input type="radio" value={status} {...form.register('status')} />
                <span>{STATUS_LABELS[status]}</span>
              </label>
            ))}
          </div>
        </Field>
        <DialogFooter saving={save.isPending} />
      </form>
    </RecordDialog>
  );
}
