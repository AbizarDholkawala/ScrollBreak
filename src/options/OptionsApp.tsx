import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Clock,
  Flame,
  Layers,
  Lock,
  MessageSquareHeart,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { HudPositionSelector } from '../components/HudPositionSelector';
import { IndustrialToggle } from '../components/IndustrialToggle';
import { LimitControl } from '../components/LimitControl';
import { PunishmentModal } from '../components/PunishmentModal';
import { SegmentedControl } from '../components/SegmentedControl';
import { usePunishedActions } from '../components/usePunishedActions';
import { WarpText } from '../components/WarpText';
import {
  DEFAULT_SETTINGS,
  MAX_COOLDOWN_MINUTES,
  MIN_COOLDOWN_MINUTES,
  PLATFORM_REGISTRY,
} from '../core/constants';
import {
  createEmptySessionState,
  createEmptyStats,
  formatDurationMs,
  getBucketSnapshot,
} from '../core/sessionEngine';
import {
  getFullSnapshot,
  mutateResetStats,
  subscribeStorageChanges,
  updateSettings,
} from '../core/storage';
import type {
  AccentTheme,
  CounterMode,
  PlatformId,
  ScrollBreakSessionState,
  ScrollBreakSettings,
  ScrollBreakStats,
} from '../types';

const COOLDOWN_PRESETS = [15, 30, 45, 60];

