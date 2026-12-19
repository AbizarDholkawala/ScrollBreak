import React from 'react';
import { ShieldCheck, SlidersHorizontal } from 'lucide-react';
import type { HudPosition, OverlayViewState, PlatformId } from '../../types';

interface HudPillProps {
  state: OverlayViewState;
  onOpenOptions: () => void;
}

export function getHudCornerStyle(
  position: HudPosition,
  platform: PlatformId,
): React.CSSProperties {
  // Offset below YouTube's 56px fixed masthead when positioned at the top edge.
  const topOffset = platform === 'youtube' ? '68px' : '20px';

  switch (position) {
    case 'top-left':
      return { top: topOffset, left: '20px' };
    case 'bottom-left':
      return { bottom: '20px', left: '20px' };
    case 'bottom-right':
      return { bottom: '20px', right: '20px' };
    case 'top-right':
    default:
      return { top: topOffset, right: '20px' };
  }
}

export const HudPill: React.FC<HudPillProps> = ({ state, onOpenOptions }) => {
  const accentHex = state.accentTheme === 'cyan' ? '#06B6D4' : '#F59E0B';
  const isExempt = state.mode === 'chat_exempt';
  const isPreWarn = !isExempt && state.remaining <= 2;

  const borderColor = isExempt
    ? 'rgba(16, 185, 129, 0.45)'
    : isPreWarn
      ? accentHex
      : '#27272A';

  const statusText = isExempt
    ? 'CHAT-SAFE • EXEMPT'
    : state.remaining === 0
      ? 'FINAL • 0 LEFT'
      : `${state.remaining} LEFT`;

  const cornerStyle = getHudCornerStyle(state.hudPosition, state.platform);

  return (
    <div
      style={{
        position: 'fixed',
        top: 'auto',
        right: 'auto',
        bottom: 'auto',
        left: 'auto',
        ...cornerStyle,
        zIndex: 2147483647,
        pointerEvents: 'auto',
      }}
    >
      <div
        className="flex items-center gap-2.5 px-3 py-1.5 rounded-md bg-[#0B0B0D]/95 text-[#F4F4F5] shadow-lg select-none"
        style={{
          border: `1px solid ${borderColor}`,
          boxShadow: '0 8px 24px rgba(0,0,0,0.55)',
        }}
      >
        <span
          className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
          style={{
            backgroundColor: isExempt ? '#10B981' : isPreWarn ? accentHex : '#71717A',
          }}
        />
        <span className="font-mono text-[11px] font-semibold tracking-[0.08em] uppercase text-[#A1A1AA]">
          {state.shortTag}
          {state.counterMode === 'unified' ? '·UNI' : ''}
        </span>
        <span className="h-3 w-px bg-[#27272A]" />
        {isExempt ? (
          <span className="flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-[0.06em] uppercase text-[#10B981]">
            <ShieldCheck className="w-3.5 h-3.5" />
            CHAT-SAFE • EXEMPT
          </span>
        ) : (
          <span
            className="font-mono text-[11px] font-bold tracking-[0.06em] tabular-nums uppercase"
            style={{ color: isPreWarn ? accentHex : '#F4F4F5' }}
          >
            {statusText}
          </span>
        )}
        {!isExempt && (
          <span className="font-mono text-[10px] text-[#71717A] tabular-nums">
            ({state.used}/{state.limit})
          </span>
        )}
        <button
          type="button"
          onClick={onOpenOptions}
          title="Open ScrollBreak Dashboard"
          className="ml-0.5 p-1 rounded text-[#71717A] hover:text-[#F4F4F5] hover:bg-[#1A1A1E] transition-colors cursor-pointer"
        >
          <SlidersHorizontal className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
