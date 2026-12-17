/**
 * Game Hooks
 *
 * Client-side game responsibilities:
 * - Game state and computed values
 * - Game actions and turn handling
 * - Player team and tournament state
 * - Table and capture presentation logic
 */

export {
  usePlayerTeam,
} from './usePlayerTeam';

export {
  useTournamentStatus,
} from './useTournamentStatus';

export {
  usePartyTeam,
  type UsePartyTeamReturn,
} from './usePartyTeam';
