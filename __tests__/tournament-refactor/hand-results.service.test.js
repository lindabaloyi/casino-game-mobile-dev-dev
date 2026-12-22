const TournamentHandResultService = require(
  '../../multiplayer/server/services/TournamentHandResultService'
);

describe('TournamentHandResultService', () => {
  const createTournament = () => ({
    players: [
      {
        id: 'p1',
        cumulativeScore: 10,
        cumulativeSpades: 2,
        cumulativeCards: 5,
        handsPlayed: 1
      },
      {
        id: 'p2',
        cumulativeScore: 8,
        cumulativeSpades: 1,
        cumulativeCards: 4,
        handsPlayed: 1
      },
      {
        id: 'p3',
        cumulativeScore: 6,
        cumulativeSpades: 0,
        cumulativeCards: 3,
        handsPlayed: 1
      },
      {
        id: 'p4',
        cumulativeScore: 4,
        cumulativeSpades: 1,
        cumulativeCards: 2,
        handsPlayed: 1
      }
    ]
  });

  const createGameState = () => ({
    players: [
      {
        id: 'p1',
        captures: [
          { suit: '♠' },
          { suit: '♥' },
          { suit: '♠' }
        ]
      },
      {
        id: 'p2',
        captures: [
          { suit: '♦' },
          { suit: '♠' }
        ]
      },
      {
        id: 'p3',
        captures: []
      },
      {
        id: 'p4',
        captures: [
          { suit: '♣' }
        ]
      }
    ]
  });

  const createResults = () => ({
    playerIds: ['p1', 'p2', 'p3', 'p4'],
    finalScores: [5, 7, 3, 2]
  });

  test('counts captured spades and cards for each player', () => {
    const result = TournamentHandResultService.prepare(
      createTournament(),
      createGameState(),
      createResults()
    );

    expect(result.success).toBe(true);

    expect(result.handResults.map(player => ({
      id: player.id,
      score: player.score,
      capturedSpades: player.capturedSpades,
      capturedCards: player.capturedCards
    }))).toEqual([
      { id: 'p1', score: 5, capturedSpades: 2, capturedCards: 3 },
      { id: 'p2', score: 7, capturedSpades: 1, capturedCards: 2 },
      { id: 'p3', score: 3, capturedSpades: 0, capturedCards: 0 },
      { id: 'p4', score: 2, capturedSpades: 0, capturedCards: 1 }
    ]);
  });

  test('calculates prospective cumulative totals correctly', () => {
    const result = TournamentHandResultService.prepare(
      createTournament(),
      createGameState(),
      createResults()
    );

    expect(result.success).toBe(true);

    expect(result.prospectivePlayers).toMatchObject([
      {
        id: 'p1',
        cumulativeScore: 15,
        cumulativeSpades: 4,
        cumulativeCards: 8,
        handsPlayed: 2
      },
      {
        id: 'p2',
        cumulativeScore: 15,
        cumulativeSpades: 2,
        cumulativeCards: 6,
        handsPlayed: 2
      },
      {
        id: 'p3',
        cumulativeScore: 9,
        cumulativeSpades: 0,
        cumulativeCards: 3,
        handsPlayed: 2
      },
      {
        id: 'p4',
        cumulativeScore: 6,
        cumulativeSpades: 1,
        cumulativeCards: 3,
        handsPlayed: 2
      }
    ]);
  });

  test('does not mutate the original tournament players', () => {
    const tournament = createTournament();
    const originalPlayers = JSON.parse(
      JSON.stringify(tournament.players)
    );

    const result = TournamentHandResultService.prepare(
      tournament,
      createGameState(),
      createResults()
    );

    expect(result.success).toBe(true);
    expect(tournament.players).toEqual(originalPlayers);
  });

  test('rejects a player with an invalid capture pile', () => {
    const gameState = createGameState();
    gameState.players[0].captures = null;

    const result = TournamentHandResultService.prepare(
      createTournament(),
      gameState,
      createResults()
    );

    expect(result).toMatchObject({
      success: false,
      error: {
        processed: false,
        reason: 'INVALID_CAPTURE_PILE',
        playerId: 'p1'
      }
    });
  });

  test('rejects missing player results', () => {
    const results = createResults();
    results.playerIds.pop();
    results.finalScores.pop();

    const result = TournamentHandResultService.prepare(
      createTournament(),
      createGameState(),
      results
    );

    expect(result).toMatchObject({
      success: false,
      error: {
        processed: false,
        reason: 'MISSING_PLAYER_RESULT'
      }
    });
  });
});
