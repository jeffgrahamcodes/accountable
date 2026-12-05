import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithData } from '../test/render';
import { DateText, TimeText } from './DateText';

// Today is Dec 3, 2026 (the test META).

describe('DateText', () => {
  it('shows a date in full, keeping the machine-readable date', () => {
    renderWithData(<DateText value="2026-12-18" />);
    expect(screen.getByText('Dec 18, 2026')).toHaveAttribute('datetime', '2026-12-18');
  });

  it("leaves out this year's year when short, but keeps another year's", () => {
    renderWithData(
      <>
        <DateText value="2026-12-18" short />
        <DateText value="2027-01-15" short />
      </>,
    );
    expect(screen.getByText('Dec 18')).toBeInTheDocument();
    expect(screen.getByText('Jan 15, 2027')).toBeInTheDocument();
  });
});

describe('TimeText', () => {
  /* Local times, so they read the same in any time zone. */
  const at = (month: number, day: number, hour: number, minute: number) =>
    new Date(2026, month - 1, day, hour, minute).toISOString();

  it('shows a moment as Today, Yesterday or its date, with the local time', () => {
    renderWithData(
      <>
        <TimeText value={at(12, 3, 10, 30)} />
        <TimeText value={at(12, 2, 16, 15)} />
        <TimeText value={at(11, 28, 14, 0)} />
      </>,
    );
    expect(screen.getByText('Today, 10:30 AM')).toHaveAttribute('datetime', at(12, 3, 10, 30));
    expect(screen.getByText('Yesterday, 4:15 PM')).toBeInTheDocument();
    expect(screen.getByText('Nov 28, 2:00 PM')).toBeInTheDocument();
  });
});
