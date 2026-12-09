# Socket-Based Networking Options for Lua Casino Game

## Current Architecture Analysis

The existing casino game uses **Socket.IO** with the following key components:

### Server-Side Architecture
- **Socket.IO Server**: Handles WebSocket connections with automatic fallback to HTTP polling
- **Express.js + Socket.IO**: Combined HTTP REST API + real-time WebSocket server
- **Room Management**: Socket.IO rooms for game isolation and broadcasting
- **Authentication**: JWT-based auth with cookie parsing
- **Matchmaking**: Queue-based system for 2/3/4-player games and tournaments
- **Event System**: Structured event handling with `game-action`, `drag-start`, `drag-end`, etc.

### Client-Side Architecture
- **Socket.IO Client**: React Native compatible with reconnection logic
- **Singleton Socket Manager**: Prevents multiple connections across app navigation
- **Event-Based Communication**: Emits structured events, listens for server broadcasts
- **Game State Sync**: Real-time synchronization with optimistic UI updates

### Key Networking Patterns
1. **Event-Driven**: All game actions flow through socket events (`game-action`)
2. **Broadcasting**: Server broadcasts game state changes to all players in room
3. **Optimistic UI**: Client updates UI immediately, server validates and syncs
4. **Heartbeat System**: Connection health monitoring with ping/pong
5. **Room-Based Isolation**: Each game runs in its own Socket.IO room

## Lua Networking Options Analysis

### Option 1: LuaSocket (Recommended)
**Pros:**
- **Mature and Stable**: Battle-tested networking library for Lua
- **Full Control**: Raw TCP/UDP socket implementation gives complete control
- **Cross-Platform**: Works on Windows, Linux, macOS
- **Lightweight**: Minimal dependencies, pure Lua implementation
- **Extensible**: Can implement custom protocols on top

**Cons:**
- **Manual Implementation**: Need to build Socket.IO-like features from scratch
- **Protocol Design**: Must design and implement message framing, heartbeats, reconnection
- **Complexity**: Higher development overhead for reliable real-time communication

**Best For:** Applications needing full control over networking layer and willing to invest in protocol implementation.

### Option 2: Copas + LuaSocket
**Pros:**
- **Asynchronous I/O**: Cooperative multitasking for handling multiple connections
- **Coroutines**: Natural fit with Lua's coroutine system
- **Server Framework**: Provides server-side infrastructure
- **Event Loop**: Built-in event loop for handling concurrent connections

**Cons:**
- **Still Low-Level**: Requires building higher-level protocols
- **Learning Curve**: Different programming model (cooperative vs preemptive multitasking)

**Best For:** Server-side applications needing concurrent connection handling.

### Option 3: Lua WebSocket Libraries

#### lua-websockets
**Pros:**
- **WebSocket Protocol**: Native WebSocket support (RFC 6455)
- **Standards Compliant**: Full WebSocket protocol implementation
- **Interoperable**: Can communicate with Socket.IO servers (with protocol bridging)

**Cons:**
- **No Socket.IO**: Missing room management, broadcasting, fallbacks
- **Additional Layer**: Need to implement Socket.IO protocol on top

#### lua-resty-websocket (OpenResty/Nginx)
**Pros:**
- **High Performance**: Nginx/OpenResty integration for production deployments
- **Scalable**: Battle-tested in high-traffic applications

**Cons:**
- **Nginx Dependency**: Requires OpenResty/Nginx environment
- **Not Standalone**: Not suitable for desktop/mobile Lua applications

**Best For:** High-performance server deployments with Nginx infrastructure.

### Option 4: Custom Protocol over LuaSocket

**Implement Socket.IO-like protocol:**
```lua
-- Message framing
local msg = {
  type = "game-action",
  payload = { actionType = "trail", card = { rank = "A", suit = "hearts" } },
  room = "game_123"
}
local encoded = json.encode(msg)
local framed = string.pack(">I4", #encoded) .. encoded
socket:send(framed)
```

**Pros:**
- **Full Compatibility**: Can mimic Socket.IO behavior exactly
- **Optimized**: Custom protocol can be more efficient than generic WebSocket
- **Control**: Complete control over message format and features

**Cons:**
- **Development Time**: Significant implementation effort
- **Maintenance**: Custom protocol requires ongoing maintenance

## Recommended Approach: LuaSocket with Custom Protocol

### Why LuaSocket?

1. **Architectural Alignment**: Matches the current Socket.IO architecture's event-driven nature
2. **Performance**: Lower overhead than WebSocket libraries
3. **Flexibility**: Can implement all required features (rooms, broadcasting, heartbeats)
4. **Cross-Platform**: Works consistently across target platforms
5. **Ecosystem**: Large community and well-maintained

