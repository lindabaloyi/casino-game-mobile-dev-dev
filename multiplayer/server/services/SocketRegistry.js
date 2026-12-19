
/**
 * SocketRegistry
 * Manages socket-to-game mappings and handles disconnections.
 */

class SocketRegistry {
  constructor() {
    this.socketGameMap = new Map();
    this.gameSocketsMap = new Map();
  }

  // --------------------------------------------------
  // SOCKET MAPPINGS
  // --------------------------------------------------

  set(socketId, gameId, gameType, userId) {
    this.socketGameMap.set(socketId, {
      gameId,
      gameType,
      userId
    });
  }

  get(socketId) {
    return this.socketGameMap.get(socketId);
  }

  delete(socketId) {
    return this.socketGameMap.delete(socketId);
  }

  // --------------------------------------------------
  // GAME SOCKET MAPPINGS
  // --------------------------------------------------

  getGameSockets(gameId) {
    return this.gameSocketsMap.get(gameId) || [];
  }

  setGameSockets(gameId, socketIds) {
    this.gameSocketsMap.set(
      gameId,
      [...new Set(socketIds || [])]
    );
  }

  addSocketToGame(gameId, socketId) {
    const existing = this.gameSocketsMap.get(gameId) || [];

    if (!existing.includes(socketId)) {
      existing.push(socketId);
      this.gameSocketsMap.set(gameId, existing);
    }
  }

  /**
   * Safely clean up a game.
   *
   * A socket mapping is deleted only if it still belongs
   * to the game being cleaned up.
   */
  /**
   * Remove one socket from its current game's registry mappings.
   * Does not end the game or affect other players.
   */
  removeSocketFromGame(socketId) {
    const info = this.socketGameMap.get(socketId);
    if (!info || !info.gameId) return null;

    const { gameId } = info;
    const remainingSockets = (
      this.gameSocketsMap.get(gameId) || []
    ).filter(id => id !== socketId);

    if (remainingSockets.length === 0) {
      this.gameSocketsMap.delete(gameId);
    } else {
      this.gameSocketsMap.set(gameId, remainingSockets);
    }

    const currentInfo = this.socketGameMap.get(socketId);
    if (currentInfo && currentInfo.gameId === gameId) {
      this.socketGameMap.delete(socketId);
    }

    return { ...info, remainingSockets };
  }
  cleanupGame(gameId) {
    const socketIds = this.gameSocketsMap.get(gameId) || [];

    socketIds.forEach(socketId => {
      const info = this.socketGameMap.get(socketId);

      if (info && info.gameId === gameId) {
        this.socketGameMap.delete(socketId);
      }
    });

    this.gameSocketsMap.delete(gameId);

    console.log(`[SocketRegistry] Cleaned game ${gameId}`);
  }

  cleanupEmptyGames() {
    let cleanedCount = 0;

    for (const [gameId, socketIds] of this.gameSocketsMap) {
      if (!socketIds || socketIds.length === 0) {
        this.gameSocketsMap.delete(gameId);
        cleanedCount++;

        console.log(
          `[SocketRegistry] Cleaned empty game ${gameId}`
        );
      }
    }

    if (cleanedCount > 0) {
      console.log(
        `[SocketRegistry] Cleaned ${cleanedCount} empty game(s)`
      );
    }

    return cleanedCount;
  }

  // --------------------------------------------------
  // PLAYER LOOKUPS
  // --------------------------------------------------

  isUserInQueue(userId, queueManager) {
    if (!queueManager || !userId) {
      return false;
    }

    const allQueues = queueManager.getAllQueues();

    for (const gameType of Object.keys(allQueues)) {
      const queue = allQueues[gameType];

      if (queue.some(entry => entry.userId === userId)) {
        return true;
      }
    }

    return false;
  }

  isUserInGame(userId) {
    if (!userId) {
      return null;
    }

    for (const [socketId, info] of this.socketGameMap) {
      if (info.userId === userId && info.gameId) {
        return {
          socketId,
          ...info
        };
      }
    }

    return null;
  }

  isSocketInGame(socketId) {
    const info = this.socketGameMap.get(socketId);
    return !!(info && info.gameId);
  }

  // --------------------------------------------------
  // DISCONNECTION
  // --------------------------------------------------

  /**
   * Handles removal of a disconnected socket from its game.
   *
   * Waiting-queue removal is handled by
   * UnifiedMatchmakingService before this method is called.
   */
handleDisconnection(socket) {
  const socketInfo = this.socketGameMap.get(socket.id);

  if (!socketInfo) {
    return null;
  }

  const { gameId } = socketInfo;

  this.socketGameMap.delete(socket.id);

  // Waiting player: no active game disconnection to broadcast.
  if (gameId == null) {
    return null;
  }

  const sockets = (this.gameSocketsMap.get(gameId) || [])
    .filter(socketId => socketId !== socket.id);

  if (sockets.length === 0) {
    this.gameSocketsMap.delete(gameId);
  } else {
    this.gameSocketsMap.set(gameId, sockets);
  }

  return {
    gameId,
    remainingSockets: sockets
  };
}


  // --------------------------------------------------
  // DIAGNOSTICS
  // --------------------------------------------------

  getActiveGamesCount() {
    const unique = new Set(
      [...this.socketGameMap.values()]
        .filter(info => info && info.gameId != null)
        .map(info => info.gameId)
    );

    return unique.size;
  }
}

module.exports = SocketRegistry;
