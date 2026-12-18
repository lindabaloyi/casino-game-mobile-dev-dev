import { useEffect } from 'react';
import type { MultiplayerGameState } from '../../../shared/game/multiplayer.types';

interface UseShiyaRecallSoundParams {
  gameState: MultiplayerGameState | null;
  playShiya: () => void;
}

export function useShiyaRecallSound({
  gameState,
  playShiya,
}: UseShiyaRecallSoundParams) {
  useEffect(() => {
    const lastAction = (gameState as any)?.lastAction;
    if (lastAction === 'recall') {
      playShiya();
    }
  }, [gameState, playShiya]);
}