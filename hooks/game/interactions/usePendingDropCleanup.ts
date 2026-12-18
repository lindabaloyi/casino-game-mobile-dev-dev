import { useEffect } from 'react';
import type { MultiplayerGameState } from '../../../shared/game/multiplayer.types';

interface PendingDropOverlay {
  pendingDropCard: { rank: string; suit: string } | null;
  pendingDropSource: 'hand' | 'captured' | 'table' | null;
  clearPendingDrop: () => void;
}

interface UsePendingDropCleanupParams {
  gameState: MultiplayerGameState;
  table: any[];
  playerNumber: number;
  dragOverlay: PendingDropOverlay;
}

export function usePendingDropCleanup({
  gameState,
  table,
  playerNumber,
  dragOverlay,
}: UsePendingDropCleanupParams) {
  useEffect(() => {
    if (dragOverlay.pendingDropCard) {
      if (dragOverlay.pendingDropSource === 'hand') {
        const hand = gameState.players?.[playerNumber]?.hand ?? [];
        const stillInHand = hand.some(
          (c: any) => c.rank === dragOverlay.pendingDropCard?.rank && c.suit === dragOverlay.pendingDropCard?.suit
        );

        if (!stillInHand) {
          dragOverlay.clearPendingDrop();
        }
      } else if (dragOverlay.pendingDropSource === 'table') {
        const tableCards = table ?? [];
        const stillOnTable = tableCards.some(
          (tc: any) => !tc.type && tc.rank === dragOverlay.pendingDropCard?.rank && tc.suit === dragOverlay.pendingDropCard?.suit
        );

        if (!stillOnTable) {
          dragOverlay.clearPendingDrop();
        }
      }
    }
  }, [gameState.players, table, dragOverlay, playerNumber]);
}