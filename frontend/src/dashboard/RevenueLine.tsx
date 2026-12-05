/* Revenue won per month over the last 12 months: Sea Green at 2.5px over a
   light flat fill. The current month is dashed and labelled "so far"; the
   highest month is labelled with its amount. Hovering shows the exact amount. */

import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  type TooltipContentProps,
  XAxis,
  YAxis,
} from 'recharts';
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent';
import type { Dashboard } from '../api/types';
import { money, monthLabel, monthLong, moneyShort, plural } from '../lib/format';
import { useReducedMotion } from '../lib/motion';
import styles from './Dashboard.module.css';

type Month = Dashboard['months'][number];
interface Point {
  label: string;
  month: Month;
  revenue: number;
  solid: number | null;
  partial: number | null;
}

const AXIS = { fontSize: 12, fill: 'var(--ink-muted)', fontFamily: 'Instrument Sans, system-ui, sans-serif' };

function RevenueTip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as Point;
  return (
    <div className={styles.tip}>
      <b>
        {monthLong(point.month.month)}
        {point.month.current ? ', so far' : ''}
      </b>
      <span className="mono">{money(point.revenue)}</span> won, {plural(point.month.won, 'deal')}
    </div>
  );
}

// The panel is 420px tall; the chart fills what its padding and title leave.
export const CHART_HEIGHT = 336;

export function RevenueLine({ months }: { months: Month[] }) {
  const reduced = useReducedMotion();
  const last = months.length - 1;
  const data: Point[] = months.map((m, i) => ({
    label: monthLabel(m.month),
    month: m,
    revenue: m.revenue,
    solid: i < last ? m.revenue : null,
    partial: i >= last - 1 ? m.revenue : null,
  }));
  const complete = data.slice(0, last);
  const best = complete.reduce((top, p) => (p.revenue > top.revenue ? p : top), complete[0] ?? data[0]);
  const current = data[last];
  const dot = { r: 4.5, fill: 'var(--primary)', stroke: 'var(--panel)', strokeWidth: 2 };

  return (
    <div className={styles.revenueChart} data-testid="revenue-chart">
      <ResponsiveContainer width="100%" height={CHART_HEIGHT} initialDimension={{ width: 720, height: CHART_HEIGHT }}>
        <ComposedChart data={data} margin={{ top: 22, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          {/* The months sit 8px in from the ends of the grid lines, with their labels 22px below the base. */}
          <XAxis
            dataKey="label"
            tick={AXIS}
            tickLine={false}
            axisLine={{ stroke: 'var(--axis)' }}
            interval={0}
            height={28}
            tickMargin={8}
            padding={{ left: 8, right: 8 }}
          />
          <YAxis tick={AXIS} tickFormatter={moneyShort} tickLine={false} axisLine={false} width={46} tickMargin={4} />
          <Tooltip
            content={RevenueTip}
            cursor={{ stroke: 'var(--ink-faint)', strokeWidth: 1 }}
            isAnimationActive={false}
          />
          <Area
            dataKey="revenue"
            type="linear"
            stroke="none"
            fill="var(--primary)"
            fillOpacity={0.12}
            activeDot={false}
            isAnimationActive={!reduced}
            animationDuration={700}
          />
          <Line
            dataKey="solid"
            type="linear"
            stroke="var(--primary)"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={false}
            activeDot={dot}
            isAnimationActive={!reduced}
            animationDuration={700}
          />
          <Line
            dataKey="partial"
            type="linear"
            stroke="var(--primary)"
            strokeWidth={2.5}
            // Round caps lengthen each 3px dash, so the month reads as dashed, not dotted.
            strokeLinecap="round"
            strokeDasharray="3 5"
            dot={false}
            activeDot={false}
            isAnimationActive={!reduced}
            animationDuration={700}
            tooltipType="none"
          />
          {best ? (
            <ReferenceDot
              x={best.label}
              y={best.revenue}
              {...dot}
              label={{
                value: money(best.revenue),
                position: 'top',
                offset: 10,
                fill: 'var(--ink)',
                fontSize: 12,
                fontFamily: 'JetBrains Mono, monospace',
                fontWeight: 500,
              }}
            />
          ) : null}
          {current ? (
            <ReferenceDot
              x={current.label}
              y={current.revenue}
              {...dot}
              label={({ viewBox }: { viewBox?: { x?: number; y?: number } }) => (
                <text
                  x={(viewBox?.x ?? 0) - 6}
                  y={(viewBox?.y ?? 0) + 26}
                  textAnchor="end"
                  fill="var(--ink-muted)"
                  fontSize={12}
                >
                  {money(current.revenue)} so far
                </text>
              )}
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
