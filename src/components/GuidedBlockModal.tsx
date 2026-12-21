import { useEffect, useState } from 'react';
import {
  BookOpen,
  Box,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  FolderOpen,
  Globe,
  KeyRound,
  Plus,
  Server,
  Table2,
  X,
  Zap,
} from 'lucide-react';
import { BLOCK_CATALOG, slugify } from '../data/canvasTemplates';
import { AwsRegion, BlockKind, CanvasBlock } from '../types/canvas';

interface GuidedBlockModalProps {
  isOpen: boolean;
  region: AwsRegion;
  initialKind?: BlockKind;
  existingBlocks: CanvasBlock[];
  showTechDetails: boolean;
  onClose: () => void;
  onLaunch: (payload: {
    kind: BlockKind;
    name: string;
    repo?: string;
    autoWireToId?: string;
  }) => void;
}

const PLAIN_TITLES: Record<BlockKind, { title: string; subtitle: string }> = {
  container: {
    title: 'App Box (Docker)',
    subtitle: 'Packs any app or GitHub project in Docker to run & launch live',
  },
  website: { title: 'Website (CloudFront)', subtitle: 'Public pages visitors open in their browser' },
  api: { title: 'App Server (API)', subtitle: 'Handles forms, orders, and business logic' },
  storage: { title: 'File Storage (S3)', subtitle: 'Stores photos, PDFs, and downloads safely' },
  database: { title: 'Database (PostgreSQL)', subtitle: 'Saves customers, orders, and accounts' },
  function: { title: 'Background Task (Lambda)', subtitle: 'Sends emails, alerts, and small automations' },
  bedrock: { title: 'AI Assistant (Bedrock)', subtitle: 'Answers questions with privacy protection on' },
  knowledgebase: { title: 'Docs Search (AI RAG)', subtitle: 'Lets AI read your uploaded PDFs & guides' },
  cognito: { title: 'User Sign-In (Cognito)', subtitle: 'Passwords and Google login built in' },
  dynamodb: { title: 'Fast Table (DynamoDB)', subtitle: 'Remembers chats, bookings, and quick lists' },
};

function KindIcon({ kind }: { kind: BlockKind }) {
  switch (kind) {
    case 'container':
      return <Box className="h-4.5 w-4.5 text-orange-600 dark:text-orange-400" />;
    case 'website':
      return <Globe className="h-4.5 w-4.5 text-orange-600 dark:text-orange-400" />;
    case 'api':
      return <Server className="h-4.5 w-4.5 text-amber-700 dark:text-amber-400" />;
    case 'storage':
      return <FolderOpen className="h-4.5 w-4.5 text-emerald-700 dark:text-emerald-400" />;
    case 'database':
      return <Database className="h-4.5 w-4.5 text-stone-700 dark:text-orange-300" />;
    case 'function':
      return <Zap className="h-4.5 w-4.5 text-orange-500 dark:text-orange-300" />;
    case 'bedrock':
      return <Cpu className="h-4.5 w-4.5 text-orange-600 dark:text-orange-400" />;
    case 'knowledgebase':
      return <BookOpen className="h-4.5 w-4.5 text-amber-700 dark:text-amber-300" />;
    case 'cognito':
      return <KeyRound className="h-4.5 w-4.5 text-rose-600 dark:text-orange-400" />;
    case 'dynamodb':
      return <Table2 className="h-4.5 w-4.5 text-amber-800 dark:text-amber-400" />;
  }
}

