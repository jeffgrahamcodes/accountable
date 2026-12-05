/* Deals won and lost per month over the last 12 months, side by side:
   won in Sea Green, lost in Sea Mist. */

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  type TooltipContentProps,
  XAxis,
  YAxis,
} from 'recharts';
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent';
import type { Dashboard } from '../api/types';
import { monthLabel, monthLong } from '../lib/format';
import { useReducedMotion } from '../lib/motion';
import styles from './Dashboard.module.css';

type Month = Dashboard['months'][number];
const AXIS = { fontSize: 12, fill: '#456C79', fontFamily: 'Instrument Sans, system-ui, sans-serif' };

function BarsTip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  const month = (payload[0].payload as { month: Month }).month;
  return (
    <div className={styles.tip}>
      <b>
        {monthLong(month.month)}
        {month.current ? ', so far' : ''}
      </b>
      <span className="mono">{month.won}</span> won, <span className="mono">{month.lost}</span> lost
    </div>
  );
}

export function WonLostBars({ months }: { months: Month[] }) {
  const reduced = useReducedMotion();
  const data = months.map((m) => ({ label: monthLabel(m.month), month: m, won: m.won, lost: m.lost }));
  // Every other month is labelled, counting back from the current one so it always has a label.
  const labelled = data.filter((_, i) => (data.length - 1 - i) % 2 === 0).map((d) => d.label);
  return (
    <div data-testid="won-lost-chart">
      <div className={styles.legend}>
        <span>
          <i className={styles.swatch} style={{ background: 'var(--primary)' }} />
          Won
        </span>
        <span>
          <i className={styles.swatch} style={{ background: 'var(--mist)' }} />
          Lost
        </span>
      </div>
      <ResponsiveContainer width="100%" height={268} initialDimension={{ width: 340, height: 268 }}>
        <BarChart data={data} margin={{ top: 10, right: 4, bottom: 0, left: 0 }} barGap={2} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke="#E3EAEC" />
          <XAxis
            dataKey="label"
            tick={AXIS}
            tickLine={false}
            axisLine={{ stroke: '#C9D5D9' }}
            ticks={labelled}
            interval={0}
            height={28}
            tickMargin={8}
          />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} tickCount={4} width={28} />
          <Tooltip content={BarsTip} cursor={{ fill: '#F5F8F9' }} isAnimationActive={false} />
          <Bar
            dataKey="won"
            name="Won"
            fill="#06D6A0"
            radius={[4, 4, 0, 0]}
            maxBarSize={9}
            isAnimationActive={!reduced}
          />
          <Bar
            dataKey="lost"
            name="Lost"
            fill="#CDD8DB"
            radius={[4, 4, 0, 0]}
            maxBarSize={9}
            isAnimationActive={!reduced}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
