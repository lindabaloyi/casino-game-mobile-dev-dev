/**
 * useGameStateSync
 * 
 * Handles game state synchronization from the server.
 * 
 * Responsibilities:
 *  - Listen for game events (game-start, game-update, round-end, game-over)
 *  - Manage local game state
 *  - Handle player disconnection
 *  - Expose game actions
 *  - Validate card inventory to detect desync
 * 
 * Usage:
 *   const { gameState, gameOverData, playerNumber, sendAction, requestSync } = useGameStateSync(socket);
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { Socket } from 'socket.io-client';
import type { Card } from '../../shared/game/types';
export type { Card } from '../../shared/game/types';

// Import player profile for win/loss tracking
import { usePlayerProfile } from '../usePlayerProfile';
import { useGameReady } from './useGameReady';

// ── Types ─────────────────────────────────────────────────────────────────────

// Shiya Recall interface
// Transient recall offers created when a teammate captures a build where Shiya was activated
// These are ephemeral - they expire after a short time (typically 4 seconds)
import type {
  GameOverData,
  MultiplayerGameState,
  ShiyaRecall,
} from '../../shared/game/multiplayer.types';

export type { ShiyaRecall } from '../../shared/game/multiplayer.types';

export type GameState = MultiplayerGameState;
export interface UseGameStateSyncResult {
  /** Current game state from server */
  gameState: GameState | null;
  /** Game over data for modal display */
  gameOverData: GameOverData | null;
  /** Player number (0-3) */
  playerNumber: number | null;
  /** Whether opponent disconnected */
  opponentDisconnected: boolean;
  /** Error message */
  error: string | null;
  /** Whether the local game is fully initialized and ready */
  gameReady: boolean;
  /** Whether all clients have confirmed they're ready */
  allClientsReady: boolean;
  /** Send game action to server */
  sendAction: (action: { type: string; payload?: Record<string, unknown> }) => void;
  /** Request state sync from server */
  requestSync: () => void;
  /** Clear error */
  clearError: () => void;
}

// ── Card Count Validation Helper ──────────────────────────────────────────────

/**
 * Count all cards in the game state
 * Returns breakdown for debugging
 */
function countAllCards(state: GameState): { total: number; breakdown: Record<string, number> } {
  const breakdown: Record<string, number> = {};
  
  // Count deck
  breakdown.deck = state.deck?.length ?? 0;
  
  // Count each player's hand
  state.players?.forEach((player, idx) => {
    breakdown[`player${idx}_hand`] = player.hand?.length ?? 0;
    breakdown[`player${idx}_captures`] = player.captures?.length ?? 0;
  });
  
  // Count table cards (loose cards only, not stacks)
  const looseCards = state.tableCards?.filter((tc: any) => !tc.type) ?? [];
  breakdown.looseCards = looseCards.length;
  
  // Count cards in temp stacks
  const tempStackCards = state.tableCards
    ?.filter((tc: any) => tc.type === 'temp_stack' && tc.cards)
    .flatMap((tc: any) => tc.cards) ?? [];
  breakdown.tempStackCards = tempStackCards.length;
  
  // Count cards in build stacks
  const buildStackCards = state.tableCards
    ?.filter((tc: any) => tc.type === 'build_stack' && tc.cards)
    .flatMap((tc: any) => tc.cards) ?? [];
  breakdown.buildStackCards = buildStackCards.length;
  
  // Total
  const total = Object.values(breakdown).reduce((sum, val) => sum + val, 0);
  
  return { total, breakdown };
}

/**
 * Validate card inventory - returns expected total based on player count
 * Game uses 40 cards (reduced deck)
 * 2 players: each gets 10 cards, 20 on table = 20 dealt + 20 table = 40
 * 4 players: each gets 10 cards, 0 on table = 40 dealt + 0 table = 40
 */
