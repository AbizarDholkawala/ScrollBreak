import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InstagramAdapter, isExploreReelLink } from '../src/content/adapters/instagram';
import {
  ChatSafeStateMachine,
  classifyInstagramPath,
  isInstagramExplorePath,
} from '../src/content/adapters/instagramState';
import type { AdapterHostContext } from '../src/content/adapters/base';
import { DEFAULT_SETTINGS } from '../src/core/constants';
import {
  consumePlatformItem,
  createEmptySessionState,
  createEmptyStats,
  forceLockout,
  getBucketSnapshot,
  sanitizeSettings,
} from '../src/core/sessionEngine';
import type { OverlayViewState, ScrollBreakSettings } from '../src/types';

describe('Instagram Search / Explore Reels guard', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    window.sessionStorage.clear();
  });

  it('defaults and sanitizes hideInstagramExploreReels and blockInstagramExploreAutoplay to true', () => {
    expect(DEFAULT_SETTINGS.hideInstagramExploreReels).toBe(true);
    expect(DEFAULT_SETTINGS.blockInstagramExploreAutoplay).toBe(true);
    expect(sanitizeSettings({}).hideInstagramExploreReels).toBe(true);
    expect(sanitizeSettings({}).blockInstagramExploreAutoplay).toBe(true);
    expect(sanitizeSettings({ hideInstagramExploreReels: false }).hideInstagramExploreReels).toBe(
      false,
    );
    expect(
      sanitizeSettings({ blockInstagramExploreAutoplay: false }).blockInstagramExploreAutoplay,
    ).toBe(false);
  });

  it('classifies /explore/* routes and keeps profile search links untouched', () => {
    expect(isInstagramExplorePath('/explore/')).toBe(true);
    expect(isInstagramExplorePath('/explore/search/keyword/')).toBe(true);
    expect(classifyInstagramPath('/explore/').kind).toBe('explore');

    const sm = new ChatSafeStateMachine();
    expect(sm.onRouteEnter({ pathname: '/explore/', chatSafeMode: true })).toEqual({
      action: 'explore_page',
    });

    document.body.innerHTML = `
      <div role="dialog">
        <input type="text" placeholder="Search" />
        <a id="profile-result" href="/friend_profile/">Friend</a>
      </div>
      <main>
        <div id="reel-tile"><a id="reel-link" href="/reel/ABC123/">Reel</a></div>
        <div id="clip-tile"><a id="clip-link" href="/p/DEF456/"><svg aria-label="Reel"></svg></a></div>
        <div id="photo-tile"><a id="photo-link" href="/p/IMG789/"><img alt="Photo" /></a></div>
      </main>
    `;

    expect(isExploreReelLink(document.querySelector('#reel-link'))).toBe(true);
    expect(isExploreReelLink(document.querySelector('#clip-link'))).toBe(true);
    expect(isExploreReelLink(document.querySelector('#photo-link'))).toBe(false);
    expect(isExploreReelLink(document.querySelector('#profile-result'))).toBe(false);
  });

  it('hides Reels tiles, pauses videos, and blocks clicking Reels when quota is exhausted', () => {
    const settings: ScrollBreakSettings = {
      ...DEFAULT_SETTINGS,
      hideInstagramExploreReels: true,
      limitMode: 'strict',
    };
    let session = createEmptySessionState(Date.now());
    let stats = createEmptyStats(Date.now());
    for (let i = 1; i <= 5; i++) {
      const r = consumePlatformItem(session, stats, settings, 'instagram', `r-${i}`, Date.now());
      session = r.nextState;
      stats = r.nextStats;
    }
    const locked = forceLockout(session, stats, settings, 'instagram', 'Exhausted', Date.now());
    session = locked.nextState;
    stats = locked.nextStats;

    let lastOverlay: OverlayViewState | null = null;
    const getOverlay = (): OverlayViewState | null => lastOverlay;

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
      navigateTo: vi.fn(),
    };

    document.body.innerHTML = `
      <main>
        <div id="search-wrapper">
          <input id="search-box" type="text" placeholder="Search" />
          <a id="profile-hit" href="/friend_account/">Friend</a>
        </div>
        <div id="explore-grid">
          <div id="reel-tile">
            <a id="reel-link" href="/reel/BLOCKED1/"><video id="preview-vid"></video></a>
          </div>
          <div id="carousel-tile">
            <a id="carousel-link" href="/p/CAROUSEL1/"><img alt="Palette" /></a>
          </div>
        </div>
      </main>
    `;

    const video = document.querySelector('#preview-vid') as HTMLVideoElement;
    const pauseSpy = vi.spyOn(video, 'pause').mockImplementation(() => undefined);

    window.history.replaceState({}, '', '/explore/');
    const adapter = new InstagramAdapter(ctx);
    adapter.start();

    expect(document.getElementById('scrollbreak-ig-hide-explore-reels')).not.toBeNull();
    // Entire Explore grid (both Reels and /p/ carousels/memes) is collapsed
    expect(document.querySelector('#explore-grid')?.getAttribute('data-scrollbreak-explore-hidden')).toBe(
      'true',
    );
    expect(document.querySelector('#carousel-link')?.getAttribute('data-scrollbreak-explore-hidden')).toBe(
      'true',
    );
    // Search bar wrapper and profile links remain completely untouched
    expect(document.querySelector('#search-wrapper')?.getAttribute('data-scrollbreak-explore-hidden')).toBeNull();
    expect(document.querySelector('#search-box')?.getAttribute('data-scrollbreak-explore-hidden')).toBeNull();
    expect(document.querySelector('#profile-hit')?.getAttribute('data-scrollbreak-explore-hidden')).toBeNull();
    expect(pauseSpy).toHaveBeenCalled();

    // Clicking a Reel link while quota is exhausted is blocked with a toast
    const reelLink = document.querySelector('#reel-link')!;
    const clickEv = new MouseEvent('click', { bubbles: true, cancelable: true });
    reelLink.dispatchEvent(clickEv);
    expect(clickEv.defaultPrevented).toBe(true);
    expect(getOverlay()?.mode).toBe('toast');
    expect(getOverlay()?.toastTitle).toBe('Reels blocked on Search');

    // Turning off hideInstagramExploreReels shows the grid again while STILL blocking hover autoplay
    settings.hideInstagramExploreReels = false;
    adapter.onStateUpdated();
    expect(document.getElementById('scrollbreak-ig-hide-explore-reels')).toBeNull();
    expect(document.querySelector('#explore-grid')?.getAttribute('data-scrollbreak-explore-hidden')).toBeNull();
    expect(document.querySelector('#carousel-link')?.getAttribute('data-scrollbreak-explore-hidden')).toBeNull();

    pauseSpy.mockClear();
    reelLink.dispatchEvent(new Event('mouseenter', { bubbles: true }));
    expect(pauseSpy).toHaveBeenCalled();

    // Turning off blockInstagramExploreAutoplay allows hover autoplay again
    settings.blockInstagramExploreAutoplay = false;
    pauseSpy.mockClear();
    reelLink.dispatchEvent(new Event('mouseenter', { bubbles: true }));
    expect(pauseSpy).not.toHaveBeenCalled();

    adapter.destroy();
  });
});
