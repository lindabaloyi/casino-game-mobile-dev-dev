/**
 * TournamentCoordinator
 * Handles tournament elimination after every hand.
 * Eliminates lowest scorer after each hand until one remains.
 */

const TournamentQualification = require('./TournamentQualification');

class TournamentCoordinator {
  constructor(gameManager, matchmaking, broadcaster, io) {
    this.gameManager = gameManager;
    this.matchmaking = matchmaking;
    this.broadcaster = broadcaster;
    this.io = io;
    this.activeTournaments = new Map();
  }

  isTournamentActive(gameState) {
    return gameState?.tournamentMode === 'knockout';
  }

  /**
   * Validate client-ready - reject eliminated players
   */
  handleClientReady(socketId, gameId, playerIndex) {
    const gameState = this.gameManager.getGameState(gameId);
    if (!gameState?.tournamentMode) return true;

    const player = gameState.players?.[playerIndex];
    if (!player) return false;
    return gameState.playerStatuses?.[player.id] !== 'ELIMINATED';
  }

  /**
   * Register an existing game as the first hand of a tournament
   * Called when a 'four-hands' game is created with tournamentMode flag
   */
  registerExistingGameAsTournament(gameState, players, io) {
    const tournamentId = gameState.tournamentId;
    
    const tournament = {
      id: tournamentId,
      phase: gameState.tournamentPhase || 'QUALIFYING',
      totalHands: gameState.totalHands || 4,
      currentHand: gameState.tournamentHand || 1,
      phaseHandsPlayed: 0,
      processedGameIds: new Set(),
      previousGameId: null,
      currentGameId: gameState.gameId,
      players: players.map((p, i) => ({
        id: p.userId || p.socket?.id || `guest_${i}`,
        socket: p.socket,
        socketId: p.socket?.id || null,
        name: p.socket?.userId || `Guest ${i + 1}`,
        cumulativeScore: 0,
        cumulativeSpades: 0,
        cumulativeCards: 0,
        handsPlayed: 0,
        eliminated: false
      })),
      status: 'active',
      config: {
        qualifyingHands: 4,
        qualifyingPlayers: 3,
        semifinalHands: 3,
        finalHands: 2
      }
    };
    
    this.activeTournaments.set(tournamentId, tournament);
    
    return tournament;
  }

