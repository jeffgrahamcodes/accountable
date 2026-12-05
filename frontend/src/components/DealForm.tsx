import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown } from 'lucide-react';
import { useMemo } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useContacts, useOrganizations, useSaveDeal } from '../api/hooks';
import type { Deal, DealDetail, StageKey } from '../api/types';
import { isOpenStage, STAGE_KEYS } from '../api/types';
import type { Stages } from '../lib/meta';
import { useStages, useToday } from '../lib/meta';
import { MAX_VALUE, parseMoney } from '../lib/validation';
import { showSaveError } from './formErrors';
import { Picker } from './Picker';
import { DialogFooter, Field, formStyles, RecordDialog } from './RecordDialog';

export interface DealDefaults {
  organization_id?: number | null;
  contact_id?: number | null;
  stage?: StageKey;
}

interface Props {
  deal?: Deal;
  defaults?: DealDefaults;
  onClose: () => void;
  onSaved?: (deal: DealDetail) => void;
}

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name'),
  organization_id: z
    .number()
    .nullable()
    .refine((v) => v !== null, 'Pick an organization'),
  contact_id: z.number().nullable(),
  stage: z.enum(STAGE_KEYS, { error: 'Pick a stage' }),
  value: z
    .string()
    .refine((v) => parseMoney(v) !== null, 'Enter a value in US dollars, such as 48,500')
    .refine((v) => (parseMoney(v) ?? 0) <= MAX_VALUE, 'Enter a value from $0 to $10,000,000'),
  probability: z
    .string()
    .refine((v) => /^\d{1,3}$/.test(v.trim()) && Number(v) <= 100, 'Enter a probability from 0 to 100'),
  close_date: z.string().min(1, 'Enter a close date'),
});

type Values = z.input<typeof schema>;
type Output = z.output<typeof schema>;
type DealFormApi = UseFormReturn<Values, unknown, Output>;
const FIELDS = ['name', 'organization_id', 'contact_id', 'stage', 'value', 'probability', 'close_date'] as const;

function startingValues(
  deal: Deal | undefined,
  defaults: DealDefaults | undefined,
  stages: Stages,
  today: string,
): Values {
  if (deal) {
    return {
      name: deal.name,
      organization_id: deal.organization_id,
      contact_id: deal.contact_id,
      stage: deal.stage,
      value: deal.value.toLocaleString('en-US'),
      probability: String(deal.probability),
      close_date: deal.close_date,
    };
  }
  const stage = defaults?.stage ?? 'new';
  return {
    name: '',
    organization_id: defaults?.organization_id ?? null,
    contact_id: defaults?.contact_id ?? null,
    stage,
    value: '',
    probability: String(stages.probability(stage)),
    close_date: isOpenStage(stage) ? '' : today,
  };
}

export function DealForm({ deal, defaults, onClose, onSaved }: Props) {
  const stages = useStages();
  const today = useToday();
  const save = useSaveDeal(deal?.id);

  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(schema),
    defaultValues: startingValues(deal, defaults, stages, today),
  });
  const { errors } = form.formState;
  const stage = useWatch({ control: form.control, name: 'stage' });

  // Picking a stage fills in its usual probability, and for Won or Lost today's date.
  const pickStage = (next: StageKey) => {
    form.setValue('stage', next);
    form.setValue('probability', String(stages.probability(next)), { shouldValidate: form.formState.isSubmitted });
    if (!isOpenStage(next)) form.setValue('close_date', today, { shouldValidate: form.formState.isSubmitted });
  };

  const submit = form.handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({
        name: values.name.trim(),
        organization_id: values.organization_id,
        contact_id: values.contact_id,
        stage: values.stage,
        value: parseMoney(values.value)!,
        probability: Number(values.probability),
        close_date: values.close_date,
      });
      toast.success(deal ? 'Changes saved' : 'Deal added');
      onSaved?.(saved);
      onClose();
    } catch (error) {
      showSaveError(error, form.setError, FIELDS);
    }
  });

  const closed = !isOpenStage(stage);
  return (
    <RecordDialog
      title={deal ? 'Edit deal' : 'Add deal'}
      description={deal ? `Change ${deal.name}.` : 'A potential sale. Its stage sets the usual probability of close.'}
      initialFocusId="deal-name"
      onClose={onClose}
    >
      <form className={formStyles.form} onSubmit={submit} noValidate>
        <Field id="deal-name" label="Name" required error={errors.name?.message} wide>
          <input
            id="deal-name"
            className="input"
            autoComplete="off"
            placeholder="Harbor Point: annual subscription"
            aria-invalid={Boolean(errors.name) || undefined}
            {...form.register('name')}
          />
        </Field>
        <OrganizationAndContactFields form={form} deal={deal} />
        <Field id="deal-stage" label="Stage" required error={errors.stage?.message}>
          <div className="select">
            <select
              id="deal-stage"
              className="input"
              value={stage}
              onChange={(e) => pickStage(e.target.value as StageKey)}
            >
              {stages.list.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" />
          </div>
        </Field>
        <Field id="deal-value" label="Value" required error={errors.value?.message}>
          <input
            id="deal-value"
            className="input mono"
            inputMode="numeric"
            autoComplete="off"
            placeholder="$48,500"
            aria-invalid={Boolean(errors.value) || undefined}
            {...form.register('value')}
          />
        </Field>
        <Field id="deal-probability" label="Probability (%)" error={errors.probability?.message}>
          <input
            id="deal-probability"
            className="input mono"
            inputMode="numeric"
            autoComplete="off"
            disabled={closed}
            aria-invalid={Boolean(errors.probability) || undefined}
            {...form.register('probability')}
          />
        </Field>
        <Field
          id="deal-close"
          label={closed ? 'Close date' : 'Expected close date'}
          required
          error={errors.close_date?.message}
        >
          <input
            id="deal-close"
            className="input mono"
            type="date"
            aria-invalid={Boolean(errors.close_date) || undefined}
            {...form.register('close_date')}
          />
        </Field>
        <DialogFooter saving={save.isPending} />
      </form>
    </RecordDialog>
  );
}

