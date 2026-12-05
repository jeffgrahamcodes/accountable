import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { StageKey } from '../api/types';
import { renderWithData } from '../test/render';
import styles from './Chips.module.css';
import { LateLabel } from './LateLabel';
import { StageChip } from './StageChip';
import { StageProgress } from './StageProgress';
import { StatusChip } from './StatusChip';

describe('StageChip', () => {
  it("shows the stage's label from the server", () => {
    renderWithData(
      <>
        <StageChip stage="negotiation" />
        <StageChip stage="won" variant="dot" />
      </>,
    );
    expect(screen.getByText('Negotiation')).toBeInTheDocument();
    expect(screen.getByText('Won')).toBeInTheDocument();
  });
});

describe('StatusChip', () => {
  it("shows each contact status's label", () => {
    renderWithData(
      <>
        <StatusChip status="lead" />
        <StatusChip status="qualified" />
        <StatusChip status="customer" />
      </>,
    );
    expect(screen.getByText('Lead')).toBeInTheDocument();
    expect(screen.getByText('Qualified')).toBeInTheDocument();
    expect(screen.getByText('Customer')).toBeInTheDocument();
  });
});

describe('LateLabel', () => {
  it('says Late', () => {
    renderWithData(<LateLabel />);
    expect(screen.getByText('Late')).toBeInTheDocument();
  });
});

describe('StageProgress', () => {
  const steps = () => within(screen.getByRole('list', { name: 'Stage' })).getAllByRole('listitem');
  const reached = () => steps().filter((step) => step.classList.contains(styles.reached));

  it('shows the six stages in order, marking the current one', () => {
    renderWithData(<StageProgress stage="proposal" />);
    expect(steps().map((step) => step.textContent)).toEqual([
      'New',
      'Qualified',
      'Proposal',
      'Negotiation',
      'Won',
      'Lost',
    ]);
    expect(steps().filter((step) => step.getAttribute('aria-current') === 'step')).toEqual([
      screen.getByText('Proposal'),
    ]);
  });

  it.each<[StageKey, string[]]>([
    ['new', ['New']],
    ['proposal', ['New', 'Qualified', 'Proposal']],
    ['won', ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won']],
    ['lost', ['Lost']],
  ])('shows how far a deal at %s has come', (stage, upTo) => {
    renderWithData(<StageProgress stage={stage} />);
    expect(reached().map((step) => step.textContent)).toEqual(upTo);
  });
});
