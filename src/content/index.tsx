import { DEFAULT_SETTINGS } from '../core/constants';
import { sendRuntimeMessage } from '../core/messaging';
import {
  createEmptySessionState,
  getBucketSnapshot,
} from '../core/sessionEngine';
import {
  getFullSnapshot,
  mutateConsumeItem,
  mutateForceLockout,
  mutateRecordBlockedAttempt,
  mutateRecordDmSafeOpen,
  subscribeStorageChanges,
} from '../core/storage';
import { createAdapterForHost } from './adapters/registry';
import { createShadowOverlayController } from './overlay/mountOverlay';
import type {
  BucketSnapshot,
  OverlayViewState,
  PlatformId,
  ScrollBreakSessionState,
  ScrollBreakSettings,
} from '../types';

async function bootstrapContentScript(): Promise<void> {
  let settings: ScrollBreakSettings = DEFAULT_SETTINGS;
  let session: ScrollBreakSessionState = createEmptySessionState(Date.now());

  const overlay = createShadowOverlayController({
    onPrimaryExit: (href: string) => {
      try {
        // Perform clean navigation to DMs or YouTube Home
        window.location.assign(href);
      } catch {
        window.location.href = href;
      }
    },
    onCloseTab: () => {
      void sendRuntimeMessage({ type: 'SCROLLBREAK_CLOSE_TAB' });
    },
    onOpenOptions: () => {
      void sendRuntimeMessage({ type: 'SCROLLBREAK_OPEN_OPTIONS' });
    },
  });

  const adapter = createAdapterForHost(window.location.hostname, {
    getSettings: () => settings,
    getSnapshot: (platform: PlatformId): BucketSnapshot =>
      getBucketSnapshot(session, settings, platform, Date.now()),
    consumeItem: async (platform: PlatformId, itemId: string) => {
      const res = await mutateConsumeItem(platform, itemId);
      session = res.nextState;
      return res;
    },
    forceLockout: async (platform: PlatformId, reasonLabel: string) => {
      const res = await mutateForceLockout(platform, reasonLabel);
      session = res.session;
      return getBucketSnapshot(session, settings, platform, Date.now());
    },
    recordBlockedAttempt: async (platform: PlatformId, reasonLabel: string) => {
      await mutateRecordBlockedAttempt(platform, reasonLabel);
    },
    recordDmSafeOpen: async (label?: string) => {
      await mutateRecordDmSafeOpen(label);
    },
    renderOverlay: (view: OverlayViewState) => {
      overlay.render(view);
    },
    hideOverlay: () => {
      overlay.hide();
    },
    navigateTo: (path: string) => {
      window.location.assign(path);
    },
  });

  if (!adapter) return;

  let isRefreshing = false;
  let queuedRefresh = false;

  const refreshFromStorage = async () => {
    if (isRefreshing) {
      queuedRefresh = true;
      return;
    }
    isRefreshing = true;
    try {
      const snap = await getFullSnapshot();
      settings = snap.settings;
      session = snap.session;
      adapter.onStateUpdated();
    } catch {
      // Extension context may be invalidated after an extension reload
    } finally {
      isRefreshing = false;
      if (queuedRefresh) {
        queuedRefresh = false;
        void refreshFromStorage();
      }
    }
  };

  // Load initial state before starting route evaluation so lockouts apply immediately
  const initial = await getFullSnapshot();
  settings = initial.settings;
  session = initial.session;

  const unsubscribe = subscribeStorageChanges(() => {
    void refreshFromStorage();
  });

  const handleRuntimeMessage = (message: { type?: string }) => {
    if (message?.type === 'SCROLLBREAK_SYNC_NOW') {
      void refreshFromStorage();
    }
  };
  chrome.runtime.onMessage.addListener(handleRuntimeMessage);

  const handleFocusOrVisible = () => {
    if (document.visibilityState === 'visible') {
      void refreshFromStorage();
    }
  };
  window.addEventListener('focus', handleFocusOrVisible);
  document.addEventListener('visibilitychange', handleFocusOrVisible);

  // Periodic tick to auto-unlock the exact second cooldown expires or inactivity timer resets
  const lifecycleTimer = window.setInterval(() => {
    const currentSnap = getBucketSnapshot(session, settings, adapter.platformId, Date.now());
    const hadLocked =
      (settings.counterMode === 'unified'
        ? session.unified.lockedUntil
        : session[adapter.platformId].lockedUntil) !== null;
    if (hadLocked && !currentSnap.isLocked) {
      void refreshFromStorage();
    }
  }, 1000);

  adapter.start();

  window.addEventListener('unload', () => {
    window.clearInterval(lifecycleTimer);
    window.removeEventListener('focus', handleFocusOrVisible);
    document.removeEventListener('visibilitychange', handleFocusOrVisible);
    chrome.runtime.onMessage.removeListener(handleRuntimeMessage);
    unsubscribe();
    adapter.destroy();
    overlay.destroy();
  });
}

void bootstrapContentScript();
