const TournamentQualification = require('./TournamentQualification');
const TournamentRegistration = require('./TournamentRegistration');
const TournamentGameFactory = require('./TournamentGameFactory');

class TournamentCoordinator {
    constructor(gameManager, matchmaking, broadcaster, io) {
        this.gameManager = gameManager;
        this.matchmaking = matchmaking;
        this.gameFactory = new TournamentGameFactory(gameManager, matchmaking);
        this.broadcaster = broadcaster;
        this.io = io;
        this.activeTournaments = new Map();
    }

    isTournamentActive(gameState) {
        return gameState?.tournamentMode === 'knockout';
    }

    registerExistingGameAsTournament(gameState, players, io, gameId) {
        return TournamentRegistration.registerExistingGameAsTournament(
            gameState,
            players,
            this.activeTournaments,
            gameId
        );
    }

    handleClientReady(socketId, gameId, playerIndex) {
        const gameState = this.gameManager.getGameState(gameId);

        if (!gameState?.tournamentMode) return true;

        const player = gameState.players?.[playerIndex];
        if (!player) return false;

        const playerId = player.userId || player.id;

        return gameState.playerStatuses?.[playerId] !== 'ELIMINATED';
    }

    handleQualifyingGameCompleted(gameId, gameState) {
        if (!gameState?.tournamentId ||
            gameState.tournamentPhase !== 'QUALIFYING') {
            return { processed: false, reason: 'Not a qualifying game' };
        }

        const tournament = this.activeTournaments.get(gameState.tournamentId);

        if (!tournament) {
            return { processed: false, reason: 'Tournament not registered' };
        }

        if (tournament.phase !== 'QUALIFYING' ||
            tournament.status !== 'active') {
            return { processed: false, reason: 'Tournament is not accepting qualifying results' };
        }

        if (tournament.currentGameId && tournament.currentGameId !== gameId) {
            return { processed: false, reason: 'Game ID does not match active qualifying game' };
        }

        if (tournament.processedGameIds.has(gameId)) {
            return { processed: false, duplicate: true };
        }

        if (gameState.gameOver !== true) {
            return { processed: false, reason: 'Qualifying game is not complete' };
        }

        if (!Array.isArray(gameState.players) || gameState.players.length !== 4) {
            throw new Error('Qualifying result must contain exactly four game players');
        }

        const scores = gameState.scores || [];

        console.log('[TOURNAMENT][QUALIFYING][GAME_DATA]', {
            tournamentId: tournament.id,
            gameId,
            gameOver: gameState.gameOver,
            scoreStructure: Array.isArray(scores) ? 'array' : typeof scores,
            scores,
            players: gameState.players.map((player, index) => ({
                index,
                id: player.userId || player.id,
                name: player.name,
                score: player.score,
                cumulativeScore: player.cumulativeScore,
                capturesType: Array.isArray(player.captures) ? 'array' : typeof player.captures,
                captureCount: Array.isArray(player.captures) ? player.captures.length : null,
                capturedSpades: Array.isArray(player.captures)
                    ? player.captures.filter(card =>
                        card?.suit === '♠' || card?.suit === 'spades'
                    ).length
                    : null
            }))
        });

        const results = gameState.players.map((gamePlayer, index) => {
            const id = gamePlayer.userId || gamePlayer.id;
            const registeredPlayer = tournament.players.find(player => player.id === id);

            if (!registeredPlayer) {
                throw new Error('Unregistered player in qualifying result: ' + id);
            }

            const captures = Array.isArray(gamePlayer.captures)
                ? gamePlayer.captures
                : [];

            let score = Array.isArray(scores)
                ? scores[index]
                : scores[id];

            if (score === undefined || score === null) {
                score = gamePlayer.score ?? gamePlayer.cumulativeScore;
            }

            if (score === undefined || score === null || !Number.isFinite(Number(score))) {
                throw new Error('Missing final score for qualifying player: ' + id);
            }

            const capturedSpades = captures.filter(
                card => card?.suit === '♠' || card?.suit === 'spades'
            ).length;

            return {
                id,
                userId: id,
                name: registeredPlayer.name,
                cumulativeScore: Number(score),
                cumulativeSpades: capturedSpades,
                cumulativeCards: captures.length,
                eliminated: false,
                status: 'ACTIVE'
            };
        });

        if (results.length !== 4 ||
            new Set(results.map(player => player.id)).size !== 4) {
            throw new Error('Qualifying results must contain four distinct players');
        }

        const decision = TournamentQualification.determineQualification(
            results,
            'QUALIFYING',
            tournament.config
        );

        TournamentQualification.logQualificationProcess(
            results,
            'QUALIFYING',
            decision
        );

        tournament.processedGameIds.add(gameId);

        if (decision.tiePending) {
            tournament.status = 'tie_pending';

            gameState.tournamentStatus = 'tie_pending';
            gameState.qualifiedPlayers = results.map(player => player.id);
            gameState.playerStatuses = Object.fromEntries(
                results.map(player => [player.id, 'ACTIVE'])
            );

            console.log('[TOURNAMENT][QUALIFYING][TIE_PENDING]', {
                tournamentId: tournament.id,
                gameId,
                results: results.map(player => ({
                    id: player.id,
                    points: player.cumulativeScore,
                    spades: player.cumulativeSpades,
                    cards: player.cumulativeCards
                }))
            });

            return {
                processed: true,
                tiePending: true,
                state: gameState,
                results
            };
        }

        if (!Array.isArray(decision.qualified) ||
            !Array.isArray(decision.eliminated) ||
            decision.qualified.length !== 3 ||
            decision.eliminated.length !== 1) {
            throw new Error('Invalid qualifying decision: expected three qualifiers and one elimination');
        }

        const qualifiedIds = decision.qualified.map(player => player.id);
        const eliminatedIds = decision.eliminated.map(player => player.id);

        tournament.players.forEach(player => {
            const result = results.find(item => item.id === player.id);

            if (result) {
                player.cumulativeScore = result.cumulativeScore;
                player.cumulativeSpades = result.cumulativeSpades;
                player.cumulativeCards = result.cumulativeCards;
            }

            player.eliminated = eliminatedIds.includes(player.id);
            player.status = player.eliminated ? 'ELIMINATED' : 'QUALIFIED';
        });

        tournament.qualifiedPlayers = qualifiedIds;
        tournament.eliminatedPlayers = eliminatedIds;
        tournament.qualificationResults = results;
        tournament.status = 'qualifying_completed';

        gameState.qualifiedPlayers = qualifiedIds;
        gameState.playerStatuses = Object.fromEntries(
            tournament.players.map(player => [player.id, player.status])
        );
        gameState.tournamentStatus = 'qualifying_completed';

        console.log('[TOURNAMENT][QUALIFYING][COMPLETED]', {
            tournamentId: tournament.id,
            gameId,
            qualified: qualifiedIds,
            eliminated: eliminatedIds,
            ranking: results
                .slice()
                .sort(TournamentQualification.compareTournamentPlayers)
                .map((player, index) => ({
                    rank: index + 1,
                    id: player.id,
                    points: player.cumulativeScore,
                    spades: player.cumulativeSpades,
                    cards: player.cumulativeCards
                }))
        });

        if (decision.nextPhase !== 'SEMI_FINAL') {
            throw new Error(
                `Expected SEMI_FINAL after qualifying, received: ${decision.nextPhase}`
            );
        }

        // Hold the completed qualifying game on the review screen.
        // The server alone advances the tournament after 10 seconds.
        gameState.tournamentPhase = 'QUALIFICATION_REVIEW';
        gameState.qualificationCountdown = 10;
        gameState.tournamentStatus = 'qualification_review';

        tournament.status = 'qualifying_completed';

        console.log('[TOURNAMENT][QUALIFICATION_REVIEW][STARTED]', {
            tournamentId: tournament.id,
            qualifyingGameId: gameId,
            countdownSeconds: 10,
            qualifiedPlayerIds: qualifiedIds,
            eliminatedPlayerIds: eliminatedIds
        });

        this.gameManager.saveGameState(gameId, gameState);

        this.broadcaster.broadcastGameUpdate(
            gameId,
            gameState,
            this.matchmaking
        );

        // Ensure only one review timer is active for this tournament.
        if (tournament.qualificationReviewTimer) {
            clearTimeout(tournament.qualificationReviewTimer);
        }

        tournament.qualificationReviewTimer = setTimeout(() => {
            // Guard against stale timers and duplicate phase transitions.
            if (
                tournament.currentGameId !== gameId ||
                tournament.phase !== 'QUALIFYING' ||
                tournament.status !== 'qualifying_completed'
            ) {
                console.warn('[TOURNAMENT][QUALIFICATION_REVIEW][SKIPPED]', {
                    tournamentId: tournament.id,
                    qualifyingGameId: gameId,
                    currentGameId: tournament.currentGameId,
                    currentPhase: tournament.phase,
                    currentStatus: tournament.status
                });
                return;
            }

            tournament.qualificationReviewTimer = null;

            console.log('[TOURNAMENT][QUALIFICATION_REVIEW][COMPLETE]', {
                tournamentId: tournament.id,
                qualifyingGameId: gameId
            });

            tournament.phase = decision.nextPhase;
            tournament.status = 'active';

            console.log('[TOURNAMENT][PHASE_TRANSITION]', {
                tournamentId: tournament.id,
                previousPhase: 'QUALIFYING',
                nextPhase: tournament.phase,
                qualifiedPlayerCount: qualifiedIds.length
            });

            console.log('[TOURNAMENT][SEMI_FINAL][CREATE_BEGIN]', {
                tournamentId: tournament.id,
                qualifyingGameId: gameId,
                phase: tournament.phase,
                qualifiedPlayerIds: qualifiedIds,
                activePlayerCount: tournament.players.filter(
                    player => !player.eliminated
                ).length
            });

            try {
                const nextGame = this.gameFactory.createPhaseGame(tournament);

                gameState.nextPhaseGameId = nextGame.gameId;
                this.gameManager.saveGameState(gameId, gameState);

                console.log('[TOURNAMENT][SEMI_FINAL][STARTED]', {
                    tournamentId: tournament.id,
                    gameId: nextGame.gameId,
                    playerCount: nextGame.gameState.players.length,
                    players: nextGame.gameState.players.map(
                        player => player.userId || player.id
                    )
                });
            } catch (error) {
                console.error('[TOURNAMENT][SEMI_FINAL][CREATE_FAILED]', {
                    tournamentId: tournament.id,
                    qualifyingGameId: gameId,
                    phase: tournament.phase,
                    qualifiedPlayerIds: qualifiedIds,
                    message: error.message,
                    stack: error.stack
                });

                // Avoid silently leaving the tournament marked active
                // if semifinal creation fails.
                tournament.status = 'semi_final_creation_failed';
            }
        }, 10000);

        return {
            processed: true,
            tiePending: false,
            qualified: decision.qualified,
            eliminated: decision.eliminated,
            nextPhase: 'QUALIFICATION_REVIEW',
            nextGameId: null,
            state: gameState,
            results
        };
    }
    handlePhaseGameCompleted(gameId, gameState) {
        const phase = gameState?.tournamentPhase;

        if (phase === 'QUALIFYING') {
            return this.handleQualifyingGameCompleted(gameId, gameState);
        }

        if (phase !== 'SEMI_FINAL' && phase !== 'FINAL') {
            return { processed: false, reason: 'Unsupported tournament phase' };
        }

        if (!gameState?.tournamentId || gameState.gameOver !== true) {
            return { processed: false, reason: 'Tournament game is not complete' };
        }

        const tournament = this.activeTournaments.get(gameState.tournamentId);

        if (!tournament) {
            return { processed: false, reason: 'Tournament not registered' };
        }

        if (tournament.phase !== phase || tournament.status !== 'active') {
            return { processed: false, reason: 'Tournament phase is not active' };
        }

        if (tournament.currentGameId && tournament.currentGameId !== gameId) {
            return { processed: false, reason: 'Game ID does not match active tournament game' };
        }

        if (tournament.processedGameIds.has(gameId)) {
            return { processed: false, duplicate: true };
        }

        const expectedPlayers = phase === 'SEMI_FINAL' ? 3 : 2;

        if (!Array.isArray(gameState.players) ||
            gameState.players.length !== expectedPlayers) {
            throw new Error(
                `${phase} requires exactly ${expectedPlayers} game players`
            );
        }

        const scores = gameState.scores || [];

        const results = gameState.players.map((gamePlayer, index) => {
            const id = gamePlayer.userId || gamePlayer.id;
            const registered = tournament.players.find(player => player.id === id);

            if (!registered || registered.eliminated) {
                throw new Error(`Unregistered or eliminated player in ${phase}: ${id}`);
            }

            const captures = Array.isArray(gamePlayer.captures)
                ? gamePlayer.captures
                : [];

            let score = Array.isArray(scores) ? scores[index] : scores[id];

            if (score === undefined || score === null) {
                score = gamePlayer.score;
            }

            if (score === undefined || score === null || !Number.isFinite(Number(score))) {
                throw new Error(`Missing final score for ${phase} player: ${id}`);
            }

            return {
                id,
                userId: id,
                name: registered.name,
                cumulativeScore: Number(registered.cumulativeScore || 0) + Number(score),
                cumulativeSpades: Number(registered.cumulativeSpades || 0) +
                    captures.filter(card =>
                        card?.suit === '♠' || card?.suit === 'spades'
                    ).length,
                cumulativeCards: Number(registered.cumulativeCards || 0) +
                    captures.length,
                eliminated: false,
                status: 'ACTIVE'
            };
        });

        if (new Set(results.map(player => player.id)).size !== expectedPlayers) {
            throw new Error(`${phase} results contain duplicate players`);
        }

        const decision = TournamentQualification.determineQualification(
            results,
            phase,
            tournament.config
        );

        TournamentQualification.logQualificationProcess(results, phase, decision);
        tournament.processedGameIds.add(gameId);

        if (decision.tiePending) {
            tournament.status = 'tie_pending';
            gameState.tournamentStatus = 'tie_pending';

            console.log(`[TOURNAMENT][${phase}][TIE_PENDING]`, {
                tournamentId: tournament.id,
                gameId
            });

            return { processed: true, tiePending: true, results, state: gameState };
        }

        const qualifiedIds = decision.qualified.map(player => player.id);
        const eliminatedIds = decision.eliminated.map(player => player.id);

        for (const result of results) {
            const registered = tournament.players.find(player => player.id === result.id);

            registered.cumulativeScore = result.cumulativeScore;
            registered.cumulativeSpades = result.cumulativeSpades;
            registered.cumulativeCards = result.cumulativeCards;
            registered.eliminated = eliminatedIds.includes(result.id);
            registered.status = registered.eliminated ? 'ELIMINATED' : 'QUALIFIED';
        }

        tournament.qualifiedPlayers = qualifiedIds;
        tournament.eliminatedPlayers = [
            ...(tournament.eliminatedPlayers || []),
            ...eliminatedIds.filter(id => !(tournament.eliminatedPlayers || []).includes(id))
        ];

        gameState.qualifiedPlayers = qualifiedIds;
        gameState.playerStatuses = Object.fromEntries(
            tournament.players.map(player => [player.id, player.status])
        );

        if (phase === 'FINAL') {
            tournament.winnerId = decision.winner?.id || qualifiedIds[0];
            tournament.status = 'completed';
            gameState.tournamentStatus = 'completed';
            gameState.tournamentWinnerId = tournament.winnerId;

            console.log('[TOURNAMENT][FINAL][COMPLETED]', {
                tournamentId: tournament.id,
                gameId,
                winnerId: tournament.winnerId
            });

            return {
                processed: true,
                tiePending: false,
                winner: decision.winner,
                qualified: decision.qualified,
                eliminated: decision.eliminated,
                state: gameState,
                results
            };
        }

        if (decision.nextPhase !== 'FINAL' || qualifiedIds.length !== 2 ||
            eliminatedIds.length !== 1) {
            throw new Error('Invalid semifinal decision: expected two finalists and one elimination');
        }

        tournament.phase = 'FINAL';
        tournament.status = 'active';
        gameState.tournamentStatus = 'final_completed';

        const nextGame = this.gameFactory.createPhaseGame(tournament);
        gameState.nextPhaseGameId = nextGame.gameId;

        console.log('[TOURNAMENT][FINAL][STARTED]', {
            tournamentId: tournament.id,
            gameId: nextGame.gameId,
            playerCount: nextGame.gameState.players.length,
            players: nextGame.gameState.players.map(player => player.userId || player.id)
        });

        return {
            processed: true,
            tiePending: false,
            qualified: decision.qualified,
            eliminated: decision.eliminated,
            nextPhase: 'FINAL',
            nextGameId: nextGame.gameId,
            state: gameState,
            results
        };
    }
    getTournamentState(tournamentId) {
        return this.activeTournaments.get(tournamentId);
    }

    getLeaderboard(tournamentId) {
        const tournament = this.activeTournaments.get(tournamentId);

        if (!tournament) return [];

        return tournament.players
            .slice()
            .sort(TournamentQualification.compareTournamentPlayers);
    }
}

module.exports = TournamentCoordinator;

