import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  Briefcase,
  Cpu,
  Palette,
  Search,
  X,
} from 'lucide-react';
import {
  TEMPLATE_CATALOG,
  TemplateCategory,
  TemplateId,
} from '../data/canvasTemplates';
import { TemplateMiniDiagram } from './VisualDiagrams';

interface TemplatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoadTemplate: (template: TemplateId) => void;
}

const TEMPLATE_TABS: { id: 'all' | TemplateCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'containers', label: 'Docker App Boxes' },
  { id: 'business', label: 'Business' },
  { id: 'creators', label: 'Creators' },
  { id: 'apps', label: 'AI & Apps' },
];

function categoryIcon(category: TemplateCategory) {
  switch (category) {
    case 'containers':
      return Box;
    case 'business':
      return Briefcase;
    case 'creators':
      return Palette;
    case 'apps':
      return Cpu;
  }
}

export function TemplatesModal({
  isOpen,
  onClose,
  onLoadTemplate,
}: TemplatesModalProps) {
  const [category, setCategory] = useState<'all' | TemplateCategory>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const counts = useMemo(() => {
    const map: Record<'all' | TemplateCategory, number> = {
      all: TEMPLATE_CATALOG.length,
      containers: 0,
      business: 0,
      creators: 0,
      apps: 0,
    };
    TEMPLATE_CATALOG.forEach((t) => {
      map[t.category] += 1;
    });
    return map;
  }, []);

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TEMPLATE_CATALOG.filter((item) => {
      const matchesCat = category === 'all' || item.category === category;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.audience.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="templates-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-x-0 top-14 bottom-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:top-16 sm:p-6"
    >
      <div className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#e6decb] bg-[#fffdf8] shadow-2xl dark:border-[#2a221b] dark:bg-[#0d0c0b] dark:shadow-[0_24px_72px_-16px_rgba(249,115,22,0.3)]">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#e6decb] bg-[#fbf7ee]/90 px-5 py-4 sm:px-6 dark:border-[#221d18] dark:bg-[#110f0d]/95">
          <div>
            <h2
              id="templates-modal-title"
              className="font-display text-lg font-bold tracking-tight text-stone-950 sm:text-xl dark:text-stone-50"
            >
              Ready-Made Templates
            </h2>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
              Pick a setup in plain English — every part, connection, and security rule wires itself automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates window"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-stone-500 transition-colors hover:bg-[#f2ece0] hover:text-stone-950 dark:text-stone-400 dark:hover:bg-[#1a1613] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col gap-3 border-b border-[#e6decb] bg-[#fffdf8] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:border-[#221d18] dark:bg-[#0d0c0b]">
          <div className="flex items-center gap-1 rounded-xl border border-[#e2d7c2] bg-[#f2ece0] p-1 dark:border-[#2a241e] dark:bg-[#161311]">
            {TEMPLATE_TABS.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`h-8 flex-1 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap tabular-nums sm:flex-none ${
                    active
                      ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                      : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-orange-300'
                  }`}
                >
                  {tab.label}
                  <span className={`ml-1.5 text-[10px] ${active ? 'opacity-75' : 'opacity-55'}`}>
                    {counts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-stone-400 dark:text-stone-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search shop, booking, clinic..."
              aria-label="Search templates"
              className="h-10 w-full rounded-xl border border-[#dfd5c1] bg-[#f5efe3] pr-8 pl-9 text-xs text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:outline-none dark:border-[#2e261f] dark:bg-[#141210] dark:text-stone-100 dark:placeholder:text-stone-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-md text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable 2-3 Column Template Grid */}
        <div className="studio-scroll flex-1 overflow-y-auto p-5 sm:p-6">
          {filteredTemplates.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#dfd5c1] bg-[#f5efe3]/60 p-8 text-center dark:border-[#2a241e] dark:bg-[#141210]">
              <p className="text-sm font-medium text-stone-800 dark:text-stone-200">
                No templates match &ldquo;{query}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                }}
                className="mt-2 text-xs font-semibold text-orange-700 hover:underline dark:text-orange-400"
              >
                Show all {TEMPLATE_CATALOG.length} templates
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredTemplates.map((item) => {
                const CatIcon = categoryIcon(item.category);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onLoadTemplate(item.id);
                      onClose();
                    }}
                    className="glow-card-hover group flex h-full flex-col justify-between rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-4 text-left transition-all hover:border-orange-500 hover:bg-[#f8f3e9] dark:border-[#26211c] dark:bg-[#12100e] dark:hover:border-orange-500/80 dark:hover:bg-[#18130f]"
                  >
                    <div className="w-full">
                      <div className="flex w-full items-center justify-between gap-2 text-[11px] font-medium text-stone-500 dark:text-stone-400">
                        <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                          <CatIcon className="h-3 w-3 shrink-0 text-orange-600/80 dark:text-orange-400/80" />
                          <span className="truncate">{item.audience}</span>
                        </span>
                        {item.blockCount > 0 && (
                          <span className="shrink-0 font-mono text-[10px] tabular-nums opacity-75">
                            {item.blockCount} parts
                          </span>
                        )}
                      </div>

                      <div className="mt-2.5">
                        <TemplateMiniDiagram templateId={item.id} />
                      </div>

                      <h3 className="font-display text-sm font-semibold text-stone-950 group-hover:text-orange-700 dark:text-stone-100 dark:group-hover:text-orange-300">
                        {item.title}
                      </h3>

                      <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                        {item.summary}
                      </p>
                    </div>

                    <div className="mt-4 flex w-full items-center justify-between gap-2 border-t border-[#efe7d8] pt-3 dark:border-[#201c18]">
                      <span className="truncate font-mono text-[11px] font-medium text-orange-700 tabular-nums dark:text-orange-400">
                        {item.cost.split(' · ')[0]}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-stone-500 transition-transform group-hover:translate-x-0.5 group-hover:text-orange-700 dark:text-stone-400 dark:group-hover:text-orange-400">
                        <span>Load</span>
                        <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
