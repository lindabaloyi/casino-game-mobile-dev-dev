class TournamentGameFactory {
    constructor(gameManager, matchmaking) {
        this.gameManager = gameManager;
        this.matchmaking = matchmaking;
    }

    getGameType(playerCount) {
        const types = {
            4: 'four-hands',
            3: 'three-hands',
            2: 'two-hands'
        };

        const gameType = types[playerCount];

        if (!gameType) {
            throw new Error(`Invalid tournament player count: ${playerCount}`);
        }

        return gameType;
    }

    createPhaseGame(tournament) {
        console.log('[TOURNAMENT][GAME_FACTORY][ENTER]', {
            tournamentId: tournament?.id,
            phase: tournament?.phase,
            status: tournament?.status,
            currentGameId: tournament?.currentGameId,
            players: (tournament?.players || []).map(player => ({
                id: player.id,
                eliminated: player.eliminated,
                socketId: player.socket?.id || null,
                hasSocket: !!player.socket,
                connected: player.socket?.connected ?? null
            }))
        });

        const activePlayers = tournament.players.filter(
            player => !player.eliminated
        );

        console.log('[TOURNAMENT][GAME_FACTORY][ACTIVE_PLAYERS]', {
            tournamentId: tournament.id,
            phase: tournament.phase,
            count: activePlayers.length,
            players: activePlayers.map(player => ({
                id: player.id,
                socketId: player.socket?.id || null,
                hasSocket: !!player.socket,
                connected: player.socket?.connected ?? null
            }))
        });

        const gameType = this.getGameType(activePlayers.length);

        const entries = activePlayers.map(player => ({
            socket: player.socket,
            userId: player.id
        }));

        console.log('[TOURNAMENT][GAME_FACTORY][MATCHMAKING_REQUEST]', {
            tournamentId: tournament.id,
            phase: tournament.phase,
            gameType,
            entryCount: entries.length,
            entries: entries.map(entry => ({
                userId: entry.userId,
                socketId: entry.socket?.id || null,
                hasSocket: !!entry.socket
            }))
        });

        let result;
        try {
            result = this.matchmaking._createGameFromEntries(
                gameType,
                entries
            );

            console.log('[TOURNAMENT][GAME_FACTORY][MATCHMAKING_RESULT]', {
                tournamentId: tournament.id,
                phase: tournament.phase,
                gameType,
                hasResult: !!result,
                gameId: result?.gameId ?? null,
                hasGameState: !!result?.gameState,
                playerCount: result?.gameState?.players?.length ?? null
            });
        } catch (error) {
            console.error('[TOURNAMENT][GAME_FACTORY][MATCHMAKING_ERROR]', {
                tournamentId: tournament.id,
                phase: tournament.phase,
                gameType,
                message: error.message,
                stack: error.stack
            });
            throw error;
        }

        if (!result?.gameId || !result?.gameState) {
            console.error('[TOURNAMENT][GAME_FACTORY][INVALID_RESULT]', {
                tournamentId: tournament.id,
                phase: tournament.phase,
                gameType,
                hasResult: !!result,
                gameId: result?.gameId ?? null,
                hasGameState: !!result?.gameState
            });
            throw new Error('Failed to create tournament phase game');
        }

        const { gameId, gameState } = result;

        gameState.tournamentMode = 'knockout';
        gameState.tournamentId = tournament.id;
        gameState.tournamentPhase = tournament.phase;
        gameState.tournamentHand = 1;
        gameState.totalHands = 1;
        gameState.tournamentScores = {};
        gameState.qualifiedPlayers = [];
        gameState.playerStatuses = {};

        activePlayers.forEach(player => {
            gameState.tournamentScores[player.id] =
                player.cumulativeScore || 0;

            gameState.playerStatuses[player.id] = 'ACTIVE';
        });

        console.log('[TOURNAMENT][GAME_FACTORY][STATE_READY]', {
            tournamentId: tournament.id,
            phase: gameState.tournamentPhase,
            gameId,
            playerCount: gameState.players.length,
            players: gameState.players.map(player => ({
                id: player.userId ?? player.id,
                name: player.name
            }))
        });

        this.gameManager.saveGameState(gameId, gameState);

        console.log('[TOURNAMENT][GAME_FACTORY][STATE_SAVED]', {
            tournamentId: tournament.id,
            phase: gameState.tournamentPhase,
            gameId,
            savedStateExists: !!this.gameManager.getGameState(gameId)
        });

        const previousGameId = tournament.previousGameId;

        tournament.previousGameId = tournament.currentGameId;
        tournament.currentGameId = gameId;

        activePlayers.forEach((player, index) => {
            if (!player.socket) {
                console.error('[TOURNAMENT][GAME_FACTORY][GAME_START_SKIPPED]', {
                    tournamentId: tournament.id,
                    phase: tournament.phase,
                    gameId,
                    userId: player.id,
                    reason: 'Missing socket'
                });
                return;
            }

            const playerNumber = gameState.players.findIndex(
                gamePlayer =>
                    (gamePlayer.userId ?? gamePlayer.id) === player.id
            );

            player.socket.emit('game-start', {
                gameId,
                gameState,
                playerNumber: playerNumber >= 0 ? playerNumber : index,
                myUserId: player.id,
                playerInfos: gameState.players.map(gamePlayer => ({
                    userId: gamePlayer.userId ?? gamePlayer.id,
                    name: gamePlayer.name
                })),
                tournamentId: tournament.id,
                tournamentPhase: tournament.phase,
                tournamentHand: 1,
                totalHands: 1,
                message: `${tournament.phase.replace('_', ' ')} started`
            });

            console.log('[TOURNAMENT][GAME_FACTORY][GAME_START_EMITTED]', {
                tournamentId: tournament.id,
                phase: tournament.phase,
                gameId,
                userId: player.id,
                socketId: player.socket.id,
                playerNumber
            });
        });

        console.log('[TOURNAMENT][GAME_FACTORY][COMPLETE]', {
            tournamentId: tournament.id,
            phase: tournament.phase,
            gameId,
            previousGameId,
            activePlayerCount: activePlayers.length
        });

        if (previousGameId && previousGameId !== gameId) {
            this.gameManager.closeGame?.(previousGameId);
        }

        return { gameId, gameState };
    }
}

module.exports = TournamentGameFactory;
