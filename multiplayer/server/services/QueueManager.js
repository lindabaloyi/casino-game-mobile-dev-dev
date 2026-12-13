
/**
 * QueueManager
 * Handles player queues for matchmaking.
 *
 * Queue policy:
 * - Players can wait indefinitely while their connection is healthy.
 * - Heartbeat timeout determines whether a waiting socket is stale.
 * - No queue-age timeout.
 * - No waiting-screen inactivity timeout.
 * - Disconnected or stale sockets are removed.
 */

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const CODE_LENGTH = 6;
const HEARTBEAT_TIMEOUT_MS = 15000;

const GAME_TYPES = {
  'two-hands': { minPlayers: 2, maxPlayers: 2 },
  'three-hands': { minPlayers: 3, maxPlayers: 3 },
  'four-hands': { minPlayers: 4, maxPlayers: 4 },
  'party': { minPlayers: 4, maxPlayers: 4 },
  'tournament': { minPlayers: 4, maxPlayers: 4 }
};

class QueueManager {
  constructor(gameManager) {
    this.gameManager = gameManager;
    this.waitingQueues = {};
    this.queueRoomCodes = {};

    Object.keys(GAME_TYPES).forEach(type => {
      this.waitingQueues[type] = [];
      this.queueRoomCodes[type] = null;
    });
  }

  // --------------------------------------------------
  // QUEUE ROOM CODES
  // --------------------------------------------------

  _generateQueueRoomCode() {
    let code;
    let attempts = 0;

    do {
      code = '';

      for (let i = 0; i < CODE_LENGTH; i++) {
        code += CHARS[Math.floor(Math.random() * CHARS.length)];
      }

      attempts++;
    } while (this._isCodeTaken(code) && attempts < 100);

    if (this._isCodeTaken(code)) {
      throw new Error('[Queue] Unable to generate a unique room code');
    }

    return code;
  }

  _isCodeTaken(code) {
    return Object.values(this.queueRoomCodes).includes(code);
  }

  getQueueRoomCode(gameType) {
    if (!this.waitingQueues[gameType]) {
      return null;
    }

    if (!this.queueRoomCodes[gameType]) {
      this.queueRoomCodes[gameType] = this._generateQueueRoomCode();
    }

    return this.queueRoomCodes[gameType];
  }

  clearQueueRoomCode(gameType) {
    if (Object.prototype.hasOwnProperty.call(this.queueRoomCodes, gameType)) {
      this.queueRoomCodes[gameType] = null;
    }
  }

  // --------------------------------------------------
  // SOCKET HEALTH
  // --------------------------------------------------

  /**
   * A player remains queued as long as:
   * - Their socket exists.
   * - Their socket is connected.
   * - Their last heartbeat is within the allowed timeout.
   *
   * Waiting time and lack of screen interaction do not
   * affect queue eligibility.
   */
  _isSocketAlive(socket, entry = {}) {
    if (!socket || !socket.connected) {
      return false;
    }

    const lastHeartbeat = Number(socket._lastHeartbeat);

    // Missing or invalid heartbeat timestamps are treated
    // as stale. addToQueue initializes this timestamp.
    if (!Number.isFinite(lastHeartbeat) || lastHeartbeat <= 0) {
      console.warn(
        `[Queue] ${entry.id || socket.id} has no valid heartbeat timestamp`
      );
      return false;
    }

    const timeSinceHeartbeat = Date.now() - lastHeartbeat;

    if (timeSinceHeartbeat > HEARTBEAT_TIMEOUT_MS) {
      console.warn(
        `[Queue] ${entry.id || socket.id} heartbeat stale: ` +
        `${timeSinceHeartbeat}ms > ${HEARTBEAT_TIMEOUT_MS}ms`
      );

      return false;
    }

    return true;
  }

  /**
   * Refresh activity timestamp.
   *
   * Kept for compatibility with existing handlers.
   * Queue eligibility is based on heartbeat, not lastActivity.
   */
  touchActivity(socketId) {
    const now = Date.now();

    for (const gameType of Object.keys(this.waitingQueues)) {
      const entry = this.waitingQueues[gameType].find(
        item => item.id === socketId
      );

      if (entry) {
        entry.lastActivity = now;
      }
    }
  }

  // --------------------------------------------------
  // PLAYER STATUS AND TAGS
  // --------------------------------------------------

  _setEntryStatus(entry, status) {
    if (!entry) return;

    entry.status = status;

    if (!Array.isArray(entry.tags)) {
      entry.tags = [];
    }

    // Remove the previous lifecycle status tag.
    const lifecycleStatuses = [
      'QUEUED',
      'MATCHED',
      'LEFT_QUEUE',
      'DISCONNECTED',
      'STALE_CONNECTION'
    ];

    entry.tags = entry.tags.filter(
      tag => !lifecycleStatuses.includes(tag)
    );

    entry.tags.push(status);
  }

  // --------------------------------------------------
  // ADD PLAYER TO QUEUE
  // --------------------------------------------------

