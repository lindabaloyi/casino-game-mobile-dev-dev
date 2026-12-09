# Game End and Cards Disappearing Fix Plan

## Issue
Cards "disappearing" in 3-player mode - table cards not being awarded to any player when the game ends.

## Root Cause
In `multiplayer/server/services/GameCoordinatorService.js:291-294`, the `_handleGameOver` function conditionally called `finalizeGame()`:

```javascript
const finalizedState = forceFinalize ? finalizeGame(finalState) : finalState;
```

When `forceFinalize = false` (normal game end flow), `finalizeGame()` was **never called**. This meant:
- Table cards (loose cards + build stacks) were never transferred to any player's `captures` array
- In 3-player mode, cards would "disappear" from the table

## Fix Applied
Changed line 291-294 to always call `finalizeGame()`:

```javascript
const finalizedState = finalizeGame(finalState);
```

The `finalizeGame()` function (in `shared/game/gameEnd.js`) has built-in validation:
- Checks `deckEmpty && allHandsEmpty` 
- If conditions not met, logs a warning and returns the state unchanged
- Otherwise, awards all table cards to the `lastCapturePlayer` and clears the table

## Files Modified
- `multiplayer/server/services/GameCoordinatorService.js` - Line 291-294: Always call `finalizeGame()`

## Validation
- `finalizeGame()` safely handles edge cases via its internal validation
- The fix ensures table cards are always awarded when the game ends normally
- No breaking changes to tournament mode flow (tournament coordinator handles its own game-over logic)