# Table Card Dragging Behavior Findings

## Intended Behavior for Dragging Table Cards

In typical Casino rules (and consistent with existing `createTemp` action), here's the expected logic:

| Drop target          | Result                                                                                                                                 |
|----------------------|----------------------------------------------------------------------------------------------------------------------------------------|
| **Another loose card** | Create a **temp stack** (combine both cards). The dragged card and the target are removed, replaced by a temporary stack. This is the main "capture" move. |
| **Empty table area**   | **No action** – the card snaps back to its original position. (It cannot be "trailed" because it's already on the table.)            |
| **A temp stack**       | Probably **capture** the temp stack (if the dragged card's value matches the stack's need). But that's a separate action; you could implement later. |
| **Another player's captured pile** | (Later) Possibly steal a card, but out of scope for now.                                                                               |

**Key point:** Trailing only happens from **hand** to empty table. Dragging a table card onto empty table does **nothing** (it just returns).

## Implementation Plan for Draggable Table Cards

### 1. Add Table Card Position Tracking

In `GameBoard:load()`:
```lua
self.tableCardPositions = {}   -- index → { x, y }
```

Update these positions whenever `gameState.tableCards` changes (after any action). A simple helper:

```lua
function GameBoard:updateTableCardPositions()
    local cards = self.gameState.tableCards
    if not cards then return end
    for i, card in ipairs(cards) do
        self.tableCardPositions[i] = self:getDefaultTableCardPosition(i, #cards)
    end
end

function GameBoard:getDefaultTableCardPosition(index, total)
    local startX = 50
    local startY = 50
    local spacing = 10
    return {
        x = startX + (index-1) * (CARD_WIDTH + spacing),
        y = startY
    }
end
```

Call `updateTableCardPositions()` after every action that changes `tableCards` (trail, createTemp, capture).

### 2. Modify `mousepressed` – Check Table Cards First

Table cards are drawn **above** the table background, so they should be hit-tested before hand cards (because they're visually on top and you might have overlapping areas).

```lua
function GameBoard:mousepressed(x, y, button, sm)
    -- ...
    local tableCards = sm.gameState.tableCards
    local tableHitIndex = self:getTableCardAtPosition(x, y, tableCards)
    if tableHitIndex then
        self.isDraggingTableCard = true
        self.draggingTableIndex = tableHitIndex
        local pos = self.tableCardPositions[tableHitIndex]
        self.dragOffsetX = x - pos.x
        self.dragOffsetY = y - pos.y
        return
    end

    -- Then check hand (existing code)
    local hand = sm.gameState.playerHand
    local handHitIndex = self:getCardAtPosition(x, y, hand)
    if handHitIndex then
        -- existing hand drag logic
    end
end
```

Implement `getTableCardAtPosition` using `self.tableCardPositions`.

### 3. Update `update()` – Move Table Card While Dragging

```lua
function GameBoard:update(dt, gameState, mouseX, mouseY)
    -- ...
    if self.isDraggingTableCard and self.draggingTableIndex and mouseX and mouseY then
        self.tableCardPositions[self.draggingTableIndex] = {
            x = mouseX - self.dragOffsetX,
            y = mouseY - self.dragOffsetY
        }
    end
end
```

### 4. Modify `mousereleased` – Handle Table Card Drop

```lua
function GameBoard:mousereleased(x, y, button, sm)
    if self.isDraggingTableCard and self.draggingTableIndex then
        local draggedCard = sm.gameState.tableCards[self.draggingTableIndex]
        if not draggedCard then return end

        -- Check if dropped onto another loose card
        local targetIndex = self:getTableCardAtPosition(x, y, sm.gameState.tableCards, true) -- exclude self
        if targetIndex and targetIndex ~= self.draggingTableIndex then
            local targetCard = sm.gameState.tableCards[targetIndex]
            -- Create temp stack from both table cards
            CreateTemp.execute(sm.gameState, { card = draggedCard, target = targetCard, source = 'table' }, 0)
            -- Remove tracking for the dragged card (it's now part of the stack)
            self.tableCardPositions[self.draggingTableIndex] = nil
        else
            -- Snap back to original position
            self:updateTableCardPositions()  -- recalc all positions from current state
        end
        self.isDraggingTableCard = false
        self.draggingTableIndex = nil
    end

    -- ... (existing hand card drag handling) ...
end
```

### 5. Update `drawTableCards` to Use Positions

```lua
function GameBoard:drawTableCards()
    local cards = self.gameState.tableCards
    if not cards then return end
    for i, card in ipairs(cards) do
        local pos = self.tableCardPositions[i] or self:getDefaultTableCardPosition(i, #cards)
        card:draw(pos.x, pos.y, CARD_WIDTH, CARD_HEIGHT)
    end
end
```

## Summary of Behaviors

| Drag source | Drop target | Action |
|-------------|-------------|--------|
| Hand card   | Empty table  | Trail |
| Hand card   | Loose table card | Create temp stack |
| Table card  | Another loose table card | Create temp stack (both from table) |
| Table card  | Empty table  | Snap back (no action) |

This matches standard Casino rules while keeping the UI responsive.

Would you like me to produce the full, updated `GameBoard.lua` with these changes?