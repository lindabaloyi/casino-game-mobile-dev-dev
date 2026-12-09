# Current Drag Case Handling in Casino Game

This document outlines how the current TypeScript/React casino game handles different drag-and-drop scenarios, to inform the Lua implementation.

## Overview

The application uses a modular drag system with:

- **Drag Sources**: `hand`, `table`, `captured`
- **Drop Targets**: loose cards, temp stacks, build stacks, capture piles, empty table
- **Handlers**: Centralized in `useDragHandlers.ts` with UI-specific callbacks

## Case-by-Case Implementation

### 1. Hand Card → Empty Table (Trail)
**Current Implementation:**
- Handled in `useDragHandlers.ts` → `handleTableDragEnd()`
- Check: No hit on any target (capture pile, cards, stacks)
- Action: `actions.trail()` is called (not shown in current code, but referenced in planning)
- Result: Card moves from hand to table

**Code Path:**
```typescript
// In handleTableDragEnd - after checking all targets
// If no targets hit, it's a trail
handleDragEnd(undefined, 'miss'); // This triggers trail action
```

### 2. Hand Card → Loose Table Card (Create Temp)
**Current Implementation:**
- Handled in `useDragHandlers.ts` → `handleTableDragEnd()`
- Check: `findCardAtPoint(absX, absY)` returns a target card
- Validation: Not the same card, not from table source
- Action: `actions.createTemp(dragOverlay.draggingCard, targetCardResult.card, 'hand')`
- Result: Creates temp stack from hand card + table card

**Code Path:**
```typescript
const targetCardResult = findCardAtPoint?.(absX, absY);
if (targetCardResult && dragOverlay.draggingCard) {
  const isSameCard = targetCardResult.card.rank === dragOverlay.draggingCard.rank &&
                     targetCardResult.card.suit === dragOverlay.draggingCard.suit;
  const isFromTable = dragOverlay.dragSource === 'table';
  
  if (isSameCard || isFromTable) {
    handleDragEnd(undefined, 'miss');
    return;
  }
  
  actions.createTemp(dragOverlay.draggingCard, targetCardResult.card, dragOverlay.dragSource || 'hand');
  handleDragEnd('card', 'success', targetCardResult.id);
}
```

### 3. Hand Card → Temp Stack (Add to Temp)
**Current Implementation:**
- Handled in `useDragHandlers.ts` → `handleTableDragEnd()`
- Check: `findTempStackAtPoint(absX, absY)` returns temp stack info
- Validation: Stack owner matches current player
- Action: `actions.addToTemp(dragOverlay.draggingCard, targetStack.stackId, 'hand')`
- Result: Adds hand card to existing temp stack

**Code Path:**
```typescript
const targetStack = findTempStackAtPoint?.(absX, absY);
if (targetStack && targetStack.stackType === 'temp_stack' && dragOverlay.draggingCard) {
  if (targetStack.owner === playerNumber) {
    actions.addToTemp(dragOverlay.draggingCard, targetStack.stackId, dragOverlay.dragSource || 'hand');
  }
  handleDragEnd('temp_stack', 'success', targetStack.stackId);
}
```

### 4. Hand Card → Build Stack (Drop on Build)
**Current Implementation:**
- Handled in `useDragHandlers.ts` → `handleTableDragEnd()`
- Check: `findBuildStackAtPoint(absX, absY)` returns build stack info
- Action: Delegates to `handleDropOnStack` in GameBoard
- Result: Various actions depending on build rules

**Code Path:**
```typescript
if (targetStack && targetStack.stackType === 'build_stack' && dragOverlay.draggingCard) {
  handleDragEnd('stack', 'success', targetStack.stackId);
  // Delegated to GameBoard.handleDropOnStack
}
```

### 5. Hand Card → Capture Pile (Capture)
**Current Implementation:**
- Handled in `useDragHandlers.ts` → `handleTableDragEnd()`
- Check: `findCapturePileAtPoint(absX, absY)` returns pile info
- Validation: Pile belongs to current player
- Action: Move to capture pile (handled server-side)
- Result: Card captured

