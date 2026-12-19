import { useCallback, useState } from 'react';
import { getBucketSnapshot, getEffectiveLimit } from '../core/sessionEngine';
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
  session: ScrollBreakSessionState,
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

  const requestLimitMode = useCallback(
    (nextMode: LimitMode) => {
      const currentLimit = getEffectiveLimit(settings);
      const nextLimit = nextMode === 'strict' ? 5 : settings.customLimit;

      if (nextMode === 'custom' && nextLimit > currentLimit) {
        setPendingAction({
          title: 'RELAX DAILY LIMIT',
          description: `Switching from Strict (5) to Custom (${nextLimit}) raises your allowed daily cap.`,
          confirmLabel: 'Apply Cap',
          onConfirm: async () => {
            await updateSettings({ limitMode: 'custom' });
          },
        });
        return;
      }

      void updateSettings({ limitMode: nextMode });
    },
    [settings],
  );

  const requestCustomLimit = useCallback(
    (nextLimit: number) => {
      const currentLimit = getEffectiveLimit(settings);
      if (nextLimit > currentLimit) {
        setPendingAction({
          title: 'INCREASE DAILY LIMIT',
          description: `Raising your session cap from ${currentLimit} to ${nextLimit} requires completing the confession.`,
          confirmLabel: `Set Cap to ${nextLimit}`,
          onConfirm: async () => {
            await updateSettings({ limitMode: 'custom', customLimit: nextLimit });
          },
        });
        return;
      }

      void updateSettings({ limitMode: 'custom', customLimit: nextLimit });
    },
    [settings],
  );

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

  const requestCounterMode = useCallback(
    (nextMode: CounterMode) => {
      if (nextMode === settings.counterMode) return;
      const now = Date.now();
      const curIg = getBucketSnapshot(session, settings, 'instagram', now);
      const curYt = getBucketSnapshot(session, settings, 'youtube', now);
      const nextSettings: ScrollBreakSettings = { ...settings, counterMode: nextMode };
      const nextIg = getBucketSnapshot(session, nextSettings, 'instagram', now);
      const nextYt = getBucketSnapshot(session, nextSettings, 'youtube', now);

      const wouldRelaxQuota =
        (curIg.isLocked && !nextIg.isLocked) ||
        (curYt.isLocked && !nextYt.isLocked) ||
        nextIg.remaining > curIg.remaining ||
        nextYt.remaining > curYt.remaining;

      if (wouldRelaxQuota) {
        setPendingAction({
          title: 'CHANGE COUNTER SCOPE',
          description: `Switching to ${nextMode} counters grants additional remaining slots in this session.`,
          confirmLabel: `Switch to ${nextMode}`,
          onConfirm: async () => {
            await updateSettings({ counterMode: nextMode });
          },
        });
        return;
      }

      void updateSettings({ counterMode: nextMode });
    },
    [session, settings],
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
