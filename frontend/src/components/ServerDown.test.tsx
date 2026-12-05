import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ServerDown } from './ServerDown';

describe('ServerDown', () => {
  it("alerts that the server can't be reached, and says what to do", () => {
    render(<ServerDown />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Can't reach the Accountable server. Check your internet connection, then refresh.",
    );
  });
});
