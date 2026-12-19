import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { ModalSurface } from './core/ModalSurface';

export type OpponentExitReason = 'left' | 'disconnected';

interface OpponentExitModalProps {
  visible: boolean;
  reason: OpponentExitReason | null;
  onReturnToMenu: () => void;
}

export function OpponentExitModal({
  visible,
  reason,
  onReturnToMenu,
}: OpponentExitModalProps) {
  if (!reason) return null;

  const disconnected = reason === 'disconnected';

  return (
    <ModalSurface
      visible={visible}
      theme="red"
      title={disconnected ? 'Player Disconnected' : 'Player Left the Game'}
      subtitle="The game has ended"
      onClose={onReturnToMenu}
      closeOnOverlay={false}
      showCloseButton={false}
      maxWidth="sm"
    >
      <Text style={styles.message}>
        {disconnected
          ? 'Your opponent lost connection to the game.'
          : 'Your opponent has left the game.'}
      </Text>

      <Text style={styles.details}>
        You can return to the main menu to start or join another game.
      </Text>

      <TouchableOpacity
        style={styles.button}
        onPress={onReturnToMenu}
        accessibilityRole="button"
        accessibilityLabel="Return to Main Menu"
      >
        <Text style={styles.buttonText}>Return to Main Menu</Text>
      </TouchableOpacity>
    </ModalSurface>
  );
}

const styles = StyleSheet.create({
  message: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 10,
  },
  details: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 20,
  },
  button: {
    width: '100%',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 13,
    backgroundColor: '#dc3545',
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
  },
});

export default OpponentExitModal;
