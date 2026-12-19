import { BasePlatformAdapter } from './base';
import type { PlatformId } from '../../types';

const YT_HIDE_SHORTS_STYLE_ID = 'scrollbreak-yt-hide-shorts';

export function extractYouTubeShortId(pathname: string): string | null {
  const match = pathname.match(/^\/shorts\/([A-Za-z0-9_-]{4,})/);
  return match ? match[1] : null;
}

export function isYouTubeHomePath(pathname: string): boolean {
  return pathname === '/' || pathname === '';
}

export function isYouTubeHomeShortElement(target: Element | null): boolean {
  if (!target) return false;
  if (target.closest('ytd-guide-entry-renderer, ytd-mini-guide-entry-renderer')) {
    return false;
  }
  const shortItem = target.closest(
    'a[href*="/shorts/"], ytm-shorts-lockup-view-model, ytd-reel-item-renderer',
  );
  if (!shortItem) return false;
  return true;
}

export class YouTubeAdapter extends BasePlatformAdapter {
  readonly platformId: PlatformId = 'youtube';
  readonly platformLabel = 'YouTube Shorts';
  readonly shortTag = 'YT';

  private navObserver: MutationObserver | null = null;
  private domCheckTimer: number | null = null;
  private homeToastTimer: number | null = null;
  private homeToastActive = false;
  private lastEvaluatedShortId: string | null = null;
  private lastBlockedShortId: string | null = null;
  private isLockedOnCurrentRoute = false;

  onStart(): void {
    document.addEventListener('yt-navigate-finish', this.handleYtNavigate);
    document.addEventListener('yt-page-data-updated', this.handleYtNavigate);
    document.addEventListener('click', this.handleHomeShortClick, true);
    document.addEventListener('auxclick', this.handleHomeShortClick, true);
    document.addEventListener('keydown', this.handleHomeShortKeyDown, true);
  }

  onDestroy(): void {
    document.removeEventListener('yt-navigate-finish', this.handleYtNavigate);
    document.removeEventListener('yt-page-data-updated', this.handleYtNavigate);
    document.removeEventListener('click', this.handleHomeShortClick, true);
    document.removeEventListener('auxclick', this.handleHomeShortClick, true);
    document.removeEventListener('keydown', this.handleHomeShortKeyDown, true);
    this.stopShortsObserver();
    this.removeHideShortsStyle();
    if (this.homeToastTimer !== null) {
      window.clearTimeout(this.homeToastTimer);
      this.homeToastTimer = null;
    }
  }

  onRouteChanged(currentUrl: URL): void {
    const shortId = extractYouTubeShortId(currentUrl.pathname);
    const settings = this.ctx.getSettings();

    this.syncHomeShortsShelfVisibility();

    if (!shortId) {
      // Standard YouTube (/watch, /, /results, /feed/subscriptions) stays unrestricted
      this.lastEvaluatedShortId = null;
      this.lastBlockedShortId = null;
      this.isLockedOnCurrentRoute = false;
      this.stopShortsObserver();
      this.releaseMediaLock();
      if (!this.homeToastActive) {
        this.ctx.hideOverlay();
      }
      return;
    }

    if (!settings.enabled || !settings.platforms.youtube) {
      this.stopShortsObserver();
      this.releaseMediaLock();
      this.ctx.hideOverlay();
      return;
    }

    this.ensureShortsObserver();
    void this.evaluateShort(shortId);
  }

