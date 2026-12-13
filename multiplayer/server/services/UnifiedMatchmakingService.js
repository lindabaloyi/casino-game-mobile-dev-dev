
/**
 * UnifiedMatchmakingService
 * Centralized matchmaking service that handles all game types.
 *
 * Coordinates:
 * - QueueManager
 * - SocketRegistry
 * - CleanupScheduler
 * - GameFactory
 */

const QueueManager = require("./QueueManager");
const SocketRegistry = require("./SocketRegistry");
const CleanupScheduler = require("./CleanupScheduler");
const GameFactory = require("./GameFactory");

class UnifiedMatchmakingService {
  constructor(gameManager, io = null) {
    this.gameManager = gameManager;
    this.io = io;

    this.queueManager = new QueueManager(gameManager);
    this.socketRegistry = new SocketRegistry();
    this.gameFactory = new GameFactory(gameManager);

    this.cleanupScheduler = new CleanupScheduler(
      this.queueManager,
      this.socketRegistry
    );

    this.cleanupScheduler.start();
  }

  // --------------------------------------------------
  // SHARED ACCESSORS
  // --------------------------------------------------

  get socketGameMap() {
    return this.socketRegistry.socketGameMap;
  }

  get gameSocketsMap() {
    return this.socketRegistry.gameSocketsMap;
  }

  get waitingQueues() {
    return this.queueManager.waitingQueues;
  }

  getQueueRoomCode(gameType) {
    return this.queueManager.getQueueRoomCode(gameType);
  }

  clearQueueRoomCode(gameType) {
    return this.queueManager.clearQueueRoomCode(gameType);
  }

  // --------------------------------------------------
  // REGISTRY CLEANUP
  // --------------------------------------------------

  /**
   * Remove registry entries for sockets that are no longer
   * waiting and have not been assigned to a game.
   *
   * This handles stale entries removed by QueueManager
   * during matchmaking itself.
   */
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

  // --------------------------------------------------
  // ADD PLAYER TO QUEUE
  // --------------------------------------------------

  addToQueue(socket, gameType, userId = null) {
    console.log(
      '[Matchmaking] addToQueue called:',
      { socketId: socket?.id, gameType, userId }
    );

    // Validate game type.
    if (!this.queueManager.waitingQueues[gameType]) {
      console.error(`[Matchmaking] Invalid game type: ${gameType}`);
      return null;
    }

    // Validate socket.
    if (!socket || !socket.id || !socket.connected) {
      console.error('[Matchmaking] Invalid or disconnected socket');
      return null;
    }

    // Prevent duplicate registration.
    if (this.socketRegistry.get(socket.id)) {
      console.log(
        `[Matchmaking] Socket ${socket.id} already registered`
      );
      return null;
    }

    // Add to the queue first.
    const playerEntries = this.queueManager.addToQueue(
      socket,
      gameType,
      userId
    );

    // The player must either still be waiting or have been
    // selected as part of a complete group.
    const isWaiting = this.queueManager.isInQueue(socket.id) !== null;
    const wasMatched = Array.isArray(playerEntries) &&
      playerEntries.some(entry => entry.id === socket.id);

    if (!isWaiting && !wasMatched) {
      console.warn(
        `[Matchmaking] Queue rejected socket ${socket.id}`
      );

      return null;
    }

    // Register the socket after successful queue acceptance.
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

    // A complete group is ready.
    console.log(
      `[Matchmaking] Creating ${gameType} game with ${playerEntries.length} players`
    );

    const result = this._createGame(gameType, playerEntries);

    this._cleanupOrphanedQueueMappings();

    return result;
  }

  // --------------------------------------------------
  // GAME CREATION
  // --------------------------------------------------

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

  // --------------------------------------------------
  // DISCONNECTION
  // --------------------------------------------------

  /**
   * Remove a disconnected player from waiting queues first,
   * then remove their socket/game mapping.
   */
  handleDisconnection(socket) {
    if (!socket || !socket.id) {
      return null;
    }

    console.log(
      `[Matchmaking] Handling disconnection: ${socket.id}`
    );

    // Step 1: Remove from every waiting queue.
    const removedQueueEntries =
      this.queueManager.removeFromQueue(socket.id);

    if (removedQueueEntries.length > 0) {
      console.log(
        `[Matchmaking] Removed ${socket.id} from ${removedQueueEntries.length} waiting queue(s)`
      );
    }

    // Step 2: Remove socket mapping and update game membership.
    const result = this.socketRegistry.handleDisconnection(
      socket,
      this.gameManager
    );

    // Step 3: Clean any leftover waiting mappings.
    this._cleanupOrphanedQueueMappings();

    return result;
  }

  // --------------------------------------------------
  // GAME LOOKUPS
  // --------------------------------------------------

  getGameId(socketId) {
    const info = this.socketRegistry.get(socketId);
    return info ? info.gameId : null;
  }

  getGameType(socketId) {
    const info = this.socketRegistry.get(socketId);
    return info ? info.gameType : null;
  }

  getGameSockets(gameId, io = this.io) {
    if (!io?.sockets?.sockets) {
      return [];
    }

    const socketIds = this.socketRegistry.getGameSockets(gameId);

    return socketIds
      .map(id => io.sockets.sockets.get(id))
      .filter(Boolean);
  }

  // --------------------------------------------------
  // QUEUE LOOKUPS
  // --------------------------------------------------

  getWaitingCount(gameType) {
    return this.queueManager.getWaitingCount(gameType);
  }

  getPlayersNeeded(gameType) {
    return this.queueManager.getPlayersNeeded(gameType);
  }

  getWaitingPlayersCount() {
    return this.getWaitingCount('two-hands');
  }

  getQueueStatus(gameType) {
    return this.queueManager.getQueueStatus(gameType);
  }

  broadcastWaitingUpdate(gameType) {
    return this.queueManager.broadcastWaitingUpdate(gameType);
  }

  // --------------------------------------------------
  // PLAYER LOOKUPS
  // --------------------------------------------------

  getActiveGamesCount() {
    return this.socketRegistry.getActiveGamesCount();
  }

  isUserInQueue(userId) {
    return this.socketRegistry.isUserInQueue(
      userId,
      this.queueManager
    );
  }

  isSocketInQueue(socketId) {
    return this.queueManager.isInQueue(socketId) !== null;
  }

  isUserInGame(userId) {
    return this.socketRegistry.isUserInGame(userId);
  }

  isSocketInGame(socketId) {
    return this.socketRegistry.isSocketInGame(socketId);
  }

  // --------------------------------------------------
  // SHUTDOWN
  // --------------------------------------------------

  shutdown() {
    if (this.cleanupScheduler) {
      this.cleanupScheduler.stop();
    }

    console.log('[Matchmaking] Shutdown complete');
  }
}

module.exports = UnifiedMatchmakingService;
