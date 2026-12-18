import { useEffect, useState } from 'react';
import type { MultiplayerGameState as GameState } from '../../../shared/game/multiplayer.types';

interface GameOverData {
  finalScores?: number[];
  tournamentPhase?: string | null;
}

interface UseGameOverLifecycleOptions {
  gameState: GameState;
  gameOverData?: GameOverData | null;
  playerNumber: number;
}

export function useGameOverLifecycle({
  gameState,
  gameOverData,
  playerNumber,
}: UseGameOverLifecycleOptions) {
  const [isDisqualified, setIsDisqualified] = useState(false);
  const [showTournamentWinner, setShowTournamentWinner] = useState(false);
  const [showMotorAchievement, setShowMotorAchievement] = useState(false);

  const isGameOver = (gameState.gameOver || !!gameOverData) || false;

  const shouldShowStandardGameOver = isDisqualified || isGameOver;

  const currentTournamentPhase =
    gameOverData?.tournamentPhase ?? gameState.tournamentPhase;

  const isTournamentComplete =
    currentTournamentPhase === 'COMPLETED' ||
    gameState.gameOver;

  const localPlayerScore = gameState.scores?.[playerNumber] ?? 0;
  const maxScore = Math.max(...(gameState.scores ?? [0]));

  const isLocalPlayerWinner =
    localPlayerScore === maxScore && localPlayerScore > 0;

  useEffect(() => {
    const showTournamentModal =
      shouldShowStandardGameOver &&
      gameState.tournamentMode === 'knockout' &&
      isTournamentComplete &&
      isLocalPlayerWinner;

    if (showTournamentModal) {
      const timer = setTimeout(() => {
        setShowTournamentWinner(true);
      }, 500);

      return () => clearTimeout(timer);
    }
  }, [
    shouldShowStandardGameOver,
    gameState.tournamentMode,
    isTournamentComplete,
    isLocalPlayerWinner,
  ]);

  const finalScore =
    gameOverData?.finalScores?.[playerNumber] ??
    gameState.scores?.[playerNumber] ??
    0;

  const earnedMotorAchievement =
    shouldShowStandardGameOver && finalScore >= 11;

  useEffect(() => {
    if (earnedMotorAchievement) {
      const timer = setTimeout(() => {
        setShowMotorAchievement(true);
      }, 500);

      return () => clearTimeout(timer);
    }
  }, [earnedMotorAchievement, finalScore]);

  return {
    isDisqualified,
    setIsDisqualified,
    showTournamentWinner,
    setShowTournamentWinner,
    showMotorAchievement,
    setShowMotorAchievement,
    isGameOver,
    shouldShowStandardGameOver,
    isTournamentComplete,
    isLocalPlayerWinner,
    finalScore,
  };
}
