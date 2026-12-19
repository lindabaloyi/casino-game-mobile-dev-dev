
/**
 * Online Play Screen - Simplified for Private Rooms
 *
 * Clean separation:
 * - useSocketConnection: connection lifecycle
 * - useRoom: room lifecycle (create/join/leave)
 * - useGameStateSync: canonical multiplayer game state
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  StyleSheet,
  BackHandler,
  Clipboard,
  Alert,
  View,
  Text,
  ActivityIndicator,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Lobby } from '../components/lobby/Lobby';
import { GameRoomContainer } from '../components/lobby/GameRoomContainer';
import { ErrorScreen } from '../components/lobby/ErrorScreen';
import { OpponentExitModal } from '../components/modals/OpponentExitModal';
import type { OpponentExitReason } from '../components/modals/OpponentExitModal';
import {
  useSocketConnection,
  useOpponentDrag,
  useRoom,
  useGameStateSync,
} from '../hooks/multiplayer';
import { useSoundContext } from '../hooks/audio';
import { MODE_CONFIG, GameMode } from '../utils/modeConfig';

export const options = {
  headerShown: false,
};

export default function OnlinePlayScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; roomCode?: string }>();
  const mode = (params.mode as GameMode) || 'party';
  const roomCodeParam = params.roomCode || null;
  const modeConfig = MODE_CONFIG[mode];

  // Server action error state
  const [error, setError] = useState<string | null>(null);
  const [opponentExitReason, setOpponentExitReason] = useState<OpponentExitReason | null>(null);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  useEffect(() => {
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)');
      }
      return true;
    });

    return () => backHandler.remove();
  }, [router]);

  const { setInGameMode } = useSoundContext();

  // Connection - handles both public matchmaking and private room detection
  const { socket, isConnected } = useSocketConnection({
    mode,
    roomCode: roomCodeParam,
  });

  // Listen for rejected game actions from the server
  useEffect(() => {
    if (!socket) return;

    const handleGameActionError = (data: { message: string }) => {
      console.warn('[OnlinePlay] Game action rejected:', data.message);
      setError(data.message || 'Invalid move. Please try again.');
    };

    socket.on('game-action-error', handleGameActionError);

    return () => {
      socket.off('game-action-error', handleGameActionError);
    };
  }, [socket]);

  // Room - handles room lifecycle (create/join/leave)
  const room = useRoom(socket, { roomCode: roomCodeParam });

  // Game state - listens for game-start, game-update
  const game = useGameStateSync(socket);

  // Notify the remaining player when an opponent leaves a normal game.
  // Tournament behavior is intentionally unchanged.
  useEffect(() => {
    if (!socket || mode === 'tournament') return;

    const handleGameAborted = (data?: {
      leavingSocketId?: string;
      reason?: string;
    }) => {
      // The player who chose to leave already navigates away locally.
      if (data?.leavingSocketId === socket.id) return;

      if (data?.reason === 'player-left') {
        setOpponentExitReason('left');
      }
    };

    const handlePlayerDisconnected = () => {
      setOpponentExitReason('disconnected');
    };

    socket.on('game-aborted', handleGameAborted);
    socket.on('player-disconnected', handlePlayerDisconnected);

    return () => {
      socket.off('game-aborted', handleGameAborted);
      socket.off('player-disconnected', handlePlayerDisconnected);
    };
  }, [socket, mode]);

  const opponentDrag = useOpponentDrag(socket);

  useEffect(() => {
    if (game.gameState != null) {
      setInGameMode(true);
    } else {
      setInGameMode(false);
    }
  }, [game.gameState, setInGameMode]);

  const handleCopyRoomCode = () => {
    const code = roomCodeParam || room.room.roomCode;
    if (code) {
      Clipboard.setString(code);
      Alert.alert('Copied!', `Room code "${code}" copied to clipboard`);
    }
  };

  // Not connected - show connecting
  if (!isConnected) {
    return (
      <View style={styles.container}>
        <View style={styles.connectingCard}>
          <ActivityIndicator size="large" color="#FFD700" />
          <Text style={styles.connectingTitle}>Connecting...</Text>
          <Text style={styles.connectingSubtitle}>
            {roomCodeParam
              ? 'Joining private room...'
              : modeConfig.connectingSubtitle}
          </Text>
        </View>
      </View>
    );
  }

  // Room error
  if (room.error) {
    return <ErrorScreen type="error" message={room.error} />;
  }

  // Private room - show lobby while waiting for players
  if (
    roomCodeParam &&
    (room.room.status === 'waiting' || room.room.status === 'ready')
  ) {
    return (
      <Lobby
        mode={mode}
        modeConfig={modeConfig}
        socket={socket}
        playersInLobby={room.room.playerCount}
        isConnected={true}
        onCopyRoomCode={handleCopyRoomCode}
        roomCode={roomCodeParam}
      />
    );
  }

  // No game state - show lobby
  if (!game.gameState) {
    return (
      <Lobby
        mode={mode}
        modeConfig={modeConfig}
        socket={socket}
        playersInLobby={0}
        isConnected={true}
        onCopyRoomCode={handleCopyRoomCode}
      />
    );
  }

  if (game.playerNumber == null) {
    return (
      <View style={styles.container}>
        <View style={styles.connectingCard}>
          <ActivityIndicator size="large" color="#FFD700" />
          <Text style={styles.connectingTitle}>Preparing game...</Text>
        </View>
      </View>
    );
  }

  // Game state exists - show game board
  return (
    <>
      <GameRoomContainer
      gameState={game.gameState}
      gameOverData={game.gameOverData}
      playerNumber={game.playerNumber}
      sendAction={game.sendAction}
      startNextRound={() => {}}
      onRestart={() => {
        game.requestSync();
      }}
      onBackToMenu={() => {
        socket?.emit('leave-game');
        router.replace('/(tabs)');
      }}
      error={error}
      clearError={clearError}
      opponentDrag={opponentDrag?.opponentDrag}
      emitDragStart={opponentDrag?.emitDragStart}
      emitDragMove={opponentDrag?.emitDragMove}
      emitDragEnd={opponentDrag?.emitDragEnd}
    />
      <OpponentExitModal
        visible={opponentExitReason !== null}
        reason={opponentExitReason}
        onReturnToMenu={() => {
          setOpponentExitReason(null);
          router.replace('/(tabs)');
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f4d0f',
  },
  connectingCard: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  connectingTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFD700',
    marginTop: 20,
  },
  connectingSubtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.7)',
    marginTop: 8,
  },
});



