import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Dashboard } from '../api/types';
import { renderWithData } from '../test/render';
import { RevenueLine } from './RevenueLine';

type Month = Dashboard['months'][number];

const month = (key: string, revenue: number, won: number, current = false): Month => ({
  month: key,
  current,
  revenue,
  won,
  lost: 0,
});

const MONTHS: Month[] = [
  month('2026-01', 42_000, 3),
  month('2026-02', 0, 0),
  month('2026-03', 31_500, 2),
  month('2026-04', 58_000, 4),
  month('2026-05', 12_000, 1),
  month('2026-06', 47_250, 3),
  month('2026-07', 22_000, 2),
  month('2026-08', 39_900, 3),
  month('2026-09', 96_000, 5),
  month('2026-10', 61_000, 4),
  month('2026-11', 54_500, 3),
  month('2026-12', 18_500, 1, true),
];

/* jsdom does no layout, so every element is 0px wide and Recharts would draw
   nothing. Give elements the width a browser would. */
beforeEach(() => {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(720);
});
afterEach(() => vi.restoreAllMocks());

/* Queries inside the chart itself: Recharts also keeps a hidden copy of the
   last text it measured in the page. */
const chart = () => within(screen.getByRole('application'));

/* The tooltip's text, which shows the month in bold and then its figures. */
const tip = (monthName: string) => screen.getByText(monthName).parentElement;

describe('RevenueLine', () => {
  it('labels every month, and shortens the money on its axis', () => {
    renderWithData(<RevenueLine months={MONTHS} />);
    for (const name of ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']) {
      expect(chart().getByText(name)).toBeInTheDocument();
    }
    expect(chart().getByText('$0')).toBeInTheDocument();
    expect(chart().getByText('$50k')).toBeInTheDocument();
    expect(chart().getByText('$100k')).toBeInTheDocument();
  });

  it('labels the highest month with its amount, and the current month with what it has so far', () => {
    renderWithData(<RevenueLine months={MONTHS} />);
    expect(chart().getByText('$96,000')).toBeInTheDocument();
    expect(chart().getByText('$18,500 so far')).toBeInTheDocument();
  });

  it('leaves the current month out of the highest, even when it is already ahead', () => {
    const ahead = [...MONTHS.slice(0, -1), month('2026-12', 120_000, 6, true)];
    renderWithData(<RevenueLine months={ahead} />);
    expect(chart().getByText('$96,000')).toBeInTheDocument();
    expect(chart().getByText('$120,000 so far')).toBeInTheDocument();
    expect(chart().queryByText('$120,000')).not.toBeInTheDocument();
  });

  it('draws just the axes, without failing, when it has no months', () => {
    renderWithData(<RevenueLine months={[]} />);
    expect(chart().queryByText(/\$\d/)).not.toBeInTheDocument();
    expect(chart().queryByText(/so far/)).not.toBeInTheDocument();
  });

  it('shows the month, the exact amount and the deals won when a month is hovered', async () => {
    renderWithData(<RevenueLine months={MONTHS} />);
    const september = Number(chart().getByText('Sep').getAttribute('x'));
    fireEvent.mouseMove(screen.getByRole('application'), { clientX: september, clientY: 150 });
    expect(await screen.findByText('September 2026')).toBeInTheDocument();
    expect(tip('September 2026')).toHaveTextContent('September 2026$96,000 won, 5 deals');
  });

  it('steps through the months from the keyboard, saying when a month is not over yet', async () => {
    renderWithData(<RevenueLine months={MONTHS} />);
    await userEvent.tab();
    expect(screen.getByRole('application')).toHaveFocus();
    expect(await screen.findByText('January 2026')).toBeInTheDocument();
    expect(tip('January 2026')).toHaveTextContent('January 2026$42,000 won, 3 deals');

    await userEvent.keyboard('{ArrowRight}');
    expect(tip('February 2026')).toHaveTextContent('February 2026$0 won, 0 deals');

    await userEvent.keyboard('{ArrowRight>10/}');
    expect(tip('December 2026, so far')).toHaveTextContent('December 2026, so far$18,500 won, 1 deal');
  });
});
