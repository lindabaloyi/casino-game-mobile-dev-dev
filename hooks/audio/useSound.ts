/**
 * useSound Hook
 * Provides gameplay sound effects using expo-audio.
 */

import { useCallback, useEffect, useRef } from 'react';
import {
  AudioPlayer,
  createAudioPlayer,
  setAudioModeAsync,
} from 'expo-audio';

interface SoundObjects {
  cardContact: AudioPlayer | null;
  capture: AudioPlayer | null;
  trail: AudioPlayer | null;
  button: AudioPlayer | null;
  shiya: AudioPlayer | null;
}

const CARD_CONTACT_SOUND = require('../../assets/sound effects/card contact sound effect.mp3');
const CAPTURE_SOUND = require('../../assets/sound effects/capture sound effect.mp3');
const TRAIL_SOUND = require('../../assets/sound effects/trailing sound effect.mp3');
const BUTTON_SOUND = require('../../assets/sound effects/buttons sound effect.mp3');
const SHIYA_SOUND = require('../../assets/sound effects/shiya.mp3');

export function useSound() {
  const soundsRef = useRef<SoundObjects>({
    cardContact: null,
    capture: null,
    trail: null,
    button: null,
    shiya: null,
  });

  const isLoadedRef = useRef(false);

  useEffect(() => {
    let disposed = false;

    const loadSounds = async () => {
      const created: AudioPlayer[] = [];

      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          interruptionMode: 'mixWithOthers',
        });

        if (disposed) return;

        const cardContact = createAudioPlayer(CARD_CONTACT_SOUND);
        created.push(cardContact);
        cardContact.volume = 0.5;

        const capture = createAudioPlayer(CAPTURE_SOUND);
        created.push(capture);
        capture.volume = 0.7;

        const trail = createAudioPlayer(TRAIL_SOUND);
        created.push(trail);
        trail.volume = 0.6;

        const button = createAudioPlayer(BUTTON_SOUND);
        created.push(button);
        button.volume = 0.5;

        const shiya = createAudioPlayer(SHIYA_SOUND);
        created.push(shiya);
        shiya.volume = 0.7;

        if (disposed) {
          created.forEach(player => player.remove());
          return;
        }

        soundsRef.current = {
          cardContact,
          capture,
          trail,
          button,
          shiya,
        };

        isLoadedRef.current = true;
      } catch (error) {
        created.forEach(player => player.remove());
        console.error('[useSound] Error loading sounds:', error);
      }
    };

    void loadSounds();

    return () => {
      disposed = true;
      isLoadedRef.current = false;

      const sounds = Object.values(soundsRef.current);
      soundsRef.current = {
        cardContact: null,
        capture: null,
        trail: null,
        button: null,
        shiya: null,
      };

      sounds.forEach(player => {
        if (player) {
          try {
            player.remove();
          } catch (error) {
            console.error('[useSound] Error cleaning up sound:', error);
          }
        }
      });
    };
  }, []);

  const playSound = useCallback(
    async (key: keyof SoundObjects, playbackRate = 1) => {
      const player = soundsRef.current[key];

      if (!isLoadedRef.current || !player || !player.isLoaded) {
        return;
      }

      try {
        if (key === 'trail') {
          player.setPlaybackRate(playbackRate, 'medium');
        }

        await player.seekTo(0);
        player.play();
      } catch (error) {
        console.error(`[useSound] Error playing ${key} sound:`, error);
      }
    },
    []
  );

  const playCardContact = useCallback(
    () => playSound('cardContact'),
    [playSound]
  );

  const playCapture = useCallback(
    () => playSound('capture'),
    [playSound]
  );

  const playTrail = useCallback(
    () => playSound('trail', 2),
    [playSound]
  );

  const playTableCardDrag = useCallback(
    () => playSound('cardContact'),
    [playSound]
  );

  const playButton = useCallback(
    () => playSound('button'),
    [playSound]
  );

  const playShiya = useCallback(
    () => playSound('shiya'),
    [playSound]
  );

  return {
    playCardContact,
    playCapture,
    playTrail,
    playTableCardDrag,
    playButton,
    playShiya,
  };
}

export default useSound;