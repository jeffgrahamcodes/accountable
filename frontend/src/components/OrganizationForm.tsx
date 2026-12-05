import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useOrganizations, useSaveOrganization } from '../api/hooks';
import type { Organization, OrganizationDetail } from '../api/types';
import { blankToNull, normalizeWebsite } from '../lib/validation';
import { showSaveError } from './formErrors';
import { DialogFooter, Field, formStyles, RecordDialog } from './RecordDialog';

interface Props {
  organization?: Organization;
  onClose: () => void;
  onSaved?: (organization: OrganizationDetail) => void;
}

interface Values {
  name: string;
  website: string;
  industry: string;
  notes: string;
}

const FIELDS = ['name', 'website', 'industry', 'notes'] as const;

function startingValues(organization: Organization | undefined): Values {
  return {
    name: organization?.name ?? '',
    website: organization?.website ?? '',
    industry: organization?.industry ?? '',
    notes: organization?.notes ?? '',
  };
}

export function OrganizationForm({ organization, onClose, onSaved }: Props) {
  const organizations = useOrganizations();
  const save = useSaveOrganization(organization?.id);

  const schema = useMemo(() => {
    const others = (organizations.data ?? []).filter((o) => o.id !== organization?.id);
    return z.object({
      // A duplicate name, in any case, is caught before anything is sent.
      name: z
        .string()
        .trim()
        .min(1, 'Enter a name')
        .superRefine((name, ctx) => {
          const existing = others.find((o) => o.name.toLowerCase() === name.toLowerCase());
          if (existing)
            ctx.addIssue({ code: 'custom', message: `An organization called ${existing.name} already exists.` });
        }),
      website: z.string().superRefine((website, ctx) => {
        const result = normalizeWebsite(website);
        if (result instanceof Error) ctx.addIssue({ code: 'custom', message: result.message });
      }),
      industry: z.string(),
      notes: z.string(),
    });
  }, [organizations.data, organization?.id]);

  const industries = useMemo(
    () => [...new Set((organizations.data ?? []).map((o) => o.industry).filter(Boolean) as string[])].sort(),
    [organizations.data],
  );

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: startingValues(organization),
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    const website = normalizeWebsite(values.website);
    try {
      const saved = await save.mutateAsync({
        name: values.name.trim(),
        website: website instanceof Error ? null : website,
        industry: blankToNull(values.industry),
        notes: blankToNull(values.notes),
      });
      toast.success(organization ? 'Changes saved' : 'Organization added');
      onSaved?.(saved);
      onClose();
    } catch (error) {
      showSaveError(error, form.setError, FIELDS, 'name');
    }
  });

  return (
    <RecordDialog
      title={organization ? 'Edit organization' : 'Add organization'}
      description={organization ? `Change ${organization.name}'s details.` : 'A company you do business with.'}
      initialFocusId="org-name"
      onClose={onClose}
    >
      <form className={formStyles.form} onSubmit={submit} noValidate>
        <Field id="org-name" label="Name" required error={errors.name?.message} wide>
          <input
            id="org-name"
            className="input"
            autoComplete="off"
            aria-invalid={Boolean(errors.name) || undefined}
            {...form.register('name')}
          />
        </Field>
        <Field id="org-website" label="Website" error={errors.website?.message}>
          <input
            id="org-website"
            className="input"
            placeholder="harborpoint.com"
            autoComplete="off"
            aria-invalid={Boolean(errors.website) || undefined}
            {...form.register('website')}
          />
        </Field>
        <Field id="org-industry" label="Industry" error={errors.industry?.message}>
          <input
            id="org-industry"
            className="input"
            list="org-industries"
            autoComplete="off"
            {...form.register('industry')}
          />
          <datalist id="org-industries">
            {industries.map((industry) => (
              <option key={industry} value={industry} />
            ))}
          </datalist>
        </Field>
        <Field id="org-notes" label="Notes" wide>
          <textarea id="org-notes" className="input" rows={3} {...form.register('notes')} />
        </Field>
        <DialogFooter saving={save.isPending} />
      </form>
    </RecordDialog>
  );
}
