import type { AccentTheme } from '../types';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  accentTheme?: AccentTheme;
  size?: 'sm' | 'md';
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accentTheme = 'amber',
  size = 'sm',
  className = '',
}: SegmentedControlProps<T>) {
  const accentColor = accentTheme === 'cyan' ? '#06B6D4' : '#F59E0B';

  return (
    <div
      role="tablist"
      className={`inline-flex p-0.5 rounded bg-[#0B0B0D] border border-[#27272A] ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`relative flex-1 font-mono uppercase tracking-[0.07em] rounded-[3px] transition-all duration-150 cursor-pointer ${
              size === 'sm' ? 'px-2.5 py-1 text-[10px]' : 'px-3 py-1.5 text-[11px]'
            } ${
              active
                ? 'bg-[#1A1A1E] text-[#F4F4F5] font-semibold border border-[#3F3F46]'
                : 'text-[#71717A] hover:text-[#A1A1AA] border border-transparent'
            }`}
          >
            <span className="inline-flex items-center justify-center gap-1.5">
              {active && (
                <span
                  className="inline-block w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: accentColor }}
                />
              )}
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
