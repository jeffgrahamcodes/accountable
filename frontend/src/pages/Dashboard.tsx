/* The dashboard (mockup A): the summary line and four figures, the revenue line
   beside the follow-ups, then the bar chart, the funnel and the open pipeline,
   then recent activity across the full width. */

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useDashboard, useMarkFollowUpDone } from '../api/hooks';
import { DealForm } from '../components/DealForm';
import { FigureTile } from '../components/FigureTile';
import { PageHeader } from '../components/PageHeader';
import styles from '../dashboard/Dashboard.module.css';
import { FollowUps } from '../dashboard/FollowUps';
import { Funnel } from '../dashboard/Funnel';
import { OpenPipeline, OpenTheBoard } from '../dashboard/OpenPipeline';
import { RecentActivity } from '../dashboard/RecentActivity';
import { RevenueLine } from '../dashboard/RevenueLine';
import { WonLostBars } from '../dashboard/WonLostBars';
import { longDate, money, monthLong, plural } from '../lib/format';

export function Dashboard() {
  const dashboard = useDashboard();
  const markDone = useMarkFollowUpDone();
  const [adding, setAdding] = useState(false);
  const d = dashboard.data;

  const header = (
    <PageHeader
      title="Dashboard"
      summary={
        d
          ? `${longDate(d.today)}. ${plural(d.summary.overdue, 'follow-up')} overdue, ${d.summary.due} due this week.`
          : undefined
      }
      actions={
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" />
          Add deal
        </button>
      }
    />
  );
  if (!d) return header;

  const current = d.months.at(-1);
  return (
    <>
      {header}
      <section className={styles.figures} aria-label="Key figures">
        <FigureTile
          label="Open pipeline"
          value={money(d.open_pipeline.value)}
          sub={plural(d.open_pipeline.count, 'open deal')}
        />
        <FigureTile label="Expected revenue" value={money(d.expected_revenue)} sub="Value times probability" />
        <FigureTile
          label="Won this month"
          value={money(d.won_this_month.value)}
          sub={plural(d.won_this_month.count, 'deal')}
        />
        <FigureTile
          label="Win rate"
          value={d.win_rate.percent === null ? '0%' : `${d.win_rate.percent}%`}
          sub={
            d.win_rate.closed
              ? `${d.win_rate.won} of ${d.win_rate.closed} closed, last 12 months`
              : 'No deals closed in the last 12 months'
          }
        />
      </section>

      <div className={styles.layout}>
        <section className={`${styles.panel} ${styles.revenue}`} aria-labelledby="revenue-title">
          <div className={styles.panelHead}>
            <h2 id="revenue-title" className={styles.panelTitle}>
              Revenue won, last 12 months
            </h2>
            {current ? (
              <span className={styles.note}>{monthLong(current.month).split(' ')[0]} so far is dashed</span>
            ) : null}
          </div>
          <RevenueLine months={d.months} />
        </section>

        <section className={`${styles.panel} ${styles.followups}`} aria-labelledby="followups-title">
          <div className={styles.panelHead}>
            <h2 id="followups-title" className={styles.panelTitle}>
              Follow-ups
            </h2>
            <span className={styles.note}>
              {d.summary.overdue} overdue, {d.summary.due} due
            </span>
          </div>
          <FollowUps groups={d.follow_ups} onDone={(item) => markDone.mutate(item.id)} />
        </section>

        <section className={`${styles.panel} ${styles.bars}`} aria-labelledby="bars-title">
          <div className={styles.panelHead}>
            <h2 id="bars-title" className={styles.panelTitle}>
              Deals won and lost, last 12 months
            </h2>
          </div>
          <WonLostBars months={d.months} />
        </section>

        <section className={`${styles.panel} ${styles.funnel}`} aria-labelledby="funnel-title">
          <div className={styles.panelHead}>
            <h2 id="funnel-title" className={styles.panelTitle}>
              Value reaching each stage
            </h2>
          </div>
          <p className={styles.note} style={{ margin: '-10px 0 16px' }}>
            Open deals and deals closed in the last 12 months
          </p>
          <Funnel rows={d.funnel} />
        </section>

        <section className={`${styles.panel} ${styles.pipe}`} aria-labelledby="pipe-title">
          <div className={styles.panelHead}>
            <h2 id="pipe-title" className={styles.panelTitle}>
              Open pipeline by stage
            </h2>
            <OpenTheBoard />
          </div>
          <OpenPipeline rows={d.open_by_stage} />
        </section>

        <section className={`${styles.panel} ${styles.recent}`} aria-labelledby="recent-title">
          <div className={styles.panelHead}>
            <h2 id="recent-title" className={styles.panelTitle}>
              Recent activity
            </h2>
          </div>
          <RecentActivity entries={d.recent} />
        </section>
      </div>

      {adding ? <DealForm onClose={() => setAdding(false)} /> : null}
    </>
  );
}
