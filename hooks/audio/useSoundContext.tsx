/**
 * SoundContext
 * Provides global background music controls across navigation.
 *
 * BASE_VOLUME: 0.3
 * IN_GAME_VOLUME_SCALE: 0.33
 */

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from 'react';
import {
  AudioPlayer,
  createAudioPlayer,
  setAudioModeAsync,
} from 'expo-audio';

const BACKGROUND_MUSIC = require('../../assets/sound effects/background sound official.m4a');

const BASE_VOLUME = 0.3;
const IN_GAME_VOLUME_SCALE = 0.33;

interface SoundContextValue {
  isMusicPlaying: boolean;
  isMusicMuted: boolean;
  isInGame: boolean;
  toggleMusicMute: () => void;
  startMusic: () => void;
  stopMusic: () => void;
  setInGameMode: (inGame: boolean) => void;
}

const SoundContext = createContext<SoundContextValue | null>(null);

export function useSoundContext() {
  const context = useContext(SoundContext);

  if (!context) {
    throw new Error('useSoundContext must be used within SoundProvider');
  }

  return context;
}

interface SoundProviderProps {
  children: React.ReactNode;
}

export function SoundProvider({ children }: SoundProviderProps) {
  const backgroundMusicRef = useRef<AudioPlayer | null>(null);
  const isLoadedRef = useRef(false);

  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [isMusicMuted, setIsMusicMuted] = useState(true);
  const [isInGame, setIsInGame] = useState(false);

  const startMusic = useCallback(async () => {
    if (isLoadedRef.current) {
      return;
    }

    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        interruptionMode: 'mixWithOthers',
      });

      if (isLoadedRef.current) {
        return;
      }

      const player = createAudioPlayer(BACKGROUND_MUSIC);
      player.loop = true;
      player.volume = isMusicMuted
        ? 0
        : BASE_VOLUME * (isInGame ? IN_GAME_VOLUME_SCALE : 1);

      backgroundMusicRef.current = player;
      isLoadedRef.current = true;

      player.play();
      setIsMusicPlaying(true);
    } catch (error) {
      console.error('[SoundContext] Error starting background music:', error);
    }
  }, [isMusicMuted, isInGame]);

  const stopMusic = useCallback(async () => {
    const player = backgroundMusicRef.current;

    if (!player) {
      isLoadedRef.current = false;
      setIsMusicPlaying(false);
      return;
    }

    backgroundMusicRef.current = null;
    isLoadedRef.current = false;
    setIsMusicPlaying(false);

    try {
      player.pause();
      player.remove();
    } catch (error) {
      console.error('[SoundContext] Error stopping background music:', error);
    }
  }, []);

  const setInGameMode = useCallback(
    (inGame: boolean) => {
      setIsInGame(inGame);

      const player = backgroundMusicRef.current;
      if (!isLoadedRef.current || !player) return;

      player.volume = isMusicMuted
        ? 0
        : BASE_VOLUME * (inGame ? IN_GAME_VOLUME_SCALE : 1);
    },
    [isMusicMuted]
  );

  const toggleMusicMute = useCallback(() => {
    const newMuted = !isMusicMuted;
    setIsMusicMuted(newMuted);

    const player = backgroundMusicRef.current;
    if (!isLoadedRef.current || !player) return;

    player.volume = newMuted
      ? 0
      : BASE_VOLUME * (isInGame ? IN_GAME_VOLUME_SCALE : 1);
  }, [isMusicMuted, isInGame]);

  useEffect(() => {
    return () => {
      const player = backgroundMusicRef.current;
      backgroundMusicRef.current = null;
      isLoadedRef.current = false;

      if (player) {
        try {
          player.pause();
          player.remove();
        } catch (error) {
          console.error('[SoundContext] Error cleaning up music:', error);
        }
      }
    };
  }, []);

  return (
    <SoundContext.Provider
      value={{
        isMusicPlaying,
        isMusicMuted,
        isInGame,
        toggleMusicMute,
        startMusic,
        stopMusic,
        setInGameMode,
      }}
    >
      {children}
    </SoundContext.Provider>
  );
}

export default SoundProvider;