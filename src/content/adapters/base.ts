import type { ConsumeResult } from '../../core/sessionEngine';
import type {
  BucketSnapshot,
  OverlayViewState,
  PlatformId,
  ScrollBreakSettings,
} from '../../types';

export interface AdapterHostContext {
  getSettings(): ScrollBreakSettings;
  getSnapshot(platform: PlatformId): BucketSnapshot;
  consumeItem(platform: PlatformId, itemId: string): Promise<ConsumeResult>;
  forceLockout(platform: PlatformId, reasonLabel: string): Promise<BucketSnapshot>;
  recordBlockedAttempt(platform: PlatformId, reasonLabel: string): Promise<void>;
  recordDmSafeOpen(label?: string): Promise<void>;
  renderOverlay(state: OverlayViewState): void;
  hideOverlay(): void;
  navigateTo(path: string): void;
}

export abstract class BasePlatformAdapter {
  abstract readonly platformId: PlatformId;
  abstract readonly platformLabel: string;
  abstract readonly shortTag: string;

  protected readonly ctx: AdapterHostContext;
  private started = false;
  private lastHref = '';
  private urlPollTimer: number | null = null;

  // Media lock state
  private mediaLocked = false;
  private mediaGuardInterval: number | null = null;
  private priorMuteStates = new WeakMap<HTMLMediaElement, boolean>();
  private lockedMediaElements = new Set<HTMLMediaElement>();

  constructor(ctx: AdapterHostContext) {
    this.ctx = ctx;
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.lastHref = location.href;

    window.addEventListener('scrollbreak:urlchange', this.handleWindowUrlChange);
    window.addEventListener('popstate', this.handleWindowUrlChange);

    // Lightweight fallback poll in case an SPA mutates location without standard pushState
    this.urlPollTimer = window.setInterval(() => {
      if (location.href !== this.lastHref) {
        const prev = this.lastHref;
        this.lastHref = location.href;
        this.onRouteChanged(new URL(this.lastHref), this.safeUrl(prev));
      }
    }, 350);

    this.onStart();
    this.onRouteChanged(new URL(this.lastHref), null);
  }

  destroy(): void {
    if (!this.started) return;
    this.started = false;
    window.removeEventListener('scrollbreak:urlchange', this.handleWindowUrlChange);
    window.removeEventListener('popstate', this.handleWindowUrlChange);
    if (this.urlPollTimer !== null) {
      window.clearInterval(this.urlPollTimer);
      this.urlPollTimer = null;
    }
    this.releaseMediaLock();
    this.onDestroy();
  }

  abstract onStart(): void;
  abstract onDestroy(): void;
  abstract onRouteChanged(currentUrl: URL, prevUrl: URL | null): void;
  abstract onStateUpdated(): void;

  private safeUrl(raw: string): URL | null {
    try {
      return raw ? new URL(raw) : null;
    } catch {
      return null;
    }
  }

  private handleWindowUrlChange = (): void => {
    const next = location.href;
    if (next === this.lastHref) return;
    const prev = this.lastHref;
    this.lastHref = next;
    this.onRouteChanged(new URL(next), this.safeUrl(prev));
  };

  protected engageMediaLock(): void {
    if (!this.mediaLocked) {
      this.mediaLocked = true;
      document.addEventListener('play', this.handleMediaGuardEvent, true);
      document.addEventListener('volumechange', this.handleMediaGuardEvent, true);
      this.mediaGuardInterval = window.setInterval(() => {
        if (this.mediaLocked) {
          this.pauseAndMuteAllMedia();
        }
      }, 280);
    }
    this.pauseAndMuteAllMedia();
  }

  protected releaseMediaLock(): void {
    if (!this.mediaLocked) return;
    this.mediaLocked = false;
    document.removeEventListener('play', this.handleMediaGuardEvent, true);
    document.removeEventListener('volumechange', this.handleMediaGuardEvent, true);
    if (this.mediaGuardInterval !== null) {
      window.clearInterval(this.mediaGuardInterval);
      this.mediaGuardInterval = null;
    }
    for (const el of this.lockedMediaElements) {
      const priorMuted = this.priorMuteStates.get(el);
      if (typeof priorMuted === 'boolean') {
        el.muted = priorMuted;
      }
    }
    this.lockedMediaElements.clear();
  }

  private handleMediaGuardEvent = (event: Event): void => {
    if (!this.mediaLocked) return;
    const target = event.target;
    if (target instanceof HTMLMediaElement) {
      this.lockSingleMediaElement(target);
    }
  };

  private pauseAndMuteAllMedia(): void {
    const mediaList = document.querySelectorAll<HTMLMediaElement>('video, audio');
    mediaList.forEach((el) => this.lockSingleMediaElement(el));
  }

  private lockSingleMediaElement(el: HTMLMediaElement): void {
    if (!this.priorMuteStates.has(el)) {
      this.priorMuteStates.set(el, el.muted);
    }
    this.lockedMediaElements.add(el);
    if (!el.muted) {
      el.muted = true;
    }
    if (!el.paused) {
      el.pause();
    }
  }
}
