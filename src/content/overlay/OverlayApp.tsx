import React from 'react';
import { HudPill } from './HudPill';
import { LockoutOverlay } from './LockoutOverlay';
import { ToastBanner } from './ToastBanner';
import type { OverlayViewState } from '../../types';

interface OverlayAppProps {
  viewState: OverlayViewState | null;
  onPrimaryExit: (href: string) => void;
  onCloseTab: () => void;
  onOpenOptions: () => void;
  onDismissToast: () => void;
}

export const OverlayApp: React.FC<OverlayAppProps> = ({
  viewState,
  onPrimaryExit,
  onCloseTab,
  onOpenOptions,
  onDismissToast,
}) => {
  if (!viewState || !viewState.visible) {
    return null;
  }

  if (viewState.mode === 'locked') {
    return (
      <LockoutOverlay
        state={viewState}
        onPrimaryExit={onPrimaryExit}
        onCloseTab={onCloseTab}
        onOpenOptions={onOpenOptions}
      />
    );
  }

  if (viewState.mode === 'toast') {
    return <ToastBanner state={viewState} onDismiss={onDismissToast} />;
  }

  return <HudPill state={viewState} onOpenOptions={onOpenOptions} />;
};