  addToQueue(socket, gameType, userId = null) {
    if (!GAME_TYPES[gameType] || !this.waitingQueues[gameType]) {
      console.error(`[Queue] Invalid game type: ${gameType}`);
      return null;
    }

    if (!socket || !socket.id || !socket.connected) {
      console.error('[Queue] Cannot add invalid or disconnected socket');
      return null;
    }

    // Prevent duplicate queue entries for the same socket.
    const existingEntry = this.isInQueue(socket.id);

    if (existingEntry) {
      console.warn(
        `[Queue] Socket ${socket.id} is already in ${existingEntry.gameType} queue`
      );

      return null;
    }

    const now = Date.now();

    // Socket server normally initializes this on connection.
    // Initialize here as a safe fallback.
    if (
      !Number.isFinite(Number(socket._lastHeartbeat)) ||
      Number(socket._lastHeartbeat) <= 0
    ) {
      socket._lastHeartbeat = now;
    }

    const socketEntry = {
      id: socket.id,
      socket,
      userId,
      gameType,
      joinedAt: now,
      lastActivity: now,
      status: 'QUEUED',
      tags: ['QUEUED', gameType]
    };

    this.waitingQueues[gameType].push(socketEntry);

    const config = GAME_TYPES[gameType];

    console.log(
      `[Queue] ${userId || socket.id} joined ${gameType} queue ` +
      `(now: ${this.waitingQueues[gameType].length}/${config.minPlayers})`
    );

    const playerEntries = this._tryCreateGame(gameType);

    this.broadcastWaitingUpdate(gameType);

    return playerEntries;
  }

  // --------------------------------------------------
  // CREATE GAME FROM QUEUE
  // --------------------------------------------------

  /**
   * Removes stale entries before attempting to create a game.
   *
   * Important:
   * A stale player cannot block the queue from filling.
   */
  _tryCreateGame(gameType) {
    const config = GAME_TYPES[gameType];
    const queue = this.waitingQueues[gameType];

    if (!config || !queue) {
      return null;
    }

    // Remove all stale players, not just the first candidates.
    const validEntries = [];
    const removedEntries = [];

    for (const entry of queue) {
      if (entry?.socket && this._isSocketAlive(entry.socket, entry)) {
        validEntries.push(entry);
      } else {
        this._setEntryStatus(entry, 'STALE_CONNECTION');
        removedEntries.push(entry);

        console.warn(
          `[Queue] Removing stale player ${entry?.id} from ${gameType}`
        );
      }
    }

    this.waitingQueues[gameType] = validEntries;

    if (removedEntries.length > 0) {
      console.log(
        `[Queue] Removed ${removedEntries.length} stale player(s) from ${gameType}`
      );
    }

    if (validEntries.length < config.minPlayers) {
      return null;
    }

    const playerEntries = validEntries.splice(0, config.minPlayers);

    // Update the remaining queue.
    this.waitingQueues[gameType] = validEntries;

    // Mark selected players as matched.
    for (const entry of playerEntries) {
      this._setEntryStatus(entry, 'MATCHED');
    }

    console.log(
      `[Queue] Creating ${gameType} game with players: ` +
      playerEntries.map(entry => entry.userId || entry.id).join(', ')
    );

    return playerEntries;
  }

  // --------------------------------------------------
  // REMOVE PLAYER FROM QUEUE
  // --------------------------------------------------

  /**
   * Removes a socket from every waiting queue.
   *
   * Returns the removed entries so the calling service
   * can update registry mappings if necessary.
   */
  removeFromQueue(socketId) {
    const removedEntries = [];

    for (const gameType of Object.keys(this.waitingQueues)) {
      const queue = this.waitingQueues[gameType];

      const remainingEntries = [];

      for (const entry of queue) {
        if (entry.id === socketId) {
          this._setEntryStatus(entry, 'LEFT_QUEUE');
          removedEntries.push(entry);

          console.log(
            `[Queue] ${entry.userId || socketId} left ${gameType} queue`
          );
        } else {
          remainingEntries.push(entry);
        }
      }

      this.waitingQueues[gameType] = remainingEntries;

      if (removedEntries.some(entry => entry.gameType === gameType)) {
        this.broadcastWaitingUpdate(gameType);
      }
    }

    return removedEntries;
  }

  removeFromQueueByGameType(socketId, gameType) {
    if (!this.waitingQueues[gameType]) {
      return [];
    }

    const removedEntries = [];
    const remainingEntries = [];

    for (const entry of this.waitingQueues[gameType]) {
      if (entry.id === socketId) {
        this._setEntryStatus(entry, 'LEFT_QUEUE');
        removedEntries.push(entry);
      } else {
        remainingEntries.push(entry);
      }
    }

    this.waitingQueues[gameType] = remainingEntries;

    if (removedEntries.length > 0) {
      this.broadcastWaitingUpdate(gameType);
    }

    return removedEntries;
  }

  // --------------------------------------------------
  // QUEUE STATUS
  // --------------------------------------------------

