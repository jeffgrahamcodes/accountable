import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ThemeToggle } from './ThemeToggle';

const root = document.documentElement;

describe('ThemeToggle', () => {
  it('offers dark mode in light mode, and switches to it', async () => {
    render(<ThemeToggle />);
    await userEvent.click(screen.getByRole('button', { name: 'Dark mode' }));
    expect(root).toHaveAttribute('data-theme', 'dark');
    expect(screen.getByRole('button', { name: 'Light mode' })).toBeInTheDocument();
  });

  it('offers light mode in dark mode, and switches back', async () => {
    root.setAttribute('data-theme', 'dark');
    render(<ThemeToggle />);
    await userEvent.click(screen.getByRole('button', { name: 'Light mode' }));
    expect(root).not.toHaveAttribute('data-theme');
    expect(screen.getByRole('button', { name: 'Dark mode' })).toBeInTheDocument();
  });
});
