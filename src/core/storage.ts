import { STORAGE_KEYS } from './constants';
import {
  consumePlatformItem,
  createEmptySessionState,
  createEmptyStats,
  forceLockout,
  reconcileSessionState,
  recordBlockedAttempt,
  recordDmSafeOpen,
  resetSessionBuckets,
  rollStatsToToday,
  sanitizeSettings,
  type ConsumeResult,
} from './sessionEngine';
import type {
  PlatformId,
  ScrollBreakSessionState,
  ScrollBreakSettings,
  ScrollBreakStats,
} from '../types';

let mutationQueue: Promise<unknown> = Promise.resolve();

function notifyExtensionTabs(): void {
  try {
    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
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
  } catch {
    // Ignore outside extension pages/service worker
  }
}

function enqueueMutation<T>(fn: () => Promise<T>): Promise<T> {
  const next = mutationQueue.then(fn, fn);
  mutationQueue = next.catch(() => undefined);
  return next;
}

export async function getSettings(): Promise<ScrollBreakSettings> {
  const result = await chrome.storage.sync.get(STORAGE_KEYS.SETTINGS);
  return sanitizeSettings(result[STORAGE_KEYS.SETTINGS] as Partial<ScrollBreakSettings> | undefined);
}

export async function updateSettings(
  patch: Partial<ScrollBreakSettings>,
): Promise<ScrollBreakSettings> {
  return enqueueMutation(async () => {
    const current = await getSettings();
    const next = sanitizeSettings({
      ...current,
      ...patch,
      platforms: {
        ...current.platforms,
        ...(patch.platforms ?? {}),
      },
      hudPositions: {
        ...current.hudPositions,
        ...(patch.hudPositions ?? {}),
      },
    });
    await chrome.storage.sync.set({ [STORAGE_KEYS.SETTINGS]: next });

    // Reconcile live session immediately so changing limits (e.g. 5 -> 8) unlocks/locks active tabs without refresh.
    const session = await getSessionStateRaw();
    const { state: reconciled, changed } = reconcileSessionState(session, next, Date.now());
    if (changed) {
      await chrome.storage.local.set({ [STORAGE_KEYS.SESSION]: reconciled });
    }
    notifyExtensionTabs();
    return next;
  });
}

async function getSessionStateRaw(): Promise<ScrollBreakSessionState> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.SESSION);
  const stored = result[STORAGE_KEYS.SESSION] as Partial<ScrollBreakSessionState> | undefined;
  const fallback = createEmptySessionState(Date.now());
  return {
    unified: stored?.unified ?? fallback.unified,
    instagram: stored?.instagram ?? fallback.instagram,
    youtube: stored?.youtube ?? fallback.youtube,
  };
}

export async function getSessionState(
  settings?: ScrollBreakSettings,
): Promise<ScrollBreakSessionState> {
  const activeSettings = settings ?? (await getSettings());
  const raw = await getSessionStateRaw();
  const { state, changed } = reconcileSessionState(raw, activeSettings, Date.now());
  if (changed) {
    await chrome.storage.local.set({ [STORAGE_KEYS.SESSION]: state });
  }
  return state;
}

export async function getStats(): Promise<ScrollBreakStats> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.STATS);
  const stored = result[STORAGE_KEYS.STATS] as ScrollBreakStats | undefined;
  const base = stored ?? createEmptyStats(Date.now());
  const rolled = rollStatsToToday(base, Date.now());
  if (!stored || rolled !== base) {
    await chrome.storage.local.set({ [STORAGE_KEYS.STATS]: rolled });
  }
  return rolled;
}

export async function getFullSnapshot(): Promise<{
  settings: ScrollBreakSettings;
  session: ScrollBreakSessionState;
  stats: ScrollBreakStats;
}> {
  const settings = await getSettings();
  const [session, stats] = await Promise.all([getSessionState(settings), getStats()]);
  return { settings, session, stats };
}

export async function mutateConsumeItem(
  platform: PlatformId,
  itemId: string,
): Promise<ConsumeResult> {
  return enqueueMutation(async () => {
    const [settings, rawSession, rawStats] = await Promise.all([
      getSettings(),
      getSessionStateRaw(),
      getStats(),
    ]);
    const result = consumePlatformItem(
      rawSession,
      rawStats,
      settings,
      platform,
      itemId,
      Date.now(),
    );
    await chrome.storage.local.set({
      [STORAGE_KEYS.SESSION]: result.nextState,
      [STORAGE_KEYS.STATS]: result.nextStats,
    });
    return result;
  });
}

export async function mutateForceLockout(
  platform: PlatformId,
  reasonLabel: string,
): Promise<{ session: ScrollBreakSessionState; stats: ScrollBreakStats }> {
  return enqueueMutation(async () => {
    const [settings, rawSession, rawStats] = await Promise.all([
      getSettings(),
      getSessionStateRaw(),
      getStats(),
    ]);
    const { nextState, nextStats } = forceLockout(
      rawSession,
      rawStats,
      settings,
      platform,
      reasonLabel,
      Date.now(),
    );
    await chrome.storage.local.set({
      [STORAGE_KEYS.SESSION]: nextState,
      [STORAGE_KEYS.STATS]: nextStats,
    });
    notifyExtensionTabs();
    return { session: nextState, stats: nextStats };
  });
}

export async function mutateRecordBlockedAttempt(
  platform: PlatformId,
  reasonLabel: string,
): Promise<ScrollBreakStats> {
  return enqueueMutation(async () => {
    const rawStats = await getStats();
    const nextStats = recordBlockedAttempt(rawStats, platform, reasonLabel, Date.now());
    await chrome.storage.local.set({ [STORAGE_KEYS.STATS]: nextStats });
    return nextStats;
  });
}

export async function mutateRecordDmSafeOpen(label?: string): Promise<ScrollBreakStats> {
  return enqueueMutation(async () => {
    const rawStats = await getStats();
    const nextStats = recordDmSafeOpen(rawStats, label, Date.now());
    await chrome.storage.local.set({ [STORAGE_KEYS.STATS]: nextStats });
    return nextStats;
  });
}

export async function mutateResetSession(
  target: PlatformId | 'all' = 'all',
): Promise<{ session: ScrollBreakSessionState; stats: ScrollBreakStats }> {
  return enqueueMutation(async () => {
    const [rawSession, rawStats] = await Promise.all([getSessionStateRaw(), getStats()]);
    const { nextState, nextStats } = resetSessionBuckets(
      rawSession,
      rawStats,
      target,
      Date.now(),
    );
    await chrome.storage.local.set({
      [STORAGE_KEYS.SESSION]: nextState,
      [STORAGE_KEYS.STATS]: nextStats,
    });
    notifyExtensionTabs();
    return { session: nextState, stats: nextStats };
  });
}

export async function mutateResetStats(): Promise<ScrollBreakStats> {
  return enqueueMutation(async () => {
    const fresh = createEmptyStats(Date.now());
    await chrome.storage.local.set({ [STORAGE_KEYS.STATS]: fresh });
    return fresh;
  });
}

export function subscribeStorageChanges(onUpdate: () => void): () => void {
  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ) => {
    if (areaName === 'sync' && changes[STORAGE_KEYS.SETTINGS]) {
      onUpdate();
      return;
    }
    if (
      areaName === 'local' &&
      (changes[STORAGE_KEYS.SESSION] || changes[STORAGE_KEYS.STATS])
    ) {
      onUpdate();
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