function getExpectedCardTotal(playerCount: number): number {
  return 40; // Reduced deck (40 cards)
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export function useGameStateSync(socket: Socket | null): UseGameStateSyncResult {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [gameOverData, setGameOverData] = useState<GameOverData | null>(null);
  const [playerNumber, setPlayerNumber] = useState<number | null>(null);
  const [opponentDisconnected, setOpponentDisconnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Player profile for win/loss tracking
  const { recordWin, recordLoss } = usePlayerProfile();

  // Game ready validation
  const { gameReady, allClientsReady, validateGameReady, emitClientReady } = useGameReady(socket);
  
  // Store gameId for emitClientReady
  const gameIdRef = useRef<number | null>(null);

  // Log ALL socket events received (global interceptor)
  useEffect(() => {
    if (!socket) return;
    const onAny = (event: string, ...args: any[]) => {
      console.log(`[Client] 📡 Socket event received: ${event}`, args[0]?.gameId);
    };
    socket.onAny(onAny);
    return () => {
      try {
        socket.offAny(onAny);
      } catch (e) {}
    };
  }, [socket]);

  // Handle game-start event
  useEffect(() => {
    if (!socket) {
      return;
    }

    const handleGameStart = (data: any) => {
      console.log(`[Client] ✅ game-start RECEIVED on socket ${socket?.id}`, data?.gameId);
      if (!data.gameState) {
        return;
      }
      
      setGameState(data.gameState);
      
      // Verify playerNumber matches user's actual position in gameState.players
      if (data.myUserId && data.gameState?.players) {
        const myIndex = data.gameState.players.findIndex(
          (p: any) => p.userId === data.myUserId
        );
        if (myIndex !== -1 && myIndex !== data.playerNumber) {
          setPlayerNumber(myIndex);
        } else {
          setPlayerNumber(data.playerNumber);
        }
      } else {
        setPlayerNumber(data.playerNumber);
      }
      
      setOpponentDisconnected(false);
      setError(null);
      setGameOverData(null);
      
      // Store gameId for emitClientReady
      if (data.gameId !== undefined && data.gameId !== null) {
        gameIdRef.current = data.gameId;
      }
    };

    console.log(`[Client] 🎧 Attaching game-start listener on socket ${socket?.id} at ${Date.now()}`);
    socket.on('game-start', handleGameStart);

    return () => {
      socket.off('game-start', handleGameStart);
    };
  }, [socket]);

  // Trigger game ready validation when gameState or playerNumber changes
  useEffect(() => {
    if (!gameState) return;
    
    if (playerNumber === null) {
      return;
    }
    
    // Validate game state is ready
    const isValid = validateGameReady(gameState, playerNumber);
    
    if (isValid && gameIdRef.current !== null) {
      emitClientReady(gameIdRef.current, playerNumber);
    }
  }, [gameState, playerNumber, validateGameReady, emitClientReady]);

  // ── Card Count Validation ───────────────────────────────────────────────────
  // Validate card inventory on every state update to detect desync early
  const prevCardCount = useRef<number>(0);
  
  useEffect(() => {
    if (!gameState) return;
    
    const { total, breakdown } = countAllCards(gameState);
    const expected = getExpectedCardTotal(gameState.playerCount);
    
    // Check for unexpected changes
    if (prevCardCount.current !== 0 && prevCardCount.current !== total) {
      const diff = total - prevCardCount.current;
      if (Math.abs(diff) > 1) {
        // More than 1 card change is unexpected
        console.error('[useGameStateSync] ⚠️ UNEXPECTED CARD COUNT CHANGE:', {
          previous: prevCardCount.current,
          current: total,
          diff,
          breakdown
        });
      }
    }
    
    // Validate against expected total
    if (total !== expected) {
      console.error('[useGameStateSync] ⚠️ CARD COUNT MISMATCH:', {
        expected,
        actual: total,
        diff: expected - total,
        breakdown
      });
    }
    
    prevCardCount.current = total;
  }, [gameState]);

  // Handle game-update event
  useEffect(() => {
    if (!socket) return;

    const handleGameUpdate = (state: any) => {
      // Check for pending choice (capture vs extend modal)
      if ((state as any).pendingChoice) {
        // pending choice exists
      }
      
      // CRITICAL: Update playerNumber if provided (e.g., after tournament phase transitions)
      // The server sends playerNumber in game-update after remapping indices
      // FIXED: Handle null playerNumber for ELIMINATED players
      if (state.playerNumber !== undefined) {
        const newPlayerNumber = state.playerNumber;
        if (newPlayerNumber !== playerNumber) {
          setPlayerNumber(newPlayerNumber);
        }
      }
      
      console.log('[Client GameSync] pendingShiya received:', state.pendingShiya, 'playerNumber:', playerNumber);
      setGameState(state);
    };

    socket.on('game-update', handleGameUpdate);

    return () => {
      socket.off('game-update', handleGameUpdate);
    };
  }, [socket, playerNumber]);

  // Handle round-end event
  useEffect(() => {
    if (!socket) return;

    const handleRoundEnd = (data: {
      round: number;
      reason: 'cards_depleted' | 'max_moves';
    }) => {
      setGameState(prev => prev ? {
        ...prev,
        round: data.round,
        roundEndReason: data.reason,
      } : null);
    };

    socket.on('round-end', handleRoundEnd);

    return () => {
      socket.off('round-end', handleRoundEnd);
    };
  }, [socket]);

  // Handle game-over event
  useEffect(() => {
    if (!socket) return;

    const handleGameOver = (data: GameOverData) => {
      // Extract tournament ranking data from game-over
      setGameOverData(data);
      
      // Record win/loss for player with game mode
      if (playerNumber !== null) {
        const isWinner = data.winner === playerNumber;
        
        // Get game mode from gameState or infer from player count
        // Map server game modes to our stats model modes
        let gameMode = 'two-hands'; // default
        
        if (gameState) {
          const serverMode = gameState.gameMode;
          if (serverMode === 'party' || serverMode === 'four-hands') {
            gameMode = 'four-hands'; // 4-player mode
          } else if (serverMode === 'three-hands') {
            gameMode = 'three-hands';
          } else if (serverMode === 'tournament') {
            gameMode = 'tournament';
          } else {
            gameMode = 'two-hands'; // default two-player
          }
        } else if (data.isPartyMode) {
          gameMode = 'four-hands';
        }
        
        if (isWinner) {
          recordWin(gameMode);
        } else {
          recordLoss(gameMode);
        }
      }
    };

    socket.on('game-over', handleGameOver);

    return () => {
      socket.off('game-over', handleGameOver);
    };
  }, [socket, playerNumber, recordWin, recordLoss, gameState]);

  // Handle player disconnection
  useEffect(() => {
    if (!socket) return;

    const handlePlayerDisconnected = () => {
      setOpponentDisconnected(true);
    };

    socket.on('player-disconnected', handlePlayerDisconnected);

    return () => {
      socket.off('player-disconnected', handlePlayerDisconnected);
    };
  }, [socket]);

  // Handle errors - ignore room-error to prevent game state interference
  useEffect(() => {
    if (!socket) return;

    const handleError = (data: { message: string }) => {
      console.warn('[Client] 💥 Server error (ignored):', data.message);
      // Do NOT setError here - it interferes with game state transitions
      // The error is logged but doesn't affect gameState
    };

    socket.on('error', handleError);

    return () => {
      socket.off('error', handleError);
    };
  }, [socket]);

  // Handle room-error - ignore completely after game-start is received
  useEffect(() => {
    if (!socket) return;

    const handleError = (data: { message: string }) => {
      setError(data.message);
      
      // Request sync after error
      setTimeout(() => {
        socket.emit('request-sync');
      }, 100);
    };

    socket.on('error', handleError);

    return () => {
      socket.off('error', handleError);
    };
  }, [socket]);

  // ── Actions ───────────────────────────────────────────────────────────────

  const sendAction = useCallback((action: { type: string; payload?: Record<string, unknown> }) => {
    socket?.emit('game-action', action);
  }, [socket]);

  const requestSync = useCallback(() => {
    socket?.emit('request-sync');
  }, [socket]);

  // Fallback: request game state if not received within 2 seconds
  // This handles race conditions where game-start emits before listener attaches
  useEffect(() => {
    if (!socket?.connected) return;
    
    const timeout = setTimeout(() => {
      if (!gameState) {
        console.log('[Client] ⏰ Fallback: no game-state received, emitting request-sync');
        socket.emit('request-sync');
      }
    }, 2000);
    
    return () => clearTimeout(timeout);
  }, [socket?.connected, gameState]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    gameState,
    gameOverData,
    playerNumber,
    opponentDisconnected,
    error,
    gameReady,
    allClientsReady,
    sendAction,
    requestSync,
    clearError,
  };
}

export default useGameStateSync;





export type { GameOverData } from '../../shared/game/multiplayer.types';
