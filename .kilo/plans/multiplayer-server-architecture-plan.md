# Multiplayer Server Architecture Files Documentation

This plan documents the key server-side files for the Casino Game multiplayer architecture, extracted from the codebase at `C:\Users\LB\Desktop\Linda Baloyi\MadGames\dev\casino-game`.

---

## 1. QueueManager.js (`multiplayer/server/services/QueueManager.js`)

**Role**: Handles player queues for matchmaking across all game types.

**Key Features**:
- Manages waiting queues per game type (`two-hands`, `three-hands`, `four-hands`, `party`, `tournament`)
- Configurable min/max players per game type
- Socket aliveness checking via heartbeat timestamps
- Activity tracking (3-minute inactivity timeout)
- Queue timeout (10-minute join timeout)
- Stale socket eviction before game creation
- Room code generation for queues
- `addToQueue(socket, gameType, userId)` - adds player to queue and attempts game creation
- `removeFromQueue(socketId)` - removes player from all queues
- `cleanupStaleQueues()` - removes disconnected sockets from queues
- `getQueueStatus(gameType)` - returns waiting count vs needed players
- `getQueueDiagnostics()` - detailed diagnostics for all queues

**Constants**:
- `QUEUE_TIMEOUT_MS`: 10 minutes
- `INACTIVITY_TIMEOUT_MS`: 3 minutes
- `HEARTBEAT_TIMEOUT_MS`: 15 seconds
- `GAME_TYPES`: object mapping game types to min/max player counts

**Export**: `module.exports = QueueManager`

---

## 2. CleanupScheduler.js (`multiplayer/server/services/CleanupScheduler.js`)

**Role**: Periodic cleanup service for matchmaking queues and socket registry.

**Key Features**:
- Runs at configurable interval (default: 10 seconds)
- Validates socket connections via `_isSocketValid()`:
  - Checks `socket.connected` status
  - Checks heartbeat freshness (30-second timeout)
  - Checks queue timeout (10-minute limit)
  - Checks inactivity timeout (3-minute limit)
- Cleanup queues via `queueManager.cleanup(gameType, isSocketValid)`
- Cleans empty games via `socketRegistry.cleanupEmptyGames()`
- Emits console logs for removed stale players

**Methods**:
- `start()` - starts the interval loop
- `stop()` - stops the interval loop
- `runCleanup()` - executes one cleanup cycle

**Dependencies**: `QueueManager`, `SocketRegistry`

**Export**: `module.exports = CleanupScheduler`

---

## 3. SocketRegistry.js (`multiplayer/server/services/SocketRegistry.js`)

**Role**: Manages socket-to-game mappings and handles disconnections.

**Key Data Structures**:
- `socketGameMap`: Map<socketId, {gameId, gameType, userId}> - tracks which game/socket a socket belongs to
- `gameSocketsMap`: Map<gameId, socketId[]> - tracks all sockets in each game

**Core Methods**:
- `set(socketId, gameId, gameType, userId)` - registers socket with game info
- `get(socketId)` - retrieves socket info
- `delete(socketId)` - removes socket mapping
- `getGameSockets(gameId)` - gets all sockets in a game
- `setGameSockets(gameId, socketIds)` - sets sockets for a game
- `addSocketToGame(gameId, socketId)` - adds socket to game (avoids duplicates)
- `cleanupGame(gameId)` - removes all socket mappings for a game
- `cleanupEmptyGames(gameManager)` - removes games with no sockets
- `handleDisconnection(socket, gameManager)` - handles socket disconnect:
  - Removes from `socketGameMap`
  - Filters from `gameSocketsMap`
  - Calls `gameManager.endGame()` if no remaining sockets
- `isUserInQueue(userId, queueManager)` - checks if user is in any queue
- `isUserInGame(userId)` - checks if user is in any game
- `isSocketInGame(socketId)` - checks if socket is in a game

**Disconnect Handling**: On disconnect, removes socket from maps, broadcasts `player-disconnected` event, ends game if no players remain.

**Export**: `module.exports = SocketRegistry`

---

## 4. UnifiedMatchmakingService.js (`multiplayer/server/services/UnifiedMatchmakingService.js`)

**Role**: Centralized matchmaking service coordinating all game types.

**Construction**:
- Takes `gameManager` and optional `io` (Socket.IO instance)
- Creates instances of `QueueManager`, `SocketRegistry`, `CleanupScheduler`, `GameFactory`
- Auto-starts `cleanupScheduler` on construction

