import { DEFAULT_SETTINGS, STORAGE_KEYS } from '../core/constants';
import {
  getSettings,
  mutateResetSession,
  getSessionState,
  getStats,
} from '../core/storage';
import { reconcileSessionState, sanitizeSettings } from '../core/sessionEngine';
import type { RuntimeMessage } from '../types';

chrome.runtime.onInstalled.addListener(async () => {
  const existingSync = await chrome.storage.sync.get(STORAGE_KEYS.SETTINGS);
  if (!existingSync[STORAGE_KEYS.SETTINGS]) {
    await chrome.storage.sync.set({ [STORAGE_KEYS.SETTINGS]: DEFAULT_SETTINGS });
  } else {
    const cleaned = sanitizeSettings(
      existingSync[STORAGE_KEYS.SETTINGS] as Partial<typeof DEFAULT_SETTINGS>,
    );
    await chrome.storage.sync.set({ [STORAGE_KEYS.SETTINGS]: cleaned });
  }
  await Promise.all([getSessionState(), getStats()]);
});

function broadcastSyncToTargetTabs(): void {
  chrome.tabs
    .query({})
    .then((tabs) => {
      for (const tab of tabs) {
        if (typeof tab.id === 'number') {
          chrome.tabs
            .sendMessage(tab.id, { type: 'SCROLLBREAK_SYNC_NOW' })
            .catch(() => undefined);
        }
      }
    })
    .catch(() => undefined);
}

chrome.storage.onChanged.addListener(async (changes, areaName) => {
  if (areaName === 'sync' && changes[STORAGE_KEYS.SETTINGS]) {
    const nextSettings = sanitizeSettings(
      changes[STORAGE_KEYS.SETTINGS].newValue as Partial<typeof DEFAULT_SETTINGS>,
    );
    const currentSession = await getSessionState(nextSettings);
    const { state, changed } = reconcileSessionState(currentSession, nextSettings, Date.now());
    if (changed) {
      await chrome.storage.local.set({ [STORAGE_KEYS.SESSION]: state });
    }
    broadcastSyncToTargetTabs();
    return;
  }

  if (areaName === 'local' && changes[STORAGE_KEYS.SESSION]) {
    broadcastSyncToTargetTabs();
  }
});

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage, sender, sendResponse) => {
    if (!message || typeof message !== 'object') return false;

    if (message.type === 'SCROLLBREAK_CLOSE_TAB') {
      const tabId = sender.tab?.id;
      if (typeof tabId === 'number') {
        chrome.tabs.remove(tabId).catch(() => undefined);
      }
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === 'SCROLLBREAK_OPEN_OPTIONS') {
      chrome.runtime.openOptionsPage().catch(() => undefined);
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === 'SCROLLBREAK_RESET_SESSION') {
      mutateResetSession(message.platform ?? 'all')
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    void getSettings();
    return false;
  },
);
