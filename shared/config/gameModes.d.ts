/**
 * TypeScript declarations for shared/config/gameModes.js
 */

export interface GameMode {
  id: GameModeId;
  key: GameModeKey;
  title: string;
  subtitle: string;
  description: string;
  expectedPlayers: number;
  icon: string;
  players: string;
}

export type GameModeId =
  | 'two-hands'
  | 'three-hands'
  | 'four-hands'
  | 'party'
  | 'tournament';

export type GameModeKey =
  | 'twoHands'
  | 'threeHands'
  | 'fourHands'
  | 'party'
  | 'tournament';

export const GAME_MODES: GameMode[];

export function getModeById(id: string): GameMode | undefined;
export function getModeByKey(key: string): GameMode | undefined;
export function getKeyFromId(id: string): GameModeKey | undefined;
export function getIdFromKey(key: string): GameModeId | undefined;

export const GAME_MODE_IDS: GameModeId[];
export const GAME_MODE_KEYS: GameModeKey[];

export const MODE_ID_TO_KEY: Record<GameModeId, GameModeKey>;
export const MODE_KEY_TO_ID: Record<GameModeKey, GameModeId>;

