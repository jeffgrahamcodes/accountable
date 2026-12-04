/* The searchable text of a table row: everything the row shows, lower-cased. */

export function rowText(parts: (string | number | null | undefined | false)[]): string {
  return parts
    .filter((p) => p !== null && p !== undefined && p !== false && p !== '')
    .join(' • ')
    .toLowerCase();
}

export function matches(text: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  return q === '' || text.includes(q);
}
