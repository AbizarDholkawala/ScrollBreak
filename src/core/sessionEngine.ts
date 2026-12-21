import {
  DEFAULT_SETTINGS,
  LIMIT_STEP,
  MAX_COOLDOWN_MINUTES,
  MAX_LIMIT,
  MIN_COOLDOWN_MINUTES,
  MIN_LIMIT,
  STRICT_LIMIT,
} from './constants';
import type {
  ActivityEvent,
  BucketSnapshot,
  DailyStats,
  PlatformId,
  ScrollBreakSessionState,
  ScrollBreakSettings,
  ScrollBreakStats,
  SessionBucket,
} from '../types';

export function getLocalDateKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  return getLocalDateKey(dt.getTime());
}

function isValidHudPosition(value: unknown): value is ScrollBreakSettings['hudPosition'] {
  return (
    value === 'top-right' ||
    value === 'top-left' ||
    value === 'bottom-left' ||
    value === 'bottom-right'
  );
}

function snapCustomLimit(value: number): number {
  const num = Number.isFinite(value) ? value : DEFAULT_SETTINGS.customLimit;
  const clamped = Math.min(MAX_LIMIT, Math.max(MIN_LIMIT, num));
  return Math.min(MAX_LIMIT, Math.max(MIN_LIMIT, Math.round(clamped / LIMIT_STEP) * LIMIT_STEP));
}

export function sanitizeSettings(
  partial?: Partial<ScrollBreakSettings> | null,
): ScrollBreakSettings {
  const merged: ScrollBreakSettings = {
    ...DEFAULT_SETTINGS,
    ...(partial ?? {}),
    platforms: {
      ...DEFAULT_SETTINGS.platforms,
      ...(partial?.platforms ?? {}),
    },
    hudPositions: {
      ...DEFAULT_SETTINGS.hudPositions,
      ...(partial?.hudPositions ?? {}),
    },
  };

  merged.customLimit = snapCustomLimit(Number(merged.customLimit) || DEFAULT_SETTINGS.customLimit);
  merged.cooldownMinutes = Math.min(
    MAX_COOLDOWN_MINUTES,
    Math.max(
      MIN_COOLDOWN_MINUTES,
      Math.round(Number(merged.cooldownMinutes) || DEFAULT_SETTINGS.cooldownMinutes),
    ),
  );
  merged.preWarningThreshold = Math.min(
    4,
    Math.max(1, Math.round(Number(merged.preWarningThreshold) || DEFAULT_SETTINGS.preWarningThreshold)),
  );

  if (merged.limitMode !== 'strict' && merged.limitMode !== 'custom') {
    merged.limitMode = DEFAULT_SETTINGS.limitMode;
  }
  if (merged.counterMode !== 'unified' && merged.counterMode !== 'separate') {
    merged.counterMode = DEFAULT_SETTINGS.counterMode;
  }
  if (merged.accentTheme !== 'amber' && merged.accentTheme !== 'cyan') {
    merged.accentTheme = DEFAULT_SETTINGS.accentTheme;
  }
  if (!isValidHudPosition(merged.hudPosition)) {
    merged.hudPosition = DEFAULT_SETTINGS.hudPosition;
  }
  if (!isValidHudPosition(partial?.hudPositions?.instagram)) {
    merged.hudPositions.instagram = DEFAULT_SETTINGS.hudPositions.instagram;
  }
  if (!isValidHudPosition(partial?.hudPositions?.youtube)) {
    merged.hudPositions.youtube = DEFAULT_SETTINGS.hudPositions.youtube;
  }

  merged.detectInstagramHomeFeed =
    partial?.detectInstagramHomeFeed === undefined
      ? DEFAULT_SETTINGS.detectInstagramHomeFeed
      : Boolean(partial.detectInstagramHomeFeed);
  merged.strictHomeRedirect =
    partial?.strictHomeRedirect === undefined
      ? DEFAULT_SETTINGS.strictHomeRedirect
      : Boolean(partial.strictHomeRedirect);
  merged.hideInstagramExploreReels =
    partial?.hideInstagramExploreReels === undefined
      ? DEFAULT_SETTINGS.hideInstagramExploreReels
      : Boolean(partial.hideInstagramExploreReels);
  merged.blockInstagramExploreAutoplay =
    partial?.blockInstagramExploreAutoplay === undefined
      ? DEFAULT_SETTINGS.blockInstagramExploreAutoplay
      : Boolean(partial.blockInstagramExploreAutoplay);
  merged.hideYoutubeHomeShorts =
    partial?.hideYoutubeHomeShorts === undefined
      ? DEFAULT_SETTINGS.hideYoutubeHomeShorts
      : Boolean(partial.hideYoutubeHomeShorts);
  merged.blockYoutubeHomeShortsClick =
    partial?.blockYoutubeHomeShortsClick === undefined
      ? DEFAULT_SETTINGS.blockYoutubeHomeShortsClick
      : Boolean(partial.blockYoutubeHomeShortsClick);

  return merged;
}

