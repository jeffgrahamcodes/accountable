import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithData } from '../test/render';
import { Money } from './Money';

describe('Money', () => {
  it('shows whole US dollars with a dollar sign and thousands separators', () => {
    renderWithData(<Money value={48_499.6} />);
    expect(screen.getByText('$48,500')).toBeInTheDocument();
  });
});
