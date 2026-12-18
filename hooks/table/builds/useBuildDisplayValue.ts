
/**
 * Build Display Value Hook
 * Computes effectiveSum and displayValue from pending cards.
 */

import { useMemo } from 'react';
import type { Card } from '../../../shared/game/types';

interface UseBuildDisplayValueProps {
  /** Build value (target) */
  value: number;

  /** Pending cards being added to the build */
  pendingCards: Card[];
}

interface UseBuildDisplayValueResult {
  /** Current sum of pending cards with reset logic */
  effectiveSum: number;

  /** Display string for the badge */
  displayValue: string;
}

export function useBuildDisplayValue({
  value,
  pendingCards,
}: UseBuildDisplayValueProps): UseBuildDisplayValueResult {
  const effectiveSum = useMemo(() => {
    let sum = 0;

    for (const card of pendingCards) {
      sum += card.value;

      if (sum === value) {
        sum = 0;
      }
    }

    return sum;
  }, [pendingCards, value]);

  const displayValue = useMemo(() => {
    if (effectiveSum === 0) {
      return value.toString();
    }

    if (effectiveSum < value) {
      return `-${value - effectiveSum}`;
    }

    return `+${effectiveSum - value}`;
  }, [effectiveSum, value]);

  return {
    effectiveSum,
    displayValue,
  };
}

export default useBuildDisplayValue;
