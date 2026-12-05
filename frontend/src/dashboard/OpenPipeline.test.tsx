import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Dashboard } from '../api/types';
import { renderWithData } from '../test/render';
import { OpenPipeline, OpenTheBoard } from './OpenPipeline';

const ROWS: Dashboard['open_by_stage'] = [
  { stage: 'new', count: 4, value: 26_000, expected: 2_600 },
  { stage: 'qualified', count: 6, value: 150_000, expected: 37_500 },
  { stage: 'proposal', count: 5, value: 210_000, expected: 105_000 },
  { stage: 'negotiation', count: 0, value: 0, expected: 0 },
];

const cells = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent);

describe('OpenPipeline', () => {
  it("lists each open stage's deals, value and expected revenue, then the total", () => {
    renderWithData(<OpenPipeline rows={ROWS} />);
    const rows = screen.getAllByRole('row');
    expect(
      within(rows[0])
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Stage', 'Deals', 'Value', 'Expected']);
    expect(rows.slice(1).map(cells)).toEqual([
      ['New', '4', '$26,000', '$2,600'],
      ['Qualified', '6', '$150,000', '$37,500'],
      ['Proposal', '5', '$210,000', '$105,000'],
      ['Negotiation', '0', '$0', '$0'],
      ['All open', '15', '$386,000', '$145,100'],
    ]);
  });

  it("splits one bar by stage, marking each part that's at least a tenth with its share", () => {
    renderWithData(<OpenPipeline rows={ROWS} />);
    const bar = within(screen.getByRole('link', { name: 'Open the board' }));
    expect(bar.getByTitle('Qualified: $150,000, 6 deals')).toHaveTextContent('39%');
    expect(bar.getByTitle('Proposal: $210,000, 5 deals')).toHaveTextContent('54%');
    expect(bar.getByTitle('New: $26,000, 4 deals')).toBeEmptyDOMElement();
    expect(bar.queryByTitle(/^Negotiation/)).not.toBeInTheDocument();
  });

  it('opens the board when the bar is clicked', () => {
    renderWithData(<OpenPipeline rows={ROWS} />);
    expect(screen.getByRole('link', { name: 'Open the board' })).toHaveAttribute('href', '/pipeline');
  });
});

describe('OpenTheBoard', () => {
  it('links to the board', () => {
    renderWithData(<OpenTheBoard />);
    expect(screen.getByRole('link', { name: 'Open the board' })).toHaveAttribute('href', '/pipeline');
  });
});
