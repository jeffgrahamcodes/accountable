import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithData } from '../test/render';
import { FigureTile } from './FigureTile';

describe('FigureTile', () => {
  it('groups a figure with its label and the line under it', () => {
    renderWithData(<FigureTile label="Open pipeline" value="$482,000" sub="23 open deals" />);
    expect(screen.getByRole('group', { name: 'Open pipeline' })).toHaveTextContent(
      'Open pipeline$482,00023 open deals',
    );
  });

  it('reads the same as a plain block inside a panel, with no line under it', () => {
    renderWithData(<FigureTile plain label="Probability" value="50%" />);
    expect(screen.getByRole('group', { name: 'Probability' })).toHaveTextContent(/^Probability50%$/);
  });
});
