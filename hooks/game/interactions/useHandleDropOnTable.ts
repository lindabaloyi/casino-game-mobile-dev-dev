import { useCallback } from 'react';
import { useModalManager } from '../ui/useModalManager';
import { useActionHandlers } from '../actions/useActionHandlers';

type ModalManager = ReturnType<typeof useModalManager>;
type ActionHandlers = ReturnType<typeof useActionHandlers>;

export function useHandleDropOnTable(
  modals: ModalManager,
  actionHandlers: ActionHandlers
) {
  return useCallback((card: any) => {
    modals.hideEndTurnButton();
    actionHandlers.handleTrail(card);
  }, [modals, actionHandlers]);
}