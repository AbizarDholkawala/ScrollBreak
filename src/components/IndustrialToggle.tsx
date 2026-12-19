import React from 'react';
import type { AccentTheme } from '../types';

interface IndustrialToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  accentTheme?: AccentTheme;
  ariaLabel: string;
}

export const IndustrialToggle: React.FC<IndustrialToggleProps> = ({
  checked,
  onChange,
  disabled = false,
  accentTheme = 'amber',
  ariaLabel,
}) => {
  const activeBg = accentTheme === 'cyan' ? '#06B6D4' : '#F59E0B';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-sm border transition-colors duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#F59E0B] ${
        disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
      }`}
      style={{
        backgroundColor: checked ? activeBg : '#18181B',
        borderColor: checked ? activeBg : '#3F3F46',
      }}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-[2px] transition-transform duration-150 ${
          checked ? 'translate-x-[17px] bg-[#0B0B0D]' : 'translate-x-[2px] bg-[#A1A1AA]'
        }`}
      />
    </button>
  );
};