### Implementation Strategy

#### 1. Core Components
```lua
-- networking/socket.lua
local socket = require("socket")
local json = require("json")

local SocketManager = {
  connections = {},      -- client_id -> socket
  rooms = {},           -- room_id -> {client_id1, client_id2, ...}
  heartbeat_interval = 30,
  reconnect_attempts = 5
}
```

#### 2. Message Protocol
```lua
-- Protocol structure
local Message = {
  type = "event_type",           -- "game-action", "drag-start", etc.
  payload = {},                  -- Event data
  room = "room_id",             -- Optional room targeting
  client_id = "client_123",     -- Sender identification
  timestamp = os.time()         -- For ordering and debugging
}
```

#### 3. Key Features to Implement
- **Connection Management**: Accept/reject connections, handle disconnections
- **Room System**: Join/leave rooms, broadcast to room members
- **Heartbeat System**: Ping/pong for connection health
- **Reconnection Logic**: Automatic reconnection with exponential backoff
- **Message Framing**: Length-prefixed messages to handle TCP streaming
- **Error Handling**: Graceful degradation, connection recovery

#### 4. Client-Side Architecture
```lua
-- Client networking
local GameClient = {
  server_socket = nil,
  reconnect_timer = 0,
  message_queue = {},
  
  connect = function(self, host, port)
    -- Establish connection, start heartbeat
  end,
  
  send_action = function(self, action_type, payload)
    local msg = {
      type = "game-action",
      payload = { type = action_type, payload = payload },
      room = self.game_room
    }
    self:send_message(msg)
  end
}
```

#### 5. Server-Side Architecture
```lua
-- Server networking
local GameServer = {
  server_socket = nil,
  clients = {},          -- client_id -> client_info
  rooms = {},           -- room_id -> {client_ids}
  
  start = function(self, port)
    self.server_socket = socket.bind("*", port)
    self.server_socket:settimeout(0)  -- Non-blocking
    -- Start accept loop
  end,
  
  broadcast_to_room = function(self, room_id, message, exclude_client)
    -- Send message to all clients in room
  end
}
```

### Integration with Existing Game Logic

#### 1. Action Processing
```lua
-- Server: handle incoming game-action
function handle_game_action(client_id, action_data)
  local game_id = get_client_game(client_id)
  local player_index = get_client_player_index(client_id)
  
  -- Execute action using existing ActionRouter
  local new_state = action_router:execute_action(game_id, player_index, action_data)
  
  -- Broadcast new state to room
  server:broadcast_to_room(game_id, {
    type = "game-state-update",
    payload = new_state
  })
end
```

#### 2. Drag Synchronization
```lua
-- Client: start drag
function start_drag(card, source, position)
  client:send_message({
    type = "drag-start",
    payload = { card = card, source = source, position = position },
    room = game_room
  })
end

-- Server: broadcast drag to other players
function handle_drag_start(client_id, drag_data)
  server:broadcast_to_room(game_room, {
    type = "opponent-drag-start",
    payload = drag_data,
    exclude = client_id
  })
end
```

### Performance Considerations

1. **Message Batching**: Group rapid events (drag updates) to reduce network overhead
2. **Compression**: Use Lua libraries like lua-zlib for message compression
3. **Connection Pooling**: Reuse connections efficiently
4. **Binary Protocol**: Consider binary serialization for performance-critical data

### Migration Strategy

1. **Phase 1**: Implement basic connection and message passing
2. **Phase 2**: Add room management and broadcasting
3. **Phase 3**: Implement game action synchronization
4. **Phase 4**: Add drag synchronization and real-time features
5. **Phase 5**: Performance optimization and error handling

### Alternative: Lua + WebSocket Bridge

If Socket.IO compatibility is critical, consider:
- **Lua WebSocket client** connecting to existing Socket.IO server
- **Protocol adapter** to translate between Lua data structures and Socket.IO events
- **Hybrid approach**: Lua client + existing Node.js server

This provides Socket.IO compatibility while allowing Lua client development.

## Conclusion

**LuaSocket with custom protocol** is the recommended approach because:

1. **Architectural Fit**: Matches the event-driven, room-based architecture of the current system
2. **Performance**: Lower overhead than WebSocket abstractions
3. **Control**: Complete control over protocol design and optimization
4. **Maintainability**: Pure Lua implementation, easier to debug and maintain
5. **Scalability**: Can handle the real-time requirements of the casino game

The implementation should prioritize reliability, performance, and compatibility with the existing game logic architecture.