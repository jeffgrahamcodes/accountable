/* One table for Organizations, Contacts and Deals.
   - TanStack Table sorts and searches; TanStack Virtual draws only the rows on screen.
   - Search matches any text the row shows, ignoring case.
   - Sort cycles ascending, descending, then the default order.
   - The count sits in the heading; the filter buttons show their counts. */

import {
  type ColumnDef,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, Pencil, Search, Trash2 } from 'lucide-react';
import { type KeyboardEvent, type MouseEvent, type ReactNode, useMemo, useRef, useState } from 'react';
import { wholeNumber } from '../lib/format';
import { matches } from '../lib/rowText';
import styles from './DataTable.module.css';
import { EmptyState } from './EmptyState';

export interface DataColumn<T> {
  id: string;
  header: string;
  /** A CSS grid track, such as "minmax(200px, 2fr)" or "120px". */
  width: string;
  align?: 'right';
  cell: (row: T) => ReactNode;
  /** The value to sort by; leave it out for a column that doesn't sort. */
  sortValue?: (row: T) => string | number | null;
  sort?: 'text' | 'number';
}

export interface FilterOption<T> {
  key: string;
  label: string;
  /** How the empty state names these records, such as "open deals". */
  noun: string;
  test: (row: T) => boolean;
}

interface Props<T> {
  rows: T[];
  columns: DataColumn<T>[];
  rowKey: (row: T) => number;
  rowLabel: (row: T) => string;
  text: (row: T) => string;
  noun: { one: string; many: string };
  defaultOrder: (a: T, b: T) => number;
  onOpen: (row: T) => void;
  onEdit: (row: T) => void;
  onDelete: (row: T) => void;
  filter?: { label: string; options: FilterOption<T>[]; value: string; onChange: (key: string) => void };
  /** Offered when a search finds nothing in the chosen filter. */
  searchAll?: { label: string; onClick: () => void };
  loading?: boolean;
}

