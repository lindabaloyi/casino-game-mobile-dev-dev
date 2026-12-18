/**
 * GameBoard — orchestrator
 *
 * Single responsibility: wire data → callbacks → sub-components.
 * No styles, no layout logic, no UI primitives here.
 *
 * Sub-components own their own look:
 *   CornerTimer    — timer in top-right corner (non-intrusive)
 *   RoundIndicator — round number in top-left corner
 *   TurnStatusIndicator — turn status centered at top
 *   TableArea      — table drop zone + card display (loose cards + temp stacks)
 *   PlayerHandArea — scrollable draggable hand
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useGameNavigationBar } from '../../hooks/game/ui/useGameNavigationBar';
import { useRoundTransition } from '../../hooks/game/lifecycle/useRoundTransition';
import { useGameOverLifecycle } from '../../hooks/game/lifecycle/useGameOverLifecycle';
import { usePendingChoiceSync } from '../../hooks/game/lifecycle/usePendingChoiceSync';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { MultiplayerGameState as GameState } from '../../shared/game/multiplayer.types';
import type { OpponentDragState } from '../../hooks/multiplayer/opponents/useOpponentDrag';
import { useDrag } from '../../hooks/drag';
import { useDragOverlay } from '../../hooks/drag';
import { useModalManager } from '../../hooks/game/ui/useModalManager';
import { useGameActions } from '../../hooks/game/actions/useGameActions';
import { useGameBoardViewModel } from '../../hooks/game/view-model/useGameBoardViewModel';
import { useGameRound } from '../../hooks/game/state/useGameRound';
import { useGameBoardDerivedValues } from '../../hooks/game/view-model/useGameBoardDerivedValues';
import { useDragHandlers } from '../../hooks/game/interactions/useDragHandlers';
import { useActionHandlers } from '../../hooks/game/actions/useActionHandlers';
import { useGameBoardDropHandlers } from '../../hooks/game/interactions/useGameBoardDropHandlers';
import { useBuildTapHandler } from '../../hooks/game/interactions/useBuildTapHandler';
import { useHandleDropOnTable } from '../../hooks/game/interactions/useHandleDropOnTable';
import { useServerErrorVersion } from '../../hooks/game/interactions/useServerErrorVersion';
import { useGameBoardActionCallbacks } from '../../hooks/game/interactions/useGameBoardActionCallbacks';
import { usePendingDropCleanup } from '../../hooks/game/interactions/usePendingDropCleanup';
import { useShiyaRecallSound } from '../../hooks/game/interactions/useShiyaRecallSound';
import { useTableBounds } from '../../hooks/game/layout/useTableBounds';
import { useTurnTimer } from '../../hooks/game/timers/useTurnTimer';
import { useCaptureSound } from '../../hooks/audio/useCaptureSound';
import { useSound } from '../../hooks/audio/useSound';
import { useTournamentStatus } from '../../hooks/game';

import { TableArea } from '../table/TableArea';
import { PlayerHandArea } from './PlayerHandArea';
import { GameModals } from './GameModals';
import { GameBoardGameOver } from './GameBoardGameOver';
import { GameBoardPlayerMenu } from './GameBoardPlayerMenu';
import { DragGhost } from './DragGhost';
import { OpponentGhostCard } from './OpponentGhostCard';
import { ErrorBanner } from '../shared/ErrorBanner';
import { Card as TableCard } from '../../shared/game/types';
import { CornerTimer } from './CornerTimer';
import { RoundIndicator } from './RoundIndicator';
import { TurnStatusIndicator } from './TurnStatusIndicator';

// ── Types ─────────────────────────────────────────────────────────────────────

interface GameBoardProps {
  gameState: GameState;
  /** Game over data from server - ensures consistent modal display across clients */
  gameOverData?: {
    winner: number;
    finalScores: number[];
    capturedCards?: number[];
    tableCardsRemaining?: number;
    deckRemaining?: number;
    scoreBreakdowns?: any[];
    teamScoreBreakdowns?: any;
    isPartyMode?: boolean;
    // Tournament-specific props
    isTournamentMode?: boolean;
    playerStatuses?: { [playerId: string]: string };
    qualifiedPlayers?: string[];
    nextGameId?: number;
    nextPhase?: string;
    transitionType?: 'auto' | 'manual';
    countdownSeconds?: number;
    eliminatedPlayers?: string[];
    // Additional fields read by GameBoard
    gameType?: string;
    tournamentPhase?: string | null;
  } | null;
  playerNumber: number;
  sendAction: (action: { type: string; payload?: Record<string, unknown> }) => void;
  startNextRound?: () => void;
  onRestart?: () => void;
  onBackToMenu?: () => void;
  serverError?: { message: string } | null;
  onServerErrorClose?: () => void;
  /** Opponent's current drag state for ghost card rendering */
  opponentDrag?: OpponentDragState | null;
  /** Emit drag start event to server for broadcasting */
  emitDragStart?: (card: any, source: any, position: { x: number; y: number }) => void;
  /** Emit drag move event to server (throttled) */
  emitDragMove?: (card: any, position: { x: number; y: number }) => void;
  /** Emit drag end event to server */
  emitDragEnd?: (card: any, position: { x: number; y: number }, outcome: any, targetType?: any, targetId?: any) => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function GameBoard({
  gameState,
  gameOverData,
  playerNumber,
  sendAction,
  startNextRound,
  onRestart,
  onBackToMenu,
  serverError,
  onServerErrorClose,
  opponentDrag,
  emitDragStart,
  emitDragMove,
  emitDragEnd,
}: GameBoardProps) {
  // Local state
  const [dragVersion, setDragVersion] = useState(0);
  const errorVersion = useServerErrorVersion(serverError);


  // Effects

  useGameNavigationBar();

  // Core hooks
  const drag = useDrag();
  const dragOverlay = useDragOverlay();
  const modals = useModalManager();
  const actions = useGameActions(sendAction);


  // Tournament status for disqualified player detection
  const tournamentStatus = useTournamentStatus(gameState, playerNumber);

  // Computed display state
  const viewModel = useGameBoardViewModel(gameState, playerNumber);

  const {
    isMyTurn,
    myHand,
    table,
    tableVersion,
    playerCaptures,
    opponentCaptures,
    allPlayerCaptures,
    overlayStackId,
    extendingBuildId,
    playerCount,
    gameMode,
    isPartyMode,
  } = viewModel;

  const { getTableBounds } = useTableBounds(drag.dropBounds);
  const roundInfo = useGameRound(gameState);

  const { buildStacks, showTimer, capturedCardCounts } = useGameBoardDerivedValues({
    table,
    isMyTurn,
    gameState,
    gameOverData,
    roundInfo,
  });

  const {
    isDisqualified,
    setIsDisqualified,
    showTournamentWinner,
    setShowTournamentWinner,
    showMotorAchievement,
    setShowMotorAchievement,
    isGameOver,
    shouldShowStandardGameOver,
    isTournamentComplete,
    isLocalPlayerWinner,
    finalScore,
  } = useGameOverLifecycle({
    gameState,
    gameOverData,
    playerNumber,
  });
  // Turn timer - 20 second countdown
  const turnTimer = useTurnTimer({
    currentPlayer: gameState.currentPlayer,
    isMyTurn,
    gameOver: (gameState.gameOver || !!gameOverData) || false,
    modalVisible: modals.showPlayModal || modals.showStealModal,
    roundOver: roundInfo.isOver,
    onTimeout: () => {
      // KISS: Player disqualified if no move played within 20 seconds
      // End multiplayer game by signaling server, then mark local state
      actions.disqualify();
      setIsDisqualified(true);
    },
  });

  // Capture sound detection - plays sound when player captures cards
  useCaptureSound(gameState, playerNumber);

  // Sound effects for card contact (moved here to persist across drags)
  const { playCardContact, playTrail, playTableCardDrag, playButton, playShiya } = useSound();

  // Debug logging disabled for cleaner console

  usePendingDropCleanup({ gameState, table, playerNumber, dragOverlay });

  // KISS Round Transition Logic
    useRoundTransition({
    isOver: roundInfo.isOver,
    roundNumber: roundInfo.roundNumber,
    startNextRound,
  });

  // Note: Recall is now triggered via double-tap on teammate's capture pile
  // No modal needed - handled by handleRecallAttempt callback

  // Synchronize the capture-or-steal modal with server pendingChoice state
  usePendingChoiceSync({ gameState, playerNumber, modals });

  // Drag end wrapper
  const handleDragEndWrapper = () => {
    setDragVersion(v => v + 1);
  };

  useShiyaRecallSound({ gameState, playShiya });


  const { handleBuildTap } = useBuildTapHandler(gameState, playerNumber, modals);

  // Drag handlers
  // IMPORTANT: Use gameState.tableCards directly instead of table
  // to avoid stale closure issues with memoized selectors
  const dragHandlers = useDragHandlers({
    dragOverlay,
    dropBounds: drag.dropBounds,
    emitDragStart,
    emitDragMove,
    emitDragEnd,
    findCapturePileAtPoint: drag.findCapturePileAtPoint,
    findCardAtPoint: drag.findCardAtPoint,
    findTempStackAtPoint: drag.findTempStackAtPoint,
    playerNumber,
    actions,
    onDragEndWrapper: handleDragEndWrapper,
    openStealModal: modals.openStealModal,
    table: gameState.tableCards ?? [],
    onTableCardDragDrop: playTableCardDrag,
  });


  // Drag/drop action callbacks
  const {
    handleBuildStackDrop,
    handleTempStackDrop,
    handleTableCardDropOnCard,
    handleCapturedCardDragEnd,
    handleCaptureBuild,
    handleDropBuildToCapture,
    handleLooseCardDrop,
  } = useGameBoardDropHandlers({
    drag,
    dragOverlay,
    actions,
    modals,
    gameState,
    playerNumber,
    emitDragEnd,
  });
  // Action handlers
  // IMPORTANT: Use gameState.tableCards directly instead of table
  // to avoid stale closure issues with memoized selectors
  const actionHandlers = useActionHandlers(
    actions,
    modals,
    gameState.tableCards ?? [],
    playerNumber,
    dragHandlers.handleDragEnd,
    gameState.playerCount === 4,
    roundInfo.roundNumber,
    myHand as TableCard[],
    buildStacks
  );

  // ── Unified Drop Handler ─────────────────────────────────────────────────
  // All stack drops are forwarded to the server's smart router.
  // The router handles all business logic including:
  // - Steal validation (vs capture vs extend)
  // - Build value validation
  // - Ownership changes
  // This ensures the server has full authority over game rules.
  //
  // IMPORTANT: Use gameState.tableCards directly instead of table
  // to avoid stale closure issues where useMemo may lag behind gameState updates.

  const handleDropOnTable = useHandleDropOnTable(modals, actionHandlers);

  const {
    handleEndTurn,
    handleConfirmTempBuild,
    handlePlayAgain,
    handleQuitGame,
  } = useGameBoardActionCallbacks({
    gameState,
    actions,
    modals,
    onRestart,
    onBackToMenu,
  });
// Render
  return (
    <SafeAreaView style={styles.root}>
      {serverError && (
        <ErrorBanner
          message={serverError.message}
          onClose={onServerErrorClose}
        />
      )}

      {/* Corner timer - top right corner */}
      <CornerTimer
        timeRemaining={turnTimer.timeRemaining}
        visible={showTimer}
        isLowTime={turnTimer.isLowTime}
      />

      {/* Round indicator - top left corner */}
      <RoundIndicator round={gameState.round} />

      {/* Turn status - centered at top */}
      <TurnStatusIndicator
        currentPlayer={gameState.currentPlayer}
        playerNumber={playerNumber}
        playerCount={gameState.playerCount}
        isPartyMode={isPartyMode}
      />

      <TableArea
        tableCards={table}
        tableVersion={tableVersion}
        isMyTurn={isMyTurn}
        playerNumber={playerNumber}
        // Party mode for team colors - determine from gameMode
        // For 4-player: pass isPartyMode to determine team rendering
        isPartyMode={isPartyMode}
        currentPlayerIndex={gameState.currentPlayer}
        // Use gameMode from viewModel
        gameMode={gameMode}
        tableRef={drag.tableRef}
        onTableLayout={drag.onTableLayout}
        registerCard={drag.registerCard}
        unregisterCard={drag.unregisterCard}
        registerTempStack={drag.registerTempStack}
        unregisterTempStack={drag.unregisterTempStack}
        registerBuildStack={drag.registerBuildStack}
        unregisterBuildStack={drag.unregisterBuildStack}
        findCardAtPoint={drag.findCardAtPoint}
        findTempStackAtPoint={drag.findTempStackAtPoint}
        findBuildStackAtPoint={drag.findBuildStackAtPoint}
        onTableCardDropOnCard={handleTableCardDropOnCard}
        onDropOnBuildStack={(card, stackId, owner, source) => handleBuildStackDrop(card, stackId, owner, source || 'table')}
        onDropOnTempStack={(card, stackId, source) => handleTempStackDrop(card, stackId, source || 'table')}
        onTableDragStart={dragHandlers.handleTableDragStart}
        onTableDragMove={dragHandlers.handleDragMove}
        onTableDragEnd={dragHandlers.handleTableDragEnd}
        overlayStackId={overlayStackId}
        onAcceptTemp={actionHandlers.handleAcceptClick}
        onCancelTemp={actions.cancelTemp}
        onCapture={actionHandlers.handleCapture}
        playerCaptures={playerCaptures}
        opponentCaptures={opponentCaptures}
        playerCount={playerCount}
        allPlayerCaptures={allPlayerCaptures}
        registerCapturedCard={(bounds) => drag.registerCapturedCard(playerNumber, bounds)}
        unregisterCapturedCard={drag.unregisterCapturedCard}
        onCapturedCardDragStart={dragHandlers.handleCapturedDragStart}
        onCapturedCardDragMove={dragHandlers.handleDragMove}
        onCapturedCardDragEnd={handleCapturedCardDragEnd}
        onCaptureBuild={handleCaptureBuild}
        findCapturePileAtPoint={drag.findCapturePileAtPoint}
        registerCapturePile={drag.registerCapturePile}
        unregisterCapturePile={drag.unregisterCapturePile}
        onDropToCapture={actions.dropToCapture}
        onDropBuildToCapture={handleDropBuildToCapture}
        extendingBuildId={extendingBuildId}
        onExtendBuild={actionHandlers.handleExtendBuild}
        onAcceptExtend={actionHandlers.handleExtendAcceptClick}
        onDeclineExtend={actionHandlers.handleDeclineExtend}
        playerHand={myHand}
        opponentDrag={opponentDrag}
        // Disable only the temp stack overlay when action buttons are shown in player hand
        // ExtensionOverlay should still show when extendingBuildId is set
        disableOverlays={!!overlayStackId}
        onBuildTap={handleBuildTap}
        onPlayButtonSound={playButton}
        onCardPlayed={playCardContact}
        pendingDropCard={dragOverlay.pendingDropCard}
        pendingDropSource={dragOverlay.pendingDropSource}
      />

      <PlayerHandArea
        key={`playerHand-${errorVersion}-${dragVersion}`}
        hand={myHand}
        isMyTurn={isMyTurn}
        playerNumber={playerNumber}
        dropBounds={drag.dropBounds}
        findCardAtPoint={drag.findCardAtPoint}
        findTempStackAtPoint={drag.findTempStackAtPoint}
        findBuildStackAtPoint={drag.findBuildStackAtPoint}
        tableCards={table}
        onDropOnBuildStack={handleBuildStackDrop}
        onDropOnTempStack={handleTempStackDrop}
        onDropOnLooseCard={handleLooseCardDrop}
        onDropOnTable={handleDropOnTable}
        onDragStart={dragHandlers.handleHandDragStart}
        onDragMove={dragHandlers.handleDragMove}
        onDragEnd={dragHandlers.handleDragEnd}
        opponentDrag={opponentDrag}
        // Optimistic UI: pass pending drop state to hide cards immediately after drop
        pendingDropCard={dragOverlay.pendingDropCard}
        pendingDropSource={dragOverlay.pendingDropSource}
        // Stack action props for action strip in hand area
        activeStackId={overlayStackId || extendingBuildId}
        activeStackType={overlayStackId ? 'temp_stack' : (extendingBuildId ? 'extend_build' : null)}
        onAcceptStack={overlayStackId ? actionHandlers.handleAcceptClick : (extendingBuildId ? actionHandlers.handleExtendAcceptClick : undefined)}
        onCancelStack={overlayStackId ? actions.cancelTemp : (extendingBuildId ? actionHandlers.handleDeclineExtend : undefined)}
        showEndTurnButton={modals.showEndTurnButton}
        onEndTurn={handleEndTurn}
        // Sound effect for card contact
        onCardContact={playCardContact}
        // Sound effect for trail
        onTrailSound={playTrail}
        // Sound effect for button clicks
        onPlayButtonSound={playButton}
        // Game state for party mode
        gameState={gameState}
        currentPlayer={gameState.currentPlayer}
        // Shiya button
        pendingShiya={gameState.pendingShiya}
        onShiya={(recallId: string) => {
          playShiya();  // Play sound immediately when Shiya button is pressed
          actions.recall(recallId);
        }}
      />

      <DragGhost
        draggingCard={dragOverlay.draggingCard}
        ghostStyle={dragOverlay.ghostStyle}
      />

      {/* Opponent ghost card — only render when there's an actual card to show.
          The extra `opponentDrag?.card` check narrows `opponentDrag.card`
          from `Card | null` to `Card`, so the prop type matches. */}
      {opponentDrag?.isDragging && opponentDrag?.card && (
        <OpponentGhostCard
          card={opponentDrag.card}
          position={opponentDrag.position}
          tableBounds={getTableBounds()}
          targetType={opponentDrag.targetType}
          targetId={opponentDrag.targetId}
          cardPositions={drag.cardPositions.current}
          stackPositions={drag.tempStackPositions.current}
          capturePositions={drag.capturePilePositions.current}
        />
      )}

      <GameModals
        showPlayModal={modals.showPlayModal}
        selectedTempStack={modals.selectedTempStack}
        playerHand={myHand as TableCard[]}
        teamCapturedBuilds={gameState.teamCapturedBuilds}
        playerNumber={playerNumber}
        players={gameState.players}
        onConfirmPlay={actionHandlers.handleConfirmPlay}
        onCancelPlay={modals.closePlayModal}
        onPlayButtonSound={playButton}
        showStealModal={modals.showStealModal}
        stealTargetCard={modals.stealTargetCard}
        stealTargetStack={modals.stealTargetStack}
        onConfirmSteal={() => actionHandlers.handleConfirmSteal(myHand as TableCard[])}
        onCancelSteal={modals.closeStealModal}
        onStealCompleted={modals.onStealCompleted}
        // Pass game state for modals that need it
        playerCount={gameState.playerCount}
        isPartyMode={isPartyMode}
        // Confirm temp build modal (double-click)
        showConfirmTempBuild={modals.showConfirmTempBuild}
        confirmTempBuildStack={modals.confirmTempBuildStack}
        onConfirmTempBuild={handleConfirmTempBuild}
        onCancelConfirmTempBuild={modals.closeConfirmTempBuildModal}
        // Extend build modal
        showExtendModal={modals.showExtendModal}
        extendTargetBuild={modals.extendTargetBuild}
        onConfirmExtend={actionHandlers.handleConfirmExtendAccept}
        onDeclineExtend={actionHandlers.handleCancelExtendAccept}
        onPlayButtonSoundExtend={playButton}
        // Capture or steal modal
        showCaptureOrStealModal={modals.showCaptureOrStealModal}
        captureOrStealCard={modals.captureOrStealData?.card}
        captureOrStealBuildValue={modals.captureOrStealData?.buildValue}
        captureOrStealBuildCards={modals.captureOrStealData?.buildCards}
        captureOrStealExtendedTarget={modals.captureOrStealData?.extendedTarget}
        captureOrStealShowStealOnly={modals.captureOrStealData?.showStealOnly}
        onConfirmCapture={() => modals.captureOrStealData && actionHandlers.handleConfirmCaptureChoice(modals.captureOrStealData)}
        onConfirmExtendChoice={() => modals.captureOrStealData && actionHandlers.handleConfirmExtendChoice(modals.captureOrStealData)}
        onCancelCaptureOrSteal={modals.closeCaptureOrStealModal}
        // Disqualified player modal (tournament)
        showDisqualifiedModal={tournamentStatus.isEliminated}
        // Get the player's playerId to access tournament data
        disqualifiedPlayerIndex={playerNumber}
        disqualifiedTournamentScore={(() => {
          // Get playerId from gameState.players array
          const playerId = gameState.players?.[playerNumber]?.id;
          return playerId ? tournamentStatus.tournamentScores[playerId] ?? 0 : 0;
        })()}
        disqualifiedFinalRank={Object.values(tournamentStatus.playerStatuses).filter(s => s === 'ELIMINATED' || s === 'ACTIVE').length}
        disqualifiedTotalPlayers={Object.keys(tournamentStatus.playerStatuses).length}
        disqualifiedEliminationRound={tournamentStatus.tournamentPhase ?? 'Qualifying'}
        disqualifiedRoundsSurvived={tournamentStatus.tournamentRound - 1}
        onReturnToLobby={onBackToMenu}
        onWatchTournament={() => {
          // Keep watching as spectator
        }}
      />

      {/* Recall is triggered via double-tap on teammate's capture pile - no modal needed */}

      <GameBoardGameOver
        gameState={gameState}
        gameOverData={gameOverData}
        playerNumber={playerNumber}
        capturedCardCounts={capturedCardCounts}
        isPartyMode={isPartyMode}
        shouldShowStandardGameOver={shouldShowStandardGameOver}
        isTournamentComplete={isTournamentComplete}
        isLocalPlayerWinner={isLocalPlayerWinner}
        showTournamentWinner={showTournamentWinner}
        setShowTournamentWinner={setShowTournamentWinner}
        showMotorAchievement={showMotorAchievement}
        setShowMotorAchievement={setShowMotorAchievement}
        finalScore={finalScore}
        onTransitionToNextGame={() => {
          if (gameOverData?.nextGameId) {
            sendAction({ type: 'join-tournament-game', payload: { gameId: gameOverData.nextGameId } });
          }
        }}
        onPlayAgain={onRestart ? handlePlayAgain : undefined}
        onBackToMenu={onBackToMenu}
      />
      {/* Home Menu Button - Bottom left corner */}
      <GameBoardPlayerMenu
        playerNumber={playerNumber}
        players={gameState.players || []}
        onQuitGame={handleQuitGame}
      />
    </SafeAreaView>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#1B5E20',
    paddingTop: 0, // Removed - indicators now integrated onto board
  },
});

// ── Exports ────────────────────────────────────────────────────────────────────

export default GameBoard;









