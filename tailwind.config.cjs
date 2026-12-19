/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './popup.html',
    './options.html',
    './src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        obsidian: '#0B0B0D',
        surface: '#141417',
        elevated: '#1A1A1E',
        hairline: '#27272A',
        hairlineStrong: '#3F3F46',
        amberAccent: '#F59E0B',
        cyanAccent: '#06B6D4',
        ink: '#F4F4F5',
        inkMuted: '#A1A1AA',
        inkDim: '#71717A',
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
        mono: [
          'JetBrains Mono',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
    },
  },
  plugins: [],
};
