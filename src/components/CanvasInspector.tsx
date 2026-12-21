import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Database,
  Download,
  FileText,
  FolderOpen,
  GitBranch,
  Globe,
  KeyRound,
  Link2,
  Power,
  RefreshCw,
  Rocket,
  Server,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Table2,
  Trash2,
  Unlink,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  BEDROCK_MODELS,
  formatBytes,
  getBlockSecurityInfo,
  getWireIamAction,
} from '../data/canvasTemplates';
import {
  DOCKER_BLUEPRINT_OPTIONS,
  DOCKER_RUNTIME_OPTIONS,
  DOCKER_SIZE_OPTIONS,
  generateDockerfile,
  getEffectiveDockerConfig,
  getPlainSecurityCopy,
  getPlainWireSummary,
} from '../data/dockerGenerator';
import { inspectGitHubRepo } from '../lib/awsApi';
import {
  BlockKind,
  CanvasBlock,
  CanvasWire,
  DockerBlueprint,
  DockerRuntime,
  DockerSizeTier,
} from '../types/canvas';
import { SecurityConfirmRequest } from './SecurityConfirmModal';

interface CanvasInspectorProps {
  selectedBlock: CanvasBlock | null;
  selectedWire: CanvasWire | null;
  blocks: CanvasBlock[];
  wires: CanvasWire[];
  showTechDetails: boolean;
  deployingBlockId: string | null;
  onDeployAppBox: (blockId: string) => Promise<void>;
  onOpenExportDrawer: () => void;
  onClose: () => void;
  onToggleSleep: (id: string) => void;
  onRedeploy: (id: string) => void;
  onDeleteBlock: (id: string) => void;
  onConnectBlocks: (sourceId: string, targetId: string) => void;
  onDisconnectWire: (wireId: string) => void;
  onUploadFiles: (blockId: string, files: File[]) => void;
  onDeleteFile: (blockId: string, fileId: string) => void;
  onShareFile: (blockId: string, fileName: string) => void;
  onToggleCors: (blockId: string) => void;
  onUpdateBlock: (blockId: string, patch: Partial<CanvasBlock>, logMsg?: string) => void;
  onSyncKnowledgeBase: (blockId: string) => void;
  onRequestSecurityConfirm: (request: SecurityConfirmRequest) => void;
}

function iconForKind(kind: BlockKind) {
  switch (kind) {
    case 'container':
      return Box;
    case 'website':
      return Globe;
    case 'api':
      return Server;
    case 'storage':
      return FolderOpen;
    case 'database':
      return Database;
    case 'function':
      return Zap;
    case 'bedrock':
      return Cpu;
    case 'knowledgebase':
      return BookOpen;
    case 'cognito':
      return KeyRound;
    case 'dynamodb':
      return Table2;
  }
}

function plainKindLabel(kind: BlockKind): string {
  switch (kind) {
    case 'container':
      return 'App Box (Docker)';
    case 'website':
      return 'Website (CloudFront)';
    case 'api':
      return 'App Server (API)';
    case 'storage':
      return 'File Storage (S3)';
    case 'database':
      return 'Database (PostgreSQL)';
    case 'function':
      return 'Background Task (Lambda)';
    case 'bedrock':
      return 'AI Assistant (Bedrock)';
    case 'knowledgebase':
      return 'Docs Search (AI RAG)';
    case 'cognito':
      return 'User Sign-In (Cognito)';
    case 'dynamodb':
      return 'Fast Table (DynamoDB)';
  }
}

