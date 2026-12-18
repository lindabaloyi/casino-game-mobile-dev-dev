import { useCallback } from 'react';
import type { MultiplayerGameState } from '../../../shared/game/multiplayer.types';
import { areTeammates } from '../../../shared/game/team';
import { useModalManager } from '../ui/useModalManager';

type ModalManager = ReturnType<typeof useModalManager>;

export function useBuildTapHandler(
  gameState: MultiplayerGameState,
  playerNumber: number,
  modals: ModalManager
) {
  const handleBuildTap = useCallback((stack: any) => {
    // Check if party mode (required for Shiya)
    if (!stack || gameState.playerCount !== 4) {
      // Not party mode - only handle confirm modal for own temp stacks (dual builds feature)
      if (stack?.type === 'temp_stack' && stack.owner === playerNumber) {
        modals.openConfirmTempBuildModal(stack);
      }
      return;
    }

    // === SHIYA ELIGIBILITY CHECK (for BOTH build_stack and temp_stack) ===

    // Check if it's own stack - no Shiya on own stacks
    if (stack.owner === playerNumber) {
      // For own temp stacks, show confirm modal (dual builds feature)
      if (stack.type === 'temp_stack') {
        modals.openConfirmTempBuildModal(stack);
      }
      return;
    }

    // Check if it's a teammate's stack
    const isTeammate = areTeammates(playerNumber, stack.owner);
    if (!isTeammate) {
      return;
    }

    // Not party mode - only handle confirm modal for own temp stacks (dual builds feature)
    if (stack.type === 'temp_stack' && stack.owner === playerNumber) {
      modals.openConfirmTempBuildModal(stack);
    }
  }, [gameState, playerNumber, modals]);

  return { handleBuildTap };
}