const ROW_HEIGHT = 44;

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  rowLabel,
  text,
  noun,
  defaultOrder,
  onOpen,
  onEdit,
  onDelete,
  filter,
  searchAll,
  loading = false,
}: Props<T>) {
  const [query, setQuery] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const ordered = useMemo(() => [...rows].sort(defaultOrder), [rows, defaultOrder]);
  const texts = useMemo(() => new Map(ordered.map((row) => [rowKey(row), text(row)])), [ordered, rowKey, text]);
  const searched = useMemo(
    () => (query.trim() ? ordered.filter((row) => matches(texts.get(rowKey(row)) ?? '', query)) : ordered),
    [ordered, texts, rowKey, query],
  );
  const chosen = filter?.options.find((o) => o.key === filter.value);
  const filtered = useMemo(() => (chosen ? ordered.filter(chosen.test) : ordered), [ordered, chosen]);

  const columnDefs = useMemo<ColumnDef<T>[]>(
    () => [
      ...columns.map((c): ColumnDef<T> => ({
        id: c.id,
        accessorFn: (row) => c.sortValue?.(row) ?? undefined,
        enableSorting: Boolean(c.sortValue),
        sortingFn: c.sort === 'number' ? 'basic' : 'alphanumeric',
        sortUndefined: 'last',
      })),
      { id: '_search', accessorFn: (row) => texts.get(rowKey(row)) ?? '' },
    ],
    [columns, texts, rowKey],
  );

  const table = useReactTable({
    data: filtered,
    columns: columnDefs,
    state: { sorting, globalFilter: query },
    onSortingChange: setSorting,
    getRowId: (row) => String(rowKey(row)),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getColumnCanGlobalFilter: (column) => column.id === '_search',
    globalFilterFn: (row, columnId, value: string) => matches(String(row.getValue(columnId)), value),
    sortDescFirst: false,
    enableSortingRemoval: true,
    enableMultiSort: false,
  });
  const shown = table.getRowModel().rows;

  const virtualizer = useVirtualizer({
    count: shown.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });

  const template = [...columns.map((c) => c.width), '84px'].join(' ');
  const count = shown.length;
  const heading = `${wholeNumber(count)} ${count === 1 ? noun.one : noun.many}`;

  const isOwnControl = (event: MouseEvent | KeyboardEvent) =>
    (event.target as HTMLElement).closest('a, button, input') !== null;

  return (
    <section className={styles.panel} aria-label={noun.many}>
      <div className={styles.toolbar}>
        <h2 className={styles.count} aria-live="polite">
          {loading ? `Loading ${noun.many}` : heading}
        </h2>
        {filter ? (
          <div className={styles.filters} role="group" aria-label={filter.label}>
            {filter.options.map((option) => {
              const n = searched.filter(option.test).length;
              return (
                <button
                  key={option.key}
                  type="button"
                  className={styles.filter}
                  aria-pressed={option.key === filter.value}
                  onClick={() => filter.onChange(option.key)}
                >
                  {option.label} <span className={styles.filterCount}>{wholeNumber(n)}</span>
                </button>
              );
            })}
          </div>
        ) : null}
        <label className={styles.search}>
          <Search aria-hidden="true" />
          <input
            type="search"
            className="input"
            placeholder={`Search ${noun.many}`}
            aria-label={`Search ${noun.many}`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      <div className={styles.scroll} ref={scrollRef}>
        <table className={styles.table} aria-rowcount={count + 1}>
          <thead className={styles.thead}>
            <tr className={styles.headRow} style={{ gridTemplateColumns: template }}>
              {columns.map((c) => {
                const column = table.getColumn(c.id)!;
                const sorted = column.getIsSorted();
                const align = c.align === 'right' ? styles.right : '';
                return (
                  <th
                    key={c.id}
                    className={`${styles.th} ${align}`}
                    aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}
                  >
                    {c.sortValue ? (
                      <button type="button" className={styles.sortButton} onClick={column.getToggleSortingHandler()}>
                        {c.header}
                        {sorted === 'asc' ? <ArrowUp aria-hidden="true" /> : null}
                        {sorted === 'desc' ? <ArrowDown aria-hidden="true" /> : null}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
              <th className={styles.th}>
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className={styles.tbody} style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map((item) => {
              const row = shown[item.index];
              const record = row.original;
              const label = rowLabel(record);
              return (
                <tr
                  key={row.id}
                  className={styles.row}
                  style={{ gridTemplateColumns: template, transform: `translateY(${item.start}px)` }}
                  tabIndex={0}
                  aria-rowindex={item.index + 2}
                  onClick={(event) => {
                    if (!isOwnControl(event)) onOpen(record);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !isOwnControl(event)) onOpen(record);
                  }}
                >
                  {columns.map((c) => (
                    <td key={c.id} className={`${styles.td} ${c.align === 'right' ? styles.right : ''}`}>
                      {c.cell(record)}
                    </td>
                  ))}
                  <td className={`${styles.td} ${styles.actions}`}>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Edit ${label}`}
                      onClick={() => onEdit(record)}
                    >
                      <Pencil aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      aria-label={`Delete ${label}`}
                      onClick={() => onDelete(record)}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!loading && count === 0 ? (
          <NoRows
            what={chosen?.noun ?? noun.many}
            query={query}
            searchAll={searchAll}
            matchesOutsideFilter={chosen !== undefined && chosen.key !== 'all' && searched.length > 0}
          />
        ) : null}
      </div>
    </section>
  );
}

interface NoRowsProps {
  /** How to name the records, such as "open deals". */
  what: string;
  query: string;
  searchAll?: { label: string; onClick: () => void };
  /** Whether the search finds some record outside the chosen filter. */
  matchesOutsideFilter: boolean;
}

function NoRows({ what, query, searchAll, matchesOutsideFilter }: NoRowsProps) {
  const search = query.trim();
  if (!search) return <EmptyState>No {what} yet.</EmptyState>;
  return (
    <EmptyState>
      No {what} match "{search}".
      {searchAll && matchesOutsideFilter ? (
        <div className={styles.emptyAction}>
          <button type="button" className="btn btn-secondary" onClick={searchAll.onClick}>
            {searchAll.label}
          </button>
        </div>
      ) : null}
    </EmptyState>
  );
}
