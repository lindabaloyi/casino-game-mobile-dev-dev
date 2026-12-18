import { useEffect, useRef } from 'react';

interface UseRoundTransitionOptions {
  isOver: boolean;
  roundNumber: number;
  startNextRound?: () => void;
}

/**
 * Starts Round 2 when Round 1 ends in a local game.
 * Prevents the same round from triggering more than once.
 */
export function useRoundTransition({
  isOver,
  roundNumber,
  startNextRound,
}: UseRoundTransitionOptions): void {
  const lastProcessedRound = useRef<number>(0);

  useEffect(() => {
    if (!isOver || !startNextRound) {
      return;
    }

    if (lastProcessedRound.current >= roundNumber) {
      return;
    }

    lastProcessedRound.current = roundNumber;

    if (roundNumber === 1) {
      startNextRound();
    }
  }, [isOver, roundNumber, startNextRound]);
}
