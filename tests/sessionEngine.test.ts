import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/core/constants';
import {
  consumePlatformItem,
  createEmptySessionState,
  createEmptyStats,
  forceLockout,
  getBucketSnapshot,
  getEffectiveLimit,
  reconcileSessionState,
  sanitizeSettings,
} from '../src/core/sessionEngine';
import type { ScrollBreakSettings } from '../src/types';

describe('sessionEngine', () => {
  const baseTime = new Date(2026, 11, 19, 10, 0, 0).getTime();

  it('enforces strict (5) vs custom (5, 10, 15, 20) limit snapping and clamping', () => {
    const strict = sanitizeSettings({ limitMode: 'strict', customLimit: 15 });
    expect(getEffectiveLimit(strict)).toBe(5);

    const customHigh = sanitizeSettings({ limitMode: 'custom', customLimit: 25 });
    expect(getEffectiveLimit(customHigh)).toBe(20);

    const customLow = sanitizeSettings({ limitMode: 'custom', customLimit: 2 });
    expect(getEffectiveLimit(customLow)).toBe(5);

    expect(getEffectiveLimit(sanitizeSettings({ limitMode: 'custom', customLimit: 7 }))).toBe(5);
    expect(getEffectiveLimit(sanitizeSettings({ limitMode: 'custom', customLimit: 9 }))).toBe(10);
    expect(getEffectiveLimit(sanitizeSettings({ limitMode: 'custom', customLimit: 14 }))).toBe(15);
    expect(getEffectiveLimit(sanitizeSettings({ limitMode: 'custom', customLimit: 18 }))).toBe(20);

    expect(DEFAULT_SETTINGS.hudPosition).toBe('top-left');
    expect(DEFAULT_SETTINGS.hudPositions).toEqual({
      instagram: 'top-left',
      youtube: 'bottom-right',
    });
    expect(sanitizeSettings({}).hudPositions).toEqual({
      instagram: 'top-left',
      youtube: 'bottom-right',
    });
    expect(sanitizeSettings({ hudPosition: 'bottom-left' }).hudPositions).toEqual({
      instagram: 'top-left',
      youtube: 'bottom-right',
    });
    expect(
      sanitizeSettings({
        hudPositions: { instagram: 'top-right', youtube: 'top-left' },
      }).hudPositions,
    ).toEqual({
      instagram: 'top-right',
      youtube: 'top-left',
    });
    expect(
      sanitizeSettings({ hudPosition: 'center' as unknown as 'top-left' }).hudPosition,
    ).toBe('top-left');
  });

  it('tracks independent counters in separate mode and blocks after cap', () => {
    const settings: ScrollBreakSettings = {
      ...DEFAULT_SETTINGS,
      limitMode: 'strict',
      counterMode: 'separate',
      cooldownMinutes: 30,
    };

    let state = createEmptySessionState(baseTime);
    let stats = createEmptyStats(baseTime);

    for (let i = 1; i <= 5; i++) {
      const res = consumePlatformItem(state, stats, settings, 'youtube', `short-${i}`, baseTime + i * 1000);
      expect(res.outcome).toBe('counted');
      state = res.nextState;
      stats = res.nextStats;
    }

    // Looping Short 1 must not trigger lockout or increment
    const loopRes = consumePlatformItem(state, stats, settings, 'youtube', 'short-1', baseTime + 6000);
    expect(loopRes.outcome).toBe('duplicate');
    expect(loopRes.snapshot.used).toBe(5);
    expect(loopRes.snapshot.isLocked).toBe(false);

    // Attempting Short 6 triggers lockout immediately
    const lockRes = consumePlatformItem(loopRes.nextState, loopRes.nextStats, settings, 'youtube', 'short-6', baseTime + 7000);
    expect(lockRes.outcome).toBe('locked_now');
    expect(lockRes.snapshot.isLocked).toBe(true);
    expect(lockRes.nextStats.today.shortsBlocked).toBe(1);

    // Instagram remains unaffected in separate mode
    const igSnap = getBucketSnapshot(lockRes.nextState, settings, 'instagram', baseTime + 7000);
    expect(igSnap.isLocked).toBe(false);
    expect(igSnap.remaining).toBe(5);
  });

  it('shares global quota in unified mode with per-platform breakdown', () => {
    const settings: ScrollBreakSettings = {
      ...DEFAULT_SETTINGS,
      limitMode: 'strict',
      counterMode: 'unified',
    };

    let state = createEmptySessionState(baseTime);
    let stats = createEmptyStats(baseTime);

    for (const id of ['ig-1', 'ig-2', 'ig-3']) {
      const res = consumePlatformItem(state, stats, settings, 'instagram', id, baseTime + 1000);
      state = res.nextState;
      stats = res.nextStats;
    }
    for (const id of ['yt-1', 'yt-2']) {
      const res = consumePlatformItem(state, stats, settings, 'youtube', id, baseTime + 2000);
      state = res.nextState;
      stats = res.nextStats;
    }

    const snap = getBucketSnapshot(state, settings, 'instagram', baseTime + 3000);
    expect(snap.used).toBe(5);
    expect(snap.remaining).toBe(0);
    expect(snap.platformBreakdown).toEqual({ instagram: 3, youtube: 2 });

    // Next YT short hits unified limit and locks both platforms
    const lockRes = consumePlatformItem(state, stats, settings, 'youtube', 'yt-3', baseTime + 4000);
    expect(lockRes.outcome).toBe('locked_now');
    expect(getBucketSnapshot(lockRes.nextState, settings, 'instagram', baseTime + 4000).isLocked).toBe(true);
  });

  it('immediately unlocks active session when limit is increased (5 -> 10)', () => {
    const strictSettings: ScrollBreakSettings = {
      ...DEFAULT_SETTINGS,
      limitMode: 'strict',
      customLimit: 5,
      counterMode: 'separate',
    };

    let state = createEmptySessionState(baseTime);
    let stats = createEmptyStats(baseTime);

    for (let i = 1; i <= 5; i++) {
      const res = consumePlatformItem(state, stats, strictSettings, 'instagram', `reel-${i}`, baseTime + i * 1000);
      state = res.nextState;
      stats = res.nextStats;
    }

    const locked = forceLockout(state, stats, strictSettings, 'instagram', 'At limit', baseTime + 6000);
    expect(locked.snapshot.isLocked).toBe(true);

    // Raise limit to 10 without refreshing
    const raisedSettings: ScrollBreakSettings = {
      ...strictSettings,
      limitMode: 'custom',
      customLimit: 10,
    };

    const reconciled = reconcileSessionState(locked.nextState, raisedSettings, baseTime + 7000);
    expect(reconciled.changed).toBe(true);

    const newSnap = getBucketSnapshot(reconciled.state, raisedSettings, 'instagram', baseTime + 7000);
    expect(newSnap.isLocked).toBe(false);
    expect(newSnap.remaining).toBe(5);
    expect(newSnap.limit).toBe(10);
  });

  it('resets session after cooldown expiry, inactivity, and daily midnight rollover', () => {
    const settings: ScrollBreakSettings = {
      ...DEFAULT_SETTINGS,
      limitMode: 'strict',
      cooldownMinutes: 30,
      dailyResetEnabled: true,
    };

    let state = createEmptySessionState(baseTime);
    let stats = createEmptyStats(baseTime);

    for (let i = 1; i <= 5; i++) {
      const res = consumePlatformItem(state, stats, settings, 'youtube', `s-${i}`, baseTime + i * 1000);
      state = res.nextState;
      stats = res.nextStats;
    }
    const locked = consumePlatformItem(state, stats, settings, 'youtube', 's-6', baseTime + 6000);
    expect(locked.snapshot.isLocked).toBe(true);

    // Before 30m: still locked
    const stillLocked = getBucketSnapshot(locked.nextState, settings, 'youtube', baseTime + 29 * 60_000);
    expect(stillLocked.isLocked).toBe(true);

    // After 30m cooldown: unlocked and reset to 5 remaining
    const afterCooldown = getBucketSnapshot(locked.nextState, settings, 'youtube', baseTime + 31 * 60_000);
    expect(afterCooldown.isLocked).toBe(false);
    expect(afterCooldown.used).toBe(0);
    expect(afterCooldown.remaining).toBe(5);

    // Inactivity reset test
    const oneItem = consumePlatformItem(
      createEmptySessionState(baseTime),
      createEmptyStats(baseTime),
      settings,
      'instagram',
      'r-1',
      baseTime,
    );
    expect(getBucketSnapshot(oneItem.nextState, settings, 'instagram', baseTime + 10 * 60_000).used).toBe(1);
    expect(getBucketSnapshot(oneItem.nextState, settings, 'instagram', baseTime + 31 * 60_000).used).toBe(0);

    // Next local day reset
    const nextDay = new Date(2026, 11, 20, 0, 5, 0).getTime();
    expect(getBucketSnapshot(oneItem.nextState, settings, 'instagram', nextDay).used).toBe(0);
  });
});
