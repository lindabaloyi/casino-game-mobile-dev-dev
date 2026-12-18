import { useMemo } from 'react';
import type { MultiplayerGameState } from '../../../shared/game/multiplayer.types';

interface UseGameBoardDerivedValuesParams {
  table: any[];
  isMyTurn: boolean;
  gameState: MultiplayerGameState;
  gameOverData?: unknown;
  roundInfo: { isOver: boolean };
}

export function useGameBoardDerivedValues({
  table,
  isMyTurn,
  gameState,
  gameOverData,
  roundInfo,
}: UseGameBoardDerivedValuesParams) {
  const buildStacks = useMemo(
    () => table.filter((tc: any) => tc.type === 'build_stack') as any[],
    [table]
  );

  const showTimer = useMemo(
    () => isMyTurn && !(gameState.gameOver || !!gameOverData) && !roundInfo.isOver,
    [isMyTurn, gameState.gameOver, gameOverData, roundInfo.isOver]
  );

  const capturedCardCounts = useMemo(
    () => gameState.players?.map(p => p.captures?.length || 0) || [],
    [gameState.players]
  );

  return { buildStacks, showTimer, capturedCardCounts };
}