/* Moving a card. The new columns and every total are worked out at once, before
   the request is sent (lib/board.ts). Moves follow TanStack Query's pattern for
   instant updates:
   - they share a mutation scope, so they're sent one at a time, in order
   - each cancels any fetch of the board that's in flight before changing it
   - the data is refetched only when no move is still waiting, so a refetch
     from one drag can never overwrite the next
   On failure, the card goes back and a message gives the backend's reason. Only
   that move is undone: the moves made after it, which may still be waiting to
   be sent, keep their places on screen. */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, errorMessage } from '../api/client';
import { keys } from '../api/hooks';
import type { DealDetail, Pipeline, StageKey } from '../api/types';
import { cardPlace, type CardPlace, moveCard, putBack } from '../lib/board';
import { useStages } from '../lib/meta';

const MOVE = ['board-move'];

export interface MoveVariables {
  id: number;
  stage: StageKey;
  beforeId: number | null;
  /** Called once the board's data holds the move. */
  onApplied?: () => void;
}

interface MoveContext {
  /** Where the card was before this move. */
  from: CardPlace | null;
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
    onMutate: async ({ id, stage, beforeId, onApplied }: MoveVariables): Promise<MoveContext> => {
      await client.cancelQueries({ queryKey: keys.pipeline });
      const previous = client.getQueryData<Pipeline>(keys.pipeline);
      let from: CardPlace | null = null;
      if (previous) {
        from = cardPlace(previous.columns, id);
        client.setQueryData<Pipeline>(keys.pipeline, {
          ...previous,
          columns: moveCard(previous.columns, id, stage, beforeId, rules),
        });
      }
      onApplied?.();
      return { from };
    },
    onError: (error, variables, context) => {
      // A later move of the same card, still waiting, decides where it ends up.
      const movedAgain = client
        .getMutationCache()
        .findAll({ mutationKey: MOVE, status: 'pending' })
        .some((m) => {
          const later = m.state.variables as MoveVariables | undefined;
          return later !== variables && later?.id === variables.id;
        });
      const from = context?.from;
      if (from && !movedAgain) {
        client.setQueryData<Pipeline>(keys.pipeline, (board) =>
          board ? { ...board, columns: putBack(board.columns, from) } : board,
        );
      }
      toast.error(`Couldn't move the deal. ${errorMessage(error)}`);
    },
    onSettled: () => {
      if (client.isMutating({ mutationKey: MOVE }) === 1) void client.invalidateQueries();
    },
  });
}
