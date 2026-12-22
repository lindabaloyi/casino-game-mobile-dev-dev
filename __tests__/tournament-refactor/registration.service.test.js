const TournamentRegistrationService = require(
  '../../multiplayer/server/services/TournamentRegistrationService'
);

describe('TournamentRegistrationService', () => {
  function createGameState(overrides = {}) {
    return {
      tournamentId: 'tournament-1',
      gameId: 'game-1',
      tournamentMode: 'knockout',
      totalHands: 1,
      ...overrides
    };
  }

  function createPlayers() {
    return [
      { userId: 'user-1', socket: { id: 'socket-1', userId: 'user-1' } },
      { userId: 'user-2', socket: { id: 'socket-2', userId: 'user-2' } },
      { userId: 'user-3', socket: { id: 'socket-3', userId: 'user-3' } },
      { userId: 'user-4', socket: { id: 'socket-4', userId: 'user-4' } }
    ];
  }

  test('registers the existing qualifying game', () => {
    const tournaments = new Map();
    const gameState = createGameState();

    const tournament =
      TournamentRegistrationService.registerExistingGameAsTournament(
        gameState,
        createPlayers(),
        tournaments
      );

    expect(tournaments.get('tournament-1')).toBe(tournament);
    expect(tournament.id).toBe('tournament-1');
    expect(tournament.currentGameId).toBe('game-1');
    expect(tournament.previousGameId).toBeNull();
    expect(tournament.status).toBe('active');
  });

  test('initializes one game for each tournament phase', () => {
    const tournament =
      TournamentRegistrationService.registerExistingGameAsTournament(
        createGameState(),
        createPlayers(),
        new Map()
      );

    expect(tournament.phase).toBe('QUALIFYING');
    expect(tournament.totalHands).toBe(1);
    expect(tournament.currentHand).toBe(1);
    expect(tournament.phaseHandsPlayed).toBe(0);

    expect(tournament.config).toEqual({
      qualifyingHands: 1,
      qualifyingPlayers: 3,
      semifinalHands: 1,
      finalHands: 1
    });
  });

  test('initializes all four players with zero tournament statistics', () => {
    const players = createPlayers();

    const tournament =
      TournamentRegistrationService.registerExistingGameAsTournament(
        createGameState(),
        players,
        new Map()
      );

    expect(tournament.players).toHaveLength(4);

    tournament.players.forEach((player, index) => {
      expect(player.id).toBe(players[index].userId);
      expect(player.socket).toBe(players[index].socket);
      expect(player.socketId).toBe(players[index].socket.id);
      expect(player.cumulativeScore).toBe(0);
      expect(player.cumulativeSpades).toBe(0);
      expect(player.cumulativeCards).toBe(0);
      expect(player.handsPlayed).toBe(0);
      expect(player.eliminated).toBe(false);
      expect(player.status).toBeUndefined();
    });
  });

  test('preserves explicitly supplied phase and game values', () => {
    const tournament =
      TournamentRegistrationService.registerExistingGameAsTournament(
        createGameState({
          tournamentPhase: 'SEMI_FINAL',
          totalHands: 1,
          tournamentHand: 2
        }),
        createPlayers(),
        new Map()
      );

    expect(tournament.phase).toBe('SEMI_FINAL');
    expect(tournament.totalHands).toBe(1);
    expect(tournament.currentHand).toBe(2);
  });

  test('creates an independent processed-game set for each tournament', () => {
    const tournaments = new Map();

    const first =
      TournamentRegistrationService.registerExistingGameAsTournament(
        createGameState({ tournamentId: 'first' }),
        createPlayers(),
        tournaments
      );

    const second =
      TournamentRegistrationService.registerExistingGameAsTournament(
        createGameState({ tournamentId: 'second' }),
        createPlayers(),
        tournaments
      );

    first.processedGameIds.add('game-processed');

    expect(second.processedGameIds.has('game-processed')).toBe(false);
  });
});