  /**
   * Start the next hand using GameFactory
   */
  async _startNextHand(tournamentId) {
    const tournament = this.activeTournaments.get(tournamentId);
    if (!tournament) {
      return;
    }
    
    // Reject invalid states and acquire the transition lock synchronously.
    if (
      tournament.status === 'transitioning' ||
      tournament.status === 'tie_pending' ||
      tournament.status === 'completed' ||
      tournament.status === 'COMPLETED' ||
      tournament.currentGameId
    ) {
      return;
    }

    const activePlayers = tournament.players.filter(p => !p.eliminated);
    if (activePlayers.length < 2) {
      console.error(
        `[TournamentCoordinator] Cannot start next hand with ${activePlayers.length} active players.`
      );
      return;
    }

    tournament.status = 'transitioning';

    try {

    const playerCount = activePlayers.length;
    
    // Keep players in original order - no reordering needed
    // Winner tag already set in handleHandComplete, will be used to set currentPlayer below
    
    const gameType = this._getGameTypeForPlayerCount(playerCount);
    
    const playerEntries = activePlayers.map(p => ({
      socket: p.socket,
      userId: p.id
    }));
    
    let result;

    try {
      result = this.matchmaking._createGameFromEntries(gameType, playerEntries);
    } catch (error) {
      tournament.status = 'active';
      console.error('[TournamentCoordinator] Failed to create next hand:', error);
      return;
    }

    if (!result) {
      tournament.status = 'active';
      console.error('[TournamentCoordinator] Failed to create game');
      return;
    }

    const { gameId, gameState, players: resultPlayers } = result;
    
    // Ensure currentPlayer starts at 0 for the new game
    
    // Set currentPlayer to winner (tagged winner will be P1)
    // Use the winnerUserId tag set at end of previous hand
    const winnerUserId = tournament.winnerUserId;
    if (winnerUserId) {
      const winnerIdx = gameState.players.findIndex(p => p.userId === winnerUserId);
      if (winnerIdx !== -1) {
        gameState.currentPlayer = winnerIdx;
      }
    } else {
      console.warn(`[START_NEXT_HAND] No winner tag found, defaulting to index 0`);
      gameState.currentPlayer = 0;
    }
    
    gameState.tournamentMode = 'knockout';
    gameState.tournamentId = tournamentId;
    gameState.tournamentPhase = tournament.phase;
    gameState.tournamentHand = (tournament.phaseHandsPlayed || 0) + 1;
    gameState.totalHands = ({
      QUALIFYING: tournament.config?.qualifyingHands || 4,
      SEMI_FINAL: tournament.config?.semifinalHands || 3,
      FINAL: tournament.config?.finalHands || 2,
      FINAL_SHOWDOWN: tournament.config?.finalHands || 2
    })[tournament.phase];
    gameState.tournamentScores = {};
    gameState.qualifiedPlayers = [];
    gameState.playerStatuses = {};
    
    activePlayers.forEach(p => {
      gameState.tournamentScores[p.id] = p.cumulativeScore;
      gameState.playerStatuses[p.id] = 'ACTIVE';
    });
    
    this.gameManager.saveGameState(gameId, gameState);
    
    tournament.currentHand++;
    tournament.currentGameId = gameId;
    tournament.status = 'active';
    
    if (tournament.currentHand > 1) {
      await this._cleanupOldGame(tournament);
    }
    
    // Get player sockets and emit game-start with all data client needs
    const tournamentPlayers = tournament.players.filter(p => !p.eliminated);
    for (let i = 0; i < tournamentPlayers.length; i++) {
      const player = tournamentPlayers[i];
      const socket = player.socket;
      if (socket) {
        socket.emit('game-start', {
          gameId,
          gameState,
          playerNumber: i,
          myUserId: player.id,  // Player's actual userId for index verification
          playerInfos: gameState.players.map((p, idx) => ({
            playerNumber: idx,
            userId: p.userId,
            username: p.name || `Player ${idx + 1}`,
            avatar: p.avatar || 'lion'
          })),
          tournamentId,
          tournamentPhase: tournament.phase,
          tournamentHand: gameState.tournamentHand,
          totalHands: tournament.totalHands,
          message: `Hand ${gameState.tournamentHand} of ${gameState.totalHands} - ${tournament.phase}`
        });
      }
    }
    
    console.log(`[TournamentCoordinator] Started ${tournament.phase} hand ${tournament.currentHand}, gameId: ${gameId}`);
    return { gameId, gameState };
    } catch (error) {
      if (tournament.status === 'transitioning') {
        tournament.status = 'active';
      }

      console.error(
        '[TournamentCoordinator] Unexpected error starting next hand:',
        error
      );
      return;
    }
  }

  /**
   * Map player count to game type
   */
  _getGameTypeForPlayerCount(playerCount) {
    switch (playerCount) {
      case 4: return 'four-hands';
      case 3: return 'three-hands';
      case 2: return 'two-hands';
      default: return 'four-hands';
    }
  }

  /**
   * Close old game and clean up
   */
  async _cleanupOldGame(tournament) {
    const oldGameId = tournament.previousGameId;
    if (!oldGameId) return;
    
    const oldGame = this.gameManager.getGameState(oldGameId);
    if (oldGame) {
      this.gameManager.closeGame(oldGameId);
      console.log(`[TournamentCoordinator] Closed old game: ${oldGameId}`);
    }
  }

