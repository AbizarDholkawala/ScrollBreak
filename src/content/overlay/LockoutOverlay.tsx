import React, { useEffect, useState } from 'react';
import { ArrowLeft, ShieldAlert, SlidersHorizontal, X } from 'lucide-react';
import { formatDurationMs } from '../../core/sessionEngine';
import type { OverlayViewState } from '../../types';

interface LockoutOverlayProps {
  state: OverlayViewState;
  onPrimaryExit: (href: string) => void;
  onCloseTab: () => void;
  onOpenOptions: () => void;
}

export const LockoutOverlay: React.FC<LockoutOverlayProps> = ({
  state,
  onPrimaryExit,
  onCloseTab,
  onOpenOptions,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const blockScrollKeys = (event: KeyboardEvent) => {
      if (
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp' ||
        event.key === 'PageDown' ||
        event.key === 'PageUp' ||
        event.key === ' ' ||
        event.key === 'j' ||
        event.key === 'k'
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('keydown', blockScrollKeys, true);
    return () => window.removeEventListener('keydown', blockScrollKeys, true);
  }, []);

  const accentHex = state.accentTheme === 'cyan' ? '#06B6D4' : '#F59E0B';
  const remainingMs = state.lockedUntil ? Math.max(0, state.lockedUntil - nowMs) : 0;
  const countdownText = formatDurationMs(remainingMs);

  return (
    <div
      onWheel={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483647,
        pointerEvents: 'auto',
        backgroundColor: 'rgba(11, 11, 13, 0.96)',
        backgroundImage:
          'linear-gradient(to right, rgba(39,39,42,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(39,39,42,0.22) 1px, transparent 1px)',
        backgroundSize: '36px 36px',
      }}
      className="flex items-center justify-center p-6 text-[#F4F4F5] select-none"
    >
      <div className="w-full max-w-[440px] rounded-lg bg-[#111114] border border-[#27272A] shadow-2xl overflow-hidden">
        {/* Top Industrial Telemetry Bar */}
        <div className="flex items-center justify-between px-5 py-3 bg-[#16161A] border-b border-[#27272A]">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" style={{ color: accentHex }} />
            <span className="font-mono text-[11px] font-bold tracking-[0.12em] uppercase text-[#F4F4F5]">
              SCROLLBREAK • LOCKOUT
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#1F1F24] border border-[#27272A] font-mono text-[10px] tracking-[0.08em] uppercase text-[#A1A1AA]">
              {state.platformLabel}
            </span>
            {state.counterMode === 'unified' && (
              <span className="px-2 py-0.5 rounded bg-[#1F1F24] border border-[#27272A] font-mono text-[10px] tracking-[0.08em] uppercase text-[#A1A1AA]">
                UNIFIED
              </span>
            )}
          </div>
        </div>

        {/* Main Content */}
        <div className="p-6 space-y-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#71717A] mb-1.5">
              SESSION CAP REACHED
            </p>
            <h2 className="text-[22px] font-semibold tracking-tight text-[#F4F4F5] leading-snug">
              Break the loop. Step back to focus.
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[#A1A1AA]">
              Your intentional limit has been reached and underlying media has been paused.
              {state.platform === 'instagram'
                ? ' Direct Messages and single chat-shared reels remain accessible.'
                : ' Standard long-form videos, search, and subscriptions remain unrestricted.'}
            </p>
          </div>

          {/* Readout Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-md bg-[#0B0B0D] border border-[#27272A]">
              <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#71717A]">
                SESSION QUOTA
              </div>
              <div className="mt-1 font-mono text-[22px] font-bold tabular-nums text-[#F4F4F5]">
                {state.used} <span className="text-[#71717A] text-[15px]">/ {state.limit}</span>
              </div>
            </div>
            <div className="p-3.5 rounded-md bg-[#0B0B0D] border border-[#27272A]">
              <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#71717A]">
                COOLDOWN RESET
              </div>
              <div
                className="mt-1 font-mono text-[22px] font-bold tabular-nums"
                style={{ color: accentHex }}
              >
                {countdownText}
              </div>
            </div>
          </div>

          {/* Intentional Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onPrimaryExit(state.primaryExitHref)}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-md font-semibold text-[13px] text-[#0B0B0D] transition-opacity hover:opacity-90 cursor-pointer"
              style={{ backgroundColor: accentHex }}
            >
              <ArrowLeft className="w-4 h-4" />
              {state.primaryExitLabel}
            </button>

            <button
              type="button"
              onClick={onCloseTab}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-md font-medium text-[13px] text-[#F4F4F5] bg-[#1A1A1E] border border-[#27272A] hover:border-[#3F3F46] hover:bg-[#222228] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4 text-[#A1A1AA]" />
              Close Tab
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 bg-[#0E0E11] border-t border-[#27272A]">
          <span className="font-mono text-[10px] tracking-[0.06em] uppercase text-[#71717A]">
            {state.platform === 'instagram'
              ? 'CHAT-SAFE DM GUARD ACTIVE'
              : 'LONG-FORM IS UNRESTRICTED'}
          </span>
          <button
            type="button"
            onClick={onOpenOptions}
            className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.06em] uppercase text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3 h-3" />
            Dashboard
          </button>
        </div>
      </div>
    </div>
  );
};
