import React from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { getHudCornerStyle } from './HudPill';
import type { OverlayViewState } from '../../types';

interface ToastBannerProps {
  state: OverlayViewState;
  onDismiss: () => void;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({ state, onDismiss }) => {
  const accentHex = state.accentTheme === 'cyan' ? '#06B6D4' : '#F59E0B';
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
        className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-md bg-[#111114]/95 text-[#F4F4F5] shadow-2xl max-w-[320px] select-none"
        style={{
          border: `1px solid ${accentHex}`,
          boxShadow: '0 10px 28px rgba(0,0,0,0.65)',
        }}
      >
        <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" style={{ color: accentHex }} />
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-[#F4F4F5]">
            {state.toastTitle ?? 'Action Blocked'}
          </div>
          {state.toastSubtitle && (
            <div className="mt-0.5 text-[11px] text-[#A1A1AA] leading-snug">
              {state.toastSubtitle}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="p-0.5 rounded text-[#71717A] hover:text-[#F4F4F5] hover:bg-[#1A1A1E] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
