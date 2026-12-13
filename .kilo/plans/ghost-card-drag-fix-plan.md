# Plan: Fix Opponent Ghost Card Drag Positioning and Broadcast

## **Overview**

This plan addresses the issue where opponent ghost cards don't properly display/move when dragged from capture piles. The root cause is twofold:

1. **`onCapturedCardDragMove` not broadcasting to other players** - GameBoard passes `dragOverlay.moveDrag` instead of `dragHandlers.handleDragMove`, so the move event isn't sent to other players
2. **Normalization ignores table's screen position** - The `getNormalizedPosition` function divides absolute coordinates by table width/height without subtracting the table's window offset (`x`, `y`)

The good news: `useDrag.ts` already correctly measures and stores the table's screen position via `measureInWindow()`. We just need to use it properly in the other files.

## **3 Files to Modify**

### **A. `hooks/useTableBounds.ts`** - Import `DropBounds` from `useDrag.ts`

**Current**: Defines its own `DropBounds` interface without `x`, `y`

**Change**: Import the existing `DropBounds` interface from `useDrag.ts` which already has `x`, `y`, `width`, `height`

**Why**: The table measurement in `useDrag.ts` already captures screen coordinates via `measureInWindow()`. We just need to use the same interface instead of defining a redundant one.

**Change details**:
```typescript
// Import DropBounds from useDrag.ts
import type { DropBounds } from './useDrag';

// Use the imported DropBounds type for the function parameter
export function useTableBounds(
  dropBounds: React.MutableRefObject<DropBounds>
) {
  const getTableBounds = useCallback(() => {
    const bounds = dropBounds.current;

    if (bounds.width > 0 && bounds.height > 0) {
      return bounds;  // Returns the measured bounds with x, y, width, height
    }

    // Fallback: table at (0,0) with default dimensions
    return {
      x: 0,
      y: 0,
      width: DEFAULT_TABLE_WIDTH,
      height: DEFAULT_TABLE_HEIGHT,
    };
  }, [dropBounds]);

  return { getTableBounds };
}
```

### **B. `shared/coordinates.ts`** - Add `x`, `y` to `TableBounds` and update all three functions

**Current**: `TableBounds` only has `width`, `height`; `normalizePosition` doesn't subtract origin

**Change**: 
1. Add `x`, `y` to `TableBounds` interface
2. Update `normalizePosition` to subtract `bounds.x` and `bounds.y` before dividing
3. Update `denormalizePosition` to add `bounds.x` and `bounds.y` back (returns coordinates relative to table origin)
4. Update `getNormalizedCenter` to add `bounds.x` and `bounds.y`

**Why**: The `normalizePosition` function was dividing `absX` by `bounds.width` without subtracting the table's window `x` offset. Since `useDrag.ts` measures the table's screen position via `measureInWindow()` and stores it in `dropBounds.current = { x, y, width, height }`, we must subtract those offsets to get correct normalized coordinates.

**Changes**:
```typescript
export interface TableBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function normalizePosition(
  absX: number,
  absY: number,
  bounds: TableBounds
): Position {
  return {
    x: Math.max(0, Math.min(1, (absX - bounds.x) / bounds.width)),
    y: Math.max(0, Math.min(1, (absY - bounds.y) / bounds.height)),
  };
}

export function denormalizePosition(
  normX: number,
  normY: number,
  bounds: TableBounds
): Position {
  // Returns coordinates relative to table origin (adds bounds.x, bounds.y)
  return {
    x: bounds.x + normX * bounds.width,
    y: bounds.y + normY * bounds.height,
  };
}

export function getNormalizedCenter(
  normX: number, 
  normY: number, 
  bounds: TableBounds,
  itemWidth: number = 56,
  itemHeight: number = 84
): Position {
  return {
    x: bounds.x + normX * bounds.width + itemWidth / 2,
    y: bounds.y + normY * bounds.height + itemHeight / 2,
  };
}
```

### **C. `hooks/game/useDragHandlers.ts`** - Update `getNormalizedPosition`

**Current**: Divides `absX` by `tableWidth` without subtracting `bounds.x`

**Change**: Use `bounds.x` and `bounds.y` from `dropBounds.current`, matching the pattern in `coordinates.ts`

**Why**: The `dropBounds.current` already has `x` and `y` from `useDrag.ts`'s `measureInWindow()`. We need to subtract them from `absX` and `absY` (which are screen coordinates from Gesture Handler) to get correct normalized coordinates (0-1 range relative to the table).

**Change**:
```typescript
const getNormalizedPosition = useCallback((absX: number, absY: number) => {
  const bounds = dropBounds.current;

  const width = bounds.width || DEFAULT_TABLE_WIDTH;
  const height = bounds.height || DEFAULT_TABLE_HEIGHT;

  return {
    x: Math.max(0, Math.min(1, (absX - bounds.x) / width)),
    y: Math.max(0, Math.min(1, (absY - bounds.y) / height)),
  };
}, [dropBounds]);
```

### **D. `components/game/GameBoard.tsx`** - Fix `onCapturedCardDragMove` prop

**Current** (line ~530-535):
```jsx
onCapturedCardDragMove={dragOverlay.moveDrag}
```

**Changed to**:
```jsx
onCapturedCardDragMove={dragHandlers.handleDragMove}
```

**Why**: 
- `dragOverlay.moveDrag(absoluteX, absoluteY)` only moves the local drag overlay - it doesn't broadcast to other players
- `dragHandlers.handleDragMove(absoluteX, absoluteY)` does BOTH:
  1. Moves the local drag overlay via `dragOverlay.moveDrag(absoluteX, absoluteY)`
  2. Broadcasts the drag move to other players via `emitDragMove(dragOverlay.draggingCard, norm)`

This is the key fix that ensures captured-card movement is broadcast to other players, just like ordinary table-card movement.

## **4. Validation Steps**

After implementing these changes:

1. **Test capturing a card from opponent's pile and dragging it**
2. **Verify the ghost card appears on other players' screens**
3. **Verify the ghost card follows the finger smoothly** (position normalization now accounts for table offset)
4. **Verify the ghost card snaps to the correct position on drop** (coordinate normalization now accounts for table origin)
5. **Test with different table positions/sizes** to ensure normalization works correctly across different screen layouts

## **5. Open Questions / Checks Before Declaring Fixed**

| Question | Status |
|----------|--------|
| Is `onTableLayout` actually attached to the table's `onLayout` prop in `GameBoard.tsx`? | Need to verify: `onLayout={drag.onTableLayout}` |
| Does `OpponentGhostCard.tsx` correctly interpret the normalized coordinates? | Need to verify it uses `position` and `tableBounds` properly |
| Are socket events being properly received on other clients? | Need to verify the full broadcast path works (server-side) |
| Is `capturePositions` map populated with correct player index entries? | Affects target snapping in `OpponentGhostCard.tsx` |

## **5. Expected Outcome**

After these changes:

1. **Ghost card appears** when opponent drags from capture pile (broadcast fix)
2. **Ghost card position is correct** (normalization now accounts for table screen position)
3. **Ghost card moves smoothly** following the finger
4. **Ghost card snaps to correct position on drop** (target snapping with correct coordinates)
5. **All players see the same ghost position** (coordinate space is consistent)

## **5. Plan File Location**

Saved at: `C:\Users\LB\Desktop\Linda Baloyi\MadGames\dev\casino-game\.kilo\plans\ghost-card-drag-fix-plan.md`

This plan documents the four file changes needed to fix the opponent ghost card drag positioning and broadcast issues. The plan is implementation-ready for another agent to execute.