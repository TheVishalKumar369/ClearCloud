import { useMemo, useState } from 'react';
import {
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Lock,
  Terminal,
  X,
} from 'lucide-react';
import { generateTerraformHcl } from '../data/canvasTemplates';
import {
  generateAwsDockerDeployScript,
  generateCompleteAppPackScript,
  generateDockerCompose,
  generateDockerIgnore,
  generateDockerfile,
} from '../data/dockerGenerator';
import { AwsRegion, CanvasBlock, CanvasWire, CliCommandEntry, PlanTier } from '../types/canvas';
import { ExportFlowVisual } from './VisualDiagrams';

interface CliDrawerProps {
  isOpen: boolean;
  history: CliCommandEntry[];
  blocks: CanvasBlock[];
  wires: CanvasWire[];
  region: AwsRegion;
  planTier: PlanTier;
  showTechDetails: boolean;
  onOpenPricing: () => void;
  onClose: () => void;
}

type DockerPreviewFile = 'dockerfile' | 'compose' | 'deploy';

export function CliDrawer({
  isOpen,
  history,
  blocks,
  wires,
  region,
  planTier,
  showTechDetails,
  onOpenPricing,
  onClose,
}: CliDrawerProps) {
  const [tab, setTab] = useState<'docker' | 'cli' | 'terraform'>('docker');
  const [dockerFile, setDockerFile] = useState<DockerPreviewFile>('dockerfile');
  const [showDockerPreview, setShowDockerPreview] = useState(showTechDetails);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const primaryContainer = useMemo(
    () =>
      blocks.find((b) => b.kind === 'container') ??
      blocks.find((b) => b.kind === 'api') ??
      blocks[0],
    [blocks]
  );

  const dockerfileCode = useMemo(
    () =>
      generateDockerfile(
        primaryContainer ?? {
          id: 'default',
          kind: 'container',
          name: 'my-app-box',
          subtitle: 'Website / Web App',
          awsBacking: 'Docker · AWS App Runner & ECR',
          region,
          x: 0,
          y: 0,
          status: 'Live',
          monthlyEstimate: 7,
          endpoint: '',
          version: 'v1.0',
          envVars: [],
          logs: [],
        }
      ),
    [primaryContainer, region]
  );

  const composeCode = useMemo(() => generateDockerCompose(blocks, wires), [blocks, wires]);
  const dockerIgnoreCode = useMemo(() => generateDockerIgnore(), []);
  const awsDockerDeployCode = useMemo(
    () => generateAwsDockerDeployScript(blocks, region),
    [blocks, region]
  );
  const completePackCode = useMemo(
    () => generateCompleteAppPackScript(blocks, wires, region),
    [blocks, wires, region]
  );

  const terraformCode = useMemo(
    () => generateTerraformHcl(blocks, wires, region),
    [blocks, wires, region]
  );

  if (!isOpen) return null;

  const isProOrTeam = planTier === 'pro' || planTier === 'team';

  const triggerDownload = (filename: string, content: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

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
      '# Exported from MyClearCloud Visual Canvas',
      '',
      ...history
        .slice()
        .reverse()
        .map((h) => `# ${h.summary} (${h.region})\n${h.command}\n`),
    ].join('\n');
    triggerDownload('myclearcloud-stack.sh', body, 'text/x-shellscript');
  };

  const activeDockerSnippet =
    dockerFile === 'compose'
      ? composeCode
      : dockerFile === 'deploy'
        ? awsDockerDeployCode
        : dockerfileCode;

  const activeDockerFilename =
    dockerFile === 'compose'
      ? 'docker-compose.yml'
      : dockerFile === 'deploy'
        ? 'deploy-to-aws.sh'
        : 'Dockerfile';

  return (
    <aside className="studio-drawer fixed top-14 right-0 bottom-0 z-40 flex w-full max-w-md flex-col border-l border-[#e6decb] bg-[#fffdf8]/96 backdrop-blur-xl sm:top-16 sm:z-30 dark:border-[#24201c] dark:bg-[#0c0b0a]/96">
      <div className="flex items-center justify-between gap-3 border-b border-[#e6decb] px-5 py-3.5 dark:border-[#24201c]">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-orange-500/30 bg-orange-500/10 text-orange-700 dark:border-orange-500/35 dark:bg-orange-500/15 dark:text-orange-400">
            {tab === 'docker' ? <Box className="h-4 w-4" /> : <Terminal className="h-4 w-4" />}
          </span>
          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-semibold text-stone-950 dark:text-stone-50">
              {showTechDetails ? 'Docker, CLI & Terraform' : 'Download & Run Anywhere'}
            </h2>
            <p className="truncate text-[11px] text-stone-500 dark:text-stone-400">
              {showTechDetails
                ? 'Dockerfile, Compose, AWS CLI & Terraform HCL'
                : 'Ready-to-run Docker App Box & AWS scripts'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close download pack drawer"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-[#f2ece0] hover:text-stone-900 dark:text-stone-500 dark:hover:bg-[#1a1613] dark:hover:text-stone-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Format Tabs */}
      <div className="border-b border-[#e6decb] px-5 py-3 dark:border-[#24201c]">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#f2ece0] p-1 dark:bg-[#161311]">
          <button
            type="button"
            onClick={() => setTab('docker')}
            className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'docker'
                ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-orange-300'
            }`}
          >
            {showTechDetails ? 'Docker (Free)' : 'Docker Pack'}
          </button>
          <button
            type="button"
            onClick={() => setTab('cli')}
            className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'cli'
                ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-orange-300'
            }`}
          >
            {showTechDetails ? 'AWS CLI' : 'Cloud Script'}
          </button>
          <button
            type="button"
            onClick={() => setTab('terraform')}
            className={`rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'terraform'
                ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-orange-300'
            }`}
          >
            {showTechDetails ? 'Terraform (Pro)' : 'Pro Blueprint'}
          </button>
        </div>
      </div>

      {tab === 'docker' ? (
        <>
          <div className="studio-scroll flex-1 space-y-4 overflow-y-auto p-5">
            {/* Illustrated App Box Flow */}
            <ExportFlowVisual tab="docker" showTechDetails={showTechDetails} />

            {/* Plain-English 2-Step Quick Guide */}
            <div className="space-y-2 rounded-xl border border-[#e6decb] bg-[#fbf7ee] p-4 dark:border-[#26211c] dark:bg-[#12100e]">
              <p className="text-xs font-semibold text-stone-950 dark:text-stone-100">
                Run your app on your laptop or AWS in 2 steps
              </p>
              <ol className="space-y-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                <li>
                  <strong className="text-stone-900 dark:text-stone-100">1.</strong> Download the
                  1-file pack below into your project folder.
                </li>
                <li>
                  <strong className="text-stone-900 dark:text-stone-100">2.</strong> Run{' '}
                  <code className="rounded bg-[#f2ece0] px-1.5 py-0.5 font-mono text-[11px] text-orange-800 dark:bg-[#1a1511] dark:text-orange-300">
                    bash setup-app-box.sh
                  </code>{' '}
                  to unpack your ready-to-run Docker &amp; AWS launcher files.
                </li>
              </ol>
            </div>

            {/* Individual File Quick Downloads with Plain-English Roles */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-stone-600 dark:text-stone-400">
                Or download individual files
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => triggerDownload('Dockerfile', dockerfileCode)}
                  className="flex flex-col items-start gap-0.5 rounded-xl border border-[#dfd5c1] bg-[#fffdf8] px-3 py-2 text-left transition-colors hover:border-orange-500/60 hover:bg-[#f5efe3] dark:border-[#2a241e] dark:bg-[#141210] dark:hover:border-orange-500/60"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-800 dark:text-stone-200">
                    <Download className="h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
                    <span>Dockerfile</span>
                  </span>
                  <span className="text-[10.5px] text-stone-500 dark:text-stone-400">
                    App build recipe
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload('docker-compose.yml', composeCode, 'text/yaml;charset=utf-8')
                  }
                  className="flex flex-col items-start gap-0.5 rounded-xl border border-[#dfd5c1] bg-[#fffdf8] px-3 py-2 text-left transition-colors hover:border-orange-500/60 hover:bg-[#f5efe3] dark:border-[#2a241e] dark:bg-[#141210] dark:hover:border-orange-500/60"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-800 dark:text-stone-200">
                    <Download className="h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
                    <span className="truncate">docker-compose.yml</span>
                  </span>
                  <span className="text-[10.5px] text-stone-500 dark:text-stone-400">
                    Run app + DB locally
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerDownload('.dockerignore', dockerIgnoreCode)}
                  className="flex flex-col items-start gap-0.5 rounded-xl border border-[#dfd5c1] bg-[#fffdf8] px-3 py-2 text-left transition-colors hover:border-orange-500/60 hover:bg-[#f5efe3] dark:border-[#2a241e] dark:bg-[#141210] dark:hover:border-orange-500/60"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-800 dark:text-stone-200">
                    <Download className="h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
                    <span>.dockerignore</span>
                  </span>
                  <span className="text-[10.5px] text-stone-500 dark:text-stone-400">
                    Keeps secrets out
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload('deploy-to-aws.sh', awsDockerDeployCode, 'text/x-shellscript')
                  }
                  className="flex flex-col items-start gap-0.5 rounded-xl border border-[#dfd5c1] bg-[#fffdf8] px-3 py-2 text-left transition-colors hover:border-orange-500/60 hover:bg-[#f5efe3] dark:border-[#2a241e] dark:bg-[#141210] dark:hover:border-orange-500/60"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-800 dark:text-stone-200">
                    <Download className="h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
                    <span>deploy-to-aws.sh</span>
                  </span>
                  <span className="text-[10.5px] text-stone-500 dark:text-stone-400">
                    1-command AWS launch
                  </span>
                </button>
              </div>
            </div>

            {/* Collapsible Code Preview (Open automatically when Tech Details is On) */}
            <div className="border-t border-[#e6decb] pt-3 dark:border-[#24201c]">
              <button
                type="button"
                onClick={() => setShowDockerPreview((prev) => !prev)}
                className="flex w-full items-center justify-between text-xs font-medium text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-orange-300"
              >
                <span>Inspect generated files</span>
                {showDockerPreview || showTechDetails ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {(showDockerPreview || showTechDetails) && (
                <div className="mt-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 rounded-lg bg-[#f2ece0] p-0.5 dark:bg-[#161311]">
                      {(
                        [
                          { id: 'dockerfile', label: 'Dockerfile' },
                          { id: 'compose', label: 'Compose' },
                          { id: 'deploy', label: 'AWS Launch' },
                        ] as { id: DockerPreviewFile; label: string }[]
                      ).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setDockerFile(item.id)}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                            dockerFile === item.id
                              ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                              : 'text-stone-600 dark:text-stone-400'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopy(activeDockerFilename, activeDockerSnippet)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-700 hover:underline dark:text-orange-400"
                    >
                      {copiedId === activeDockerFilename ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedId === activeDockerFilename ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  <pre className="studio-scroll max-h-72 overflow-auto rounded-xl border border-[#2a231c] bg-[#14110e] p-3.5 font-mono text-[11px] leading-relaxed text-orange-100/90 dark:bg-[#090807]">
                    {activeDockerSnippet}
                  </pre>
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-[#e6decb] bg-[#fbf7ee]/80 p-4 dark:border-[#24201c] dark:bg-[#100e0c]/80">
            <button
              type="button"
              onClick={() =>
                triggerDownload('setup-app-box.sh', completePackCode, 'text/x-shellscript')
              }
              className="glow-orange-cta flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Complete App Box Pack (setup-app-box.sh)</span>
            </button>
          </div>
        </>
      ) : tab === 'cli' ? (
        <>
          <div className="studio-scroll flex-1 space-y-3 overflow-y-auto p-5">
            <ExportFlowVisual tab="cli" showTechDetails={showTechDetails} />
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {showTechDetails
                ? 'Every block and wire translates into standard AWS CLI commands — always free with zero lock-in.'
                : 'Every part and connection translates into a standard cloud setup script — always free with zero lock-in.'}
            </p>

            {history.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#dfd5c1] bg-[#f5efe3]/60 px-4 py-8 text-center text-xs text-stone-500 dark:border-[#2e2720] dark:bg-[#13110f] dark:text-stone-400">
                Add a part or connect two parts to see your generated setup script here.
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
                <span>Download myclearcloud-stack.sh</span>
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="studio-scroll flex-1 space-y-3 overflow-y-auto p-5">
            <ExportFlowVisual tab="terraform" showTechDetails={showTechDetails} />
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-stone-500 tabular-nums dark:text-stone-400">
                {showTechDetails
                  ? `Production Terraform HCL (${blocks.length} resources · ${wires.length} bindings)`
                  : `Reusable Cloud Blueprint (${blocks.length} parts · ${wires.length} connections)`}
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
                  <span>{copiedId === 'tf-all' ? 'Copied' : 'Copy'}</span>
                </button>
              )}
            </div>

            {!isProOrTeam && (
              <div className="rounded-xl border border-orange-300/80 bg-orange-50/80 p-4 dark:border-orange-500/40 dark:bg-[#1a1008]">
                <div className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-orange-700 dark:text-orange-400" />
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                      {showTechDetails
                        ? 'Terraform IaC export is part of Pro Automation'
                        : 'Pro Blueprint export is part of Pro'}
                    </p>
                    <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                      Solo builders get the full App Box Pack and Cloud Script free forever. Upgrade
                      to Pro to download reusable <code className="font-mono">main.tf</code>{' '}
                      blueprints, staging &amp; live environments, and automatic quiet-part pause.
                    </p>
                    <button
                      type="button"
                      onClick={onOpenPricing}
                      className="glow-orange-cta inline-flex h-8 items-center rounded-lg bg-orange-600 px-3 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                    >
                      View Plans &amp; Upgrade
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
                onClick={() => triggerDownload('main.tf', terraformCode)}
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
