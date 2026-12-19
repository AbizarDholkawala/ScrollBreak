import { describe, expect, it } from 'vitest';
import {
  getMatchedPrefixLength,
  isPunishmentPhraseMatched,
  isValidManualInputDelta,
  PUNISHMENT_PHRASE,
} from '../src/core/punishment';

describe('punishment gate phrase and anti-paste validation', () => {
  it('requires exact character-for-character match for the confession phrase', () => {
    expect(isPunishmentPhraseMatched(PUNISHMENT_PHRASE)).toBe(true);
    expect(isPunishmentPhraseMatched(PUNISHMENT_PHRASE.slice(0, -1))).toBe(false);
    expect(isPunishmentPhraseMatched(PUNISHMENT_PHRASE.toLowerCase())).toBe(false);
    expect(getMatchedPrefixLength(PUNISHMENT_PHRASE)).toBe(PUNISHMENT_PHRASE.length);
    expect(getMatchedPrefixLength('I know I shouldX')).toBe(15);
  });

  it('blocks paste, drop, replacement, and bulk-insert deltas while allowing manual typing', () => {
    expect(isValidManualInputDelta('I kno', 'I know', 'insertText')).toBe(true);
    expect(isValidManualInputDelta('I know', 'I kno', 'deleteContentBackward')).toBe(true);
    expect(isValidManualInputDelta('', 'I', undefined)).toBe(true);

    expect(isValidManualInputDelta('', 'I know', 'insertFromPaste')).toBe(false);
    expect(isValidManualInputDelta('I', 'I know', 'insertFromDrop')).toBe(false);
    expect(isValidManualInputDelta('', 'I know', 'insertReplacementText')).toBe(false);
    expect(isValidManualInputDelta('I ', 'I know I should', 'insertText')).toBe(false);
    expect(isValidManualInputDelta('', PUNISHMENT_PHRASE)).toBe(false);
  });
});