  getQueueStatus(gameType) {
    if (!GAME_TYPES[gameType]) {
      return {
        gameType,
        waiting: 0,
        needed: 0
      };
    }

    return {
      gameType,
      waiting: this.getWaitingCount(gameType),
      needed: this.getPlayersNeeded(gameType)
    };
  }

  getWaitingCount(gameType) {
    return this.waitingQueues[gameType]?.length || 0;
  }

  getPlayersNeeded(gameType) {
    const config = GAME_TYPES[gameType];

    if (!config) {
      return 0;
    }

    const waiting = this.getWaitingCount(gameType);

    return Math.max(0, config.minPlayers - waiting);
  }

  // --------------------------------------------------
  // CLEANUP
  // --------------------------------------------------

  /**
   * Removes disconnected or heartbeat-stale players.
   *
   * Does NOT remove players because of:
   * - Queue age.
   * - Waiting-screen inactivity.
   * - Lack of button interaction.
   *
   * @returns {{ removed: Array }}
   */
  cleanup(gameType, isSocketValid = null) {
    if (!this.waitingQueues[gameType]) {
      return { removed: [] };
    }

    const removed = [];
    const remaining = [];

    for (const entry of this.waitingQueues[gameType]) {
      const valid = isSocketValid
        ? isSocketValid(entry.socket, entry)
        : this._isSocketAlive(entry.socket, entry);

      if (valid) {
        remaining.push(entry);
      } else {
        const status =
          entry?.socket?.connected === false
            ? 'DISCONNECTED'
            : 'STALE_CONNECTION';

        this._setEntryStatus(entry, status);
        removed.push(entry);
      }
    }

    this.waitingQueues[gameType] = remaining;

    if (removed.length > 0) {
      console.log(
        `[Queue] Cleanup ${gameType}: removed ${removed.length} stale player(s)`
      );

      this.broadcastWaitingUpdate(gameType);
    }

    return { removed };
  }

  cleanupAll(isSocketValid = null) {
    let totalRemoved = 0;

    for (const gameType of Object.keys(this.waitingQueues)) {
      const result = this.cleanup(gameType, isSocketValid);
      totalRemoved += result.removed.length;
    }

    this._logQueueStatus();

    return totalRemoved;
  }

  /**
   * Compatibility method.
   * Removes disconnected sockets only.
   */
  cleanupStaleQueues() {
    let totalRemoved = 0;

    for (const gameType of Object.keys(this.waitingQueues)) {
      const result = this.cleanup(gameType);
      totalRemoved += result.removed.length;
    }

    return totalRemoved;
  }

  // --------------------------------------------------
  // DIAGNOSTICS
  // --------------------------------------------------

  _logQueueStatus() {
    const status = [];

    for (const [gameType, queue] of Object.entries(this.waitingQueues)) {
      if (queue.length > 0) {
        const config = GAME_TYPES[gameType];

        const players = queue
          .map(entry => entry.userId || entry.id)
          .join(', ');

        status.push(
          `${gameType}: ${queue.length}/${config.minPlayers} [${players}]`
        );
      }
    }

    if (status.length > 0) {
      console.log(`[Queue] Status: ${status.join(' | ')}`);
    } else {
      console.log('[Queue] Status: (empty)');
    }
  }

  getQueueDiagnostics() {
    const queues = {};

    for (const [gameType, queue] of Object.entries(this.waitingQueues)) {
      const config = GAME_TYPES[gameType];

      queues[gameType] = {
        count: queue.length,
        minPlayers: config.minPlayers,
        maxPlayers: config.maxPlayers,

        players: queue.map(entry => ({
          socketId: entry.id,
          userId: entry.userId,
          gameType: entry.gameType,
          status: entry.status,
          tags: entry.tags,
          joinedAt: entry.joinedAt,
          lastActivity: entry.lastActivity,
          lastHeartbeat: entry.socket?._lastHeartbeat || null,
          isConnected: entry.socket?.connected || false
        }))
      };
    }

    return {
      queues,
      lastUpdate: Date.now()
    };
  }

  // --------------------------------------------------
  // BROADCASTING
  // --------------------------------------------------

  broadcastWaitingUpdate(gameType) {
    if (!this.waitingQueues[gameType]) {
      return;
    }

    const queue = this.waitingQueues[gameType];

    const waitingCount = queue.length;
    const neededCount = this.getPlayersNeeded(gameType);

    const payload = {
      gameType,
      waitingCount,
      neededCount
    };

    queue.forEach(entry => {
      if (entry.socket?.connected) {
        entry.socket.emit('queue-update', payload);
      }
    });
  }

  // --------------------------------------------------
  // GENERAL QUEUE ACCESS
  // --------------------------------------------------

  getAllQueues() {
    return this.waitingQueues;
  }

  isInQueue(socketId) {
    for (const gameType of Object.keys(this.waitingQueues)) {
      const entry = this.waitingQueues[gameType].find(
        item => item.id === socketId
      );

      if (entry) {
        return {
          gameType,
          entry
        };
      }
    }

    return null;
  }
}

module.exports = QueueManager;
