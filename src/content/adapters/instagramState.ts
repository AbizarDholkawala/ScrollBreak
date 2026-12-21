import type { ChatSafePhase } from '../../types';

export type InstagramRouteKind = 'direct' | 'reel' | 'reels_feed' | 'home' | 'explore' | 'post' | 'other';

export interface InstagramRouteInfo {
  kind: InstagramRouteKind;
  id: string | null;
  hasExplicitId: boolean;
}

export function isInstagramDirectPath(pathname: string): boolean {
  return pathname === '/direct' || pathname.startsWith('/direct/');
}

export function isInstagramExplorePath(pathname: string): boolean {
  return pathname === '/explore' || pathname.startsWith('/explore/');
}

export function extractDirectThreadPath(urlOrPath: string): string | null {
  if (!urlOrPath) return null;
  try {
    const u = new URL(urlOrPath, 'https://www.instagram.com');
    if (!u.hostname.includes('instagram.com')) return null;
    if (/^\/direct\/t\/[^/]+/.test(u.pathname)) {
      return u.pathname.endsWith('/') ? u.pathname : `${u.pathname}/`;
    }
    return null;
  } catch {
    return null;
  }
}

export function classifyInstagramPath(pathname: string): InstagramRouteInfo {
  if (pathname === '/' || pathname === '') {
    return { kind: 'home', id: null, hasExplicitId: false };
  }

  if (isInstagramDirectPath(pathname)) {
    return { kind: 'direct', id: null, hasExplicitId: false };
  }

  if (isInstagramExplorePath(pathname)) {
    return { kind: 'explore', id: null, hasExplicitId: false };
  }

  const reelMatch = pathname.match(/^\/reel\/([A-Za-z0-9_-]+)/);
  if (reelMatch) {
    return { kind: 'reel', id: reelMatch[1], hasExplicitId: true };
  }

  const reelsVideoMatch = pathname.match(/^\/reels\/(?:videos\/)?([A-Za-z0-9_-]+)/);
  if (reelsVideoMatch) {
    return { kind: 'reel', id: reelsVideoMatch[1], hasExplicitId: true };
  }

  if (pathname === '/reels' || pathname === '/reels/' || pathname.startsWith('/reels/')) {
    return { kind: 'reels_feed', id: null, hasExplicitId: false };
  }

  const postMatch = pathname.match(/^\/p\/([A-Za-z0-9_-]+)/);
  if (postMatch) {
    return { kind: 'post', id: postMatch[1], hasExplicitId: true };
  }

  return { kind: 'other', id: null, hasExplicitId: false };
}

export function referrerIsDirect(referrer: string): boolean {
  if (!referrer) return false;
  try {
    const u = new URL(referrer);
    return u.hostname.includes('instagram.com') && isInstagramDirectPath(u.pathname);
  } catch {
    return referrer.includes('/direct');
  }
}

export interface DirectClickContext {
  href: string | null;
  isSidebarNav: boolean;
  at: number;
}

export type RouteEvaluationResult =
  | { action: 'ignore' }
  | { action: 'home_feed' }
  | { action: 'explore_page' }
  | { action: 'enter_exempt'; reelId: string; isFreshExempt: boolean }
  | { action: 'stay_exempt'; reelId: string }
  | { action: 'count_or_block'; reelKey: string | null; expiredFromExempt: boolean };

export interface RouteEntryParams {
  pathname: string;
  referrer?: string;
  now?: number;
  chatSafeMode: boolean;
  isReload?: boolean;
  consumedExemptionIds?: ReadonlySet<string>;
}

export class ChatSafeStateMachine {
  private phase: ChatSafePhase = 'NONE';
  private exemptReelId: string | null = null;
  private lastRouteKind: InstagramRouteKind | null = null;
  private pendingDirectClick: DirectClickContext | null = null;
  private pendingDomScrollPast = false;

  getPhase(): ChatSafePhase {
    return this.phase;
  }

  getExemptReelId(): string | null {
    return this.exemptReelId;
  }

  recordClick(params: {
    currentPathname: string;
    clickedHref: string | null;
    isInsideNav: boolean;
    at?: number;
  }): void {
    const now = params.at ?? Date.now();
    if (!isInstagramDirectPath(params.currentPathname)) {
      return;
    }

    const hrefPath = this.extractPathname(params.clickedHref);
    const pointsToReelsFeedRoot =
      hrefPath === '/reels' ||
      hrefPath === '/reels/' ||
      hrefPath === '/explore' ||
      hrefPath === '/explore/' ||
      hrefPath === '/';

    const pointsToSpecificItem =
      hrefPath !== null &&
      (/^\/reel\/[A-Za-z0-9_-]+/.test(hrefPath) ||
        /^\/reels\/(?:videos\/)?[A-Za-z0-9_-]+/.test(hrefPath) ||
        /^\/p\/[A-Za-z0-9_-]+/.test(hrefPath));

    const isSidebarNav = pointsToReelsFeedRoot || (params.isInsideNav && !pointsToSpecificItem);

    this.pendingDirectClick = {
      href: params.clickedHref,
      isSidebarNav,
      at: now,
    };
  }

