# Casino Card Game Implementation Documentation

## Overview

This document provides comprehensive documentation for the Casino card game implementation, including game state management, card deck mechanics, scoring systems, multiplayer coordination, and tournament flow.

## Table of Contents

1. [Game Rules and Mechanics](#game-rules-and-mechanics)
2. [Game State Management](#game-state-management)
3. [Card Deck and Dealing System](#card-deck-and-dealing-system)
4. [Scoring System](#scoring-system)
5. [Multiplayer Coordination](#multiplayer-coordination)
6. [Tournament System](#tournament-system)
7. [Love2D Implementation Guide](#love2d-implementation-guide)

## Game Rules and Mechanics

### Basic Game Structure

**Casino** is a traditional Italian trick-taking card game implemented for online multiplayer play. The game uses a standard 40-card deck (excluding 8s, 9s, and 10s of diamonds).

### Game Modes

1. **Two-hands**: 2 players, 2 rounds (tournament mode)
2. **Three-hands**: 3 players, 1 round, starts with initial trail card
3. **Four-hands**: 4 players, 1 round, free-for-all
4. **Party**: 4 players, 1 round, 2v2 teams with cooperation

### Core Gameplay

- **Players**: 2, 3, or 4 players
- **Cards per player**:
  - 2/4-player: 10 cards each + 4 table cards
  - 3-player: 7 cards each + 1 initial trail card
- **Objective**: Capture cards to score points through various actions

### Player Actions

1. **Trail**: Play a card face-up on the table (no immediate capture)
2. **Capture**: Take cards from the table using:
   - Matching rank (e.g., play 7♠ to capture 7♥)
   - Sum combinations (e.g., play 5♠ to capture 2♠ + 3♦)
3. **Build**: Create multi-card combinations on the table
4. **Steal**: Take an opponent's build
5. **Drop**: Move cards from hand to table for building

### Special Rules

- **Three-hands mode**: Starts with one card on table as initial trail
- **Party mode**: Teammates can extend each other's builds
- **Build extensions**: Cooperative building in team games

## Game State Management

### Game State Structure

The game state is a comprehensive object that tracks all aspects of the game:

```javascript
{
  // Core game components
  deck: Array,           // Remaining cards in deck
  players: Array,        // Player objects with hands, captures, scores
  tableCards: Array,     // Cards currently on the table
  currentPlayer: number, // Index of player whose turn it is

  // Round tracking
  round: number,         // Current round number
  roundPlayers: Object,  // Turn tracking per round
  turnCounter: number,   // Total turns played
  moveCount: number,     // Moves in current turn

  // Scoring
  scores: Array,         // Current scores for each player
  teamScores: Array,     // Team scores for party mode [teamA, teamB]

  // Game status
  gameOver: boolean,     // Whether game has ended
  playerCount: number,   // Number of players (2, 3, or 4)
  gameMode: string,      // 'two-hands', 'three-hands', 'four-hands', 'party'

  // Advanced features
  stackCounters: Object, // Build and temp stack counters
  teamCapturedBuilds: Object, // Team cooperation tracking
  shiyaRecalls: Object,  // Special recall mechanics
  pendingShiya: Object,  // Active recall offers

  // Tournament state (when applicable)
  tournamentMode: string,    // 'knockout' or null
  tournamentPhase: string,   // Current tournament phase
  tournamentRound: number,   // Tournament round counter
  playerStatuses: Object,    // Player elimination status
  tournamentScores: Object,  // Cumulative tournament scores
  eliminationOrder: Array,   // Order of elimination
  tournamentWinner: string,  // Final winner player ID
}
```

### Player Object Structure

```javascript
{
  id: string,        // Persistent player ID (e.g., 'player_0')
  index: number,     // Current array index (changes in tournaments)
  name: string,      // Display name
  hand: Array,       // Cards in player's hand
  captures: Array,   // Cards captured by player
  score: number,     // Current individual score
  team: string|null  // Team assignment ('A', 'B', or null)
}
```

### Card Object Structure

```javascript
{
  rank: string,  // 'A', '2'-'7', 'J', 'Q', 'K'
  suit: string,  // '♠', '♥', '♦', '♣'
  value: number  // Numeric value for comparison/sorting
}
```

### Game Initialization

The game state is initialized using the `initializeGame` function:

```javascript
const { initializeGame } = require('./shared/game/initialization');

/**
 * Create a fresh game state
 * @param {number} playerCount - Number of players (2, 3, or 4)
 * @param {boolean} isPartyMode - Whether to use teams (4-player only)
 * @returns {object} Complete game state object
 */
function initializeGame(playerCount = 2, isPartyMode = false) {
  const deck = createDeck();
  const players = [];
  const startingCards = getStartingCards(playerCount);

  // Deal cards to each player
  for (let i = 0; i < playerCount; i++) {
    players.push({
      id: `player_${i}`,  // PERSISTENT ID - never changes throughout tournament
      index: i,  // Current array index (changes after tournament transitions)
      name: `Player ${i + 1}`,
      hand: deck.splice(0, startingCards),
      captures: [],
      score: 0,
      // Only assign teams in party mode (4-player with 2v2)
      team: isPartyMode ? getTeamFromIndex(i) : null
    });
  }

  // Set up table cards
  let tableCards = [];
  if (playerCount === 3) {
    // Three-hands mode: one initial trail card
    const trailCard = deck.splice(0, 1)[0];
    tableCards = [trailCard];
  }

  // Create round players for turn tracking
  const roundPlayers = createRoundPlayers(playerCount);

  const state = {
    deck,
    players,
    tableCards,
    currentPlayer: 0,
    round: 1,
    scores: new Array(playerCount).fill(0),
    teamScores: [0, 0], // [Team A, Team B]
    turnCounter: 1,
    moveCount: 0,
    gameOver: false,
    playerCount,
    // Game mode to help client rendering
    gameMode: isPartyMode ? 'party' : (playerCount === 4 ? 'four-hands' : (playerCount === 3 ? 'three-hands' : 'two-hands')),
    stackCounters: { tempP1: 0, tempP2: 0, tempP3: 0, tempP4: 0, buildP1: 0, buildP2: 0, buildP3: 0, buildP4: 0 },
    // Turn tracking per round
    roundPlayers,
    // Track last capture for end-of-game cleanup
    lastCapturePlayer: null,
    // Track captured teammate builds for cooperative rebuild in party mode
    teamCapturedBuilds: {},
    // Shiya recalls - ephemeral recall offers for each player
    shiyaRecalls: {},
    // Pending shiya button - shows on action strip when teammate captures with matching card
    pendingShiya: null,
    // === TOURNAMENT STATE ===
    tournamentMode: null, // 'knockout' or null
    tournamentPhase: null, // 'QUALIFYING' | 'QUALIFICATION_REVIEW' | 'SEMI_FINAL' | 'FINAL_SHOWDOWN' | 'COMPLETED'
    tournamentRound: 0,
    // TOURNAMENT STATE NOW USES PLAYER IDs - NO MORE INDEX MAPPING ISSUES!
    playerStatuses: {}, // { [playerId]: 'ACTIVE' | 'ELIMINATED' | 'SPECTATOR' | 'WINNER' }
    tournamentScores: {}, // { [playerId]: cumulativeScore }
    eliminationOrder: [], // [playerId, playerId, ...]
    finalShowdownHandsPlayed: 0,
    tournamentWinner: null, // playerId of winner
    // Qualification Review Phase
    qualificationCountdown: 0, // seconds remaining in qualification review
    qualifiedPlayers: [], // [playerId1, playerId2] - players advancing to next phase
    qualificationScores: {}, // { [playerId]: { totalPoints, cardPoints, tenDiamondPoints, twoSpadePoints, acePoints, spadeBonus, cardCountBonus } }
  };

  return state;
}
```

## Card Deck and Dealing System

### Deck Composition

The game uses a 40-card deck with the following specifications:

```javascript
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
const DECK_SIZE = 40;
```

**Note**: Traditional Casino excludes 8s, 9s, and 10s of diamonds, but this implementation includes all 10 ranks for a standard 40-card deck.

### Deck Creation and Shuffling

```javascript
/**
 * Get numeric value for a card rank
 * @param {string} rank - Card rank (A, 2-10)
 * @returns {number} Numeric value
 */
function rankValue(rank) {
  if (rank === 'A') return 1;
  return parseInt(rank, 10);
}

/**
 * Create and shuffle a new deck
 * @returns {Array} Shuffled deck of card objects
 */
function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ suit, rank, value: rankValue(rank) });
    }
  }

  // Validate deck has exactly 40 unique cards
  const cardIds = deck.map(c => `${c.rank}${c.suit}`);
  const uniqueIds = new Set(cardIds);
  if (uniqueIds.size !== DECK_SIZE) {
    console.error(`[deck] ❌ Deck validation failed: expected ${DECK_SIZE} unique cards, got ${uniqueIds.size}`);
  } else {
    console.log(`[deck] ✅ Deck created with ${DECK_SIZE} unique cards`);
  }

  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
```

### Dealing Logic

The dealing process varies by game mode:

```javascript
/**
 * Determine starting cards based on player count
 * @param {number} playerCount - Number of players
 * @returns {number} Number of cards to deal per player
 */
function getStartingCards(playerCount) {
  return playerCount === 3 ? 13 : 10; // 3-player gets more cards due to math
}
```

**Standard dealing (2/4 players)**:
- Each player receives 10 cards
- 4 cards are placed face-up on the table
- Remaining 16 cards stay in deck

**Three-hands mode**:
- Each player receives 13 cards (39 total dealt)
- 1 card is placed face-up on table as initial trail
- Remaining 0 cards in deck

### Card Distribution Validation

```javascript
function validateCardDistribution(state) {
  const allCards = [];
  const errors = [];

  // Collect all cards from players, table, and deck
  state.players.forEach(player => {
    allCards.push(...player.hand, ...player.captures);
  });
  allCards.push(...state.tableCards, ...state.deck);

  // Check for exactly 40 unique cards
  const cardIds = allCards.map(c => `${c.rank}${c.suit}`);
  const uniqueIds = new Set(cardIds);

  if (uniqueIds.size !== 40) {
    errors.push(`Expected 40 unique cards, found ${uniqueIds.size}`);
  }

  // Check suit distribution
  const suitCounts = {};
  allCards.forEach(card => {
    suitCounts[card.suit] = (suitCounts[card.suit] || 0) + 1;
  });

  ['♠', '♥', '♦', '♣'].forEach(suit => {
    if (suitCounts[suit] !== 10) {
      errors.push(`Expected 10 ${suit} cards, found ${suitCounts[suit] || 0}`);
    }
  });

  return {
    valid: errors.length === 0,
    errors
  };
}
```

## Scoring System

### Card Point Values

Individual cards have the following point values:

```javascript
function calculateCardPoints(card) {
  // 10 Diamond = 2 points
  if (card.rank === "10" && card.suit === "♦") {
    return 2;
  }

  // 2 Spade = 1 point
  if (card.rank === "2" && card.suit === "♠") {
    return 1;
  }

  // Each Ace = 1 point
  if (card.rank === "A") {
    return 1;
  }

  return 0;
}
```

### Bonus Scoring

**Individual bonuses** (not applicable to 3-player mode):
- **Spade bonus**: +2 points for capturing ≥6 spades
- **Card count bonus**: +1 point for ≥20 cards, +2 points for ≥21 cards

**Team bonuses** (4-player party mode):
- Same bonuses applied to combined team captures

### Scoring Calculation

```javascript
function calculatePlayerScore(capturedCards, gameType = 'standard') {
  if (!capturedCards || !Array.isArray(capturedCards)) {
    return 0;
  }

  const isThreeHands = gameType === 'three-hands';

  let score = 0;

  // 1. Individual card points
  score += capturedCards.reduce((sum, card) => {
    if (!card || typeof card !== "object") return sum;
    return sum + calculateCardPoints(card);
  }, 0);

  // 2. Count spades and total cards for bonuses
  const spadeCount = capturedCards.filter(
    (card) => card && card.suit === "♠",
  ).length;

  const totalCards = capturedCards.length;

  // 3. Spades bonus: NOT included for three-hands mode
  if (!isThreeHands && spadeCount >= 6) {
    score += 2;
  }

  // 4. Card count bonuses: NOT included for three-hands mode
  if (!isThreeHands) {
    if (totalCards >= 21) {
      score += 2;
    } else if (totalCards === 20) {
      score += 1;
    }
  }

  return score;
}
```

### Team Scoring (Party Mode)

```javascript
function calculateTeamScores(players) {
  if (!players || !Array.isArray(players)) {
    return [0, 0];
  }

  let teamAScore = 0;
  let teamBScore = 0;

  for (const player of players) {
    if (!player || !player.captures) continue;

    const playerScore = calculatePlayerScore(player.captures);
    const team = player.team || (player.id < 2 ? 'A' : 'B');

    if (team === 'A') {
      teamAScore += playerScore;
    } else {
      teamBScore += playerScore;
    }
  }

  // Team bonuses - in 2v2, both teammates' bonuses count
  const teamACards = players
    .filter(p => (p.team || (p.id < 2 ? 'A' : 'B')) === 'A')
    .reduce((sum, p) => sum + (p.captures?.length || 0), 0);
  const teamBCards = players
    .filter(p => (p.team || (p.id < 2 ? 'A' : 'B')) === 'B')
    .reduce((sum, p) => sum + (p.captures?.length || 0), 0);

  if (teamACards >= 20) {
    teamAScore += 1;
  }
  if (teamBCards >= 20) {
    teamBScore += 1;
  }

  return [teamAScore, teamBScore];
}
```

### Tie-Breaking Rules

For tournament qualification, ties are broken using this priority order:

1. **Higher score** wins
2. **More captured spades**
3. **More captured cards**
4. **Deterministic hash** of card IDs (final tie-breaker)

```javascript
/**
 * Rank players by score with tie-breakers
 * Tie-breaker order: 1) score, 2) spades, 3) card count, 4) deterministic hash
 */
function rankPlayers(playerIds, scores, breakdowns) {
  if (!scores || scores.length === 0) return [];

  const ranked = scores.map((score, index) => {
    const breakdown = breakdowns?.[index] || {};
    const spades = breakdown.spadeCount || 0;
    const cards = breakdown.totalCards || 0;

    // Create card ID string for deterministic hash
    const cardIds = (breakdown.cards || [])
      .map(c => `${c.rank}${c.suit}`)
      .sort()
      .join(',');

    return {
      index,
      score,
      spades,
      cards,
      hash: deterministicHash(cardIds)
    };
  });

  // Sort by: higher score -> more spades -> more cards -> hash
  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.spades !== a.spades) return b.spades - a.spades;
    if (b.cards !== a.cards) return b.cards - a.cards;
    return a.hash - b.hash;
  });

  return ranked.map(r => r.index);
}

/**
 * Generate a deterministic hash from a string
 */
function deterministicHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return hash >>> 0;
}
```

### Winner Determination

```javascript
function determineWinner(scores, playerCount = 2, teamScores = null) {
  // For 4-player mode, determine team winner
  if (playerCount === 4 && teamScores && teamScores.length === 2) {
    const [teamAScore, teamBScore] = teamScores;
    if (teamAScore > teamBScore) return 'A';
    else if (teamBScore > teamAScore) return 'B';
    else return null; // Tie
  }

  // 2-player or 3-player mode
  if (!scores || scores.length < 2) return null;

  const [p0Score, p1Score] = scores;

  // 3-player mode: find highest score
  if (playerCount === 3 && scores.length === 3) {
    const p2Score = scores[2];
    const maxScore = Math.max(p0Score, p1Score, p2Score);
    const winners = scores.reduce((acc, score, idx) => {
      if (score === maxScore) acc.push(idx);
      return acc;
    }, []);

    if (winners.length === 1) return winners[0];
    else return null; // Tie between 2 or 3 players
  }

  // 2-player mode
  if (p0Score > p1Score) return 0;
  else if (p1Score > p0Score) return 1;
  else return null; // Tie game
}
```

## Multiplayer Coordination

### Server Architecture

The multiplayer system uses Socket.IO for real-time communication:

```javascript
class GameCoordinatorService {
  constructor(gameManager, actionRouter, unifiedMatchmaking, broadcaster, io) {
    this.gameManager = gameManager;
    this.actionRouter = actionRouter;
    this.unifiedMatchmaking = unifiedMatchmaking;
    this.broadcaster = broadcaster;
    this.io = io;

    this.persistence = new GamePersistenceService();
    this.tournamentCoordinator = new TournamentCoordinator(gameManager, unifiedMatchmaking, broadcaster, io);
  }
}
```

### Action Handling

All game actions are validated server-side and broadcast to all players:

```javascript
handleGameAction(socket, data) {
  if (!data?.type) {
    this.broadcaster.sendError(socket, 'Invalid action: missing type');
    return;
  }

  const ctx = this._resolvePlayer(socket);
  if (!ctx) return;

  const { gameId, playerIndex, isPartyGame } = ctx;

  try {
    const newState = this.actionRouter.executeAction(gameId, playerIndex, data);

    if (!newState || !newState.players) {
      throw new Error('Action returned invalid state');
    }

    // Check for round end conditions
    let roundCheck = RoundValidator.shouldEndRound(newState);

    if (roundCheck.ended) {
      this._handleRoundEnd(gameId, newState, isPartyGame, data, roundCheck);
    } else {
      this.broadcaster.broadcastGameUpdate(gameId, newState, this.unifiedMatchmaking);
    }
  } catch (err) {
    console.error(`[Coordinator] game-action failed: ${err.message}`);
    this.broadcaster.sendError(socket, err.message);
  }
}
```

### Round End Detection

Rounds end when all players have empty hands and completed their turns:

```javascript
// Check if all players have played all their cards
if (allPlayersTurnEnded(newState)) {
  const playerCount = newState.playerCount || 2;
  let allHandsEmpty = true;
  for (let i = 0; i < playerCount; i++) {
    if (newState.players[i]?.hand?.length > 0) {
      allHandsEmpty = false;
      break;
    }
  }

  if (!allHandsEmpty) {
    resetTurnFlags(newState);
    const nextPlayer = newState.currentPlayer;
    startPlayerTurn(newState, nextPlayer);
  }
}
```

### Drag Synchronization

Real-time card dragging is synchronized across all players:

```javascript
handleDragStart(socket, data) {
  const ctx = this._resolvePlayer(socket);
  if (!ctx) return;
  const { gameId, playerIndex } = ctx;

  this.broadcaster.broadcastToOthers(gameId, socket.id, 'opponent-drag-start', {
    playerIndex,
    card: data.card,
    cardId: data.cardId,
    source: data.source,
    position: data.position,
    timestamp: Date.now(),
  }, this.unifiedMatchmaking);
}
```

### Game Over Handling

```javascript
_handleGameOver(gameId, finalState, isPartyGame, forceFinalize) {
  const finalizedState = forceFinalize ? finalizeGame(finalState) : finalState;

  scoring.updateScores(finalizedState);

  // Calculate detailed score breakdowns
  const scoreBreakdowns = [];
  for (let i = 0; i < finalizedState.playerCount; i++) {
    const captures = finalizedState.players[i]?.captures || [];
    scoreBreakdowns.push(scoring.getScoreBreakdown(captures, gameType));
  }

  // Determine winner and broadcast results
  const winner = RoundValidator.determineRoundWinner(finalizedState);
  const finalScores = finalizedState.scores || [0, 0];

  this.broadcaster.broadcastToGame(gameId, 'game-over', {
    winner,
    finalScores,
    capturedCards: players.map(p => p.captures?.length || 0),
    tableCardsRemaining: finalizedState.tableCards?.length || 0,
    deckRemaining: finalizedState.deck?.length || 0,
    scoreBreakdowns,
    isPartyMode,
    // Tournament data if applicable
    ...(finalizedState.tournamentMode && {
      tournamentPhase: finalizedState.tournamentPhase,
      tournamentHand: finalizedState.tournamentHand,
      totalHands: finalizedState.totalHands,
    }),
  }, this.unifiedMatchmaking);

  // Save game to database
  this.persistence.saveGame(gameId, finalizedState, isPartyGame);
}
```

## Tournament System

### Tournament Structure

Tournaments use a knockout elimination format:

1. **QUALIFYING** (4 hands): 4 players → 3 advance
2. **SEMI_FINAL** (3 hands): 3 players → 2 advance
3. **FINAL** (2 hands): 2 players → 1 winner

### Tournament State Management

```javascript
// Tournament state in game state object
{
  tournamentMode: 'knockout', // 'knockout' or null
  tournamentPhase: 'QUALIFYING', // Current phase
  tournamentRound: 0, // Tournament round counter
  playerStatuses: {}, // { [playerId]: 'ACTIVE' | 'ELIMINATED' | 'SPECTATOR' | 'WINNER' }
  tournamentScores: {}, // { [playerId]: cumulativeScore }
  eliminationOrder: [], // [playerId, playerId, ...]
  tournamentWinner: null, // playerId of winner
  qualifiedPlayers: [], // Players advancing to next phase
}
```

### Tournament Coordinator

```javascript
class TournamentCoordinator {
  constructor(gameManager, matchmaking, broadcaster, io) {
    this.gameManager = gameManager;
    this.matchmaking = matchmaking;
    this.broadcaster = broadcaster;
    this.io = io;
    this.activeTournaments = new Map();
  }

  /**
   * Handle round end for tournament games
   */
  handleRoundEnd(gameState, gameId, lastAction) {
    console.log(`[Tournament] Handling round end for game ${gameId}`);

    // Update cumulative scores
    this._accumulateScores(gameState);

    // Check for tournament phase transitions
    const phaseResult = this._checkPhaseTransition(gameState);

    if (phaseResult.shouldTransition) {
      return this._handlePhaseTransition(gameState, phaseResult.newPhase);
    }

    // Continue with next hand in current phase
    return this._prepareNextHand(gameState);
  }
}
```

### Score Accumulation

Tournament scores accumulate across hands within each phase:

```javascript
_accumulateScores(gameState) {
  const players = gameState.players || [];
  const currentScores = gameState.scores || [];

  players.forEach((player, index) => {
    const playerId = player.id;
    const currentScore = currentScores[index] || 0;

    // Add to cumulative tournament score
    if (!this.tournamentScores[playerId]) {
      this.tournamentScores[playerId] = 0;
    }
    this.tournamentScores[playerId] += currentScore;

    // Update player statuses
    if (!this.playerStatuses[playerId]) {
      this.playerStatuses[playerId] = 'ACTIVE';
    }
  });
}
```

### Phase Transitions

After each hand, the lowest scorer is eliminated:

```javascript
_checkPhaseTransition(gameState) {
  const activePlayers = Object.entries(this.playerStatuses)
    .filter(([_, status]) => status === 'ACTIVE')
    .map(([playerId, _]) => playerId);

  if (activePlayers.length <= 2) {
    // Move to final phase
    return {
      shouldTransition: true,
      newPhase: 'FINAL',
      remainingPlayers: activePlayers
    };
  }

  // Eliminate lowest scorer
  const rankings = scoring.getRankings(gameState);
  const lowestScorerId = gameState.players[rankings[rankings.length - 1]]?.id;

  if (lowestScorerId) {
    this.playerStatuses[lowestScorerId] = 'ELIMINATED';
    this.eliminationOrder.push(lowestScorerId);
  }

  return { shouldTransition: false };
}
```

## Love2D Implementation Guide

### Game State Initialization in Love2D

To port this game to Love2D (Lua), you'll need to translate the JavaScript game state management to Lua. Here's a basic structure:

```lua
-- Card class
Card = {}
Card.__index = Card

function Card:new(rank, suit)
    local self = setmetatable({}, Card)
    self.rank = rank
    self.suit = suit
    self.value = self:getValue()
    return self
end

function Card:getValue()
    if self.rank == "A" then
        return 1
    else
        return tonumber(self.rank) or 10  -- Handle J, Q, K as 10
    end
end

-- Deck creation
function createDeck()
    local suits = {"♠", "♥", "♦", "♣"}
    local ranks = {"A", "2", "3", "4", "5", "6", "7", "8", "9", "10"}
    local deck = {}

    for _, suit in ipairs(suits) do
        for _, rank in ipairs(ranks) do
            table.insert(deck, Card:new(rank, suit))
        end
    end

    -- Fisher-Yates shuffle
    for i = #deck, 2, -1 do
        local j = math.random(i)
        deck[i], deck[j] = deck[j], deck[i]
    end

    return deck
end

-- Player class
Player = {}
Player.__index = Player

function Player:new(id, name)
    local self = setmetatable({}, Player)
    self.id = id
    self.name = name
    self.hand = {}
    self.captures = {}
    self.score = 0
    return self
end

-- Game state
GameState = {}
GameState.__index = GameState

function GameState:new(playerCount, isPartyMode)
    local self = setmetatable({}, GameState)
    self.deck = createDeck()
    self.players = {}
    self.tableCards = {}
    self.currentPlayer = 0
    self.round = 1
    self.gameOver = false
    self.playerCount = playerCount

    -- Deal cards
    local startingCards = playerCount == 3 and 13 or 10
    for i = 0, playerCount - 1 do
        local player = Player:new("player_" .. i, "Player " .. (i + 1))
        for j = 1, startingCards do
            table.insert(player.hand, table.remove(self.deck, 1))
        end
        table.insert(self.players, player)
    end

    -- Set up table cards
    if playerCount == 3 then
        -- Three-hands mode: one initial trail card
        table.insert(self.tableCards, table.remove(self.deck, 1))
    else
        -- Standard mode: four table cards
        for i = 1, 4 do
            table.insert(self.tableCards, table.remove(self.deck, 1))
        end
    end

    return self
end

-- Scoring functions
function calculateCardPoints(card)
    if card.rank == "10" and card.suit == "♦" then
        return 2
    elseif card.rank == "2" and card.suit == "♠" then
        return 1
    elseif card.rank == "A" then
        return 1
    else
        return 0
    end
end

function calculatePlayerScore(capturedCards)
    local score = 0
    local spadeCount = 0
    local totalCards = #capturedCards

    -- Calculate individual card points
    for _, card in ipairs(capturedCards) do
        score = score + calculateCardPoints(card)
        if card.suit == "♠" then
            spadeCount = spadeCount + 1
        end
    end

    -- Add bonuses
    if spadeCount >= 6 then
        score = score + 2
    end

    if totalCards >= 21 then
        score = score + 2
    elseif totalCards == 20 then
        score = score + 1
    end

    return score
end

-- Usage example
function love.load()
    math.randomseed(os.time())
    gameState = GameState:new(2, false)  -- 2-player game, no party mode
end

function love.draw()
    -- Draw game state
    love.graphics.print("Current Player: " .. gameState.currentPlayer, 10, 10)
    love.graphics.print("Round: " .. gameState.round, 10, 30)

    -- Draw table cards
    for i, card in ipairs(gameState.tableCards) do
        love.graphics.print(card.rank .. card.suit, 10, 50 + i * 20)
    end

    -- Draw players
    for i, player in ipairs(gameState.players) do
        local y = 100 + (i - 1) * 60
        love.graphics.print(player.name .. " - Score: " .. player.score, 10, y)
        love.graphics.print("Hand: " .. #player.hand .. " cards", 10, y + 20)
        love.graphics.print("Captures: " .. #player.captures .. " cards", 10, y + 40)
    end
end
```

### Key Differences for Love2D Port

1. **Object-Oriented Lua**: Use metatables instead of JavaScript prototypes
2. **Table-based data structures**: Lua tables replace JavaScript arrays/objects
3. **1-based indexing**: Lua tables start at index 1, not 0
4. **No JSON**: Use Lua table serialization for save/load
5. **Love2D callbacks**: Structure game loop around `love.load`, `love.update`, `love.draw`
6. **No Socket.IO**: Implement networking using Love2D's socket libraries or a custom solution

### Network Synchronization (Love2D)

For multiplayer in Love2D, you'll need to implement a client-server architecture:

```lua
-- Client-side networking (requires socket library)
local socket = require("socket")
local udp = socket.udp()

function connectToServer(host, port)
    udp:setpeername(host, port)
    udp:settimeout(0)
end

function sendGameAction(action)
    local data = {
        type = "game_action",
        playerId = myPlayerId,
        action = action
    }
    udp:send(json.encode(data))
end

function receiveGameState()
    local data = udp:receive()
    if data then
        local state = json.decode(data)
        updateLocalGameState(state)
    end
end

function love.update(dt)
    receiveGameState()
    -- Game logic here
end
```

This provides a foundation for porting the JavaScript implementation to Love2D while maintaining the core game mechanics and state management structure.</content>
<parameter name="filePath">CASINO_GAME_DOCUMENTATION.md