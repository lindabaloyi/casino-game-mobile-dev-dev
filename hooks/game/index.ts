/**
 * Game hooks public API.
 */

// Actions
export * from './actions/useActionHandlers';
export * from './actions/useGameActions';

// Interactions
export * from './interactions/useDragHandlers';
export * from './interactions/useAutoCaptureDetection';

// State
export * from './state/useLocalGame';
export { useOptimisticGameState } from './state/useOptimisticGameState';
export * from './state/useGameRound';
export * from './state/useGameComputed';

// CPU
export * from './cpu/useCpuEngine';

// Teams
export * from './teams/usePartyTeam';
export * from './teams/usePlayerTeam';

// View and layout
export * from './view-model/useGameBoardViewModel';
export * from './layout/useTableBounds';

// Tournament and timers
export * from './tournament/useTournamentStatus';
export * from './timers/useTurnTimer';

// UI
export * from './ui/useModalManager';
