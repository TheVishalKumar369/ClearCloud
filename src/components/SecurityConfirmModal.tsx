import { useEffect, useState } from 'react';
import { AlertTriangle, Lock, ShieldAlert, X } from 'lucide-react';

export interface SecurityConfirmRequest {
  title: string;
  description: string;
  consequences: string[];
  confirmLabel: string;
  /** When set, the user must manually type this exact keyword/name to unlock the action. */
  requireTypedText?: string;
  tone?: 'danger' | 'security';
  onConfirm: () => void;
}

interface SecurityConfirmModalProps {
  request: SecurityConfirmRequest | null;
  onCancel: () => void;
}

export function SecurityConfirmModal({
  request,
  onCancel,
}: SecurityConfirmModalProps) {
  const [acknowledged, setAcknowledged] = useState(false);
  const [typedText, setTypedText] = useState('');

  useEffect(() => {
    setAcknowledged(false);
    setTypedText('');
  }, [request]);

  useEffect(() => {
    if (!request) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [request, onCancel]);

  if (!request) return null;

  const isDanger = request.tone === 'danger';
  const expected = request.requireTypedText?.trim() ?? '';
  const typedMatches = !expected || typedText.trim().toLowerCase() === expected.toLowerCase();
  const canProceed = acknowledged && typedMatches;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-confirm-title"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#e6decb] bg-[#fffdf8] shadow-2xl dark:border-[#2e241b] dark:bg-[#0d0c0b] dark:shadow-[0_24px_60px_-16px_rgba(0,0,0,0.9)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#e6decb] px-5 py-4 dark:border-[#24201c]">
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                isDanger
                  ? 'border-red-300 bg-red-50 text-red-600 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-400'
                  : 'border-orange-400/50 bg-orange-50 text-orange-700 dark:border-orange-500/40 dark:bg-orange-500/15 dark:text-orange-400'
              }`}
            >
              {isDanger ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <ShieldAlert className="h-4 w-4" />
              )}
            </span>
            <div>
              <p className="text-[11px] font-semibold text-orange-700 dark:text-orange-400">
                Manual Security Confirmation
              </p>
              <h2
                id="security-confirm-title"
                className="mt-0.5 font-display text-base font-semibold text-stone-950 dark:text-stone-50"
              >
                {request.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel security action"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-400 hover:bg-[#f2ece0] hover:text-stone-900 dark:hover:bg-[#1a1613] dark:hover:text-stone-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          <p className="text-sm leading-relaxed text-stone-700 dark:text-stone-300">
            {request.description}
          </p>

          {request.consequences.length > 0 && (
            <ul className="space-y-1.5 rounded-xl border border-[#e6decb] bg-[#f5efe3]/80 p-3.5 text-xs text-stone-700 dark:border-[#24201c] dark:bg-[#141210] dark:text-stone-300">
              {request.consequences.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 leading-relaxed">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Manual Verification Checkbox */}
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#e4dac5] bg-[#fffdf8] p-3 text-xs text-stone-800 transition-colors hover:border-orange-500/50 dark:border-[#29231d] dark:bg-[#12100e] dark:text-stone-200">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-stone-300 accent-orange-600 dark:accent-orange-500"
            />
            <span className="leading-relaxed">
              I understand this is a sensitive security or data change and want to apply it manually.
            </span>
          </label>

          {/* Optional Typed Name Verification for High-Impact Actions */}
          {expected && (
            <div>
              <label
                htmlFor="security-confirm-input"
                className="block text-xs font-medium text-stone-600 dark:text-stone-400"
              >
                Type <span className="font-mono font-semibold text-stone-950 dark:text-orange-300">{expected}</span> to unlock:
              </label>
              <input
                id="security-confirm-input"
                type="text"
                autoFocus
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && canProceed) {
                    e.preventDefault();
                    const fn = request.onConfirm;
                    onCancel();
                    fn();
                  }
                }}
                placeholder={expected}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#dfd5c1] bg-[#fffdf8] px-3.5 font-mono text-xs text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:outline-none dark:border-[#2e2720] dark:bg-[#141210] dark:text-stone-100"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[#e6decb] bg-[#fbf7ee]/90 px-5 py-3.5 dark:border-[#24201c] dark:bg-[#100e0c]/90">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 rounded-xl border border-[#dfd5c1] px-4 text-xs font-medium text-stone-700 transition-colors hover:bg-[#f2ece0] dark:border-[#2e2720] dark:text-stone-300 dark:hover:bg-[#1a1613]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canProceed}
            onClick={() => {
              const fn = request.onConfirm;
              onCancel();
              fn();
            }}
            className={`h-9 rounded-xl px-4 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap ${
              isDanger
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'glow-orange-cta bg-orange-600 text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400'
            }`}
          >
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