  onStateUpdated(): void {
    const shortId = extractYouTubeShortId(location.pathname);
    const settings = this.ctx.getSettings();

    this.syncHomeShortsShelfVisibility();

    if (!shortId || !settings.enabled || !settings.platforms.youtube) {
      if (!settings.enabled || !settings.platforms.youtube) {
        this.lastEvaluatedShortId = null;
      }
      this.stopShortsObserver();
      this.releaseMediaLock();
      if (!this.homeToastActive) {
        this.ctx.hideOverlay();
      }
      return;
    }

    this.homeToastActive = false;
    this.ensureShortsObserver();
    const snap = this.ctx.getSnapshot('youtube');
    if (snap.isLocked) {
      this.isLockedOnCurrentRoute = true;
      this.engageMediaLock();
      this.renderLockedOverlay(snap);
      return;
    }

    this.isLockedOnCurrentRoute = false;
    this.releaseMediaLock();

    if (shortId !== this.lastEvaluatedShortId) {
      void this.evaluateShort(shortId);
      return;
    }

    this.renderHud(snap);
  }

  private handleYtNavigate = (): void => {
    this.onRouteChanged(new URL(location.href));
  };

  private handleHomeShortClick = (event: MouseEvent): void => {
    const settings = this.ctx.getSettings();
    if (!settings.enabled || !settings.platforms.youtube) return;
    if (!settings.blockYoutubeHomeShortsClick) return;
    if (!isYouTubeHomePath(location.pathname)) return;

    const target = event.target instanceof Element ? event.target : null;
    if (!isYouTubeHomeShortElement(target)) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    this.showHomeShortBlockedToast();
  };

  private handleHomeShortKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter') return;
    const settings = this.ctx.getSettings();
    if (!settings.enabled || !settings.platforms.youtube) return;
    if (!settings.blockYoutubeHomeShortsClick) return;
    if (!isYouTubeHomePath(location.pathname)) return;

