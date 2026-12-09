# Answers to Temp Stack UI Questions

Based on analysis of the current casino game codebase, here are answers to the questions about modifying `GameBoard.lua` (though this is actually a React/TypeScript project, not Lua):

## Question 1: Where should captured stacks go?
**Answer: Keep in `tableCards` as `type="captured"` or move to separate `state.captured` array?**

From examining `shared/game/actions/capture.js`:
- Captured cards go to `newState.players[playerIndex].captures.push(...capturedCards, capturingCard)` (line 166)
- This is a separate array from `tableCards`
- `tableCards` contains loose cards, temp stacks, and build stacks
- Current pattern: `state.players[playerIndex].captures` array for captured cards

**Recommendation: Keep current pattern** - captured stacks go to player's captures array, not staying in `tableCards`.

## Question 2: Value calculation
**Answer: Simple sum or max of two cards?**

From examining `shared/game/actions/createTemp.js` and `shared/game/buildCalculator.js`:
- Uses complex `calculateBuildValue()` function that handles multi-build partitions, subsets, etc.
- For 2 cards: Orders by value (higher first), puts higher value at bottom
- Value calculation uses `calculateBuildValue(values)` which returns `{ value, need, buildType }`
- NOT simple sum or max - it's a sophisticated build calculation system

**Recommendation: Use existing `calculateBuildValue()` logic** - already handles sum, max, and complex build rules.

## Question 3: Visual positioning
**Answer: Horizontal row starting at (50, 50), or near target card?**

From examining `components/table/layout/TableGrid.tsx`:
- Cards are laid out in a grid system with rows
- `useTableLayout()` distributes cards across rows
- Cards flow left-to-right, top-to-bottom
- Position depends on total card count and row distribution

From `createTemp.js`:
- Temp stack replaces both cards at the position of the "first card" (insertion logic lines 201-204)

**Recommendation: Use existing grid layout system** - temp stacks position where the cards were, following the row distribution.

## Question 4: Badge style
**Answer: Black circle with yellow text, or another style?**

From examining `components/table/TempStackView.tsx`:
- Uses `TypeBadge` component with `badgeLabel = config?.label ?? 'TEMP'`
- `BuildValueBadge` shows the build value
- Current style appears to be consistent with existing temp stack rendering

**Recommendation: Follow existing `TypeBadge` and `BuildValueBadge` styles** - already implemented in `TempStackView.tsx`.

## Question 5: Allow multiple builds?
**Answer: Support building from hand card + existing temp stack (3+ cards), or just hand + loose card?**

From examining `createTemp.js` guardrails:
- Line 108-112: "Cannot create temp stack - there is already an active temp stack"
- Only ONE temp stack allowed at a time
- `addToTemp.js` exists for adding to existing temp stacks

From `useDragHandlers.ts`:
- Line 170-173: Can drop on existing temp stacks to add to them
- Supports extending temp stacks with additional cards

**Recommendation: Support both** - hand + loose card for new temp, and adding to existing temp stacks.

## Question 6: What triggers createTemp?
**Answer: Only clicking loose table card with hand card selected, or also dragging directly?**

From examining `hooks/game/useDragHandlers.ts`:
- Line 147-166: Triggered by dragging card and dropping on loose table card
- `actions.createTemp(dragOverlay.draggingCard, targetCardResult.card, dragOverlay.dragSource || 'hand')`

From double-tap handlers:
- `onDoubleTapCard` callbacks exist but not connected in `GameBoard.tsx`
- Infrastructure exists but not currently used for `createTemp`

**Recommendation: Currently only dragging** - drag-and-drop onto loose cards. Double-tap infrastructure exists but unused for this feature.