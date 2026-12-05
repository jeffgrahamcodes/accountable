import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Dashboard } from '../api/types';
import { renderWithData } from '../test/render';
import { Funnel } from './Funnel';

const ROWS: Dashboard['funnel'] = [
  { stage: 'new', count: 42, value: 1_200_000 },
  { stage: 'qualified', count: 30, value: 900_000 },
  { stage: 'proposal', count: 18, value: 600_000 },
  { stage: 'negotiation', count: 9, value: 300_000 },
  { stage: 'won', count: 1, value: 120_000 },
];

describe('Funnel', () => {
  it('shows each stage from New to Won with its value, its count and its share of the first', () => {
    renderWithData(<Funnel rows={ROWS} />);
    const expected = [
      ['New: $1,200,000, 42 deals', '42 deals', '$1,200,000', '100%'],
      ['Qualified: $900,000, 30 deals', '30 deals', '$900,000', '75%'],
      ['Proposal: $600,000, 18 deals', '18 deals', '$600,000', '50%'],
      ['Negotiation: $300,000, 9 deals', '9 deals', '$300,000', '25%'],
      ['Won: $120,000, 1 deal', '1 deal', '$120,000', '10%'],
    ];
    for (const [title, count, value, share] of expected) {
      const row = within(screen.getByTitle(title));
      expect(row.getByText(count)).toBeInTheDocument();
      expect(row.getByText(value)).toBeInTheDocument();
      expect(row.getByText(share)).toBeInTheDocument();
    }
  });

  it('shows 0% for every stage when no deal has any value', () => {
    const empty = ROWS.map((row) => ({ ...row, count: 0, value: 0 }));
    renderWithData(<Funnel rows={empty} />);
    expect(screen.getAllByText('0%')).toHaveLength(5);
    expect(screen.getAllByText('$0')).toHaveLength(5);
    expect(screen.getAllByText('0 deals')).toHaveLength(5);
  });

  it('draws no bars, without failing, when it has no stages', () => {
    renderWithData(<Funnel rows={[]} />);
    expect(screen.getByTestId('funnel')).toBeEmptyDOMElement();
  });
});
