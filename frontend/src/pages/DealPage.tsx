import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useDeal, useTimeline } from '../api/hooks';
import { isOpenStage } from '../api/types';
import { DateText } from '../components/DateText';
import { DealForm } from '../components/DealForm';
import { DeleteDialog } from '../components/DeleteDialog';
import { FigureTile } from '../components/FigureTile';
import { LateLabel } from '../components/LateLabel';
import { LogActivity } from '../components/LogActivity';
import { Money } from '../components/Money';
import { PageHeader } from '../components/PageHeader';
import { MissingRecord, RecordActions } from '../components/RecordActions';
import { RecordWho } from '../components/RecordWho';
import { StageChip } from '../components/StageChip';
import { StageProgress } from '../components/StageProgress';
import { Timeline } from '../components/Timeline';
import styles from './Page.module.css';

export function DealPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const query = useDeal(id);
  const timeline = useTimeline('deal', id);
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);

  if (query.isError) return <MissingRecord what="Deal" back={{ to: '/deals', label: 'Back to deals' }} />;
  const deal = query.data;
  if (!deal) return null;

  return (
    <>
      <PageHeader
        crumb={{ to: '/deals', label: 'Deals' }}
        title={deal.name}
        actions={<RecordActions onEdit={() => setDialog('edit')} onDelete={() => setDialog('delete')} />}
      >
        <div className={styles.subline}>
          <Link to={`/organizations/${deal.organization_id}`}>{deal.organization_name}</Link>
          <StageChip stage={deal.stage} />
          {deal.late ? <LateLabel /> : null}
        </div>
        <RecordWho who={deal} />
      </PageHeader>

      <div className={styles.record}>
        <div className={styles.column}>
          <section className={styles.panel} aria-label="Figures">
            <div className={styles.figures}>
              <FigureTile plain label="Value" value={<Money value={deal.value} />} />
              <FigureTile plain label="Probability" value={<span className="mono">{deal.probability}%</span>} />
              <FigureTile
                plain
                label="Expected revenue"
                value={
                  <Money
                    value={isOpenStage(deal.stage) ? deal.expected_revenue : deal.stage === 'won' ? deal.value : 0}
                  />
                }
              />
              <FigureTile
                plain
                label={isOpenStage(deal.stage) ? 'Expected close date' : 'Close date'}
                value={<DateText value={deal.close_date} className={deal.late ? styles.lateDate : undefined} />}
                sub={deal.late ? <LateLabel /> : undefined}
              />
            </div>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Stage</h2>
            </div>
            <StageProgress stage={deal.stage} />
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Details</h2>
            </div>
            <dl className={styles.details}>
              <dt>Main contact</dt>
              <dd>
                {deal.contact_id ? (
                  <Link className={styles.cellLink} to={`/contacts/${deal.contact_id}`}>
                    {deal.contact_name}
                  </Link>
                ) : (
                  <span className={styles.none}>No main contact</span>
                )}
              </dd>
              <dt>Organization</dt>
              <dd>
                <Link className={styles.cellLink} to={`/organizations/${deal.organization_id}`}>
                  {deal.organization_name}
                </Link>
              </dd>
            </dl>
          </section>
        </div>

        <div className={styles.column}>
          <section className={styles.panel}>
            <LogActivity on={{ deal_id: id }} />
            <Timeline entries={timeline.data} self={{ kind: 'deal', id }} />
          </section>
        </div>
      </div>

      {dialog === 'edit' ? <DealForm deal={deal} onClose={() => setDialog(null)} /> : null}
      {dialog === 'delete' ? (
        <DeleteDialog
          target={{ kind: 'deal', id, name: deal.name }}
          onClose={() => setDialog(null)}
          onDeleted={() => navigate('/deals')}
        />
      ) : null}
    </>
  );
}
