/* The top bar's search box (search.md): cmdk inside a Radix popover, like the
   pickers. cmdk's own filtering is off, because the backend has already matched
   and ordered the results.

   Up and Down move the highlight, which starts on the first result, and Enter
   or a click opens it. Escape closes the results, and a second Escape clears
   the box. */

import { Command } from 'cmdk';
import { Briefcase, Building2, Search, Users } from 'lucide-react';
import { Popover } from 'radix-ui';
import { type KeyboardEvent, type ReactNode, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { type Found, SHORTEST, useSearch } from '../api/search';
import { EmptyState } from './EmptyState';
import styles from './SearchBox.module.css';
import { StageChip } from './StageChip';
import { StatusChip } from './StatusChip';

interface Result {
  value: string;
  path: string;
  name: string;
  details: ReactNode;
}

function groups(found: Found): { heading: string; icon: typeof Building2; results: Result[] }[] {
  return [
    {
      heading: 'Organizations',
      icon: Building2,
      results: found.organizations.map((o) => ({
        value: `organization-${o.id}`,
        path: `/organizations/${o.id}`,
        name: o.name,
        details: o.industry,
      })),
    },
    {
      heading: 'Contacts',
      icon: Users,
      results: found.contacts.map((c) => ({
        value: `contact-${c.id}`,
        path: `/contacts/${c.id}`,
        name: c.name,
        details: (
          <>
            {c.organization_name}
            <StatusChip status={c.status} />
          </>
        ),
      })),
    },
    {
      heading: 'Deals',
      icon: Briefcase,
      results: found.deals.map((d) => ({
        value: `deal-${d.id}`,
        path: `/deals/${d.id}`,
        name: d.name,
        details: (
          <>
            {d.organization_name}
            <StageChip stage={d.stage} />
          </>
        ),
      })),
    },
  ].filter((group) => group.results.length > 0);
}

export function SearchBox() {
  const navigate = useNavigate();
  const field = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState('');
  const found = useSearch(text);

  const shown = found ? groups(found) : [];
  const values = shown.flatMap((group) => group.results.map((result) => result.value));
  const ready = text.trim().length >= SHORTEST;
  const nothingFound = found !== undefined && values.length === 0;
  const showing = open && ready && (values.length > 0 || nothingFound);

  const type = (next: string) => {
    setText(next);
    setOpen(true);
  };
  const choose = (path: string) => {
    navigate(path);
    setText('');
    setOpen(false);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (showing) setOpen(false);
    else setText('');
  };

  return (
    <Command
      shouldFilter={false}
      value={values.includes(highlight) ? highlight : (values[0] ?? '')}
      onValueChange={setHighlight}
      label="Search organizations, contacts and deals"
      className={styles.search}
    >
      <Popover.Root open={showing} onOpenChange={setOpen}>
        <Popover.Anchor asChild>
          <div ref={field} className={styles.field}>
            <Search aria-hidden="true" className={styles.icon} />
            <Command.Input
              value={text}
              onValueChange={type}
              onKeyDown={onKeyDown}
              onClick={() => setOpen(true)}
              placeholder="Search organizations, contacts and deals"
              aria-label="Search organizations, contacts and deals"
              className={`input ${styles.input}`}
            />
          </div>
        </Popover.Anchor>
        <Popover.Content
          align="start"
          sideOffset={6}
          className={styles.results}
          // Focus stays in the box while the results show, and the box handles Escape itself.
          onOpenAutoFocus={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            if (field.current?.contains(event.target as Node)) event.preventDefault();
          }}
        >
          <Command.List className={styles.list}>
            {shown.map(({ heading, icon: Icon, results }) => (
              <Command.Group key={heading} heading={heading} className={styles.group}>
                {results.map((result) => (
                  <Command.Item
                    key={result.value}
                    value={result.value}
                    onSelect={() => choose(result.path)}
                    className={styles.item}
                  >
                    <Icon aria-hidden="true" className={styles.kind} />
                    <span className={styles.name}>{result.name}</span>
                    <span className={styles.details}>{result.details}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            ))}
            {nothingFound ? (
              <EmptyState compact>No organizations, contacts or deals match "{found?.text}".</EmptyState>
            ) : null}
          </Command.List>
        </Popover.Content>
      </Popover.Root>
    </Command>
  );
}
