
/**
 * CleanupScheduler
 * Periodic cleanup service for matchmaking queues and socket registry.
 *
 * Queue policy:
 * - Healthy connected players can wait indefinitely.
 * - Disconnected sockets are removed.
 * - Heartbeat timeout is 15 seconds.
 * - Queue age does not cause removal.
 * - Waiting-screen inactivity does not cause removal.
 */

const HEARTBEAT_TIMEOUT_MS = 15000;

class CleanupScheduler {
  constructor(queueManager, socketRegistry, intervalMs = 10000) {
    this.queueManager = queueManager;
    this.socketRegistry = socketRegistry;
    this.intervalMs = intervalMs;
    this.intervalHandle = null;
    this.isRunning = false;
  }

  // --------------------------------------------------
  // SOCKET VALIDATION
  // --------------------------------------------------

  _isSocketValid(socket, entry) {
    if (!socket || !socket.connected) {
      return false;
    }

    const lastHeartbeat = Number(socket._lastHeartbeat);

    // A valid heartbeat timestamp is required.
    if (!Number.isFinite(lastHeartbeat) || lastHeartbeat <= 0) {
      console.warn(
        `[CleanupScheduler] Invalid heartbeat for socket ${entry?.id || socket.id}`
      );
      return false;
    }

    const timeSinceHeartbeat = Date.now() - lastHeartbeat;

    if (timeSinceHeartbeat > HEARTBEAT_TIMEOUT_MS) {
      console.warn(
        `[CleanupScheduler] Stale heartbeat for ${entry?.id || socket.id}: ` +
        `${timeSinceHeartbeat}ms`
      );
      return false;
    }

    return true;
  }

  // --------------------------------------------------
  // QUEUE REGISTRY CLEANUP
  // --------------------------------------------------

  /**
   * Removes registry mappings for players evicted from waiting queues.
   *
   * Important:
   * Only delete mappings that still have no gameId.
   * Never delete a mapping belonging to a player who has
   * already been assigned to a game.
   */
  _cleanupRemovedQueuePlayers(removedEntries) {
    if (!Array.isArray(removedEntries) || removedEntries.length === 0) {
      return 0;
    }

    let removedMappings = 0;

    for (const entry of removedEntries) {
      if (!entry?.id) {
        continue;
      }

      const socketInfo = this.socketRegistry.get(entry.id);

      if (socketInfo && socketInfo.gameId == null) {
        this.socketRegistry.delete(entry.id);
        removedMappings++;
      }
    }

    return removedMappings;
  }

  // --------------------------------------------------
  // START / STOP
  // --------------------------------------------------

  start() {
    if (this.isRunning) {
      console.log('[CleanupScheduler] Already running');
      return;
    }

    console.log(
      `[CleanupScheduler] Starting with interval ${this.intervalMs}ms`
    );

    this.isRunning = true;

    this.intervalHandle = setInterval(
      () => this.runCleanup(),
      this.intervalMs
    );
  }

  stop() {
    if (!this.isRunning) {
      console.log('[CleanupScheduler] Not running');
      return;
    }

    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }

    this.isRunning = false;

    console.log('[CleanupScheduler] Stopped');
  }

  // --------------------------------------------------
  // CLEANUP EXECUTION
  // --------------------------------------------------

  runCleanup() {
    if (!this.isRunning) {
      return;
    }

    try {
      const results = {
        queues: {},
        removedPlayers: 0,
        removedRegistryMappings: 0,
        socketRegistry: 0
      };

      // Use the actual queues instead of maintaining
      // a separate hardcoded list of game types.
      const gameTypes = Object.keys(
        this.queueManager.waitingQueues
      );

      for (const gameType of gameTypes) {
        const result = this.queueManager.cleanup(
          gameType,
          this._isSocketValid.bind(this)
        );

        results.queues[gameType] = result;

        results.removedPlayers += result.removed.length;

        results.removedRegistryMappings +=
          this._cleanupRemovedQueuePlayers(result.removed);
      }

      // Remove empty game socket collections.
      results.socketRegistry =
        this.socketRegistry.cleanupEmptyGames();

      if (
        results.removedPlayers > 0 ||
        results.removedRegistryMappings > 0
      ) {
        console.log('[CleanupScheduler] Cleanup completed:', {
          removedPlayers: results.removedPlayers,
          removedRegistryMappings: results.removedRegistryMappings
        });
      }

      return results;

    } catch (error) {
      console.error(
        '[CleanupScheduler] Error during cleanup:',
        error
      );

      return null;
    }
  }
}

module.exports = CleanupScheduler;
