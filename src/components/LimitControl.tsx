import React from 'react';
import { Minus, Plus, Lock } from 'lucide-react';
import { LIMIT_OPTIONS, LIMIT_STEP, MAX_LIMIT, MIN_LIMIT, STRICT_LIMIT } from '../core/constants';
import { SegmentedControl } from './SegmentedControl';
import type { AccentTheme, LimitMode } from '../types';

interface LimitControlProps {
  limitMode: LimitMode;
  customLimit: number;
  accentTheme: AccentTheme;
  compact?: boolean;
  onChangeMode: (mode: LimitMode) => void;
  onChangeLimit: (limit: number) => void;
}

export const LimitControl: React.FC<LimitControlProps> = ({
  limitMode,
  customLimit,
  accentTheme,
  compact = false,
  onChangeMode,
  onChangeLimit,
}) => {
  const accentHex = accentTheme === 'cyan' ? '#06B6D4' : '#F59E0B';
  const isStrict = limitMode === 'strict';
  const effectiveLimit = isStrict ? STRICT_LIMIT : customLimit;

  const stepDown = () => {
    if (isStrict) return;
    onChangeLimit(Math.max(MIN_LIMIT, customLimit - LIMIT_STEP));
  };

  const stepUp = () => {
    if (isStrict) return;
    onChangeLimit(Math.min(MAX_LIMIT, customLimit + LIMIT_STEP));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <SegmentedControl<LimitMode>
          value={limitMode}
          onChange={onChangeMode}
          accentTheme={accentTheme}
          size={compact ? 'sm' : 'md'}
          options={[
            { value: 'strict', label: 'Strict' },
            { value: 'custom', label: 'Custom' },
          ]}
        />

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={stepDown}
            disabled={isStrict || customLimit <= MIN_LIMIT}
            aria-label="Decrease limit"
            className="p-1.5 rounded bg-[#141417] border border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#3F3F46] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Minus className="w-3 h-3" />
          </button>
          <span
            className="min-w-[34px] text-center font-mono text-[13px] font-bold tabular-nums"
            style={{ color: accentHex }}
          >
            {effectiveLimit}
          </span>
          <button
            type="button"
            onClick={stepUp}
            disabled={isStrict || customLimit >= MAX_LIMIT}
            aria-label="Increase limit"
            className="p-1.5 rounded bg-[#141417] border border-[#27272A] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#3F3F46] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Precision Slider with 5, 10, 15, 20 ticks */}
      <div className="space-y-1">
        <div className="relative flex items-center">
          <input
            type="range"
            min={MIN_LIMIT}
            max={MAX_LIMIT}
            step={LIMIT_STEP}
            disabled={isStrict}
            value={effectiveLimit}
            aria-label="Session doomscroll cap"
            onChange={(e) => onChangeLimit(Number(e.target.value))}
            className="w-full h-1.5 rounded-none appearance-none bg-[#27272A] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
            style={{
              accentColor: accentHex,
            }}
          />
        </div>
        <div className="flex items-center justify-between px-0.5 font-mono text-[9px] text-[#71717A] tabular-nums">
          {LIMIT_OPTIONS.map((tick) => (
            <button
              key={tick}
              type="button"
              disabled={isStrict}
              onClick={() => !isStrict && onChangeLimit(tick)}
              className={`px-1 transition-colors ${effectiveLimit === tick ? 'text-[#F4F4F5] font-bold' : 'hover:text-[#A1A1AA]'
                } ${isStrict ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            >
              {tick}
            </button>
          ))}
        </div>
        {isStrict && (
          <div className="flex items-center gap-1.5 font-mono text-[10px] text-[#71717A]">
            <Lock className="w-3 h-3" />
            Strict cap locked to 5 items per session.
          </div>
        )}
      </div>
    </div>
  );
};
