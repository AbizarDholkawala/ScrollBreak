import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InstagramAdapter } from '../src/content/adapters/instagram';
import type { AdapterHostContext } from '../src/content/adapters/base';
import { DEFAULT_SETTINGS } from '../src/core/constants';
import {
  consumePlatformItem,
  createEmptySessionState,
  createEmptyStats,
  forceLockout,
  getBucketSnapshot,
} from '../src/core/sessionEngine';
import type { OverlayViewState, ScrollBreakSettings } from '../src/types';

function makeMockVideo(src: string): HTMLVideoElement {
  const video = document.createElement('video');
  video.src = src;
  Object.defineProperty(video, 'currentSrc', {
    configurable: true,
    get: () => src,
  });
  video.getBoundingClientRect = () =>
    ({
      top: 100,
      bottom: 600,
      left: 100,
      right: 450,
      width: 350,
      height: 500,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    }) as DOMRect;
  return video;
}

describe('InstagramAdapter DM scroll-past and Back to Chat', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    document.body.innerHTML = '';
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1200 });
  });

  it('counts subsequent reels scrolled past a DM-exempt reel and exits back to the exact open chat', async () => {
    let settings: ScrollBreakSettings = {
      ...DEFAULT_SETTINGS,
      limitMode: 'strict',
      counterMode: 'separate',
      chatSafeMode: true,
    };
    let session = createEmptySessionState(Date.now());
    let stats = createEmptyStats(Date.now());
    let lastOverlay: OverlayViewState | null = null;
    const getOverlay = (): OverlayViewState | null => lastOverlay;

    const ctx: AdapterHostContext = {
      getSettings: () => settings,
      getSnapshot: (platform) => getBucketSnapshot(session, settings, platform, Date.now()),
      consumeItem: async (platform, itemId) => {
        const res = consumePlatformItem(session, stats, settings, platform, itemId, Date.now());
        session = res.nextState;
        stats = res.nextStats;
        return res;
      },
      forceLockout: async (platform, reason) => {
        const res = forceLockout(session, stats, settings, platform, reason, Date.now());
        session = res.nextState;
        stats = res.nextStats;
        return res.snapshot;
      },
      recordBlockedAttempt: async () => undefined,
      recordDmSafeOpen: async () => undefined,
      renderOverlay: (state) => {
        lastOverlay = state;
      },
      hideOverlay: () => {
        lastOverlay = null;
      },
      navigateTo: vi.fn(),
    };

    // Start inside a specific DM thread
    window.history.replaceState({}, '', '/direct/t/178421234567890/');
    const adapter = new InstagramAdapter(ctx);
    adapter.start();

    // Click and open Reel A from the chat
    const vidA = makeMockVideo('https://cdn.example/reel-a.mp4');
    document.body.appendChild(vidA);
    window.history.pushState({}, '', '/reel/REEL_A/');
    adapter.onRouteChanged(
      new URL('https://www.instagram.com/reel/REEL_A/'),
      new URL('https://www.instagram.com/direct/t/178421234567890/'),
    );

    expect(getOverlay()?.mode).toBe('chat_exempt');
    expect(getOverlay()?.used).toBe(0);
    expect(getOverlay()?.primaryExitLabel).toBe('Back to Chat');
    expect(getOverlay()?.primaryExitHref).toBe('/direct/t/178421234567890/');

    // Scroll past Reel A via ArrowDown while Instagram has not changed the URL yet
    vi.useFakeTimers();
    try {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      await vi.advanceTimersByTimeAsync(10);

      // Simulate scrolling to 6 subsequent reels even while URL stays /reel/REEL_A/
      for (let i = 1; i <= 5; i++) {
        vidA.remove();
        document.body.innerHTML = '';
        const nextVid = makeMockVideo(`https://cdn.example/reel-${i}.mp4`);
        document.body.appendChild(nextVid);
        document.dispatchEvent(new Event('scroll', { bubbles: true }));
        await vi.advanceTimersByTimeAsync(200);

        const snap = getBucketSnapshot(session, settings, 'instagram', Date.now());
        expect(snap.used).toBe(i);
        expect(snap.remaining).toBe(5 - i);
        expect(snap.isLocked).toBe(false);
      }

      // 6th scrolled reel hits limit -> lockout pointing back to exact DM chat thread
      document.body.innerHTML = '';
      document.body.appendChild(makeMockVideo('https://cdn.example/reel-6.mp4'));
      document.dispatchEvent(new Event('scroll', { bubbles: true }));
      await vi.advanceTimersByTimeAsync(200);

      expect(getOverlay()?.mode).toBe('locked');
      expect(getOverlay()?.primaryExitLabel).toBe('Back to Chat');
      expect(getOverlay()?.primaryExitHref).toBe('/direct/t/178421234567890/');
    } finally {
      vi.useRealTimers();
      adapter.destroy();
    }
  });

  it('redirects Home/Instagram logo clicks while locked to /direct/inbox/ instead of last opened chat', async () => {
    const settings: ScrollBreakSettings = {
      ...DEFAULT_SETTINGS,
      limitMode: 'strict',
      counterMode: 'separate',
      chatSafeMode: true,
      strictHomeRedirect: true,
      detectInstagramHomeFeed: true,
    };
    let session = createEmptySessionState(Date.now());
    let stats = createEmptyStats(Date.now());
    for (let i = 1; i <= 5; i++) {
      const res = consumePlatformItem(session, stats, settings, 'instagram', `r-${i}`, Date.now());
      session = res.nextState;
      stats = res.nextStats;
    }
    const locked = forceLockout(session, stats, settings, 'instagram', 'Exhausted', Date.now());
    session = locked.nextState;
    stats = locked.nextStats;

    let lastOverlay: OverlayViewState | null = null;
    const getOverlay = (): OverlayViewState | null => lastOverlay;
    const navigateTo = vi.fn();

    const ctx: AdapterHostContext = {
      getSettings: () => settings,
      getSnapshot: (platform) => getBucketSnapshot(session, settings, platform, Date.now()),
      consumeItem: async (platform, itemId) =>
        consumePlatformItem(session, stats, settings, platform, itemId, Date.now()),
      forceLockout: async (platform, reason) =>
        forceLockout(session, stats, settings, platform, reason, Date.now()).snapshot,
      recordBlockedAttempt: async () => undefined,
      recordDmSafeOpen: async () => undefined,
      renderOverlay: (state) => {
        lastOverlay = state;
      },
      hideOverlay: () => {
        lastOverlay = null;
      },
      navigateTo,
    };

    // User was inside a specific chat thread while locked out
    window.history.replaceState({}, '', '/direct/t/178421234567890/');
    const adapter = new InstagramAdapter(ctx);
    adapter.start();

    // Clicking the Instagram logo / Home button redirects to /direct/inbox/, NOT the chat thread
    document.body.innerHTML = `<a id="ig-home" href="/"><svg aria-label="Instagram"></svg></a>`;
    const logo = document.querySelector('#ig-home svg')!;
    logo.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    expect(navigateTo).toHaveBeenCalledWith('/direct/inbox/');

    // When Home lockout overlay renders without redirect (strictHomeRedirect=false), button is Go to DMs
    settings.strictHomeRedirect = false;
    window.history.pushState({}, '', '/');
    adapter.onRouteChanged(
      new URL('https://www.instagram.com/'),
      new URL('https://www.instagram.com/direct/t/178421234567890/'),
    );
    expect(getOverlay()?.mode).toBe('locked');
    expect(getOverlay()?.primaryExitLabel).toBe('Go to DMs');
    expect(getOverlay()?.primaryExitHref).toBe('/direct/inbox/');

    adapter.destroy();
  });
});