  onRouteEnter(params: RouteEntryParams): RouteEvaluationResult {
    const now = params.now ?? Date.now();
    const route = classifyInstagramPath(params.pathname);
    const prevKind = this.lastRouteKind;
    this.lastRouteKind = route.kind;

    if (route.kind === 'direct' || route.kind === 'other') {
      this.phase = 'NONE';
      this.exemptReelId = null;
      this.pendingDomScrollPast = false;
      if (route.kind === 'other') {
        this.pendingDirectClick = null;
      }
      return { action: 'ignore' };
    }

    if (route.kind === 'home') {
      this.phase = 'NONE';
      this.exemptReelId = null;
      this.pendingDomScrollPast = false;
      this.pendingDirectClick = null;
      return { action: 'home_feed' };
    }

    if (route.kind === 'explore') {
      this.phase = 'NONE';
      this.exemptReelId = null;
      this.pendingDomScrollPast = false;
      this.pendingDirectClick = null;
      return { action: 'explore_page' };
    }

    const clickFresh =
      this.pendingDirectClick !== null && now - this.pendingDirectClick.at <= 4000;
    const explicitSidebarNav = clickFresh && Boolean(this.pendingDirectClick?.isSidebarNav);

    const cameFromDirectSpa = prevKind === 'direct' && !explicitSidebarNav;
    const cameFromDirectClick = clickFresh && !explicitSidebarNav;
    const cameFromDirectReferrer =
      prevKind === null &&
      referrerIsDirect(params.referrer ?? '') &&
      !params.isReload &&
      !(route.id && params.consumedExemptionIds?.has(route.id));

    const cameFromDirect = cameFromDirectSpa || cameFromDirectClick || cameFromDirectReferrer;

    // 1. /p/<id> post routes: exempt when opened from DMs, ignored for normal photo browsing,
    //    and only enters Doomscroll if user scrolled past an active DM-exempt session.
    if (route.kind === 'post' && route.id) {
      if (this.phase === 'EXEMPT') {
        if (this.exemptReelId === route.id && !this.pendingDomScrollPast) {
          return { action: 'stay_exempt', reelId: route.id };
        }
        this.phase = 'DOOMSCROLL';
        this.exemptReelId = null;
        this.pendingDomScrollPast = false;
        return { action: 'count_or_block', reelKey: route.id, expiredFromExempt: true };
      }

      if (cameFromDirect && params.chatSafeMode) {
        this.phase = 'EXEMPT';
        this.exemptReelId = route.id;
        this.pendingDirectClick = null;
        this.pendingDomScrollPast = false;
        return { action: 'enter_exempt', reelId: route.id, isFreshExempt: true };
      }

      return { action: 'ignore' };
    }

    // 2. Specific /reel/<id> or /reels/<id> route
    if (route.kind === 'reel' && route.id) {
      if (this.phase === 'EXEMPT') {
        if (this.exemptReelId === route.id && !this.pendingDomScrollPast) {
          return { action: 'stay_exempt', reelId: route.id };
        }
        this.phase = 'DOOMSCROLL';
        this.exemptReelId = null;
        this.pendingDomScrollPast = false;
        return { action: 'count_or_block', reelKey: route.id, expiredFromExempt: true };
      }

      if (cameFromDirect && params.chatSafeMode) {
        this.phase = 'EXEMPT';
        this.exemptReelId = route.id;
        this.pendingDirectClick = null;
        this.pendingDomScrollPast = false;
        return { action: 'enter_exempt', reelId: route.id, isFreshExempt: true };
      }

      this.phase = 'DOOMSCROLL';
      this.exemptReelId = null;
      this.pendingDirectClick = null;
      this.pendingDomScrollPast = false;
      return { action: 'count_or_block', reelKey: route.id, expiredFromExempt: false };
    }

    // 3. /reels/ feed root (no specific shortcode)
    const wasExempt = this.phase === 'EXEMPT';
    this.phase = 'DOOMSCROLL';
    this.exemptReelId = null;
    this.pendingDirectClick = null;
    this.pendingDomScrollPast = false;
    return { action: 'count_or_block', reelKey: null, expiredFromExempt: wasExempt };
  }

  /**
   * Fired on wheel-down, ArrowDown / j / PageDown, Next button click, or active DOM video swap
   * while currently viewing a DM-exempt single reel.
   */
  triggerScrollPast(): { expired: boolean; priorExemptId: string | null } {
    if (this.phase !== 'EXEMPT') {
      return { expired: false, priorExemptId: null };
    }
    const prior = this.exemptReelId;
    this.phase = 'DOOMSCROLL';
    this.exemptReelId = null;
    this.pendingDomScrollPast = true;
    return { expired: true, priorExemptId: prior };
  }

  clearPendingDomScrollPast(): void {
    this.pendingDomScrollPast = false;
  }

  private extractPathname(href: string | null): string | null {
    if (!href) return null;
    try {
      const u = new URL(href, 'https://www.instagram.com');
      return u.pathname;
    } catch {
      return href.startsWith('/') ? href : null;
    }
  }
}
