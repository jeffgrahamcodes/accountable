import { describe, expect, it } from 'vitest';
import { formatDate, formatTime, initials, longDate, mailtoHref, money, moneyShort } from './format';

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
    expect(moneyShort(0)).toBe('$0');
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
