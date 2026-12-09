# Queue Management and Lobby Logic Breakdown

## Overview

The casino game implements a sophisticated multiplayer queue and lobby system supporting multiple game modes with both matchmaking queues and private rooms. The system handles player matching, room management, and seamless transition to game start.

## Core Components

### 1. Server-Side Services

#### UnifiedMatchmakingService
**Purpose**: Central orchestration service for all matchmaking operations.

**Key Responsibilities**:
- Manages player queueing across all game types
- Handles socket-to-game mappings
- Coordinates game creation and player assignment
- Integrates with QueueManager and SocketRegistry

**Core Methods**:
```javascript
addToQueue(socket, gameType, userId)  // Add player to queue, trigger game creation
getGameSockets(gameId, io)            // Get all sockets for a game
handleDisconnection(socket)            // Clean up disconnected players
```

#### QueueManager
**Purpose**: Manages player queues with health checks and automatic cleanup.

**Queue Structure**:
```javascript
waitingQueues = {
  'two-hands': [{ id, socket, userId, joinedAt, lastActivity }],
  'party': [...],
  'three-hands': [...],
  'four-hands': [...],
  'tournament': [...]
}
```

**Key Features**:
- **Health Monitoring**: Tracks heartbeat, activity, and timeouts
- **Automatic Cleanup**: Removes stale/inactive players
- **Queue Status**: Provides waiting counts and player requirements
- **Game Creation**: Triggers when minimum players reached

**Timeouts**:
- `QUEUE_TIMEOUT_MS`: 10 minutes (queue expiration)
- `INACTIVITY_TIMEOUT_MS`: 3 minutes (no activity)
- `HEARTBEAT_TIMEOUT_MS`: 15 seconds (connection health)

#### SocketRegistry
**Purpose**: Maintains socket-to-game mappings and cleanup.

**Data Structures**:
```javascript
socketGameMap: Map<socketId, { gameId, gameType, userId }>
gameSocketsMap: Map<gameId, [socketId1, socketId2, ...]>
```

**Key Methods**:
```javascript
set(socketId, gameId, gameType, userId)     // Register socket
get(socketId)                               // Get socket info
handleDisconnection(socket, gameManager)    // Clean up on disconnect
cleanupEmptyGames(gameManager)              // Remove finished games
```

#### RoomService
**Purpose**: Handles private room creation and management.

**Room Structure**:
```javascript
rooms: Map<roomCode, {
  code: string,
  hostSocketId: string,
  gameMode: string,
  maxPlayers: number,
  status: 'waiting' | 'ready' | 'started' | 'closed',
  players: [{ socketId, isHost, joinedAt }],
  createdAt: number,
  gameId: string | null
}>
```

**Supported Game Modes**:
- `two-hands`: 2 players
- `three-hands`: 3 players
- `four-hands`: 4 players
- `party`: 4 players (team mode)

### 2. Client-Side Components

#### useLobby Hook
**Purpose**: Single source of truth for lobby state management.

**State Management**:
```typescript
const [players, setPlayers] = useState<LobbyPlayer[]>([]);
const [isInLobby, setIsInLobby] = useState(false);
const [roomCode, setRoomCode] = useState<string | null>(null);
const [isReady, setIsReady] = useState(false);
```

**Event Handlers**:
- `queue-state-update`: Updates player list and queue status
- `game-start`: Transitions out of lobby
- Various game-type specific events (`duel-waiting`, `party-waiting`, etc.)

#### Lobby Component
**Purpose**: Main UI for displaying lobby state and player information.

**Features**:
- Real-time player count display
- Connection status indicator
- Room code display (for private rooms)
- Ready status management
- Responsive layout for different screen sizes

## Queue Flow Diagrams

### Matchmaking Queue Flow

```
Player clicks "Join Queue"
        ↓
Socket emits: join-{gameType}-queue
        ↓
Server: UnifiedMatchmakingService.addToQueue()
        ↓
QueueManager.addToQueue() → waitingQueues[gameType]
        ↓
Broadcast: queue-state-update to all players in queue
        ↓
When minimum players reached:
QueueManager._tryCreateGame()
        ↓
GameFactory.createGame()
        ↓
SocketRegistry updates mappings
        ↓
Broadcast: game-start to all players
```

### Private Room Flow

