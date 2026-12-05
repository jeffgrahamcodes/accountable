import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Dashboard } from '../api/types';
import { renderWithData } from '../test/render';
import { WonLostBars } from './WonLostBars';

type Month = Dashboard['months'][number];

const month = (key: string, won: number, lost: number, current = false): Month => ({
  month: key,
  current,
  revenue: won * 20_000,
  won,
  lost,
});

const MONTHS: Month[] = [
  month('2026-01', 3, 1),
  month('2026-02', 0, 2),
  month('2026-03', 2, 2),
  month('2026-04', 4, 1),
  month('2026-05', 1, 3),
  month('2026-06', 3, 0),
  month('2026-07', 2, 1),
  month('2026-08', 3, 2),
  month('2026-09', 5, 1),
  month('2026-10', 4, 2),
  month('2026-11', 3, 1),
  month('2026-12', 1, 0, true),
];

/* jsdom does no layout, so every element is 0px wide and Recharts would draw
   nothing. Give elements the width a browser would. */
beforeEach(() => {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(340);
});
afterEach(() => vi.restoreAllMocks());

/* Queries inside the chart itself: Recharts also keeps a hidden copy of the
   last text it measured in the page. */
const chart = () => within(screen.getByRole('application'));

/* The tooltip's text, which shows the month in bold and then its figures. */
const tip = (monthName: string) => screen.getByText(monthName).parentElement;

describe('WonLostBars', () => {
  it('has a legend for won and lost', () => {
    renderWithData(<WonLostBars months={MONTHS} />);
    const legend = screen.getByText('Won').parentElement;
    expect(legend).toHaveTextContent('WonLost');
  });

  it('labels every other month, counting back from the current one so it always has a label', () => {
    renderWithData(<WonLostBars months={MONTHS} />);
    for (const name of ['Feb', 'Apr', 'Jun', 'Aug', 'Oct', 'Dec']) {
      expect(chart().getByText(name)).toBeInTheDocument();
    }
    for (const name of ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Nov']) {
      expect(chart().queryByText(name)).not.toBeInTheDocument();
    }
  });

  it('keeps the current month labelled when there is an even number of months', () => {
    renderWithData(<WonLostBars months={MONTHS.slice(1)} />);
    expect(chart().getByText('Dec')).toBeInTheDocument();
    expect(chart().getByText('Oct')).toBeInTheDocument();
    expect(chart().queryByText('Nov')).not.toBeInTheDocument();
  });

  it('steps through the months from the keyboard, showing the deals won and lost in each', async () => {
    renderWithData(<WonLostBars months={MONTHS} />);
    await userEvent.tab();
    expect(await screen.findByText('January 2026')).toBeInTheDocument();
    expect(tip('January 2026')).toHaveTextContent('January 20263 won, 1 lost');

    await userEvent.keyboard('{ArrowRight}');
    expect(tip('February 2026')).toHaveTextContent('February 20260 won, 2 lost');

    await userEvent.keyboard('{ArrowRight>10/}');
    expect(tip('December 2026, so far')).toHaveTextContent('December 2026, so far1 won, 0 lost');
  });
});
