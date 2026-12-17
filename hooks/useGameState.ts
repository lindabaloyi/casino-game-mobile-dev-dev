
/**
 * useGameState - Canonical multiplayer game state hook
 *
 * Single source of truth for shared game state and table types.
 *
 * Responsibilities:
 * - Listen for game-start events
 * - Listen for game-update events
 * - Listen for game-over events
 * - Provide canonical game state to UI
 * - Send game actions
 * - Request state synchronisation
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import type { Socket } from 'socket.io-client';

// ============================================================
// SHARED GAME TYPES
// ============================================================

import type {
  Card,
  Player,
  TempStack,
  BuildStack,
  AnyStack,
  TableItem,
  PendingExtension,
  PendingCapture,
} from '../shared/game/types';

export {
  isTempStack,
  isBuildStack,
  isAnyStack,
  isLooseCard,
} from '../shared/game/types';

export type {
  Card,
  Player,
  TempStack,
  BuildStack,
  AnyStack,
  TableItem,
  PendingExtension,
  PendingCapture,
} from '../shared/game/types';
// ============================================================
// TOURNAMENT
// ============================================================

export interface QualificationScore {
  totalPoints: number;
  cardPoints: number;
  tenDiamondPoints: number;
  twoSpadePoints: number;
  acePoints: number;
  spadeBonus: number;
  cardCountBonus: number;
  rank?: number;
}

// ============================================================
// GAME STATE
// ============================================================

export interface GameState {
  gameId?: number;

  deck: Card[];
  players: Player[];

  table: TableItem[];
  tableCards: TableItem[];

  currentPlayer: number;
  round: number;
  scores: number[];
  playerCount: number;

  gameOver?: boolean;

  // Tournament
  tournamentMode?: string;
  tournamentPhase?: string | null;
  playerStatuses?: Record<string, string>;
  tournamentRound?: number;
  finalShowdownHandsPlayed?: number;
  eliminationOrder?: string[];
  tournamentScores?: Record<string, number>;
  qualifiedPlayers?: string[];
  qualificationCountdown?: number;
  qualificationScores?: Record<string, QualificationScore>;

  // Shiya / party
  pendingShiya?: any;
  teamCapturedBuilds?: any;

  // Round tracking
  turnCounter?: number;
  roundPlayers?: Record<string, any>;

  // Miscellaneous
  gameMode?: string;
  teamScores?: [number, number];
  shiyaRecalls?: any;
  pendingChoice?: any;
  roundEndReason?: string;
}

// ============================================================
// GAME OVER
// ============================================================

export interface GameOverData {
  winner: number;
  finalScores: number[];

  isPartyMode?: boolean;
  capturedCards?: number[];
  tableCardsRemaining?: number;
  deckRemaining?: number;

  scoreBreakdowns?: any[];
  teamScoreBreakdowns?: any;

  isTournamentMode?: boolean;
  playerStatuses?: Record<string, string>;
  qualifiedPlayers?: string[];

  nextGameId?: number;
  nextPhase?: string;
  transitionType?: 'auto' | 'manual';
  countdownSeconds?: number;
  eliminatedPlayers?: string[];

  gameType?: string;
  tournamentPhase?: string | null;
}

// ============================================================
// OPPONENT DRAG STATE
// ============================================================

export interface OpponentDragState {
  isDragging: boolean;
  card: Card | null;
  position: {
    x: number;
    y: number;
  };

  targetType?: 'card' | 'stack' | 'temp_stack' | 'capture' | 'table';
  targetId?: string;

  source?: 'hand' | 'table' | 'captured';
  cardId?: string;
}

// ============================================================
// HOOK RESULT
// ============================================================

export interface UseGameStateResult {
  gameState: GameState | null;
  gameOverData: GameOverData | null;
  playerNumber: number | null;

  sendAction: (action: {
    type: string;
    payload?: Record<string, unknown>;
  }) => void;

  requestSync: () => void;
}

// ============================================================
// HOOK
// ============================================================

export function useGameState(socket: Socket | null): UseGameStateResult {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [gameOverData, setGameOverData] = useState<GameOverData | null>(null);
  const [playerNumber, setPlayerNumber] = useState<number | null>(null);

  const gameStartedRef = useRef(false);

  useEffect(() => {
    if (!socket) {
      gameStartedRef.current = false;
      setGameState(null);
      setGameOverData(null);
      setPlayerNumber(null);
      return;
    }

    const handleGameStart = (data: any) => {
      if (gameStartedRef.current) return;

      if (data?.gameState) {
        gameStartedRef.current = true;
        setGameState(data.gameState);
        setPlayerNumber(data.playerNumber ?? 0);
        setGameOverData(null);
      }
    };

    const handleGameUpdate = (state: GameState) => {
      if (gameStartedRef.current && state) {
        setGameState(state);
      }
    };

    const handleGameOver = (data: GameOverData) => {
      setGameOverData(data);
      gameStartedRef.current = false;
    };

    socket.on('game-start', handleGameStart);
    socket.on('game-update', handleGameUpdate);
    socket.on('game-over', handleGameOver);

    return () => {
      socket.off('game-start', handleGameStart);
      socket.off('game-update', handleGameUpdate);
      socket.off('game-over', handleGameOver);
    };
  }, [socket]);

  const sendAction = useCallback(
    (action: {
      type: string;
      payload?: Record<string, unknown>;
    }) => {
      socket?.emit('game-action', action);
    },
    [socket]
  );

  const requestSync = useCallback(() => {
    socket?.emit('request-sync');
  }, [socket]);

  return {
    gameState,
    gameOverData,
    playerNumber,
    sendAction,
    requestSync,
  };
}

// ============================================================
// BACKWARD COMPATIBILITY
// ============================================================

export { useGameState as useMultiplayerGame };

export default useGameState;
