/**
 * CapturedCardsView
 *
 * Fixed GameBoard slot authority:
 * Slot 1 = Top left
 * Slot 2 = Top right
 * Slot 3 = Bottom left
 * Slot 4 = Bottom right
 *
 * Player positions are absolute and NEVER rotate relative to the viewer.
 */

import React, { useEffect } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';

import { Card } from '../../shared/game/types';
import {
  CapturePileBounds,
  CapturedCardBounds,
} from '../../hooks/useDrag';
import { OpponentDragState } from '../../hooks/useGameState';
import { usePlayerTeam } from '../../hooks/usePlayerTeam';
import { CapturePile } from './CapturePile';

interface CapturedCardsViewProps {
  playerCaptures: Card[];
  opponentCaptures: Card[];
  playerNumber: number;
  playerCount?: number;
  allPlayerCaptures?: Card[][];
  isMyTurn?: boolean;

  registerCapturedCard?: (bounds: CapturedCardBounds) => void;
  unregisterCapturedCard?: () => void;

  registerCapturePile?: (bounds: CapturePileBounds) => void;
  unregisterCapturePile?: (playerIndex: number) => void;

  findCardAtPoint?: (
    x: number,
    y: number,
    excludeId?: string
  ) => { id: string; card: Card } | null;

  findTempStackAtPoint?: (
    x: number,
    y: number
  ) => {
    stackId: string;
    owner: number;
    stackType: 'temp_stack' | 'build_stack';
  } | null;

  findBuildStackAtPoint?: (
    x: number,
    y: number
  ) => { stackId: string; owner: number } | null;

  onDragStart?: (
    card: Card,
    absoluteX: number,
    absoluteY: number
  ) => void;

  onDragMove?: (absoluteX: number, absoluteY: number) => void;

  onDragEnd?: (
    card: Card,
    targetCard?: Card,
    targetStackId?: string
  ) => void;

  onExtendBuild?: (
    card: Card,
    stackId: string,
    cardSource: 'table' | 'hand' | 'captured'
  ) => void;

  onCaptureBuild?: (
    card: Card,
    stackId: string,
    cardSource: 'captured' | `captured_${number}`
  ) => void;

  onCardPlayed?: () => void;

  opponentDrag?: OpponentDragState | null;
  isPartyMode?: boolean;
  currentPlayerIndex?: number;

  gameMode?:
    | 'two-hands'
    | 'three-hands'
    | 'party'
    | 'four-hands'
    | 'tournament';
}

/**
 * PERMANENT GAMEBOARD SLOT AUTHORITY.
 *
 * These assignments never depend on playerNumber,
 * teammateIndex, opponentIndices or party mode.
 */
const PLAYER_SLOT: Record<number, number> = {
  0: 1,
  1: 2,
  2: 3,
  3: 4,
};

/**
 * Fixed physical positions inside the GameBoard.
 */
const SLOT_STYLES: Record<number, ViewStyle> = {
  1: {
    top: 12,
    left: 12,
  },
  2: {
    top: 12,
    right: 12,
  },
  3: {
    bottom: 12,
    left: 12,
  },
  4: {
    bottom: 12,
    right: 12,
  },
};

export function CapturedCardsView({
  playerCaptures,
  opponentCaptures,
  playerNumber,
  playerCount = 2,
  allPlayerCaptures,
  isMyTurn = false,

  registerCapturedCard,
  unregisterCapturedCard,

  registerCapturePile,
  unregisterCapturePile,

  findCardAtPoint,
  findTempStackAtPoint,
  findBuildStackAtPoint,

  onDragStart,
  onDragMove,
  onDragEnd,

  onExtendBuild,
  onCaptureBuild,
  onCardPlayed,

  opponentDrag,
  isPartyMode: isPartyModeProp,
  currentPlayerIndex,
  gameMode,
}: CapturedCardsViewProps) {

  const {
    isPartyMode,
    teammateIndex,
    getPlayerLabel,
    getPlayerTeamColors,
  } = usePlayerTeam(playerNumber, playerCount, gameMode);

  const finalIsPartyMode = isPartyModeProp ?? isPartyMode;

  // All player captures, indexed by absolute player index.
  const captures = allPlayerCaptures ?? [];

  // Get captures without depending on viewer-relative ordering.
  const getCapturesForIndex = (idx: number): Card[] => {
    return (
      captures[idx] ??
      (
        idx === playerNumber
          ? playerCaptures
          : idx === 0 || idx === 1 || idx === 2 || idx === 3
            ? (
                idx === playerNumber
                  ? playerCaptures
                  : opponentCaptures
              )
            : []
      )
    );
  };

  // Only opponents are draggable.
  // Own pile and party teammate pile are not draggable.
  const isPileDraggable = (idx: number): boolean => {
    if (idx === playerNumber) return false;

    if (finalIsPartyMode && idx === teammateIndex) {
      return false;
    }

    return true;
  };

  // Render one pile in its permanent slot.
  const renderPile = (playerIndex: number) => {
    const slot = PLAYER_SLOT[playerIndex];

    if (!slot) return null;

    return (
      <View
        key={`player-slot-${slot}`}
        pointerEvents="box-none"
        style={[
          styles.slot,
          SLOT_STYLES[slot],
        ]}
      >
        <CapturePile
          key={`capture-pile-${playerIndex}`}
          playerIndex={playerIndex}
          captures={getCapturesForIndex(playerIndex)}
          isActive={currentPlayerIndex === playerIndex}
          isMyTurn={isMyTurn}
          isDraggable={isPileDraggable(playerIndex)}
          playerNumber={playerNumber}
          playerCount={playerCount}
          isPartyMode={finalIsPartyMode}

          onDragStart={onDragStart as any}
          onDragMove={onDragMove}
          onDragEnd={onDragEnd as any}

          findCardAtPoint={findCardAtPoint}
          findTempStackAtPoint={findTempStackAtPoint}
          findBuildStackAtPoint={findBuildStackAtPoint}

          onExtendBuild={onExtendBuild as any}
          onCaptureBuild={onCaptureBuild as any}
          onCardPlayed={onCardPlayed}

          opponentDrag={opponentDrag}

          registerCapturePile={registerCapturePile}
          unregisterCapturePile={unregisterCapturePile}

          getPlayerLabel={getPlayerLabel}
          getPlayerTeamColors={getPlayerTeamColors}
        />
      </View>
    );
  };

  // Always render players in absolute index order.
  // No viewer-relative positioning.
  const visiblePlayerCount = Math.min(
    Math.max(playerCount, 2),
    4
  );

  const playerSlots = Array.from(
    { length: visiblePlayerCount },
    (_, index) => renderPile(index)
  );

  // Cleanup on unmount.
  useEffect(() => {
    return () => {
      unregisterCapturedCard?.();
    };
  }, [unregisterCapturedCard]);

  return (
    <View
      style={styles.container}
      pointerEvents="box-none"
    >
      {playerSlots}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },

  slot: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
});

export default CapturedCardsView;