import { useMemo } from 'react';
import { MultiplayerGameState } from '../../../shared/game/multiplayer.types';
import { useGameComputed } from '../state/useGameComputed';

export interface GameBoardViewModel {
  // Turn information
  isMyTurn: boolean;
  myHand: any[];

  // Table state
  table: any[];
  tableVersion: number;

  // Capture information
  playerCaptures: any[];
  opponentCaptures: any[];
  allPlayerCaptures: any[][];

  // Build information
  overlayStackId: string | null;
  extendingBuildId: string | null;
  selectedBuild: any | null;

  // Game mode
  playerCount: number;
  gameMode: 'two-hands' | 'three-hands' | 'four-hands' | 'party' | 'tournament';
  isPartyMode: boolean;
}

export function useGameBoardViewModel(
  gameState: MultiplayerGameState,
  playerNumber: number
): GameBoardViewModel {
  const computed = useGameComputed(gameState, playerNumber);

  const playerCount = computed.playerCount;

  // Derived game mode — reproduces the original GameBoard.tsx fallback.
  //   2 players        → 'two-hands'
  //   3 players        → 'three-hands'
  //   4 + team fields  → 'party'
  //   4 no teams       → 'four-hands'
  // If gameState.gameMode is explicitly set, it takes priority.
  const gameMode = useMemo<GameBoardViewModel['gameMode']>(() => {
    const raw = gameState.gameMode as GameBoardViewModel['gameMode'] | undefined;

    return raw || (
      gameState.playerCount === 2 ? 'two-hands' :
      gameState.playerCount === 3 ? 'three-hands' :
      (gameState.playerCount === 4 && gameState.players?.some((p: any) => p?.team))
        ? 'party'
        : 'four-hands'
    );
  }, [gameState.gameMode, gameState.playerCount, gameState.players]);

  // Party mode requires 4 players AND explicit party game mode.
  // Preserves original GameBoard.tsx behavior exactly:
  //   gameState.playerCount === 4 && gameState.gameMode === 'party'
  const isPartyMode = useMemo(
    () => gameState.playerCount === 4 && gameState.gameMode === 'party',
    [gameState.playerCount, gameState.gameMode]
  );

  return useMemo(() => ({
    // Turn
    isMyTurn: computed.isMyTurn,
    myHand: computed.myHand,

    // Table
    table: computed.table,
    tableVersion: computed.tableVersion,

    // Captures
    playerCaptures: computed.playerCaptures,
    opponentCaptures: computed.opponentCaptures,
    allPlayerCaptures: computed.allPlayerCaptures,

    // Builds
    overlayStackId: computed.overlayStackId,
    extendingBuildId: computed.extendingBuildId,
    selectedBuild: computed.selectedBuild,

    // Game mode
    playerCount,
    gameMode,
    isPartyMode,
  }), [
    computed.isMyTurn,
    computed.myHand,
    computed.table,
    computed.tableVersion,
    computed.playerCaptures,
    computed.opponentCaptures,
    computed.allPlayerCaptures,
    computed.overlayStackId,
    computed.extendingBuildId,
    computed.selectedBuild,
    playerCount,
    gameMode,
    isPartyMode,
  ]);
}