import { useCallback } from 'react';
import type { MultiplayerGameState } from '../../../shared/game/multiplayer.types';
import { useGameActions } from '../actions/useGameActions';
import { useModalManager } from '../ui/useModalManager';

type Actions = ReturnType<typeof useGameActions>;
type Modals = ReturnType<typeof useModalManager>;

interface GameBoardActionCallbacksParams {
  gameState: MultiplayerGameState;
  actions: Actions;
  modals: Modals;
  onRestart?: () => void;
  onBackToMenu?: () => void;
}

export function useGameBoardActionCallbacks({
  gameState,
  actions,
  modals,
  onRestart,
  onBackToMenu,
}: GameBoardActionCallbacksParams) {
  const handleEndTurn = useCallback(() => {
    modals.hideEndTurnButton();
    actions.endTurn();
  }, [modals, actions]);

  const handleConfirmTempBuild = useCallback((value: number) => {
    if (modals.confirmTempBuildStack) {
      actions.setTempBuildValue(modals.confirmTempBuildStack.stackId, value);
      modals.closeConfirmTempBuildModal();
    }
  }, [modals, actions]);

  const handlePlayAgain = useCallback(() => {
    if (gameState.playerCount === 2 && onRestart) {
      onRestart();
    }
  }, [gameState.playerCount, onRestart]);

  const handleQuitGame = useCallback(() => {
    if (onBackToMenu) {
      onBackToMenu();
    }
  }, [onBackToMenu]);

  return {
    handleEndTurn,
    handleConfirmTempBuild,
    handlePlayAgain,
    handleQuitGame,
  };
}