export function getEffectiveLimit(settings: ScrollBreakSettings): number {
  if (settings.limitMode === 'strict') {
    return STRICT_LIMIT;
  }
  return snapCustomLimit(settings.customLimit);
}

export function createEmptyBucket(nowMs: number = Date.now()): SessionBucket {
  return {
    used: 0,
    seenIds: [],
    lastActivityAt: 0,
    lockedUntil: null,
    sessionDate: getLocalDateKey(nowMs),
  };
}

export function createEmptySessionState(nowMs: number = Date.now()): ScrollBreakSessionState {
  return {
    unified: createEmptyBucket(nowMs),
    instagram: createEmptyBucket(nowMs),
    youtube: createEmptyBucket(nowMs),
  };
}

export function createEmptyDailyStats(dateKey: string): DailyStats {
  return {
    date: dateKey,
    reelsBlocked: 0,
    shortsBlocked: 0,
    reelsConsumed: 0,
    shortsConsumed: 0,
    dmsOpenedSafe: 0,
  };
}

export function createEmptyStats(nowMs: number = Date.now()): ScrollBreakStats {
  const today = getLocalDateKey(nowMs);
  return {
    today: createEmptyDailyStats(today),
    history: [],
    currentStreakDays: 1,
    lastActiveDate: today,
    totalBlocksAllTime: 0,
    totalDmsSafeAllTime: 0,
    recentEvents: [],
  };
}

export function rollStatsToToday(
  stats: ScrollBreakStats,
  nowMs: number = Date.now(),
): ScrollBreakStats {
  const todayKey = getLocalDateKey(nowMs);
  if (stats.today.date === todayKey) {
    return stats;
  }

  const archived = [...stats.history, stats.today].slice(-14);
  const yesterdayKey = getPreviousDateKey(todayKey);
  const nextStreak =
    stats.lastActiveDate === yesterdayKey
      ? stats.currentStreakDays + 1
      : stats.lastActiveDate === todayKey
        ? stats.currentStreakDays
        : 1;

  return {
    ...stats,
    today: createEmptyDailyStats(todayKey),
    history: archived,
    currentStreakDays: nextStreak,
    lastActiveDate: todayKey,
  };
}