**Key Methods**:
- `addToQueue(socket, gameType, userId)` - adds socket to queue, creates game if enough players
- `_createGame(gameType, playerEntries)` - creates game via GameFactory, registers sockets
- `_createGameFromEntries(gameType, playerEntries)` - wrapper for `_createGame`
- `handleDisconnection(socket)` - delegates to `SocketRegistry.handleDisconnection()`
- `getGameId(socketId)` - retrieves game ID from socket registry
- `getGameType(socketId)` - retrieves game type from socket registry
- `getGameSockets(gameId, io)` - gets IO sockets for a game ID
- `getWaitingCount(gameType)` - gets wait count from QueueManager
- `getPlayersNeeded(gameType)` - gets players needed from QueueManager
- `getWaitingPlayersCount()` - gets two-hands queue count
- `getActiveGamesCount()` - gets count of active games from SocketRegistry
- `getQueueStatus(gameType)` - gets queue status from QueueManager
- `broadcastWaitingUpdate(gameType)` - broadcasts queue update to waiting players
- `isUserInQueue(userId)` - checks if user is in queue
- `isSocketInQueue(socketId, queueManager)` - checks if socket is in queue
- `isUserInGame(userId)` - checks if user is in game
- `isSocketInGame(socketId)` - checks if socket is in a game
- `shutdown()` - stops the cleanup scheduler

**Integration**: Coordinates between QueueManager, SocketRegistry, CleanupScheduler, and GameFactory for end-to-end matchmaking flow.

**Export**: `module.exports = UnifiedMatchmakingService`

---

## 5. Socket Handlers (Heartbeat & Disconnect)

### Heartbeat Handling (`socket-server.js` lines 98-109)

**Server-side heartbeat**:
```javascript
io.on('connection', socket => {
  socket._lastHeartbeat = Date.now();  // Initialize heartbeat timestamp
  console.log(`[Socket] ${socket.id} connected, _lastHeartbeat initialized`);
  
  socket.on('heartbeat', () => {
    socket._lastHeartbeat = Date.now();  // Update heartbeat on receive
    socket.emit('heartback-ack');        // Send acknowledgment
  });
});
```

**Client expectations** (from `socketManager.ts`):
- Socket.IO `on('heartbeat-ack')` event
- Heartbeat sent every 5 seconds via `socketManager.ts` heartbeat function
- Server considers socket "stale" if no heartbeat within 15 seconds (`HEARTBEAT_TIMEOUT_MS`)

**Disconnect Handling (`socket-handlers/index.js` lines 400-420)**:

```javascript
socket.on('disconnect', () => {
  const roomResult = roomService.handleDisconnection(socket);
  if (roomResult && !roomResult.gameStarted) {
    // Handle room-based disconnect
    const room = roomService.getRoomStatus(roomResult.roomCode);
    if (room?.players.length > 0) {
      room.players.forEach(player => {
        const pSocket = services.io.sockets.sockets.get(player.socketId);
        if (pSocket) pSocket.emit('room-updated', { room });
      });
    }
  }
  
  const result = unifiedMatchmaking.handleDisconnection(socket);
  if (result) {
    broadcaster.broadcastDisconnection(result.gameId, socket.id);
    if (result.remainingSockets.length < 1) {
      gameManager.endGame(result.gameId);
    }
  }
});
```

**Disconnect flow**:
1. `roomService.handleDisconnection(socket)` - handles room-based disconnect logic
2. `unifiedMatchmaking.handleDisconnection(socket)` - removes from socket registry, returns game info
3. `broadcaster.broadcastDisconnection(result.gameId, socket.id)` - broadcasts `player-disconnected` to remaining players
4. `gameManager.endGame(result.gameId)` - ends game if no remaining sockets

**Socket registry cleanup** (`SocketRegistry.js` `handleDisconnection`):
- Gets socket info from `socketGameMap`
- Removes from `socketGameMap`
- Filters from `gameSocketsMap` (keeps remaining sockets)
- If no remaining sockets: deletes game from `gameSocketsMap`, calls `gameManager.endGame()`
- Returns `{ gameId, remainingSockets }`

---

## Architecture Flow Summary

