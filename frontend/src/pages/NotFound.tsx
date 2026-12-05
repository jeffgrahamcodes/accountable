import { Link } from 'react-router';
import { PageHeader } from '../components/PageHeader';
import { EmptyState } from '../components/EmptyState';

export function NotFound() {
  return (
    <>
      <PageHeader title="Page not found" />
      <EmptyState>
        There's nothing at this address.{' '}
        <Link className="link" to="/">
          Go to the dashboard
        </Link>
      </EmptyState>
    </>
  );
}
