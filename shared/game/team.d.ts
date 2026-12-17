/**
 * TypeScript declarations for the shared JavaScript team implementation.
 */

export type TeamId = 'A' | 'B';

export const PARTY_TURN_SEQUENCE: readonly number[];
export const THREE_HANDS_TURN_SEQUENCE: readonly number[];

export function isPartyGame(
  playerCountOrState: number | {
    gameMode?: string;
    isPartyMode?: boolean;
  } | null | undefined
): boolean;

export function isThreeHandsGame(playerCount: number): boolean;
export function getPartyTurnSequence(): readonly number[];
export function getThreeHandsTurnSequence(): readonly number[];
export function getPositionInSequence(playerIndex: number): number;
export function isFirstInSequence(playerIndex: number): boolean;
export function getTeamFromIndex(playerIndex: number): TeamId;
export function isSoloPlay(playerCount: number): boolean;
export function getTeammateIndex(
  playerIndex: number,
  playerCount?: number
): number | null;
export function getPlayerPositionLabel(playerIndex: number): 'P1' | 'P2';
export function getPlayerTag(playerIndex: number): string;
export function areTeammates(player1: number, player2: number): boolean;