/* The deal's organization, and its main contact picked from that organization's contacts. */
function OrganizationAndContactFields({ form, deal }: { form: DealFormApi; deal?: Deal }) {
  const organizations = useOrganizations();
  const contacts = useContacts();
  const { errors } = form.formState;
  const organizationId = useWatch({ control: form.control, name: 'organization_id' });

  const organizationItems = useMemo(
    () => (organizations.data ?? []).map((o) => ({ value: o.id, label: o.name, hint: o.industry })),
    [organizations.data],
  );
  // The main contact list shows only the chosen organization's contacts.
  const contactItems = useMemo(() => {
    if (organizationId === null) return [];
    const theirs = (contacts.data ?? []).filter((c) => c.organization_id === organizationId);
    const items = theirs.map((c) => ({ value: c.id, label: c.name, hint: c.job_title }));
    // A main contact who has since moved organization stays on the deal.
    if (deal?.contact_id && deal.organization_id === organizationId && !theirs.some((c) => c.id === deal.contact_id)) {
      items.unshift({ value: deal.contact_id, label: deal.contact_name ?? 'Main contact', hint: null });
    }
    return items;
  }, [contacts.data, organizationId, deal]);

  const pickOrganization = (next: number | null) => {
    form.setValue('organization_id', next, { shouldValidate: form.formState.isSubmitted });
    const contactId = form.getValues('contact_id');
    if (contactId === null) return;
    // The deal's own main contact stays with the deal's own organization, even if
    // they've since moved organization (decision 3), as the backend keeps them.
    const keptOnDeal = deal?.contact_id === contactId && deal.organization_id === next;
    const worksThere = (contacts.data ?? []).some((c) => c.id === contactId && c.organization_id === next);
    if (!keptOnDeal && !worksThere) form.setValue('contact_id', null);
  };

  return (
    <>
      <Field
        id="deal-org"
        labelId="deal-org-label"
        label="Organization"
        required
        error={errors.organization_id?.message}
      >
        <Controller
          control={form.control}
          name="organization_id"
          render={({ field }) => (
            <Picker
              id="deal-org"
              labelId="deal-org-label"
              items={organizationItems}
              value={field.value}
              onChange={pickOrganization}
              placeholder="Search organizations"
              emptyText="No organizations match."
              invalid={Boolean(errors.organization_id)}
            />
          )}
        />
      </Field>
      <Field id="deal-contact" labelId="deal-contact-label" label="Main contact" error={errors.contact_id?.message}>
        <Controller
          control={form.control}
          name="contact_id"
          render={({ field }) => (
            <Picker
              id="deal-contact"
              labelId="deal-contact-label"
              items={contactItems}
              value={field.value}
              onChange={field.onChange}
              placeholder={organizationId === null ? 'Pick an organization first' : 'No main contact'}
              emptyText={organizationId === null ? 'Pick an organization first.' : 'No contacts at this organization.'}
              clearLabel="No main contact"
            />
          )}
        />
      </Field>
    </>
  );
}