export function GuidedBlockModal({
  isOpen,
  initialKind,
  existingBlocks,
  showTechDetails,
  onClose,
  onLaunch,
}: GuidedBlockModalProps) {
  const [showCustomize, setShowCustomize] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [customWireId, setCustomWireId] = useState<string>('auto');

  useEffect(() => {
    if (isOpen) {
      setShowCustomize(Boolean(initialKind));
      setCustomInput('');
      setCustomWireId('auto');
    }
  }, [isOpen, initialKind]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const pickSmartName = (kind: BlockKind, defaultName: string) => {
    const trimmed = customInput.trim();
    if (trimmed) {
      if (trimmed.includes('/')) {
        const last = trimmed.replace(/\/+$/, '').split('/').pop() ?? defaultName;
        return slugify(last.replace(/\.git$/, ''));
      }
      return slugify(trimmed);
    }
    const existingCount = existingBlocks.filter((b) => b.kind === kind).length;
    return existingCount === 0 ? defaultName : `${defaultName}-${existingCount + 1}`;
  };

  const handleInstantAdd = (kind: BlockKind) => {
    const meta = BLOCK_CATALOG.find((c) => c.kind === kind) ?? BLOCK_CATALOG[0];
    const isRepo = customInput.includes('/') || customInput.includes('.');
    onLaunch({
      kind,
      name: pickSmartName(kind, meta.defaultName),
      repo: isRepo ? customInput.trim() : meta.sampleRepo || undefined,
      autoWireToId:
        customWireId === 'auto'
          ? undefined
          : customWireId === 'none'
            ? '__none__'
            : customWireId,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-x-0 top-14 bottom-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[3px] sm:top-16"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guided-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#e6decb] bg-[#fffdf8] shadow-2xl dark:border-[#2a231c] dark:bg-[#0d0c0b] dark:shadow-[0_0_48px_rgba(249,115,22,0.16)]"
      >
        {/* Clean Single-Screen Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#e6decb] px-5 py-4 sm:px-6 dark:border-[#24201c]">
          <div>
            <h2
              id="guided-modal-title"
              className="font-display text-base font-semibold text-stone-950 dark:text-stone-50"
            >
              Add to your app
            </h2>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
              Click any part — MyClearCloud names, secures, and connects it automatically.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close add menu"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-[#f2ece0] hover:text-stone-900 dark:text-stone-400 dark:hover:bg-[#1a1613] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 1-Click Service Grid */}
        <div className="studio-scroll flex-1 overflow-y-auto p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {BLOCK_CATALOG.map((item) => {
              const plain = PLAIN_TITLES[item.kind];
              const isHighlighted = initialKind === item.kind;
              return (
                <button
                  key={item.kind}
                  type="button"
                  onClick={() => handleInstantAdd(item.kind)}
                  className={`glow-card-hover group flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all ${
                    isHighlighted
                      ? 'border-orange-500 bg-orange-50/70 dark:border-orange-500 dark:bg-[#1a1109]'
                      : 'border-[#e6decb] bg-[#fffdf8] hover:border-orange-500 hover:bg-[#f8f3e9] dark:border-[#26211c] dark:bg-[#12100e] dark:hover:border-orange-500/80 dark:hover:bg-[#18130f]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e8e0cf] bg-[#f5efe3] dark:border-[#2b241e] dark:bg-[#171310]">
                      <KindIcon kind={item.kind} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-stone-900 group-hover:text-orange-700 dark:text-stone-100 dark:group-hover:text-orange-300">
                        {plain.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-stone-500 dark:text-stone-400">
                        {showTechDetails ? item.awsBacking : plain.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-mono text-[11px] text-stone-500 tabular-nums dark:text-stone-400">
                      {item.monthlyEstimate === 0
                        ? 'Free'
                        : `$${item.monthlyEstimate.toFixed(2)}`}
                    </span>
                    <Plus className="h-4 w-4 text-stone-400 transition-transform group-hover:scale-110 group-hover:text-orange-600 dark:group-hover:text-orange-400" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Optional Hidden-by-Default Customize Section */}
          <div className="mt-5 border-t border-[#e6decb] pt-4 dark:border-[#24201c]">
            <button
              type="button"
              onClick={() => setShowCustomize((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 transition-colors hover:text-stone-900 dark:text-stone-400 dark:hover:text-orange-300"
            >
              {showCustomize ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>Optional: custom name or manual connection</span>
            </button>

            {showCustomize && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="quick-custom-name"
                    className="block text-[11px] font-medium text-stone-600 dark:text-stone-400"
                  >
                    Custom name or GitHub URL
                  </label>
                  <input
                    id="quick-custom-name"
                    type="text"
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder="Leave blank for automatic name"
                    className="mt-1 h-9 w-full rounded-xl border border-[#dfd5c1] bg-[#f5efe3] px-3 text-xs text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:outline-none dark:border-[#2e2720] dark:bg-[#141210] dark:text-stone-100"
                  />
                </div>

                {existingBlocks.length > 0 && (
                  <div>
                    <label
                      htmlFor="quick-custom-wire"
                      className="block text-[11px] font-medium text-stone-600 dark:text-stone-400"
                    >
                      Connection
                    </label>
                    <select
                      id="quick-custom-wire"
                      value={customWireId}
                      onChange={(e) => setCustomWireId(e.target.value)}
                      className="mt-1 h-9 w-full rounded-xl border border-[#dfd5c1] bg-[#f5efe3] px-2.5 text-xs text-stone-900 focus:border-orange-500 focus:outline-none dark:border-[#2e2720] dark:bg-[#141210] dark:text-stone-100"
                    >
                      <option value="auto">Auto-connect to best match</option>
                      <option value="none">Leave disconnected</option>
                      {existingBlocks.map((b) => (
                        <option key={b.id} value={b.id}>
                          Connect to {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
