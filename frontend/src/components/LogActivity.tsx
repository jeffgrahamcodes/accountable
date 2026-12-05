/* The Log activity box above a contact's or deal's timeline: a type, a
   description, a date and time that defaults to now, and an optional follow-up.

   "Now" means the moment it's logged, not the moment the page opened. Until the
   person changes the date and time, the field keeps up with the clock, and the
   activity is saved at the exact moment Log activity is pressed, to the second,
   so it sorts above a stage change made a few seconds before. */

import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { type ChangeEvent, type FormEvent, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useLogActivity } from '../api/hooks';
import { toLocalInput } from '../lib/format';
import { ACTIVITY_FIELDS, activityInput, activitySchema, type ActivityValues, TypeChoice } from './ActivityForm';
import { showSaveError } from './formErrors';
import styles from './LogActivity.module.css';
import { Field } from './RecordDialog';

const WHEN_ID = 'log-when';
const CLOCK_TICK_MS = 15_000;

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
  // Set once the person changes the date and time themselves.
  const timeChosen = useRef(false);

  useEffect(() => {
    const tick = setInterval(() => {
      // Leave the field alone while it has focus, so a half-typed time isn't overwritten.
      if (timeChosen.current || document.activeElement?.id === WHEN_ID) return;
      form.setValue('occurred_at', toLocalInput(new Date()));
    }, CLOCK_TICK_MS);
    return () => clearInterval(tick);
  }, [form]);

  const save = async (values: ActivityValues) => {
    const input = activityInput(values);
    if (!timeChosen.current) input.occurred_at = new Date().toISOString();
    try {
      await log.mutateAsync({ ...input, ...on });
      toast.success('Activity logged');
      timeChosen.current = false;
      form.reset(fresh(values.type));
    } catch (error) {
      showSaveError(error, form.setError, ACTIVITY_FIELDS);
    }
  };
  // timeChosen is a ref, so it's used only inside these event handlers, never while rendering.
  const submit = (event: FormEvent<HTMLFormElement>) => form.handleSubmit(save)(event);
  const occurredAt = form.register('occurred_at');
  const chooseTime = (event: ChangeEvent<HTMLInputElement>) => {
    timeChosen.current = true;
    return occurredAt.onChange(event);
  };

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
        <Field id={WHEN_ID} label="Date and time" required error={errors.occurred_at?.message}>
          <input id={WHEN_ID} className="input mono" type="datetime-local" {...occurredAt} onChange={chooseTime} />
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
