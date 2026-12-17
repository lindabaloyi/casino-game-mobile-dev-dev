// shared/game/types.ts
// Canonical game domain types - single source of truth for both client and server
//
// Game domain types do NOT belong inside React hooks.
// Components do NOT maintain independent definitions of domain types.
// Hooks consume canonical shared types from this file.
// Server and client use the same domain definitions.
// Presentation-only types remain separate from game domain types.

// Guidelines:
// - Preserve existing properties and optional fields (do not invent new ones).
// - Do NOT change game rules or runtime behaviour.
// - Avoid circular imports.
// - Keep client-only UI properties separate if they do not belong in the shared domain model.
// - Reuse existing team types rather than duplicating them.

// ── Team types ──────────────────────────────────────────────────────────────
export type { TeamId } from './team';
export { areTeammates, getTeamFromIndex, getTeammateIndex, isSoloPlay } from './team';
export { isPartyGame, isThreeHandsGame } from './team';
export { PARTY_TURN_SEQUENCE, THREE_HANDS_TURN_SEQUENCE } from './team';

// ── Card ─────────────────────────────────────────────────────────────────────
export interface Card {
  rank: string;
  suit: string;
  value: number;
  id?: string;
  source?: 'hand' | 'table' | 'captured';
  originalIndex?: number;
  originalOwner?: number;
}

// ── Player ───────────────────────────────────────────────────────────────────
export interface Player {
  id: number;
  name: string;
  hand: Card[];
  captures: Card[];
  score: number;
  team?: 'A' | 'B';
  buildStacks?: Card[];
  userId?: string;
}

// ── TempStack ────────────────────────────────────────────────────────────────
export interface TempStack {
  type: 'temp_stack';
  stackId: string;
  cards: Card[];
  owner: number;
  value: number;
  base: number;
  need: number;
  buildType?: 'sum' | 'diff';
  baseFixed?: boolean;
  pendingExtension?: PendingExtension | null;
}

// ── BuildStack ───────────────────────────────────────────────────────────────
export interface BuildStack {
  type: 'build_stack';
  stackId: string;
  cards: Card[];
  owner: number;
  value: number;
  need?: number;
  hasBase: boolean;
  pendingExtension?: PendingExtension | null;
  pendingCapture?: PendingCapture;
  shiyaActive?: boolean;
  shiyaPlayer?: number;
  previousOwner?: number;
}

// ── AnyStack ────────────────────────────────────────────────────────────────
export type AnyStack = TempStack | BuildStack;

// ── TableItem ────────────────────────────────────────────────────────────────
export type TableItem = Card | TempStack | BuildStack;

// ── PendingExtension ────────────────────────────────────────────────────────
export interface PendingExtension {
  cards?: { card: Card; source: string }[];
  looseCard?: Card;
  usedHandCard?: boolean;
}

// ── PendingCapture ──────────────────────────────────────────────────────────
export interface PendingCapture {
  cards: { card: Card; source: string }[];
}

// ── Utility type guards ────────────────────────────────────────────────────
export function isTempStack(item: TableItem): item is TempStack {
  return 'type' in item && item.type === 'temp_stack';
}

export function isBuildStack(item: TableItem): item is BuildStack {
  return 'type' in item && item.type === 'build_stack';
}

export function isAnyStack(item: TableItem): item is TempStack | BuildStack {
  return isTempStack(item) || isBuildStack(item);
}

export function isLooseCard(item: TableItem): item is Card {
  return !isAnyStack(item);
}
// ── Card utilities ──────────────────────────────────────────────────────────
export function isRedSuit(suit: string): boolean {
  return suit.toLowerCase() === 'hearts' || suit.toLowerCase() === 'diamonds';
}
