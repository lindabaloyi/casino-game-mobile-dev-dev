/**
 * MatchmakingCoordinator
 *
 * Coordinates queue acceptance, game creation, socket registration,
 * and matchmaking-related disconnections.
 *
 * Queue mechanics remain in QueueManager.
 * Socket mappings remain in SocketRegistry.
 * Game construction remains in GameFactory.
 */

class MatchmakingCoordinator {
  constructor(gameManager, queueManager, socketRegistry, gameFactory) {
    this.gameManager = gameManager;
    this.queueManager = queueManager;
    this.socketRegistry = socketRegistry;
    this.gameFactory = gameFactory;
  }

  _cleanupOrphanedQueueMappings() {
    let removed = 0;

    for (const [socketId, info] of this.socketRegistry.socketGameMap) {
      if (
        info &&
        info.gameId == null &&
        !this.queueManager.isInQueue(socketId)
      ) {
        this.socketRegistry.delete(socketId);
        removed++;
      }
    }

    if (removed > 0) {
      console.log(
        `[Matchmaking] Removed ${removed} orphaned queue mapping(s)`
      );
    }

    return removed;
  }

  addToQueue(socket, gameType, userId = null) {
    console.log(
      '[Matchmaking] addToQueue called:',
      { socketId: socket?.id, gameType, userId }
    );

    if (!this.queueManager.waitingQueues[gameType]) {
      console.error(`[Matchmaking] Invalid game type: ${gameType}`);
      return null;
    }

    if (!socket || !socket.id || !socket.connected) {
      console.error('[Matchmaking] Invalid or disconnected socket');
      return null;
    }

    if (this.socketRegistry.get(socket.id)) {
      console.log(
        `[Matchmaking] Socket ${socket.id} already registered`
      );
      return null;
    }

    const playerEntries = this.queueManager.addToQueue(
      socket,
      gameType,
      userId
    );

    const isWaiting = this.queueManager.isInQueue(socket.id) !== null;
    const wasMatched = Array.isArray(playerEntries) &&
      playerEntries.some(entry => entry.id === socket.id);

    if (!isWaiting && !wasMatched) {
      console.warn(
        `[Matchmaking] Queue rejected socket ${socket.id}`
      );

      return null;
    }

    this.socketRegistry.set(
      socket.id,
      null,
      gameType,
      userId
    );

    console.log(
      `[Matchmaking] Socket ${socket.id} accepted into ${gameType}`
    );

    if (!playerEntries) {
      this._cleanupOrphanedQueueMappings();
      return null;
    }

    console.log(
      `[Matchmaking] Creating ${gameType} game with ${playerEntries.length} players`
    );

    const result = this._createGame(gameType, playerEntries);

    this._cleanupOrphanedQueueMappings();

    return result;
  }

  _createGame(gameType, playerEntries) {
    console.log(
      `[Matchmaking] _createGame called: ${gameType}, players: ${playerEntries?.length}`
    );

    const result = this.gameFactory.createGame(
      gameType,
      playerEntries
    );

    if (!result) {
      console.error('[Matchmaking] GameFactory failed to create game');
      return null;
    }

    const { gameId, gameState, players } = result;
    const socketIds = [];

    for (const player of players) {
      const { socket, userId } = player;

      if (!socket || !socket.id) {
        console.error('[Matchmaking] Invalid player socket in game creation');
        continue;
      }

      this.socketRegistry.set(
        socket.id,
        gameId,
        gameType,
        userId
      );

      socket.join(gameId);

      socketIds.push(socket.id);

      console.log(
        `[Matchmaking] Socket ${socket.id} joined game room ${gameId}`
      );
    }

    this.socketRegistry.setGameSockets(gameId, socketIds);

    console.log(
      `[Matchmaking] Registered ${socketIds.length} sockets for game ${gameId}`
    );

    return {
      gameId,
      gameState,
      players
    };
  }

  _createGameFromEntries(gameType, playerEntries) {
    console.log(
      `[Matchmaking] _createGameFromEntries: ${gameType}, players: ${playerEntries.length}`
    );

    return this._createGame(gameType, playerEntries);
  }

  handleDisconnection(socket) {
    if (!socket || !socket.id) {
      return null;
    }

    console.log(
      `[Matchmaking] Handling disconnection: ${socket.id}`
    );

    // Preserve ordering: queue removal before registry disconnection.
    const removedQueueEntries =
      this.queueManager.removeFromQueue(socket.id);

    if (removedQueueEntries.length > 0) {
      console.log(
        `[Matchmaking] Removed ${socket.id} from ${removedQueueEntries.length} waiting queue(s)`
      );
    }

    const result = this.socketRegistry.handleDisconnection(
      socket,
      this.gameManager
    );

    this._cleanupOrphanedQueueMappings();

    return result;
  }
}

module.exports = MatchmakingCoordinator;