function appendEvent(
  events: ActivityEvent[],
  platform: PlatformId,
  kind: ActivityEvent['kind'],
  label: string,
  nowMs: number,
): ActivityEvent[] {
  const next: ActivityEvent = {
    id: `${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: nowMs,
    platform,
    kind,
    label,
  };
  return [next, ...events].slice(0, 25);
}

export function refreshBucketLifecycle(
  bucket: SessionBucket,
  settings: ScrollBreakSettings,
  nowMs: number = Date.now(),
): { bucket: SessionBucket; didReset: boolean } {
  const todayKey = getLocalDateKey(nowMs);

  if (settings.dailyResetEnabled && bucket.sessionDate !== todayKey) {
    return { bucket: createEmptyBucket(nowMs), didReset: true };
  }

  if (bucket.lockedUntil !== null) {
    if (nowMs >= bucket.lockedUntil) {
      return { bucket: createEmptyBucket(nowMs), didReset: true };
    }
    return { bucket, didReset: false };
  }

  const cooldownMs = settings.cooldownMinutes * 60_000;
  if (bucket.used > 0 && bucket.lastActivityAt > 0 && nowMs - bucket.lastActivityAt >= cooldownMs) {
    return { bucket: createEmptyBucket(nowMs), didReset: true };
  }

  return { bucket, didReset: false };
}

export function reconcileBucketWithSettings(
  bucket: SessionBucket,
  settings: ScrollBreakSettings,
  nowMs: number = Date.now(),
): { bucket: SessionBucket; changed: boolean } {
  const { bucket: refreshed, didReset } = refreshBucketLifecycle(bucket, settings, nowMs);
  const limit = getEffectiveLimit(settings);

  // If user raised the limit above current usage while locked, unlock immediately.
  if (refreshed.lockedUntil !== null && refreshed.used < limit) {
    return {
      bucket: {
        ...refreshed,
        lockedUntil: null,
      },
      changed: true,
    };
  }

  // If user lowered the limit below current usage while unlocked, lock immediately.
  if (refreshed.lockedUntil === null && refreshed.used > limit) {
    return {
      bucket: {
        ...refreshed,
        lockedUntil: nowMs + settings.cooldownMinutes * 60_000,
      },
      changed: true,
    };
  }

  return { bucket: refreshed, changed: didReset };
}

export function reconcileSessionState(
  state: ScrollBreakSessionState,
  settings: ScrollBreakSettings,
  nowMs: number = Date.now(),
): { state: ScrollBreakSessionState; changed: boolean } {
  const u = reconcileBucketWithSettings(state.unified, settings, nowMs);
  const ig = reconcileBucketWithSettings(state.instagram, settings, nowMs);
  const yt = reconcileBucketWithSettings(state.youtube, settings, nowMs);

  if (!u.changed && !ig.changed && !yt.changed) {
    return { state, changed: false };
  }

  return {
    state: {
      unified: u.bucket,
      instagram: ig.bucket,
      youtube: yt.bucket,
    },
    changed: true,
  };
}

export function getBucketKeyForPlatform(
  settings: ScrollBreakSettings,
  platform: PlatformId,
): keyof ScrollBreakSessionState {
  return settings.counterMode === 'unified' ? 'unified' : platform;
}

export function getBucketSnapshot(
  state: ScrollBreakSessionState,
  settings: ScrollBreakSettings,
  platform: PlatformId,
  nowMs: number = Date.now(),
): BucketSnapshot {
  const key = getBucketKeyForPlatform(settings, platform);
  const { bucket } = reconcileBucketWithSettings(state[key], settings, nowMs);
  const limit = getEffectiveLimit(settings);
  const remaining = Math.max(0, limit - bucket.used);
  const isLocked = bucket.lockedUntil !== null && nowMs < bucket.lockedUntil;
  const cooldownRemainingMs =
    isLocked && bucket.lockedUntil !== null ? Math.max(0, bucket.lockedUntil - nowMs) : 0;
  const cooldownMs = settings.cooldownMinutes * 60_000;
  const inactivityResetInMs =
    !isLocked && bucket.used > 0 && bucket.lastActivityAt > 0
      ? Math.max(0, cooldownMs - (nowMs - bucket.lastActivityAt))
      : null;

  let platformBreakdown: BucketSnapshot['platformBreakdown'];
  if (settings.counterMode === 'unified') {
    let igCount = 0;
    let ytCount = 0;
    for (const seen of bucket.seenIds) {
      if (seen.startsWith('instagram:')) igCount += 1;
      else if (seen.startsWith('youtube:')) ytCount += 1;
    }
    platformBreakdown = { instagram: igCount, youtube: ytCount };
  }

  return {
    used: bucket.used,
    limit,
    remaining,
    isLocked,
    lockedUntil: isLocked ? bucket.lockedUntil : null,
    cooldownRemainingMs,
    inactivityResetInMs,
    isPreWarning: !isLocked && remaining <= settings.preWarningThreshold,
    platformBreakdown,
  };
}

export type ConsumeOutcome =
  | 'disabled'
  | 'counted'
  | 'duplicate'
  | 'locked_now'
  | 'already_locked';

export interface ConsumeResult {
  outcome: ConsumeOutcome;
  nextState: ScrollBreakSessionState;
  nextStats: ScrollBreakStats;
  snapshot: BucketSnapshot;
}

export function consumePlatformItem(
  state: ScrollBreakSessionState,
  stats: ScrollBreakStats,
  settings: ScrollBreakSettings,
  platform: PlatformId,
  itemId: string,
  nowMs: number = Date.now(),
): ConsumeResult {
  const rolledStats = rollStatsToToday(stats, nowMs);

  if (!settings.enabled || !settings.platforms[platform]) {
    return {
      outcome: 'disabled',
      nextState: state,
      nextStats: rolledStats,
      snapshot: getBucketSnapshot(state, settings, platform, nowMs),
    };
  }

  const key = getBucketKeyForPlatform(settings, platform);
  const { bucket } = reconcileBucketWithSettings(state[key], settings, nowMs);
  const limit = getEffectiveLimit(settings);
  const scopedId = settings.counterMode === 'unified' ? `${platform}:${itemId}` : itemId;

  if (bucket.lockedUntil !== null && nowMs < bucket.lockedUntil) {
    const nextState: ScrollBreakSessionState = { ...state, [key]: bucket };
    return {
      outcome: 'already_locked',
      nextState,
      nextStats: rolledStats,
      snapshot: getBucketSnapshot(nextState, settings, platform, nowMs),
    };
  }

  if (bucket.seenIds.includes(scopedId)) {
    const updatedBucket: SessionBucket = {
      ...bucket,
      lastActivityAt: nowMs,
    };
    const nextState: ScrollBreakSessionState = { ...state, [key]: updatedBucket };
    return {
      outcome: 'duplicate',
      nextState,
      nextStats: rolledStats,
      snapshot: getBucketSnapshot(nextState, settings, platform, nowMs),
    };
  }

  if (bucket.used >= limit) {
    const lockedBucket: SessionBucket = {
      ...bucket,
      lastActivityAt: nowMs,
      lockedUntil: nowMs + settings.cooldownMinutes * 60_000,
    };
    const nextState: ScrollBreakSessionState = { ...state, [key]: lockedBucket };
    const nextStats: ScrollBreakStats = {
      ...rolledStats,
      today: {
        ...rolledStats.today,
        reelsBlocked:
          platform === 'instagram'
            ? rolledStats.today.reelsBlocked + 1
            : rolledStats.today.reelsBlocked,
        shortsBlocked:
          platform === 'youtube'
            ? rolledStats.today.shortsBlocked + 1
            : rolledStats.today.shortsBlocked,
      },
      totalBlocksAllTime: rolledStats.totalBlocksAllTime + 1,
      recentEvents: appendEvent(
        rolledStats.recentEvents,
        platform,
        'blocked',
        `Session limit reached (${bucket.used}/${limit})`,
        nowMs,
      ),
    };
    return {
      outcome: 'locked_now',
      nextState,
      nextStats,
      snapshot: getBucketSnapshot(nextState, settings, platform, nowMs),
    };
  }

  const nextUsed = bucket.used + 1;
  const nextSeenIds = [...bucket.seenIds, scopedId].slice(-250);
  const updatedBucket: SessionBucket = {
    ...bucket,
    used: nextUsed,
    seenIds: nextSeenIds,
    lastActivityAt: nowMs,
  };
  const nextState: ScrollBreakSessionState = { ...state, [key]: updatedBucket };
  const nextStats: ScrollBreakStats = {
    ...rolledStats,
    today: {
      ...rolledStats.today,
      reelsConsumed:
        platform === 'instagram'
          ? rolledStats.today.reelsConsumed + 1
          : rolledStats.today.reelsConsumed,
      shortsConsumed:
        platform === 'youtube'
          ? rolledStats.today.shortsConsumed + 1
          : rolledStats.today.shortsConsumed,
    },
  };

  return {
    outcome: 'counted',
    nextState,
    nextStats,
    snapshot: getBucketSnapshot(nextState, settings, platform, nowMs),
  };
}

export function forceLockout(
  state: ScrollBreakSessionState,
  stats: ScrollBreakStats,
  settings: ScrollBreakSettings,
  platform: PlatformId,
  reasonLabel: string,
  nowMs: number = Date.now(),
): {
  nextState: ScrollBreakSessionState;
  nextStats: ScrollBreakStats;
  snapshot: BucketSnapshot;
} {
  const rolledStats = rollStatsToToday(stats, nowMs);
  const key = getBucketKeyForPlatform(settings, platform);
  const { bucket } = reconcileBucketWithSettings(state[key], settings, nowMs);
  const wasAlreadyLocked = bucket.lockedUntil !== null && nowMs < bucket.lockedUntil;

  const lockedBucket: SessionBucket = {
    ...bucket,
    lastActivityAt: nowMs,
    lockedUntil: wasAlreadyLocked
      ? bucket.lockedUntil
      : nowMs + settings.cooldownMinutes * 60_000,
  };
  const nextState: ScrollBreakSessionState = { ...state, [key]: lockedBucket };

  const nextStats: ScrollBreakStats = wasAlreadyLocked
    ? rolledStats
    : {
        ...rolledStats,
        today: {
          ...rolledStats.today,
          reelsBlocked:
            platform === 'instagram'
              ? rolledStats.today.reelsBlocked + 1
              : rolledStats.today.reelsBlocked,
          shortsBlocked:
            platform === 'youtube'
              ? rolledStats.today.shortsBlocked + 1
              : rolledStats.today.shortsBlocked,
        },
        totalBlocksAllTime: rolledStats.totalBlocksAllTime + 1,
        recentEvents: appendEvent(
          rolledStats.recentEvents,
          platform,
          'blocked',
          reasonLabel,
          nowMs,
        ),
      };

  return {
    nextState,
    nextStats,
    snapshot: getBucketSnapshot(nextState, settings, platform, nowMs),
  };
}

export function recordBlockedAttempt(
  stats: ScrollBreakStats,
  platform: PlatformId,
  reasonLabel: string,
  nowMs: number = Date.now(),
): ScrollBreakStats {
  const rolledStats = rollStatsToToday(stats, nowMs);
  return {
    ...rolledStats,
    today: {
      ...rolledStats.today,
      reelsBlocked:
        platform === 'instagram'
          ? rolledStats.today.reelsBlocked + 1
          : rolledStats.today.reelsBlocked,
      shortsBlocked:
        platform === 'youtube'
          ? rolledStats.today.shortsBlocked + 1
          : rolledStats.today.shortsBlocked,
    },
    totalBlocksAllTime: rolledStats.totalBlocksAllTime + 1,
    recentEvents: appendEvent(rolledStats.recentEvents, platform, 'blocked', reasonLabel, nowMs),
  };
}

export function recordDmSafeOpen(
  stats: ScrollBreakStats,
  label: string = 'DM reel opened safely (exempt)',
  nowMs: number = Date.now(),
): ScrollBreakStats {
  const rolledStats = rollStatsToToday(stats, nowMs);
  return {
    ...rolledStats,
    today: {
      ...rolledStats.today,
      dmsOpenedSafe: rolledStats.today.dmsOpenedSafe + 1,
    },
    totalDmsSafeAllTime: rolledStats.totalDmsSafeAllTime + 1,
    recentEvents: appendEvent(rolledStats.recentEvents, 'instagram', 'dm_safe', label, nowMs),
  };
}

export function resetSessionBuckets(
  state: ScrollBreakSessionState,
  stats: ScrollBreakStats,
  target: PlatformId | 'all',
  nowMs: number = Date.now(),
): { nextState: ScrollBreakSessionState; nextStats: ScrollBreakStats } {
  const rolledStats = rollStatsToToday(stats, nowMs);
  const nextState: ScrollBreakSessionState =
    target === 'all'
      ? createEmptySessionState(nowMs)
      : {
          ...state,
          [target]: createEmptyBucket(nowMs),
          unified: target === 'instagram' || target === 'youtube' ? createEmptyBucket(nowMs) : state.unified,
        };

  const eventPlatform: PlatformId = target === 'all' ? 'instagram' : target;
  const label =
    target === 'all'
      ? 'Session counters manually reset'
      : `${target === 'instagram' ? 'Instagram' : 'YouTube'} session reset`;

  const nextStats: ScrollBreakStats = {
    ...rolledStats,
    recentEvents: appendEvent(rolledStats.recentEvents, eventPlatform, 'reset', label, nowMs),
  };

  return { nextState, nextStats };
}

export function formatDurationMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