  /**
   * Called when a hand ends
   */
  handleHandComplete(gameState, results) {
    const tournamentId = gameState?.tournamentId;
    const tournament = this.activeTournaments.get(tournamentId);

    if (!tournament) {
      return { processed: false, reason: 'TOURNAMENT_NOT_FOUND' };
    }

    if (tournament.status === 'completed' ||
        tournament.status === 'COMPLETED') {
      return { processed: false, reason: 'TOURNAMENT_COMPLETED' };
    }

    if (tournament.status === 'tie_pending') {
      return { processed: false, reason: 'TIE_PENDING' };
    }

    if (!(tournament.processedGameIds instanceof Set)) {
      tournament.processedGameIds = new Set();
    }

    const gameId = results?.gameId ?? gameState?.gameId;

    if (gameId === null || gameId === undefined || String(gameId) === '') {
      throw new Error(
        '[TournamentCoordinator] Cannot complete a hand without a game ID.'
      );
    }

    const normalizedGameId = String(gameId);

    if (tournament.processedGameIds.has(normalizedGameId)) {
      return { processed: false, reason: 'DUPLICATE_HAND' };
    }

    if (
      tournament.currentGameId != null &&
      String(tournament.currentGameId) !== normalizedGameId
    ) {
      return { processed: false, reason: 'STALE_HAND' };
    }

    const phase = tournament.phase;
    const phaseLimits = {
      QUALIFYING: Number(tournament.config?.qualifyingHands ?? 4),
      SEMI_FINAL: Number(tournament.config?.semifinalHands ?? 3),
      FINAL: Number(tournament.config?.finalHands ?? 2),
      FINAL_SHOWDOWN: Number(tournament.config?.finalHands ?? 2)
    };

    const requiredHands = phaseLimits[phase];

    if (!Number.isInteger(requiredHands) || requiredHands < 1) {
      throw new Error(
        `[TournamentCoordinator] Unsupported or invalid phase: ${phase}`
      );
    }

    if (!Array.isArray(tournament.players) ||
        !Array.isArray(gameState.players)) {
      throw new Error(
        '[TournamentCoordinator] Tournament and game players must be arrays.'
      );
    }

    const activePlayers = tournament.players.filter(
      player => player && player.eliminated !== true &&
        String(player.status ?? '').toUpperCase() !== 'ELIMINATED'
    );

    const expectedPlayerCounts = {
      QUALIFYING: 4,
      SEMI_FINAL: 3,
      FINAL: 2,
      FINAL_SHOWDOWN: 2
    };

    if (activePlayers.length !== expectedPlayerCounts[phase]) {
      throw new Error(
        `[TournamentCoordinator] ${phase} requires ` +
        `${expectedPlayerCounts[phase]} active players; ` +
        `found ${activePlayers.length}.`
      );
    }

    const playerId = player => {
      const id = player?.userId ?? player?.id;
      return id == null || String(id).trim() === ''
        ? null
        : String(id);
    };

    const gamePlayersById = new Map();

    for (const player of gameState.players) {
      const id = playerId(player);

      if (id === null) {
        throw new Error(
          '[TournamentCoordinator] Game player is missing a stable ID.'
        );
      }

      if (gamePlayersById.has(id)) {
        throw new Error(
          `[TournamentCoordinator] Duplicate game player ID: ${id}`
        );
      }

      gamePlayersById.set(id, player);
    }

    const resultIds = results?.playerIds;
    const scores = Array.isArray(results?.finalScores)
      ? results.finalScores
      : gameState.scores;

    if (!Array.isArray(resultIds) || !Array.isArray(scores)) {
      throw new Error(
        '[TournamentCoordinator] Hand results must include player IDs and scores.'
      );
    }

    if (resultIds.length !== scores.length) {
      throw new Error(
        '[TournamentCoordinator] Player ID and score counts do not match.'
      );
    }

    const scoresById = new Map();

    for (let index = 0; index < resultIds.length; index++) {
      const id = resultIds[index] == null
        ? null
        : String(resultIds[index]);
      const score = Number(scores[index]);

      if (id === null || !Number.isFinite(score)) {
        throw new Error(
          '[TournamentCoordinator] Hand results contain an invalid ID or score.'
        );
      }

      if (scoresById.has(id)) {
        throw new Error(
          `[TournamentCoordinator] Duplicate score result for player ${id}.`
        );
      }

      scoresById.set(id, score);
    }

    // Validate every player's result before changing any tournament totals.
    const handResults = activePlayers.map(player => {
      const id = playerId(player);

      if (id === null) {
        throw new Error(
          '[TournamentCoordinator] Tournament player is missing a stable ID.'
        );
      }

      const gamePlayer = gamePlayersById.get(id);
      const score = scoresById.get(id);

      if (!gamePlayer || score === undefined) {
        throw new Error(
          `[TournamentCoordinator] Missing game player or score for ${id}.`
        );
      }

      const captures = gamePlayer.captures;

      if (!Array.isArray(captures)) {
        throw new Error(
          `[TournamentCoordinator] Invalid capture pile for player ${id}.`
        );
      }

      return {
        player,
        id,
        score,
        capturedCards: captures.length
      };
    });

    // The mutation phase begins only after all hand data has been validated.
    for (const result of handResults) {
      result.player.cumulativeScore =
        (Number(result.player.cumulativeScore) || 0) + result.score;

      result.player.cumulativeCards =
        (Number(result.player.cumulativeCards) || 0) +
        result.capturedCards;

      result.player.handsPlayed =
        (Number(result.player.handsPlayed) || 0) + 1;
    }

    tournament.processedGameIds.add(normalizedGameId);
    tournament.phaseHandsPlayed =
      (Number(tournament.phaseHandsPlayed) || 0) + 1;

    tournament.previousGameId = gameId;
    tournament.currentGameId = null;

    gameState.playerStatuses = {};
    gameState.qualifiedPlayers = activePlayers.map(player => player.id);

    for (const player of activePlayers) {
      gameState.playerStatuses[player.id] = 'ACTIVE';
    }

    gameState.gameOver = false;
    gameState.tournamentPhase = phase;
    gameState.tournamentStatus = 'active';

    // An individual hand ending never eliminates a player.
    if (tournament.phaseHandsPlayed < requiredHands) {
      console.log(
        `[TournamentCoordinator] ${phase}: hand ` +
        `${tournament.phaseHandsPlayed}/${requiredHands}; no elimination.`
      );

      setTimeout(() => {
        const current = this.activeTournaments.get(tournamentId);

        if (
          current === tournament &&
          current.status === 'active' &&
          !current.currentGameId
        ) {
          this._startNextHand(tournamentId).catch(error => {
            console.error(
              '[TournamentCoordinator] Failed to start next hand:',
              error
            );
          });
        }
      }, 10000);

      return {
        processed: true,
        phase,
        phaseComplete: false,
        gameOver: false
      };
    }

    // All ranking and decision-boundary logic belongs to this helper.
    const decision = TournamentQualification.determineQualification(
      tournament.players,
      phase,
      tournament.config
    );

    TournamentQualification.logQualificationProcess(
      tournament.players,
      phase,
      decision
    );

    if (decision.tiePending) {
      tournament.status = 'tie_pending';
      gameState.tournamentStatus = 'tie_pending';
      gameState.tournamentPhase = phase;
      gameState.gameOver = false;

      // No player is eliminated while the decision remains unresolved.
      gameState.qualifiedPlayers = activePlayers.map(player => player.id);

      for (const player of activePlayers) {
        gameState.playerStatuses[player.id] = 'ACTIVE';
      }

      return {
        processed: true,
        phase,
        phaseComplete: true,
        tiePending: true,
        gameOver: false
      };
    }

    if (phase === 'FINAL' || phase === 'FINAL_SHOWDOWN') {
      const winner = decision.winner;

      if (!winner) {
        throw new Error(
          '[TournamentCoordinator] Final qualification returned no winner.'
        );
      }

      const winnerId = playerId(winner);

      if (winnerId === null) {
        throw new Error(
          '[TournamentCoordinator] Tournament winner has no stable ID.'
        );
      }

      tournament.winnerUserId = winnerId;
      tournament.winner = winnerId;
      tournament.status = 'completed';

      gameState.tournamentWinnerId = winnerId;
      gameState.playerStatuses = {};
      gameState.qualifiedPlayers = [winner.id];
      gameState.tournamentPhase = 'COMPLETED';
      gameState.tournamentStatus = 'completed';
      gameState.gameOver = true;

      for (const player of activePlayers) {
        if (playerId(player) === winnerId) {
          gameState.playerStatuses[player.id] = 'WINNER';
        } else {
          player.eliminated = true;
          player.status = 'eliminated';
          gameState.playerStatuses[player.id] = 'ELIMINATED';
        }
      }

      console.log(
        `[TournamentCoordinator] Tournament winner: ${winnerId}`
      );

      // Keep the completed record available for result and leaderboard queries.
      return {
        processed: true,
        phase,
        phaseComplete: true,
        winnerId,
        gameOver: true
      };
    }

    const qualified = decision.qualified;
    const eliminated = decision.eliminated;

    for (const player of qualified) {
      player.eliminated = false;
      player.status = 'active';
      gameState.playerStatuses[player.id] = 'QUALIFIED';
    }

    for (const player of eliminated) {
      player.eliminated = true;
      player.status = 'eliminated';
      gameState.playerStatuses[player.id] = 'ELIMINATED';
    }

    const nextPhase = decision.nextPhase;

    if (!nextPhase || !phaseLimits[nextPhase]) {
      throw new Error(
        `[TournamentCoordinator] Invalid next phase from ${phase}.`
      );
    }

    tournament.phase = nextPhase;
    tournament.phaseHandsPlayed = 0;
    tournament.totalHands = phaseLimits[nextPhase];
    tournament.status = 'active';

    // Reset phase-local totals only for the players who advance.
    TournamentQualification.resetQualifiedPlayers(qualified);

    gameState.tournamentPhase = nextPhase;
    gameState.tournamentStatus = 'active';
    gameState.totalHands = phaseLimits[nextPhase];
    gameState.gameOver = false;

    console.log(
      `[TournamentCoordinator] Phase transition: ${phase} -> ${nextPhase}; ` +
      `${qualified.length} players advance.`
    );

    setTimeout(() => {
      const current = this.activeTournaments.get(tournamentId);

      if (
        current === tournament &&
        current.status === 'active' &&
        !current.currentGameId
      ) {
        this._startNextHand(tournamentId).catch(error => {
          console.error(
            '[TournamentCoordinator] Failed to start next phase:',
            error
          );
        });
      }
    }, 10000);

    return {
      processed: true,
      phase,
      phaseComplete: true,
      nextPhase,
      qualifiedIds: qualified.map(playerId),
      eliminatedIds: eliminated.map(playerId),
      gameOver: false
    };
  }

