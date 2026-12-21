import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Lock,
  RotateCcw,
  ShieldCheck,
  ZapOff,
} from 'lucide-react';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { HudPositionSelector } from '../components/HudPositionSelector';
import { IndustrialToggle } from '../components/IndustrialToggle';
import { LimitControl } from '../components/LimitControl';
import { PunishmentModal } from '../components/PunishmentModal';
import { usePunishedActions } from '../components/usePunishedActions';
import { WarpText } from '../components/WarpText';
import { DEFAULT_SETTINGS } from '../core/constants';
import {
  createEmptySessionState,
  createEmptyStats,
  formatDurationMs,
  getBucketSnapshot,
} from '../core/sessionEngine';
import {
  getFullSnapshot,
  subscribeStorageChanges,
  updateSettings,
} from '../core/storage';
import type {
  BucketSnapshot,
  ScrollBreakSessionState,
  ScrollBreakSettings,
  ScrollBreakStats,
} from '../types';

interface SessionRowProps {
  label: string;
  tag: string;
  enabled: boolean;
  snapshot: BucketSnapshot;
  accentHex: string;
  onReset: () => void;
}

const SessionBarRow: React.FC<SessionRowProps> = ({
  label,
  tag,
  enabled,
  snapshot,
  accentHex,
  onReset,
}) => {
  const slots = Array.from({ length: snapshot.limit }, (_, idx) => idx < snapshot.used);

  return (
    <div className="p-3 rounded bg-[#141417] border border-[#27272A] space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-1.5 py-0.5 rounded-[2px] bg-[#1A1A1E] border border-[#27272A] font-mono text-[9px] font-semibold tracking-[0.08em] text-[#A1A1AA]">
            {tag}
          </span>
          <span className="text-[12px] font-medium text-[#F4F4F5] truncate">
            {label}
          </span>
          {!enabled && (
            <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[#71717A]">
              OFF
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {snapshot.isLocked ? (
            <span
              className="inline-flex items-center gap-1 font-mono text-[10px] font-bold tabular-nums"
              style={{ color: accentHex }}
            >
              <Lock className="w-3 h-3" />
              {formatDurationMs(snapshot.cooldownRemainingMs)}
            </span>
          ) : (
            <span className="font-mono text-[11px] tabular-nums text-[#A1A1AA]">
              <strong
                className="font-bold"
                style={{
                  color: snapshot.isPreWarning ? accentHex : '#F4F4F5',
                }}
              >
                <AnimatedCounter value={snapshot.remaining} />
              </strong>{' '}
              / {snapshot.limit} left
            </span>
          )}

          {(snapshot.used > 0 || snapshot.isLocked) && (
            <button
              type="button"
              onClick={onReset}
              title={`Reset ${label} session`}
              className="p-1 rounded text-[#71717A] hover:text-[#F4F4F5] hover:bg-[#1A1A1E] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Segmented Slot Meter */}
      <div
        className="grid gap-1"
        style={{
          gridTemplateColumns: `repeat(${snapshot.limit}, minmax(0, 1fr))`,
        }}
      >
        {slots.map((filled, idx) => (
          <div
            key={idx}
            className="h-1.5 rounded-[1px] transition-colors duration-150"
            style={{
              backgroundColor: !enabled
                ? '#1F1F24'
                : filled
                  ? snapshot.isLocked || snapshot.isPreWarning
                    ? accentHex
                    : '#E4E4E7'
                  : '#27272A',
            }}
          />
        ))}
      </div>

      {snapshot.platformBreakdown && (
        <div className="flex items-center justify-between font-mono text-[9px] text-[#71717A] uppercase tracking-[0.06em]">
          <span>IG {snapshot.platformBreakdown.instagram}</span>
          <span>YT {snapshot.platformBreakdown.youtube}</span>
        </div>
      )}
    </div>
  );
};

export const PopupApp: React.FC = () => {
  const [settings, setSettings] = useState<ScrollBreakSettings>(DEFAULT_SETTINGS);
  const [session, setSession] = useState<ScrollBreakSessionState>(() =>
    createEmptySessionState(Date.now()),
  );
  const [stats, setStats] = useState<ScrollBreakStats>(() => createEmptyStats(Date.now()));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loaded, setLoaded] = useState(false);

  const loadSnapshot = useCallback(async () => {
    const snap = await getFullSnapshot();
    setSettings(snap.settings);
    setSession(snap.session);
    setStats(snap.stats);
    setNowMs(Date.now());
    setLoaded(true);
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

  const {
    pendingAction,
    clearPendingAction,
    requestResetSession,
    requestLimitMode,
    requestCustomLimit,
    requestToggleMaster,
  } = usePunishedActions(settings, session, loadSnapshot);

  return (
    <div
      className={`relative w-[340px] bg-[#0B0B0D] text-[#F4F4F5] border border-[#27272A] ${pendingAction ? 'min-h-[470px]' : ''
        }`}
    >
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3 bg-[#111114] border-b border-[#27272A]">
        <div className="flex flex-col min-w-0">
          <WarpText
            text="SCROLLBREAK"
            className="w-[172px] h-[24px]"
            fontSize={18}
            fontWeight={800}
            letterSpacing={0.09}
            accentColor={accentHex}
            warpStrength={0.024}
            pointerInfluence={0.9}
            pointerStrength={0.68}
            chromatic={0.42}
          />
          <div className="flex items-center gap-1.5 mt-0.5">
            <span
              className="inline-block w-1.5 h-1.5 rounded-full"
              style={{
                backgroundColor: settings.enabled ? '#10B981' : '#71717A',
              }}
            />
            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[#71717A]">
              {settings.enabled ? 'GUARDRAIL ACTIVE' : 'PAUSED'}
            </span>
          </div>
        </div>

        <IndustrialToggle
          checked={settings.enabled}
          accentTheme={settings.accentTheme}
          ariaLabel="Toggle ScrollBreak master active switch"
          onChange={requestToggleMaster}
        />
      </header>

      {!settings.enabled && loaded && (
        <div className="flex items-center gap-2 px-4 py-2 bg-[#1A140B] border-b border-[#27272A] font-mono text-[10px] text-[#F59E0B]">
          <ZapOff className="w-3.5 h-3.5 shrink-0" />
          All limits paused. Toggle switch above to resume.
        </div>
      )}

      {/* Body */}
      <main className="p-4 space-y-3.5">
        {/* Session Meters */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#71717A]">
              LIVE SESSION QUOTA
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#A1A1AA]">
              {settings.counterMode === 'unified' ? 'UNIFIED' : 'SEPARATE'}
            </span>
          </div>

          {settings.counterMode === 'unified' ? (
            <SessionBarRow
              label="Instagram + YouTube"
              tag="ALL"
              enabled={settings.enabled && (settings.platforms.instagram || settings.platforms.youtube)}
              snapshot={igSnap}
              accentHex={accentHex}
              onReset={() => requestResetSession('all')}
            />
          ) : (
            <div className="space-y-2">
              <SessionBarRow
                label="Instagram Reels"
                tag="IG"
                enabled={settings.enabled && settings.platforms.instagram}
                snapshot={igSnap}
                accentHex={accentHex}
                onReset={() => requestResetSession('instagram')}
              />
              <SessionBarRow
                label="YouTube Shorts"
                tag="YT"
                enabled={settings.enabled && settings.platforms.youtube}
                snapshot={ytSnap}
                accentHex={accentHex}
                onReset={() => requestResetSession('youtube')}
              />
            </div>
          )}
        </section>

        {/* Quick Cap Slider */}
        <section className="p-3 rounded bg-[#141417] border border-[#27272A] space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#71717A]">
              SESSION CAP (5–20)
            </span>
            <span className="font-mono text-[10px] text-[#A1A1AA]">
              {settings.cooldownMinutes}m reset
            </span>
          </div>
          <LimitControl
            compact
            limitMode={settings.limitMode}
            customLimit={settings.customLimit}
            accentTheme={settings.accentTheme}
            onChangeMode={requestLimitMode}
            onChangeLimit={requestCustomLimit}
          />
        </section>

        {/* Chat-Safe Mode Quick Toggle */}
        <section className="flex items-center justify-between gap-3 p-3 rounded bg-[#141417] border border-[#27272A]">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <ShieldCheck
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: settings.chatSafeMode ? '#10B981' : '#71717A' }}
              />
              <span className="text-[12px] font-medium text-[#F4F4F5]">
                Chat-Safe DM Mode
              </span>
            </div>
            <p className="mt-0.5 text-[10px] text-[#71717A] leading-snug">
              Exempt single IG Reels opened from DMs until you scroll past.
            </p>
          </div>
          <IndustrialToggle
            checked={settings.chatSafeMode}
            accentTheme={settings.accentTheme}
            ariaLabel="Toggle Instagram Chat-Safe DM Mode"
            onChange={(chatSafeMode) => void updateSettings({ chatSafeMode })}
          />
        </section>

        {/* HUD Pill Corner Positions (Per Platform) */}
        <section className="px-3 py-2.5 rounded bg-[#141417] border border-[#27272A] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#A1A1AA]">
              IG CORNER
            </span>
            <HudPositionSelector
              compact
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
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#27272A]/70">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#A1A1AA]">
              YT CORNER
            </span>
            <HudPositionSelector
              compact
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
        </section>

        {/* Home Feed Guards */}
        <section className="px-3 py-2.5 rounded bg-[#141417] border border-[#27272A] space-y-2">
          <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-[#71717A]">
            HOME FEED GUARDS
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#D4D4D8]">IG Hide Search Reels</span>
            <IndustrialToggle
              checked={settings.hideInstagramExploreReels}
              accentTheme={settings.accentTheme}
              ariaLabel="Toggle hiding Instagram Explore and Search Reels"
              onChange={(hideInstagramExploreReels) =>
                void updateSettings({ hideInstagramExploreReels })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#D4D4D8]">IG Block Search Autoplay</span>
            <IndustrialToggle
              checked={settings.blockInstagramExploreAutoplay}
              accentTheme={settings.accentTheme}
              ariaLabel="Toggle blocking autoplay on Instagram Search Reels"
              onChange={(blockInstagramExploreAutoplay) =>
                void updateSettings({ blockInstagramExploreAutoplay })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#D4D4D8]">IG Detect Home Feed Reels</span>
            <IndustrialToggle
              checked={settings.detectInstagramHomeFeed}
              accentTheme={settings.accentTheme}
              ariaLabel="Toggle detecting Instagram Home feed Reels"
              onChange={(detectInstagramHomeFeed) =>
                void updateSettings({ detectInstagramHomeFeed })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#D4D4D8]">IG Redirect Home → DMs</span>
            <IndustrialToggle
              checked={settings.strictHomeRedirect}
              accentTheme={settings.accentTheme}
              ariaLabel="Toggle strict Instagram Home redirect to DMs"
              onChange={(strictHomeRedirect) =>
                void updateSettings({ strictHomeRedirect })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#D4D4D8]">YT Hide Home Shorts</span>
            <IndustrialToggle
              checked={settings.hideYoutubeHomeShorts}
              accentTheme={settings.accentTheme}
              ariaLabel="Toggle hiding YouTube Home Shorts shelf"
              onChange={(hideYoutubeHomeShorts) =>
                void updateSettings({ hideYoutubeHomeShorts })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#D4D4D8]">YT Block Home Short Clicks</span>
            <IndustrialToggle
              checked={settings.blockYoutubeHomeShortsClick}
              accentTheme={settings.accentTheme}
              ariaLabel="Toggle blocking YouTube Home Shorts clicks"
              onChange={(blockYoutubeHomeShortsClick) =>
                void updateSettings({ blockYoutubeHomeShortsClick })
              }
            />
          </div>
        </section>

        {/* Quick Telemetry Strip */}
        <section className="grid grid-cols-3 gap-2 font-mono">
          <div className="px-2.5 py-2 rounded bg-[#111114] border border-[#27272A]">
            <div className="text-[9px] text-[#71717A] uppercase">BLOCKED</div>
            <div className="text-[13px] font-bold tabular-nums text-[#F4F4F5]">
              {stats.today.reelsBlocked + stats.today.shortsBlocked}
            </div>
          </div>
          <div className="px-2.5 py-2 rounded bg-[#111114] border border-[#27272A]">
            <div className="text-[9px] text-[#71717A] uppercase">DM SAFE</div>
            <div className="text-[13px] font-bold tabular-nums text-[#10B981]">
              {stats.today.dmsOpenedSafe}
            </div>
          </div>
          <div className="px-2.5 py-2 rounded bg-[#111114] border border-[#27272A]">
            <div className="text-[9px] text-[#71717A] uppercase">STREAK</div>
            <div
              className="text-[13px] font-bold tabular-nums"
              style={{ color: accentHex }}
            >
              {stats.currentStreakDays}d
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="flex items-center justify-between px-4 py-2.5 bg-[#111114] border-t border-[#27272A]">
        <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[#71717A]">
          Stop Scrolling, Start Living!
        </span>
        <button
          type="button"
          onClick={() => chrome.runtime.openOptionsPage()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1A1A1E] border border-[#27272A] hover:border-[#3F3F46] text-[11px] font-medium text-[#F4F4F5] transition-colors cursor-pointer"
        >
          Open Dashboard
          <ArrowUpRight className="w-3.5 h-3.5" style={{ color: accentHex }} />
        </button>
      </footer>

      <PunishmentModal
        compact
        action={pendingAction}
        accentTheme={settings.accentTheme}
        onCancel={clearPendingAction}
      />
    </div>
  );
};
