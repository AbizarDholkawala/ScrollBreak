import { describe, expect, it } from 'vitest';
import { extractYouTubeShortId } from '../src/content/adapters/youtube';
import { DEFAULT_SETTINGS } from '../src/core/constants';
import {
  consumePlatformItem,
  createEmptySessionState,
  createEmptyStats,
} from '../src/core/sessionEngine';

describe('YouTube Shorts tracking and deduplication', () => {
  it('extracts valid Short IDs and leaves normal YouTube routes unrestricted', () => {
    expect(extractYouTubeShortId('/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeShortId('/shorts/abc_123-XYZ')).toBe('abc_123-XYZ');
    expect(extractYouTubeShortId('/watch')).toBeNull();
    expect(extractYouTubeShortId('/')).toBeNull();
    expect(extractYouTubeShortId('/results')).toBeNull();
    expect(extractYouTubeShortId('/feed/subscriptions')).toBeNull();
    expect(extractYouTubeShortId('/shorts')).toBeNull();
  });

  it('increments Home -> Short 1 -> Short 2 cleanly without counting loops of Short 1', () => {
    const now = Date.now();
    let state = createEmptySessionState(now);
    let stats = createEmptyStats(now);
    const settings = { ...DEFAULT_SETTINGS, limitMode: 'strict' as const };

    // Home -> null (untracked)
    expect(extractYouTubeShortId('/')).toBeNull();

    // Short 1
    const id1 = extractYouTubeShortId('/shorts/shortOne111')!;
    const r1 = consumePlatformItem(state, stats, settings, 'youtube', id1, now + 1000);
    expect(r1.outcome).toBe('counted');
    expect(r1.snapshot.used).toBe(1);
    expect(r1.snapshot.remaining).toBe(4);
    state = r1.nextState;
    stats = r1.nextStats;

    // Looping / revisiting Short 1
    const r1Loop = consumePlatformItem(state, stats, settings, 'youtube', id1, now + 5000);
    expect(r1Loop.outcome).toBe('duplicate');
    expect(r1Loop.snapshot.used).toBe(1);
    expect(r1Loop.snapshot.remaining).toBe(4);
    state = r1Loop.nextState;
    stats = r1Loop.nextStats;

    // Short 2
    const id2 = extractYouTubeShortId('/shorts/shortTwo222')!;
    const r2 = consumePlatformItem(state, stats, settings, 'youtube', id2, now + 8000);
    expect(r2.outcome).toBe('counted');
    expect(r2.snapshot.used).toBe(2);
    expect(r2.snapshot.remaining).toBe(3);
  });
});