```
Host clicks "Create Room"
        ↓
Socket emits: create-room
        ↓
RoomService.createRoom()
        ↓
Generate room code, add host player
        ↓
Return: room-created with roomCode
        ↓
Host shares room code with friends
        ↓
Friends: join-room with roomCode
        ↓
RoomService.joinRoom() → add to room.players
        ↓
When room full: status = 'ready'
        ↓
Host clicks "Start Game"
        ↓
RoomService.startRoomGame()
        ↓
Create game via GameManager
        ↓
SocketRegistry updates mappings
        ↓
Broadcast: game-start to room players
```

## Game Mode Configurations

### Queue-Based Modes (Matchmaking)
| Mode | Min Players | Max Players | Description |
|------|-------------|-------------|-------------|
| `two-hands` | 2 | 2 | Standard 2-player duel |
| `three-hands` | 3 | 3 | 3-player free-for-all |
| `four-hands` | 4 | 4 | 4-player free-for-all |
| `party` | 4 | 4 | 4-player team mode (2v2) |
| `tournament` | 4 | 4 | Tournament qualifying rounds |

### Private Room Modes
- All modes support private rooms
- Room codes are 6-character alphanumeric strings
- Rooms expire after 30 minutes of inactivity
- Host can start game when minimum players joined

## Socket Event Flow

### Queue Events (Server → Client)
```javascript
// General queue status
'queue-state-update': {
  gameType: string,
  waitingCount: number,
  neededCount: number,
  players: LobbyPlayer[]
}

// Game-specific waiting events
'duel-waiting': { players: LobbyPlayer[] }
'party-waiting': { players: LobbyPlayer[] }
'three-hands-waiting': { players: LobbyPlayer[] }
'four-hands-waiting': { players: LobbyPlayer[] }
'tournament-waiting': { players: LobbyPlayer[] }
```

### Room Events (Server → Client)
```javascript
// Room creation/joining
'room-created': { roomCode: string, room: Room }
'room-joined': { room: Room }
'room-error': { message: string }

// Room status updates
'room-update': { room: Room }
```

### Game Start Events (Server → Client)
```javascript
'game-start': {
  gameId: string,
  gameState: GameState,
  playerNumber: number,
  playerInfos: PlayerInfo[]
}
```

## Health Monitoring and Cleanup

### Connection Health
- **Heartbeat System**: Clients send periodic heartbeats, server tracks last heartbeat time
- **Timeout Detection**: Disconnect after 15 seconds of no heartbeat
- **Reconnection Handling**: Socket.IO automatic reconnection with backoff

### Queue Health
- **Activity Tracking**: Updates `lastActivity` on queue actions
- **Stale Player Removal**: Removes players inactive for 3 minutes
- **Queue Expiration**: Removes players queued for 10 minutes
- **Automatic Cleanup**: Scheduled cleanup runs periodically

### Room Health
- **Room Expiration**: Rooms auto-close after 30 minutes of inactivity
- **Host Transfer**: When host disconnects, ownership transfers to next player
- **Ghost Cleanup**: Removes disconnected players from rooms

## Error Handling

### Queue Errors
- `Already in queue`: Player attempts to join multiple queues
- `Already in game`: Player in active game tries to queue
- `Queue timeout`: Player removed after inactivity

### Room Errors
- `Room not found`: Invalid room code
- `Room is full`: Room at maximum capacity
- `Room is no longer accepting players`: Game already started
- `Need at least 2 players`: Attempt to start with insufficient players

### Connection Errors
- Automatic reconnection with exponential backoff
- Graceful degradation to offline mode
- State synchronization on reconnection

## State Synchronization

### Lobby State Sync
- Client requests: `request-lobby-status`
- Server responds with current queue/room state
- Real-time updates via broadcast events

### Game State Sync
- Initial state sent in `game-start` event
- Ongoing sync via `game-action` and `game-state-update`
- Optimistic UI with server validation

## Performance Considerations

### Broadcasting Efficiency
- Room-based broadcasting reduces unnecessary messages
- Batch updates for rapid state changes
- Selective broadcasting (only affected players)

### Memory Management
- Automatic cleanup of empty games and rooms
- Socket registry cleanup on disconnection
- Queue compaction and stale entry removal

### Scalability
- Horizontal scaling support through shared state
- Connection pooling and reuse
- Rate limiting for spam protection

## Testing and Debugging

### Diagnostic Endpoints
- `getQueueDiagnostics()`: Detailed queue state information
- `getAllQueues()`: Complete queue dump for debugging
- `cleanup()`: Manual cleanup triggers

### Logging
- Comprehensive logging for all queue operations
- Connection/disconnection tracking
- Game creation and room management logs

This architecture provides a robust, scalable multiplayer system supporting both casual matchmaking and organized private games with comprehensive error handling and health monitoring.