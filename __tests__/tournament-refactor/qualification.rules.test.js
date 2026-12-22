'use strict';

const q = require('../../multiplayer/server/services/TournamentQualification');

function p(id, points, cards, spades = 0) {
    return {
        id,
        cumulativeScore: points,
        cumulativeCards: cards,
        cumulativeSpades: spades,
        status: 'active',
        eliminated: false
    };
}

describe('Custom tournament qualification rules', () => {
    test('qualifying selects the top three of four', () => {
        const r = q.determineQualification([
            p('p1', 420, 29),
            p('p2', 380, 28),
            p('p3', 450, 30),
            p('p4', 210, 18)
        ], 'QUALIFYING', { qualifyingPlayers: 3 });

        expect(r.qualified.map(x => x.id)).toEqual(['p3', 'p1', 'p2']);
        expect(r.eliminated.map(x => x.id)).toEqual(['p4']);
        expect(r.nextPhase).toBe('SEMI_FINAL');
    });

    test('semifinal selects the top two of three', () => {
        const r = q.determineQualification([
            p('p1', 300, 25),
            p('p2', 280, 24),
            p('p3', 250, 20)
        ], 'SEMI_FINAL');

        expect(r.qualified.map(x => x.id)).toEqual(['p1', 'p2']);
        expect(r.eliminated.map(x => x.id)).toEqual(['p3']);
        expect(r.nextPhase).toBe('FINAL');
    });

    test('captured spades break a points tie before captured-card count', () => {
        const r = q.determineQualification([
            p('p1', 100, 20, 99),
            p('p2', 100, 25, 0),
            p('p3', 90, 30)
        ], 'SEMI_FINAL');

        expect(r.qualified.map(x => x.id)).toEqual(['p1', 'p2']);
    });

    test('captured-card count breaks a tie when points and spades match', () => {
        const r = q.determineQualification([
            p('p1', 100, 20, 5),
            p('p2', 100, 25, 5),
            p('p3', 90, 30, 9)
        ], 'SEMI_FINAL');

        expect(r.qualified.map(x => x.id)).toEqual(['p2', 'p1']);
    });

    test('a tie at the qualification cutoff pauses the phase', () => {
        const r = q.determineQualification([
            p('p1', 400, 30),
            p('p2', 350, 28),
            p('p3', 200, 20, 5),
            p('p4', 200, 20, 5)
        ], 'QUALIFYING', { qualifyingPlayers: 3 });

        expect(r.tiePending).toBe(true);
        expect(r.qualified).toEqual([]);
        expect(r.eliminated).toEqual([]);
        expect(r.nextPhase).toBeNull();
    });

    test('a final tie does not invent a winner', () => {
        const r = q.determineQualification([
            p('p1', 100, 20),
            p('p2', 100, 20)
        ], 'FINAL');

        expect(r.tiePending).toBe(true);
        expect(r.winner).toBeNull();
        expect(r.qualified).toEqual([]);
        expect(r.eliminated).toEqual([]);
    });

    test('a clear final ranking declares one winner', () => {
        const r = q.determineQualification([
            p('p1', 100, 20),
            p('p2', 90, 30)
        ], 'FINAL');

        expect(r.tiePending).toBe(false);
        expect(r.winner.id).toBe('p1');
        expect(r.eliminated.map(x => x.id)).toEqual(['p2']);
    });

    test('one player cannot automatically win the final', () => {
        expect(() => q.determineQualification([
            p('p1', 100, 20)
        ], 'FINAL')).toThrow(/exactly 2 active players/);
    });

    test('equal points and spades are ranked by captured-card count', () => {
        const a = p('p1', 100, 20, 5);
        const b = p('p2', 100, 25, 5);

        expect(q.compareTournamentPlayers(a, b)).toBeGreaterThan(0);
        expect(q.sameTournamentRank(a, b)).toBe(false);
    });

    test('players remain tied only when all three metrics are equal', () => {
        const a = p('p1', 100, 20, 5);
        const b = p('p2', 100, 20, 5);

        expect(q.compareTournamentPlayers(a, b)).toBe(0);
        expect(q.sameTournamentRank(a, b)).toBe(true);
    });

    test('spades take precedence over captured-card count', () => {
        const a = p('p1', 100, 20, 9);
        const b = p('p2', 100, 30, 2);

        expect(q.compareTournamentPlayers(a, b)).toBeLessThan(0);
        expect(q.sameTournamentRank(a, b)).toBe(false);
    });
});
