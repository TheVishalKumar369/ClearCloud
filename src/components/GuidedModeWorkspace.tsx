import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  Code2,
  Copy,
  Cpu,
  Database,
  Download,
  FileText,
  FolderOpen,
  GitBranch,
  Globe,
  KeyRound,
  Layers,
  Link2,
  ListChecks,
  Lock,
  LogIn,
  LogOut,
  Moon,
  Play,
  Plus,
  Power,
  Redo2,
  RefreshCw,
  Rocket,
  Search,
  Server,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Table2,
  Trash2,
  Undo2,
  Unlink,
  Upload,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  AwsTrustMiniDiagram,
  SimpleStepsFlowSvg,
  TemplateMiniDiagram,
} from './VisualDiagrams';
import {
  ACCOUNT_PROFILES,
  AWS_REGIONS,
  BEDROCK_MODELS,
  BLOCK_CATALOG,
  TEMPLATE_CATALOG,
  TemplateCategory,
  TemplateId,
  formatBytes,
  getBlockSecurityInfo,
} from '../data/canvasTemplates';
import {
  DOCKER_BLUEPRINT_OPTIONS,
  DOCKER_RUNTIME_OPTIONS,
  DOCKER_SIZE_OPTIONS,
  generateDockerfile,
  getEffectiveDockerConfig,
} from '../data/dockerGenerator';
import {
  ServerAwsStatus,
  ServerCostSummary,
  inspectGitHubRepo,
} from '../lib/awsApi';
import { CloudAwsConnectionRecord } from '../lib/firebase';
import {
  AccountProfile,
  AutoSleepPolicy,
  AwsRegion,
  BlockKind,
  CanvasBlock,
  CanvasStudioState,
  DockerBlueprint,
  DockerRuntime,
  DockerSizeTier,
  RequestScenario,
  RequestTraceHop,
} from '../types/canvas';
import { LegalTab } from './LegalModal';
import { SecurityConfirmRequest } from './SecurityConfirmModal';

export type GuidedStepId = 'start' | 'build' | 'launch';

interface GuidedModeWorkspaceProps {
  studio: CanvasStudioState;
  activeStep: GuidedStepId;
  onStepChange: (step: GuidedStepId) => void;
  onSwitchToVisual: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  monthlySpend: number;
  securityStats: { publicCount: number; privateCount: number; warnCount: number };
  onLoadTemplate: (template: TemplateId) => void;
  onQuickAddPart: (payload: { kind: BlockKind; name: string; autoWireToId?: string }) => void;
  onToggleSleep: (id: string) => void;
  onRedeploy: (id: string) => void;
  onDeleteBlock: (id: string) => void;
  onUploadFiles: (blockId: string, files: File[]) => void;
  onDeleteFile: (blockId: string, fileId: string) => void;
  onShareFile: (blockId: string, fileName: string) => void;
  onToggleCors: (blockId: string) => void;
  onUpdateBlock: (blockId: string, patch: Partial<CanvasBlock>, logMsg?: string) => void;
  onSyncKnowledgeBase: (blockId: string) => void;
  onConnectBlocks: (sourceId: string, targetId: string) => void;
  onDisconnectWire: (wireId: string) => void;
  onAutoFixSecurity: () => void;
  traceScenario: RequestScenario;
  traceRunning: boolean;
  traceHops: RequestTraceHop[];
  traceHint: string | null;
  onRunTrace: (scenario: RequestScenario) => void;
  onFixTraceHop: (hop: RequestTraceHop) => void;
  onRegionChange: (region: AwsRegion) => void;
  onBudgetChange: (cap: number) => void;
  onAutoSleepPolicyChange: (policy: AutoSleepPolicy) => void;
  firebaseUser: User | null;
  authBusy: boolean;
  cloudSyncState: 'idle' | 'syncing' | 'synced' | 'error';
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onSwitchAccountProfile: (profile: AccountProfile) => void;
  serverStatus: ServerAwsStatus | null;
  serverCosts: ServerCostSummary | null;
  cloudConnections: CloudAwsConnectionRecord[];
  syncingAws: boolean;
  onSyncAws: () => void;
  onOpenAwsConnect: () => void;
  onOpenCliDrawer: () => void;
  onOpenPricingDrawer: () => void;
  onRequestSecurityConfirm: (request: SecurityConfirmRequest) => void;
  showTechDetails: boolean;
  onToggleTechDetails: () => void;
  onDeployAppBox: (blockId: string) => Promise<void>;
  deployingBlockId: string | null;
  onOpenLegal: (tab: LegalTab) => void;
  rightOffsetClass: string;
}

const STEPS: {
  id: GuidedStepId;
  number: string;
  shortTitle: string;
  title: string;
  subtitle: string;
}[] = [
  {
    id: 'start',
    number: '01',
    shortTitle: 'Start',
    title: 'What are you building?',
    subtitle: 'Pick a ready-made setup in one click — everything wires and secures itself automatically.',
  },
  {
    id: 'build',
    number: '02',
    shortTitle: 'Your App',
    title: 'Manage your app',
    subtitle: 'Add parts in one click. Connections, keys, and safe defaults happen automatically behind the scenes.',
  },
  {
    id: 'launch',
    number: '03',
    shortTitle: 'Check & Go Live',
    title: 'Check safety & go live',
    subtitle: 'Routine checks run automatically. Sensitive security & live cloud actions require your manual approval.',
  },
];

const PLAIN_KIND_INFO: Record<
  BlockKind,
  {
    friendlyName: string;
    plainHint: string;
    defaultSlug: string;
    icon: typeof Globe;
  }
> = {
  container: {
    friendlyName: 'App Box (Docker)',
    plainHint: 'Docker container that runs anywhere & launches live on AWS',
    defaultSlug: 'my-app-box',
    icon: Box,
  },
  website: {
    friendlyName: 'Website (CloudFront)',
    plainHint: 'Public pages for visitors',
    defaultSlug: 'my-website',
    icon: Globe,
  },
  api: {
    friendlyName: 'App Server (API)',
    plainHint: 'Orders, forms, and logic',
    defaultSlug: 'my-app-server',
    icon: Server,
  },
  storage: {
    friendlyName: 'File Storage (S3)',
    plainHint: 'Photos, PDFs, and downloads',
    defaultSlug: 'my-files',
    icon: FolderOpen,
  },
  database: {
    friendlyName: 'Database (PostgreSQL)',
    plainHint: 'Customers, orders, and accounts',
    defaultSlug: 'my-records',
    icon: Database,
  },
  function: {
    friendlyName: 'Background Task (Lambda)',
    plainHint: 'Emails, alerts, and automations',
    defaultSlug: 'my-helper-task',
    icon: Zap,
  },
  bedrock: {
    friendlyName: 'AI Assistant (Bedrock)',
    plainHint: 'Answers questions safely',
    defaultSlug: 'my-ai-helper',
    icon: Cpu,
  },
  knowledgebase: {
    friendlyName: 'Docs Search (AI RAG)',
    plainHint: 'AI reads uploaded PDFs & guides',
    defaultSlug: 'my-help-docs',
    icon: BookOpen,
  },
  cognito: {
    friendlyName: 'User Sign-In (Cognito)',
    plainHint: 'Passwords and Google login',
    defaultSlug: 'my-user-login',
    icon: KeyRound,
  },
  dynamodb: {
    friendlyName: 'Fast Table (DynamoDB)',
    plainHint: 'Chats, bookings, and quick lists',
    defaultSlug: 'my-quick-list',
    icon: Table2,
  },
};

const REGION_FRIENDLY: Record<AwsRegion, string> = {
  'us-east-1': 'US East (Virginia)',
  'us-west-2': 'US West (Oregon)',
  'eu-central-1': 'Europe (Frankfurt)',
  'ap-south-1': 'Asia (Mumbai)',
};

const TEST_JOURNEYS: { id: RequestScenario; label: string }[] = [
  { id: 'checkout', label: 'Checkout' },
  { id: 'upload', label: 'File Upload' },
  { id: 'ask-ai', label: 'Ask AI' },
  { id: 'health', label: 'Health' },
];