export function CanvasInspector({
  selectedBlock,
  selectedWire,
  blocks,
  wires,
  showTechDetails,
  deployingBlockId,
  onDeployAppBox,
  onOpenExportDrawer,
  onClose,
  onToggleSleep,
  onRedeploy,
  onDeleteBlock,
  onConnectBlocks,
  onDisconnectWire,
  onUploadFiles,
  onDeleteFile,
  onShareFile,
  onToggleCors,
  onUpdateBlock,
  onSyncKnowledgeBase,
  onRequestSecurityConfirm,
}: CanvasInspectorProps) {
  const [showTechnical, setShowTechnical] = useState(showTechDetails);
  const [showAddConnection, setShowAddConnection] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [connectTargetId, setConnectTargetId] = useState('');
  const [dragOverUpload, setDragOverUpload] = useState(false);
  const [githubInput, setGithubInput] = useState('');
  const [detectingRepo, setDetectingRepo] = useState(false);
  const [repoFeedback, setRepoFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setShowTechnical(showTechDetails);
    setShowAddConnection(false);
    setConnectTargetId('');
    setRepoFeedback(null);
    if (selectedBlock?.kind === 'container') {
      const cfg = getEffectiveDockerConfig(selectedBlock);
      setGithubInput(cfg.githubUrl ?? '');
    } else {
      setGithubInput('');
    }
  }, [selectedBlock?.id, selectedWire?.id, showTechDetails]);

  if (!selectedBlock && !selectedWire) return null;

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setCopiedKey(null);
    }
  };

  // Wire Inspector Mode (Abstracted + Manual Disconnect Gate)
  if (selectedWire) {
    const source = blocks.find((b) => b.id === selectedWire.sourceId);
    const target = blocks.find((b) => b.id === selectedWire.targetId);
    if (!source || !target) return null;

    const SourceIcon = iconForKind(source.kind);
    const TargetIcon = iconForKind(target.kind);
    const iamAction = getWireIamAction(selectedWire.envKey, selectedWire.iamAction);

    const requestDisconnect = () => {
      onRequestSecurityConfirm({
        title: `Disconnect ${source.name} from ${target.name}?`,
        description:
          'Removing this link revokes access permissions between these two parts. Live requests that rely on this connection will stop working.',
        consequences: [
          `${source.name} will lose permission to reach ${target.name}.`,
          `Auto-configured secret (${selectedWire.envKey}) will be removed.`,
        ],
        confirmLabel: 'Disconnect Manually',
        tone: 'danger',
        onConfirm: () => onDisconnectWire(selectedWire.id),
      });
    };

    return (
      <aside className="studio-drawer fixed top-14 right-0 bottom-0 z-40 flex w-full max-w-sm flex-col border-l border-[#e6decb] bg-[#fffdf8]/96 backdrop-blur-xl sm:top-16 sm:z-30 dark:border-[#24201c] dark:bg-[#0c0b0a]/96">
        <div className="flex items-start justify-between gap-3 border-b border-[#e6decb] bg-[#fbf7ee]/90 px-5 py-4 dark:border-[#24201c] dark:bg-[#100e0c]/90">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-orange-700 dark:text-orange-400">
              Automatic Connection
            </p>
            <h2 className="mt-0.5 truncate font-display text-sm font-semibold text-stone-900 dark:text-stone-100">
              {source.name} → {target.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-[#f2ece0] hover:text-stone-900 dark:text-stone-400 dark:hover:bg-[#1a1613] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="studio-scroll flex-1 space-y-5 overflow-y-auto p-5">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#e6decb] bg-[#f5efe3] p-3.5 dark:border-[#26211c] dark:bg-[#141210]">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#dfd5c1] bg-[#fffdf8] text-orange-600 dark:border-[#2c251e] dark:bg-[#0d0c0b] dark:text-orange-400">
                <SourceIcon className="h-4 w-4" />
              </span>
              <span className="truncate text-xs font-semibold text-stone-900 dark:text-stone-100">
                {source.name}
              </span>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" />
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#dfd5c1] bg-[#fffdf8] text-orange-600 dark:border-[#2c251e] dark:bg-[#0d0c0b] dark:text-orange-400">
                <TargetIcon className="h-4 w-4" />
              </span>
              <span className="truncate text-xs font-semibold text-stone-900 dark:text-stone-100">
                {target.name}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
              Handled automatically
            </p>
            <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-300">
              {showTechDetails
                ? selectedWire.iamSummary
                : getPlainWireSummary(selectedWire.envKey, selectedWire.iamSummary)}
            </p>
          </div>

          {/* Hidden-by-default Technical Details */}
          <div className="border-t border-[#e6decb] pt-4 dark:border-[#24201c]">
            <button
              type="button"
              onClick={() => setShowTechnical((prev) => !prev)}
              className="flex w-full items-center justify-between text-xs font-medium text-stone-500 transition-colors hover:text-stone-900 dark:text-stone-400 dark:hover:text-orange-300"
            >
              <span>Technical details (Env &amp; IAM)</span>
              {showTechnical ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {showTechnical && (
              <div className="mt-3 space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-stone-500 dark:text-stone-400">
                      Environment Variable
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy('wire-env', selectedWire.envKey)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-700 hover:underline dark:text-orange-400"
                    >
                      {copiedKey === 'wire-env' ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedKey === 'wire-env' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <p className="rounded-lg border border-[#e4dac5] bg-[#f5efe3] px-3 py-2 font-mono text-xs text-stone-900 dark:border-[#29231d] dark:bg-[#141210] dark:text-stone-100">
                    {selectedWire.envKey}
                  </p>
                </div>

                <div className="space-y-1">
                  <span className="text-[11px] text-stone-500 dark:text-stone-400">
                    Least-Privilege IAM Scope
                  </span>
                  <p className="rounded-lg border border-orange-300/60 bg-orange-50 px-3 py-2 font-mono text-xs text-orange-950 dark:border-orange-500/35 dark:bg-[#1a1008] dark:text-orange-300">
                    {iamAction}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-[#e6decb] bg-[#fbf7ee]/80 p-4 dark:border-[#24201c] dark:bg-[#100e0c]/80">
          <button
            type="button"
            onClick={requestDisconnect}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-red-300 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 dark:border-red-900/70 dark:text-red-400 dark:hover:bg-red-950/30"
          >
            <Unlink className="h-3.5 w-3.5" />
            <span>Disconnect (Manual Check)</span>
          </button>
        </div>
      </aside>
    );
  }

  // Block Inspector Mode
  if (!selectedBlock) return null;

  const BlockIcon = iconForKind(selectedBlock.kind);
  const rawSec = getBlockSecurityInfo(selectedBlock);
  const sec = showTechDetails ? rawSec : getPlainSecurityCopy(selectedBlock, rawSec);
  const attachedWires = wires.filter(
    (w) => w.sourceId === selectedBlock.id || w.targetId === selectedBlock.id
  );
  const connectableBlocks = blocks.filter(
    (b) =>
      b.id !== selectedBlock.id &&
      !wires.some(
        (w) =>
          (w.sourceId === selectedBlock.id && w.targetId === b.id) ||
          (w.sourceId === b.id && w.targetId === selectedBlock.id)
      )
  );

  const displayCost =
    selectedBlock.status === 'Sleeping'
      ? '$0.00/mo'
      : `$${selectedBlock.monthlyEstimate.toFixed(2)}/mo`;

  const isCriticalDataBlock =
    selectedBlock.kind === 'database' ||
    selectedBlock.kind === 'storage' ||
    selectedBlock.kind === 'cognito' ||
    selectedBlock.kind === 'dynamodb';

  const requestDeleteBlock = () => {
    onRequestSecurityConfirm({
      title: `Remove ${selectedBlock.name}?`,
      description: isCriticalDataBlock
        ? `This part stores important data or user sign-ins (${plainKindLabel(selectedBlock.kind)}). Removing it cannot be done silently.`
        : `Removing ${selectedBlock.name} will stop this part and disconnect its links.`,
      consequences: [
        isCriticalDataBlock
          ? 'Connected apps will immediately lose access to stored data or login sessions.'
          : 'Any active connections attached to this part will be removed.',
        'You can restore the canvas layout with Undo if needed.',
      ],
      confirmLabel: 'Remove Permanently',
      requireTypedText: isCriticalDataBlock ? selectedBlock.name : undefined,
      tone: 'danger',
      onConfirm: () => onDeleteBlock(selectedBlock.id),
    });
  };

  const handleToggleGuardrails = () => {
    const turningOff = Boolean(selectedBlock.guardrailsEnabled);
    if (!turningOff) {
      onUpdateBlock(
        selectedBlock.id,
        { guardrailsEnabled: true },
        'Enabled AI safety & personal data guardrails.'
      );
      return;
    }
    onRequestSecurityConfirm({
      title: `Turn off AI safety filters on ${selectedBlock.name}?`,
      description:
        'Disabling AI Guardrails removes automatic personal-data redaction and prompt-injection protection.',
      consequences: [
        'Customer emails, phone numbers, or sensitive prompts will no longer be filtered automatically.',
        'Security Health Check will flag this AI Assistant until filters are turned back on.',
      ],
      confirmLabel: 'Turn Off Manually',
      requireTypedText: 'DISABLE',
      tone: 'security',
      onConfirm: () =>
        onUpdateBlock(
          selectedBlock.id,
          { guardrailsEnabled: false },
          'Manually disabled Bedrock safety guardrails.'
        ),
    });
  };

  const handleToggleCorsSafe = () => {
    const turningOff = Boolean(selectedBlock.corsEnabled);
    if (!turningOff) {
      onToggleCors(selectedBlock.id);
      return;
    }
    onRequestSecurityConfirm({
      title: `Disable browser uploads on ${selectedBlock.name}?`,
      description: showTechDetails
        ? 'Turning off CORS blocks visitors from uploading photos or documents directly from your website.'
        : 'Turning off website uploads blocks visitors from sending photos or documents from your website.',
      consequences: [
        'Website upload forms targeting this folder will be blocked.',
      ],
      confirmLabel: 'Disable Manually',
      tone: 'security',
      onConfirm: () => onToggleCors(selectedBlock.id),
    });
  };

  const handleTogglePublicAccessSafe = () => {
    const makingPublic = !selectedBlock.publicAccess;
    if (!makingPublic) {
      onUpdateBlock(
        selectedBlock.id,
        { publicAccess: false },
        `Locked ${selectedBlock.name} to private access only.`
      );
      return;
    }
    onRequestSecurityConfirm({
      title: `Make ${selectedBlock.name} publicly readable?`,
      description:
        'Turning off the Private Lock allows anyone on the internet with a file URL to download files in this folder without signing in.',
      consequences: [
        'All files stored in this folder become readable without authentication.',
        'Security Health Check will flag public bucket exposure until Private Lock is restored.',
      ],
      confirmLabel: 'Make Public Manually',
      requireTypedText: 'PUBLIC',
      tone: 'danger',
      onConfirm: () =>
        onUpdateBlock(
          selectedBlock.id,
          { publicAccess: true },
          `Manually enabled public read access on ${selectedBlock.name}.`
        ),
    });
  };

  return (
    <aside className="studio-drawer fixed top-14 right-0 bottom-0 z-40 flex w-full max-w-sm flex-col border-l border-[#e6decb] bg-[#fffdf8]/96 backdrop-blur-xl sm:top-16 sm:z-30 dark:border-[#24201c] dark:bg-[#0c0b0a]/96">
      {/* Calm Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#e6decb] bg-[#fbf7ee]/90 px-5 py-4 dark:border-[#24201c] dark:bg-[#100e0c]/90">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e3d7c1] bg-[#f5efe3] text-orange-600 dark:border-orange-500/35 dark:bg-[#17120e] dark:text-orange-400">
            <BlockIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate font-display text-base font-semibold text-stone-900 dark:text-stone-100">
              {selectedBlock.name}
            </h2>
            <p className="mt-0.5 truncate text-xs text-stone-500 tabular-nums dark:text-stone-400">
              {plainKindLabel(selectedBlock.kind)} · {selectedBlock.status} · {displayCost}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-[#f2ece0] hover:text-stone-900 dark:text-stone-400 dark:hover:bg-[#1a1613] dark:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Single Calm Vertical Body (Zero Tabs!) */}
      <div className="studio-scroll flex-1 space-y-5 overflow-y-auto p-5">
        {/* Safety Posture */}
        <div
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
            sec.riskLevel === 'warn'
              ? 'border-orange-300 bg-orange-50/80 dark:border-orange-500/45 dark:bg-[#1a1008]'
              : 'border-[#e6decb] bg-[#f5efe3]/60 dark:border-[#24201c] dark:bg-[#12100e]'
          }`}
        >
          {sec.riskLevel === 'warn' ? (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" />
          ) : (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          )}
          <div>
            <p className="font-semibold text-stone-900 dark:text-stone-100">{sec.exposure}</p>
            <p className="mt-0.5 leading-relaxed text-stone-600 dark:text-stone-400">
              {sec.detail}
            </p>
          </div>
        </div>

        {/* App Box (Docker + AWS) Visual Controls */}
        {selectedBlock.kind === 'container' && (() => {
          const cfg = getEffectiveDockerConfig(selectedBlock);
          const isDeploying = deployingBlockId === selectedBlock.id;

          const handleDetectRepo = async () => {
            const url = githubInput.trim();
            if (!url) {
              setRepoFeedback({ ok: false, message: 'Paste a public GitHub link first.' });
              return;
            }
            setDetectingRepo(true);
            setRepoFeedback(null);
            const res = await inspectGitHubRepo(url);
            setDetectingRepo(false);
            if (!res.ok) {
              setRepoFeedback({
                ok: false,
                message: res.error || 'Could not inspect this repository.',
              });
              return;
            }
            const nextCfg = {
              ...cfg,
              blueprint: 'github' as DockerBlueprint,
              githubUrl: res.normalizedUrl || url,
              runtime: (res.runtime ?? cfg.runtime) as DockerRuntime,
              port: res.port ?? cfg.port,
              detectedStack: res.detectedStack || 'Detected App',
            };
            onUpdateBlock(
              selectedBlock.id,
              {
                repo: nextCfg.githubUrl,
                subtitle: `${nextCfg.detectedStack} · Docker App Box`,
                dockerConfig: nextCfg,
              },
              `Detected ${nextCfg.detectedStack} for ${selectedBlock.name}.`
            );
            setRepoFeedback({
              ok: true,
              message: `Detected ${nextCfg.detectedStack} — ready to pack & launch.`,
            });
          };

          return (
            <div className="space-y-4">
              {/* Power Size Buttons (Zero Sliders) */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                  Power &amp; speed size
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {DOCKER_SIZE_OPTIONS.map((size) => {
                    const active = cfg.sizeTier === size.id;
                    return (
                      <button
                        key={size.id}
                        type="button"
                        onClick={() =>
                          onUpdateBlock(
                            selectedBlock.id,
                            {
                              monthlyEstimate: size.monthlyEstimate,
                              dockerConfig: {
                                ...cfg,
                                sizeTier: size.id as DockerSizeTier,
                              },
                            },
                            `Set ${selectedBlock.name} to ${size.label} ($${size.monthlyEstimate}/mo).`
                          )
                        }
                        className={`rounded-xl border p-2 text-left transition-colors ${
                          active
                            ? 'border-orange-500 bg-orange-600 text-white dark:bg-orange-500 dark:text-black'
                            : 'border-[#dfd5c1] bg-[#f5efe3]/70 text-stone-800 hover:border-orange-500/60 dark:border-[#2a241e] dark:bg-[#141210] dark:text-stone-200'
                        }`}
                      >
                        <p className="text-[11px] font-semibold">{size.label}</p>
                        <p className="font-mono text-[11px] font-bold tabular-nums">
                          ${size.monthlyEstimate}/mo
                        </p>
                        <p
                          className={`mt-0.5 text-[10px] leading-tight ${
                            active ? 'opacity-90' : 'text-stone-500 dark:text-stone-400'
                          }`}
                        >
                          {showTechDetails ? size.techSpec : size.plainNote}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Blueprint & App Type */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                  App type
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {DOCKER_BLUEPRINT_OPTIONS.map((bp) => {
                    const active = cfg.blueprint === bp.id;
                    return (
                      <button
                        key={bp.id}
                        type="button"
                        onClick={() =>
                          onUpdateBlock(
                            selectedBlock.id,
                            {
                              subtitle: bp.label,
                              dockerConfig: {
                                ...cfg,
                                blueprint: bp.id,
                                runtime: bp.defaultRuntime,
                                port: bp.defaultPort,
                                exposePublicUrl: bp.exposePublicUrl,
                              },
                            },
                            `Switched ${selectedBlock.name} to ${bp.label}.`
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-orange-500 bg-orange-50 text-orange-900 dark:bg-orange-500/20 dark:text-orange-200'
                            : 'border-[#dfd5c1] bg-[#f5efe3]/60 text-stone-700 hover:border-orange-500/50 dark:border-[#2a241e] dark:bg-[#141210] dark:text-stone-300'
                        }`}
                      >
                        {bp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* GitHub Auto-Detect + Runtime Fallback */}
              <div className="space-y-2 rounded-xl border border-[#e6decb] bg-[#f5efe3]/60 p-3 dark:border-[#24201c] dark:bg-[#13110f]">
                <label
                  htmlFor="inspector-github-url"
                  className="flex items-center justify-between text-[11px] font-semibold text-stone-800 dark:text-stone-200"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <GitBranch className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                    <span>GitHub link (optional)</span>
                  </span>
                  {cfg.detectedStack && (
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                      {cfg.detectedStack}
                    </span>
                  )}
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="inspector-github-url"
                    type="text"
                    value={githubInput}
                    onChange={(e) => setGithubInput(e.target.value)}
                    placeholder="github.com/owner/repo"
                    className="h-8 min-w-0 flex-1 rounded-lg border border-[#dfd5c1] bg-[#fffdf8] px-2.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:outline-none dark:border-[#2e2720] dark:bg-[#0e0d0c] dark:text-stone-100"
                  />
                  <button
                    type="button"
                    disabled={detectingRepo}
                    onClick={() => void handleDetectRepo()}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-orange-500/50 bg-orange-50 px-2.5 text-[11px] font-semibold text-orange-800 hover:bg-orange-100 disabled:opacity-50 dark:bg-orange-500/15 dark:text-orange-300"
                  >
                    <RefreshCw className={`h-3 w-3 ${detectingRepo ? 'animate-spin' : ''}`} />
                    <span>{detectingRepo ? '...' : 'Detect'}</span>
                  </button>
                </div>
                {repoFeedback && (
                  <p
                    className={`text-[11px] ${
                      repoFeedback.ok
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-orange-700 dark:text-orange-400'
                    }`}
                  >
                    {repoFeedback.message}
                  </p>
                )}
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {DOCKER_RUNTIME_OPTIONS.map((rt) => {
                    const active = cfg.runtime === rt.id;
                    return (
                      <button
                        key={rt.id}
                        type="button"
                        onClick={() =>
                          onUpdateBlock(
                            selectedBlock.id,
                            {
                              dockerConfig: {
                                ...cfg,
                                runtime: rt.id,
                                port: rt.defaultPort,
                              },
                            },
                            `Set ${selectedBlock.name} runtime to ${rt.plainLabel}.`
                          )
                        }
                        className={`rounded-md border px-2 py-1 text-[10px] font-medium ${
                          active
                            ? 'border-orange-500 bg-orange-600 text-white dark:bg-orange-500 dark:text-black'
                            : 'border-[#dfd5c1] bg-[#fffdf8] text-stone-600 dark:border-[#2a241e] dark:bg-[#0e0d0c] dark:text-stone-400'
                        }`}
                      >
                        {showTechDetails ? rt.techLabel : rt.plainLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Public Link & Auto-Pause */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (cfg.exposePublicUrl) {
                      onUpdateBlock(
                        selectedBlock.id,
                        { dockerConfig: { ...cfg, exposePublicUrl: false } },
                        `Locked ${selectedBlock.name} to Private Internal Box.`
                      );
                      return;
                    }
                    if (cfg.blueprint === 'worker') {
                      onRequestSecurityConfirm({
                        title: `Give ${selectedBlock.name} a public web link?`,
                        description:
                          'Background workers usually stay private so only your own app can trigger them.',
                        consequences: [
                          'Anyone on the internet will be able to reach this App Box address.',
                        ],
                        confirmLabel: 'Make Public (Manual)',
                        tone: 'security',
                        onConfirm: () =>
                          onUpdateBlock(
                            selectedBlock.id,
                            { dockerConfig: { ...cfg, exposePublicUrl: true } },
                            `Enabled public web link on ${selectedBlock.name}.`
                          ),
                      });
                      return;
                    }
                    onUpdateBlock(
                      selectedBlock.id,
                      { dockerConfig: { ...cfg, exposePublicUrl: true } },
                      `Enabled public web link on ${selectedBlock.name}.`
                    );
                  }}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#dfd5c1] bg-[#f5efe3]/70 px-2.5 text-[11px] font-semibold text-stone-800 hover:border-orange-500/60 dark:border-[#2a241e] dark:bg-[#141210] dark:text-stone-200"
                >
                  <Globe className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                  <span>{cfg.exposePublicUrl ? 'Public Link' : 'Private Box'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBlock(
                      selectedBlock.id,
                      { dockerConfig: { ...cfg, autoPause: !cfg.autoPause } },
                      `${!cfg.autoPause ? 'Enabled' : 'Disabled'} auto-pause for ${selectedBlock.name}.`
                    )
                  }
                  className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#dfd5c1] bg-[#f5efe3]/70 px-2.5 text-[11px] font-semibold text-stone-800 hover:border-orange-500/60 dark:border-[#2a241e] dark:bg-[#141210] dark:text-stone-200"
                >
                  <Power className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                  <span>Auto-Pause: {cfg.autoPause ? 'On' : 'Off'}</span>
                </button>
              </div>

              {/* Primary Launch + Download CTAs */}
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isDeploying}
                  onClick={() => void onDeployAppBox(selectedBlock.id)}
                  className="glow-orange-cta flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-xs font-semibold text-white hover:bg-orange-500 disabled:opacity-55 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                >
                  <Rocket className="h-3.5 w-3.5" />
                  <span>
                    {isDeploying
                      ? 'Packing & Launching...'
                      : cfg.liveAwsDeployed
                        ? 'Update Live on AWS'
                        : 'Launch Live to AWS'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenExportDrawer}
                  className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#dfd5c1] bg-[#fffdf8] text-xs font-semibold text-stone-800 hover:border-orange-500/60 hover:bg-[#f5efe3] dark:border-[#2e2720] dark:bg-[#141210] dark:text-stone-200"
                >
                  <Download className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                  <span>Download App Box Pack</span>
                </button>
              </div>
            </div>
          );
        })()}

        {/* Storage: Direct File Upload & Files (Zero extra tab click!) */}
        {selectedBlock.kind === 'storage' && (
          <div className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const list = Array.from(e.target.files ?? []);
                if (list.length > 0) onUploadFiles(selectedBlock.id, list);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverUpload(true);
              }}
              onDragLeave={() => setDragOverUpload(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverUpload(false);
                const dropped = Array.from(e.dataTransfer.files ?? []);
                if (dropped.length > 0) onUploadFiles(selectedBlock.id, dropped);
              }}
              className={`flex w-full items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-3.5 text-xs font-semibold transition-colors ${
                dragOverUpload
                  ? 'border-orange-500 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                  : 'border-[#d6c9b2] bg-[#f5efe3]/70 text-stone-800 hover:border-orange-500/70 dark:border-[#322921] dark:bg-[#141210] dark:text-stone-200 dark:hover:border-orange-500/60'
              }`}
            >
              <Upload className="h-4 w-4 text-orange-600 dark:text-orange-400" />
              <span>Upload or drop files here</span>
            </button>

            {(selectedBlock.files ?? []).length > 0 && (
              <ul className="divide-y divide-[#ede5d6] rounded-xl border border-[#e6decb] bg-[#fffdf8] px-3 dark:divide-[#201c18] dark:border-[#24201c] dark:bg-[#110f0d]">
                {(selectedBlock.files ?? []).map((file) => (
                  <li
                    key={file.id}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-orange-600/80 dark:text-orange-400/80" />
                      <div className="min-w-0">
                        <p className="truncate font-mono text-stone-800 dark:text-stone-200">
                          {file.name}
                        </p>
                        <p className="font-mono text-[10px] text-stone-400 tabular-nums">
                          {formatBytes(file.sizeBytes)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => onShareFile(selectedBlock.id, file.name)}
                        title="Copy safe share link"
                        aria-label={`Share ${file.name}`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-stone-400 hover:bg-[#f2ece0] hover:text-orange-600 dark:hover:bg-[#1a1613] dark:hover:text-orange-400"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRequestSecurityConfirm({
                            title: `Delete ${file.name}?`,
                            description: `This permanently removes ${file.name} from ${selectedBlock.name}.`,
                            consequences: [
                              'Any links or AI references pointing to this file will stop working.',
                            ],
                            confirmLabel: 'Delete File',
                            tone: 'danger',
                            onConfirm: () => onDeleteFile(selectedBlock.id, file.id),
                          })
                        }
                        aria-label={`Delete ${file.name}`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-stone-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* AI Assistant: Model + Protected Guardrails Switch */}
        {selectedBlock.kind === 'bedrock' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="inspector-bedrock-model"
                className="block text-xs font-medium text-stone-600 dark:text-stone-400"
              >
                AI Model
              </label>
              <select
                id="inspector-bedrock-model"
                value={selectedBlock.aiModel ?? BEDROCK_MODELS[0].id}
                onChange={(e) => {
                  const chosen =
                    BEDROCK_MODELS.find((m) => m.id === e.target.value) ?? BEDROCK_MODELS[0];
                  onUpdateBlock(
                    selectedBlock.id,
                    {
                      aiModel: chosen.id,
                      version: chosen.label,
                      subtitle: `${chosen.label} · Serverless`,
                    },
                    `Switched AI model to ${chosen.label}.`
                  );
                }}
                className="h-10 w-full rounded-xl border border-[#dfd5c1] bg-[#f5efe3] px-3 text-xs text-stone-900 focus:border-orange-500 focus:outline-none dark:border-[#2e2720] dark:bg-[#141210] dark:text-stone-100"
              >
                {BEDROCK_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} — {m.note}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#e6decb] bg-[#f5efe3]/60 px-3.5 py-3 dark:border-[#24201c] dark:bg-[#13110f]">
              <div>
                <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                  Safety &amp; Privacy Guardrails
                </p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  Automatically on · Turning off requires manual check
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(selectedBlock.guardrailsEnabled)}
                aria-label="Toggle AI safety guardrails"
                onClick={handleToggleGuardrails}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  selectedBlock.guardrailsEnabled
                    ? 'bg-orange-600 dark:bg-orange-500'
                    : 'bg-stone-300 dark:bg-[#2a241e]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                    selectedBlock.guardrailsEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        {/* Help Docs Memory Sync */}
        {selectedBlock.kind === 'knowledgebase' && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#e6decb] bg-[#f5efe3]/60 p-3.5 dark:border-[#24201c] dark:bg-[#13110f]">
            <div>
              <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                Synced Help Docs
              </p>
              <p className="font-mono text-[11px] text-stone-500 tabular-nums dark:text-stone-400">
                {selectedBlock.indexedDocs ?? 0} documents ready
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSyncKnowledgeBase(selectedBlock.id)}
              className="glow-orange-cta inline-flex h-8 items-center gap-1.5 rounded-lg bg-orange-600 px-3 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Sync Docs</span>
            </button>
          </div>
        )}

        {/* User Sign-In Method */}
        {selectedBlock.kind === 'cognito' && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#e6decb] bg-[#f5efe3]/60 p-3.5 text-xs dark:border-[#24201c] dark:bg-[#13110f]">
            <div>
              <p className="font-semibold text-stone-900 dark:text-stone-100">Sign-In Method</p>
              <p className="mt-0.5 text-stone-500 dark:text-stone-400">
                {selectedBlock.authProvider ?? 'Email + Google OAuth'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const next =
                  selectedBlock.authProvider === 'Email + Google OAuth'
                    ? 'Email + Magic Link'
                    : 'Email + Google OAuth';
                onUpdateBlock(
                  selectedBlock.id,
                  { authProvider: next, subtitle: `${next} JWT` },
                  `Updated sign-in method to ${next}.`
                );
              }}
              className="font-medium text-orange-700 hover:underline dark:text-orange-400"
            >
              Switch
            </button>
          </div>
        )}

        {/* Connections Summary (Plain English) */}
        <div className="space-y-2.5 border-t border-[#e6decb] pt-4 dark:border-[#24201c]">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
              Connected parts ({attachedWires.length})
            </p>
            {connectableBlocks.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAddConnection((prev) => !prev)}
                className="text-xs font-medium text-orange-700 hover:underline dark:text-orange-400"
              >
                {showAddConnection ? 'Done' : '+ Connect'}
              </button>
            )}
          </div>

          {attachedWires.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Not connected yet.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {attachedWires.map((w) => {
                const isOutbound = w.sourceId === selectedBlock.id;
                const other = blocks.find(
                  (b) => b.id === (isOutbound ? w.targetId : w.sourceId)
                );
                return (
                  <li
                    key={w.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#e6decb] bg-[#fffdf8] px-3 py-2 text-xs dark:border-[#26211c] dark:bg-[#12100e]"
                  >
                    <span className="truncate font-medium text-stone-800 dark:text-stone-200">
                      {isOutbound ? 'Sends to' : 'Connected from'}{' '}
                      <strong className="text-stone-950 dark:text-stone-50">
                        {other?.name ?? 'Part'}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onRequestSecurityConfirm({
                          title: `Disconnect ${selectedBlock.name} and ${other?.name ?? 'part'}?`,
                          description:
                            'Disconnecting revokes automatic access permissions between these two parts.',
                          consequences: [
                            `Live requests between ${selectedBlock.name} and ${other?.name ?? 'part'} will stop.`,
                          ],
                          confirmLabel: 'Disconnect Manually',
                          tone: 'danger',
                          onConfirm: () => onDisconnectWire(w.id),
                        })
                      }
                      aria-label={`Disconnect ${other?.name ?? 'part'}`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {showAddConnection && connectableBlocks.length > 0 && (
            <div className="flex items-center gap-2 pt-1">
              <select
                aria-label="Choose part to connect"
                value={connectTargetId || connectableBlocks[0].id}
                onChange={(e) => setConnectTargetId(e.target.value)}
                className="h-9 min-w-0 flex-1 rounded-xl border border-[#dfd5c1] bg-[#f5efe3] px-2.5 text-xs text-stone-900 focus:border-orange-500 focus:outline-none dark:border-[#2e2720] dark:bg-[#141210] dark:text-stone-100"
              >
                {connectableBlocks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const targetId = connectTargetId || connectableBlocks[0].id;
                  onConnectBlocks(selectedBlock.id, targetId);
                  setConnectTargetId('');
                  setShowAddConnection(false);
                }}
                className="glow-orange-cta inline-flex h-9 items-center gap-1 rounded-xl bg-orange-600 px-3 text-xs font-semibold text-white hover:bg-orange-500 whitespace-nowrap dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Connect</span>
              </button>
            </div>
          )}
        </div>

        {/* Hidden-by-Default Technical Details Disclosure */}
        <div className="border-t border-[#e6decb] pt-4 dark:border-[#24201c]">
          <button
            type="button"
            onClick={() => setShowTechnical((prev) => !prev)}
            className="flex w-full items-center justify-between text-xs font-medium text-stone-500 transition-colors hover:text-stone-900 dark:text-stone-400 dark:hover:text-orange-300"
          >
            <span>Technical details (Address, Secrets, Logs)</span>
            {showTechnical ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {showTechnical && (
            <div className="mt-4 space-y-4">
              {/* AWS Backing & Endpoint */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                    {selectedBlock.awsBacking} · {selectedBlock.region}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('endpoint', selectedBlock.endpoint)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-700 hover:underline dark:text-orange-400"
                  >
                    {copiedKey === 'endpoint' ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedKey === 'endpoint' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="rounded-xl border border-[#e4dac5] bg-[#f5efe3] px-3 py-2 font-mono text-[11px] text-stone-800 break-all dark:border-[#29231d] dark:bg-[#141210] dark:text-stone-200">
                  {selectedBlock.endpoint}
                </div>
              </div>

              {/* Dockerfile Preview for App Boxes */}
              {selectedBlock.kind === 'container' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                      Auto-Generated Dockerfile
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy('dockerfile', generateDockerfile(selectedBlock))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-700 hover:underline dark:text-orange-400"
                    >
                      {copiedKey === 'dockerfile' ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedKey === 'dockerfile' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <pre className="max-h-40 overflow-auto rounded-xl border border-[#2a231c] bg-[#14110e] p-3 font-mono text-[10px] leading-relaxed text-orange-100/90 dark:bg-[#090807]">
                    {generateDockerfile(selectedBlock)}
                  </pre>
                </div>
              )}

              {/* Storage Browser CORS & Public Access Lock (Advanced Security) */}
              {selectedBlock.kind === 'storage' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#e6decb] bg-[#f5efe3]/60 px-3 py-2.5 dark:border-[#24201c] dark:bg-[#13110f]">
                    <div>
                      <p className="text-xs font-medium text-stone-900 dark:text-stone-100">
                        {showTechDetails ? 'Browser Uploads (CORS)' : 'Website File Uploads'}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        Allows direct website uploads
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(selectedBlock.corsEnabled)}
                      aria-label="Toggle S3 browser CORS"
                      onClick={handleToggleCorsSafe}
                      className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-colors ${
                        selectedBlock.corsEnabled
                          ? 'bg-orange-600 dark:bg-orange-500'
                          : 'bg-stone-300 dark:bg-[#2a241e]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                          selectedBlock.corsEnabled ? 'translate-x-5.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[#e6decb] bg-[#f5efe3]/60 px-3 py-2.5 dark:border-[#24201c] dark:bg-[#13110f]">
                    <div>
                      <p className="text-xs font-medium text-stone-900 dark:text-stone-100">
                        Private Lock (No Public Access)
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400">
                        {selectedBlock.publicAccess
                          ? 'Publicly readable — click to lock'
                          : 'Private · Exposing requires manual check'}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!selectedBlock.publicAccess}
                      aria-label="Toggle private bucket lock"
                      onClick={handleTogglePublicAccessSafe}
                      className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full transition-colors ${
                        !selectedBlock.publicAccess
                          ? 'bg-emerald-600 dark:bg-emerald-500'
                          : 'bg-red-500'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                          !selectedBlock.publicAccess ? 'translate-x-5.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}

              {/* DynamoDB Table Schema Info */}
              {selectedBlock.kind === 'dynamodb' && (
                <div className="rounded-xl border border-[#e6decb] bg-[#f5efe3] px-3 py-2.5 font-mono text-[11px] text-stone-800 dark:border-[#24201c] dark:bg-[#141210] dark:text-stone-200">
                  PK: sessionId (String) · On-Demand (25 GB Free)
                </div>
              )}

              {/* Env Vars */}
              {selectedBlock.envVars.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                    Auto-Injected Secrets ({selectedBlock.envVars.length})
                  </p>
                  <div className="divide-y divide-[#e8decb] rounded-xl border border-[#e6decb] bg-[#f5efe3] px-3 dark:divide-[#24201c] dark:border-[#26211c] dark:bg-[#141210]">
                    {selectedBlock.envVars.map((env) => (
                      <div key={env.key} className="py-2 font-mono text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-stone-900 dark:text-orange-300">
                            {env.key}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(env.key, `${env.key}=${env.value}`)}
                            aria-label={`Copy ${env.key}`}
                            className="text-stone-400 hover:text-orange-600 dark:hover:text-orange-400"
                          >
                            {copiedKey === env.key ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                        <p className="mt-0.5 truncate text-stone-600 dark:text-stone-400">
                          {env.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Activity */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                  Recent Activity
                </p>
                <div className="space-y-1.5 font-mono text-[11px]">
                  {selectedBlock.logs.slice(-4).map((log) => (
                    <div
                      key={log.id}
                      className="flex items-start gap-2 rounded-lg border border-[#ede5d6] bg-[#fffdf8] px-2.5 py-1.5 leading-relaxed dark:border-[#221e1a] dark:bg-[#110f0d]"
                    >
                      <span className="shrink-0 text-stone-400 tabular-nums">{log.time}</span>
                      <span className="text-stone-700 dark:text-stone-300">{log.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quiet Bottom Action Footer */}
      <div className="flex items-center justify-between gap-2 border-t border-[#e6decb] bg-[#fbf7ee]/80 px-5 py-3.5 dark:border-[#24201c] dark:bg-[#100e0c]/80">
        <div className="flex items-center gap-2">
          {selectedBlock.kind !== 'storage' && (
            <button
              type="button"
              onClick={() => onToggleSleep(selectedBlock.id)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#dfd5c1] bg-[#fffdf8] px-3 text-xs font-medium text-stone-800 transition-colors hover:border-orange-500/50 hover:bg-[#f2ece0] whitespace-nowrap dark:border-[#2e2720] dark:bg-[#141210] dark:text-stone-200 dark:hover:border-orange-500/50 dark:hover:bg-[#1a1613]"
            >
              <Power className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
              <span>{selectedBlock.status === 'Sleeping' ? 'Wake' : 'Pause'}</span>
            </button>
          )}
          {(selectedBlock.kind === 'website' ||
            selectedBlock.kind === 'api' ||
            selectedBlock.kind === 'function') && (
            <button
              type="button"
              onClick={() => onRedeploy(selectedBlock.id)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#dfd5c1] bg-[#fffdf8] px-3 text-xs font-medium text-stone-800 transition-colors hover:border-orange-500/50 hover:bg-[#f2ece0] whitespace-nowrap dark:border-[#2e2720] dark:bg-[#141210] dark:text-stone-200 dark:hover:border-orange-500/50 dark:hover:bg-[#1a1613]"
            >
              <RefreshCw className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
              <span>Update</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={requestDeleteBlock}
          title="Remove part (requires manual confirmation)"
          aria-label={`Remove ${selectedBlock.name}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-stone-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-stone-400 dark:hover:bg-red-950/30 dark:hover:text-red-400"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Remove</span>
        </button>
      </div>
    </aside>
  );
}
