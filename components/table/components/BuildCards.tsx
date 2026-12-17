/**
 * BuildCards
 * Renders the two stacked cards (bottom and top) for a build.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { PlayingCard } from '../../cards/PlayingCard';
import { Card } from '../../../shared/game/types';
import { CARD_WIDTH, CARD_HEIGHT } from '../../../constants/cardDimensions';

interface BuildCardsProps {
  /** Bottom card (highest value, base of stack) */
  bottom: Card;
  /** Top card (most recently added) */
  top: Card;
  /** Offset between stacked cards */
  stackOffset?: number;
}

export function BuildCards({ bottom, top, stackOffset = 0 }: BuildCardsProps) {
  return (
    <>
      {/* Base card — highest value (bottom of stack) */}
      <View style={styles.cardBottom}>
        <PlayingCard rank={bottom.rank} suit={bottom.suit} />
      </View>

      {/* Top card — directly on top, no offset */}
      <View style={styles.cardTop}>
        <PlayingCard rank={top.rank} suit={top.suit} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  cardBottom: {
    position: 'absolute',
    top:  0,
    left: 0,
  },
  cardTop: {
    position:     'absolute',
    top:          0,
    left:         0,
  },
});

export default BuildCards;
