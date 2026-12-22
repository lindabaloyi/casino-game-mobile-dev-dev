const RoundValidator = require('../game/utils/RoundValidator');
const { finalizeGame } = require('../../../shared/game');
const scoring = require('../../../shared/game/scoring');

class GameFinalizationService {
  constructor(gameManager, persistence, broadcaster, matchmaking) {
    this.gameManager = gameManager;
    this.persistence = persistence;
    this.broadcaster = broadcaster;
    this.matchmaking = matchmaking;
    this.finalizedGameIds = new Set();
    this.completionHandler = null;
  }

  setCompletionHandler(handler) {
    this.completionHandler = typeof handler === 'function' ? handler : null;
  }

  finalize(gameId, finalState, isPartyGame, forceFinalize, gameOverMetadata = null) {
    if (gameId == null || !finalState || typeof finalState !== 'object') {
      throw new Error('Cannot finalize a game without a game ID and state.');
    }

    const key = String(gameId);

    if (this.finalizedGameIds.has(key)) {
      console.warn(`[Finalization] Duplicate finalization ignored: ${key}`);
      return null;
    }

    this.finalizedGameIds.add(key);

    try {
      const finalizedState = forceFinalize
        ? finalizeGame(finalState)
        : finalState;

      scoring.updateScores(finalizedState);

      const finalScores = finalizedState.scores || [0, 0];
      const playerCount = finalizedState.playerCount || 2;

      const gameType =
        playerCount === 3
          ? 'three-hands'
          : playerCount === 4 && finalizedState.players.some(p => p.team)
            ? 'party'
            : 'standard';

      const capturedCards = [];
      const scoreBreakdowns = [];

      const tableCardsRemaining = finalizedState.tableCards?.length || 0;
      const deckRemaining = finalizedState.deck?.length || 0;

      const isPartyMode =
        playerCount === 4 && finalizedState.players.some(p => p.team);

      const teamScoreBreakdowns =
        isPartyMode
          ? scoring.getTeamScoreBreakdown(finalizedState.players)
          : null;

      for (let i = 0; i < playerCount; i++) {
        const captures = finalizedState.players[i]?.captures || [];

        capturedCards.push(captures.length);
        scoreBreakdowns.push(
          scoring.getScoreBreakdown(captures, gameType)
        );
      }

      finalizedState.gameOver = true;

      this.gameManager.saveGameState(gameId, finalizedState);

      Promise.resolve(
        this.persistence.saveGame(gameId, finalizedState, isPartyGame)
      ).catch(error => {
        console.error(
          `[Finalization] Persistence request failed for ${key}:`,
          error.message
        );
      });

      // Generic completion notification. The tournament module can
      // subscribe through the registered handler without entering
      // the normal game-finalization logic.
      console.log('[FINALIZATION][COMPLETED]', {
        gameId,
        tournamentId: finalizedState.tournamentId || null,
        tournamentMode: finalizedState.tournamentMode || null,
        tournamentPhase: finalizedState.tournamentPhase || null,
        gameOver: finalizedState.gameOver,
        playerCount: finalizedState.players?.length,
        scores: finalizedState.scores
      });

      if (this.completionHandler) {
        try {
          console.log('[FINALIZATION][CALLBACK][START]', {
            gameId,
            tournamentId: finalizedState.tournamentId || null,
            phase: finalizedState.tournamentPhase || null
          });

          const callbackResult = this.completionHandler(
            gameId,
            finalizedState
          );

          console.log('[FINALIZATION][CALLBACK][RESULT]', {
            gameId,
            processed: callbackResult?.processed,
            tiePending: callbackResult?.tiePending,
            reason: callbackResult?.reason || null
          });
        } catch (error) {
          console.error('[FINALIZATION][CALLBACK][ERROR]', {
            gameId,
            message: error.message,
            stack: error.stack
          });
        }
      } else {
        console.warn('[FINALIZATION][CALLBACK][MISSING]', { gameId });
      }

      this.broadcaster.broadcastToGame(
        gameId,
        'game-over',
        {
          gameId,...(gameOverMetadata?.reason
            ? { reason: gameOverMetadata.reason }
            : {}),
          ...(Number.isInteger(gameOverMetadata?.playerIndex)
            ? { playerIndex: gameOverMetadata.playerIndex }
            : {}),
          winner: RoundValidator.determineRoundWinner(finalizedState),
          finalScores,
          capturedCards,
          tableCardsRemaining,
          deckRemaining,
          scoreBreakdowns,
          teamScoreBreakdowns,
          isPartyMode,
          isTournamentMode: finalizedState.tournamentMode === 'knockout',
          gameType
        },
        this.matchmaking
      );

      return finalizedState;
    } catch (error) {
      this.finalizedGameIds.delete(key);
      throw error;
    }
  }
}

module.exports = GameFinalizationService;
