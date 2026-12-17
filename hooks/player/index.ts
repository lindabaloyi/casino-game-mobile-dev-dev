/**
 * Player Hooks
 *
 * Client-side player responsibilities:
 * - Local player profile and avatar management
 * - Player statistics
 * - Server profile synchronisation
 * - Player search
 * - Friends and friend requests
 */

export {
  usePlayerProfile,
  AVATAR_OPTIONS,
  type AvatarId,
} from './usePlayerProfile';

export {
  usePlayerStats,
  type ModeStats,
} from './usePlayerStats';

export {
  useServerProfile,
} from './useServerProfile';

export {
  useUserSearch,
  type SearchResult,
} from './useUserSearch';

export {
  useFriends,
  type Friend,
  type FriendRequest,
} from './useFriends';

export {
  useLeaderboard,
  type LeaderboardEntry,
  type LeaderboardResponse,
  type UseLeaderboardResult,
  type GameMode as LeaderboardGameMode,
} from './useLeaderboard';

export {
  type GameMode,
} from './useLeaderboard';
