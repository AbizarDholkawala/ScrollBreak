import React from 'react';
import type { AccentTheme, HudPosition } from '../types';

interface HudPositionSelectorProps {
  value: HudPosition;
  onChange: (pos: HudPosition) => void;
  disabled?: boolean;
  accentTheme?: AccentTheme;
  compact?: boolean;
}

const CORNERS: Array<{
  value: HudPosition;
  shortLabel: string;
  label: string;
}> = [
  { value: 'top-left', shortLabel: 'TL', label: 'Top Left' },
  { value: 'top-right', shortLabel: 'TR', label: 'Top Right' },
  { value: 'bottom-left', shortLabel: 'BL', label: 'Bottom Left' },
  { value: 'bottom-right', shortLabel: 'BR', label: 'Bottom Right' },
];

export const HudPositionSelector: React.FC<HudPositionSelectorProps> = ({
  value,
  onChange,
  disabled = false,
  accentTheme = 'amber',
  compact = false,
}) => {
  const accentHex = accentTheme === 'cyan' ? '#06B6D4' : '#F59E0B';

  if (compact) {
    return (
      <div
        role="radiogroup"
        aria-label="HUD corner position"
        className={`inline-flex p-0.5 rounded bg-[#0B0B0D] border border-[#27272A] ${
          disabled ? 'opacity-45 pointer-events-none' : ''
        }`}
      >
        {CORNERS.map((corner) => {
          const active = value === corner.value;
          return (
            <button
              key={corner.value}
              type="button"
              role="radio"
              aria-checked={active}
              title={corner.label}
              disabled={disabled}
              onClick={() => onChange(corner.value)}
              className={`px-2 py-0.5 rounded-[3px] font-mono text-[9px] tracking-[0.06em] uppercase transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1A1A1E] text-[#F4F4F5] font-semibold border border-[#3F3F46]'
                  : 'text-[#71717A] hover:text-[#A1A1AA] border border-transparent'
              }`}
              style={active ? { borderColor: accentHex } : undefined}
            >
              {corner.shortLabel}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Overlay corner position"
      className={`grid grid-cols-2 gap-2 ${
        disabled ? 'opacity-45 pointer-events-none' : ''
      }`}
    >
      {CORNERS.map((corner) => {
        const active = value === corner.value;
        const isTop = corner.value.startsWith('top');
        const isRight = corner.value.endsWith('right');

        return (
          <button
            key={corner.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(corner.value)}
            className={`flex items-center justify-between gap-2 px-3 py-2 rounded border transition-colors cursor-pointer ${
              active
                ? 'bg-[#1A1A1E] text-[#F4F4F5]'
                : 'bg-[#0B0B0D] border-[#27272A] text-[#71717A] hover:text-[#A1A1AA] hover:border-[#3F3F46]'
            }`}
            style={active ? { borderColor: accentHex } : undefined}
          >
            <span className="font-mono text-[10px] uppercase tracking-[0.07em]">
              {corner.label}
            </span>
            {/* Mini viewport corner preview */}
            <span className="relative w-6 h-4 rounded-[2px] bg-[#0B0B0D] border border-[#27272A] shrink-0">
              <span
                className="absolute w-2 h-1 rounded-[1px]"
                style={{
                  top: isTop ? '2px' : undefined,
                  bottom: !isTop ? '2px' : undefined,
                  right: isRight ? '2px' : undefined,
                  left: !isRight ? '2px' : undefined,
                  backgroundColor: active ? accentHex : '#52525B',
                }}
              />
            </span>
          </button>
        );
      })}
    </div>
  );
};
