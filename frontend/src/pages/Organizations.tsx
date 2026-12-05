import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useOrganizations } from '../api/hooks';
import type { Organization } from '../api/types';
import { type DataColumn, DataTable } from '../components/DataTable';
import { DeleteDialog } from '../components/DeleteDialog';
import { Money } from '../components/Money';
import { OrganizationForm } from '../components/OrganizationForm';
import { PageHeader } from '../components/PageHeader';
import { money } from '../lib/format';
import { rowText } from '../lib/rowText';
import styles from './Page.module.css';

export function websiteLabel(website: string): string {
  return website.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

export function WebsiteLink({ website }: { website: string }) {
  return (
    <a className={styles.website} href={website} target="_blank" rel="noopener noreferrer">
      {websiteLabel(website)}
    </a>
  );
}

const columns: DataColumn<Organization>[] = [
  {
    id: 'name',
    header: 'Name',
    width: 'minmax(220px, 2.2fr)',
    cell: (o) => <span className={styles.nameCell}>{o.name}</span>,
    sortValue: (o) => o.name,
  },
  {
    id: 'industry',
    header: 'Industry',
    width: 'minmax(140px, 1.3fr)',
    cell: (o) => o.industry,
    sortValue: (o) => o.industry,
  },
  {
    id: 'website',
    header: 'Website',
    width: 'minmax(170px, 1.5fr)',
    cell: (o) => (o.website ? <WebsiteLink website={o.website} /> : null),
    sortValue: (o) => (o.website ? websiteLabel(o.website) : null),
  },
  {
    id: 'contacts',
    header: 'Contacts',
    width: '100px',
    align: 'right',
    cell: (o) => <span className="mono">{o.contact_count}</span>,
    sortValue: (o) => o.contact_count,
    sort: 'number',
  },
  {
    id: 'open_deals',
    header: 'Open deals',
    width: '110px',
    align: 'right',
    cell: (o) => <span className="mono">{o.open_deal_count}</span>,
    sortValue: (o) => o.open_deal_count,
    sort: 'number',
  },
  {
    id: 'open_value',
    header: 'Open value',
    width: '140px',
    align: 'right',
    cell: (o) => <Money value={o.open_value} />,
    sortValue: (o) => o.open_value,
    sort: 'number',
  },
];

const byName = (a: Organization, b: Organization) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
const text = (o: Organization) =>
  rowText([
    o.name,
    o.industry,
    o.website && websiteLabel(o.website),
    o.contact_count,
    o.open_deal_count,
    money(o.open_value),
  ]);

export function Organizations() {
  const navigate = useNavigate();
  const organizations = useOrganizations();
  const [editing, setEditing] = useState<Organization | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Organization | null>(null);

  return (
    <div className={styles.tablePage}>
      <PageHeader
        title="Organizations"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            <Plus aria-hidden="true" />
            Add organization
          </button>
        }
      />
      <DataTable
        rows={organizations.data ?? []}
        loading={!organizations.data}
        columns={columns}
        rowKey={(o) => o.id}
        rowLabel={(o) => o.name}
        text={text}
        noun={{ one: 'organization', many: 'organizations' }}
        defaultOrder={byName}
        onOpen={(o) => navigate(`/organizations/${o.id}`)}
        onEdit={setEditing}
        onDelete={setDeleting}
      />
      {editing ? (
        <OrganizationForm organization={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />
      ) : null}
      {deleting ? (
        <DeleteDialog
          target={{ kind: 'organization', id: deleting.id, name: deleting.name }}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}

export function OrganizationLink({ id, name }: { id: number | null; name: string | null }) {
  if (id === null || !name) return null;
  return (
    <Link className={styles.cellLink} to={`/organizations/${id}`}>
      {name}
    </Link>
  );
}
