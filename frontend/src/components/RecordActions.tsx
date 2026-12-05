import { Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router';

/* Edit and Delete in a record page's header. */
export function RecordActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={onEdit}>
        <Pencil aria-hidden="true" />
        Edit
      </button>
      <button type="button" className="btn btn-secondary" onClick={onDelete}>
        <Trash2 aria-hidden="true" />
        Delete
      </button>
    </>
  );
}

export function MissingRecord({ what, back }: { what: string; back: { to: string; label: string } }) {
  return (
    <div className="missing">
      <h1 style={{ fontSize: 28, fontWeight: 600 }}>{what} not found</h1>
      <p style={{ marginTop: 8, color: 'var(--ink-muted)' }}>
        It may have been deleted.{' '}
        <Link className="link" to={back.to}>
          {back.label}
        </Link>
      </p>
    </div>
  );
}
