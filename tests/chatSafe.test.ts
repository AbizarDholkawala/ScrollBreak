import { describe, expect, it } from 'vitest';
import {
  ChatSafeStateMachine,
  classifyInstagramPath,
  extractDirectThreadPath,
} from '../src/content/adapters/instagramState';

describe('Instagram Chat-Safe Mode state machine', () => {
  it('classifies Instagram routes cleanly', () => {
    expect(classifyInstagramPath('/direct/inbox/')).toEqual({
      kind: 'direct',
      id: null,
      hasExplicitId: false,
    });
    expect(classifyInstagramPath('/direct/t/123456/')).toEqual({
      kind: 'direct',
      id: null,
      hasExplicitId: false,
    });
    expect(classifyInstagramPath('/reel/Cx9AbCd123/')).toEqual({
      kind: 'reel',
      id: 'Cx9AbCd123',
      hasExplicitId: true,
    });
    expect(classifyInstagramPath('/reels/Cx9AbCd123/')).toEqual({
      kind: 'reel',
      id: 'Cx9AbCd123',
      hasExplicitId: true,
    });
    expect(classifyInstagramPath('/reels/')).toEqual({
      kind: 'reels_feed',
      id: null,
      hasExplicitId: false,
    });
    expect(classifyInstagramPath('/p/PhotoPost99/')).toEqual({
      kind: 'post',
      id: 'PhotoPost99',
      hasExplicitId: true,
    });
  });

  it('exempts multiple single reels opened one-by-one from DMs', () => {
    const sm = new ChatSafeStateMachine();

    // 1. User is in DM thread
    expect(sm.onRouteEnter({ pathname: '/direct/t/999/', chatSafeMode: true }).action).toBe(
      'ignore',
    );

    // 2. Clicks Reel 1 inside DM thread
    sm.recordClick({
      currentPathname: '/direct/t/999/',
      clickedHref: '/reel/DM_REEL_1/',
      isInsideNav: false,
      at: 1000,
    });
    const r1 = sm.onRouteEnter({
      pathname: '/reel/DM_REEL_1/',
      now: 1050,
      chatSafeMode: true,
    });
    expect(r1).toEqual({ action: 'enter_exempt', reelId: 'DM_REEL_1', isFreshExempt: true });
    expect(sm.getPhase()).toBe('EXEMPT');

    // 3. Returns to DM thread
    expect(sm.onRouteEnter({ pathname: '/direct/t/999/', now: 5000, chatSafeMode: true }).action).toBe(
      'ignore',
    );
    expect(sm.getPhase()).toBe('NONE');

    // 4. Clicks Reel 2 inside DM thread -> STILL exempt!
    sm.recordClick({
      currentPathname: '/direct/t/999/',
      clickedHref: '/reel/DM_REEL_2/',
      isInsideNav: false,
      at: 6000,
    });
    const r2 = sm.onRouteEnter({
      pathname: '/reel/DM_REEL_2/',
      now: 6050,
      chatSafeMode: true,
    });
    expect(r2).toEqual({ action: 'enter_exempt', reelId: 'DM_REEL_2', isFreshExempt: true });
    expect(sm.getPhase()).toBe('EXEMPT');
  });

  it('immediately expires exemption when scrolling past DM reel to a second reel', () => {
    const sm = new ChatSafeStateMachine();

    sm.onRouteEnter({ pathname: '/direct/t/888/', chatSafeMode: true });
    sm.recordClick({
      currentPathname: '/direct/t/888/',
      clickedHref: '/reel/FIRST_DM/',
      isInsideNav: false,
      at: 1000,
    });
    expect(
      sm.onRouteEnter({ pathname: '/reel/FIRST_DM/', now: 1040, chatSafeMode: true }).action,
    ).toBe('enter_exempt');

    // Case A: URL navigates directly to a second reel without returning to /direct/
    const r2 = sm.onRouteEnter({ pathname: '/reels/SECOND_FEED/', now: 3000, chatSafeMode: true });
    expect(r2).toEqual({
      action: 'count_or_block',
      reelKey: 'SECOND_FEED',
      expiredFromExempt: true,
    });
    expect(sm.getPhase()).toBe('DOOMSCROLL');
  });

  it('expires exemption immediately on wheel / ArrowDown / j trigger', () => {
    const sm = new ChatSafeStateMachine();

    // Opened DM reel in new tab via referrer
    const initial = sm.onRouteEnter({
      pathname: '/reel/REF_REEL/',
      referrer: 'https://www.instagram.com/direct/t/555/',
      chatSafeMode: true,
    });
    expect(initial.action).toBe('enter_exempt');

    // User presses ArrowDown / wheel down
    const expired = sm.triggerScrollPast();
    expect(expired).toEqual({ expired: true, priorExemptId: 'REF_REEL' });
    expect(sm.getPhase()).toBe('DOOMSCROLL');
  });

  it('does NOT grant exemption if user clicks left-sidebar Reels tab while in DMs', () => {
    const sm = new ChatSafeStateMachine();
    sm.onRouteEnter({ pathname: '/direct/inbox/', chatSafeMode: true });

    sm.recordClick({
      currentPathname: '/direct/inbox/',
      clickedHref: '/reels/',
      isInsideNav: true,
      at: 1000,
    });

    const res = sm.onRouteEnter({
      pathname: '/reels/',
      now: 1050,
      chatSafeMode: true,
    });
    expect(res).toEqual({
      action: 'count_or_block',
      reelKey: null,
      expiredFromExempt: false,
    });
    expect(sm.getPhase()).toBe('DOOMSCROLL');
  });

  it('ignores normal /p/ photo posts unless opened from DM, and blocks if scrolled into reels', () => {
    const sm = new ChatSafeStateMachine();
    // Browsing profile photo post
    expect(sm.onRouteEnter({ pathname: '/p/PHOTO_1/', chatSafeMode: true }).action).toBe('ignore');

    // Opening /p/VIDEO_1 from DM -> exempt
    sm.onRouteEnter({ pathname: '/direct/t/777/', chatSafeMode: true });
    sm.recordClick({
      currentPathname: '/direct/t/777/',
      clickedHref: '/p/VIDEO_1/',
      isInsideNav: false,
      at: 1000,
    });
    expect(sm.onRouteEnter({ pathname: '/p/VIDEO_1/', now: 1020, chatSafeMode: true }).action).toBe(
      'enter_exempt',
    );

    // Scrolling to another /p/ or /reel/ without going back to DMs expires exemption
    expect(sm.onRouteEnter({ pathname: '/reel/FEED_1/', now: 2000, chatSafeMode: true })).toEqual({
      action: 'count_or_block',
      reelKey: 'FEED_1',
      expiredFromExempt: true,
    });
  });

  it('respects chatSafeMode = false by treating DM-opened reels as regular counted reels', () => {
    const sm = new ChatSafeStateMachine();
    sm.onRouteEnter({ pathname: '/direct/t/111/', chatSafeMode: false });
    const res = sm.onRouteEnter({ pathname: '/reel/NO_SAFE/', chatSafeMode: false });
    expect(res).toEqual({
      action: 'count_or_block',
      reelKey: 'NO_SAFE',
      expiredFromExempt: false,
    });
  });

  it('extracts exact DM thread paths and rejects main inbox path', () => {
    expect(extractDirectThreadPath('/direct/t/178421234567890/')).toBe(
      '/direct/t/178421234567890/',
    );
    expect(extractDirectThreadPath('/direct/t/178421234567890')).toBe(
      '/direct/t/178421234567890/',
    );
    expect(
      extractDirectThreadPath('https://www.instagram.com/direct/t/999888/?entry=1'),
    ).toBe('/direct/t/999888/');
    expect(extractDirectThreadPath('/direct/inbox/')).toBeNull();
    expect(extractDirectThreadPath('/reels/')).toBeNull();
    expect(extractDirectThreadPath('https://example.com/direct/t/123/')).toBeNull();
  });
});
