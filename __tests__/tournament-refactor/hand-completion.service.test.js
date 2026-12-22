jest.mock('../../multiplayer/server/services/TournamentQualification', () => ({
  determineQualification: jest.fn(),
  logQualificationProcess: jest.fn()
}));

jest.mock('../../multiplayer/server/services/TournamentHandResultService', () => ({
  getPlayerId: player => String(player.id),
  prepare: jest.fn()
}));

jest.mock('../../multiplayer/server/services/TournamentPhaseService', () => ({
  advancePhase: jest.fn(),
  applyTiePending: jest.fn(),
  completeTournament: jest.fn()
}));

const TournamentQualification = require(
  '../../multiplayer/server/services/TournamentQualification'
);
const TournamentHandResultService = require(
  '../../multiplayer/server/services/TournamentHandResultService'
);
const TournamentPhaseService = require(
  '../../multiplayer/server/services/TournamentPhaseService'
);
const TournamentHandCompletionService = require(
  '../../multiplayer/server/services/TournamentHandCompletionService'
);

describe('TournamentHandCompletionService', () => {
  let tournament;
  let gameState;
  let player;
  let context;

  function completeGame() {
    return TournamentHandCompletionService.handleHandComplete.call(
      context,
      gameState,
      {
        gameId: gameState.gameId,
        playerIds: ['p1'],
        finalScores: [2],
        scoreBreakdowns: []
      }
    );
  }

  beforeEach(() => {
    jest.useFakeTimers();

    player = {
      id: 'p1',
      cumulativeScore: 10,
      cumulativeSpades: 1,
      cumulativeCards: 4,
      handsPlayed: 0,
      eliminated: false
    };

    tournament = {
      id: 'tournament-1',
      phase: 'QUALIFYING',
      status: 'active',
      players: [player],
      config: {
        qualifyingHands: 1,
        qualifyingPlayers: 3,
        semifinalHands: 1,
        finalHands: 1
      },
      phaseHandsPlayed: 0,
      currentGameId: 'game-1',
      previousGameId: null,
      processedGameIds: new Set(),
      phaseScoreBreakdowns: {}
    };

    gameState = {
      tournamentId: 'tournament-1',
      gameId: gameState.gameId,
      playerStatuses: {},
      qualifiedPlayers: [],
      tournamentStatus: 'active',
      tournamentPhase: 'QUALIFYING',
      gameOver: false
    };

    context = {
      activeTournaments: new Map([['tournament-1', tournament]]),
      _startNextHand: jest.fn().mockResolvedValue(undefined)
    };

    TournamentHandResultService.prepare.mockReturnValue({
      success: true,
      activePlayers: [player],
      tournamentPlayersById: new Map([['p1', player]]),
      handResults: [{
        player,
        score: 2,
        capturedSpades: 1,
        capturedCards: 2
      }],
      prospectivePlayers: [{
        ...player,
        cumulativeScore: 12,
        cumulativeSpades: 2,
        cumulativeCards: 6,
        handsPlayed: 1
      }]
    });

    TournamentHandResultService.prepare.mockClear();
    TournamentQualification.determineQualification.mockReset();
    TournamentQualification.logQualificationProcess.mockReset();

    TournamentPhaseService.advancePhase.mockReset();
    TournamentPhaseService.advancePhase.mockImplementation(
      (currentTournament, currentGameState, decision, playersById, limits) => {
        const nextPhase = decision.nextPhase;
        const qualifiedIds = decision.qualified.map(p => String(p.id));
        const eliminatedIds = decision.eliminated.map(p => String(p.id));

        qualifiedIds.forEach(id => {
          const qualifiedPlayer = playersById.get(id);
          qualifiedPlayer.eliminated = false;
          qualifiedPlayer.status = 'active';
          qualifiedPlayer.cumulativeScore = 0;
          qualifiedPlayer.cumulativeSpades = 0;
          qualifiedPlayer.cumulativeCards = 0;
          currentGameState.playerStatuses[id] = 'QUALIFIED';
        });

        eliminatedIds.forEach(id => {
          const eliminatedPlayer = playersById.get(id);
          eliminatedPlayer.eliminated = true;
          eliminatedPlayer.status = 'eliminated';
          currentGameState.playerStatuses[id] = 'ELIMINATED';
        });

        currentTournament.phase = nextPhase;
        currentTournament.phaseHandsPlayed = 0;
        currentTournament.totalHands = limits[nextPhase];
        currentTournament.status = 'active';

        currentGameState.tournamentPhase = nextPhase;
        currentGameState.tournamentStatus = 'active';
        currentGameState.totalHands = limits[nextPhase];
        currentGameState.qualifiedPlayers = qualifiedIds;
        currentGameState.gameOver = false;

        return {
          processed: true,
          phaseComplete: true,
          nextPhase,
          qualifiedIds,
          eliminatedIds,
          gameOver: false
        };
      }
    );

    TournamentPhaseService.applyTiePending.mockReset();
    TournamentPhaseService.applyTiePending.mockImplementation(
      (currentTournament, currentGameState) => {
        currentTournament.status = 'tie_pending';
        currentGameState.tournamentStatus = 'tie_pending';

        return {
          processed: true,
          phaseComplete: true,
          tiePending: true,
          gameOver: false
        };
      }
    );

    TournamentPhaseService.completeTournament.mockReset();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('completes qualifying after one game and schedules the semifinal', async () => {
    const eliminatedPlayer = {
      id: 'p2',
      cumulativeScore: 5,
      cumulativeSpades: 0,
      cumulativeCards: 2,
      eliminated: false
    };

    tournament.players.push(eliminatedPlayer);

    TournamentHandResultService.prepare.mockReturnValue({
      success: true,
      activePlayers: [player, eliminatedPlayer],
      tournamentPlayersById: new Map([
        ['p1', player],
        ['p2', eliminatedPlayer]
      ]),
      handResults: [
        { player, score: 2, capturedSpades: 1, capturedCards: 2 },
        { player: eliminatedPlayer, score: 0, capturedSpades: 0, capturedCards: 0 }
      ],
      prospectivePlayers: [
        { ...player, cumulativeScore: 12, cumulativeSpades: 2, cumulativeCards: 6 },
        { ...eliminatedPlayer, cumulativeScore: 5, cumulativeSpades: 0, cumulativeCards: 2 }
      ]
    });

    TournamentQualification.determineQualification.mockReturnValue({
      tiePending: false,
      qualified: [player],
      eliminated: [eliminatedPlayer],
      nextPhase: 'SEMI_FINAL'
    });

    const result = completeGame();

    expect(result).toMatchObject({
      processed: true,
      phase: 'QUALIFYING',
      phaseComplete: true,
      nextPhase: 'SEMI_FINAL',
      qualifiedIds: ['p1'],
      eliminatedIds: ['p2'],
      gameOver: false
    });

    expect(tournament.phase).toBe('SEMI_FINAL');
    expect(tournament.phaseHandsPlayed).toBe(0);
    expect(tournament.currentGameId).toBeNull();
    expect(tournament.previousGameId).toBe('game-1');
    expect(tournament.processedGameIds.has('game-1')).toBe(true);

    expect(player.cumulativeScore).toBe(0);
    expect(eliminatedPlayer.eliminated).toBe(true);

    expect(gameState.tournamentPhase).toBe('QUALIFICATION_REVIEW');
    expect(gameState.qualificationCountdown).toBe(10);

    expect(context._startNextHand).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(9999);
    expect(context._startNextHand).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(context._startNextHand).toHaveBeenCalledTimes(1);
    expect(context._startNextHand).toHaveBeenCalledWith('tournament-1');
  });

  test('does not schedule the next phase if tournament status changes during the delay', async () => {
    TournamentQualification.determineQualification.mockReturnValue({
      tiePending: false,
      qualified: [player],
      eliminated: [],
      nextPhase: 'SEMI_FINAL'
    });

    completeGame();

    tournament.status = 'tie_pending';

    await jest.advanceTimersByTimeAsync(10000);

    expect(context._startNextHand).not.toHaveBeenCalled();
  });

  test('does not process the same completed game twice', () => {
    tournament.processedGameIds.add('game-1');

    const result = completeGame();

    expect(result).toEqual({
      processed: false,
      reason: 'DUPLICATE_HAND'
    });

    expect(TournamentHandResultService.prepare).not.toHaveBeenCalled();
    expect(TournamentQualification.determineQualification).not.toHaveBeenCalled();
  });

  test('rejects a game that does not match the active tournament game', () => {
    gameState.gameId = 'old-game';

    const result = completeGame();

    expect(result).toEqual({
      processed: false,
      reason: 'STALE_HAND'
    });

    expect(TournamentHandResultService.prepare).not.toHaveBeenCalled();
  });

  test('leaves a tied elimination decision pending', () => {
    TournamentQualification.determineQualification.mockReturnValue({
      tiePending: true
    });

    const result = completeGame();

    expect(TournamentPhaseService.applyTiePending).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      processed: true,
      tiePending: true
    });

    expect(tournament.status).toBe('tie_pending');
    expect(context._startNextHand).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  test('completes the final game without scheduling another game', () => {
    tournament.phase = 'FINAL';
    gameState.tournamentPhase = 'FINAL';

    TournamentQualification.determineQualification.mockReturnValue({
      tiePending: false,
      winner: player
    });

    TournamentPhaseService.completeTournament.mockReturnValue({
      success: true,
      winnerId: 'p1',
      result: {
        processed: true,
        phase: 'FINAL',
        phaseComplete: true,
        gameOver: true,
        winnerId: 'p1'
      }
    });

    const result = completeGame();

    expect(result).toMatchObject({
      processed: true,
      phase: 'FINAL',
      phaseComplete: true,
      gameOver: true,
      winnerId: 'p1'
    });

    expect(TournamentPhaseService.completeTournament).toHaveBeenCalledTimes(1);
    expect(context._startNextHand).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  test('does not process a game when the tournament does not exist', () => {
    context.activeTournaments.clear();

    const result = completeGame();

    expect(result).toEqual({
      processed: false,
      reason: 'TOURNAMENT_NOT_FOUND'
    });
  });
});




