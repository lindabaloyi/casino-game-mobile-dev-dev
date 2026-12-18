import { useEffect } from 'react';
import * as NavigationBar from 'expo-navigation-bar';

/**
 * Keeps the Android navigation bar hidden while the game is mounted.
 * Restores visibility when the game screen unmounts.
 */
export function useGameNavigationBar(): void {
  useEffect(() => {
    const setupNavBar = async () => {
      try {
        await NavigationBar.setVisibilityAsync('hidden');
      } catch (error) {
        console.error('[GameBoard] Error hiding navigation bar:', error);
      }
    };

    setupNavBar();

    return () => {
      NavigationBar.setVisibilityAsync('visible').catch(() => {});
    };
  }, []);
}
