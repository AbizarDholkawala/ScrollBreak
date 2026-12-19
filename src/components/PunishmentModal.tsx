import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Ban, ShieldAlert, X } from 'lucide-react';
import {
  getMatchedPrefixLength,
  isPunishmentPhraseMatched,
  isValidManualInputDelta,
  PUNISHMENT_PHRASE,
} from '../core/punishment';
import type { AccentTheme } from '../types';

export interface PendingPunishmentAction {
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
}

interface PunishmentModalProps {
  action: PendingPunishmentAction | null;
  accentTheme: AccentTheme;
  compact?: boolean;
  onCancel: () => void;
}

export const PunishmentModal: React.FC<PunishmentModalProps> = ({
  action,
  accentTheme,
  compact = false,
  onCancel,
}) => {
  const [typed, setTyped] = useState('');
  const [cheatNotice, setCheatNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastInputTypeRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (action) {
      setTyped('');
      setCheatNotice(null);
      setSubmitting(false);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [action]);

  if (!action) return null;

  const accentHex = accentTheme === 'cyan' ? '#06B6D4' : '#F59E0B';
  const matchedLen = getMatchedPrefixLength(typed);
  const hasMismatch = typed.length > matchedLen;
  const isComplete = isPunishmentPhraseMatched(typed);

  const flagBlockedAction = (reason: string) => {
    setCheatNotice(reason);
  };

  const handleBeforeInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const native = e.nativeEvent as InputEvent;
    lastInputTypeRef.current = native?.inputType;
    if (native?.inputType && !isValidManualInputDelta(typed, `${typed}x`, native.inputType)) {
      e.preventDefault();
      flagBlockedAction('Paste / drop / replacement blocked — type every character manually.');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextVal = e.target.value;
    const inputType = lastInputTypeRef.current;
    lastInputTypeRef.current = undefined;

    if (!isValidManualInputDelta(typed, nextVal, inputType)) {
      flagBlockedAction('Bulk input blocked — manual typing required.');
      return;
    }

    setCheatNotice(null);
    setTyped(nextVal);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (mod && (key === 'v' || key === 'c' || key === 'x')) {
      e.preventDefault();
      flagBlockedAction('Cut, copy, and paste shortcuts are disabled.');
      return;
    }
    if (e.shiftKey && e.key === 'Insert') {
      e.preventDefault();
      flagBlockedAction('Paste shortcut disabled.');
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (isComplete && !submitting) {
        void handleSubmit();
      }
    }
  };

  const handleSubmit = async () => {
    if (!isComplete || submitting) return;
    setSubmitting(true);
    try {
      await action.onConfirm();
      onCancel();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sb-punishment-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0B0D]/90 backdrop-blur-[2px] p-3"
    >
      <div
        className={`w-full rounded-md bg-[#111114] border border-[#3F3F46] shadow-2xl overflow-hidden ${compact ? 'max-w-[324px]' : 'max-w-[520px]'
          }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between bg-[#16161A] border-b border-[#27272A] ${compact ? 'px-3 py-2' : 'px-4 py-3'
            }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: accentHex }} />
            <span
              id="sb-punishment-title"
              className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-[#F4F4F5] truncate"
            >
              FRICTION GATE | {action.title}
            </span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel and keep current limits"
            className="p-1 rounded text-[#71717A] hover:text-[#F4F4F5] hover:bg-[#1F1F24] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className={compact ? 'p-3 space-y-2.5' : 'p-5 space-y-4'}>
          <div className="space-y-1">
            <p className={`${compact ? 'text-[11px]' : 'text-[12px]'} text-[#D4D4D8]`}>
              {action.description}
            </p>
            <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#71717A]">
              Type the exact confession below manually (cut / copy / paste disabled):
            </p>
          </div>

          {/* Unselectable Phrase Display with live character-by-character match state */}
          <div
            onCopy={(e) => {
              e.preventDefault();
              flagBlockedAction('Copying the phrase is not allowed.');
            }}
            onCut={(e) => e.preventDefault()}
            onContextMenu={(e) => e.preventDefault()}
            className={`rounded bg-[#0B0B0D] border border-[#27272A] font-mono leading-relaxed select-none ${compact
                ? 'p-2.5 text-[10px] max-h-[115px] overflow-y-auto'
                : 'p-3.5 text-[12px]'
              }`}
            style={{
              userSelect: 'none',
              WebkitUserSelect: 'none',
            }}
          >
            <span className="text-[#10B981]">{PUNISHMENT_PHRASE.slice(0, matchedLen)}</span>
            {hasMismatch && (
              <span className="bg-[#EF4444]/25 text-[#EF4444] underline">
                {PUNISHMENT_PHRASE.slice(
                  matchedLen,
                  Math.min(PUNISHMENT_PHRASE.length, typed.length),
                )}
              </span>
            )}
            <span className="text-[#A1A1AA]">
              {PUNISHMENT_PHRASE.slice(hasMismatch ? typed.length : matchedLen)}
            </span>
          </div>

          {/* Manual-only Textarea */}
          <div className="space-y-1.5">
            <textarea
              ref={inputRef}
              value={typed}
              onBeforeInput={handleBeforeInput}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              onPaste={(e) => {
                e.preventDefault();
                flagBlockedAction('Pasting is disabled. Type it manually.');
              }}
              onCopy={(e) => {
                e.preventDefault();
                flagBlockedAction('Copying is disabled.');
              }}
              onCut={(e) => {
                e.preventDefault();
                flagBlockedAction('Cutting is disabled.');
              }}
              onDrop={(e) => {
                e.preventDefault();
                flagBlockedAction('Drag & drop is disabled.');
              }}
              onDragOver={(e) => e.preventDefault()}
              onContextMenu={(e) => e.preventDefault()}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              rows={compact ? 4 : 4}
              placeholder="Type the exact phrase above..."
              className={`w-full rounded bg-[#0B0B0D] border px-2.5 py-2 font-mono text-[#F4F4F5] placeholder:text-[#52525B] focus:outline-none resize-none ${compact ? 'text-[10px]' : 'text-[12px]'
                }`}
              style={{
                borderColor: hasMismatch
                  ? '#EF4444'
                  : isComplete
                    ? '#10B981'
                    : '#3F3F46',
              }}
            />

            <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
              <div className="flex items-center gap-1.5 min-w-0">
                {cheatNotice ? (
                  <span className="inline-flex items-center gap-1 text-[#EF4444] truncate">
                    <Ban className="w-3 h-3 shrink-0" />
                    {cheatNotice}
                  </span>
                ) : hasMismatch ? (
                  <span className="inline-flex items-center gap-1 text-[#EF4444]">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    Mismatch at char {matchedLen + 1}
                  </span>
                ) : isComplete ? (
                  <span className="text-[#10B981] font-semibold">
                    PHRASE VERIFIED — READY
                  </span>
                ) : (
                  <span className="text-[#71717A]">MANUAL INPUT ONLY</span>
                )}
              </div>

              <span className="text-[#A1A1AA] tabular-nums shrink-0">
                {matchedLen}/{PUNISHMENT_PHRASE.length}
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1.5 rounded bg-[#1A1A1E] border border-[#27272A] hover:border-[#3F3F46] font-mono text-[10px] uppercase tracking-[0.06em] text-[#D4D4D8] cursor-pointer"
            >
              Stay Focused
            </button>
            <button
              type="button"
              disabled={!isComplete || submitting}
              onClick={() => void handleSubmit()}
              className="px-3 py-1.5 rounded font-mono text-[10px] font-bold uppercase tracking-[0.06em] text-[#0B0B0D] transition-opacity disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              style={{
                backgroundColor: isComplete ? '#EF4444' : accentHex,
                color: isComplete ? '#FFFFFF' : '#0B0B0D',
              }}
            >
              {action.confirmLabel ?? 'Proceed Anyway'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
