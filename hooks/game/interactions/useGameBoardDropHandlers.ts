import { useCallback } from 'react';
import type { MultiplayerGameState } from '../../../shared/game/multiplayer.types';
import { isPartyGame, areTeammates } from '../../../shared/game/team';
import { useDrag } from '../../drag/useDrag';
import { useDragOverlay } from '../../drag/useDragOverlay';
import { useGameActions } from '../actions/useGameActions';
import { useModalManager } from '../ui/useModalManager';

interface UseGameBoardDropHandlersParams {
  drag: ReturnType<typeof useDrag>;
  dragOverlay: ReturnType<typeof useDragOverlay>;
  actions: ReturnType<typeof useGameActions>;
  modals: ReturnType<typeof useModalManager>;
  gameState: MultiplayerGameState;
  playerNumber: number;
  emitDragEnd?: (
    card: any,
    position: { x: number; y: number },
    outcome: any,
    targetType?: any,
    targetId?: any
  ) => void;
}

export function useGameBoardDropHandlers({
  drag,
  dragOverlay,
  actions,
  modals,
  gameState,
  playerNumber,
  emitDragEnd,
}: UseGameBoardDropHandlersParams) {
  // ── Build Stack Drop Handler ────────────────────────────────────────────────
  const handleBuildStackDrop = useCallback((
    card: any,
    stackId: string,
    stackOwner: number,
    source: string
  ) => {
    // Hide end turn button when player makes a new action
    modals.hideEndTurnButton();

    // Normalize source to the expected union
    const normalizedSource: 'hand' | 'table' | 'captured' =
      source === 'hand' || source === 'table' || source === 'captured'
        ? source
        : 'table';

    // Forward to server - use specific action based on ownership
    // Determine if friendly build (own or teammate)
    const isFriendly = stackOwner === playerNumber ||
      (isPartyGame(gameState) && areTeammates(playerNumber, stackOwner));

    if (isFriendly) {
      actions.friendBuildDrop(card, stackId, normalizedSource);
    } else {
      actions.opponentBuildDrop(card, stackId, normalizedSource);
    }
  }, [modals, actions, gameState, playerNumber]);

  // ── Temp Stack Drop Handler ─────────────────────────────────────────────────
  const handleTempStackDrop = useCallback((
    card: any,
    stackId: string,
    source: string
  ) => {
    modals.hideEndTurnButton();

    const normalizedSource: 'hand' | 'table' | 'captured' =
      source === 'hand' || source === 'table' || source === 'captured'
        ? source
        : 'table';

    actions.addToTemp(card, stackId, normalizedSource);
  }, [modals, actions]);

  // ── Memoized Callbacks for Inline Handlers ─────────────────────────────────

  const handleTableCardDropOnCard = useCallback((card: any, targetCard: any) => {
    actions.createTemp(card, targetCard, 'table');
  }, [actions]);

  const handleCapturedCardDragEnd = useCallback((
    card: any,
    targetCard: any,
    targetStackId: string | undefined,
    source: string | undefined
  ) => {
    // OPTIMISTIC UI: Mark card as pending drop to hide it immediately
    dragOverlay.markPendingDrop(card, 'captured');

    // Emit drag-end to server so opponents can clean up ghost cards
    if (emitDragEnd) {
      const absX = dragOverlay.overlayX.value + 28;
      const absY = dragOverlay.overlayY.value + 42;
      const tableBounds = drag.dropBounds.current;
      const normX = Math.max(0, Math.min(1, absX / (tableBounds.width || 400)));
      const normY = Math.max(0, Math.min(1, absY / (tableBounds.height || 300)));

      if (targetCard) {
        const cardId = `${targetCard.rank}${targetCard.suit}`;
        emitDragEnd(card, { x: normX, y: normY }, 'success', 'card', cardId);
      } else if (targetStackId) {
        emitDragEnd(card, { x: normX, y: normY }, 'success', 'temp_stack', targetStackId);
      } else {
        emitDragEnd(card, { x: normX, y: normY }, 'miss');
      }
    }

    if (targetCard) {
      actions.createTemp(card, targetCard, source || 'captured');
    } else if (targetStackId) {
      actions.addToTemp(card, targetStackId, source || 'captured');
    }
    dragOverlay.endDrag();
  }, [dragOverlay, emitDragEnd, drag.dropBounds, actions]);

  const handleCaptureBuild = useCallback((
    card: any,
    stackId: string,
    cardSource: string | undefined
  ) => {
    console.log('[GameBoard] handleCaptureBuild:', {
      card: `${card?.rank}${card?.suit}`,
      cardValue: card?.value,
      stackId,
      cardSource,
      playerNumber
    });

    // OPTIMISTIC UI: Mark card as pending drop to hide it immediately
    dragOverlay.markPendingDrop(card, 'captured');

    // Emit drag-end to server so opponents can clean up ghost cards
    if (emitDragEnd) {
      const absX = dragOverlay.overlayX.value + 28;
      const absY = dragOverlay.overlayY.value + 42;
      const tableBounds = drag.dropBounds.current;
      const normX = Math.max(0, Math.min(1, absX / (tableBounds.width || 400)));
      const normY = Math.max(0, Math.min(1, absY / (tableBounds.height || 300)));
      emitDragEnd(card, { x: normX, y: normY }, 'success', 'build_stack', stackId);
    }

    // Use gameState.tableCards directly instead of table for latest state
    const tableCards = gameState.tableCards ?? [];
    const buildStack = tableCards.find(
      (tc: any) => tc.stackId === stackId && tc.type === 'build_stack'
    ) as any;
    const stackOwner = buildStack?.owner ?? 0;

    const source = cardSource || 'captured';

    // Normalize source to the expected union. Fallback is 'captured' here
    // because this callback specifically handles cards dragged from the
    // captured pile.
    const normalizedSource: 'hand' | 'table' | 'captured' =
      source === 'hand' || source === 'table' || source === 'captured'
        ? source
        : 'captured';

    // Use specific action based on build ownership
    const isFriendly = stackOwner === playerNumber ||
      (isPartyGame(gameState) && areTeammates(playerNumber, stackOwner));

    console.log('[GameBoard] handleCaptureBuild decision:', {
      stackOwner,
      isFriendly,
      action: isFriendly ? 'friendBuildDrop' : 'opponentBuildDrop',
      source: normalizedSource
    });

    if (isFriendly) {
      actions.friendBuildDrop(card, stackId, normalizedSource);
    } else {
      actions.opponentBuildDrop(card, stackId, normalizedSource);
    }
    dragOverlay.endDrag();
  }, [dragOverlay, emitDragEnd, drag.dropBounds, actions, gameState, playerNumber]);

  const handleDropBuildToCapture = useCallback((stack: any) => {
    actions.dropToCapture({ stackId: stack.stackId, stackType: 'build_stack' });
  }, [actions]);

  const handleLooseCardDrop = useCallback((card: any, targetCard: any) => {
    modals.hideEndTurnButton();
    actions.createTemp(card, targetCard, 'hand');
  }, [modals, actions]);

  // Table-originated drops default to the table source when omitted.
  const handleTableBuildStackDrop = useCallback((
    card: Parameters<typeof handleBuildStackDrop>[0],
    stackId: Parameters<typeof handleBuildStackDrop>[1],
    owner: Parameters<typeof handleBuildStackDrop>[2],
    source: Parameters<typeof handleBuildStackDrop>[3]
  ) => handleBuildStackDrop(card, stackId, owner, source || 'table'), [
    handleBuildStackDrop,
  ]);

  const handleTableTempStackDrop = useCallback((
    card: Parameters<typeof handleTempStackDrop>[0],
    stackId: Parameters<typeof handleTempStackDrop>[1],
    source: Parameters<typeof handleTempStackDrop>[2]
  ) => handleTempStackDrop(card, stackId, source || 'table'), [
    handleTempStackDrop,
  ]);

  return {
    handleBuildStackDrop,
    handleTempStackDrop,
    handleTableBuildStackDrop,
    handleTableTempStackDrop,
    handleTableCardDropOnCard,
    handleCapturedCardDragEnd,
    handleCaptureBuild,
    handleDropBuildToCapture,
    handleLooseCardDrop,
  };
}

