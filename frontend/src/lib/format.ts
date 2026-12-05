/* Money and date formats (spec: "Calls made where the intent was silent").
   "Today" and the current year come from GET /api/meta, passed in as `today`. */

import { format, parseISO, subDays } from 'date-fns';

// One formatter, made once: toLocaleString builds a new one on every call, which
// was the slowest part of redrawing a full-volume board.
const WHOLE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** $48,500 */
export function money(amount: number): string {
  return `$${WHOLE.format(Math.round(amount))}`;
}

/** 2,000 */
export function wholeNumber(amount: number): string {
  return WHOLE.format(amount);
}

/** Chart axes: $40k, $1.2M */
export function moneyShort(amount: number): string {
  if (amount >= 1_000_000) return `$${+(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `$${+(amount / 1_000).toFixed(1)}k`;
  return `$${amount}`;
}

export function percent(part: number, whole: number): string {
  if (!whole) return '0%';
  return `${Math.round((part / whole) * 100)}%`;
}

/** A plain date: Dec 18, 2026, or Dec 18 on cards and timelines when it's this year. */
export function formatDate(day: string, today: string, { short = false } = {}): string {
  const date = parseISO(day);
  if (short && day.slice(0, 4) === today.slice(0, 4)) return format(date, 'MMM d');
  return format(date, 'MMM d, yyyy');
}

/** The local date of a moment, as YYYY-MM-DD. */
export function localDay(moment: string | Date): string {
  const date = typeof moment === 'string' ? new Date(moment) : moment;
  return format(date, 'yyyy-MM-dd');
}

/** A timeline time: Today, 10:30 AM / Yesterday, 4:15 PM / Nov 28, 2:00 PM */
export function formatTime(moment: string, today: string): string {
  const date = new Date(moment);
  const day = localDay(date);
  const clock = format(date, 'h:mm a');
  if (day === today) return `Today, ${clock}`;
  if (day === format(subDays(parseISO(today), 1), 'yyyy-MM-dd')) return `Yesterday, ${clock}`;
  if (day.slice(0, 4) === today.slice(0, 4)) return `${format(date, 'MMM d')}, ${clock}`;
  return `${format(date, 'MMM d, yyyy')}, ${clock}`;
}

/** The summary line's date: Thursday, December 3 */
export function longDate(day: string): string {
  return format(parseISO(day), 'EEEE, MMMM d');
}

/** A month label for charts: Jan */
export function monthLabel(month: string): string {
  return format(parseISO(`${month}-01`), 'MMM');
}

export function monthLong(month: string): string {
  return format(parseISO(`${month}-01`), 'MMMM yyyy');
}

/** Today's local date, for when GET /api/meta hasn't answered yet. */
export function browserToday(): string {
  return localDay(new Date());
}

/** A mailto link to exactly this address. Characters that mean something in a
    mailto link, such as "?", which starts extra fields like cc or subject, are
    percent-encoded so they stay part of the address. The @ is kept as it is. */
export function mailtoHref(email: string): string {
  return `mailto:${email.split('@').map(encodeURIComponent).join('@')}`;
}

/** A value for <input type="datetime-local">, in local time. */
export function toLocalInput(moment: Date | string): string {
  const date = typeof moment === 'string' ? new Date(moment) : moment;
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

export function initials(name: string | null | undefined): string {
  if (!name) return '';
  const parts = name.trim().split(/\s+/);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2);
  return letters.toUpperCase();
}

/** A person's initials, as a main contact's, or their email's first letter when they have no name (auth.md). */
export function personInitials(person: { name: string | null; email: string }): string {
  return person.name ? initials(person.name) : person.email.charAt(0).toUpperCase();
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${WHOLE.format(count)} ${count === 1 ? one : many}`;
}
