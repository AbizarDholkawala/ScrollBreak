import { describe, expect, it } from 'vitest';
import { getHudCornerStyle } from '../src/content/overlay/HudPill';

describe('HudPill corner positioning', () => {
  it('places the HUD pill in all four corners with top-offset safety on YouTube', () => {
    expect(getHudCornerStyle('top-right', 'instagram')).toEqual({ top: '20px', right: '20px' });
    expect(getHudCornerStyle('top-left', 'instagram')).toEqual({ top: '20px', left: '20px' });
    expect(getHudCornerStyle('bottom-left', 'instagram')).toEqual({ bottom: '20px', left: '20px' });
    expect(getHudCornerStyle('bottom-right', 'instagram')).toEqual({ bottom: '20px', right: '20px' });

    // YouTube top corners clear the fixed 56px masthead
    expect(getHudCornerStyle('top-right', 'youtube')).toEqual({ top: '68px', right: '20px' });
    expect(getHudCornerStyle('top-left', 'youtube')).toEqual({ top: '68px', left: '20px' });
    expect(getHudCornerStyle('bottom-right', 'youtube')).toEqual({ bottom: '20px', right: '20px' });
  });
});
