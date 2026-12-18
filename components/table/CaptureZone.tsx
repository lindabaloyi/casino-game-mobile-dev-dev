/**
 * CaptureZone
 * Drop zone overlay for player's capture pile.
 * 
 * - Highlights when dragged item is over it
 * - On drop, calls onDrop callback with dragged item info
 */

import React from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';


// Type definitions
export interface DragItem {
  cardId: string;
  source: 'hand' | 'table' | 'captures';
  card?: {
    id: string;
    rank: number;
    suit: string;
  };
  buildId?: string;
  isMultiCard?: boolean;
}

export interface CaptureZoneProps {
  x: number;
  y: number;
  width: number;
  height: number;
  isActive?: boolean;
  onDrop?: (draggedItem: DragItem) => void;
}

export function CaptureZone({
  x,
  y,
  width,
  height,
  isActive = true,
  onDrop,
}: CaptureZoneProps) {
  const isHighlighted = useSharedValue(false);

  // Highlight style
  const highlightStyle = useAnimatedStyle(() => ({
    borderColor: isHighlighted.value ? '#4CAF50' : 'rgba(255,255,255,0.3)',
    borderWidth: isHighlighted.value ? 3 : 2,
    backgroundColor: isHighlighted.value ? 'rgba(76,175,80,0.2)' : 'rgba(255,255,255,0.05)',
  }));

  return (
    <Animated.View
      style={[
        styles.container,
        {
          left: x,
          top: y,
          width,
          height,
        },
        highlightStyle,
      ]}
      pointerEvents="box-none"
    />
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    borderRadius: 8,
    borderStyle: 'dashed',
  },
});

export default CaptureZone;