  /**
   * Main entry point for tournament round end (called from GameCoordinatorService)
   */
  handleRoundEnd(gameState, gameId, lastAction) {
    const phase = gameState?.tournamentPhase;
    
    if (phase === 'QUALIFYING' || phase === 'SEMI_FINAL' || phase === 'FINAL' || phase === 'FINAL_SHOWDOWN') {
      return this._handleTournamentRoundEnd(gameState, gameId);
    }
    
    return { state: gameState, gameOver: false };
  }

  /**
   * Handle tournament round end - check if hand is complete
   */
      _handleTournamentRoundEnd(gameState, gameId) {
  const tournament = this.activeTournaments.get(gameState.tournamentId);

  if (!tournament) {
    console.error(`[TournamentCoordinator] Tournament not found for game ${gameId}.`);
    return {
      state: gameState,
      gameOver: false,
      nextHand: false,
      processed: false,
      reason: 'TOURNAMENT_NOT_FOUND'
    };
  }

  const isHandComplete =
    gameState.gameOver === true ||
    gameState.roundEndReason !== undefined;

  if (!isHandComplete) {
    return { state: gameState, gameOver: false, nextHand: false, processed: false };
  }

  const results = {
    gameId,
    playerIds: (gameState.players || []).map(p => p.userId ?? p.id),
    finalScores: gameState.scores || [],
    scoreBreakdowns: gameState.scoreBreakdowns || []
  };

  const outcome = this.handleHandComplete(gameState, results);

  if (!outcome || outcome.processed !== true) {
    return {
      state: gameState,
      gameOver: gameState.tournamentPhase === 'COMPLETED',
      nextHand: false,
      processed: false,
      reason: outcome?.reason || 'HAND_NOT_PROCESSED'
    };
  }

  if (outcome.tiePending) {
    gameState.gameOver = false;
    return {
      state: gameState,
      gameOver: false,
      nextHand: false,
      processed: true,
      tiePending: true
    };
  }

  const tournamentComplete =
    outcome.gameOver === true ||
    gameState.tournamentPhase === 'COMPLETED';

  if (!tournamentComplete) {
    gameState.gameOver = false;
  }

  return {
    state: gameState,
    gameOver: tournamentComplete,
    nextHand: !tournamentComplete,
    processed: true,
    phaseComplete: outcome.phaseComplete === true,
    nextPhase: outcome.nextPhase,
    qualifiedIds: outcome.qualifiedIds,
    eliminatedIds: outcome.eliminatedIds,
    winnerId: outcome.winnerId
  };
}

  /**
   * Get tournament state (for debugging/API)
   */
  getTournamentState(tournamentId) {
    return this.activeTournaments.get(tournamentId);
  }

  /**
   * Get current leaderboard
   */
  getLeaderboard(tournamentId) {
    const tournament = this.activeTournaments.get(tournamentId);
    if (!tournament) return null;
    
    return [...tournament.players]
      .sort((a, b) => b.cumulativeScore - a.cumulativeScore)
      .map(p => ({
        id: p.id,
        name: p.name,
        score: p.cumulativeScore,
        handsPlayed: p.handsPlayed,
        eliminated: p.eliminated
      }));
  }
}

module.exports = TournamentCoordinator;