**Code Path:**
```typescript
if (findCapturePileAtPoint) {
  const capturePile = findCapturePileAtPoint(absX, absY);
  if (capturePile && capturePile.playerIndex === playerNumber) {
    handleDragEnd('capture', 'success', String(capturePile.playerIndex));
  }
}
```

### 6. Table Card → Another Loose Table Card (Create Temp)
**Current Implementation:**
- Handled in `DraggableTableCard.tsx` → `handleDrop()`
- Check: `findCardAtPoint(absX, absY, cardId)` returns target (excluding self)
- Action: `onDropOnCard(card, cardHit.card)` → `handleTableCardDropOnCard()` → `actions.createTemp(card, targetCard, 'table')`
- Result: Creates temp stack from two table cards

**Code Path:**
```typescript
// In DraggableTableCard.handleDrop
const cardHit = findCardAtPoint(absX, absY, cardId); // exclude self
if (cardHit) {
  onDropOnCard(card, cardHit.card);
  // In GameBoard.handleTableCardDropOnCard
  actions.createTemp(card, targetCard, 'table');
}
```

### 7. Table Card → Temp Stack (Add to Temp)
**Current Implementation:**
- Handled in `DraggableTableCard.tsx` → `handleDrop()`
- Check: `findTempStackAtPoint(absX, absY)` returns temp stack
- Action: `onDropOnTempStack(card, tempStackHit.stackId, 'table')`
- Result: Adds table card to temp stack

**Code Path:**
```typescript
const tempStackHit = findTempStackAtPoint(absX, absY);
if (tempStackHit) {
  if (onDropOnTempStack) {
    onDropOnTempStack(card, tempStackHit.stackId, 'table');
  }
}
```

### 8. Table Card → Build Stack (Drop on Build)
**Current Implementation:**
- Handled in `DraggableTableCard.tsx` → `handleDrop()`
- Check: `findBuildStackAtPoint(absX, absY)` returns build stack
- Action: `onDropOnBuildStack(card, buildStackHit.stackId, buildStackHit.owner, 'table')`
- Result: Various build actions

### 9. Table Card → Empty Table (Snap Back)
**Current Implementation:**
- Handled in `DraggableTableCard.tsx` → `handleDrop()`
- Check: No hits on any targets
- Action: `handleSnapBack()` - card returns to original position
- Result: No game action, visual reset

### 10. Captured Card → Loose Table Card (Create Temp from Captures)
**Current Implementation:**
- Handled similarly to hand cards in `useDragHandlers.ts`
- Action: `actions.createTemp()` with `source: 'captured'`
- Result: Creates temp stack using captured card + table card

## Key Architectural Patterns

### Hit Detection System
- **Registries**: Cards, stacks, piles register their screen positions
- **Tolerances**: `DIRECT_HIT_TOLERANCE = 20` for precise hits, `PROXIMITY_TOLERANCE = 35` for proximity checks
- **Exclusion**: Table cards exclude themselves when checking for drop targets

### Action Flow
1. **UI Detection**: Gesture handlers detect drag gestures and drop locations
2. **Target Resolution**: Use registered positions to find what was hit
3. **Validation**: Check if action is allowed (ownership, game rules)
4. **Action Dispatch**: Call appropriate game action (`createTemp`, `addToTemp`, `capture`, etc.)
5. **UI Feedback**: Hide dragged card, show pending state, emit to server for sync

### Source-Aware Logic
- **Hand cards**: Can trail, create temp, add to stacks, capture
- **Table cards**: Can create temp (with other table cards), add to stacks, drop on builds
- **Captured cards**: Can create temp, add to stacks (with restrictions)

This modular approach separates UI concerns from game logic, making it easier to port to Lua while maintaining the same behavior patterns.