import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useContact, useTimeline } from '../api/hooks';
import type { ContactDetail } from '../api/types';
import { ContactForm } from '../components/ContactForm';
import { DealForm } from '../components/DealForm';
import { DeleteDialog } from '../components/DeleteDialog';
import { LogActivity } from '../components/LogActivity';
import { Money } from '../components/Money';
import { PageHeader } from '../components/PageHeader';
import { MissingRecord, RecordActions } from '../components/RecordActions';
import { RecordWho } from '../components/RecordWho';
import { StageChip } from '../components/StageChip';
import { StatusChip } from '../components/StatusChip';
import { Timeline } from '../components/Timeline';
import { EmailLink } from './Contacts';
import { CloseDate } from './Deals';
import styles from './Page.module.css';

export function ContactPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const query = useContact(id);
  const timeline = useTimeline('contact', id);
  const [dialog, setDialog] = useState<'edit' | 'delete' | 'deal' | null>(null);

  if (query.isError) return <MissingRecord what="Contact" back={{ to: '/contacts', label: 'Back to contacts' }} />;
  const contact = query.data;
  if (!contact) return null;

  return (
    <>
      <PageHeader
        crumb={{ to: '/contacts', label: 'Contacts' }}
        title={contact.name}
        actions={<RecordActions onEdit={() => setDialog('edit')} onDelete={() => setDialog('delete')} />}
      >
        <div className={styles.subline}>
          {contact.job_title ? <span>{contact.job_title}</span> : null}
          {contact.job_title && contact.organization_id ? <span className={styles.sep} /> : null}
          {contact.organization_id ? (
            <Link to={`/organizations/${contact.organization_id}`}>{contact.organization_name}</Link>
          ) : null}
          <StatusChip status={contact.status} />
        </div>
        <RecordWho who={contact} />
      </PageHeader>

      <div className={styles.record}>
        <div className={styles.column}>
          <ContactDetails contact={contact} />

          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>
                Deals<span className={styles.count}>{contact.deals.length}</span>
              </h2>
              <button type="button" className="btn btn-secondary btn-small" onClick={() => setDialog('deal')}>
                <Plus aria-hidden="true" />
                Add deal
              </button>
            </div>
            {contact.deals.length ? (
              <table className={styles.mini}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Stage</th>
                    <th className={styles.num}>Value</th>
                    <th className={styles.num}>Close date</th>
                  </tr>
                </thead>
                <tbody>
                  {contact.deals.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <Link to={`/deals/${d.id}`}>{d.name}</Link>
                      </td>
                      <td>
                        <StageChip stage={d.stage} />
                      </td>
                      <td className={styles.num}>
                        <Money value={d.value} />
                      </td>
                      <td className={styles.num}>
                        <CloseDate deal={d} short />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className={styles.none}>Not the main contact on any deal.</p>
            )}
          </section>
        </div>

        <div className={styles.column}>
          <section className={styles.panel}>
            <LogActivity on={{ contact_id: id }} />
            <Timeline entries={timeline.data} self={{ kind: 'contact', id }} />
          </section>
        </div>
      </div>

      {dialog === 'edit' ? <ContactForm contact={contact} onClose={() => setDialog(null)} /> : null}
      {dialog === 'delete' ? (
        <DeleteDialog
          target={{ kind: 'contact', id, name: contact.name }}
          onClose={() => setDialog(null)}
          onDeleted={() => navigate('/contacts')}
        />
      ) : null}
      {dialog === 'deal' ? (
        <DealForm
          defaults={contact.organization_id ? { organization_id: contact.organization_id, contact_id: id } : undefined}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}

function ContactDetails({ contact }: { contact: ContactDetail }) {
  return (
    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <h2 className={styles.panelTitle}>Details</h2>
      </div>
      <dl className={styles.details}>
        <dt>Email</dt>
        <dd>{contact.email ? <EmailLink email={contact.email} /> : <span className={styles.none}>None</span>}</dd>
        <dt>Phone</dt>
        <dd>
          {contact.phone ? <span className="mono">{contact.phone}</span> : <span className={styles.none}>None</span>}
        </dd>
        <dt>Organization</dt>
        <dd>
          {contact.organization_id ? (
            <Link className={styles.cellLink} to={`/organizations/${contact.organization_id}`}>
              {contact.organization_name}
            </Link>
          ) : (
            <span className={styles.none}>No organization</span>
          )}
        </dd>
        <dt>Job title</dt>
        <dd>{contact.job_title ?? <span className={styles.none}>None</span>}</dd>
      </dl>
    </section>
  );
}
