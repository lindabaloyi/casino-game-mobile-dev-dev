/**
 * useGameState - Simplified game state hook
 *
 * Single source of truth for game state types.
 * Responsibilities:
 * - Listen for game-start events
 * - Listen for game-update events
 * - Provide game state to UI
 * - Send game actions
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import type { Socket } from 'socket.io-client';

// ── Types ──────────────────────────────────────────────────────────────────

export interface Card {
  rank: string;
  suit: string;
  value: number;
}

export interface Player {
  id: number;
  name: string;
  hand: Card[];
  captures: Card[];
  score: number;
  team?: 'A' | 'B';
  buildStacks?: any[];
  userId?: string;
}

export interface GameState {
  // Existing
  gameId?: number;
  deck: Card[];
  players: Player[];
  table: Card[];
  tableCards: Card[];
  currentPlayer: number;
  round: number;
  scores: number[];
  playerCount: number;
  gameOver?: boolean;

  // Tournament fields
  tournamentMode?: string;
  tournamentPhase?: string | null;
  playerStatuses?: Record<string, string>;
  tournamentRound?: number;
  finalShowdownHandsPlayed?: number;
  eliminationOrder?: string[];
  tournamentScores?: Record<string, number>;
  qualifiedPlayers?: string[];
  qualificationCountdown?: number;
  qualificationScores?: Record<string, number>;

  // Shiya / party
  pendingShiya?: any;
  teamCapturedBuilds?: any;

  // Round tracking
  turnCounter?: number;
  roundPlayers?: Record<string, any>;

  // Misc read by GameBoard / hooks
  gameMode?: string;
  teamScores?: [number, number];
  shiyaRecalls?: any;
  pendingChoice?: any;
  roundEndReason?: string;
}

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

export interface OpponentDragState {
  isDragging: boolean;
  card: any;
  position: { x: number; y: number };
  targetType?: 'card' | 'stack' | 'temp_stack' | 'capture' | 'table';
  targetId?: string;
  source?: 'hand' | 'table' | 'captured';
  cardId?: string;
}

export interface UseGameStateResult {
  gameState: GameState | null;
  gameOverData: GameOverData | null;
  playerNumber: number | null;
  sendAction: (action: { type: string; payload?: Record<string, unknown> }) => void;
  requestSync: () => void;
}

// ── Hook ───────────────────────────────────────────────────────────────────

export function useGameState(socket: Socket | null): UseGameStateResult {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [gameOverData, setGameOverData] = useState<GameOverData | null>(null);
  const [playerNumber, setPlayerNumber] = useState<number | null>(null);

  const gameStartedRef = useRef(false);

  useEffect(() => {
    if (!socket) return;

    const handleGameStart = (data: any) => {
      if (gameStartedRef.current) return;
      if (data.gameState) {
        gameStartedRef.current = true;
        setGameState(data.gameState);
        setPlayerNumber(data.playerNumber ?? 0);
        setGameOverData(null);
      }
    };

    const handleGameUpdate = (state: any) => {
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
    (action: { type: string; payload?: Record<string, unknown> }) => {
      socket?.emit('game-action', action);
    },
    [socket]
  );

  const requestSync = useCallback(() => {
    socket?.emit('request-sync');
  }, [socket]);

  return { gameState, gameOverData, playerNumber, sendAction, requestSync };
}

// Backward-compat alias (keeps old imports working)
export { useGameState as useMultiplayerGame };

export default useGameState;