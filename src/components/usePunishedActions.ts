import { useCallback, useState } from 'react';
import { mutateResetSession, updateSettings } from '../core/storage';
import type {
  CounterMode,
  LimitMode,
  PlatformId,
  ScrollBreakSessionState,
  ScrollBreakSettings,
} from '../types';
import type { PendingPunishmentAction } from './PunishmentModal';

export function usePunishedActions(
  settings: ScrollBreakSettings,
  _session: ScrollBreakSessionState,
  onAfterMutate: () => Promise<void>,
) {
  const [pendingAction, setPendingAction] = useState<PendingPunishmentAction | null>(null);

  const clearPendingAction = useCallback(() => {
    setPendingAction(null);
  }, []);

  const requestResetSession = useCallback(
    (target: PlatformId | 'all') => {
      const targetLabel =
        target === 'all'
          ? 'all active session counters'
          : `${target === 'instagram' ? 'Instagram Reels' : 'YouTube Shorts'} session counter`;

      setPendingAction({
        title: 'RESET DAILY LIMIT',
        description: `You are trying to reset ${targetLabel}.`,
        confirmLabel: 'Reset Limit',
        onConfirm: async () => {
          await mutateResetSession(target);
          await onAfterMutate();
        },
      });
    },
    [onAfterMutate],
  );

  // Switching between Strict and Custom applies directly without friction gate.
  const requestLimitMode = useCallback((nextMode: LimitMode) => {
    void updateSettings({ limitMode: nextMode });
  }, []);

  // Adjusting the doomscroll cap slider/stepper/ticks applies directly without friction gate.
  const requestCustomLimit = useCallback((nextLimit: number) => {
    void updateSettings({ limitMode: 'custom', customLimit: nextLimit });
  }, []);

  const requestCooldownMinutes = useCallback(
    (nextMinutes: number) => {
      if (nextMinutes < settings.cooldownMinutes) {
        setPendingAction({
          title: 'SHORTEN TIME LIMIT',
          description: `Reducing cooldown / inactivity reset from ${settings.cooldownMinutes}m to ${nextMinutes}m relaxes your lockout.`,
          confirmLabel: `Set ${nextMinutes}m`,
          onConfirm: async () => {
            await updateSettings({ cooldownMinutes: nextMinutes });
          },
        });
        return;
      }

      void updateSettings({ cooldownMinutes: nextMinutes });
    },
    [settings.cooldownMinutes],
  );

  const requestToggleMaster = useCallback((nextEnabled: boolean) => {
    if (!nextEnabled) {
      setPendingAction({
        title: 'PAUSE GUARDRAIL',
        description: 'Pausing ScrollBreak disables all Reels and Shorts limits.',
        confirmLabel: 'Pause Guardrail',
        onConfirm: async () => {
          await updateSettings({ enabled: false });
        },
      });
      return;
    }

    void updateSettings({ enabled: true });
  }, []);

  const requestTogglePlatform = useCallback(
    (platform: PlatformId, nextEnabled: boolean) => {
      if (!nextEnabled) {
        const name = platform === 'instagram' ? 'Instagram Reels' : 'YouTube Shorts';
        setPendingAction({
          title: `DISABLE ${platform.toUpperCase()}`,
          description: `Turning off ${name} removes its session limit and lockout.`,
          confirmLabel: 'Disable Platform',
          onConfirm: async () => {
            await updateSettings({
              platforms: { ...settings.platforms, [platform]: false },
            });
          },
        });
        return;
      }

      void updateSettings({
        platforms: { ...settings.platforms, [platform]: true },
      });
    },
    [settings.platforms],
  );

  // Switching counter scope between Separate and Unified applies directly without friction gate.
  const requestCounterMode = useCallback(
    (nextMode: CounterMode) => {
      if (nextMode === settings.counterMode) return;
      void updateSettings({ counterMode: nextMode });
    },
    [settings.counterMode],
  );

  return {
    pendingAction,
    clearPendingAction,
    requestResetSession,
    requestLimitMode,
    requestCustomLimit,
    requestCooldownMinutes,
    requestToggleMaster,
    requestTogglePlatform,
    requestCounterMode,
  };
}
