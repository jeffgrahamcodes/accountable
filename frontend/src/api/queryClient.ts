/* The QueryClient. Every successful change marks every query stale, so whatever
   is on screen refetches (plan: Conventions), apart from:
   - a deleted record's own queries, which would only fail now
   - changes marked `instant` (moving a card, marking a follow-up done), which
     refetch once no change of their kind is still waiting */

import { MutationCache, QueryCache, QueryClient, type QueryKey } from '@tanstack/react-query';
import { markServerDown, ServerUnreachableError } from './client';

function startsWith(key: QueryKey, prefix: QueryKey): boolean {
  return prefix.every((part, i) => key[i] === part);
}

export function makeQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        if (error instanceof ServerUnreachableError) markServerDown();
      },
    }),
    mutationCache: new MutationCache({
      onSuccess: (_data, _variables, _context, mutation) => {
        if (mutation.meta?.instant) return;
        const deleted = mutation.meta?.deletes as QueryKey | undefined;
        void client.invalidateQueries({
          predicate: (query) => !deleted || !startsWith(query.queryKey, deleted),
        });
      },
      onError: (error) => {
        if (error instanceof ServerUnreachableError) markServerDown();
      },
    }),
    defaultOptions: {
      queries: {
        retry: (failures, error) => error instanceof ServerUnreachableError && failures < 2,
        retryDelay: 400,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  });
  return client;
}