export function GuidedModeWorkspace({
  studio,
  activeStep,
  onStepChange,
  onSwitchToVisual,
  isDark,
  onToggleTheme,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  monthlySpend,
  securityStats,
  onLoadTemplate,
  onQuickAddPart,
  onToggleSleep,
  onRedeploy,
  onDeleteBlock,
  onUploadFiles,
  onDeleteFile,
  onShareFile,
  onToggleCors,
  onUpdateBlock,
  onSyncKnowledgeBase,
  onConnectBlocks,
  onDisconnectWire,
  onAutoFixSecurity,
  traceScenario,
  traceRunning,
  traceHops,
  traceHint,
  onRunTrace,
  onFixTraceHop,
  onRegionChange,
  onBudgetChange,
  onAutoSleepPolicyChange,
  firebaseUser,
  authBusy,
  cloudSyncState,
  onGoogleSignIn,
  onSignOut,
  onSwitchAccountProfile,
  serverStatus,
  serverCosts,
  cloudConnections,
  syncingAws,
  onSyncAws,
  onOpenAwsConnect,
  onOpenCliDrawer,
  onOpenPricingDrawer,
  onRequestSecurityConfirm,
  showTechDetails,
  onToggleTechDetails,
  onDeployAppBox,
  deployingBlockId,
  onOpenLegal,
  rightOffsetClass,
}: GuidedModeWorkspaceProps) {
  const [templateCategory, setTemplateCategory] = useState<'all' | TemplateCategory>('all');
  const [templateSearch, setTemplateSearch] = useState('');
  const [expandedPartId, setExpandedPartId] = useState<string | null>(null);
  const [showManualConnections, setShowManualConnections] = useState(false);
  const [showAdvancedLaunch, setShowAdvancedLaunch] = useState(false);
  const [connectFromId, setConnectFromId] = useState('');
  const [connectToId, setConnectToId] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [githubDrafts, setGithubDrafts] = useState<Record<string, string>>({});
  const [detectingBlockId, setDetectingBlockId] = useState<string | null>(null);
  const [detectFeedback, setDetectFeedback] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const handleDetectGitHub = async (block: CanvasBlock) => {
    const cfg = getEffectiveDockerConfig(block);
    const urlToCheck = (githubDrafts[block.id] ?? cfg.githubUrl ?? '').trim();
    if (!urlToCheck) {
      setDetectFeedback((prev) => ({
        ...prev,
        [block.id]: { ok: false, message: 'Paste a public GitHub link first.' },
      }));
      return;
    }
    setDetectingBlockId(block.id);
    setDetectFeedback((prev) => {
      const next = { ...prev };
      delete next[block.id];
      return next;
    });
    const res = await inspectGitHubRepo(urlToCheck);
    setDetectingBlockId(null);
    if (!res.ok) {
      setDetectFeedback((prev) => ({
        ...prev,
        [block.id]: { ok: false, message: res.error || 'Could not inspect this repository.' },
      }));
      return;
    }
    const nextCfg = {
      ...cfg,
      blueprint: 'github' as DockerBlueprint,
      githubUrl: res.normalizedUrl || urlToCheck,
      runtime: (res.runtime ?? cfg.runtime) as DockerRuntime,
      port: res.port ?? cfg.port,
      detectedStack: res.detectedStack || 'Detected App',
    };
    onUpdateBlock(
      block.id,
      {
        repo: nextCfg.githubUrl,
        subtitle: `${nextCfg.detectedStack} · App Box`,
        dockerConfig: nextCfg,
      },
      `Detected ${nextCfg.detectedStack} from GitHub for ${block.name}.`
    );
    setDetectFeedback((prev) => ({
      ...prev,
      [block.id]: {
        ok: true,
        message: `Detected ${nextCfg.detectedStack} (ready to pack & launch).`,
      },
    }));
  };

  const handleCopyAddress = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      setCopiedId(null);
    }
  };

  const smartSuggestions = useMemo(() => {
    const list: { source: CanvasBlock; target: CanvasBlock; label: string }[] = [];
    const isWired = (a: string, b: string) =>
      studio.wires.some(
        (w) =>
          (w.sourceId === a && w.targetId === b) || (w.sourceId === b && w.targetId === a)
      );
    const pairs: [BlockKind, BlockKind, string][] = [
      ['container', 'database', 'Save records from App Box'],
      ['container', 'storage', 'Save uploads from App Box'],
      ['container', 'bedrock', 'Let App Box ask AI assistant'],
      ['container', 'cognito', 'Add user sign-in to App Box'],
      ['website', 'api', 'Connect website to app brain'],
      ['website', 'cognito', 'Enable visitor sign-in'],
      ['api', 'database', 'Save records from app brain'],
      ['api', 'storage', 'Save uploads from app brain'],
      ['api', 'bedrock', 'Let app brain ask AI assistant'],
      ['knowledgebase', 'storage', 'Let AI read uploaded help docs'],
    ];
    for (const [srcKind, tgtKind, label] of pairs) {
      for (const s of studio.blocks.filter((b) => b.kind === srcKind)) {
        for (const t of studio.blocks.filter((b) => b.kind === tgtKind)) {
          if (s.id !== t.id && !isWired(s.id, t.id)) {
            list.push({ source: s, target: t, label });
          }
        }
      }
      if (list.length >= 3) break;
    }
    return list.slice(0, 3);
  }, [studio.blocks, studio.wires]);

  const currentStepIndex = STEPS.findIndex((s) => s.id === activeStep);
  const currentStepMeta = STEPS[currentStepIndex] ?? STEPS[0];
  const isProOrTeam = studio.planTier === 'pro' || studio.planTier === 'team';
  const overBudget = monthlySpend > studio.monthlyBudgetCap;

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    return TEMPLATE_CATALOG.filter((t) => {
      if (t.id === 'blank') return false;
      const catMatch = templateCategory === 'all' || t.category === templateCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        t.audience.toLowerCase().includes(q)
      );
    });
  }, [templateCategory, templateSearch]);

  const safetyIssues = useMemo(() => {
    const list: {
      block: CanvasBlock;
      headline: string;
      explanation: string;
      actionLabel: string;
      onFix: () => void;
    }[] = [];

    studio.blocks.forEach((b) => {
      const sec = getBlockSecurityInfo(b);
      if (sec.riskLevel !== 'warn') return;
      if (b.status === 'Live' && b.idleDays && b.idleDays >= 7) {
        list.push({
          block: b,
          headline: `${b.name} has been unused for ${b.idleDays} days`,
          explanation: `Pausing it brings its cost to $0/mo and saves $${b.monthlyEstimate.toFixed(2)}/mo.`,
          actionLabel: 'Pause Now',
          onFix: () => onToggleSleep(b.id),
        });
      } else if (b.kind === 'storage' && (!b.corsEnabled || b.publicAccess)) {
        list.push({
          block: b,
          headline: `${b.name} needs safe upload protection`,
          explanation: b.publicAccess
            ? 'Files are currently public. Locking them to private keeps customer data safe.'
            : 'Website uploads are blocked. Enabling safe uploads lets visitors upload smoothly.',
          actionLabel: 'Secure Automatically',
          onFix: () =>
            onUpdateBlock(
              b.id,
              { corsEnabled: true, publicAccess: false },
              `Locked ${b.name} to private and enabled safe uploads.`
            ),
        });
      } else if (b.kind === 'bedrock' && !b.guardrailsEnabled) {
        list.push({
          block: b,
          headline: `${b.name} privacy & safety filter is off`,
          explanation: 'Turn on the filter to protect personal details and block unsafe prompts.',
          actionLabel: 'Turn On Filter',
          onFix: () =>
            onUpdateBlock(
              b.id,
              { guardrailsEnabled: true },
              `Turned on safety filter for ${b.name}.`
            ),
        });
      }
    });

    return list;
  }, [studio.blocks, onToggleSleep, onUpdateBlock]);

  const handleInstantAdd = (kind: BlockKind) => {
    const plain = PLAIN_KIND_INFO[kind];
    const count = studio.blocks.filter((b) => b.kind === kind).length + 1;
    const name = count === 1 ? plain.defaultSlug : `${plain.defaultSlug}-${count}`;
    onQuickAddPart({ kind, name });
  };

  const requestRemoveBlock = (block: CanvasBlock) => {
    const isCritical =
      block.kind === 'database' ||
      block.kind === 'storage' ||
      block.kind === 'cognito' ||
      block.kind === 'dynamodb';
    onRequestSecurityConfirm({
      title: `Remove ${block.name}?`,
      description: isCritical
        ? `This part stores customer data or sign-ins (${PLAIN_KIND_INFO[block.kind].friendlyName}). Confirm manually before removing.`
        : `Removing ${block.name} stops this service and disconnects its links.`,
      consequences: [
        isCritical
          ? 'Connected parts will immediately lose access to stored data.'
          : 'Any active connections attached to this part will be removed.',
      ],
      confirmLabel: 'Remove Permanently',
      requireTypedText: isCritical ? block.name : undefined,
      tone: 'danger',
      onConfirm: () => onDeleteBlock(block.id),
    });
  };

  const effectiveFromId = connectFromId || studio.blocks[0]?.id || '';
  const availableTargets = studio.blocks.filter(
    (b) =>
      b.id !== effectiveFromId &&
      !studio.wires.some(
        (w) =>
          (w.sourceId === effectiveFromId && w.targetId === b.id) ||
          (w.sourceId === b.id && w.targetId === effectiveFromId)
      )
  );
  const effectiveToId =
    availableTargets.find((b) => b.id === connectToId)?.id || availableTargets[0]?.id || '';

  return (
    <div
      className={`absolute inset-0 flex flex-col bg-[#f7f2e8] transition-[right] duration-200 dark:bg-[#050505] ${rightOffsetClass}`}
    >
      {/* Calm Minimal Top Sub-Bar */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e6decb] bg-[#fbf7ee]/90 px-4 py-2.5 backdrop-blur-md sm:px-6 dark:border-[#221d18] dark:bg-[#0b0a09]/95">
        <div
          role="group"
          aria-label="Workspace mode"
          className="inline-flex items-center gap-0.5 rounded-xl border border-[#e2d7c2] bg-[#f2ece0] p-1 dark:border-[#2a241e] dark:bg-[#151210]"
        >
          <button
            type="button"
            onClick={onSwitchToVisual}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-stone-600 transition-all hover:text-stone-950 whitespace-nowrap dark:text-stone-400 dark:hover:text-orange-300"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Visual Map</span>
          </button>
          <button
            type="button"
            aria-current="page"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#fffdf8] px-3 text-xs font-semibold text-stone-950 shadow-xs ring-1 ring-[#e2d7c2] whitespace-nowrap dark:bg-orange-500 dark:text-black dark:ring-0"
          >
            <ListChecks className="h-3.5 w-3.5" />
            <span>Simple Steps</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleTechDetails}
            aria-pressed={showTechDetails}
            title="Switch between Plain English and technical cloud details"
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              showTechDetails
                ? 'border-orange-500/70 bg-orange-50 text-orange-800 dark:bg-orange-500/18 dark:text-orange-300'
                : 'border-[#e4dac5] bg-[#fffdf8] text-stone-600 hover:border-orange-500/50 hover:text-stone-950 dark:border-[#24201c] dark:bg-[#12100e] dark:text-stone-300 dark:hover:text-orange-400'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {showTechDetails ? 'Tech Details: On' : 'Plain English'}
            </span>
          </button>
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e4dac5] bg-[#fffdf8] text-stone-600 transition-colors hover:border-orange-500/50 hover:text-stone-950 disabled:opacity-35 dark:border-[#24201c] dark:bg-[#12100e] dark:text-stone-300 dark:hover:text-orange-400"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e4dac5] bg-[#fffdf8] text-stone-600 transition-colors hover:border-orange-500/50 hover:text-stone-950 disabled:opacity-35 dark:border-[#24201c] dark:bg-[#12100e] dark:text-stone-300 dark:hover:text-orange-400"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label="Toggle theme"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e4dac5] bg-[#fffdf8] text-orange-600 transition-colors hover:border-orange-500/50 dark:border-[#24201c] dark:bg-[#12100e] dark:text-orange-400"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Mobile 3-Step Strip (<lg) */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[#e6decb] bg-[#fffdf8]/75 px-3 py-2 lg:hidden dark:border-[#221d18] dark:bg-[#0d0c0b]/90">
        {STEPS.map((step) => {
          const active = step.id === activeStep;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onStepChange(step.id)}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-all whitespace-nowrap ${
                active
                  ? 'bg-orange-600 text-white dark:bg-orange-500 dark:text-black'
                  : 'border border-[#e6decb] bg-[#fffdf8] text-stone-600 dark:border-[#24201c] dark:bg-[#13110f] dark:text-stone-400'
              }`}
            >
              <span className="font-mono text-[10px] opacity-80">{step.number}</span>
              <span>{step.shortTitle}</span>
            </button>
          );
        })}
      </div>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Clean 3-Step Rail (Desktop) */}
        <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-[#e6decb] bg-[#fffdf8]/80 p-5 lg:flex dark:border-[#221d18] dark:bg-[#0b0a09]/95">
          <nav aria-label="Simple steps" className="space-y-1.5">
            {STEPS.map((step) => {
              const active = step.id === activeStep;
              const countLabel =
                step.id === 'build'
                  ? `${studio.blocks.length}`
                  : step.id === 'launch' && securityStats.warnCount > 0
                    ? `${securityStats.warnCount}`
                    : null;

              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => onStepChange(step.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-all ${
                    active
                      ? 'border border-orange-500/40 bg-orange-50/90 text-stone-950 dark:border-orange-500/50 dark:bg-orange-500/14 dark:text-orange-100'
                      : 'border border-transparent text-stone-600 hover:bg-[#f2ece0] hover:text-stone-950 dark:text-stone-400 dark:hover:bg-[#151210] dark:hover:text-stone-100'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-semibold ${
                        active
                          ? 'bg-orange-600 text-white dark:bg-orange-500 dark:text-black'
                          : 'bg-[#f2ece0] text-stone-600 dark:bg-[#1a1613] dark:text-stone-400'
                      }`}
                    >
                      {step.number}
                    </span>
                    <span className="truncate text-sm font-medium">{step.shortTitle}</span>
                  </div>
                  {countLabel && (
                    <span
                      className={`shrink-0 font-mono text-[11px] tabular-nums ${
                        step.id === 'launch' && securityStats.warnCount > 0
                          ? 'font-semibold text-orange-700 dark:text-orange-400'
                          : 'text-stone-400 dark:text-stone-500'
                      }`}
                    >
                      {countLabel}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Visual 3-Step Flow Guide */}
          <SimpleStepsFlowSvg activeStep={activeStep} />

          {/* Quiet Cost & Protection Footer */}
          <div className="space-y-2 border-t border-[#e6decb] pt-4 text-xs dark:border-[#221d18]">
            <div className="flex items-center justify-between">
              <span className="text-stone-500 dark:text-stone-400">Monthly spend</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  overBudget
                    ? 'text-orange-700 dark:text-orange-400'
                    : 'text-stone-900 dark:text-stone-100'
                }`}
              >
                ${monthlySpend.toFixed(2)} / ${studio.monthlyBudgetCap}
              </span>
            </div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              {firebaseUser
                ? cloudSyncState === 'syncing'
                  ? 'Saving to cloud...'
                  : 'Cloud backup active'
                : 'Auto-saved locally'}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-stone-500 dark:text-stone-400">
              <a
                href="/docs"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-orange-700 underline-offset-2 hover:underline dark:text-orange-400"
              >
                Docs ↗
              </a>
              <span>·</span>
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="underline-offset-2 hover:text-stone-900 hover:underline dark:hover:text-orange-300"
              >
                Privacy
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="underline-offset-2 hover:text-stone-900 hover:underline dark:hover:text-orange-300"
              >
                Terms
              </button>
            </div>
          </div>
        </aside>

        {/* Centered Step Body */}
        <div className="studio-scroll flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-8 sm:py-8">
            <div className="border-b border-[#e6decb] pb-5 dark:border-[#221d18]">
              <p className="font-mono text-xs font-medium text-orange-700 dark:text-orange-400">
                Step {currentStepMeta.number} of 03
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl dark:text-stone-50">
                {currentStepMeta.title}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600 dark:text-stone-400">
                {currentStepMeta.subtitle}
              </p>
            </div>

            {/* ================= STEP 01: START ================= */}
            {activeStep === 'start' && (
              <div className="mt-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-5 dark:border-[#24201c] dark:bg-[#0e0d0c]">
                  <div>
                    <p className="text-xs text-stone-500 dark:text-stone-400">Current app</p>
                    <p className="mt-0.5 font-display text-base font-semibold text-stone-950 dark:text-stone-100">
                      {studio.blocks.length === 0
                        ? 'Empty workspace'
                        : `${studio.blocks.length} parts · $${monthlySpend.toFixed(2)}/mo`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadTemplate('blank');
                        onStepChange('build');
                      }}
                      className="inline-flex h-9 items-center rounded-xl border border-[#dfd5c0] px-3.5 text-xs font-medium text-stone-700 hover:bg-[#f2ece0] dark:border-[#2e261f] dark:text-stone-300 dark:hover:bg-[#171412]"
                    >
                      Start Blank
                    </button>
                    <button
                      type="button"
                      onClick={() => onStepChange('build')}
                      className="glow-orange-cta inline-flex h-9 items-center gap-1.5 rounded-xl bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                    >
                      <span>Keep Editing</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Search + Category Filter */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#e6decb] bg-[#f2ece0] p-1 dark:border-[#24201c] dark:bg-[#151210]">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'containers', label: 'Docker App Boxes' },
                        { id: 'business', label: 'Business' },
                        { id: 'creators', label: 'Creators' },
                        { id: 'apps', label: 'Apps & AI' },
                      ] as { id: 'all' | TemplateCategory; label: string }[]
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setTemplateCategory(tab.id)}
                        className={`h-8 rounded-lg px-3 text-xs font-medium transition-all whitespace-nowrap ${
                          templateCategory === tab.id
                            ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                            : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-orange-300'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative sm:w-56">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      value={templateSearch}
                      onChange={(e) => setTemplateSearch(e.target.value)}
                      placeholder="Search shop, booking..."
                      className="h-9 w-full rounded-xl border border-[#dfd5c0] bg-[#fffdf8] pr-8 pl-8.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:outline-none dark:border-[#29231d] dark:bg-[#110f0d] dark:text-stone-100"
                    />
                    {templateSearch && (
                      <button
                        type="button"
                        onClick={() => setTemplateSearch('')}
                        aria-label="Clear search"
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* 1-Click Template Cards */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {filteredTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        onLoadTemplate(tpl.id);
                        onStepChange('build');
                      }}
                      className="glow-card-hover group flex flex-col justify-between rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-4.5 text-left transition-all hover:border-orange-500 dark:border-[#24201c] dark:bg-[#0e0d0c] dark:hover:border-orange-500/80"
                    >
                      <div className="w-full">
                        <TemplateMiniDiagram templateId={tpl.id} />
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display text-sm font-semibold text-stone-950 group-hover:text-orange-700 dark:text-stone-100 dark:group-hover:text-orange-300">
                            {tpl.title}
                          </h3>
                          <span className="shrink-0 font-mono text-xs font-semibold text-orange-700 tabular-nums dark:text-orange-400">
                            {tpl.cost.split(' · ')[0]}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                          {tpl.summary}
                        </p>
                      </div>
                      <p className="mt-3 text-[11px] font-medium text-stone-400 group-hover:text-orange-700 dark:text-stone-500 dark:group-hover:text-orange-400">
                        Use this setup →
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ================= STEP 02: YOUR APP (1-CLICK ADD + AUTO-CONNECT) ================= */}
            {activeStep === 'build' && (
              <div className="mt-6 space-y-6">
                {/* 1-Click Instant Add Strip */}
                <section className="rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-5 dark:border-[#24201c] dark:bg-[#0e0d0c]">
                  <p className="text-xs font-semibold text-stone-950 dark:text-stone-100">
                    Add a feature in one click
                  </p>
                  <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                    MyClearCloud names, secures, and connects it automatically.
                  </p>

                  <div className="mt-3.5 flex flex-wrap gap-2">
                    {BLOCK_CATALOG.map((item) => {
                      const plain = PLAIN_KIND_INFO[item.kind];
                      const Icon = plain.icon;
                      return (
                        <button
                          key={item.kind}
                          type="button"
                          onClick={() => handleInstantAdd(item.kind)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#dfd5c0] bg-[#f5efe3]/80 px-3 text-xs font-medium text-stone-800 transition-all hover:border-orange-500 hover:bg-orange-600 hover:text-white whitespace-nowrap dark:border-[#2a241e] dark:bg-[#161311] dark:text-stone-200 dark:hover:border-orange-500 dark:hover:bg-orange-500 dark:hover:text-black"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <Icon className="h-3.5 w-3.5 opacity-80" />
                          <span>{plain.friendlyName}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Active App Parts */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-stone-950 dark:text-stone-100">
                      Your app parts ({studio.blocks.length})
                    </h2>
                    <span className="text-xs text-stone-500 tabular-nums dark:text-stone-400">
                      {studio.wires.length} automatic connections
                    </span>
                  </div>

                  {studio.blocks.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#dfd5c0] bg-[#fffdf8]/60 p-8 text-center text-sm text-stone-500 dark:border-[#2a241e] dark:bg-[#0e0d0c] dark:text-stone-400">
                      Click any button above to add your first part.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {studio.blocks.map((block) => {
                        const plain = PLAIN_KIND_INFO[block.kind];
                        const Icon = plain.icon;
                        const isExpanded = expandedPartId === block.id;
                        const isSleeping = block.status === 'Sleeping';

                        return (
                          <div
                            key={block.id}
                            className="rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-4 dark:border-[#24201c] dark:bg-[#0e0d0c]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-3">
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#e4dac5] bg-[#f5efe3] text-orange-600 dark:border-[#2b241e] dark:bg-[#171310] dark:text-orange-400">
                                  <Icon className="h-4.5 w-4.5" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-stone-950 dark:text-stone-100">
                                    {block.name}
                                  </p>
                                  <p className="truncate text-xs text-stone-500 tabular-nums dark:text-stone-400">
                                    {showTechDetails ? block.awsBacking : plain.friendlyName} ·{' '}
                                    {isSleeping ? 'Paused ($0/mo)' : `$${block.monthlyEstimate.toFixed(2)}/mo`}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5">
                                {block.kind !== 'storage' && (
                                  <button
                                    type="button"
                                    onClick={() => onToggleSleep(block.id)}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#dfd5c0] bg-[#f5efe3] px-2.5 text-xs font-medium text-stone-800 hover:border-orange-500/60 dark:border-[#2c251e] dark:bg-[#161311] dark:text-stone-200"
                                  >
                                    <Power className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                                    <span>{isSleeping ? 'Wake' : 'Pause'}</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedPartId(isExpanded ? null : block.id)
                                  }
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#dfd5c0] px-2.5 text-xs font-medium text-stone-700 hover:bg-[#f2ece0] dark:border-[#2c251e] dark:text-stone-300 dark:hover:bg-[#171412]"
                                >
                                  <span>
                                    {block.kind === 'storage'
                                      ? `Files (${block.files?.length ?? 0})`
                                      : block.kind === 'container'
                                        ? 'Docker Box'
                                        : 'Details'}
                                  </span>
                                  {isExpanded ? (
                                    <ChevronUp className="h-3.5 w-3.5" />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => requestRemoveBlock(block)}
                                  aria-label={`Remove ${block.name}`}
                                  title="Remove (manual confirmation)"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Expanded Part Options & Full Safety Controls */}
                            {isExpanded && (
                              <div className="mt-4 space-y-3 border-t border-[#ede5d6] pt-3.5 dark:border-[#201c18]">
                                {/* Live Address + Copy + Redeploy */}
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f5efe3]/80 px-3 py-2 text-xs dark:bg-[#141210]">
                                  <span className="min-w-0 truncate font-mono text-[11px] text-stone-700 dark:text-stone-300">
                                    {block.endpoint}
                                  </span>
                                  <div className="flex shrink-0 items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleCopyAddress(block.id, block.endpoint)}
                                      className="inline-flex items-center gap-1 font-medium text-orange-700 hover:underline dark:text-orange-400"
                                    >
                                      {copiedId === block.id ? (
                                        <Check className="h-3 w-3 text-emerald-600" />
                                      ) : (
                                        <Copy className="h-3 w-3" />
                                      )}
                                      <span>{copiedId === block.id ? 'Copied' : 'Copy'}</span>
                                    </button>
                                    {(block.kind === 'website' ||
                                      block.kind === 'api' ||
                                      block.kind === 'function') && (
                                      <button
                                        type="button"
                                        onClick={() => onRedeploy(block.id)}
                                        className="inline-flex items-center gap-1 font-medium text-stone-700 hover:text-orange-700 dark:text-stone-300 dark:hover:text-orange-400"
                                      >
                                        <RefreshCw className="h-3 w-3" />
                                        <span>Update</span>
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {block.kind === 'container' && (() => {
                                  const cfg = getEffectiveDockerConfig(block);
                                  const draftUrl = githubDrafts[block.id] ?? cfg.githubUrl ?? '';
                                  const feedback = detectFeedback[block.id];
                                  const isDeploying = deployingBlockId === block.id;

                                  return (
                                    <div className="space-y-4">
                                      {/* App Blueprint Picker */}
                                      <div className="space-y-1.5">
                                        <p className="text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                                          What is inside this Docker App Box?
                                        </p>
                                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                          {DOCKER_BLUEPRINT_OPTIONS.map((bp) => {
                                            const active = cfg.blueprint === bp.id;
                                            return (
                                              <button
                                                key={bp.id}
                                                type="button"
                                                onClick={() =>
                                                  onUpdateBlock(
                                                    block.id,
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
                                                    `Set ${block.name} blueprint to ${bp.label}.`
                                                  )
                                                }
                                                className={`rounded-xl border p-2.5 text-left transition-all ${
                                                  active
                                                    ? 'border-orange-500 bg-orange-50/90 text-stone-950 dark:bg-orange-500/15 dark:text-orange-100'
                                                    : 'border-[#dfd5c0] bg-[#fbf7ee] text-stone-700 hover:border-orange-500/50 dark:border-[#2a241e] dark:bg-[#141210] dark:text-stone-300'
                                                }`}
                                              >
                                                <p className="text-xs font-semibold">{bp.label}</p>
                                                <p className="mt-0.5 text-[11px] leading-snug text-stone-500 dark:text-stone-400">
                                                  {showTechDetails ? bp.techLabel : bp.plainDescription}
                                                </p>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>

                                      {/* Power Size Picker (Zero Sliders) */}
                                      <div className="space-y-1.5">
                                        <p className="text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                                          Power &amp; speed size
                                        </p>
                                        <div className="grid grid-cols-3 gap-2">
                                          {DOCKER_SIZE_OPTIONS.map((size) => {
                                            const active = cfg.sizeTier === size.id;
                                            return (
                                              <button
                                                key={size.id}
                                                type="button"
                                                onClick={() =>
                                                  onUpdateBlock(
                                                    block.id,
                                                    {
                                                      monthlyEstimate: size.monthlyEstimate,
                                                      dockerConfig: {
                                                        ...cfg,
                                                        sizeTier: size.id as DockerSizeTier,
                                                      },
                                                    },
                                                    `Set ${block.name} power to ${size.label} ($${size.monthlyEstimate}/mo).`
                                                  )
                                                }
                                                className={`rounded-xl border p-2.5 text-left transition-all ${
                                                  active
                                                    ? 'border-orange-500 bg-orange-600 text-white dark:bg-orange-500 dark:text-black'
                                                    : 'border-[#dfd5c0] bg-[#fbf7ee] text-stone-800 hover:border-orange-500/50 dark:border-[#2a241e] dark:bg-[#141210] dark:text-stone-200'
                                                }`}
                                              >
                                                <div className="flex items-baseline justify-between gap-1">
                                                  <span className="text-xs font-semibold">
                                                    {size.label}
                                                  </span>
                                                  <span className="font-mono text-[11px] font-semibold tabular-nums">
                                                    ${size.monthlyEstimate}/mo
                                                  </span>
                                                </div>
                                                <p
                                                  className={`mt-0.5 text-[10px] leading-snug ${
                                                    active
                                                      ? 'opacity-90'
                                                      : 'text-stone-500 dark:text-stone-400'
                                                  }`}
                                                >
                                                  {showTechDetails ? size.techSpec : size.plainNote}
                                                </p>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>

                                      {/* Optional GitHub Link Auto-Detect */}
                                      <div className="space-y-2 rounded-xl border border-[#e6decb] bg-[#fbf7ee] p-3 dark:border-[#24201c] dark:bg-[#13110f]">
                                        <div className="flex items-center justify-between gap-2">
                                          <label
                                            htmlFor={`guided-gh-${block.id}`}
                                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-800 dark:text-stone-200"
                                          >
                                            <GitBranch className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                                            <span>Optional GitHub project link</span>
                                          </label>
                                          {cfg.detectedStack && (
                                            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                              {cfg.detectedStack}
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                          <input
                                            id={`guided-gh-${block.id}`}
                                            type="text"
                                            value={draftUrl}
                                            onChange={(e) =>
                                              setGithubDrafts((prev) => ({
                                                ...prev,
                                                [block.id]: e.target.value,
                                              }))
                                            }
                                            placeholder="https://github.com/owner/project"
                                            className="h-9 min-w-[12rem] flex-1 rounded-xl border border-[#dfd5c0] bg-[#fffdf8] px-3 text-xs text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:outline-none dark:border-[#2e261f] dark:bg-[#0e0d0c] dark:text-stone-100"
                                          />
                                          <button
                                            type="button"
                                            disabled={detectingBlockId === block.id}
                                            onClick={() => void handleDetectGitHub(block)}
                                            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-orange-500/50 bg-orange-50 px-3 text-xs font-semibold text-orange-800 hover:bg-orange-100 disabled:opacity-50 dark:bg-orange-500/15 dark:text-orange-300"
                                          >
                                            <RefreshCw
                                              className={`h-3.5 w-3.5 ${
                                                detectingBlockId === block.id ? 'animate-spin' : ''
                                              }`}
                                            />
                                            <span>
                                              {detectingBlockId === block.id
                                                ? 'Detecting...'
                                                : 'Detect App Setup'}
                                            </span>
                                          </button>
                                        </div>
                                        {feedback && (
                                          <p
                                            className={`text-[11px] ${
                                              feedback.ok
                                                ? 'text-emerald-700 dark:text-emerald-400'
                                                : 'text-orange-700 dark:text-orange-400'
                                            }`}
                                          >
                                            {feedback.message}
                                          </p>
                                        )}
                                        {/* Fallback Manual Runtime Buttons */}
                                        <div className="flex flex-wrap gap-1.5 pt-1">
                                          {DOCKER_RUNTIME_OPTIONS.map((rt) => {
                                            const active = cfg.runtime === rt.id;
                                            return (
                                              <button
                                                key={rt.id}
                                                type="button"
                                                onClick={() =>
                                                  onUpdateBlock(
                                                    block.id,
                                                    {
                                                      dockerConfig: {
                                                        ...cfg,
                                                        runtime: rt.id,
                                                        port: rt.defaultPort,
                                                      },
                                                    },
                                                    `Switched ${block.name} runtime to ${rt.plainLabel}.`
                                                  )
                                                }
                                                className={`h-7 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
                                                  active
                                                    ? 'border-orange-500 bg-orange-600 text-white dark:bg-orange-500 dark:text-black'
                                                    : 'border-[#dfd5c0] bg-[#fffdf8] text-stone-600 hover:border-orange-500/40 dark:border-[#2a241e] dark:bg-[#0e0d0c] dark:text-stone-400'
                                                }`}
                                              >
                                                {showTechDetails ? rt.techLabel : rt.plainLabel}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>

                                      {/* Access + Auto-Pause + Live Launch / Download */}
                                      <div className="flex flex-wrap items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (cfg.exposePublicUrl) {
                                              onUpdateBlock(
                                                block.id,
                                                {
                                                  dockerConfig: { ...cfg, exposePublicUrl: false },
                                                },
                                                `Set ${block.name} to Private Internal Box.`
                                              );
                                              return;
                                            }
                                            if (cfg.blueprint === 'worker') {
                                              onRequestSecurityConfirm({
                                                title: `Give ${block.name} a public web link?`,
                                                description:
                                                  'Background automations usually stay private so only your own app can reach them.',
                                                consequences: [
                                                  'Anyone on the internet will be able to reach this App Box address.',
                                                ],
                                                confirmLabel: 'Make Public (Manual)',
                                                tone: 'security',
                                                onConfirm: () =>
                                                  onUpdateBlock(
                                                    block.id,
                                                    {
                                                      dockerConfig: { ...cfg, exposePublicUrl: true },
                                                    },
                                                    `Enabled public web link on ${block.name}.`
                                                  ),
                                              });
                                              return;
                                            }
                                            onUpdateBlock(
                                              block.id,
                                              {
                                                dockerConfig: { ...cfg, exposePublicUrl: true },
                                              },
                                              `Enabled public web link on ${block.name}.`
                                            );
                                          }}
                                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#dfd5c0] px-2.5 text-xs font-medium text-stone-700 hover:border-orange-500/50 dark:border-[#2c251e] dark:text-stone-300"
                                        >
                                          <Globe className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                                          <span>
                                            {cfg.exposePublicUrl
                                              ? 'Public Web Link: On'
                                              : 'Private Internal Box'}
                                          </span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() =>
                                            onUpdateBlock(
                                              block.id,
                                              {
                                                dockerConfig: {
                                                  ...cfg,
                                                  autoPause: !cfg.autoPause,
                                                },
                                              },
                                              `${!cfg.autoPause ? 'Enabled' : 'Disabled'} auto-pause for ${block.name}.`
                                            )
                                          }
                                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#dfd5c0] px-2.5 text-xs font-medium text-stone-700 hover:border-orange-500/50 dark:border-[#2c251e] dark:text-stone-300"
                                        >
                                          <Power className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                                          <span>
                                            Auto-Pause: {cfg.autoPause ? 'On' : 'Off'}
                                          </span>
                                        </button>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2 pt-1">
                                        <button
                                          type="button"
                                          disabled={isDeploying}
                                          onClick={() => void onDeployAppBox(block.id)}
                                          className="glow-orange-cta inline-flex h-9 items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-500 disabled:opacity-55 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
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
                                          onClick={onOpenCliDrawer}
                                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#dfd5c0] bg-[#f5efe3] px-3.5 text-xs font-semibold text-stone-800 hover:border-orange-500/60 dark:border-[#2c251e] dark:bg-[#161311] dark:text-stone-200"
                                        >
                                          <Download className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                                          <span>Download App Pack</span>
                                        </button>
                                      </div>

                                      {showTechDetails && (
                                        <div className="space-y-1.5 rounded-xl border border-[#e6decb] bg-[#fbf7ee] p-3 dark:border-[#24201c] dark:bg-[#110f0d]">
                                          <div className="flex items-center justify-between text-[11px] font-mono text-stone-500 dark:text-stone-400">
                                            <span>
                                              Dockerfile · Port {cfg.port} · {block.awsBacking}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleCopyAddress(
                                                  `df-${block.id}`,
                                                  generateDockerfile(block)
                                                )
                                              }
                                              className="font-sans font-semibold text-orange-700 hover:underline dark:text-orange-400"
                                            >
                                              {copiedId === `df-${block.id}` ? 'Copied' : 'Copy'}
                                            </button>
                                          </div>
                                          <pre className="max-h-40 overflow-auto rounded-lg bg-[#f2ece0] p-2.5 font-mono text-[10px] leading-relaxed text-stone-800 dark:bg-[#080706] dark:text-stone-300">
                                            {generateDockerfile(block)}
                                          </pre>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })()}

                                {block.kind === 'storage' && (
                                  <div className="space-y-2.5">
                                    <input
                                      ref={(el) => {
                                        fileInputRefs.current[block.id] = el;
                                      }}
                                      type="file"
                                      multiple
                                      className="hidden"
                                      onChange={(e) => {
                                        const list = Array.from(e.target.files ?? []);
                                        if (list.length > 0) onUploadFiles(block.id, list);
                                        e.target.value = '';
                                      }}
                                    />
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => fileInputRefs.current[block.id]?.click()}
                                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-orange-600 px-3 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black"
                                      >
                                        <Upload className="h-3.5 w-3.5" />
                                        <span>Upload Files</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (!block.corsEnabled) {
                                            onToggleCors(block.id);
                                            return;
                                          }
                                            onRequestSecurityConfirm({
                                              title: `Disable browser uploads on ${block.name}?`,
                                              description: showTechDetails
                                                ? 'Turning off CORS stops visitors from uploading photos or files from your website.'
                                                : 'Turning off website uploads stops visitors from sending photos or files from your website.',
                                              consequences: [
                                                'Website uploads to this folder will fail with a security block.',
                                              ],
                                            confirmLabel: 'Disable Manually',
                                            tone: 'security',
                                            onConfirm: () => onToggleCors(block.id),
                                          });
                                        }}
                                        className="inline-flex h-8 items-center rounded-lg border border-[#dfd5c0] px-2.5 text-xs font-medium text-stone-700 hover:border-orange-500/50 dark:border-[#2c251e] dark:text-stone-300"
                                      >
                                        Browser Uploads: {block.corsEnabled ? 'On' : 'Off'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (block.publicAccess) {
                                            onUpdateBlock(
                                              block.id,
                                              { publicAccess: false },
                                              `Locked ${block.name} to private.`
                                            );
                                            return;
                                          }
                                          onRequestSecurityConfirm({
                                            title: `Make ${block.name} publicly readable?`,
                                            description:
                                              'Exposing this folder allows anyone on the internet to download its files.',
                                            consequences: [
                                              'Private customer files will become publicly accessible.',
                                            ],
                                            confirmLabel: 'Expose Publicly (Manual)',
                                            requireTypedText: 'PUBLIC',
                                            tone: 'danger',
                                            onConfirm: () =>
                                              onUpdateBlock(
                                                block.id,
                                                { publicAccess: true },
                                                `Manually enabled public access on ${block.name}.`
                                              ),
                                          });
                                        }}
                                        className="inline-flex h-8 items-center rounded-lg border border-[#dfd5c0] px-2.5 text-xs font-medium text-stone-700 hover:border-orange-500/50 dark:border-[#2c251e] dark:text-stone-300"
                                      >
                                        Access: {block.publicAccess ? 'Public' : 'Private Lock'}
                                      </button>
                                    </div>
                                    {(block.files ?? []).length > 0 && (
                                      <ul className="divide-y divide-[#ede5d6] rounded-xl border border-[#e6decb] px-3 dark:divide-[#201c18] dark:border-[#24201c]">
                                        {(block.files ?? []).map((f) => (
                                          <li
                                            key={f.id}
                                            className="flex items-center justify-between gap-2 py-2 text-xs"
                                          >
                                            <span className="flex min-w-0 items-center gap-2 truncate font-mono text-stone-800 dark:text-stone-200">
                                              <FileText className="h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
                                              <span className="truncate">{f.name}</span>
                                              <span className="text-[10px] text-stone-400">
                                                {formatBytes(f.sizeBytes)}
                                              </span>
                                            </span>
                                            <div className="flex items-center gap-1">
                                              <button
                                                type="button"
                                                onClick={() => onShareFile(block.id, f.name)}
                                                aria-label={`Share ${f.name}`}
                                                className="p-1 text-stone-400 hover:text-orange-600"
                                              >
                                                <Share2 className="h-3.5 w-3.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  onRequestSecurityConfirm({
                                                    title: `Delete ${f.name}?`,
                                                    description: `This permanently deletes ${f.name} from ${block.name}.`,
                                                    consequences: [
                                                      'Shared links pointing to this file will stop working.',
                                                    ],
                                                    confirmLabel: 'Delete File',
                                                    tone: 'danger',
                                                    onConfirm: () => onDeleteFile(block.id, f.id),
                                                  })
                                                }
                                                aria-label={`Delete ${f.name}`}
                                                className="p-1 text-stone-400 hover:text-red-600"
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

                                {block.kind === 'bedrock' && (
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <select
                                      aria-label="Choose AI model"
                                      value={block.aiModel ?? BEDROCK_MODELS[0].id}
                                      onChange={(e) => {
                                        const chosen =
                                          BEDROCK_MODELS.find((m) => m.id === e.target.value) ??
                                          BEDROCK_MODELS[0];
                                        onUpdateBlock(
                                          block.id,
                                          { aiModel: chosen.id, version: chosen.label },
                                          `Switched AI model to ${chosen.label}.`
                                        );
                                      }}
                                      className="h-9 rounded-xl border border-[#dfd5c0] bg-[#f5efe3] px-3 text-xs text-stone-900 dark:border-[#2c251e] dark:bg-[#161311] dark:text-stone-100"
                                    >
                                      {BEDROCK_MODELS.map((m) => (
                                        <option key={m.id} value={m.id}>
                                          {m.label}
                                        </option>
                                      ))}
                                    </select>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (!block.guardrailsEnabled) {
                                          onUpdateBlock(
                                            block.id,
                                            { guardrailsEnabled: true },
                                            'Enabled AI safety filter.'
                                          );
                                          return;
                                        }
                                        onRequestSecurityConfirm({
                                          title: `Turn off AI safety filters on ${block.name}?`,
                                          description:
                                            'Turning off privacy guardrails disables automatic personal data protection.',
                                          consequences: [
                                            'Sensitive prompts and PII will no longer be filtered.',
                                          ],
                                          confirmLabel: 'Turn Off Manually',
                                          requireTypedText: 'DISABLE',
                                          tone: 'security',
                                          onConfirm: () =>
                                            onUpdateBlock(
                                              block.id,
                                              { guardrailsEnabled: false },
                                              'Manually disabled AI safety guardrails.'
                                            ),
                                        });
                                      }}
                                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#dfd5c0] px-3 text-xs font-medium text-stone-800 hover:border-orange-500/50 dark:border-[#2c251e] dark:text-stone-200"
                                    >
                                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                      <span>
                                        Safety Filter: {block.guardrailsEnabled ? 'On' : 'Off'}
                                      </span>
                                    </button>
                                  </div>
                                )}

                                {block.kind === 'knowledgebase' && (
                                  <button
                                    type="button"
                                    onClick={() => onSyncKnowledgeBase(block.id)}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black"
                                  >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    <span>Sync Uploaded Docs ({block.indexedDocs ?? 0})</span>
                                  </button>
                                )}

                                {block.kind === 'cognito' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next =
                                        block.authProvider === 'Email + Google OAuth'
                                          ? 'Email + Magic Link'
                                          : 'Email + Google OAuth';
                                      onUpdateBlock(
                                        block.id,
                                        { authProvider: next, subtitle: `${next} JWT` },
                                        `Updated sign-in to ${next}.`
                                      );
                                    }}
                                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#dfd5c0] px-3 text-xs font-medium text-stone-800 hover:border-orange-500/50 dark:border-[#2c251e] dark:text-stone-200"
                                  >
                                    <span>
                                      Login: {block.authProvider ?? 'Email + Google OAuth'} (Switch)
                                    </span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Collapsible Manual Connection Editor (Hidden by Default) */}
                {studio.blocks.length >= 2 && (
                  <div className="border-t border-[#e6decb] pt-4 dark:border-[#221d18]">
                    <button
                      type="button"
                      onClick={() => setShowManualConnections((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-orange-300"
                    >
                      {showManualConnections ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      <span>Edit connections manually ({studio.wires.length} active)</span>
                    </button>

                    {showManualConnections && (
                      <div className="mt-3 space-y-3 rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-4 dark:border-[#24201c] dark:bg-[#0e0d0c]">
                        {smartSuggestions.length > 0 && (
                          <div className="flex flex-wrap gap-2 border-b border-[#ede5d6] pb-3 dark:border-[#201c18]">
                            {smartSuggestions.map((s) => (
                              <button
                                key={`${s.source.id}-${s.target.id}`}
                                type="button"
                                onClick={() => onConnectBlocks(s.source.id, s.target.id)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-orange-500/40 bg-orange-50/70 px-2.5 text-xs font-medium text-orange-800 hover:bg-orange-100 dark:bg-orange-500/12 dark:text-orange-300"
                              >
                                <Link2 className="h-3 w-3" />
                                <span>
                                  {s.source.name} → {s.target.name}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label="From part"
                            value={effectiveFromId}
                            onChange={(e) => setConnectFromId(e.target.value)}
                            className="h-9 flex-1 rounded-xl border border-[#dfd5c0] bg-[#f5efe3] px-2.5 text-xs text-stone-900 dark:border-[#2c251e] dark:bg-[#161311] dark:text-stone-100"
                          >
                            {studio.blocks.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                          <ArrowRight className="h-3.5 w-3.5 text-stone-400" />
                          <select
                            aria-label="To part"
                            value={effectiveToId}
                            disabled={availableTargets.length === 0}
                            onChange={(e) => setConnectToId(e.target.value)}
                            className="h-9 flex-1 rounded-xl border border-[#dfd5c0] bg-[#f5efe3] px-2.5 text-xs text-stone-900 disabled:opacity-40 dark:border-[#2c251e] dark:bg-[#161311] dark:text-stone-100"
                          >
                            {availableTargets.length === 0 ? (
                              <option value="">All connected</option>
                            ) : (
                              availableTargets.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.name}
                                </option>
                              ))
                            )}
                          </select>
                          <button
                            type="button"
                            disabled={!effectiveFromId || !effectiveToId}
                            onClick={() => onConnectBlocks(effectiveFromId, effectiveToId)}
                            className="inline-flex h-9 items-center gap-1 rounded-xl bg-orange-600 px-3 text-xs font-semibold text-white disabled:opacity-40 dark:bg-orange-500 dark:text-black"
                          >
                            <Link2 className="h-3.5 w-3.5" />
                            <span>Connect</span>
                          </button>
                        </div>

                        {studio.wires.length > 0 && (
                          <ul className="divide-y divide-[#ede5d6] border-t border-[#ede5d6] pt-2 dark:divide-[#201c18] dark:border-[#201c18]">
                            {studio.wires.map((w) => {
                              const src = studio.blocks.find((b) => b.id === w.sourceId);
                              const tgt = studio.blocks.find((b) => b.id === w.targetId);
                              if (!src || !tgt) return null;
                              return (
                                <li
                                  key={w.id}
                                  className="flex items-center justify-between gap-2 py-2 text-xs"
                                >
                                  <span className="text-stone-800 dark:text-stone-200">
                                    <strong>{src.name}</strong> → <strong>{tgt.name}</strong>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onRequestSecurityConfirm({
                                        title: `Disconnect ${src.name} from ${tgt.name}?`,
                                        description:
                                          'Removing this connection revokes automatic access permissions between these two parts.',
                                        consequences: [
                                          `${src.name} will no longer be able to reach ${tgt.name}.`,
                                        ],
                                        confirmLabel: 'Disconnect Manually',
                                        tone: 'danger',
                                        onConfirm: () => onDisconnectWire(w.id),
                                      })
                                    }
                                    className="inline-flex items-center gap-1 text-stone-400 hover:text-red-600 dark:hover:text-red-400"
                                  >
                                    <Unlink className="h-3.5 w-3.5" />
                                    <span>Disconnect</span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ================= STEP 03: CHECK & GO LIVE ================= */}
            {activeStep === 'launch' && (
              <div className="mt-6 space-y-5">
                {/* Automatic Safety & Health Check */}
                <section className="rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-5 dark:border-[#24201c] dark:bg-[#0e0d0c]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {safetyIssues.length > 0 ? (
                        <ShieldAlert className="h-5 w-5 text-orange-600 dark:text-orange-400" />
                      ) : (
                        <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                      )}
                      <div>
                        <h2 className="text-sm font-semibold text-stone-950 dark:text-stone-100">
                          {safetyIssues.length > 0
                            ? `${safetyIssues.length} item${safetyIssues.length === 1 ? '' : 's'} can be tightened automatically`
                            : 'All automatic safety checks passed'}
                        </h2>
                        <p className="text-xs text-stone-500 tabular-nums dark:text-stone-400">
                          {securityStats.publicCount} public · {securityStats.privateCount} private &amp; locked
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {safetyIssues.length > 0 && (
                        <button
                          type="button"
                          onClick={onAutoFixSecurity}
                          className="glow-orange-cta inline-flex h-9 items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black"
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                          <span>Fix Automatically</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={traceRunning}
                        onClick={() => onRunTrace(traceScenario)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#dfd5c0] bg-[#f5efe3] px-3.5 text-xs font-semibold text-stone-900 hover:border-orange-500/60 disabled:opacity-50 dark:border-[#2c251e] dark:bg-[#161311] dark:text-stone-100"
                      >
                        <Play className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                        <span>{traceRunning ? 'Testing...' : 'Test App'}</span>
                      </button>
                    </div>
                  </div>

                  {safetyIssues.length > 0 && (
                    <div className="mt-4 divide-y divide-[#ede5d6] border-t border-[#ede5d6] dark:divide-[#201c18] dark:border-[#201c18]">
                      {safetyIssues.map((issue) => (
                        <div
                          key={issue.block.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-3 last:pb-0"
                        >
                          <div>
                            <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                              {issue.headline}
                            </p>
                            <p className="text-xs text-stone-500 dark:text-stone-400">
                              {issue.explanation}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={issue.onFix}
                            className="h-8 rounded-lg border border-orange-500/45 bg-orange-50 px-3 text-xs font-semibold text-orange-800 hover:bg-orange-100 dark:bg-orange-500/15 dark:text-orange-300"
                          >
                            {issue.actionLabel}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Compact 4-Journey Flow Selector */}
                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[#ede5d6] pt-3.5 dark:border-[#201c18]">
                    <span className="mr-1 text-xs text-stone-500 dark:text-stone-400">
                      Test journey:
                    </span>
                    {TEST_JOURNEYS.map((j) => {
                      const active = traceScenario === j.id;
                      return (
                        <button
                          key={j.id}
                          type="button"
                          onClick={() => onRunTrace(j.id)}
                          className={`h-7 rounded-lg px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-orange-600 text-white dark:bg-orange-500 dark:text-black'
                              : 'border border-[#dfd5c0] bg-[#f5efe3] text-stone-700 hover:border-orange-500/50 dark:border-[#2c251e] dark:bg-[#161311] dark:text-stone-300'
                          }`}
                        >
                          {j.label}
                        </button>
                      );
                    })}
                  </div>

                  {traceHops.length > 0 && (
                    <div className="mt-4 space-y-2 border-t border-[#ede5d6] pt-3.5 dark:border-[#201c18]">
                      {traceHops.map((hop) => (
                        <div
                          key={hop.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f5efe3]/70 px-3 py-2 text-xs dark:bg-[#141210]"
                        >
                          <span className="flex items-center gap-2 font-medium text-stone-800 dark:text-stone-200">
                            {hop.status === 'ok' ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                            )}
                            <span>{hop.blockName}</span>
                            <span className="font-normal text-stone-500 dark:text-stone-400">
                              {hop.status === 'ok' ? 'Passed' : hop.detail}
                            </span>
                          </span>
                          {hop.fixAction && (
                            <button
                              type="button"
                              onClick={() => onFixTraceHop(hop)}
                              className="h-7 rounded-lg bg-orange-600 px-2.5 text-[11px] font-semibold text-white dark:bg-orange-500 dark:text-black"
                            >
                              Fix &amp; Re-test
                            </button>
                          )}
                        </div>
                      ))}
                      {traceHint && (
                        <p className="text-xs text-stone-500 dark:text-stone-400">{traceHint}</p>
                      )}
                    </div>
                  )}
                </section>

                {/* Monthly Budget Cap (Button Presets + Stepper — Zero Sliders) */}
                <section className="space-y-3 rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-5 dark:border-[#24201c] dark:bg-[#0e0d0c]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-stone-950 dark:text-stone-100">
                      Monthly Spending Limit
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Decrease monthly spending limit by $5"
                        disabled={studio.monthlyBudgetCap <= 5}
                        onClick={() => onBudgetChange(Math.max(5, studio.monthlyBudgetCap - 5))}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#dfd5c0] bg-[#f5efe3] font-mono text-xs font-semibold text-stone-800 transition-colors hover:border-orange-500/60 disabled:opacity-35 dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-200"
                      >
                        −
                      </button>
                      <span className="min-w-[4.5rem] text-center font-mono font-semibold text-stone-950 tabular-nums dark:text-orange-400">
                        ${studio.monthlyBudgetCap}/mo
                      </span>
                      <button
                        type="button"
                        aria-label="Increase monthly spending limit by $5"
                        disabled={studio.monthlyBudgetCap >= 250}
                        onClick={() => onBudgetChange(Math.min(250, studio.monthlyBudgetCap + 5))}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#dfd5c0] bg-[#f5efe3] font-mono text-xs font-semibold text-stone-800 transition-colors hover:border-orange-500/60 disabled:opacity-35 dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-200"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {[10, 25, 50, 100, 150].map((preset) => {
                      const active = studio.monthlyBudgetCap === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => onBudgetChange(preset)}
                          className={`flex h-9 items-center justify-center rounded-xl border font-mono text-xs font-semibold tabular-nums transition-colors ${
                            active
                              ? 'border-orange-500 bg-orange-600 text-white dark:bg-orange-500 dark:text-black'
                              : 'border-[#dfd5c0] bg-[#f5efe3] text-stone-700 hover:border-orange-500/50 hover:text-stone-950 dark:border-[#2a241e] dark:bg-[#151210] dark:text-stone-300 dark:hover:text-orange-300'
                          }`}
                        >
                          ${preset}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-stone-500 tabular-nums dark:text-stone-400">
                    Current estimate: ${monthlySpend.toFixed(2)}/mo {overBudget ? '— over limit' : '— within budget'}
                  </p>
                </section>

                {/* Manual Security & Live Cloud Actions */}
                <section className="space-y-4 rounded-2xl border border-orange-500/35 bg-[#fffdf8] p-5 dark:border-orange-500/30 dark:bg-[#0e0d0c]">
                  <div>
                    <p className="text-[11px] font-semibold text-orange-700 dark:text-orange-400">
                      Manual Security Actions
                    </p>
                    <h2 className="mt-0.5 text-sm font-semibold text-stone-950 dark:text-stone-100">
                      Connect real cloud &amp; live stage
                    </h2>
                    <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                      MyClearCloud never touches your live cloud account or production stage without your manual action.
                    </p>
                  </div>

                  {/* Visual 1-Hour Temporary AWS Pass Bridge */}
                  <AwsTrustMiniDiagram compact />

                  {/* AWS Connection Row */}
                  {(() => {
                    const activeConn = cloudConnections.find(
                      (c) => c.accountProfile === studio.accountProfile
                    );
                    const isReadOnlyConn = Boolean(activeConn?.roleArn.includes('ReadOnly'));
                    return (
                      <div className="space-y-3 rounded-xl border border-[#e6decb] bg-[#fbf7ee] p-3.5 dark:border-[#24201c] dark:bg-[#13110f]">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold text-stone-950 dark:text-stone-100">
                              {showTechDetails ? 'AWS Cloud Account (IAM Role)' : 'Your AWS Account'}
                            </p>
                            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                              {activeConn
                                ? isReadOnlyConn
                                  ? 'Connected in Read-Only Audit mode (cannot modify AWS)'
                                  : 'Connected with Scoped Deploy Role (Docker + Auto-Sleep)'
                                : serverStatus?.mode === 'aws-live'
                                  ? `Live AWS (${serverStatus.accountId})`
                                  : 'Not connected — start Read-Only or export your Docker pack with zero access'}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={onOpenCliDrawer}
                              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#d6c9b0] bg-[#fffdf8] px-3 text-xs font-medium text-stone-800 hover:border-orange-500 hover:text-orange-700 dark:border-[#2f2720] dark:bg-[#0e0d0c] dark:text-stone-200 dark:hover:border-orange-500 dark:hover:text-orange-300"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>No AWS? Download Pack</span>
                            </button>
                            <button
                              type="button"
                              onClick={onOpenAwsConnect}
                              className="glow-orange-cta inline-flex h-9 items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black"
                            >
                              <Rocket className="h-3.5 w-3.5" />
                              <span>
                                {activeConn
                                  ? 'Manage AWS Role'
                                  : 'Connect AWS Safely'}
                              </span>
                            </button>
                          </div>
                        </div>
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#ece3d2] pt-2.5 text-[11px] text-stone-500 dark:border-[#201c18] dark:text-stone-400">
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                            <span>No AWS passwords or permanent keys</span>
                          </span>
                          <span>·</span>
                          <span>Read-Only start option</span>
                          <span>·</span>
                          <span>Revoke in 1 click in AWS</span>
                        </p>
                      </div>
                    );
                  })()}

                  {/* Environment Stage */}
                  <div className="grid grid-cols-3 gap-2">
                    {ACCOUNT_PROFILES.map((acct) => {
                      const active = studio.accountProfile === acct.id;
                      const locked = acct.requiresPro && !isProOrTeam;
                      return (
                        <button
                          key={acct.id}
                          type="button"
                          onClick={() => onSwitchAccountProfile(acct.id)}
                          className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition-all ${
                            active
                              ? 'border-orange-500 bg-orange-50/80 font-semibold text-stone-950 dark:border-orange-500 dark:bg-orange-500/15 dark:text-orange-100'
                              : 'border-[#e6decb] bg-[#fbf7ee] text-stone-700 hover:border-orange-500/40 dark:border-[#24201c] dark:bg-[#13110f] dark:text-stone-300'
                          }`}
                        >
                          <span className="truncate">
                            {acct.id === 'dev-sandbox'
                              ? 'Practice'
                              : acct.id === 'staging-aws'
                                ? 'Staging'
                                : 'Live Prod'}
                          </span>
                          {locked && <Lock className="h-3 w-3 shrink-0 text-stone-400" />}
                        </button>
                      );
                    })}
                  </div>

                  {/* Cloud Backup Sign-In */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ede5d6] pt-3.5 dark:border-[#201c18]">
                    <p className="text-xs text-stone-600 dark:text-stone-400">
                      {firebaseUser
                        ? `Signed in as ${firebaseUser.email || firebaseUser.displayName}`
                        : 'Sign in with Google to save your setup across devices.'}
                    </p>
                    {firebaseUser ? (
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={onSignOut}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#dfd5c0] px-3 text-xs font-medium text-stone-700 dark:border-[#2c251e] dark:text-stone-300"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Sign Out</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={onGoogleSignIn}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#dfd5c0] bg-[#f5efe3] px-3 text-xs font-semibold text-stone-900 hover:border-orange-500/60 dark:border-[#2c251e] dark:bg-[#161311] dark:text-stone-100"
                      >
                        <LogIn className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                        <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
                      </button>
                    )}
                  </div>
                </section>

                {/* Hidden-by-Default Advanced Launch Options */}
                <div className="border-t border-[#e6decb] pt-4 dark:border-[#221d18]">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedLaunch((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-orange-300"
                  >
                    {showAdvancedLaunch ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                    <span>Advanced options (Region, Auto-Pause, Code Export)</span>
                  </button>

                  {showAdvancedLaunch && (
                    <div className="mt-3 grid grid-cols-1 gap-4 rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-4 sm:grid-cols-2 dark:border-[#24201c] dark:bg-[#0e0d0c]">
                      <div>
                        <label
                          htmlFor="guided-region"
                          className="block text-[11px] font-medium text-stone-500 dark:text-stone-400"
                        >
                          Server Location
                        </label>
                        <select
                          id="guided-region"
                          value={studio.region}
                          onChange={(e) => onRegionChange(e.target.value as AwsRegion)}
                          className="mt-1 h-9 w-full rounded-xl border border-[#dfd5c0] bg-[#f5efe3] px-2.5 text-xs text-stone-900 dark:border-[#2c251e] dark:bg-[#161311] dark:text-stone-100"
                        >
                          {AWS_REGIONS.map((r) => (
                            <option key={r.id} value={r.id}>
                              {REGION_FRIENDLY[r.id]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="guided-autosleep"
                          className="block text-[11px] font-medium text-stone-500 dark:text-stone-400"
                        >
                          Auto-Pause Quiet Parts
                        </label>
                        <select
                          id="guided-autosleep"
                          value={studio.autoSleepPolicy}
                          onChange={(e) =>
                            onAutoSleepPolicyChange(e.target.value as AutoSleepPolicy)
                          }
                          className="mt-1 h-9 w-full rounded-xl border border-[#dfd5c0] bg-[#f5efe3] px-2.5 text-xs text-stone-900 dark:border-[#2c251e] dark:bg-[#161311] dark:text-stone-100"
                        >
                          <option value="off">Manual (Free)</option>
                          <option value="7d">After 7 quiet days (Pro)</option>
                          <option value="14d">After 14 quiet days (Pro)</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                        <button
                          type="button"
                          disabled={syncingAws}
                          onClick={onSyncAws}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#dfd5c0] px-3 text-xs font-medium text-stone-700 hover:bg-[#f2ece0] dark:border-[#2c251e] dark:text-stone-300 dark:hover:bg-[#171412]"
                        >
                          <CloudDownload className="h-3.5 w-3.5" />
                          <span>{syncingAws ? 'Syncing...' : 'Sync AWS Files'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={onOpenCliDrawer}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#dfd5c0] px-3 text-xs font-medium text-stone-700 hover:bg-[#f2ece0] dark:border-[#2c251e] dark:text-stone-300 dark:hover:bg-[#171412]"
                        >
                          <span>
                            {showTechDetails ? 'Docker, CLI & Terraform' : 'Download App Pack'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={onOpenPricingDrawer}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-orange-500/40 px-3 text-xs font-medium text-orange-700 hover:bg-orange-50 dark:text-orange-400 dark:hover:bg-orange-500/10"
                        >
                          <span>Plans &amp; Pricing</span>
                        </button>
                        {serverCosts?.source === 'aws' ? (
                          <span className="ml-auto font-mono text-[11px] text-stone-500 tabular-nums">
                            AWS MTD: ${serverCosts.mtdSpendUsd.toFixed(2)}
                          </span>
                        ) : (
                          <span className="ml-auto font-mono text-[11px] text-stone-500 tabular-nums">
                            Practice ($0 AWS)
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Minimal Footer Step Nav */}
            <div className="mt-8 flex items-center justify-between gap-3 border-t border-[#e6decb] pt-5 dark:border-[#221d18]">
              <button
                type="button"
                disabled={currentStepIndex <= 0}
                onClick={() => {
                  if (currentStepIndex > 0) onStepChange(STEPS[currentStepIndex - 1].id);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#dfd5c0] bg-[#fffdf8] px-3.5 text-xs font-medium text-stone-700 disabled:opacity-35 dark:border-[#2c251e] dark:bg-[#12100e] dark:text-stone-300"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>

              {currentStepIndex < STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => onStepChange(STEPS[currentStepIndex + 1].id)}
                  className="glow-orange-cta inline-flex h-9 items-center gap-1.5 rounded-xl bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black"
                >
                  <span>Next: {STEPS[currentStepIndex + 1].shortTitle}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSwitchToVisual}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#dfd5c0] bg-[#fffdf8] px-3.5 text-xs font-medium text-stone-800 hover:border-orange-500/60 dark:border-[#2c251e] dark:bg-[#12100e] dark:text-stone-200"
                >
                  <Layers className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                  <span>Open Visual Map</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
