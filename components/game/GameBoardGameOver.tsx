import React from 'react';
import type { MultiplayerGameState } from '../../shared/game/multiplayer.types';
type GameBoardGameOverData = {
  winner: number;
  finalScores: number[];
  capturedCards?: number[];
  tableCardsRemaining?: number;
  deckRemaining?: number;
  scoreBreakdowns?: any[];
  teamScoreBreakdowns?: any;
  isPartyMode?: boolean;
  isTournamentMode?: boolean;
  playerStatuses?: { [playerId: string]: string };
  qualifiedPlayers?: string[];
  nextGameId?: number;
  nextPhase?: string;
  transitionType?: 'auto' | 'manual';
  countdownSeconds?: number;
  eliminatedPlayers?: string[];
  gameType?: string;
  tournamentPhase?: string | null;
};
import { GameOverModal } from '../game-over';
import { TournamentWinnerModal } from '../game-over/TournamentWinnerModal';
import { MotorAchievementModal } from '../game-over/MotorAchievementModal';

interface GameBoardGameOverProps {
  gameState: MultiplayerGameState;
  gameOverData?: GameBoardGameOverData | null;
  playerNumber: number;
  capturedCardCounts: number[];
  isPartyMode: boolean;
  shouldShowStandardGameOver: boolean;
  isTournamentComplete: boolean;
  isLocalPlayerWinner: boolean;
  showTournamentWinner: boolean;
  setShowTournamentWinner: (visible: boolean) => void;
  showMotorAchievement: boolean;
  setShowMotorAchievement: (visible: boolean) => void;
  finalScore: number;
  onTransitionToNextGame: () => void;
  onPlayAgain?: () => void;
  onBackToMenu?: () => void;
}

export function GameBoardGameOver({
  gameState,
  gameOverData,
  playerNumber,
  capturedCardCounts,
  isPartyMode,
  shouldShowStandardGameOver,
  isTournamentComplete,
  isLocalPlayerWinner,
  showTournamentWinner,
  setShowTournamentWinner,
  showMotorAchievement,
  setShowMotorAchievement,
  finalScore,
  onTransitionToNextGame,
  onPlayAgain,
  onBackToMenu,
}: GameBoardGameOverProps) {
  return (
    <>
      <GameOverModal
        visible={shouldShowStandardGameOver}
        scores={gameOverData?.finalScores || gameState.scores as number[]}
        playerCount={gameState.playerCount}
        capturedCards={gameOverData?.capturedCards || capturedCardCounts}
        tableCardsRemaining={gameOverData?.tableCardsRemaining ?? gameState.tableCards?.length ?? 0}
        deckRemaining={gameOverData?.deckRemaining ?? gameState.deck?.length ?? 0}
        scoreBreakdowns={gameOverData?.scoreBreakdowns}
        teamScoreBreakdowns={gameOverData?.teamScoreBreakdowns}
        isPartyMode={gameOverData?.isPartyMode ?? isPartyMode}
        isTournamentMode={gameOverData?.isTournamentMode ?? (gameState.tournamentMode === 'knockout')}
        gameType={gameOverData?.gameType}
        playerStatuses={gameOverData?.playerStatuses ?? gameState.playerStatuses}
        qualifiedPlayers={gameOverData?.qualifiedPlayers ?? gameState.qualifiedPlayers}
        nextGameId={gameOverData?.nextGameId}
        nextPhase={gameOverData?.nextPhase}
        transitionType={gameOverData?.transitionType}
        countdownSeconds={gameOverData?.countdownSeconds}
        eliminatedPlayers={gameOverData?.eliminatedPlayers}
        playerId={gameState.players?.[playerNumber]?.userId}
        tournamentPhase={gameOverData?.tournamentPhase ?? gameState.tournamentPhase}
        onTransitionToNextGame={onTransitionToNextGame}
        onPlayAgain={onPlayAgain}
        onBackToMenu={onBackToMenu}
      />

      {gameState.tournamentMode === 'knockout' &&
        isTournamentComplete &&
        isLocalPlayerWinner && (
          <TournamentWinnerModal
            visible={showTournamentWinner}
            winnerName={`Player ${playerNumber + 1}`}
            tournamentScore={
              gameState.players?.[playerNumber]?.userId
                ? gameState.tournamentScores?.[gameState.players[playerNumber].userId!]
                : undefined
            }
            onClose={() => setShowTournamentWinner(false)}
          />
        )}

      <MotorAchievementModal
        visible={showMotorAchievement}
        score={finalScore}
        onClose={() => setShowMotorAchievement(false)}
      />
    </>
  );
}

