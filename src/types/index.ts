export type PlatformId = 'instagram' | 'youtube';
export type FuturePlatformId = 'tiktok' | 'reddit' | 'x';
export type AnyPlatformId = PlatformId | FuturePlatformId;

export type LimitMode = 'strict' | 'custom';
export type CounterMode = 'unified' | 'separate';
export type AccentTheme = 'amber' | 'cyan';
export type HudPosition = 'top-right' | 'top-left' | 'bottom-left' | 'bottom-right';

export interface ScrollBreakSettings {
  enabled: boolean;
  limitMode: LimitMode;
  customLimit: number; // 5, 10, 15, 20
  counterMode: CounterMode;
  cooldownMinutes: number; // 5..120, default 30
  dailyResetEnabled: boolean;
  chatSafeMode: boolean;
  platforms: {
    instagram: boolean;
    youtube: boolean;
  };
  showHudPill: boolean;
  hudPosition: HudPosition;
  hudPositions: {
    instagram: HudPosition;
    youtube: HudPosition;
  };
  detectInstagramHomeFeed: boolean;
  strictHomeRedirect: boolean;
  hideInstagramExploreReels: boolean;
  blockInstagramExploreAutoplay: boolean;
  hideYoutubeHomeShorts: boolean;
  blockYoutubeHomeShortsClick: boolean;
  preWarningThreshold: number; // default 2
  accentTheme: AccentTheme;
}

export interface SessionBucket {
  used: number;
  seenIds: string[];
  lastActivityAt: number;
  lockedUntil: number | null;
  sessionDate: string; // YYYY-MM-DD local
}

export interface ScrollBreakSessionState {
  unified: SessionBucket;
  instagram: SessionBucket;
  youtube: SessionBucket;
}

export interface DailyStats {
  date: string; // YYYY-MM-DD local
  reelsBlocked: number;
  shortsBlocked: number;
  reelsConsumed: number;
  shortsConsumed: number;
  dmsOpenedSafe: number;
}

export interface ActivityEvent {
  id: string;
  timestamp: number;
  platform: PlatformId;
  kind: 'consumed' | 'blocked' | 'dm_safe' | 'reset';
  label: string;
}

export interface ScrollBreakStats {
  today: DailyStats;
  history: DailyStats[];
  currentStreakDays: number;
  lastActiveDate: string;
  totalBlocksAllTime: number;
  totalDmsSafeAllTime: number;
  recentEvents: ActivityEvent[];
}

export interface BucketSnapshot {
  used: number;
  limit: number;
  remaining: number;
  isLocked: boolean;
  lockedUntil: number | null;
  cooldownRemainingMs: number;
  inactivityResetInMs: number | null;
  isPreWarning: boolean;
  platformBreakdown?: {
    instagram: number;
    youtube: number;
  };
}

export type ChatSafePhase = 'NONE' | 'EXEMPT' | 'DOOMSCROLL';

export interface OverlayViewState {
  visible: boolean;
  platform: PlatformId;
  platformLabel: string;
  shortTag: string; // 'IG' | 'YT'
  mode: 'hud' | 'locked' | 'chat_exempt' | 'toast';
  used: number;
  limit: number;
  remaining: number;
  lockedUntil: number | null;
  counterMode: CounterMode;
  accentTheme: AccentTheme;
  hudPosition: HudPosition;
  exemptReelId?: string | null;
  toastTitle?: string;
  toastSubtitle?: string;
  primaryExitLabel: string;
  primaryExitHref: string;
}

export type RuntimeMessage =
  | { type: 'SCROLLBREAK_CLOSE_TAB' }
  | { type: 'SCROLLBREAK_OPEN_OPTIONS' }
  | { type: 'SCROLLBREAK_RESET_SESSION'; platform?: PlatformId | 'all' }
  | { type: 'SCROLLBREAK_SYNC_NOW' };

export interface PlatformDescriptor {
  id: AnyPlatformId;
  name: string;
  shortTag: string;
  feedName: string;
  hostPatterns: string[];
  comingSoon: boolean;
  description: string;
}
