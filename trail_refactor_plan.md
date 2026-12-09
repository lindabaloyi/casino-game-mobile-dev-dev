# Trail Action Refactor Plan

## Overview
The goal is to separate concerns by moving the "trail" (dropping a card to the table) game logic into a dedicated action module, rather than having it directly in the UI code.

## Plan: Create Trail Action Module

### Files to Create/Modify:
1. **Create**: `src/shared/actions/trail.lua` - The action module that handles trailing a card
2. **Modify**: `src/ui/GameBoard.lua` (formerly GameScreen.lua/GameScreen) - Update `mousereleased` to use the action

### Details:
1. **trail.lua** - Creates a shared actions directory and the trail.lua module that:
   - Takes game state and a card
   - Removes the card from player's hand
   - Adds it to `tableCards`
   - Returns success/failure

2. **GameBoard.lua** - Update the `mousereleased` function to:
   - Require the trail action
   - On mouse release (drag end), check if card was dropped on table area
   - If on table: call `Trail.execute()` to move card to table
   - If not on table: snap back to hand

## Implementation Details

### trail.lua:
```lua
local Trail = {}

function Trail.execute(state, card)
    local hand = state.playerHand
    local foundIdx = nil
    for i, c in ipairs(hand) do
        if c.rank == card.rank and c.suit == card.suit then
            foundIdx = i
            break
        end
    end
    
    if not foundIdx then return false, "Card not in hand" end
    
    local trailedCard = table.remove(hand, foundIdx)
    state.tableCards = state.tableCards or {}
    table.insert(state.tableCards, trailedCard)
    
    return true
end

return Trail
```

### GameBoard.lua mousereleased changes:
- Require trail action at top
- On drag release: check if y ≤ TABLE_HEIGHT (355)
- Call `Trail.execute()` if on table
- Snap back if not on table

## Questions
1. Should `tableCards` be stored in `gameState` (global) or passed through `ScreenManager`?
2. Should I also update `conf.lua` to include the new module?
3. Any specific table area height threshold you want (currently 355)?

## Want me to execute this plan?