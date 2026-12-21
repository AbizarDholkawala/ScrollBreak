import { describe, expect, it } from 'vitest';
import {
  ChatSafeStateMachine,
  classifyInstagramPath,
} from '../src/content/adapters/instagramState';
import {
  isYouTubeHomePath,
  isYouTubeHomeShortElement,
} from '../src/content/adapters/youtube';
import { DEFAULT_SETTINGS } from '../src/core/constants';
import { sanitizeSettings } from '../src/core/sessionEngine';

describe('Home feed doomscroll protection', () => {
  it('classifies Instagram Home / as home and transitions out of DM exempt cleanly', () => {
    expect(classifyInstagramPath('/')).toEqual({
      kind: 'home',
      id: null,
      hasExplicitId: false,
    });

    const sm = new ChatSafeStateMachine();
    sm.onRouteEnter({ pathname: '/direct/t/123/', chatSafeMode: true });
    sm.recordClick({
      currentPathname: '/direct/t/123/',
      clickedHref: '/reel/DM_1/',
      isInsideNav: false,
      at: 1000,
    });
    expect(sm.onRouteEnter({ pathname: '/reel/DM_1/', now: 1050, chatSafeMode: true }).action).toBe(
      'enter_exempt',
    );
    expect(sm.getPhase()).toBe('EXEMPT');

    // Navigating to Home resets DM exemption and signals home_feed handling
    expect(sm.onRouteEnter({ pathname: '/', now: 2000, chatSafeMode: true })).toEqual({
      action: 'home_feed',
    });
    expect(sm.getPhase()).toBe('NONE');

    // DMs and regular profile posts remain unaffected
    expect(sm.onRouteEnter({ pathname: '/direct/inbox/', chatSafeMode: true }).action).toBe(
      'ignore',
    );
    expect(sm.onRouteEnter({ pathname: '/some_profile/', chatSafeMode: true }).action).toBe(
      'ignore',
    );
    expect(sm.onRouteEnter({ pathname: '/p/PROFILE_PHOTO/', chatSafeMode: true }).action).toBe(
      'ignore',
    );
  });

  it('defaults and sanitizes Home feed guard settings properly', () => {
    expect(DEFAULT_SETTINGS.chatSafeMode).toBe(true);
    expect(DEFAULT_SETTINGS.hideInstagramExploreReels).toBe(true);
    expect(DEFAULT_SETTINGS.blockInstagramExploreAutoplay).toBe(true);
    expect(DEFAULT_SETTINGS.detectInstagramHomeFeed).toBe(true);
    expect(DEFAULT_SETTINGS.strictHomeRedirect).toBe(false);
    expect(DEFAULT_SETTINGS.hideYoutubeHomeShorts).toBe(true);
    expect(DEFAULT_SETTINGS.blockYoutubeHomeShortsClick).toBe(false);

    const sanitized = sanitizeSettings({});
    expect(sanitized.chatSafeMode).toBe(true);
    expect(sanitized.hideInstagramExploreReels).toBe(true);
    expect(sanitized.blockInstagramExploreAutoplay).toBe(true);
    expect(sanitized.detectInstagramHomeFeed).toBe(true);
    expect(sanitized.strictHomeRedirect).toBe(false);
    expect(sanitized.hideYoutubeHomeShorts).toBe(true);
    expect(sanitized.blockYoutubeHomeShortsClick).toBe(false);

    const overridden = sanitizeSettings({
      detectInstagramHomeFeed: false,
      strictHomeRedirect: true,
      hideYoutubeHomeShorts: false,
      blockYoutubeHomeShortsClick: true,
      blockInstagramExploreAutoplay: false,
    });
    expect(overridden.detectInstagramHomeFeed).toBe(false);
    expect(overridden.strictHomeRedirect).toBe(true);
    expect(overridden.hideYoutubeHomeShorts).toBe(false);
    expect(overridden.blockYoutubeHomeShortsClick).toBe(true);
    expect(overridden.blockInstagramExploreAutoplay).toBe(false);
  });

  it('identifies YouTube Home Shorts cards while ignoring sidebar guide links', () => {
    expect(isYouTubeHomePath('/')).toBe(true);
    expect(isYouTubeHomePath('/watch')).toBe(false);

    document.body.innerHTML = `
      <ytd-guide-entry-renderer>
        <a id="sidebar-shorts" href="/shorts">Shorts</a>
      </ytd-guide-entry-renderer>
      <ytd-rich-shelf-renderer is-shorts>
        <ytm-shorts-lockup-view-model>
          <a id="home-short-card" href="/shorts/abc12345"><span>Short</span></a>
        </ytm-shorts-lockup-view-model>
      </ytd-rich-shelf-renderer>
      <a id="regular-video" href="/watch?v=xyz123">Normal video</a>
    `;

    const homeCardSpan = document.querySelector('#home-short-card span');
    const sidebarLink = document.querySelector('#sidebar-shorts');
    const regularVideo = document.querySelector('#regular-video');

    expect(isYouTubeHomeShortElement(homeCardSpan)).toBe(true);
    expect(isYouTubeHomeShortElement(sidebarLink)).toBe(false);
    expect(isYouTubeHomeShortElement(regularVideo)).toBe(false);
  });
});
