'use strict';

/**
 * Tournament ranking rules:
 * 1. Higher cumulative points rank first.
 * 2. If points tie, more cards in the capture pile rank first.
 * 3. If both metrics tie, the ranking remains unresolved.
 *
 * This module deliberately does not use the normal game's spade/hash
 * tie-breakers. Normal game scoring is not modified.
 */

function getPlayerId(player) {
    return player?.userId ?? player?.id ?? null;
}

function getPoints(player) {
    const value = Number(player?.cumulativeScore ?? player?.score ?? 0);
    return Number.isFinite(value) ? value : 0;
}

function getCapturedCards(player) {
    const value = Number(
        player?.cumulativeCards ??
        player?.capturedCards ??
        player?.captures?.length ??
        0
    );
    return Number.isFinite(value) ? value : 0;
}

function compareTournamentPlayers(a, b) {
    const pointsDifference = getPoints(b) - getPoints(a);
    if (pointsDifference !== 0) return pointsDifference;

    return getCapturedCards(b) - getCapturedCards(a);
}

function sameTournamentRank(a, b) {
    return Boolean(a && b) &&
        getPoints(a) === getPoints(b) &&
        getCapturedCards(a) === getCapturedCards(b);
}

function determineQualification(players, phase, config = {}) {
    const activePlayers = (Array.isArray(players) ? players : [])
        .filter(player =>
            player &&
            getPlayerId(player) !== null &&
            player.status !== 'eliminated' &&
            player.eliminated !== true
        );

    const rankedPlayers = [...activePlayers].sort(compareTournamentPlayers);

    let qualifiedCount;
    let nextPhase;

    switch (phase) {
        case 'QUALIFYING':
            qualifiedCount = Number(config.qualifyingPlayers ?? 3);
            nextPhase = 'SEMI_FINAL';
            break;

        case 'SEMI_FINAL':
            qualifiedCount = 2;
            nextPhase = 'FINAL';
            break;

        case 'FINAL':
        case 'FINAL_SHOWDOWN':
            if (rankedPlayers.length !== 2) {
                throw new Error(
                    `${phase} requires exactly 2 active players; ` +
                    `received ${rankedPlayers.length}.`
                );
            }

            if (sameTournamentRank(rankedPlayers[0], rankedPlayers[1])) {
                return {
                    rankedPlayers,
                    qualified: [],
                    eliminated: [],
                    nextPhase: null,
                    tiePending: true,
                    winner: null
                };
            }

            return {
                rankedPlayers,
                qualified: [rankedPlayers[0]],
                eliminated: rankedPlayers.slice(1),
                nextPhase: null,
                tiePending: false,
                winner: rankedPlayers[0]
            };

        default:
            throw new Error(`Unsupported tournament phase: ${phase}`);
    }

    if (!Number.isInteger(qualifiedCount) ||
        qualifiedCount < 1 ||
        qualifiedCount >= rankedPlayers.length) {
        throw new Error(
            `Invalid qualification count ${qualifiedCount} for ${rankedPlayers.length} players`
        );
    }

    // Never eliminate a player when the cutoff is tied on BOTH metrics.
    if (
        rankedPlayers.length > qualifiedCount &&
        sameTournamentRank(
            rankedPlayers[qualifiedCount - 1],
            rankedPlayers[qualifiedCount]
        )
    ) {
        return {
            rankedPlayers,
            qualified: [],
            eliminated: [],
            nextPhase: null,
            tiePending: true,
            winner: null
        };
    }

    return {
        rankedPlayers,
        qualified: rankedPlayers.slice(0, qualifiedCount),
        eliminated: rankedPlayers.slice(qualifiedCount),
        nextPhase,
        tiePending: false,
        winner: null
    };
}

function logQualificationProcess(players, phase, result) {
    console.log(`[TournamentQualification] Phase: ${phase}`);

    for (const player of result.rankedPlayers ?? []) {
        console.log(
            `  ${getPlayerId(player)}: points=${getPoints(player)}, ` +
            `capturedCards=${getCapturedCards(player)}`
        );
    }

    if (result.tiePending) {
        console.warn(
            '[TournamentQualification] Tie at decision boundary; ' +
            'qualification/elimination is pending.'
        );
    }
}

function logQualificationBreakdown(players, phase, result) {
    logQualificationProcess(players, phase, result);
}

function resetQualifiedPlayers(players) {
    for (const player of players ?? []) {
        player.cumulativeScore = 0;
        player.cumulativeCards = 0;
        player.handsPlayed = 0;
        player.status = 'active';
        player.eliminated = false;
    }

    return players;
}

function markEliminated(players) {
    for (const player of players ?? []) {
        player.status = 'eliminated';
        player.eliminated = true;
    }

    return players;
}

module.exports = {
    determineQualification,
    logQualificationProcess,
    logQualificationBreakdown,
    resetQualifiedPlayers,
    markEliminated,
    compareTournamentPlayers,
    sameTournamentRank
};