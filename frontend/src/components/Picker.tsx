/* A searchable list: cmdk inside a Radix Popover. */

import { Command } from 'cmdk';
import { Check, ChevronDown } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, useState } from 'react';
import styles from './Picker.module.css';

export interface PickerItem {
  value: number;
  label: string;
  hint?: string | null;
}

interface Props {
  id?: string;
  labelId: string;
  items: PickerItem[];
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder: string;
  emptyText: string;
  disabled?: boolean;
  invalid?: boolean;
  /** The label of the "none" choice, for an optional field. */
  clearLabel?: string;
}

export function Picker({
  id,
  labelId,
  items,
  value,
  onChange,
  placeholder,
  emptyText,
  disabled = false,
  invalid = false,
  clearLabel,
}: Props) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const selected = items.find((item) => item.value === value);
  const choose = (next: number | null) => {
    onChange(next);
    setOpen(false);
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          // The popup holds the search box and the list. It's only in the page while open.
          aria-controls={open ? contentId : undefined}
          aria-labelledby={labelId}
          aria-invalid={invalid || undefined}
          className={`input ${styles.trigger}`}
          disabled={disabled}
        >
          {selected ? (
            <span className={styles.value}>{selected.label}</span>
          ) : (
            <span className={styles.placeholder}>{placeholder}</span>
          )}
          <ChevronDown aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Content id={contentId} align="start" sideOffset={4} className={styles.content}>
        <Command className={styles.command} loop>
          <Command.Input className={styles.search} placeholder="Search" aria-labelledby={labelId} />
          <Command.List className={styles.list}>
            <Command.Empty className={styles.empty}>{emptyText}</Command.Empty>
            {clearLabel && value !== null ? (
              <Command.Item value="__none__" className={styles.item} onSelect={() => choose(null)}>
                <span className={styles.muted}>{clearLabel}</span>
              </Command.Item>
            ) : null}
            {items.map((item) => (
              <Command.Item
                key={item.value}
                value={`${item.label}\u0000${item.value}`}
                keywords={item.hint ? [item.hint] : undefined}
                className={styles.item}
                onSelect={() => choose(item.value)}
              >
                <span className={styles.itemLabel}>{item.label}</span>
                {item.hint ? <span className={styles.hint}>{item.hint}</span> : null}
                {item.value === value ? <Check aria-hidden="true" className={styles.check} /> : null}
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </Popover.Content>
    </Popover.Root>
  );
}
