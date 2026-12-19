import { BasePlatformAdapter } from './base';
import {
  ChatSafeStateMachine,
  classifyInstagramPath,
  isInstagramDirectPath,
} from './instagramState';
import type { PlatformId } from '../../types';

const CONSUMED_EXEMPT_SESSION_KEY = 'scrollbreak_ig_consumed_exempts';
const HOME_UNAVAILABLE_NOTICE_KEY = 'scrollbreak_ig_home_unavailable_at';

function markHomeUnavailableNotice(): void {
  try {
    window.sessionStorage.setItem(HOME_UNAVAILABLE_NOTICE_KEY, String(Date.now()));
  } catch {
    // Ignore storage unavailability
  }
}

function consumeHomeUnavailableNotice(): boolean {
  try {
    const raw = window.sessionStorage.getItem(HOME_UNAVAILABLE_NOTICE_KEY);
    if (!raw) return false;
    window.sessionStorage.removeItem(HOME_UNAVAILABLE_NOTICE_KEY);
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < 15_000;
  } catch {
    return false;
  }
}

function extractShortcodeFromHref(href: string | null): string | null {
  if (!href) return null;
  try {
    const u = new URL(href, 'https://www.instagram.com');
    const match = u.pathname.match(/^\/(?:reel|reels|p)\/([A-Za-z0-9_-]+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function loadConsumedExempts(): Set<string> {
  try {
    const raw = window.sessionStorage.getItem(CONSUMED_EXEMPT_SESSION_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

function saveConsumedExempt(id: string): void {
  try {
    const set = loadConsumedExempts();
    set.add(id);
    window.sessionStorage.setItem(
      CONSUMED_EXEMPT_SESSION_KEY,
      JSON.stringify(Array.from(set).slice(-30)),
    );
  } catch {
    // Ignore storage unavailability
  }
}

function isReloadNavigation(): boolean {
  try {
    const entries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    return entries[0]?.type === 'reload';
  } catch {
    return false;
  }
}

export class InstagramAdapter extends BasePlatformAdapter {
  readonly platformId: PlatformId = 'instagram';
  readonly platformLabel = 'Instagram Reels';
  readonly shortTag = 'IG';

  private readonly stateMachine = new ChatSafeStateMachine();
  private readonly consumedExemptIds = loadConsumedExempts();
  private readonly videoDomIds = new WeakMap<HTMLVideoElement, string>();
  private readonly homeArticleIds = new WeakMap<Element, string>();
  private domVideoCounter = 0;
  private homeArticleCounter = 0;

  private activeFeedObserver: MutationObserver | null = null;
  private homeMutationObserver: MutationObserver | null = null;
  private homeIntersectionObserver: IntersectionObserver | null = null;
  private observedHomeArticles = new WeakSet<Element>();
  private homeSettleTimer: number | null = null;
  private toastTimer: number | null = null;
  private domScanTimer: number | null = null;
  private wheelDeltaAccumulator = 0;
  private wheelResetTimer: number | null = null;

  private activeReelDomVideo: HTMLVideoElement | null = null;
  private activeReelDomSrc = '';
  private lastEvaluatedReelKey: string | null = null;
  private lastRecordedDmVisitKey: string | null = null;
  private lastBlockedReelKey: string | null = null;
  private isLockedOnCurrentRoute = false;

  onStart(): void {
    document.addEventListener('pointerdown', this.handleCaptureInteraction, true);
    document.addEventListener('click', this.handleCaptureInteraction, true);
    document.addEventListener('wheel', this.handleWheel, { capture: true, passive: true });
    document.addEventListener('keydown', this.handleKeyDown, true);
  }

  onDestroy(): void {
    document.removeEventListener('pointerdown', this.handleCaptureInteraction, true);
    document.removeEventListener('click', this.handleCaptureInteraction, true);
    document.removeEventListener('wheel', this.handleWheel, true);
    document.removeEventListener('keydown', this.handleKeyDown, true);
    this.stopFeedObserver();
    this.stopHomeFeedObservers();
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
  }

  onRouteChanged(currentUrl: URL, prevUrl: URL | null): void {
    const settings = this.ctx.getSettings();
    const isInitialLoad = prevUrl === null;

    if (isInstagramDirectPath(currentUrl.pathname)) {
      this.lastEvaluatedReelKey = null;
      this.lastRecordedDmVisitKey = null;
      this.lastBlockedReelKey = null;
      this.isLockedOnCurrentRoute = false;
      this.activeReelDomVideo = null;
      this.activeReelDomSrc = '';
      this.stopFeedObserver();
      this.stopHomeFeedObservers();
      this.releaseMediaLock();
      this.stateMachine.onRouteEnter({
        pathname: currentUrl.pathname,
        chatSafeMode: settings.chatSafeMode,
      });
      if (consumeHomeUnavailableNotice()) {
        this.showHomeUnavailableToast();
      } else {
        this.ctx.hideOverlay();
      }
      return;
    }

    const evaluation = this.stateMachine.onRouteEnter({
      pathname: currentUrl.pathname,
      referrer: isInitialLoad ? document.referrer : undefined,
      chatSafeMode: settings.chatSafeMode,
      isReload: isInitialLoad && isReloadNavigation(),
      consumedExemptionIds: this.consumedExemptIds,
    });

    if (evaluation.action === 'ignore') {
      this.lastEvaluatedReelKey = null;
      this.lastBlockedReelKey = null;
      this.isLockedOnCurrentRoute = false;
      this.activeReelDomVideo = null;
      this.activeReelDomSrc = '';
      this.stopFeedObserver();
      this.stopHomeFeedObservers();
      this.releaseMediaLock();
      this.ctx.hideOverlay();
      return;
    }

    if (!settings.enabled || !settings.platforms.instagram) {
      this.stopFeedObserver();
      this.stopHomeFeedObservers();
      this.releaseMediaLock();
      this.ctx.hideOverlay();
      return;
    }

    if (evaluation.action === 'home_feed') {
      this.stopFeedObserver();
      this.handleHomeFeedEvaluation();
      return;
    }

    this.stopHomeFeedObservers();
    this.ensureFeedObserver();
    this.captureCurrentActiveVideo();

    if (evaluation.action === 'enter_exempt' || evaluation.action === 'stay_exempt') {
      this.isLockedOnCurrentRoute = false;
      this.releaseMediaLock();
      if (
        evaluation.action === 'enter_exempt' &&
        evaluation.isFreshExempt &&
        this.lastRecordedDmVisitKey !== evaluation.reelId
      ) {
        this.lastRecordedDmVisitKey = evaluation.reelId;
        void this.ctx.recordDmSafeOpen(`DM reel safe-opened (${evaluation.reelId})`);
      }
      this.renderExemptHud(evaluation.reelId);
      return;
    }

    // Doomscroll mode
    const resolvedKey = evaluation.reelKey ?? this.getFallbackDomVideoKey();
    if (!resolvedKey) {
      // Wait briefly for the active <video> element to mount on /reels/
      this.renderHudFromSnapshot();
      return;
    }

    void this.handleDoomscrollReel(resolvedKey);
  }

  onStateUpdated(): void {
    const pathname = location.pathname;
    const settings = this.ctx.getSettings();
    const route = classifyInstagramPath(pathname);

    if (route.kind === 'direct' || route.kind === 'other') {
      this.stopFeedObserver();
      this.stopHomeFeedObservers();
      this.releaseMediaLock();
      if (route.kind === 'other') {
        this.ctx.hideOverlay();
      }
      return;
    }

    if (!settings.enabled || !settings.platforms.instagram) {
      this.lastEvaluatedReelKey = null;
      this.stopFeedObserver();
      this.stopHomeFeedObservers();
      this.releaseMediaLock();
      this.ctx.hideOverlay();
      return;
    }

    if (route.kind === 'home') {
      this.stopFeedObserver();
      this.handleHomeFeedEvaluation();
      return;
    }

    this.stopHomeFeedObservers();
    this.ensureFeedObserver();
    this.captureCurrentActiveVideo();

    if (!settings.chatSafeMode && this.stateMachine.getPhase() === 'EXEMPT') {
      this.stateMachine.triggerScrollPast();
      const key = route.id ?? this.getFallbackDomVideoKey();
      if (key) {
        void this.handleDoomscrollReel(key);
        return;
      }
    }

    if (this.stateMachine.getPhase() === 'EXEMPT') {
      this.releaseMediaLock();
      this.renderExemptHud(this.stateMachine.getExemptReelId());
      return;
    }

    if (route.kind === 'post' && this.stateMachine.getPhase() === 'NONE') {
      this.releaseMediaLock();
      this.ctx.hideOverlay();
      return;
    }

    const snap = this.ctx.getSnapshot('instagram');
    if (snap.isLocked) {
      this.isLockedOnCurrentRoute = true;
      this.engageMediaLock();
      this.renderLockedOverlay(snap);
    } else {
      this.isLockedOnCurrentRoute = false;
      this.releaseMediaLock();
      const key = route.id ?? this.getFallbackDomVideoKey();
      if (key && key !== this.lastEvaluatedReelKey) {
        void this.handleDoomscrollReel(key);
        return;
      }
      this.renderHudFromSnapshot();
    }
  }

  private async handleDoomscrollReel(reelKey: string): Promise<void> {
    const settings = this.ctx.getSettings();
    if (!settings.enabled || !settings.platforms.instagram) {
      this.lastEvaluatedReelKey = null;
      this.stopFeedObserver();
      this.stopHomeFeedObservers();
      this.releaseMediaLock();
      this.ctx.hideOverlay();
      return;
    }

    const isHomeRoute = classifyInstagramPath(location.pathname).kind === 'home';
    if (!isHomeRoute) {
      this.ensureFeedObserver();
      this.captureCurrentActiveVideo();
    }

    if (this.lastEvaluatedReelKey === reelKey && !this.isLockedOnCurrentRoute) {
      const snap = this.ctx.getSnapshot('instagram');
      if (!snap.isLocked) {
        this.renderHudFromSnapshot();
        return;
      }
    }

    this.lastEvaluatedReelKey = reelKey;
    const result = await this.ctx.consumeItem('instagram', reelKey);
    const { outcome, snapshot } = result;

    if (outcome === 'disabled') {
      this.releaseMediaLock();
      this.ctx.hideOverlay();
      return;
    }

    if (outcome === 'already_locked' || outcome === 'locked_now' || snapshot.isLocked) {
      if (outcome === 'already_locked' && this.lastBlockedReelKey !== reelKey) {
        this.lastBlockedReelKey = reelKey;
        void this.ctx.recordBlockedAttempt(
          'instagram',
          `Blocked ${isHomeRoute ? 'Home feed video' : 'Reels navigation'} while locked (${reelKey})`,
        );
      }
      this.isLockedOnCurrentRoute = true;
      this.engageMediaLock();
      if (isHomeRoute && settings.strictHomeRedirect) {
        this.redirectHomeToDirect();
        return;
      }
      this.renderLockedOverlay(snapshot);
      return;
    }

    this.isLockedOnCurrentRoute = false;
    this.releaseMediaLock();
    this.renderHudFromSnapshot();
  }

  private async handleScrollPastTrigger(sourceLabel: string): Promise<void> {
    const settings = this.ctx.getSettings();
    if (!settings.enabled || !settings.platforms.instagram) return;
    if (this.stateMachine.getPhase() !== 'EXEMPT') return;

    const { expired, priorExemptId } = this.stateMachine.triggerScrollPast();
    if (!expired) return;

    if (priorExemptId) {
      this.consumedExemptIds.add(priorExemptId);
      saveConsumedExempt(priorExemptId);
    }

    const route = classifyInstagramPath(location.pathname);
    const currentId = route.id ?? this.getFallbackDomVideoKey();

    // If URL/DOM has already advanced to a DIFFERENT reel, consume it normally (which also locks if at limit).
    if (currentId && currentId !== priorExemptId) {
      this.stateMachine.clearPendingDomScrollPast();
      await this.handleDoomscrollReel(currentId);
      return;
    }

    // If still on the first reel URL at the instant of scroll-past, check if already at 0 remaining / locked.
    const snap = this.ctx.getSnapshot('instagram');
    if (snap.isLocked || snap.remaining <= 0) {
      const lockedSnap = await this.ctx.forceLockout(
        'instagram',
        `Scrolled past DM reel at limit (${sourceLabel})`,
      );
      this.isLockedOnCurrentRoute = true;
      this.engageMediaLock();
      this.renderLockedOverlay(lockedSnap);
      return;
    }

    // Transition immediately to Doomscroll HUD; the next reel load will consume a slot.
    this.renderHudFromSnapshot();
  }

  private handleCaptureInteraction = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const pathname = location.pathname;
    if (isInstagramDirectPath(pathname)) {
      const anchor = target.closest('a[href]');
      const href = anchor?.getAttribute('href') ?? null;
      const isInsideNav = Boolean(target.closest('nav'));
      const settings = this.ctx.getSettings();

      if (
        event.type === 'click' &&
        settings.enabled &&
        settings.platforms.instagram &&
        settings.strictHomeRedirect &&
        this.ctx.getSnapshot('instagram').isLocked &&
        (href === '/' || href?.startsWith('/?') || (isInsideNav && href === '/'))
      ) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        this.showHomeUnavailableToast();
        return;
      }

      this.stateMachine.recordClick({
        currentPathname: pathname,
        clickedHref: href,
        isInsideNav,
      });
      return;
    }

    if (this.stateMachine.getPhase() === 'EXEMPT' && event.type === 'click') {
      const btn = target.closest('button, [role="button"]');
      const aria = btn?.getAttribute('aria-label') ?? '';
      if (/next|down/i.test(aria) && !/comment|share|audio|mute|close/i.test(aria)) {
        void this.handleScrollPastTrigger('next-button');
      }
    }
  };

  private handleWheel = (event: WheelEvent): void => {
    if (this.stateMachine.getPhase() !== 'EXEMPT') return;
    if (event.deltaY <= 0) return;

    const target = event.target instanceof Element ? event.target : null;
    if (target && this.isInsideCommentsScrollArea(target)) {
      return;
    }

    this.wheelDeltaAccumulator += event.deltaY;
    if (this.wheelResetTimer !== null) {
      window.clearTimeout(this.wheelResetTimer);
    }
    this.wheelResetTimer = window.setTimeout(() => {
      this.wheelDeltaAccumulator = 0;
      this.wheelResetTimer = null;
    }, 350);

    if (this.wheelDeltaAccumulator >= 30) {
      this.wheelDeltaAccumulator = 0;
      void this.handleScrollPastTrigger('wheel');
    }
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (this.stateMachine.getPhase() !== 'EXEMPT') return;
    if (this.isEditableTarget(event.target)) return;

    if (
      event.key === 'ArrowDown' ||
      event.key === 'PageDown' ||
      event.key === 'j' ||
      event.key === 'J'
    ) {
      void this.handleScrollPastTrigger(`key-${event.key}`);
    }
  };

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (target.isContentEditable) return true;
    return target.getAttribute('role') === 'textbox';
  }

  private isInsideCommentsScrollArea(target: Element): boolean {
    let cur: Element | null = target;
    let depth = 0;
    while (cur && cur !== document.body && depth < 12) {
      const style = window.getComputedStyle(cur);
      const overflowY = style.overflowY;
      const isScrollable =
        (overflowY === 'auto' || overflowY === 'scroll') &&
        cur.scrollHeight > cur.clientHeight + 8;

      if (isScrollable && !cur.querySelector('video')) {
        return true;
      }
      cur = cur.parentElement;
      depth += 1;
    }
    return false;
  }

  private ensureFeedObserver(): void {
    if (this.activeFeedObserver) return;
    const root = document.body || document.documentElement;
    if (!root) return;

    this.activeFeedObserver = new MutationObserver(() => {
      if (this.domScanTimer !== null) return;
      this.domScanTimer = window.setTimeout(() => {
        this.domScanTimer = null;
        this.checkActiveVideoChange();
      }, 150);
    });

    this.activeFeedObserver.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src'],
    });
  }

  private stopFeedObserver(): void {
    if (this.activeFeedObserver) {
      this.activeFeedObserver.disconnect();
      this.activeFeedObserver = null;
    }
    if (this.domScanTimer !== null) {
      window.clearTimeout(this.domScanTimer);
      this.domScanTimer = null;
    }
  }

  private findPrimaryVisibleVideo(): HTMLVideoElement | null {
    const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('video'));
    if (videos.length === 0) return null;

    const vwCenterY = window.innerHeight / 2;
    let best: HTMLVideoElement | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const v of videos) {
      const rect = v.getBoundingClientRect();
      if (rect.width < 120 || rect.height < 120) continue;
      if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
      const center = rect.top + rect.height / 2;
      const dist = Math.abs(center - vwCenterY);
      if (dist < bestScore) {
        bestScore = dist;
        best = v;
      }
    }
    return best;
  }

  private captureCurrentActiveVideo(): void {
    const vid = this.findPrimaryVisibleVideo();
    if (vid) {
      this.activeReelDomVideo = vid;
      this.activeReelDomSrc = vid.currentSrc || vid.src || '';
    }
  }

  private getFallbackDomVideoKey(): string | null {
    const vid = this.findPrimaryVisibleVideo();
    if (!vid) return null;
    const src = vid.currentSrc || vid.src || '';
    let id = this.videoDomIds.get(vid);
    if (!id) {
      this.domVideoCounter += 1;
      id = `dom-reel-${this.domVideoCounter}`;
      this.videoDomIds.set(vid, id);
    }
    return src ? `${id}:${src.slice(-28)}` : id;
  }

  private checkActiveVideoChange(): void {
    const settings = this.ctx.getSettings();
    if (!settings.enabled || !settings.platforms.instagram) return;

    const route = classifyInstagramPath(location.pathname);
    if (route.kind === 'direct' || route.kind === 'other' || route.kind === 'home') return;

    const vid = this.findPrimaryVisibleVideo();
    if (!vid) return;

    const src = vid.currentSrc || vid.src || '';
    const videoChanged =
      this.activeReelDomVideo !== null &&
      (vid !== this.activeReelDomVideo || (src && this.activeReelDomSrc && src !== this.activeReelDomSrc));

    this.activeReelDomVideo = vid;
    this.activeReelDomSrc = src;

    if (!videoChanged) return;

    if (this.stateMachine.getPhase() === 'EXEMPT') {
      void this.handleScrollPastTrigger('dom-video-swap');
      return;
    }

    if (route.kind === 'reels_feed') {
      const domKey = this.getFallbackDomVideoKey();
      if (domKey && domKey !== this.lastEvaluatedReelKey) {
        void this.handleDoomscrollReel(domKey);
      }
    }
  }

  private renderExemptHud(reelId: string | null): void {
    const settings = this.ctx.getSettings();
    const snap = this.ctx.getSnapshot('instagram');
    this.ctx.renderOverlay({
      visible: settings.showHudPill,
      platform: 'instagram',
      platformLabel: this.platformLabel,
      shortTag: this.shortTag,
      mode: 'chat_exempt',
      used: snap.used,
      limit: snap.limit,
      remaining: snap.remaining,
      lockedUntil: snap.lockedUntil,
      counterMode: settings.counterMode,
      accentTheme: settings.accentTheme,
      hudPosition: settings.hudPositions.instagram,
      exemptReelId: reelId,
      primaryExitLabel: 'Go to DMs',
      primaryExitHref: '/direct/inbox/',
    });
  }

  private renderHudFromSnapshot(): void {
    const settings = this.ctx.getSettings();
    const snap = this.ctx.getSnapshot('instagram');
    this.ctx.renderOverlay({
      visible: settings.showHudPill,
      platform: 'instagram',
      platformLabel: this.platformLabel,
      shortTag: this.shortTag,
      mode: 'hud',
      used: snap.used,
      limit: snap.limit,
      remaining: snap.remaining,
      lockedUntil: snap.lockedUntil,
      counterMode: settings.counterMode,
      accentTheme: settings.accentTheme,
      hudPosition: settings.hudPositions.instagram,
      primaryExitLabel: 'Go to DMs',
      primaryExitHref: '/direct/inbox/',
    });
  }

  private renderLockedOverlay(snap: ReturnType<typeof this.ctx.getSnapshot>): void {
    const settings = this.ctx.getSettings();
    this.ctx.renderOverlay({
      visible: true,
      platform: 'instagram',
      platformLabel: this.platformLabel,
      shortTag: this.shortTag,
      mode: 'locked',
      used: snap.used,
      limit: snap.limit,
      remaining: snap.remaining,
      lockedUntil: snap.lockedUntil,
      counterMode: settings.counterMode,
      accentTheme: settings.accentTheme,
      hudPosition: settings.hudPositions.instagram,
      primaryExitLabel: 'Go to DMs',
      primaryExitHref: '/direct/inbox/',
    });
  }

  private handleHomeFeedEvaluation(): void {
    const settings = this.ctx.getSettings();
    const snap = this.ctx.getSnapshot('instagram');

    if (snap.isLocked && settings.strictHomeRedirect) {
      this.stopHomeFeedObservers();
      this.isLockedOnCurrentRoute = true;
      this.engageMediaLock();
      this.redirectHomeToDirect();
      return;
    }

    if (!settings.detectInstagramHomeFeed) {
      this.stopHomeFeedObservers();
      this.isLockedOnCurrentRoute = false;
      this.releaseMediaLock();
      this.ctx.hideOverlay();
      return;
    }

    if (snap.isLocked) {
      this.stopHomeFeedObservers();
      this.isLockedOnCurrentRoute = true;
      this.engageMediaLock();
      this.renderLockedOverlay(snap);
      return;
    }

    this.isLockedOnCurrentRoute = false;
    this.releaseMediaLock();
    this.renderHudFromSnapshot();
    this.ensureHomeFeedObservers();
    this.scheduleHomeArticleCheck();
  }

  private redirectHomeToDirect(): void {
    this.stopHomeFeedObservers();
    this.engageMediaLock();
    markHomeUnavailableNotice();
    this.ctx.navigateTo('/direct/inbox/');
  }

  private showHomeUnavailableToast(): void {
    const settings = this.ctx.getSettings();
    const snap = this.ctx.getSnapshot('instagram');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.ctx.renderOverlay({
      visible: true,
      platform: 'instagram',
      platformLabel: this.platformLabel,
      shortTag: this.shortTag,
      mode: 'toast',
      used: snap.used,
      limit: snap.limit,
      remaining: snap.remaining,
      lockedUntil: snap.lockedUntil,
      counterMode: settings.counterMode,
      accentTheme: settings.accentTheme,
      hudPosition: settings.hudPositions.instagram,
      toastTitle: 'Home page is unavailable',
      toastSubtitle: 'Session cap reached. Instagram DMs remain open.',
      primaryExitLabel: 'Go to DMs',
      primaryExitHref: '/direct/inbox/',
    });
    this.toastTimer = window.setTimeout(() => {
      this.toastTimer = null;
      if (isInstagramDirectPath(location.pathname)) {
        this.ctx.hideOverlay();
      }
    }, 4500);
  }

  private handleHomeScroll = (): void => {
    this.scheduleHomeArticleCheck();
  };

  private ensureHomeFeedObservers(): void {
    if (this.homeMutationObserver) return;
    const root = document.body || document.documentElement;
    if (!root) return;

    if (typeof IntersectionObserver !== 'undefined') {
      this.homeIntersectionObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            this.scheduleHomeArticleCheck();
          }
        },
        { threshold: [0.45] },
      );
    }

    const observeArticles = () => {
      const articles = document.querySelectorAll('article');
      articles.forEach((article) => {
        if (!this.observedHomeArticles.has(article)) {
          this.observedHomeArticles.add(article);
          this.homeIntersectionObserver?.observe(article);
        }
      });
    };

    observeArticles();

    this.homeMutationObserver = new MutationObserver(() => {
      observeArticles();
      this.scheduleHomeArticleCheck();
    });
    this.homeMutationObserver.observe(root, { childList: true, subtree: true });
    window.addEventListener('scroll', this.handleHomeScroll, { passive: true });
  }

  private stopHomeFeedObservers(): void {
    if (this.homeMutationObserver) {
      this.homeMutationObserver.disconnect();
      this.homeMutationObserver = null;
    }
    if (this.homeIntersectionObserver) {
      this.homeIntersectionObserver.disconnect();
      this.homeIntersectionObserver = null;
    }
    if (this.homeSettleTimer !== null) {
      window.clearTimeout(this.homeSettleTimer);
      this.homeSettleTimer = null;
    }
    this.observedHomeArticles = new WeakSet<Element>();
    window.removeEventListener('scroll', this.handleHomeScroll);
  }

  private scheduleHomeArticleCheck(): void {
    if (this.homeSettleTimer !== null) {
      window.clearTimeout(this.homeSettleTimer);
    }
    this.homeSettleTimer = window.setTimeout(() => {
      this.homeSettleTimer = null;
      this.evaluateActiveHomeVideoArticle();
    }, 220);
  }

  private evaluateActiveHomeVideoArticle(): void {
    const settings = this.ctx.getSettings();
    if (!settings.enabled || !settings.platforms.instagram) return;
    if (!settings.detectInstagramHomeFeed) return;
    if (classifyInstagramPath(location.pathname).kind !== 'home') return;

    const articles = Array.from(document.querySelectorAll('article'));
    const viewportMid = window.innerHeight / 2;
    let activeArticle: Element | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const article of articles) {
      const hasVideoOrReel =
        article.querySelector('video') !== null ||
        article.querySelector('a[href*="/reel/"], a[href*="/reels/"]') !== null;
      if (!hasVideoOrReel) continue;

      const rect = article.getBoundingClientRect();
      if (rect.height < 140) continue;
      const visibleTop = Math.max(rect.top, 0);
      const visibleBottom = Math.min(rect.bottom, window.innerHeight);
      const visibleHeight = visibleBottom - visibleTop;
      if (visibleHeight < Math.min(220, rect.height * 0.45)) continue;

      const center = rect.top + rect.height / 2;
      const dist = Math.abs(center - viewportMid);
      if (dist < bestDistance) {
        bestDistance = dist;
        activeArticle = article;
      }
    }

    if (!activeArticle) return;

    const link = activeArticle.querySelector(
      'a[href*="/reel/"], a[href*="/reels/"], a[href*="/p/"]',
    );
    const shortcode = extractShortcodeFromHref(link?.getAttribute('href') ?? null);
    let postKey = shortcode;

    if (!postKey) {
      postKey = this.homeArticleIds.get(activeArticle) ?? null;
      if (!postKey) {
        this.homeArticleCounter += 1;
        postKey = `home-vid-${this.homeArticleCounter}`;
        this.homeArticleIds.set(activeArticle, postKey);
      }
    }

    if (postKey !== this.lastEvaluatedReelKey) {
      void this.handleDoomscrollReel(postKey);
    }
  }
}
