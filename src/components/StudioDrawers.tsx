import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Lock,
  Terminal,
  X,
} from 'lucide-react';
import { generateTerraformHcl } from '../data/canvasTemplates';
import { AwsRegion, CanvasBlock, CanvasWire, CliCommandEntry, PlanTier } from '../types/canvas';

interface CliDrawerProps {
  isOpen: boolean;
  history: CliCommandEntry[];
  blocks: CanvasBlock[];
  wires: CanvasWire[];
  region: AwsRegion;
  planTier: PlanTier;
  onOpenPricing: () => void;
  onClose: () => void;
}

export function CliDrawer({
  isOpen,
  history,
  blocks,
  wires,
  region,
  planTier,
  onOpenPricing,
  onClose,
}: CliDrawerProps) {
  const [tab, setTab] = useState<'cli' | 'terraform'>('cli');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const terraformCode = useMemo(
    () => generateTerraformHcl(blocks, wires, region),
    [blocks, wires, region]
  );

  if (!isOpen) return null;

  const isProOrTeam = planTier === 'pro' || planTier === 'team';

  const handleCopy = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      setCopiedId(null);
    }
  };

  const handleDownloadCli = () => {
    const body = [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      '# Exported from ClearCloud Visual Canvas',
      '',
      ...history
        .slice()
        .reverse()
        .map((h) => `# ${h.summary} (${h.region})\n${h.command}\n`),
    ].join('\n');
    const blob = new Blob([body], { type: 'text/x-shellscript' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'clearcloud-stack.sh';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadTerraform = () => {
    const blob = new Blob([terraformCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'main.tf';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside className="studio-drawer fixed top-14 right-0 bottom-0 z-40 flex w-full max-w-md flex-col border-l border-[#e6decb] bg-[#fffdf8]/96 backdrop-blur-xl sm:top-16 sm:z-30 dark:border-[#24201c] dark:bg-[#0c0b0a]/96">
      <div className="flex items-center justify-between gap-3 border-b border-[#e6decb] px-5 py-3.5 dark:border-[#24201c]">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-orange-500/30 bg-orange-500/10 text-orange-700 dark:border-orange-500/35 dark:bg-orange-500/15 dark:text-orange-400">
            <Terminal className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-semibold text-stone-950 dark:text-stone-50">
              CLI &amp; IaC Export
            </h2>
            <p className="truncate text-[11px] text-stone-500 dark:text-stone-400">
              AWS CLI scripts &amp; Terraform HCL
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close CLI & IaC drawer"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-[#f2ece0] hover:text-stone-900 dark:text-stone-500 dark:hover:bg-[#1a1613] dark:hover:text-stone-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Format Tabs */}
      <div className="border-b border-[#e6decb] px-5 py-3 dark:border-[#24201c]">
        <div className="flex items-center gap-1 rounded-xl bg-[#f2ece0] p-1 dark:bg-[#161311]">
          <button
            type="button"
            onClick={() => setTab('cli')}
            className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'cli'
                ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-orange-300'
            }`}
          >
            AWS CLI (.sh · Free)
          </button>
          <button
            type="button"
            onClick={() => setTab('terraform')}
            className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'terraform'
                ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-orange-300'
            }`}
          >
            Terraform (.tf · Pro)
          </button>
        </div>
      </div>

      {tab === 'cli' ? (
        <>
          <div className="studio-scroll flex-1 space-y-3 overflow-y-auto p-5">
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Every block and wire translates into standard AWS CLI commands — always free with zero lock-in.
            </p>

            {history.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#dfd5c1] bg-[#f5efe3]/60 px-4 py-8 text-center text-xs text-stone-500 dark:border-[#2e2720] dark:bg-[#13110f] dark:text-stone-400">
                Add a block or drag a wire to see the generated AWS CLI commands here.
              </div>
            ) : (
              history.map((item) => (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-xl border border-[#e4dac5] bg-[#fffdf8] dark:border-[#26211c] dark:bg-[#12100e]"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#efe7d8] bg-[#f5efe3]/80 px-3.5 py-2 dark:border-[#201c18] dark:bg-[#171411]">
                    <p className="truncate text-xs font-medium text-stone-900 dark:text-stone-100">
                      {item.summary}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleCopy(item.id, item.command)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-700 hover:text-orange-900 whitespace-nowrap shrink-0 dark:text-orange-400 dark:hover:text-orange-300"
                    >
                      {copiedId === item.id ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <pre className="studio-scroll overflow-x-auto bg-[#14110e] p-3.5 font-mono text-[11px] leading-relaxed text-orange-100/90 dark:bg-[#090807]">
                    {item.command}
                  </pre>
                </div>
              ))
            )}
          </div>

          {history.length > 0 && (
            <div className="border-t border-[#e6decb] bg-[#fbf7ee]/80 p-4 dark:border-[#24201c] dark:bg-[#100e0c]/80">
              <button
                type="button"
                onClick={handleDownloadCli}
                className="glow-orange-cta flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download clearcloud-stack.sh</span>
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="studio-scroll flex-1 space-y-3 overflow-y-auto p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-stone-500 tabular-nums dark:text-stone-400">
                Production Terraform HCL ({blocks.length} resources · {wires.length} bindings)
              </p>
              {isProOrTeam && (
                <button
                  type="button"
                  onClick={() => handleCopy('tf-all', terraformCode)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-orange-700 hover:text-orange-900 whitespace-nowrap shrink-0 dark:text-orange-400 dark:hover:text-orange-300"
                >
                  {copiedId === 'tf-all' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedId === 'tf-all' ? 'Copied' : 'Copy HCL'}</span>
                </button>
              )}
            </div>

            {!isProOrTeam && (
              <div className="rounded-xl border border-orange-300/80 bg-orange-50/80 p-4 dark:border-orange-500/40 dark:bg-[#1a1008]">
                <div className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-orange-700 dark:text-orange-400" />
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                      Terraform IaC export is part of Pro Automation
                    </p>
                    <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                      Solo builders get full AWS CLI scripts free forever. Preview Pro Automation in Pricing to unlock downloadable <code className="font-mono">main.tf</code> exports, multi-account switching, and Scheduled Auto-Sleep.
                    </p>
                    <button
                      type="button"
                      onClick={onOpenPricing}
                      className="glow-orange-cta inline-flex h-8 items-center rounded-lg bg-orange-600 px-3 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                    >
                      View Plans &amp; Try Pro
                    </button>
                  </div>
                </div>
              </div>
            )}

            <pre
              className={`studio-scroll overflow-x-auto rounded-xl border border-[#2a231c] bg-[#14110e] p-4 font-mono text-[11px] leading-relaxed text-orange-100/90 dark:bg-[#090807] ${
                !isProOrTeam ? 'max-h-72 select-none opacity-65' : ''
              }`}
            >
              {terraformCode}
            </pre>
          </div>

          <div className="border-t border-[#e6decb] bg-[#fbf7ee]/80 p-4 dark:border-[#24201c] dark:bg-[#100e0c]/80">
            {isProOrTeam ? (
              <button
                type="button"
                onClick={handleDownloadTerraform}
                className="glow-orange-cta flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download main.tf</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenPricing}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#dfd5c1] text-xs font-medium text-stone-800 hover:bg-[#f2ece0] dark:border-[#2e2720] dark:text-stone-200 dark:hover:bg-[#1a1613]"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Unlock main.tf Download with Pro</span>
              </button>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
