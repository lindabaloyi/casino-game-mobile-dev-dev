/**
 * Player Hooks
 *
 * Profile, statistics, social features, and player search.
 */

export {
  usePlayerProfile,
  AVATAR_OPTIONS,
  type AvatarId,
} from './profile/usePlayerProfile';

export {
  useServerProfile,
} from './profile/useServerProfile';

export {
  usePlayerStats,
  type ModeStats,
} from './stats/usePlayerStats';

export {
  useLeaderboard,
  type LeaderboardEntry,
  type LeaderboardResponse,
  type UseLeaderboardResult,
  type GameMode as LeaderboardGameMode,
} from './stats/useLeaderboard';

export {
  type GameMode,
} from './stats/useLeaderboard';

export {
  useFriends,
  type Friend,
  type FriendRequest,
} from './social/useFriends';

export {
  useUserSearch,
  type SearchResult,
} from './search/useUserSearch';
