import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Play,
  Wand2,
  X,
} from 'lucide-react';
import { RequestScenario, RequestTraceHop } from '../types/canvas';

interface RequestTraceBarProps {
  isOpen: boolean;
  scenario: RequestScenario;
  running: boolean;
  hops: RequestTraceHop[];
  hintMessage: string | null;
  showTechDetails: boolean;
  onScenarioChange: (next: RequestScenario) => void;
  onRun: () => void;
  onFixHop: (hop: RequestTraceHop) => void;
  onClose: () => void;
}

const SCENARIOS: { id: RequestScenario; label: string; route: string }[] = [
  { id: 'checkout', label: 'Checkout', route: 'GET /checkout' },
  { id: 'upload', label: 'File Upload', route: 'POST /upload' },
  { id: 'ask-ai', label: 'Ask AI', route: 'POST /ask-ai' },
  { id: 'health', label: 'Health', route: 'GET /health' },
];

export function RequestTraceBar({
  isOpen,
  scenario,
  running,
  hops,
  hintMessage,
  showTechDetails,
  onScenarioChange,
  onRun,
  onFixHop,
  onClose,
}: RequestTraceBarProps) {
  if (!isOpen) return null;

  const failedHop = hops.find((h) => h.status === 'error' || h.status === 'warn');

  return (
    <div className="pointer-events-auto w-full max-w-2xl rounded-2xl border border-[#e6decb] bg-[#fffdf8]/95 p-3 shadow-lg backdrop-blur-xl sm:p-3.5 dark:border-[#2a231c] dark:bg-[#0d0c0b]/95 dark:shadow-[0_12px_36px_-10px_rgba(249,115,22,0.24)]">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-nowrap sm:gap-3">
        <div className="flex min-w-0 max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-[#e6decb] bg-[#f2ece0] p-1 dark:border-[#24201c] dark:bg-[#171411]">
          {SCENARIOS.map((item) => {
            const active = scenario === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={showTechDetails ? item.route : item.label}
                onClick={() => onScenarioChange(item.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black dark:shadow-[0_0_14px_-2px_rgba(249,115,22,0.55)]'
                    : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-orange-300'
                }`}
              >
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRun}
            disabled={running}
            className="glow-orange-cta inline-flex h-9 items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-orange-500 disabled:opacity-60 whitespace-nowrap dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{running ? 'Testing...' : 'Run Test'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close test request bar"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-stone-400 transition-colors hover:bg-[#f2ece0] hover:text-stone-900 dark:hover:bg-[#1a1613] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Hop-by-hop visual trace results */}
      {hops.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#e6decb] pt-3 dark:border-[#24201c]">
          {hops.map((hop, idx) => (
            <div key={hop.id} className="flex items-center gap-2">
              {idx > 0 && (
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-stone-400" aria-hidden="true" />
              )}
              <div
                className={`flex items-center gap-1.5 rounded-lg border border-[#ede5d6] bg-[#f5efe3]/70 px-2 py-1 text-xs dark:border-[#221e1a] dark:bg-[#141210] ${
                  showTechDetails ? 'font-mono' : 'font-sans'
                }`}
              >
                {hop.status === 'ok' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                )}
                <span className="font-medium text-stone-900 dark:text-stone-100">
                  {hop.blockName}
                </span>
                {showTechDetails ? (
                  <>
                    <span
                      className={`tabular-nums ${
                        hop.status === 'ok'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {hop.code}
                    </span>
                    <span className="text-[11px] text-stone-400 tabular-nums">
                      {hop.latencyMs}ms
                    </span>
                  </>
                ) : (
                  <span
                    className={`text-[11px] font-medium ${
                      hop.status === 'ok'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {hop.status === 'ok' ? 'Working' : 'Needs attention'}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Diagnostic hint or 1-click auto-fix for a failed hop */}
      {(failedHop || hintMessage) && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#e6decb] pt-2.5 text-xs dark:border-[#24201c]">
          <span className="text-stone-600 dark:text-stone-300">
            {failedHop ? failedHop.detail : hintMessage}
          </span>
          {failedHop?.fixAction && (
            <button
              type="button"
              onClick={() => onFixHop(failedHop)}
              className="glow-orange-cta inline-flex h-7 items-center gap-1.5 rounded-md bg-orange-600 px-2.5 text-xs font-medium text-white hover:bg-orange-500 whitespace-nowrap shrink-0 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
            >
              <Wand2 className="h-3 w-3" />
              <span>
                {failedHop.fixAction === 'wake'
                  ? 'Wake & Fix'
                  : failedHop.fixAction === 'guardrails'
                    ? showTechDetails
                      ? 'Enable Guardrails'
                      : 'Turn On Safety Filter'
                    : showTechDetails
                      ? 'Enable S3 CORS'
                      : 'Allow Website Uploads'}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
