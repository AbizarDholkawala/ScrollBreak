export const PUNISHMENT_PHRASE =
  'I know I should not do this, but I really want to watch reels / shorts and waste my precious time by staying unproductive and just watching a bunch of dumb videos for fun, deliberately without any remorse. I choose to be a doomscroller and to become a dopamine addict :]';

export const BLOCKED_INPUT_TYPES = new Set([
  'insertFromPaste',
  'insertFromPasteAsQuotation',
  'insertFromDrop',
  'insertFromYank',
  'insertReplacementText',
]);

export function isPunishmentPhraseMatched(typed: string): boolean {
  return typed === PUNISHMENT_PHRASE;
}

/**
 * Rejects bulk insertions (paste, drop, autofill, snippet expansion) while
 * permitting normal manual typing, single-character/dead-key input, and deletions.
 */
export function isValidManualInputDelta(
  prevValue: string,
  nextValue: string,
  inputType?: string,
): boolean {
  if (inputType && BLOCKED_INPUT_TYPES.has(inputType)) {
    return false;
  }
  const delta = nextValue.length - prevValue.length;
  if (delta > 2) {
    return false;
  }
  return true;
}

export function getMatchedPrefixLength(typed: string): number {
  let matched = 0;
  const max = Math.min(typed.length, PUNISHMENT_PHRASE.length);
  for (let i = 0; i < max; i++) {
    if (typed[i] !== PUNISHMENT_PHRASE[i]) break;
    matched += 1;
  }
  return matched;
}
