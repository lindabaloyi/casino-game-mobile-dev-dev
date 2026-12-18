/**
 * Multiplayer Hooks
 *
 * Client-side multiplayer responsibilities:
 * - Socket connection management
 * - Canonical multiplayer game state synchronisation
 * - Client readiness handshake
 * - Opponent drag state
 * - Room lifecycle
 */

export {
  useSocketConnection,
  type GameMode,
  type UseSocketConnectionOptions,
  type UseSocketConnectionResult,
} from './socket/useSocketConnection';

export {
  useGameStateSync,
  type Card,
  type GameState,
  type GameOverData,
  type UseGameStateSyncResult,
} from './game/useGameStateSync';

export {
  useOpponentDrag,
  type OpponentDragState,
  type UseOpponentDragResult,
} from './opponents/useOpponentDrag';

export {
  useRoom,
  type GameMode as RoomGameMode,
  type RoomState,
  type UseRoomResult,
} from './room/useRoom';

export { useGameReady } from './game/useGameReady';

export { useOpponentInfo } from './opponents/useOpponentInfo';

export { useLobby } from './lobby/useLobby';

export {
  getAvatarEmoji,
  getPingColor,
  getPingIcon,
} from './lobby/useLobbyHelpers';
