import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useContacts } from '../api/hooks';
import type { Contact } from '../api/types';
import { ContactForm } from '../components/ContactForm';
import { type DataColumn, DataTable, type FilterOption } from '../components/DataTable';
import { DeleteDialog } from '../components/DeleteDialog';
import { PageHeader } from '../components/PageHeader';
import { StatusChip } from '../components/StatusChip';
import { STATUS_LABELS } from '../lib/meta';
import { rowText } from '../lib/rowText';
import { OrganizationLink } from './Organizations';
import styles from './Page.module.css';

export function EmailLink({ email }: { email: string }) {
  return (
    <a className={styles.cellLink} href={`mailto:${email}`}>
      {email}
    </a>
  );
}

export function ContactLink({ id, name }: { id: number | null; name: string | null }) {
  if (id === null || !name) return null;
  return (
    <Link className={styles.cellLink} to={`/contacts/${id}`}>
      {name}
    </Link>
  );
}

const columns: DataColumn<Contact>[] = [
  {
    id: 'name',
    header: 'Name',
    width: 'minmax(170px, 1.6fr)',
    cell: (c) => <span className={styles.nameCell}>{c.name}</span>,
    sortValue: (c) => c.name,
  },
  {
    id: 'organization',
    header: 'Organization',
    width: 'minmax(170px, 1.6fr)',
    cell: (c) => <OrganizationLink id={c.organization_id} name={c.organization_name} />,
    sortValue: (c) => c.organization_name,
  },
  { id: 'job_title', header: 'Job title', width: 'minmax(150px, 1.4fr)', cell: (c) => c.job_title, sortValue: (c) => c.job_title },
  {
    id: 'email',
    header: 'Email',
    width: 'minmax(200px, 1.9fr)',
    cell: (c) => (c.email ? <EmailLink email={c.email} /> : null),
    sortValue: (c) => c.email,
  },
  {
    id: 'phone',
    header: 'Phone',
    width: '140px',
    cell: (c) => (c.phone ? <span className="mono">{c.phone}</span> : null),
    sortValue: (c) => c.phone,
  },
  {
    id: 'status',
    header: 'Status',
    width: '110px',
    cell: (c) => <StatusChip status={c.status} />,
    sortValue: (c) => ['lead', 'qualified', 'customer'].indexOf(c.status),
    sort: 'number',
  },
];

const filters: FilterOption<Contact>[] = [
  { key: 'all', label: 'All', noun: 'contacts', test: () => true },
  { key: 'lead', label: 'Lead', noun: 'leads', test: (c) => c.status === 'lead' },
  { key: 'qualified', label: 'Qualified', noun: 'qualified contacts', test: (c) => c.status === 'qualified' },
  { key: 'customer', label: 'Customer', noun: 'customers', test: (c) => c.status === 'customer' },
];

const byName = (a: Contact, b: Contact) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
const text = (c: Contact) => rowText([c.name, c.organization_name, c.job_title, c.email, c.phone, STATUS_LABELS[c.status]]);

export function Contacts() {
  const navigate = useNavigate();
  const contacts = useContacts();
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState<Contact | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Contact | null>(null);

  return (
    <div className={styles.tablePage}>
      <PageHeader
        title="Contacts"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            <Plus aria-hidden="true" />
            Add contact
          </button>
        }
      />
      <DataTable
        rows={contacts.data ?? []}
        loading={!contacts.data}
        columns={columns}
        rowKey={(c) => c.id}
        rowLabel={(c) => c.name}
        text={text}
        noun={{ one: 'contact', many: 'contacts' }}
        defaultOrder={byName}
        onOpen={(c) => navigate(`/contacts/${c.id}`)}
        onEdit={setEditing}
        onDelete={setDeleting}
        filter={{ label: 'Filter by status', options: filters, value: filter, onChange: setFilter }}
      />
      {editing ? (
        <ContactForm
          contact={editing === 'new' ? undefined : editing}
          defaults={editing === 'new' && filter !== 'all' ? { status: filter as Contact['status'] } : undefined}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {deleting ? (
        <DeleteDialog target={{ kind: 'contact', id: deleting.id, name: deleting.name }} onClose={() => setDeleting(null)} />
      ) : null}
    </div>
  );
}
