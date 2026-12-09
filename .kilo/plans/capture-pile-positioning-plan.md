# Capture Pile Positioning Sync Fix Plan

## Issue Summary
Capture pile positions are not synchronized across players in 3+ player mode. Currently:
- The active player's pile always appears on the right side of the screen
- This works for 2-player mode but breaks 3+ player mode
- Opponents' drag operations don't sync properly because pile positions aren't deterministic per player index

## Root Cause
The `CapturePile` component and `useDrag` hook use `measureInWindow()` to calculate absolute screen positions, which:
1. Varies across devices/orientations
2. Always places the active player's pile on the right side
3. Doesn't account for player index positioning in 3+ player modes

## Affected Files
- `components/table/CapturedCardsView.tsx` - Renders capture piles per player
- `components/table/CapturePile.tsx` - Individual capture pile component
- `hooks/useDrag.ts` - Manages capture pile position registry
- `components/game/GameBoard.tsx` - Passes props to CapturedCardsView

## Design Decisions

### 1. Deterministic Position Calculation
Replace `measureInWindow()` with calculated positions based on:
- `playerIndex` (0-3)
- `playerCount` (2, 3, or 4)
- `gameMode` ('two-hands', 'three-hands', 'party', 'four-hands')

**Position map per playerIndex:**
- Player 0: Top-right quadrant
- Player 1: Top-left quadrant  
- Player 2: Bottom-left quadrant
- Player 3: Bottom-right quadrant

### 2. Side Assignment Logic
Update `CapturedCardsView` to assign piles to left/right sides based on playerIndex and mode:

**3-player mode:**
- Left side: Both opponents (player indices 1 and 2, excluding current player)
- Right side: Current player

**4-player party mode:**
- Left side: Opponent + teammate
- Right side: Player + other opponent

**4-player four-hands mode:**
- Left side: Two opponents
- Right side: Player + opponent

### 3. Drag Sync Improvement
When an opponent drags a card:
- The ghost card position should reference the opponent's deterministic pile position
- Use `playerIndex` to look up the correct pile bounds from the drag registry
- This ensures cards appear to come from the correct position regardless of player count

### 4. Backward Compatibility
- 2-player mode should continue working as before (player on right, opponent on left)
- The new positioning is additive - it enhances 3+ player without breaking 2-player

## Validation Plan
1. Run existing tests to ensure 2-player mode still works
2. Verify 3-player mode has correct pile positions (both opponents on left, player on right)
3. Verify 4-player party mode has correct pile positions
4. Verify drag operations show correct card origin positions
5. Check that capture pile positions are deterministic across device resizes

## Open Questions
- Should the position calculation use fixed percentages of table dimensions, or absolute pixel values?
- How should the system handle landscape vs portrait orientations?
- Do we need to persist position preferences per user, or is deterministic calculation sufficient?