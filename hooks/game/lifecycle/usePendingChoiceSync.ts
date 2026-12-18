import { useEffect } from 'react';
import type { Card } from '../../../shared/game/types';
import type { MultiplayerGameState } from '../../../shared/game/multiplayer.types';

interface PendingChoiceModalData {
  card: Card;
  buildValue: number;
  buildCards: Card[];
  extendedTarget: number;
  stackId: string;
  showStealOnly?: boolean;
}

interface PendingChoiceModalManager {
  captureOrStealData: PendingChoiceModalData | null;
  showCaptureOrStealModal: boolean;
  openCaptureOrStealModal: (data: PendingChoiceModalData) => void;
  closeCaptureOrStealModal: () => void;
  onStealCompleted: () => void;
}

interface UsePendingChoiceSyncParams {
  gameState: MultiplayerGameState;
  playerNumber: number;
  modals: PendingChoiceModalManager;
}

export function usePendingChoiceSync({
  gameState,
  playerNumber,
  modals,
}: UsePendingChoiceSyncParams): void {
  useEffect(() => {
    const pendingChoice = gameState?.pendingChoice;

    if (
      pendingChoice &&
      pendingChoice.playerIndex === playerNumber &&
      modals.captureOrStealData === null
    ) {
      const buildOwner = pendingChoice.buildOwner;
      const isOwnBuild = buildOwner === playerNumber;

      if (!isOwnBuild) {
        modals.openCaptureOrStealModal({
          card: pendingChoice.card,
          buildValue: pendingChoice.buildValue || (pendingChoice.card?.value || 5),
          buildCards: pendingChoice.buildCards || [],
          extendedTarget: pendingChoice.extendedTarget || 10,
          stackId: pendingChoice.stackId,
          showStealOnly: pendingChoice.showStealOnly || false,
        });
      }
    } else if (!pendingChoice && modals.showCaptureOrStealModal) {
      modals.closeCaptureOrStealModal();
      modals.onStealCompleted();
    }
  }, [gameState, modals, playerNumber]);
}
