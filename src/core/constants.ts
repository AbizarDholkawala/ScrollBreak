import type { PlatformDescriptor, ScrollBreakSettings } from '../types';

export const STORAGE_KEYS = {
  SETTINGS: 'scrollbreak_settings',
  SESSION: 'scrollbreak_session',
  STATS: 'scrollbreak_stats',
} as const;

export const MIN_LIMIT = 5;
export const MAX_LIMIT = 20;
export const LIMIT_STEP = 5;
export const LIMIT_OPTIONS = [5, 10, 15, 20] as const;
export const STRICT_LIMIT = 5;
export const MIN_COOLDOWN_MINUTES = 5;
export const MAX_COOLDOWN_MINUTES = 120;

export const DEFAULT_SETTINGS: ScrollBreakSettings = {
  enabled: true,
  limitMode: 'custom',
  customLimit: 10,
  counterMode: 'separate',
  cooldownMinutes: 30,
  dailyResetEnabled: true,
  chatSafeMode: true,
  platforms: {
    instagram: true,
    youtube: true,
  },
  showHudPill: true,
  hudPosition: 'top-left',
  hudPositions: {
    instagram: 'top-left',
    youtube: 'bottom-right',
  },
  detectInstagramHomeFeed: true,
  strictHomeRedirect: false,
  hideInstagramExploreReels: true,
  blockInstagramExploreAutoplay: true,
  hideYoutubeHomeShorts: true,
  blockYoutubeHomeShortsClick: false,
  preWarningThreshold: 2,
  accentTheme: 'amber',
};

export const PLATFORM_REGISTRY: PlatformDescriptor[] = [
  {
    id: 'instagram',
    name: 'Instagram',
    shortTag: 'IG',
    feedName: 'Reels',
    hostPatterns: ['*://*.instagram.com/*'],
    comingSoon: false,
    description: 'Reels doomscroll limiter with Smart Chat-Safe DM exemption.',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    shortTag: 'YT',
    feedName: 'Shorts',
    hostPatterns: ['*://*.youtube.com/*'],
    comingSoon: false,
    description: 'Shorts SPA tracker keeping long-form videos & search unrestricted.',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    shortTag: 'TT',
    feedName: 'For You',
    hostPatterns: ['*://*.tiktok.com/*'],
    comingSoon: true,
    description: 'Adapter slot reserved for TikTok desktop web feed.',
  },
  {
    id: 'reddit',
    name: 'Reddit',
    shortTag: 'RD',
    feedName: 'Watch Feed',
    hostPatterns: ['*://*.reddit.com/*'],
    comingSoon: true,
    description: 'Adapter slot reserved for vertical short-video reels.',
  },
  {
    id: 'x',
    name: 'X / Twitter',
    shortTag: 'X',
    feedName: 'Immersive Video',
    hostPatterns: ['*://*.x.com/*', '*://*.twitter.com/*'],
    comingSoon: true,
    description: 'Adapter slot reserved for X full-screen video swiping.',
  },
];
