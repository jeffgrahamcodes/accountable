import { formatDate, formatTime } from '../lib/format';
import { useToday } from '../lib/meta';

/* A plain date (close and follow-up dates). short leaves out this year's year. */
export function DateText({ value, short = false, className }: { value: string; short?: boolean; className?: string }) {
  const today = useToday();
  return (
    <time dateTime={value} className={className ? `mono ${className}` : 'mono'}>
      {formatDate(value, today, { short })}
    </time>
  );
}

/* A moment, shown in local time: Today, 10:30 AM */
export function TimeText({ value, className }: { value: string; className?: string }) {
  const today = useToday();
  return (
    <time dateTime={value} className={className}>
      {formatTime(value, today)}
    </time>
  );
}
