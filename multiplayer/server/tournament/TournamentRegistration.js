class TournamentRegistration {
    static registerExistingGameAsTournament(
        gameState,
        players,
        activeTournaments,
        gameId = gameState?.gameId
    ) {
        if (!gameState || !Array.isArray(gameState.players)) {
            throw new Error('Invalid game state for tournament registration');
        }

        if (!Array.isArray(players) || players.length !== 4 ||
            gameState.players.length !== 4) {
            throw new Error('Qualifying requires exactly four players');
        }

        if (!gameState.tournamentId) {
            throw new Error('Tournament ID is missing');
        }

        const tournamentPlayers = gameState.players.map((gamePlayer, index) => {
            const userId = gamePlayer.userId || gamePlayer.id;

            const registration = players.find(player =>
                (player.userId || player.socket?.userId || player.socket?.id) === userId
            );

            if (!userId || !registration) {
                throw new Error('Missing registration for game player ' + (index + 1));
            }

            return {
                id: userId,
                socket: registration.socket || null,
                socketId: registration.socket?.id || null,
                name: registration.name || gamePlayer.name || ('Player ' + (index + 1)),
                cumulativeScore: 0,
                cumulativeSpades: 0,
                cumulativeCards: 0,
                eliminated: false,
                status: 'ACTIVE'
            };
        });

        const playerIds = tournamentPlayers.map(player => player.id);

        if (new Set(playerIds).size !== 4) {
            throw new Error('Qualifying players must have four distinct identities');
        }

        const tournament = {
            id: gameState.tournamentId,
            phase: 'QUALIFYING',
            status: 'active',
            currentGameId: gameId || null,
            previousGameId: null,
            processedGameIds: new Set(),
            players: tournamentPlayers,
            config: {
                qualifyingPlayers: 3
            }
        };

        gameState.tournamentMode = 'knockout';
        gameState.tournamentPhase = 'QUALIFYING';
        gameState.tournamentStatus = 'active';
        gameState.qualifiedPlayers = playerIds;
        gameState.playerStatuses = Object.fromEntries(
            playerIds.map(id => [id, 'ACTIVE'])
        );

        activeTournaments.set(tournament.id, tournament);

        console.log('[TOURNAMENT][REGISTERED]', {
            tournamentId: tournament.id,
            gameId: tournament.currentGameId,
            phase: tournament.phase,
            playerCount: tournament.players.length,
            players: tournament.players.map(player => ({
                id: player.id,
                name: player.name
            }))
        });

        return tournament;
    }
}

module.exports = TournamentRegistration;
