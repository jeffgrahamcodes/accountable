import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithData } from '../test/render';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('shows the title, the summary line, the main action and anything else it holds', () => {
    renderWithData(
      <PageHeader
        title="Dashboard"
        summary="Thursday, December 3. 2 follow-ups overdue, 3 due this week."
        actions={<button type="button">Add deal</button>}
      >
        <p>Operations Director at Harbor Point Logistics</p>
      </PageHeader>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByText('Thursday, December 3. 2 follow-ups overdue, 3 due this week.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add deal' })).toBeInTheDocument();
    expect(screen.getByText('Operations Director at Harbor Point Logistics')).toBeInTheDocument();
  });

  it("links back to the section above a record page's title", () => {
    renderWithData(<PageHeader title="Dana Ruiz" crumb={{ to: '/contacts', label: 'Contacts' }} />);
    expect(screen.getByRole('link', { name: 'Contacts' })).toHaveAttribute('href', '/contacts');
  });

  it('shows just the title when that is all it is given', () => {
    renderWithData(<PageHeader title="Pipeline" />);
    expect(screen.getByRole('banner')).toHaveTextContent(/^Pipeline$/);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
