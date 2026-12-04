import { money } from '../lib/format';

export function Money({ value, className }: { value: number; className?: string }) {
  return <span className={className ? `mono ${className}` : 'mono'}>{money(value)}</span>;
}
