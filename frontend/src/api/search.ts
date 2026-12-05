/* The top bar's search (search.md). It asks 150ms after the last key, and
   TanStack Query keys each search by its text. While the text is typed on or
   trimmed, the last results stay on screen until the next ones load, and a
   slower, older reply can't replace a newer one: it only fills in its own
   text's entry. A new search, such as one after the box was cleared, doesn't
   show the last one's results. */

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from './client';
import type { StageKey, Status } from './types';

export interface SearchResults {
  organizations: { id: number; name: string; industry: string | null }[];
  contacts: { id: number; name: string; organization_name: string | null; status: Status }[];
  deals: { id: number; name: string; organization_name: string; stage: StageKey }[];
}

/** The results, with the text they were found for. */
export interface Found extends SearchResults {
  text: string;
}

export const SEARCH_DELAY = 150;
export const SHORTEST = 2;

/* The text once it has stopped changing for `delay` milliseconds. */
function useSettled(text: string, delay: number): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), delay);
    return () => clearTimeout(timer);
  }, [text, delay]);
  return settled;
}

function related(earlier: string, now: string): boolean {
  const [a, b] = [earlier.toLowerCase(), now.toLowerCase()];
  return a.startsWith(b) || b.startsWith(a);
}

export function useSearch(text: string): Found | undefined {
  const settled = useSettled(text.trim(), SEARCH_DELAY);
  const { data } = useQuery({
    queryKey: ['search', settled],
    queryFn: async () => ({
      text: settled,
      ...(await api.get<SearchResults>(`/search?q=${encodeURIComponent(settled)}`)),
    }),
    enabled: settled.length >= SHORTEST,
    placeholderData: keepPreviousData,
  });
  return data && related(data.text, text.trim()) ? data : undefined;
}
