import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useOrganization, useTimeline } from '../api/hooks';
import { ContactForm } from '../components/ContactForm';
import { DealForm } from '../components/DealForm';
import { DeleteDialog } from '../components/DeleteDialog';
import { FigureTile } from '../components/FigureTile';
import { Money } from '../components/Money';
import { PageHeader } from '../components/PageHeader';
import { OrganizationForm } from '../components/OrganizationForm';
import { MissingRecord, RecordActions } from '../components/RecordActions';
import { RecordWho } from '../components/RecordWho';
import { StageChip } from '../components/StageChip';
import { StatusChip } from '../components/StatusChip';
import { Timeline } from '../components/Timeline';
import { plural } from '../lib/format';
import styles from './Page.module.css';
import { WebsiteLink } from './Organizations';

export function OrganizationPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const organization = useOrganization(id);
  const timeline = useTimeline('organization', id);
  const [dialog, setDialog] = useState<'edit' | 'delete' | 'contact' | 'deal' | null>(null);

  if (organization.isError) {
    return <MissingRecord what="Organization" back={{ to: '/organizations', label: 'Back to organizations' }} />;
  }
  const org = organization.data;
  if (!org) return null;

  return (
    <>
      <PageHeader
        crumb={{ to: '/organizations', label: 'Organizations' }}
        title={org.name}
        actions={<RecordActions onEdit={() => setDialog('edit')} onDelete={() => setDialog('delete')} />}
      >
        <div className={styles.subline}>
          {org.industry ? <span>{org.industry}</span> : null}
          {org.industry && org.website ? <span className={styles.sep} /> : null}
          {org.website ? <WebsiteLink website={org.website} /> : null}
        </div>
        <RecordWho who={org} />
      </PageHeader>

      <div className={styles.record}>
        <div className={styles.column}>
          <section className={styles.panel} aria-label="Figures">
            <div className={styles.figures}>
              <FigureTile plain label="Open deals" value={org.open_deal_count} />
              <FigureTile plain label="Open value" value={<Money value={org.open_value} />} />
              <FigureTile plain label="Expected revenue" value={<Money value={org.expected_revenue} />} />
              <FigureTile plain label="Revenue won, last 12 months" value={<Money value={org.won_value_12m} />} />
            </div>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Notes</h2>
            </div>
            {org.notes ? <p className={styles.notes}>{org.notes}</p> : <p className={styles.none}>No notes yet.</p>}
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>
                Contacts<span className={styles.count}>{org.contacts.length}</span>
              </h2>
              <button type="button" className="btn btn-secondary btn-small" onClick={() => setDialog('contact')}>
                <Plus aria-hidden="true" />
                Add contact
              </button>
            </div>
            {org.contacts.length ? (
              <table className={styles.mini}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Job title</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {org.contacts.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link to={`/contacts/${c.id}`}>{c.name}</Link>
                      </td>
                      <td>{c.job_title}</td>
                      <td>
                        <StatusChip status={c.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className={styles.none}>No contacts yet.</p>
            )}
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>
                Deals<span className={styles.count}>{org.deals.length}</span>
              </h2>
              <button type="button" className="btn btn-secondary btn-small" onClick={() => setDialog('deal')}>
                <Plus aria-hidden="true" />
                Add deal
              </button>
            </div>
            {org.deals.length ? (
              <table className={styles.mini}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Stage</th>
                    <th className={styles.num}>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {org.deals.map((d) => (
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
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className={styles.none}>No deals yet.</p>
            )}
          </section>
        </div>

        <div className={styles.column}>
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Timeline</h2>
              <span className="muted" style={{ fontSize: 12.5 }}>
                {timeline.data ? plural(timeline.data.length, 'entry', 'entries') : null}
              </span>
            </div>
            <Timeline entries={timeline.data} self={{ kind: 'organization', id }} />
          </section>
        </div>
      </div>

      {dialog === 'edit' ? <OrganizationForm organization={org} onClose={() => setDialog(null)} /> : null}
      {dialog === 'delete' ? (
        <DeleteDialog
          target={{ kind: 'organization', id, name: org.name }}
          onClose={() => setDialog(null)}
          onDeleted={() => navigate('/organizations')}
        />
      ) : null}
      {dialog === 'contact' ? <ContactForm defaults={{ organization_id: id }} onClose={() => setDialog(null)} /> : null}
      {dialog === 'deal' ? <DealForm defaults={{ organization_id: id }} onClose={() => setDialog(null)} /> : null}
    </>
  );
}
