/**
 * useDrag
 * Manages position registries for drag interactions:
 *
 *   cardPositions      — loose table cards (registered by LooseCardView)
 *   tempStackPositions — temp stacks on the table (registered by TempStackView)
 *   capturedCardPosition — opponent's captured top card position
 *
 * Registries are read on the JS thread inside DraggableHandCard and
 * DraggableTableCard to determine what the dragged card landed on.
 */

import { useCallback, useRef } from 'react';
import { View } from 'react-native';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface DropBounds {
  x: number; 
  y: number;
  width: number;
  height: number;
}

export interface CardBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  card: { rank: string; suit: string; value: number };
}

export interface TempStackBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  stackId: string;
  owner: number;
  stackType: 'temp_stack' | 'build_stack';
}

export interface BuildStackBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  stackId: string;
  owner: number;
}

export interface CapturedCardBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  card: { rank: string; suit: string; value: number };
}

// Capture pile bounds for player's own capture pile
export interface CapturePileBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  playerIndex: number;
}

// ── Constants ───────────────────────────────────────────────────────────────

// Increased tolerance for better hit detection during drag & drop
const DIRECT_HIT_TOLERANCE = 20;
// Expanded tolerance for proximity check - cards near table items won't trail
const PROXIMITY_TOLERANCE = 35;

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useDrag() {
  // ── Table drop zone ───────────────────────────────────────────────────────
  const tableRef   = useRef<View>(null);
  const dropBounds = useRef<DropBounds>({ x: 0, y: 0, width: 0, height: 0 });

  /**
   * Attach to the table View's onLayout.
   * Uses measureInWindow() so coordinate space matches Gesture Handler's
   * absoluteX/Y on both Android and iOS.
   */
  const onTableLayout = useCallback(() => {
    tableRef.current?.measureInWindow((x, y, width, height) => {
      dropBounds.current = { x, y, width, height };
    });
  }, []);

  // ── Loose card positions ──────────────────────────────────────────────────
  const cardPositions = useRef<Map<string, CardBounds>>(new Map());

  const registerCard = useCallback((id: string, bounds: CardBounds) => {
    cardPositions.current.set(id, bounds);
  }, []);

  const unregisterCard = useCallback((id: string) => {
    cardPositions.current.delete(id);
  }, []);

  /** Get card position by ID - useful for ghost card rendering */
  const getCardPosition = useCallback((id: string): CardBounds | undefined => {
    return cardPositions.current.get(id);
  }, []);

  /**
   * Returns the loose card at (x, y), including its ID, or null (direct hit).
   * excludeId — skip this card ID (used by DraggableTableCard to avoid matching itself).
   */
  const findCardAtPoint = useCallback(
    (x: number, y: number, excludeId?: string): { id: string; card: { rank: string; suit: string; value: number } } | null => {
      for (const [id, bounds] of cardPositions.current) {
        if (excludeId && id === excludeId) continue;
        const inX = x >= bounds.x - DIRECT_HIT_TOLERANCE && x <= bounds.x + bounds.width + DIRECT_HIT_TOLERANCE;
        const inY = y >= bounds.y - DIRECT_HIT_TOLERANCE && y <= bounds.y + bounds.height + DIRECT_HIT_TOLERANCE;
        if (inX && inY) {
          return { id, card: bounds.card };
        }
      }
      return null;
    },
    [],
  );

  /**
   * Returns true if point is near any table card (proximity check).
   * Used to prevent trailing when card is close to but not directly on a table card.
   */
  const isNearAnyCard = useCallback(
    (x: number, y: number): boolean => {
      for (const [, bounds] of cardPositions.current) {
        if (
          x >= bounds.x - PROXIMITY_TOLERANCE &&
          x <= bounds.x + bounds.width  + PROXIMITY_TOLERANCE &&
          y >= bounds.y - PROXIMITY_TOLERANCE &&
          y <= bounds.y + bounds.height + PROXIMITY_TOLERANCE
        ) {
          return true;
        }
      }
      return false;
    },
    [],
  );

  // ── Temp stack positions ──────────────────────────────────────────────────
  const tempStackPositions = useRef<Map<string, TempStackBounds>>(new Map());

  const registerTempStack = useCallback((stackId: string, bounds: TempStackBounds) => {
    tempStackPositions.current.set(stackId, bounds);
  }, []);

  const unregisterTempStack = useCallback((stackId: string) => {
    tempStackPositions.current.delete(stackId);
  }, []);

  /** Get temp stack position by ID - useful for ghost card rendering */
  const getStackPosition = useCallback((stackId: string): TempStackBounds | undefined => {
    return tempStackPositions.current.get(stackId);
  }, []);

  /** Returns the temp stack at (x, y), or null (direct hit). */
  const findTempStackAtPoint = useCallback(
    (
      x: number,
      y: number
    ): { stackId: string; owner: number; stackType: 'temp_stack' | 'build_stack' } | null => {
      for (const [stackId, bounds] of tempStackPositions.current) {
        const inX = x >= bounds.x - DIRECT_HIT_TOLERANCE && x <= bounds.x + bounds.width + DIRECT_HIT_TOLERANCE;
        const inY = y >= bounds.y - DIRECT_HIT_TOLERANCE && y <= bounds.y + bounds.height + DIRECT_HIT_TOLERANCE;
        if (inX && inY) {
          return { stackId: bounds.stackId, owner: bounds.owner, stackType: bounds.stackType };
        }
      }
      return null;
    },
    [],
  );

  /** Returns true if point is near any temp stack (proximity check). */
  const isNearAnyStack = useCallback(
    (x: number, y: number): boolean => {
      for (const [, bounds] of tempStackPositions.current) {
        if (
          x >= bounds.x - PROXIMITY_TOLERANCE &&
          x <= bounds.x + bounds.width  + PROXIMITY_TOLERANCE &&
          y >= bounds.y - PROXIMITY_TOLERANCE &&
          y <= bounds.y + bounds.height + PROXIMITY_TOLERANCE
        ) {
          return true;
        }
      }
      return false;
    },
    [],
  );

  // ── Build stack positions ─────────────────────────────────────────────────
  const buildStackPositions = useRef<Map<string, BuildStackBounds>>(new Map());

  const registerBuildStack = useCallback((stackId: string, bounds: BuildStackBounds) => {
    buildStackPositions.current.set(stackId, bounds);
  }, []);

  const unregisterBuildStack = useCallback((stackId: string) => {
    buildStackPositions.current.delete(stackId);
  }, []);

  /** Get build stack position by ID - useful for ghost card rendering */
  const getBuildStackPosition = useCallback((stackId: string): BuildStackBounds | undefined => {
    return buildStackPositions.current.get(stackId);
  }, []);

  /** Returns the build stack at (x, y), or null (direct hit). */
  const findBuildStackAtPoint = useCallback(
    (x: number, y: number): { stackId: string; owner: number } | null => {
      for (const [stackId, bounds] of buildStackPositions.current) {
        const inX = x >= bounds.x - DIRECT_HIT_TOLERANCE && x <= bounds.x + bounds.width + DIRECT_HIT_TOLERANCE;
        const inY = y >= bounds.y - DIRECT_HIT_TOLERANCE && y <= bounds.y + bounds.height + DIRECT_HIT_TOLERANCE;
        if (inX && inY) {
          return { stackId: bounds.stackId, owner: bounds.owner };
        }
      }
      return null;
    },
    [],
  );

  /** Returns true if point is near any build stack (proximity check). */
  const isNearAnyBuildStack = useCallback(
    (x: number, y: number): boolean => {
      for (const [, bounds] of buildStackPositions.current) {
        if (
          x >= bounds.x - PROXIMITY_TOLERANCE &&
          x <= bounds.x + bounds.width  + PROXIMITY_TOLERANCE &&
          y >= bounds.y - PROXIMITY_TOLERANCE &&
          y <= bounds.y + bounds.height + PROXIMITY_TOLERANCE
        ) {
          return true;
        }
      }
      return false;
    },
    [],
  );

  // ── Captured card positions (multiple opponents) ─────────────────────────
  const capturedCardPositions = useRef<Map<number, CapturedCardBounds>>(new Map());

  const registerCapturedCard = useCallback((playerIndex: number, bounds: CapturedCardBounds) => {
    capturedCardPositions.current.set(playerIndex, bounds);
  }, []);

  const unregisterCapturedCard = useCallback((playerIndex?: number) => {
    if (playerIndex !== undefined) {
      capturedCardPositions.current.delete(playerIndex);
    } else {
      capturedCardPositions.current.clear();
    }
  }, []);

  /** Returns the captured card if point is within any opponent's captured card bounds, or null. */
  const findCapturedCardAtPoint = useCallback(
    (x: number, y: number): { playerIndex: number; rank: string; suit: string; value: number } | null => {
      for (const [playerIndex, bounds] of capturedCardPositions.current) {
        if (
          x >= bounds.x - DIRECT_HIT_TOLERANCE &&
          x <= bounds.x + bounds.width  + DIRECT_HIT_TOLERANCE &&
          y >= bounds.y - DIRECT_HIT_TOLERANCE &&
          y <= bounds.y + bounds.height + DIRECT_HIT_TOLERANCE
        ) {
          return { playerIndex, ...bounds.card };
        }
      }
      return null;
    },
    [],
  );

  // ── Capture pile positions (one per player) ───────────────────────
  const capturePilePositions = useRef<Map<number, CapturePileBounds>>(new Map());

  const registerCapturePile = useCallback((bounds: CapturePileBounds) => {
    capturePilePositions.current.set(bounds.playerIndex, bounds);
  }, []);

  const unregisterCapturePile = useCallback((playerIndex?: number) => {
    if (playerIndex !== undefined) {
      capturePilePositions.current.delete(playerIndex);
    } else {
      capturePilePositions.current.clear();
    }
  }, []);

  /** Returns the capture pile bounds if point is within any pile, or null. */
  const findCapturePileAtPoint = useCallback(
    (x: number, y: number): CapturePileBounds | null => {
      if (capturePilePositions.current.size === 0) {
        return null;
      }

      // Check all registered capture piles
      for (const [playerIndex, bounds] of capturePilePositions.current) {
        const inX = x >= bounds.x - DIRECT_HIT_TOLERANCE && x <= bounds.x + bounds.width + DIRECT_HIT_TOLERANCE;
        const inY = y >= bounds.y - DIRECT_HIT_TOLERANCE && y <= bounds.y + bounds.height + DIRECT_HIT_TOLERANCE;
        
        if (inX && inY) {
          return bounds;
        }
      }
      return null;
    },
    [],
  );

  return {
    // Table drop zone
    tableRef,
    dropBounds,
    onTableLayout,
    // Loose card positions
    cardPositions,
    registerCard,
    unregisterCard,
    findCardAtPoint,
    isNearAnyCard,
    getCardPosition,
    // Temp stack positions
    tempStackPositions,
    registerTempStack,
    unregisterTempStack,
    findTempStackAtPoint,
    isNearAnyStack,
    getStackPosition,
    // Build stack positions
    buildStackPositions,
    registerBuildStack,
    unregisterBuildStack,
    findBuildStackAtPoint,
    isNearAnyBuildStack,
    getBuildStackPosition,
    // Captured card positions
    capturedCardPositions,
    registerCapturedCard,
    unregisterCapturedCard,
    findCapturedCardAtPoint,
    // Capture pile positions
    capturePilePositions,
    registerCapturePile,
    unregisterCapturePile,
    findCapturePileAtPoint,
  };
}

export default useDrag;