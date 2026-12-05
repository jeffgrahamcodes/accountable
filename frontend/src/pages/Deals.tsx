import { Plus } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useDeals } from '../api/hooks';
import type { Deal } from '../api/types';
import { isOpenStage } from '../api/types';
import { type DataColumn, DataTable, type FilterOption } from '../components/DataTable';
import { DateText } from '../components/DateText';
import { DealForm } from '../components/DealForm';
import { DeleteDialog } from '../components/DeleteDialog';
import { LateLabel } from '../components/LateLabel';
import { Money } from '../components/Money';
import { PageHeader } from '../components/PageHeader';
import { StageChip } from '../components/StageChip';
import { formatDate, money } from '../lib/format';
import { useStages, useToday } from '../lib/meta';
import { rowText } from '../lib/rowText';
import { ContactLink } from './Contacts';
import { OrganizationLink } from './Organizations';
import styles from './Page.module.css';

export function CloseDate({ deal, short = false }: { deal: Pick<Deal, 'close_date' | 'late'>; short?: boolean }) {
  return (
    <span className={styles.dateCell}>
      {deal.late ? <LateLabel /> : null}
      <DateText value={deal.close_date} short={short} className={deal.late ? styles.lateDate : undefined} />
    </span>
  );
}

const filters: FilterOption<Deal>[] = [
  { key: 'open', label: 'Open', noun: 'open deals', test: (d) => isOpenStage(d.stage) },
  { key: 'won', label: 'Won', noun: 'won deals', test: (d) => d.stage === 'won' },
  { key: 'lost', label: 'Lost', noun: 'lost deals', test: (d) => d.stage === 'lost' },
  { key: 'all', label: 'All', noun: 'deals', test: () => true },
];

// Close date, soonest first, so late deals sit at the top.
const byCloseDate = (a: Deal, b: Deal) => a.close_date.localeCompare(b.close_date) || a.name.localeCompare(b.name);

export function Deals() {
  const navigate = useNavigate();
  const deals = useDeals();
  const stages = useStages();
  const today = useToday();
  const [filter, setFilter] = useState('open');
  const [editing, setEditing] = useState<Deal | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Deal | null>(null);

  const columns = useMemo<DataColumn<Deal>[]>(
    () => [
      {
        id: 'name',
        header: 'Name',
        width: 'minmax(220px, 2.2fr)',
        cell: (d) => <span className={styles.nameCell}>{d.name}</span>,
        sortValue: (d) => d.name,
      },
      {
        id: 'organization',
        header: 'Organization',
        width: 'minmax(160px, 1.5fr)',
        cell: (d) => <OrganizationLink id={d.organization_id} name={d.organization_name} />,
        sortValue: (d) => d.organization_name,
      },
      {
        id: 'contact',
        header: 'Main contact',
        width: 'minmax(130px, 1.2fr)',
        cell: (d) => <ContactLink id={d.contact_id} name={d.contact_name} />,
        sortValue: (d) => d.contact_name,
      },
      {
        id: 'stage',
        header: 'Stage',
        width: '130px',
        cell: (d) => <StageChip stage={d.stage} />,
        sortValue: (d) => stages.list.findIndex((s) => s.key === d.stage),
        sort: 'number',
      },
      {
        id: 'value',
        header: 'Value',
        width: '120px',
        align: 'right',
        cell: (d) => <Money value={d.value} />,
        sortValue: (d) => d.value,
        sort: 'number',
      },
      {
        id: 'probability',
        header: 'Probability',
        width: '100px',
        align: 'right',
        cell: (d) => <span className="mono">{d.probability}%</span>,
        sortValue: (d) => d.probability,
        sort: 'number',
      },
      {
        id: 'close_date',
        header: 'Close date',
        width: '170px',
        align: 'right',
        cell: (d) => <CloseDate deal={d} />,
        sortValue: (d) => d.close_date,
      },
    ],
    [stages],
  );

  const text = useCallback(
    (d: Deal) =>
      rowText([
        d.name,
        d.organization_name,
        d.contact_name,
        stages.label(d.stage),
        money(d.value),
        `${d.probability}%`,
        formatDate(d.close_date, today),
        d.late && 'Late',
      ]),
    [stages, today],
  );

  return (
    <div className={styles.tablePage}>
      <PageHeader
        title="Deals"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            <Plus aria-hidden="true" />
            Add deal
          </button>
        }
      />
      <DataTable
        rows={deals.data ?? []}
        loading={!deals.data}
        columns={columns}
        rowKey={(d) => d.id}
        rowLabel={(d) => d.name}
        text={text}
        noun={{ one: 'deal', many: 'deals' }}
        defaultOrder={byCloseDate}
        onOpen={(d) => navigate(`/deals/${d.id}`)}
        onEdit={setEditing}
        onDelete={setDeleting}
        filter={{ label: 'Filter by stage', options: filters, value: filter, onChange: setFilter }}
        searchAll={{ label: 'Search all deals', onClick: () => setFilter('all') }}
      />
      {editing ? <DealForm deal={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} /> : null}
      {deleting ? (
        <DeleteDialog
          target={{ kind: 'deal', id: deleting.id, name: deleting.name }}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </div>
  );
}
