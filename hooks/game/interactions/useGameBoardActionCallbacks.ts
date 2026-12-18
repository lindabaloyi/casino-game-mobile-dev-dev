import { useCallback } from 'react';
import type { MultiplayerGameState } from '../../../shared/game/multiplayer.types';
import { useGameActions } from '../actions/useGameActions';
import { useModalManager } from '../ui/useModalManager';
import { useActionHandlers } from '../actions/useActionHandlers';
import type { Card } from '../../../shared/game/types';

type Actions = ReturnType<typeof useGameActions>;
type Modals = ReturnType<typeof useModalManager>;

interface GameBoardActionCallbacksParams {
  gameState: MultiplayerGameState;
  actions: Actions;
  modals: Modals;
  onRestart?: () => void;
  onBackToMenu?: () => void;
  playShiya: () => void;
  nextGameId?: number;
  sendAction: (action: { type: string; payload?: Record<string, unknown> }) => void;
  actionHandlers: ReturnType<typeof useActionHandlers>;
  myHand: Card[];
}

export function useGameBoardActionCallbacks({
  gameState,
  actions,
  modals,
  onRestart,
  onBackToMenu,
  playShiya,
  nextGameId,
  sendAction,
  actionHandlers,
  myHand,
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

  const handleShiya = useCallback((recallId: string) => {
    playShiya();
    actions.recall(recallId);
  }, [playShiya, actions]);
  const handleTransitionToNextGame = useCallback(() => {
    if (nextGameId) {
      sendAction({
        type: 'join-tournament-game',
        payload: { gameId: nextGameId },
      });
    }
  }, [nextGameId, sendAction]);
  const handleConfirmSteal = useCallback(() => {
    actionHandlers.handleConfirmSteal(myHand);
  }, [actionHandlers, myHand]);

  const handleConfirmCapture = useCallback(() => {
    if (modals.captureOrStealData) {
      actionHandlers.handleConfirmCaptureChoice(modals.captureOrStealData);
    }
  }, [actionHandlers, modals]);

  const handleConfirmExtendChoice = useCallback(() => {
    if (modals.captureOrStealData) {
      actionHandlers.handleConfirmExtendChoice(modals.captureOrStealData);
    }
  }, [actionHandlers, modals]);

  return {
    handleEndTurn,
    handleConfirmTempBuild,
    handlePlayAgain,
    handleQuitGame,
    handleShiya,
    handleTransitionToNextGame,
    handleConfirmSteal,
    handleConfirmCapture,
    handleConfirmExtendChoice,
  };
}
