import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  browserToday,
  formatDate,
  formatTime,
  initials,
  personInitials,
  localDay,
  longDate,
  mailtoHref,
  money,
  moneyShort,
  monthLabel,
  monthLong,
  percent,
  plural,
  toLocalInput,
  wholeNumber,
} from './format';

const today = '2026-12-03';
const at = (y: number, m: number, d: number, h: number, min: number) => new Date(y, m - 1, d, h, min).toISOString();

describe('money', () => {
  it('shows as $48,500', () => {
    expect(money(48_500)).toBe('$48,500');
    expect(money(2_728_000)).toBe('$2,728,000');
    expect(money(0)).toBe('$0');
  });

  it('shortens on chart axes to $40k and $1.2M', () => {
    expect(moneyShort(40_000)).toBe('$40k');
    expect(moneyShort(1_200_000)).toBe('$1.2M');
    expect(moneyShort(400_000)).toBe('$400k');
    expect(moneyShort(2_500)).toBe('$2.5k');
    expect(moneyShort(750)).toBe('$750');
    expect(moneyShort(0)).toBe('$0');
  });
});

describe('counts', () => {
  it('show with thousands separators', () => {
    expect(wholeNumber(2_000)).toBe('2,000');
    expect(wholeNumber(7)).toBe('7');
  });

  it('take the singular for one and the plural otherwise', () => {
    expect(plural(1, 'deal')).toBe('1 deal');
    expect(plural(0, 'deal')).toBe('0 deals');
    expect(plural(2_000, 'contact')).toBe('2,000 contacts');
    expect(plural(3, 'activity', 'activities')).toBe('3 activities');
  });

  it('give percentages as whole numbers, and 0% of nothing', () => {
    expect(percent(1, 4)).toBe('25%');
    expect(percent(2, 3)).toBe('67%');
    expect(percent(0, 0)).toBe('0%');
  });
});

describe('dates', () => {
  it('show as Dec 18 this year and Jan 14, 2027 otherwise, on cards and timelines', () => {
    expect(formatDate('2026-12-18', today, { short: true })).toBe('Dec 18');
    expect(formatDate('2027-01-14', today, { short: true })).toBe('Jan 14, 2027');
    expect(formatDate('2025-11-02', today, { short: true })).toBe('Nov 2, 2025');
  });

  it('always show the year in tables', () => {
    expect(formatDate('2026-12-18', today)).toBe('Dec 18, 2026');
  });

  it('give the summary line its long date', () => {
    expect(longDate(today)).toBe('Thursday, December 3');
  });

  it('name months on charts as Jan, and in full as December 2026', () => {
    expect(monthLabel('2026-01')).toBe('Jan');
    expect(monthLong('2026-12')).toBe('December 2026');
  });

  it('take the local day of a moment', () => {
    expect(localDay(new Date(2026, 11, 3, 23, 30))).toBe('2026-12-03');
    expect(localDay(at(2026, 12, 3, 0, 15))).toBe('2026-12-03');
  });

  it('fill a date and time field in local time', () => {
    expect(toLocalInput(new Date(2026, 11, 3, 9, 5))).toBe('2026-12-03T09:05');
    expect(toLocalInput(at(2026, 12, 3, 16, 45))).toBe('2026-12-03T16:45');
  });
});

describe("the browser's today", () => {
  afterEach(() => vi.useRealTimers());

  it('is the local date, for when the server has not said yet', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 3, 23, 30));
    expect(browserToday()).toBe('2026-12-03');
  });
});

describe('timeline times', () => {
  it('show as Today, 10:30 AM, Yesterday, 4:15 PM and Nov 28, 2:00 PM', () => {
    expect(formatTime(at(2026, 12, 3, 10, 30), today)).toBe('Today, 10:30 AM');
    expect(formatTime(at(2026, 12, 2, 16, 15), today)).toBe('Yesterday, 4:15 PM');
    expect(formatTime(at(2026, 11, 28, 14, 0), today)).toBe('Nov 28, 2:00 PM');
    expect(formatTime(at(2025, 12, 30, 9, 5), today)).toBe('Dec 30, 2025, 9:05 AM');
  });

  it('work across the turn of a month', () => {
    expect(formatTime(at(2026, 11, 30, 9, 0), '2026-12-01')).toBe('Yesterday, 9:00 AM');
  });
});

describe('initials', () => {
  it('take the first and last names', () => {
    expect(initials('Dana Ruiz')).toBe('DR');
    expect(initials('Mary Ann Lee')).toBe('ML');
    expect(initials('Cher')).toBe('CH');
    expect(initials(null)).toBe('');
  });

  it("are a person's name's, or their email's first letter when they have no name", () => {
    expect(personInitials({ name: 'Priya Shah', email: 'priya@accountable.example' })).toBe('PS');
    expect(personInitials({ name: 'Cher', email: 'cher@accountable.example' })).toBe('CH');
    expect(personInitials({ name: null, email: 'jo@accountable.example' })).toBe('J');
  });
});

describe('mailto links', () => {
  it('link to the address as it is', () => {
    expect(mailtoHref('dana.ruiz@harborpoint.example')).toBe('mailto:dana.ruiz@harborpoint.example');
  });

  it("can't gain extra fields such as cc or subject", () => {
    expect(mailtoHref('dana@x.example?cc=sam@y.example')).toBe('mailto:dana@x.example%3Fcc%3Dsam@y.example');
    expect(mailtoHref('dana@x.example?subject=Hi&body=x')).not.toMatch(/[?&]/);
  });
});