```
Client Connection
    │
    │ → Socket.IO connection with auth cookie → userId extracted
    ▼
Socket.IO Server (socket-server.js)
    │
    │ → Sets socket._lastHeartbeat = Date.now()
    │   → attachSocketHandlers() ← attaches all event handlers
    ▼
Matchmaking Flow:
    │
    │ → Client emits 'join-{mode}-queue'
    │ → UnifiedMatchmakingService.addToQueue()
    │   → QueueManager.addToQueue() → pushes to waitingQueues[gameType]
    │   → _tryCreateGame() → checks minPlayers, evicts stale sockets
    │   → Splice first minPlayers, createGame via GameFactory
    │   → SocketRegistry.set() → register socketGameMap + gameSocketsMap
    │   → socket.join(gameId) → client joins game room
    │   → Broadcast game-start event
    ▼
Game Play:
    │
    │ → Client emits 'game-action' → coordinator.handleGameAction()
    │ → ActionRouter → handler → new game state
    │ → GameManager.saveGameState() → persist in memory
    │ → Broadcaster.broadcastGameUpdate() → all clients receive state
    ▼
Disconnect / Cleanup:
    │
    │ → Client disconnects
    │   → socket.on('disconnect') handler
    │   → roomService.handleDisconnection() → room cleanup
    │   → unifiedMatchmaking.handleDisconnection() → registry cleanup
    │   → broadcaster.broadcastDisconnection() → player-disconnected event
    │   → gameManager.endGame() if no remaining sockets
    │
    │ → Periodic CleanupScheduler.runCleanup() every 10s
    │   → queueManager.cleanup() → evict stale sockets from queues
    │   → socketRegistry.cleanupEmptyGames() → remove empty game entries
    ▼
```

---

## Interconnectivity Diagram

```
┌────────────────────────────────────┐
│          socket-server.js          │
│  • HTTP + Socket.IO setup          │
│  • Express middleware (auth cookie)│
│  • HEARTBEAT: socket._lastHeartbeat│
│  • on('heartbeat') → ack           │
│   │                                    │
│   ▼                                    │
│  unifiedMatchmaking                │
│  │                                   │
│   │                                   │
│   ▼                                   │
│  ┌─────────────────────────────────┐│
│  │   QueueManager                    ││
│  │   │         │         │         ││
│  │   │  addToQueue()  removeFromQueue()││
│  │   │         │         │         ││
│  │   ▼         ▼         ▼         ││
│  │  waitingQueues[gameType]        ││
│  │                                     ││
│   ▼                                     ││
│  ┌─────────────────────────────────┐│
│  │   SocketRegistry                  ││
│  │   │         │         │         ││
│  │   │  set()  get()   delete()      ││
│  │   │  getGameSockets() cleanup()   ││
│  │   │         │         │         ││
│   ▼                                     ││
│  ┌─────────────────────────────────┐│
│  │   CleanupScheduler                ││
│  │   │   start()  stop()  runCleanup()││
│  │   │         │         │         ││
│   ▼                                     ││
│  ┌─────────────────────────────────┐│
│  │   GameFactory                     ││
│  │   │   createGame(gameType, ...)   ││
│   ▼                                     ││
│  └─────────────────────────────────┘│
                                       │
                                       ▼
                           GameManager + GameCoordinatorService
                                       │
                                       ▼
                           Game play, actions, state sync
                                       │
                                       ▼
                           Broadcasting → Clients
```

---

## Key Constants Summary

| Constant | Value | Used By |
|----------|-------|---------|
| `QUEUE_TIMEOUT_MS` | `10 * 60 * 1000` (10 min) | QueueManager, CleanupScheduler |
| `INACTIVITY_TIMEOUT_MS` | `3 * 60 * 1000` (3 min) | QueueManager, CleanupScheduler |
| `HEARTBEAT_TIMEOUT_MS` | `15000` (15 sec) | socket-server.js, QueueManager, CleanupScheduler |
| `CODE_LENGTH` | `6` | QueueManager `_generateQueueRoomCode()` |
| `CHARS` | `'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'` | QueueManager room code generation |

---

## Failure Modes & Recovery

| Failure Scenario | Detection | Recovery |
|-----------------|-----------|----------|
| Socket disconnects mid-game | `socket.on('disconnect')` → `handleDisconnection()` → broadcast `player-disconnected` → `endGame()` if last player | Remaining players see disconnect event, game ends |
| Stale socket in queue | `_isSocketAlive()` checks heartbeat + timeout + activity → `cleanupStaleQueues()` evicts | Queue continues with valid players |
| Heartbeat timeout | `socket._lastHeartbeat` stale > 15s → marked stale in both QueueManager and CleanupScheduler | Socket removed from queues, can reconnect |
| Empty game after disconnect | `cleanupEmptyGames()` → removes game from SocketRegistry → `gameManager.endGame()` | Game state persisted if needed, new game can start |
| Queue timeout (10 min) | `joinedAt` age > 10 min → `_isSocketAlive()` returns false → evicted from queue | Player must re-join queue |

---

## Plan File Location

Saved at: `C:\Users\LB\Desktop\Linda Baloyi\MadGames\dev\casino-game\.kilo\plans\multiplayer-server-architecture-plan.md`

This plan documents the five key files and their roles in the multiplayer architecture. The plan is implementation-ready for another agent to understand the system or make modifications.