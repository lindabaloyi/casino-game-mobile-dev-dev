/**
 * disqualify
 * Ends the game immediately when a player fails to make a move within the 20-second timer.
 * 
 * KISS: No calculations of points, no winner determination, no turn advancement.
 * Simply marks the game as over and broadcasts game-over to all players.
 * 
 * @param {object} state - Current game state
 * @param {object} payload - Empty payload
 * @param {number} playerIndex - Player index triggering disqualification
 * @returns {object} New game state with gameOver = true
 */
function disqualify(state, payload, playerIndex) {
  console.log(`[disqualify] Player ${playerIndex} disqualified after 20-second timer expiry`);
  
  const newState = {
    ...state,
    gameOver: true,
    // Minimal state change - just mark game over
    // No score calculations, no winner determination
  };
  
  console.log(`[disqualify] Game over marked for game ${state.gameId || 'unknown'}`);
  return newState;
}

module.exports = disqualify;