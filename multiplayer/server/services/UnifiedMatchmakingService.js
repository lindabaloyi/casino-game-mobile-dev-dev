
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
const MatchmakingCoordinator = require("./MatchmakingCoordinator");

class UnifiedMatchmakingService {
  constructor(gameManager, io = null) {
    this.gameManager = gameManager;
    this.io = io;

    this.queueManager = new QueueManager(gameManager);
    this.socketRegistry = new SocketRegistry();
    this.gameFactory = new GameFactory(gameManager);

    this.matchmakingCoordinator = new MatchmakingCoordinator(
      gameManager,
      this.queueManager,
      this.socketRegistry,
      this.gameFactory
    );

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
  // --------------------------------------------------
  // MATCHMAKING COORDINATION
  // --------------------------------------------------

  _cleanupOrphanedQueueMappings() {
    return this.matchmakingCoordinator._cleanupOrphanedQueueMappings();
  }

  addToQueue(socket, gameType, userId = null) {
    return this.matchmakingCoordinator.addToQueue(
      socket,
      gameType,
      userId
    );
  }

  _createGame(gameType, playerEntries) {
    return this.matchmakingCoordinator._createGame(
      gameType,
      playerEntries
    );
  }

  _createGameFromEntries(gameType, playerEntries) {
    return this.matchmakingCoordinator._createGameFromEntries(
      gameType,
      playerEntries
    );
  }

  handleDisconnection(socket) {
    return this.matchmakingCoordinator.handleDisconnection(socket);
  }

  // --------------------------------------------------  // GAME LOOKUPS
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
