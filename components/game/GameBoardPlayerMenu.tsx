import React, { useCallback } from 'react';
import { useOpponentInfo } from '../../hooks/multiplayer';
import { HomeMenuButton } from './HomeMenuButton';
import { OpponentProfileModal } from '../modals/OpponentProfileModal';

type HomeMenuButtonProps = React.ComponentProps<typeof HomeMenuButton>;

type GameBoardPlayerMenuProps = Pick<
  HomeMenuButtonProps,
  'playerNumber' | 'players' | 'onQuitGame'
>;

export function GameBoardPlayerMenu(props: GameBoardPlayerMenuProps) {
  const opponentInfo = useOpponentInfo();

  const handleOpponentPress = useCallback((playerIndex: number) => {
    opponentInfo.selectOpponent(playerIndex, props.players || []);
  }, [opponentInfo, props.players]);

  const handleSendFriendRequest = useCallback(async () => {
    await opponentInfo.sendFriendRequest();
  }, [opponentInfo]);

  const opponentId = opponentInfo.selectedOpponent?.userId;

  return (
    <>
      <HomeMenuButton
        {...props}
        onOpponentPress={handleOpponentPress}
      />

      <OpponentProfileModal
        visible={opponentInfo.isModalVisible}
        opponent={opponentInfo.selectedOpponent}
        isFriend={opponentInfo.isFriend(opponentId)}
        isPendingRequest={opponentInfo.isPendingRequest(opponentId)}
        isLoading={opponentInfo.isLoadingFriendRequest}
        onClose={opponentInfo.closeModal}
        onSendFriendRequest={handleSendFriendRequest}
      />
    </>
  );
}