export const OptionsApp: React.FC = () => {
  const [settings, setSettings] = useState<ScrollBreakSettings>(DEFAULT_SETTINGS);
  const [session, setSession] = useState<ScrollBreakSessionState>(() =>
    createEmptySessionState(Date.now()),
  );
  const [stats, setStats] = useState<ScrollBreakStats>(() => createEmptyStats(Date.now()));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmClearStats, setConfirmClearStats] = useState(false);

  const loadSnapshot = useCallback(async () => {
    const snap = await getFullSnapshot();
    setSettings(snap.settings);
    setSession(snap.session);
    setStats(snap.stats);
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    void loadSnapshot();
    const unsub = subscribeStorageChanges(() => {
      void loadSnapshot();
    });
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [loadSnapshot]);

  const accentHex = settings.accentTheme === 'cyan' ? '#06B6D4' : '#F59E0B';
  const igSnap = getBucketSnapshot(session, settings, 'instagram', nowMs);
  const ytSnap = getBucketSnapshot(session, settings, 'youtube', nowMs);

  const weeklySeries = useMemo(() => {
    const allDays = [...stats.history.slice(-6), stats.today];
    const maxVal = Math.max(
      1,
      ...allDays.map((d) => d.reelsConsumed + d.shortsConsumed + d.reelsBlocked + d.shortsBlocked),
    );
    return { days: allDays, maxVal };
  }, [stats]);

  const todayBlockedTotal = stats.today.reelsBlocked + stats.today.shortsBlocked;
  const todayWatchedTotal = stats.today.reelsConsumed + stats.today.shortsConsumed;

  const {
    pendingAction,
    clearPendingAction,
    requestResetSession,
    requestLimitMode,
    requestCustomLimit,
    requestCooldownMinutes,
    requestToggleMaster,
    requestTogglePlatform,
    requestCounterMode,
  } = usePunishedActions(settings, session, loadSnapshot);

  const handleClearStats = async () => {
    if (!confirmClearStats) {
      setConfirmClearStats(true);
      window.setTimeout(() => setConfirmClearStats(false), 3500);
      return;
    }
    await mutateResetStats();
    setConfirmClearStats(false);
    await loadSnapshot();
  };

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-[#F4F4F5]">
      {/* Top Industrial Grid Hero */}
      <header
        className="border-b border-[#27272A]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(39,39,42,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(39,39,42,0.22) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      >
        <div className="max-w-5xl mx-auto px-6 py-7 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="px-2 py-0.5 rounded-[2px] bg-[#141417] border border-[#27272A] font-mono text-[10px] tracking-[0.12em] uppercase text-[#A1A1AA]">
                ANTI-DOOMSCROLL ENGINE
              </span>
              <span className="px-2 py-0.5 rounded-[2px] bg-[#141417] border border-[#27272A] font-mono text-[10px] tracking-[0.08em] uppercase text-[#10B981]">
                100% LOCAL
              </span>
            </div>

            <WarpText
              text="SCROLLBREAK"
              className="w-[360px] max-w-full h-[54px]"
              fontSize={40}
              fontWeight={800}
              letterSpacing={0.09}
              accentColor={accentHex}
              warpStrength={0.025}
              warpScale={1.8}
              pointerInfluence={0.9}
              pointerStrength={0.72}
              chromatic={0.45}
            />

            <p className="text-[13px] text-[#A1A1AA] max-w-xl">
              Precision session limits for Instagram Reels and YouTube Shorts with Chat-Safe DM
              exemption. Hover or click the wordmark to test the refraction lens.
            </p>
          </div>

          {/* Master Controls */}
          <div className="flex flex-wrap items-center gap-3 self-start md:self-center">
            <SegmentedControl<AccentTheme>
              value={settings.accentTheme}
              onChange={(accentTheme) => void updateSettings({ accentTheme })}
              accentTheme={settings.accentTheme}
              options={[
                { value: 'amber', label: 'Amber' },
                { value: 'cyan', label: 'Cyan' },
              ]}
            />

            <div className="flex items-center gap-3 px-3.5 py-2 rounded bg-[#141417] border border-[#27272A]">
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{
                    backgroundColor: settings.enabled ? '#10B981' : '#71717A',
                  }}
                />
                <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#F4F4F5]">
                  {settings.enabled ? 'ACTIVE' : 'PAUSED'}
                </span>
              </div>
              <IndustrialToggle
                checked={settings.enabled}
                accentTheme={settings.accentTheme}
                ariaLabel="Toggle ScrollBreak active state"
                onChange={requestToggleMaster}
              />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-7 space-y-6">
        {/* Local Activity Monitor Cards */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4" style={{ color: accentHex }} />
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A1A1AA]">
                LOCAL ACTIVITY MONITOR
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void handleClearStats()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#141417] border border-[#27272A] hover:border-[#3F3F46] font-mono text-[10px] uppercase tracking-[0.06em] text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              {confirmClearStats ? 'Click Again to Wipe' : 'Clear Stats'}
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded bg-[#141417] border border-[#27272A]">
              <div className="flex items-center justify-between text-[#71717A] font-mono text-[10px] uppercase tracking-[0.08em]">
                <span>TODAY BLOCKED</span>
                <ShieldAlert className="w-3.5 h-3.5" style={{ color: accentHex }} />
              </div>
              <div className="mt-2 font-mono text-[26px] font-bold text-[#F4F4F5]">
                <AnimatedCounter value={todayBlockedTotal} />
              </div>
              <div className="mt-1 font-mono text-[10px] text-[#71717A]">
                IG - {stats.today.reelsBlocked} · YT - {stats.today.shortsBlocked}
              </div>
            </div>

            <div className="p-4 rounded bg-[#141417] border border-[#27272A]">
              <div className="flex items-center justify-between text-[#71717A] font-mono text-[10px] uppercase tracking-[0.08em]">
                <span>DMS SAFELY-OPENED</span>
                <MessageSquareHeart className="w-3.5 h-3.5 text-[#10B981]" />
              </div>
              <div className="mt-2 font-mono text-[26px] font-bold text-[#10B981]">
                <AnimatedCounter value={stats.today.dmsOpenedSafe} />
              </div>
              <div className="mt-1 font-mono text-[10px] text-[#71717A]">
                All-time {stats.totalDmsSafeAllTime} exempt
              </div>
            </div>

            <div className="p-4 rounded bg-[#141417] border border-[#27272A]">
              <div className="flex items-center justify-between text-[#71717A] font-mono text-[10px] uppercase tracking-[0.08em]">
                <span>TODAY'S WATCHLIST</span>
                <Layers className="w-3.5 h-3.5 text-[#A1A1AA]" />
              </div>
              <div className="mt-2 font-mono text-[26px] font-bold text-[#F4F4F5]">
                <AnimatedCounter value={todayWatchedTotal} />
              </div>
              <div className="mt-1 font-mono text-[10px] text-[#71717A]">
                IG - {stats.today.reelsConsumed} · YT - {stats.today.shortsConsumed}
              </div>
            </div>

            <div className="p-4 rounded bg-[#141417] border border-[#27272A]">
              <div className="flex items-center justify-between text-[#71717A] font-mono text-[10px] uppercase tracking-[0.08em]">
                <span>GUARDRAIL STREAK</span>
                <Flame className="w-3.5 h-3.5" style={{ color: accentHex }} />
              </div>
              <div
                className="mt-2 font-mono text-[26px] font-bold"
                style={{ color: accentHex }}
              >
                <AnimatedCounter value={stats.currentStreakDays} />
                <span className="text-[14px] text-[#71717A] ml-1">DAYS</span>
              </div>
              <div className="mt-1 font-mono text-[10px] text-[#71717A]">
                Consecutive days
              </div>
            </div>
          </div>
        </section>

        {/* Two-Column Core Configuration */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Limits & Rules (6 cols) */}
          <section className="lg:col-span-6 p-5 rounded bg-[#141417] border border-[#27272A] space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#27272A]">
              <div>
                <h2 className="text-[15px] font-semibold text-[#F4F4F5]">
                  Limits & Session Rules
                </h2>
                <p className="text-[12px] text-[#71717A]">
                  Synced via <code className="font-mono text-[#A1A1AA]">chrome.storage.sync</code> across active tabs instantly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => requestResetSession('all')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1A1A1E] border border-[#27272A] hover:border-[#3F3F46] font-mono text-[10px] uppercase tracking-[0.06em] text-[#F4F4F5] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" style={{ color: accentHex }} />
                Reset Session
              </button>
            </div>

            {/* Limit Cap */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#A1A1AA]">
                  DOOMSCROLL CAP PER SESSION
                </label>
                <span className="font-mono text-[10px] text-[#71717A]">5 – 20 scrolls</span>
              </div>
              <LimitControl
                limitMode={settings.limitMode}
                customLimit={settings.customLimit}
                accentTheme={settings.accentTheme}
                onChangeMode={requestLimitMode}
                onChangeLimit={requestCustomLimit}
              />
            </div>

            {/* Counter Mode: Separate vs Unified */}
            <div className="pt-3 border-t border-[#27272A] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="text-[13px] font-medium text-[#F4F4F5]">
                  Counter Scope
                </div>
                <p className="text-[11px] text-[#71717A]">
                  {settings.counterMode === 'unified'
                    ? 'Instagram Reels & YouTube Shorts share one global cap.'
                    : 'Instagram Reels & YouTube Shorts track independent caps.'}
                </p>
              </div>
              <SegmentedControl<CounterMode>
                value={settings.counterMode}
                onChange={requestCounterMode}
                accentTheme={settings.accentTheme}
                options={[
                  { value: 'separate', label: 'Separate' },
                  { value: 'unified', label: 'Unified' },
                ]}
              />
            </div>

            {/* Cooldown Duration */}
            <div className="pt-3 border-t border-[#27272A] space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-[#A1A1AA]" />
                  <span className="text-[13px] font-medium text-[#F4F4F5]">
                    Cooldown & Inactivity Reset
                  </span>
                </div>
                <span
                  className="font-mono text-[12px] font-bold tabular-nums"
                  style={{ color: accentHex }}
                >
                  {settings.cooldownMinutes} MIN
                </span>
              </div>

              <input
                type="range"
                min={MIN_COOLDOWN_MINUTES}
                max={MAX_COOLDOWN_MINUTES}
                step={5}
                value={settings.cooldownMinutes}
                onChange={(e) => requestCooldownMinutes(Number(e.target.value))}
                className="w-full"
                style={{ accentColor: accentHex }}
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {COOLDOWN_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => requestCooldownMinutes(mins)}
                      className={`px-2 py-1 rounded font-mono text-[10px] border transition-colors cursor-pointer ${settings.cooldownMinutes === mins
                        ? 'bg-[#1A1A1E] border-[#3F3F46] text-[#F4F4F5] font-semibold'
                        : 'bg-[#0B0B0D] border-[#27272A] text-[#71717A] hover:text-[#A1A1AA]'
                        }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[10px] text-[#71717A]">
                  Resets on inactivity or lockout expiry
                </span>
              </div>
            </div>

            {/* Daily Reset & HUD Toggles */}
            <div className="pt-3 border-t border-[#27272A] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[13px] font-medium text-[#F4F4F5]">
                    Scheduled Daily Midnight Reset
                  </div>
                  <p className="text-[11px] text-[#71717A]">
                    Automatically clears active counters at local midnight.
                  </p>
                </div>
                <IndustrialToggle
                  checked={settings.dailyResetEnabled}
                  accentTheme={settings.accentTheme}
                  ariaLabel="Toggle daily midnight reset"
                  onChange={(dailyResetEnabled) => void updateSettings({ dailyResetEnabled })}
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[13px] font-medium text-[#F4F4F5]">
                      In-Page Pre-Warning HUD Pill
                    </div>
                    <p className="text-[11px] text-[#71717A]">
                      Compact corner indicator showing remaining quota or Chat-Safe status.
                    </p>
                  </div>
                  <IndustrialToggle
                    checked={settings.showHudPill}
                    accentTheme={settings.accentTheme}
                    ariaLabel="Toggle corner HUD pill"
                    onChange={(showHudPill) => void updateSettings({ showHudPill })}
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#A1A1AA]">
                      HUD OVERLAY CORNERS
                    </span>
                    <span className="font-mono text-[10px] text-[#71717A]">
                      Per-platform placement
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[#71717A]">
                      Instagram Reels
                    </span>
                    <HudPositionSelector
                      value={settings.hudPositions.instagram}
                      disabled={!settings.showHudPill}
                      accentTheme={settings.accentTheme}
                      onChange={(instagram) =>
                        void updateSettings({
                          hudPositions: { ...settings.hudPositions, instagram },
                        })
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[#71717A]">
                      YouTube Shorts
                    </span>
                    <HudPositionSelector
                      value={settings.hudPositions.youtube}
                      disabled={!settings.showHudPill}
                      accentTheme={settings.accentTheme}
                      onChange={(youtube) =>
                        void updateSettings({
                          hudPositions: { ...settings.hudPositions, youtube },
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Right Column: Active Platforms & Chat-Safe Guard (6 cols) */}
          <div className="lg:col-span-6 flex flex-col gap-5">
            <section className="p-5 rounded bg-[#141417] border border-[#27272A] space-y-4">
              <div className="pb-3 border-b border-[#27272A]">
                <h2 className="text-[15px] font-semibold text-[#F4F4F5]">
                  Platforms
                </h2>
                <p className="text-[12px] text-[#71717A]">
                  Independent controls for Instagram Reels and YouTube Shorts.
                </p>
              </div>

              <div className="space-y-3">
                {PLATFORM_REGISTRY.filter((plat) => !plat.comingSoon).map((plat) => {
                  const isEnabled =
                    plat.id === 'instagram'
                      ? settings.platforms.instagram
                      : settings.platforms.youtube;
                  const snap = plat.id === 'instagram' ? igSnap : ytSnap;
                  const slots = Array.from({ length: snap.limit }, (_, idx) => idx < snap.used);

                  return (
                    <div
                      key={plat.id}
                      className="p-4 rounded bg-[#0B0B0D] border border-[#27272A] space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded-[2px] bg-[#1A1A1E] border border-[#27272A] font-mono text-[9px] font-bold text-[#A1A1AA]">
                              {plat.shortTag}
                            </span>
                            <span className="text-[13px] font-semibold text-[#F4F4F5]">
                              {plat.name}
                            </span>
                            <span className="font-mono text-[10px] text-[#71717A]">
                              / {plat.feedName}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#71717A]">{plat.description}</p>
                        </div>

                        <IndustrialToggle
                          checked={isEnabled}
                          accentTheme={settings.accentTheme}
                          ariaLabel={`Toggle ${plat.name} guardrail`}
                          onChange={(val) => {
                            if (plat.id === 'instagram' || plat.id === 'youtube') {
                              requestTogglePlatform(plat.id, val);
                            }
                          }}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div
                          className="grid gap-1"
                          style={{
                            gridTemplateColumns: `repeat(${snap.limit}, minmax(0, 1fr))`,
                          }}
                        >
                          {slots.map((filled, idx) => (
                            <div
                              key={idx}
                              className="h-1.5 rounded-[1px] transition-colors duration-150"
                              style={{
                                backgroundColor: !isEnabled
                                  ? '#1F1F24'
                                  : filled
                                    ? snap.isLocked || snap.isPreWarning
                                      ? accentHex
                                      : '#E4E4E7'
                                    : '#27272A',
                              }}
                            />
                          ))}
                        </div>

                        <div className="flex items-center justify-between font-mono text-[10px]">
                          {snap.isLocked ? (
                            <span
                              className="inline-flex items-center gap-1 font-semibold"
                              style={{ color: accentHex }}
                            >
                              <Lock className="w-3 h-3" />
                              LOCKED · {formatDurationMs(snap.cooldownRemainingMs)}
                            </span>
                          ) : (
                            <span className="text-[#A1A1AA] tabular-nums">
                              Session:{' '}
                              <strong className="text-[#F4F4F5]">{snap.remaining}</strong> /{' '}
                              {snap.limit} remaining
                            </span>
                          )}
                          {(snap.used > 0 || snap.isLocked) && (
                            <button
                              type="button"
                              onClick={() => requestResetSession(plat.id as PlatformId)}
                              className="text-[#71717A] hover:text-[#F4F4F5] underline cursor-pointer"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>

                      {plat.id === 'instagram' && (
                        <div className="pt-3 border-t border-[#27272A]/80 space-y-2.5">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="text-[12px] font-medium text-[#F4F4F5]">
                                Hide Explore / Search Reels
                              </div>
                              <p className="text-[10px] text-[#71717A]">
                                Hides the Explore grid on <code className="font-mono text-[#A1A1AA]">/explore/*</code> while keeping profile search functional.
                              </p>
                            </div>
                            <IndustrialToggle
                              checked={settings.hideInstagramExploreReels}
                              accentTheme={settings.accentTheme}
                              ariaLabel="Toggle hiding Instagram Explore and Search Reels"
                              onChange={(hideInstagramExploreReels) =>
                                void updateSettings({ hideInstagramExploreReels })
                              }
                            />
                          </div>

                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="text-[12px] font-medium text-[#F4F4F5]">
                                Block Search Reels Autoplay
                              </div>
                              <p className="text-[10px] text-[#71717A]">
                                Prevents Reels on <code className="font-mono text-[#A1A1AA]">/explore/*</code> from autoplaying on hover even when visible.
                              </p>
                            </div>
                            <IndustrialToggle
                              checked={settings.blockInstagramExploreAutoplay}
                              accentTheme={settings.accentTheme}
                              ariaLabel="Toggle blocking autoplay on Instagram Search Reels"
                              onChange={(blockInstagramExploreAutoplay) =>
                                void updateSettings({ blockInstagramExploreAutoplay })
                              }
                            />
                          </div>

                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="text-[12px] font-medium text-[#F4F4F5]">
                                Detect Home Feed Reels
                              </div>
                              <p className="text-[10px] text-[#71717A]">
                                Track &amp; count Reels/video posts while scrolling <code className="font-mono text-[#A1A1AA]">/</code>.
                              </p>
                            </div>
                            <IndustrialToggle
                              checked={settings.detectInstagramHomeFeed}
                              accentTheme={settings.accentTheme}
                              ariaLabel="Toggle detecting Instagram Home feed Reels"
                              onChange={(detectInstagramHomeFeed) =>
                                void updateSettings({ detectInstagramHomeFeed })
                              }
                            />
                          </div>

                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="text-[12px] font-medium text-[#F4F4F5]">
                                Strict Home Redirect (DMs Only When Capped)
                              </div>
                              <p className="text-[10px] text-[#71717A]">
                                Auto-redirects <code className="font-mono text-[#A1A1AA]">/</code> to DMs &amp; blocks returning Home once limit is hit.
                              </p>
                            </div>
                            <IndustrialToggle
                              checked={settings.strictHomeRedirect}
                              accentTheme={settings.accentTheme}
                              ariaLabel="Toggle strict Instagram Home redirect to DMs"
                              onChange={(strictHomeRedirect) =>
                                void updateSettings({ strictHomeRedirect })
                              }
                            />
                          </div>
                        </div>
                      )}

                      {plat.id === 'youtube' && (
                        <div className="pt-3 border-t border-[#27272A]/80 space-y-2.5">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="text-[12px] font-medium text-[#F4F4F5]">
                                Hide Home Shorts Shelf
                              </div>
                              <p className="text-[10px] text-[#71717A]">
                                Remove the Shorts shelf from the YouTube Home feed.
                              </p>
                            </div>
                            <IndustrialToggle
                              checked={settings.hideYoutubeHomeShorts}
                              accentTheme={settings.accentTheme}
                              ariaLabel="Toggle hiding YouTube Home Shorts shelf"
                              onChange={(hideYoutubeHomeShorts) =>
                                void updateSettings({ hideYoutubeHomeShorts })
                              }
                            />
                          </div>

                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className="text-[12px] font-medium text-[#F4F4F5]">
                                Block Home Shorts Clicks
                              </div>
                              <p className="text-[10px] text-[#71717A]">
                                Prevent opening Shorts from YouTube Home even while quota remains.
                              </p>
                            </div>
                            <IndustrialToggle
                              checked={settings.blockYoutubeHomeShortsClick}
                              accentTheme={settings.accentTheme}
                              ariaLabel="Toggle blocking YouTube Home Shorts clicks"
                              onChange={(blockYoutubeHomeShortsClick) =>
                                void updateSettings({ blockYoutubeHomeShortsClick })
                              }
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Smart Chat-Safe Mode Visual Diagram */}
            <section className="flex-1 p-5 rounded bg-[#141417] border border-[#27272A] flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#27272A]">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck
                    className="w-5 h-5 mt-0.5 shrink-0"
                    style={{ color: settings.chatSafeMode ? '#10B981' : '#71717A' }}
                  />
                  <div>
                    <h2 className="text-[15px] font-semibold text-[#F4F4F5]">
                      Smart Chat-Safe Mode
                    </h2>
                    <p className="text-[11px] text-[#71717A]">
                      Keeps Instagram DMs & single DM-shared Reels open without counting them to the daily limit.
                    </p>
                  </div>
                </div>
                <IndustrialToggle
                  checked={settings.chatSafeMode}
                  accentTheme={settings.accentTheme}
                  ariaLabel="Toggle Instagram Chat-Safe Mode"
                  onChange={(chatSafeMode) => void updateSettings({ chatSafeMode })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded bg-[#0B0B0D] border border-[#27272A]">
                  <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-[#71717A]">
                    01. ORIGIN
                  </div>
                  <div className="mt-1 text-[12px] font-semibold text-[#F4F4F5]">
                    DM Thread
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#71717A]">
                    <code className="font-mono text-[#A1A1AA]">direct</code> routes stay unrestricted.
                  </p>
                </div>

                <div className="p-3 rounded bg-[#0B0B0D] border border-[#10B981]/40">
                  <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.1em] text-[#10B981]">
                    <span>02. DM CLICK</span>
                    <ArrowRight className="w-3 h-3" />
                  </div>
                  <div className="mt-1 text-[12px] font-semibold text-[#F4F4F5]">
                    Single Reel Exempt
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                    Opening a reel from a chat does <strong className="text-[#10B981]">not</strong> count.
                  </p>
                </div>

                <div className="p-3 rounded bg-[#0B0B0D] border border-[#27272A]">
                  <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                    <span>03. RETURN</span>
                    <RotateCcw className="w-3 h-3" />
                  </div>
                  <div className="mt-1 text-[12px] font-semibold text-[#F4F4F5]">
                    Back to DMs
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#71717A]">
                    Next friend&apos;s Reel clicked inside the DM is also exempted.
                  </p>
                </div>

                <div
                  className="p-3 rounded bg-[#0B0B0D]"
                  style={{ border: `1px solid ${accentHex}66` }}
                >
                  <div
                    className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.1em]"
                    style={{ color: accentHex }}
                  >
                    <span>04. SCROLL PAST</span>
                    <ShieldAlert className="w-3 h-3" />
                  </div>
                  <div className="mt-1 text-[12px] font-semibold text-[#F4F4F5]">
                    Doomscroll Mode
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                    Mouse Scroll / <code className="font-mono">ArrowDown</code> / <code className="font-mono">j</code> activates ScrollBreak &amp; counts to the daily limit (If available).
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>

        {/* 7-Day Activity & Event Log */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-5 p-5 rounded bg-[#141417] border border-[#27272A] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#27272A]">
              <h2 className="text-[14px] font-semibold text-[#F4F4F5]">
                7-Day Local Activity
              </h2>
              <span className="font-mono text-[10px] text-[#71717A]">WATCHED / BLOCKED</span>
            </div>

            <div className="h-36 flex items-end gap-2 pt-4">
              {weeklySeries.days.map((day) => {
                const watched = day.reelsConsumed + day.shortsConsumed;
                const blocked = day.reelsBlocked + day.shortsBlocked;
                const total = watched + blocked;
                const heightPct = Math.max(6, Math.round((total / weeklySeries.maxVal) * 100));
                return (
                  <div key={day.date} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="font-mono text-[9px] text-[#71717A] tabular-nums">
                      {total}
                    </span>
                    <div className="w-full flex flex-col justify-end h-24 bg-[#0B0B0D] border border-[#27272A] rounded-[2px] overflow-hidden">
                      <div
                        className="w-full transition-all duration-300"
                        style={{
                          height: `${heightPct}%`,
                          backgroundColor: blocked > 0 ? accentHex : '#3F3F46',
                        }}
                      />
                    </div>
                    <span className="font-mono text-[9px] text-[#71717A]">
                      {day.date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="lg:col-span-7 p-5 rounded bg-[#141417] border border-[#27272A] space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-[#27272A]">
              <h2 className="text-[14px] font-semibold text-[#F4F4F5]">
                Recent Local Event Log
              </h2>
              <span className="font-mono text-[10px] text-[#71717A]">
                chrome.storage.local
              </span>
            </div>

            {stats.recentEvents.length === 0 ? (
              <div className="py-8 text-center font-mono text-[11px] text-[#71717A]">
                No guardrail interventions or DM exemptions recorded yet today.
              </div>
            ) : (
              <div className="max-h-44 overflow-y-auto divide-y divide-[#27272A] pr-1">
                {stats.recentEvents.map((ev) => {
                  const timeStr = new Date(ev.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  });
                  const badgeColor =
                    ev.kind === 'blocked'
                      ? accentHex
                      : ev.kind === 'dm_safe'
                        ? '#10B981'
                        : '#A1A1AA';

                  return (
                    <div
                      key={ev.id}
                      className="py-2 flex items-center justify-between gap-3 text-[11px]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-[10px] text-[#71717A] tabular-nums shrink-0">
                          {timeStr}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded-[2px] bg-[#0B0B0D] border border-[#27272A] font-mono text-[9px] font-semibold uppercase shrink-0"
                          style={{ color: badgeColor }}
                        >
                          {ev.platform === 'instagram' ? 'IG' : 'YT'}
                        </span>
                        <span className="text-[#D4D4D8] truncate">{ev.label}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>

      <PunishmentModal
        action={pendingAction}
        accentTheme={settings.accentTheme}
        onCancel={clearPendingAction}
      />
    </div>
  );
};
