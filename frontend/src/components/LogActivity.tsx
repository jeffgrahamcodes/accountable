/* The Log activity box above a contact's or deal's timeline: a type, a
   description, a date and time that defaults to now, and an optional follow-up. */

import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useLogActivity } from '../api/hooks';
import { toLocalInput } from '../lib/format';
import { ACTIVITY_FIELDS, activityInput, activitySchema, type ActivityValues, TypeChoice } from './ActivityForm';
import { showSaveError } from './formErrors';
import styles from './LogActivity.module.css';
import { Field } from './RecordDialog';

export function LogActivity({ on }: { on: { contact_id: number } | { deal_id: number } }) {
  const log = useLogActivity();
  const fresh = (type: ActivityValues['type'] = 'call'): ActivityValues => ({
    type,
    description: '',
    occurred_at: toLocalInput(new Date()),
    follow_up_date: '',
  });
  const form = useForm<ActivityValues>({ resolver: zodResolver(activitySchema), defaultValues: fresh() });
  const { errors } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    try {
      await log.mutateAsync({ ...activityInput(values), ...on });
      toast.success('Activity logged');
      form.reset(fresh(values.type));
    } catch (error) {
      showSaveError(error, form.setError, ACTIVITY_FIELDS);
    }
  });

  return (
    <form className={styles.box} onSubmit={submit} noValidate aria-labelledby="log-title">
      <div className={styles.head}>
        <h2 id="log-title" className={styles.title}>
          Log activity
        </h2>
        <span id="log-type-label" className="visually-hidden">
          Type
        </span>
        <TypeChoice labelId="log-type-label" register={form.register} />
      </div>
      <Field id="log-description" label="Description" required error={errors.description?.message}>
        <textarea
          id="log-description"
          className="input"
          rows={2}
          placeholder="What happened, or what needs to happen"
          aria-invalid={Boolean(errors.description) || undefined}
          {...form.register('description')}
        />
      </Field>
      <div className={styles.row}>
        <Field id="log-when" label="Date and time" required error={errors.occurred_at?.message}>
          <input id="log-when" className="input mono" type="datetime-local" {...form.register('occurred_at')} />
        </Field>
        <Field id="log-follow-up" label="Follow-up date" error={errors.follow_up_date?.message}>
          <input id="log-follow-up" className="input mono" type="date" {...form.register('follow_up_date')} />
        </Field>
        <button type="submit" className={`btn btn-primary ${styles.submit}`} disabled={log.isPending}>
          <Plus aria-hidden="true" />
          Log activity
        </button>
      </div>
    </form>
  );
}
