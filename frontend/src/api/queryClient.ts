/* The QueryClient. Every successful change marks every query stale, so whatever
   is on screen refetches (plan: Conventions), apart from:
   - a deleted record's own queries, which would only fail now
   - changes marked `instant` (moving a card, marking a follow-up done), which
     refetch once no change of their kind is still waiting
   Only a server that can't be reached is retried: an error reply, a 401 included,
   never is. When the session ends, the whole cache is dropped. */

import { MutationCache, QueryCache, QueryClient, type QueryKey } from '@tanstack/react-query';
import { onSessionEnd } from '../lib/auth';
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

/** Drops every query and change when the session ends, before the sign-in screen
    shows, so the next person to sign in never sees the last one's data. */
export function forgetOnSessionEnd(client: QueryClient): () => void {
  return onSessionEnd(() => client.clear());
}
