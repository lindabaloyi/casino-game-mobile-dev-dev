// shared/game/multiplayer.types.ts
// Canonical multiplayer state contract.

import type { Card, Player, TableItem } from './types';

export interface MultiplayerBuildStack {
  owner: number;
  value: number;
  cards: Card[];
  cardsMap: Record<string, Card>;
  name: string;
  buildType: 'solo' | 'extendable';
  stackType: 'build';
  stackId?: string;
  shiyaActive?: boolean;
}

export type MultiplayerPlayer = Omit<Player, 'id' | 'buildStacks'> & {
  id: string | number;
  index?: number;
  buildStacks?: MultiplayerBuildStack[];
};

export interface QualificationScore {
  totalPoints: number;
  cardPoints: number;
  tenDiamondPoints: number;
  twoSpadePoints: number;
  acePoints: number;
  spadeBonus: number;
  cardCountBonus: number;
  rank?: number;
}

export interface ShiyaRecall {
  stackId: string;
  value: number;
  base?: number;
  need?: number;
  buildType?: 'sum' | 'diff';
  capturedBy: number;
  originalOwner: number;
  buildCards: Card[];
  captureCards: Card[];
  expiresAt: number;
}

export type MultiplayerGameMode =
  | 'two-hands'
  | 'three-hands'
  | 'four-hands'
  | 'party'
  | 'tournament';

export interface PendingChoice {
  card: Card;
  buildValue?: number;
  buildCards?: Card[];
  extendedTarget?: number;
  stackId: string;
  showStealOnly?: boolean;
  playerIndex: number;
  buildOwner: number;
}

export interface MultiplayerGameState {
  gameId?: number;
  deck: Card[];
  gameMode?: MultiplayerGameMode;
  players: MultiplayerPlayer[];
  table: TableItem[];
  tableCards: TableItem[];
  currentPlayer: number;
  round: number;
  scores: number[];
  teamScores: [number, number];
  playerCount: number;
  turnCounter: number;
  moveCount: number;
  gameOver: boolean;

  roundEndReason?: 'cards_depleted' | 'max_moves' | 'all_cards_played' | 'all_players_acted';

  roundPlayers?: Record<number, {
    playerId: number;
    turnStarted: boolean;
    turnEnded: boolean;
    actionTriggered: boolean;
    actionCompleted: boolean;
  }>;

  teamCapturedBuilds?: {
    [playerIndex: number]: {
      value: number;
      originalOwner: number;
      capturedBy: number;
      stackId: string;
      cards: Card[];
    }[];
  };

  shiyaRecalls?: {
    [playerIndex: number]: {
      [stackId: string]: ShiyaRecall;
    };
  };

  pendingShiya?: {
    playerIndex: number;
    recallId: string;
    expiresAt: number;
  } | null;

  pendingChoice?: PendingChoice | null;

  qualificationCountdown?: number;

  stackCounters?: Record<string, number>;
  lastCapturePlayer?: number;

  tournamentMode?: 'knockout' | null;
  tournamentPhase?: 'QUALIFYING' | 'QUALIFICATION_REVIEW' | 'SEMI_FINAL' | 'FINAL' | 'FINAL_SHOWDOWN' | 'COMPLETED' | null;
  tournamentRound?: number;
  playerStatuses?: {
    [playerId: string]: 'ACTIVE' | 'ELIMINATED' | 'SPECTATOR' | 'WINNER';
  };
  tournamentScores?: { [playerId: string]: number };
  eliminationOrder?: string[];
  finalShowdownHandsPlayed?: number;
  finalShowdownScores?: { [playerId: string]: number };
  qualifiedPlayers?: string[];
  qualificationScores?: { [playerId: string]: QualificationScore };
}

export interface MultiplayerStatePayload {
  gameState: MultiplayerGameState;
  playerNumber?: number | null;
}

export interface GameOverData {
  gameId?: number | string;
  winner: number;
  finalScores: number[];
  capturedCards?: number[];
  tableCardsRemaining?: number;
  deckRemaining?: number;
  isPartyMode?: boolean;
  isTournamentMode?: boolean;
  playerStatuses?: {
    [playerId: string]: 'ACTIVE' | 'ELIMINATED' | 'SPECTATOR' | 'WINNER';
  };
  qualifiedPlayers?: string[];
  tournamentPhase?: 'QUALIFYING' | 'SEMI_FINAL' | 'FINAL' | 'FINAL_SHOWDOWN' | 'COMPLETED';
  qualificationScores?: {
    [playerId: string]: QualificationScore;
  };
  nextGameId?: number;
  nextPhase?: string;
  transitionType?: 'auto' | 'manual';
  countdownSeconds?: number;
  eliminatedPlayers?: string[];
  rankings?: string[];
  tieBreakReason?: string;
  previousWinner?: string;

  scoreBreakdowns?: {
    totalCards: number;
    spadeCount: number;
    cardPoints: number;
    spadeBonus: number;
    cardCountBonus: number;
    totalScore: number;
    cards: {
      rank: string;
      suit: string;
      value: number;
      display: string;
      points: number;
    }[];
    tenDiamondCount: number;
    tenDiamondPoints: number;
    twoSpadeCount: number;
    twoSpadePoints: number;
    aceCount: number;
    acePoints: number;
  }[];

  teamScoreBreakdowns?: {
    teamA: MultiplayerTeamScoreBreakdown;
    teamB: MultiplayerTeamScoreBreakdown;
  };
}

export interface MultiplayerTeamScoreBreakdown {
  totalCards: number;
  spadeCount: number;
  cardPoints: number;
  spadeBonus: number;
  cardCountBonus: number;
  totalScore: number;
  tenDiamondCount: number;
  tenDiamondPoints: number;
  twoSpadeCount: number;
  twoSpadePoints: number;
  aceCount: number;
  acePoints: number;
  players: {
    playerIndex: number;
    totalCards: number;
    spadeCount: number;
    cardPoints: number;
    spadeBonus: number;
    cardCountBonus: number;
    totalScore: number;
  }[];
}

