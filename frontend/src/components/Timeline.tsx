/* A timeline: activities and stage changes, newest first. Rolled-up entries
   link to the record they're on: "on Harbor Point: annual subscription" or
   "with Dana Ruiz". Each entry's time is followed by who logged it or moved the
   deal. Activities can be edited, deleted and marked done. */

import { addDays, format, parseISO } from 'date-fns';
import { ArrowRight, Check, Pencil, Trash2 } from 'lucide-react';
import { Checkbox } from 'radix-ui';
import { useState } from 'react';
import { Link } from 'react-router';
import { useToggleFollowUp } from '../api/hooks';
import type { ActivityEntry, RecordRef, StageKey, TimelineEntry } from '../api/types';
import { formatDate } from '../lib/format';
import { useStages, useToday } from '../lib/meta';
import { ActivityForm, TYPE_ICONS, TYPE_LABELS } from './ActivityForm';
import { TimeText } from './DateText';
import { DeleteDialog } from './DeleteDialog';
import { EmptyState } from './EmptyState';
import { StageDot } from './StageChip';
import styles from './Timeline.module.css';

export function recordPath(record: RecordRef): string {
  return `/${record.kind}s/${record.id}`;
}

export function RecordLink({ record, word = true }: { record: RecordRef; word?: boolean }) {
  return (
    <>
      {word ? (record.kind === 'deal' ? 'on ' : 'with ') : null}
      <Link className={styles.rec} to={recordPath(record)}>
        {record.name}
      </Link>
    </>
  );
}

export function StageMove({ from, to }: { from: StageKey; to: StageKey }) {
  const { label } = useStages();
  return (
    <span className={styles.move}>
      Moved from <StageDot stage={from} label={label(from)} /> to <StageDot stage={to} label={label(to)} />
    </span>
  );
}

export function EntryIcon({ entry }: { entry: TimelineEntry }) {
  const Icon = entry.kind === 'activity' ? TYPE_ICONS[entry.type] : ArrowRight;
  return (
    <span className={styles.icon} title={entry.kind === 'activity' ? TYPE_LABELS[entry.type] : 'Stage change'}>
      <Icon aria-hidden="true" />
    </span>
  );
}

export function EntryText({ entry }: { entry: TimelineEntry }) {
  if (entry.kind === 'stage_change') return <StageMove from={entry.from_stage} to={entry.to_stage} />;
  return <>{entry.description}</>;
}

/* "Today, 10:30 AM · Priya Shah". The sample data's entries show no name. */
export function EntryWhen({ entry, className }: { entry: TimelineEntry; className?: string }) {
  return (
    <span className={className ? `${styles.when} ${className}` : styles.when}>
      <TimeText value={entry.at} className={styles.time} />
      {entry.by ? <span className={styles.by}> · {entry.by}</span> : null}
    </span>
  );
}

export function entryKindLabel(entry: TimelineEntry): string {
  return entry.kind === 'activity' ? TYPE_LABELS[entry.type] : 'Stage change';
}

const STATE_LABELS = { overdue: 'Overdue', due: 'Due', later: '', done: 'Done' } as const;
const DUE_DAYS = 7;

/** A follow-up's state once it's unticked, before the server says so. The same
    rule as backend/accountable/activities.py: overdue before today, due from
    today to today plus 7, later after that. */
function openState(day: string, today: string): 'overdue' | 'due' | 'later' {
  if (day < today) return 'overdue';
  return day <= format(addDays(parseISO(today), DUE_DAYS), 'yyyy-MM-dd') ? 'due' : 'later';
}

function FollowUpLine({ entry }: { entry: ActivityEntry }) {
  const today = useToday();
  const toggle = useToggleFollowUp(entry.id);
  if (!entry.follow_up_date) return null;
  // A change being saved shows at once; if the save fails, the saved state shows again.
  const done = toggle.isPending && toggle.variables !== undefined ? toggle.variables : entry.done;
  let state = entry.follow_up_state ?? 'later';
  if (done !== entry.done) state = done ? 'done' : openState(entry.follow_up_date, today);
  return (
    <div className={`${styles.followUp} ${styles[state]}`}>
      <Checkbox.Root
        className="check"
        checked={done}
        onCheckedChange={(checked) => toggle.mutate(checked === true)}
        aria-label={done ? `Mark not done: ${entry.description}` : `Mark done: ${entry.description}`}
      >
        <Checkbox.Indicator>
          <Check aria-hidden="true" />
        </Checkbox.Indicator>
      </Checkbox.Root>
      <span>
        Follow up <span className="mono">{formatDate(entry.follow_up_date, today, { short: true })}</span>
      </span>
      {STATE_LABELS[state] ? <span className={styles.state}>{STATE_LABELS[state]}</span> : null}
    </div>
  );
}

interface Props {
  entries: TimelineEntry[] | undefined;
  /** The record whose page this is; entries on other records are rolled up and link to them. */
  self: { kind: 'organization' | 'contact' | 'deal'; id: number };
}

export function Timeline({ entries, self }: Props) {
  const [editing, setEditing] = useState<ActivityEntry | null>(null);
  const [deleting, setDeleting] = useState<ActivityEntry | null>(null);

  if (!entries) return <p className={styles.loading}>Loading the timeline</p>;
  if (entries.length === 0) {
    return <EmptyState compact>No activity yet. Log a call, email or note to start the timeline.</EmptyState>;
  }
  return (
    <>
      <ol className={styles.list} aria-label="Timeline">
        {entries.map((entry) => {
          const rolledUp = !(entry.record.kind === self.kind && entry.record.id === self.id);
          return (
            <li key={entry.key} className={styles.entry} data-kind={entry.kind}>
              <EntryIcon entry={entry} />
              <div className={styles.body}>
                <div className={styles.text}>
                  <EntryText entry={entry} />
                </div>
                <div className={styles.meta}>
                  {entryKindLabel(entry)}
                  {rolledUp ? (
                    <>
                      {' '}
                      <RecordLink record={entry.record} />
                    </>
                  ) : null}
                </div>
                {entry.kind === 'activity' ? <FollowUpLine entry={entry} /> : null}
              </div>
              <div className={styles.side}>
                <EntryWhen entry={entry} className={styles.sideWhen} />
                {entry.kind === 'activity' ? (
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Edit ${TYPE_LABELS[entry.type].toLowerCase()}: ${entry.description}`}
                      onClick={() => setEditing(entry)}
                    >
                      <Pencil aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      aria-label={`Delete ${TYPE_LABELS[entry.type].toLowerCase()}: ${entry.description}`}
                      onClick={() => setDeleting(entry)}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {editing ? <ActivityForm activity={editing} onClose={() => setEditing(null)} /> : null}
      {deleting ? (
        <DeleteDialog
          target={{ kind: 'activity', id: deleting.id, type: deleting.type, at: deleting.at }}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </>
  );
}
