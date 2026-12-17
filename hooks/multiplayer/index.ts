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
} from './useSocketConnection';

export {
  useGameStateSync,
  type Card,
  type GameState,
  type GameOverData,
  type UseGameStateSyncResult,
} from './useGameStateSync';

export {
  useOpponentDrag,
  type OpponentDragState,
  type UseOpponentDragResult,
} from './useOpponentDrag';

export {
  useRoom,
  type GameMode as RoomGameMode,
  type RoomState,
  type UseRoomResult,
} from './useRoom';

export {
  useGameReady,
} from './useGameReady';
export {
  useOpponentInfo,
} from './useOpponentInfo';

export {
  useLobby,
} from './useLobby';

export {
  getAvatarEmoji,
  getPingColor,
  getPingIcon,
} from './useLobbyHelpers';