    const target = event.target instanceof Element ? event.target : null;
    if (!isYouTubeHomeShortElement(target)) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    this.showHomeShortBlockedToast();
  };

  private showHomeShortBlockedToast(): void {
    const settings = this.ctx.getSettings();
    const snap = this.ctx.getSnapshot('youtube');
    if (this.homeToastTimer !== null) {
      window.clearTimeout(this.homeToastTimer);
    }
    this.homeToastActive = true;
    this.ctx.renderOverlay({
      visible: true,
      platform: 'youtube',
      platformLabel: this.platformLabel,
      shortTag: this.shortTag,
      mode: 'toast',
      used: snap.used,
      limit: snap.limit,
      remaining: snap.remaining,
      lockedUntil: snap.lockedUntil,
      counterMode: settings.counterMode,
      accentTheme: settings.accentTheme,
      hudPosition: settings.hudPositions.youtube,
      toastTitle: 'Shorts blocked on Home',
      toastSubtitle: 'Opening Shorts from the YouTube Home feed is disabled.',
      primaryExitLabel: 'Back to Home',
      primaryExitHref: '/',
    });
    this.homeToastTimer = window.setTimeout(() => {
      this.homeToastTimer = null;
      this.homeToastActive = false;
      if (!extractYouTubeShortId(location.pathname)) {
        this.ctx.hideOverlay();
      }
    }, 2800);
  }

  private syncHomeShortsShelfVisibility(): void {
    const settings = this.ctx.getSettings();
    const shouldHide =
      settings.enabled &&
      settings.platforms.youtube &&
      settings.hideYoutubeHomeShorts &&
      isYouTubeHomePath(location.pathname);

    if (!shouldHide) {
      this.removeHideShortsStyle();
      return;
    }

    if (!document.getElementById(YT_HIDE_SHORTS_STYLE_ID)) {
      const style = document.createElement('style');
      style.id = YT_HIDE_SHORTS_STYLE_ID;
      style.textContent = `
        ytd-rich-shelf-renderer[is-shorts],
        ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]),
        ytd-reel-shelf-renderer,
        ytd-rich-section-renderer:has(ytm-shorts-lockup-view-model),
        ytd-rich-section-renderer:has(grid-shelf-view-model a[href*="/shorts/"]) {
          display: none !important;
        }
      `;
      (document.head || document.documentElement)?.appendChild(style);
    }
  }

  private removeHideShortsStyle(): void {
    document.getElementById(YT_HIDE_SHORTS_STYLE_ID)?.remove();
  }

  private async evaluateShort(shortId: string): Promise<void> {
    const settings = this.ctx.getSettings();
    if (!settings.enabled || !settings.platforms.youtube) {
      this.releaseMediaLock();
      this.ctx.hideOverlay();
      return;
    }

    if (this.lastEvaluatedShortId === shortId && !this.isLockedOnCurrentRoute) {
      const snap = this.ctx.getSnapshot('youtube');
      if (!snap.isLocked) {
        this.renderHud(snap);
        return;
      }
    }

    this.lastEvaluatedShortId = shortId;
    const result = await this.ctx.consumeItem('youtube', shortId);
    const { outcome, snapshot } = result;

    if (outcome === 'disabled') {
      this.releaseMediaLock();
      this.ctx.hideOverlay();
      return;
    }

    if (outcome === 'already_locked' || outcome === 'locked_now' || snapshot.isLocked) {
      if (outcome === 'already_locked' && this.lastBlockedShortId !== shortId) {
        this.lastBlockedShortId = shortId;
        void this.ctx.recordBlockedAttempt(
          'youtube',
          `Blocked Short navigation while locked (${shortId})`,
        );
      }
      this.isLockedOnCurrentRoute = true;
      this.engageMediaLock();
      this.renderLockedOverlay(snapshot);
      return;
    }

    this.isLockedOnCurrentRoute = false;
    this.releaseMediaLock();
    this.renderHud(snapshot);
  }

  private ensureShortsObserver(): void {
    if (this.navObserver) return;
    const target = document.querySelector('ytd-shorts') || document.body || document.documentElement;
    if (!target) return;

    this.navObserver = new MutationObserver(() => {
      if (this.domCheckTimer !== null) return;
      this.domCheckTimer = window.setTimeout(() => {
        this.domCheckTimer = null;
        const shortId = extractYouTubeShortId(location.pathname);
        if (shortId && shortId !== this.lastEvaluatedShortId) {
          void this.evaluateShort(shortId);
        } else if (this.isLockedOnCurrentRoute) {
          this.engageMediaLock();
        }
      }, 120);
    });

    this.navObserver.observe(target, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['is-active'],
    });
  }

  private stopShortsObserver(): void {
    if (this.navObserver) {
      this.navObserver.disconnect();
      this.navObserver = null;
    }
    if (this.domCheckTimer !== null) {
      window.clearTimeout(this.domCheckTimer);
      this.domCheckTimer = null;
    }
  }

  private renderHud(snap: ReturnType<typeof this.ctx.getSnapshot>): void {
    const settings = this.ctx.getSettings();
    this.ctx.renderOverlay({
      visible: settings.showHudPill,
      platform: 'youtube',
      platformLabel: this.platformLabel,
      shortTag: this.shortTag,
      mode: 'hud',
      used: snap.used,
      limit: snap.limit,
      remaining: snap.remaining,
      lockedUntil: snap.lockedUntil,
      counterMode: settings.counterMode,
      accentTheme: settings.accentTheme,
      hudPosition: settings.hudPositions.youtube,
      primaryExitLabel: 'Back to Home',
      primaryExitHref: '/',
    });
  }

  private renderLockedOverlay(snap: ReturnType<typeof this.ctx.getSnapshot>): void {
    const settings = this.ctx.getSettings();
    this.ctx.renderOverlay({
      visible: true,
      platform: 'youtube',
      platformLabel: this.platformLabel,
      shortTag: this.shortTag,
      mode: 'locked',
      used: snap.used,
      limit: snap.limit,
      remaining: snap.remaining,
      lockedUntil: snap.lockedUntil,
      counterMode: settings.counterMode,
      accentTheme: settings.accentTheme,
      hudPosition: settings.hudPositions.youtube,
      primaryExitLabel: 'Back to Home',
      primaryExitHref: '/',
    });
  }
}
