import { zodResolver } from '@hookform/resolvers/zod';
import { Mail, Phone, StickyNote } from 'lucide-react';
import type { UseFormRegister } from 'react-hook-form';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useUpdateActivity } from '../api/hooks';
import type { ActivityEntry, ActivityType } from '../api/types';
import { ACTIVITY_TYPES } from '../api/types';
import { toLocalInput } from '../lib/format';
import { showSaveError } from './formErrors';
import { DialogFooter, Field, formStyles, RecordDialog } from './RecordDialog';

export const TYPE_LABELS: Record<ActivityType, string> = { note: 'Note', call: 'Call', email: 'Email' };
export const TYPE_ICONS = { note: StickyNote, call: Phone, email: Mail };

export const activitySchema = z.object({
  type: z.enum(ACTIVITY_TYPES, { error: 'Pick a type: note, call or email' }),
  description: z.string().trim().min(1, 'Enter a description'),
  occurred_at: z.string().refine((v) => v !== '' && !Number.isNaN(new Date(v).getTime()), 'Enter a date and time'),
  follow_up_date: z.string(),
});

export type ActivityValues = z.infer<typeof activitySchema>;
export const ACTIVITY_FIELDS = ['type', 'description', 'occurred_at', 'follow_up_date'] as const;

export function activityInput(values: ActivityValues) {
  return {
    type: values.type,
    description: values.description.trim(),
    occurred_at: new Date(values.occurred_at).toISOString(),
    follow_up_date: values.follow_up_date || null,
  };
}

export function TypeChoice({ labelId, register }: { labelId: string; register: UseFormRegister<ActivityValues> }) {
  return (
    <div className={formStyles.segmented} role="radiogroup" aria-labelledby={labelId}>
      {ACTIVITY_TYPES.map((type) => {
        const Icon = TYPE_ICONS[type];
        return (
          <label key={type} className={formStyles.segment}>
            <input type="radio" value={type} {...register('type')} />
            <span>
              <Icon aria-hidden="true" />
              {TYPE_LABELS[type]}
            </span>
          </label>
        );
      })}
    </div>
  );
}

/* Editing an activity: everything except the record it's on. */
export function ActivityForm({ activity, onClose }: { activity: ActivityEntry; onClose: () => void }) {
  const update = useUpdateActivity();
  const form = useForm<ActivityValues>({
    resolver: zodResolver(activitySchema),
    defaultValues: {
      type: activity.type,
      description: activity.description,
      occurred_at: toLocalInput(activity.at),
      follow_up_date: activity.follow_up_date ?? '',
    },
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    try {
      await update.mutateAsync({ id: activity.id, patch: activityInput(values) });
      toast.success('Changes saved');
      onClose();
    } catch (error) {
      showSaveError(error, form.setError, ACTIVITY_FIELDS);
    }
  });

  return (
    <RecordDialog
      title={`Edit ${TYPE_LABELS[activity.type].toLowerCase()}`}
      description={`${activity.record.kind === 'deal' ? 'On' : 'With'} ${activity.record.name}.`}
      initialFocusId="activity-description"
      onClose={onClose}
    >
      <form className={formStyles.form} onSubmit={submit} noValidate>
        <Field id="activity-type" labelId="activity-type-label" label="Type" required wide>
          <TypeChoice labelId="activity-type-label" register={form.register} />
        </Field>
        <Field id="activity-description" label="Description" required error={errors.description?.message} wide>
          <textarea
            id="activity-description"
            className="input"
            rows={3}
            aria-invalid={Boolean(errors.description) || undefined}
            {...form.register('description')}
          />
        </Field>
        <Field id="activity-when" label="Date and time" required error={errors.occurred_at?.message}>
          <input id="activity-when" className="input mono" type="datetime-local" {...form.register('occurred_at')} />
        </Field>
        <Field id="activity-follow-up" label="Follow-up date" error={errors.follow_up_date?.message}>
          <input id="activity-follow-up" className="input mono" type="date" {...form.register('follow_up_date')} />
        </Field>
        <DialogFooter saving={update.isPending} />
      </form>
    </RecordDialog>
  );
}
