/* Moving a card. The new columns and every total are worked out at once, before
   the request is sent (lib/board.ts). Moves follow TanStack Query's pattern for
   instant updates:
   - they share a mutation scope, so they're sent one at a time, in order
   - each cancels any fetch of the board that's in flight before changing it
   - the data is refetched only when no move is still waiting, so a refetch
     from one drag can never overwrite the next
   On failure, the board goes back and a message gives the backend's reason. */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, errorMessage } from '../api/client';
import { keys } from '../api/hooks';
import type { DealDetail, Pipeline, StageKey } from '../api/types';
import { moveCard } from '../lib/board';
import { useStages } from '../lib/meta';

const MOVE = ['board-move'];

export interface MoveVariables {
  id: number;
  stage: StageKey;
  beforeId: number | null;
  /** Called once the board's data holds the move. */
  onApplied?: () => void;
}

export function useBoardMove() {
  const client = useQueryClient();
  const { rules } = useStages();
  return useMutation({
    mutationKey: MOVE,
    scope: { id: 'board-move' },
    meta: { instant: true },
    mutationFn: ({ id, stage, beforeId }: MoveVariables) =>
      api.post<DealDetail>(`/deals/${id}/move`, { stage, before_id: beforeId }),
    onMutate: async ({ id, stage, beforeId, onApplied }: MoveVariables) => {
      await client.cancelQueries({ queryKey: keys.pipeline });
      const previous = client.getQueryData<Pipeline>(keys.pipeline);
      if (previous) {
        client.setQueryData<Pipeline>(keys.pipeline, {
          ...previous,
          columns: moveCard(previous.columns, id, stage, beforeId, rules),
        });
      }
      onApplied?.();
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) client.setQueryData(keys.pipeline, context.previous);
      toast.error(`Couldn't move the deal. ${errorMessage(error)}`);
    },
    onSettled: () => {
      if (client.isMutating({ mutationKey: MOVE }) === 1) void client.invalidateQueries();
    },
  });
}
