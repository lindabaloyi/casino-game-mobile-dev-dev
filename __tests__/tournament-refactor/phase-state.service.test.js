'use strict';

const TournamentPhaseService = require(
    '../../multiplayer/server/services/TournamentPhaseService'
);

function player(id, score = 100) {
    return {
        id,
        cumulativeScore: score,
        cumulativeSpades: 5,
        cumulativeCards: 20,
        handsPlayed: 3,
        eliminated: false,
        status: 'active'
    };
}

function gameState() {
    return {
        playerStatuses: {},
        qualifiedPlayers: [],
        tournamentStatus: 'active',
        tournamentPhase: 'QUALIFYING',
        totalHands: 3,
        gameOver: false
    };
}

describe('TournamentPhaseService', () => {
    test('tie pending preserves active players without completing tournament', () => {
        const tournament = { phase: 'QUALIFYING', status: 'active' };
        const state = gameState();
        const players = [player('p1'), player('p2')];

        const result = TournamentPhaseService.applyTiePending(
            tournament, state, players
        );

        expect(result.tiePending).toBe(true);
        expect(tournament.status).toBe('tie_pending');
        expect(state.tournamentStatus).toBe('tie_pending');
        expect(state.gameOver).toBe(false);
        expect(state.qualifiedPlayers).toEqual(['p1', 'p2']);
        expect(state.playerStatuses).toEqual({
            p1: 'ACTIVE',
            p2: 'ACTIVE'
        });
        expect(players.every(p => !p.eliminated)).toBe(true);
    });

    test('invalid winner fails closed without recording a winner', () => {
        const tournament = { phase: 'FINAL', status: 'active' };
        const state = gameState();
        const players = [player('p1'), player('p2')];
        const map = new Map(players.map(p => [p.id, p]));

        const result = TournamentPhaseService.completeTournament(
            tournament,
            state,
            players,
            map,
            { winner: player('unknown') },
            'FINAL'
        );

        expect(result.success).toBe(false);
        expect(result.result.reason).toBe('INVALID_WINNER_ID');
        expect(tournament.status).toBe('tie_pending');
        expect(tournament.winner).toBeUndefined();
        expect(state.gameOver).toBe(false);
    });

    test('valid winner completes tournament and eliminates other active players', () => {
        const tournament = { phase: 'FINAL', status: 'active' };
        const state = gameState();
        const players = [player('p1'), player('p2')];
        const map = new Map(players.map(p => [p.id, p]));

        const result = TournamentPhaseService.completeTournament(
            tournament,
            state,
            players,
            map,
            { winner: players[0] },
            'FINAL'
        );

        expect(result.success).toBe(true);
        expect(result.winnerId).toBe('p1');
        expect(tournament.status).toBe('completed');
        expect(tournament.winnerUserId).toBe('p1');
        expect(state.tournamentPhase).toBe('COMPLETED');
        expect(state.gameOver).toBe(true);
        expect(state.playerStatuses).toEqual({
            p1: 'WINNER',
            p2: 'ELIMINATED'
        });
        expect(players[1].eliminated).toBe(true);
    });

    test('phase advancement resets only qualified players', () => {
        const tournament = {
            phase: 'QUALIFYING',
            phaseHandsPlayed: 3,
            totalHands: 3,
            status: 'active'
        };
        const state = gameState();
        const qualified = player('p1');
        const eliminated = player('p2');
        const map = new Map([
            ['p1', qualified],
            ['p2', eliminated]
        ]);

        const result = TournamentPhaseService.advancePhase(
            tournament,
            state,
            {
                qualified: [qualified],
                eliminated: [eliminated],
                nextPhase: 'SEMI_FINAL'
            },
            map,
            { SEMI_FINAL: 2 },
            'QUALIFYING'
        );

        expect(result.qualifiedIds).toEqual(['p1']);
        expect(result.eliminatedIds).toEqual(['p2']);
        expect(tournament.phase).toBe('SEMI_FINAL');
        expect(tournament.phaseHandsPlayed).toBe(0);
        expect(qualified.cumulativeScore).toBe(0);
        expect(qualified.cumulativeSpades).toBe(0);
        expect(qualified.cumulativeCards).toBe(0);
        expect(qualified.handsPlayed).toBe(0);
        expect(eliminated.cumulativeScore).toBe(100);
        expect(eliminated.cumulativeSpades).toBe(5);
        expect(eliminated.cumulativeCards).toBe(20);
        expect(eliminated.eliminated).toBe(true);
        expect(state.tournamentPhase).toBe('SEMI_FINAL');
    });

    test('missing player is rejected before any phase mutation', () => {
        const tournament = {
            phase: 'QUALIFYING',
            phaseHandsPlayed: 3,
            totalHands: 3,
            status: 'active'
        };
        const state = gameState();
        const qualified = player('p1');
        const map = new Map([['p1', qualified]]);

        expect(() => TournamentPhaseService.advancePhase(
            tournament,
            state,
            {
                qualified: [qualified],
                eliminated: [player('missing')],
                nextPhase: 'SEMI_FINAL'
            },
            map,
            { SEMI_FINAL: 2 },
            'QUALIFYING'
        )).toThrow(/player is missing/);

        expect(tournament.phase).toBe('QUALIFYING');
        expect(tournament.status).toBe('active');
        expect(qualified.cumulativeScore).toBe(100);
        expect(state.tournamentPhase).toBe('QUALIFYING');
    });
});
