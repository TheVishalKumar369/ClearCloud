import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  CheckCircle2,
  Cpu,
  Database,
  FolderOpen,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  PauseCircle,
  Plus,
  Power,
  Server,
  ShieldAlert,
  ShieldCheck,
  Table2,
  Upload,
  Zap,
} from 'lucide-react';
import {
  BLOCK_HEIGHT,
  BLOCK_WIDTH,
  getBlockSecurityInfo,
  getWireIamAction,
} from '../data/canvasTemplates';
import {
  PLAIN_KIND_COPY,
  getPlainSecurityCopy,
  getPlainWireLabel,
} from '../data/dockerGenerator';
import { BlockKind, CanvasBlock, CanvasWire } from '../types/canvas';

interface CanvasBoardProps {
  blocks: CanvasBlock[];
  wires: CanvasWire[];
  pan: { x: number; y: number };
  zoom: number;
  selectedBlockId: string | null;
  selectedWireId: string | null;
  xrayMode: boolean;
  showTechDetails: boolean;
  activeTraceBlockIds: string[];
  errorTraceBlockIds: string[];
  activeTraceWireIds: string[];
  showWireTip: boolean;
  rightOffsetClass?: string;
  onPanChange: (next: { x: number; y: number }) => void;
  onSelectBlock: (id: string | null) => void;
  onSelectWire: (id: string | null) => void;
  onMoveBlock: (id: string, x: number, y: number) => void;
  onCommitBlockMove: () => void;
  onConnectBlocks: (sourceId: string, targetId: string) => void;
  onToggleSleep: (id: string) => void;
  onDropFilesOnBucket: (blockId: string, files: File[]) => void;
  onDropNewBlockKind: (kind: BlockKind, pos: { x: number; y: number }) => void;
  onRequestAddBlockAt: (pos?: { x: number; y: number }) => void;
  onDismissWireTip: () => void;
}

function BlockIcon({ kind }: { kind: BlockKind }) {
  switch (kind) {
    case 'container':
      return <Box className="h-4 w-4 text-orange-600 dark:text-orange-400" />;
    case 'website':
      return <Globe className="h-4 w-4 text-orange-600 dark:text-orange-400" />;
    case 'api':
      return <Server className="h-4 w-4 text-amber-700 dark:text-amber-400" />;
    case 'function':
      return <Zap className="h-4 w-4 text-orange-500 dark:text-orange-300" />;
    case 'storage':
      return <FolderOpen className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />;
    case 'database':
      return <Database className="h-4 w-4 text-stone-700 dark:text-orange-300" />;
    case 'bedrock':
      return <Cpu className="h-4 w-4 text-orange-600 dark:text-orange-400" />;
    case 'knowledgebase':
      return <BookOpen className="h-4 w-4 text-amber-700 dark:text-amber-300" />;
    case 'cognito':
      return <KeyRound className="h-4 w-4 text-rose-600 dark:text-orange-400" />;
    case 'dynamodb':
      return <Table2 className="h-4 w-4 text-amber-800 dark:text-amber-400" />;
  }
}

function buildCurvePath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(64, Math.abs(x2 - x1) * 0.45);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

export function CanvasBoard({
  blocks,
  wires,
  pan,
  zoom,
  selectedBlockId,
  selectedWireId,
  xrayMode,
  showTechDetails,
  activeTraceBlockIds,
  errorTraceBlockIds,
  activeTraceWireIds,
  showWireTip,
  rightOffsetClass = '',
  onPanChange,
  onSelectBlock,
  onSelectWire,
  onMoveBlock,
  onCommitBlockMove,
  onConnectBlocks,
  onToggleSleep,
  onDropFilesOnBucket,
  onDropNewBlockKind,
  onRequestAddBlockAt,
  onDismissWireTip,
}: CanvasBoardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [draggingBlock, setDraggingBlock] = useState<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const [panning, setPanning] = useState<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const [wiringFrom, setWiringFrom] = useState<{
    sourceId: string;
    cursorX: number;
    cursorY: number;
    clickMode: boolean;
  } | null>(null);

  const [hoveredTargetId, setHoveredTargetId] = useState<string | null>(null);
  const [fileDropTargetId, setFileDropTargetId] = useState<string | null>(null);
  const [isPaletteDragOver, setIsPaletteDragOver] = useState(false);

  const clientToCanvas = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (draggingBlock) {
        const dx = (e.clientX - draggingBlock.startClientX) / zoom;
        const dy = (e.clientY - draggingBlock.startClientY) / zoom;
        const moved = draggingBlock.moved || Math.hypot(dx, dy) > 3;
        if (moved && !draggingBlock.moved) {
          setDraggingBlock((prev) => (prev ? { ...prev, moved: true } : null));
        }
        const snappedX = Math.round((draggingBlock.origX + dx) / 12) * 12;
        const snappedY = Math.round((draggingBlock.origY + dy) / 12) * 12;
        onMoveBlock(draggingBlock.id, snappedX, snappedY);
        return;
      }

      if (panning) {
        onPanChange({
          x: panning.origPanX + (e.clientX - panning.startClientX),
          y: panning.origPanY + (e.clientY - panning.startClientY),
        });
        return;
      }

      if (wiringFrom) {
        const pt = clientToCanvas(e.clientX, e.clientY);
        setWiringFrom((prev) =>
          prev ? { ...prev, cursorX: pt.x, cursorY: pt.y } : null
        );
        const hit = blocks.find(
          (b) =>
            b.id !== wiringFrom.sourceId &&
            pt.x >= b.x - 16 &&
            pt.x <= b.x + BLOCK_WIDTH + 16 &&
            pt.y >= b.y - 16 &&
            pt.y <= b.y + BLOCK_HEIGHT + 16
        );
        setHoveredTargetId(hit?.id ?? null);
      }
    };

    const handlePointerUp = () => {
      if (draggingBlock) {
        if (draggingBlock.moved) {
          onCommitBlockMove();
        }
        setDraggingBlock(null);
      }
      if (panning) {
        setPanning(null);
      }
      if (wiringFrom && !wiringFrom.clickMode) {
        if (hoveredTargetId && hoveredTargetId !== wiringFrom.sourceId) {
          onConnectBlocks(wiringFrom.sourceId, hoveredTargetId);
        }
        setWiringFrom(null);
        setHoveredTargetId(null);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [
    draggingBlock,
    panning,
    wiringFrom,
    hoveredTargetId,
    zoom,
    pan,
    blocks,
    onMoveBlock,
    onCommitBlockMove,
    onPanChange,
    onConnectBlocks,
  ]);

  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (wiringFrom) {
      setWiringFrom(null);
      setHoveredTargetId(null);
      return;
    }
    onSelectBlock(null);
    onSelectWire(null);
    setPanning({
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    });
  };

  const handleBoardDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const pt = clientToCanvas(e.clientX, e.clientY);
    onRequestAddBlockAt({
      x: Math.round((pt.x - BLOCK_WIDTH / 2) / 12) * 12,
      y: Math.round((pt.y - BLOCK_HEIGHT / 2) / 12) * 12,
    });
  };

  const handleBoardDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('application/x-clearcloud-kind')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isPaletteDragOver) setIsPaletteDragOver(true);
    }
  };

  const handleBoardDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) {
      setIsPaletteDragOver(false);
    }
  };

  const handleBoardDrop = (e: React.DragEvent<HTMLDivElement>) => {
    setIsPaletteDragOver(false);
    const kind = e.dataTransfer.getData('application/x-clearcloud-kind') as BlockKind | '';
    if (!kind) return;
    e.preventDefault();
    const pt = clientToCanvas(e.clientX, e.clientY);
    onDropNewBlockKind(kind, {
      x: Math.round((pt.x - BLOCK_WIDTH / 2) / 12) * 12,
      y: Math.round((pt.y - BLOCK_HEIGHT / 2) / 12) * 12,
    });
  };

  const handleStartWire = (e: React.PointerEvent, block: CanvasBlock) => {
    e.stopPropagation();
    const startX = block.x + BLOCK_WIDTH;
    const startY = block.y + BLOCK_HEIGHT / 2;
    setWiringFrom({
      sourceId: block.id,
      cursorX: startX + 24,
      cursorY: startY,
      clickMode: false,
    });
  };

  const handleClickOutputPort = (e: React.MouseEvent, block: CanvasBlock) => {
    e.stopPropagation();
    const startX = block.x + BLOCK_WIDTH;
    const startY = block.y + BLOCK_HEIGHT / 2;
    setWiringFrom({
      sourceId: block.id,
      cursorX: startX + 60,
      cursorY: startY,
      clickMode: true,
    });
  };

  const handleBlockClick = (e: React.MouseEvent, block: CanvasBlock) => {
    e.stopPropagation();
    if (draggingBlock?.moved) return;
    if (wiringFrom && wiringFrom.sourceId !== block.id) {
      onConnectBlocks(wiringFrom.sourceId, block.id);
      setWiringFrom(null);
      setHoveredTargetId(null);
      return;
    }
    onSelectWire(null);
    onSelectBlock(block.id);
  };

  const activeWireSource = wiringFrom
    ? blocks.find((b) => b.id === wiringFrom.sourceId) ?? null
    : null;

  const gridStep = Math.max(18, Math.round(28 * zoom));
  const gridSize = `${gridStep}px ${gridStep}px`;

  return (
    <div
      ref={containerRef}
      onPointerDown={handleBoardPointerDown}
      onDoubleClick={handleBoardDoubleClick}
      onDragOver={handleBoardDragOver}
      onDragLeave={handleBoardDragLeave}
      onDrop={handleBoardDrop}
      className={`studio-grid relative h-full w-full touch-none overflow-hidden select-none transition-colors ${
        panning ? 'cursor-grabbing' : wiringFrom ? 'cursor-crosshair' : 'cursor-grab'
      } ${isPaletteDragOver ? 'ring-2 ring-inset ring-orange-500/50' : ''}`}
      style={{
        backgroundPosition: `${pan.x}px ${pan.y}px, ${pan.x}px ${pan.y}px`,
        backgroundSize: `${gridSize}, ${gridSize}`,
      }}
    >
      {/* Top Canvas Coach Banners (automatically centered in open canvas area) */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-3 z-20 flex flex-col items-center gap-2 px-3 transition-[right] duration-200 sm:top-4 ${rightOffsetClass}`}
      >
        {showWireTip && !xrayMode && blocks.length >= 2 && (
          <div className="pointer-events-auto flex w-full max-w-xl items-center justify-between gap-3 rounded-xl border border-[#e6decb] bg-[#fffdf8]/95 px-3.5 py-2 text-xs text-stone-700 shadow-sm backdrop-blur-xs sm:w-auto dark:border-[#2a231d] dark:bg-[#0f0d0c]/95 dark:text-stone-200 dark:shadow-[0_0_24px_rgba(249,115,22,0.12)]">
            <span className="leading-snug">
              {showTechDetails
                ? 'Pull any right handle onto another block to auto-wire AWS permissions.'
                : 'Drag any right dot to another part to connect them automatically.'}
            </span>
            <button
              type="button"
              onClick={onDismissWireTip}
              className="font-medium text-orange-700 hover:text-orange-900 whitespace-nowrap shrink-0 dark:text-orange-400 dark:hover:text-orange-300"
            >
              Got it
            </button>
          </div>
        )}

        {wiringFrom?.clickMode && activeWireSource && (
          <div className="pointer-events-auto flex w-full max-w-xl items-center justify-between gap-3 rounded-xl border border-orange-500/50 bg-orange-50 px-3.5 py-2 text-xs font-medium text-orange-950 shadow-sm sm:w-auto dark:border-orange-500/50 dark:bg-[#1a1008]/95 dark:text-orange-200 dark:shadow-[0_0_24px_rgba(249,115,22,0.28)]">
            <span className="truncate">
              Connecting from <strong className="font-mono">{activeWireSource.name}</strong> — tap another part
            </span>
            <button
              type="button"
              onClick={() => {
                setWiringFrom(null);
                setHoveredTargetId(null);
              }}
              className="underline whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Empty canvas invitation */}
      {blocks.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="pointer-events-auto max-w-sm rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-7 text-center shadow-sm dark:border-[#29221c] dark:bg-[#0e0d0c] dark:shadow-[0_0_36px_rgba(249,115,22,0.12)]">
            <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-100">
              {showTechDetails ? 'Your AWS canvas is empty' : 'Your workspace is empty'}
            </h2>
            <p className="mt-1.5 text-sm text-stone-500 dark:text-stone-400">
              {showTechDetails
                ? 'Drag a block up from the bottom dock or click Add Block to start assembling your cloud stack.'
                : 'Drag any part up from the bottom bar or click Add Part to start building your app.'}
            </p>
            <button
              type="button"
              onClick={() => onRequestAddBlockAt()}
              className="glow-orange-cta mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-orange-600 px-5 text-sm font-medium text-white transition-colors hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
            >
              <Plus className="h-4 w-4" />
              <span>{showTechDetails ? 'Add First Block' : 'Add First Part'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Transformed Canvas World */}
      <div
        className="pointer-events-none absolute inset-0 origin-top-left"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
        }}
      >
        {/* SVG Wire Layer with GPU-safe CSS drop-shadow glow (zero horizontal clipping at any zoom) */}
        <svg className="pointer-events-none absolute top-0 left-0 h-[4000px] w-[4000px] overflow-visible">
          {wires.map((wire) => {
            const source = blocks.find((b) => b.id === wire.sourceId);
            const target = blocks.find((b) => b.id === wire.targetId);
            if (!source || !target) return null;

            const x1 = source.x + BLOCK_WIDTH;
            const y1 = source.y + BLOCK_HEIGHT / 2;
            const x2 = target.x;
            const y2 = target.y + BLOCK_HEIGHT / 2;
            const pathD = buildCurvePath(x1, y1, x2, y2);
            const isSelected = selectedWireId === wire.id;
            const isTracing = activeTraceWireIds.includes(wire.id);
            const isFlowing = source.status === 'Live' && target.status === 'Live';

            return (
              <g key={wire.id} className="pointer-events-auto cursor-pointer">
                {/* Wide invisible hit target */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={18}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectBlock(null);
                    onSelectWire(wire.id);
                  }}
                />
                {/* Visible base curve */}
                <path
                  d={pathD}
                  fill="none"
                  strokeLinecap="round"
                  strokeWidth={isTracing ? 3 : isSelected ? 2.5 : 2}
                  className={
                    isTracing
                      ? 'stroke-emerald-600 drop-shadow-[0_0_6px_rgba(16,185,129,0.7)] dark:stroke-emerald-400'
                      : xrayMode
                        ? 'stroke-orange-600 drop-shadow-[0_0_5px_rgba(249,115,22,0.55)] dark:stroke-orange-400'
                        : isSelected
                          ? 'stroke-orange-600 drop-shadow-[0_0_6px_rgba(249,115,22,0.65)] dark:stroke-orange-400'
                          : 'stroke-[#cfc3ae] transition-colors hover:stroke-orange-500 dark:stroke-[#3a3027] dark:hover:stroke-orange-500/90'
                  }
                />
                {/* Animated live luminous orange flow pulse */}
                {isFlowing && !isTracing && (
                  <path
                    d={pathD}
                    fill="none"
                    strokeLinecap="round"
                    strokeWidth={2.2}
                    className={`wire-pulse pointer-events-none drop-shadow-[0_0_5px_rgba(249,115,22,0.65)] ${
                      xrayMode
                        ? 'stroke-orange-500 dark:stroke-orange-300'
                        : isSelected
                          ? 'stroke-orange-500 dark:stroke-orange-300'
                          : 'stroke-orange-500/85 dark:stroke-orange-500'
                    }`}
                  />
                )}
                {/* Animated Live Test Request glowing packet traveling along curve */}
                {isTracing && (
                  <circle
                    r={6}
                    className="fill-emerald-600 drop-shadow-[0_0_6px_rgba(16,185,129,0.85)] dark:fill-emerald-400"
                  >
                    <animateMotion dur="0.7s" repeatCount="indefinite" path={pathD} />
                  </circle>
                )}
                {/* Endpoint dot */}
                <circle
                  cx={x2}
                  cy={y2}
                  r={4}
                  className={
                    isTracing
                      ? 'fill-emerald-600 dark:fill-emerald-400'
                      : isSelected || xrayMode
                        ? 'fill-orange-600 dark:fill-orange-400'
                        : 'fill-orange-500/70 dark:fill-orange-500/80'
                  }
                />
              </g>
            );
          })}

          {/* Live temporary wire being dragged */}
          {wiringFrom && activeWireSource && (
            <path
              d={buildCurvePath(
                activeWireSource.x + BLOCK_WIDTH,
                activeWireSource.y + BLOCK_HEIGHT / 2,
                wiringFrom.cursorX,
                wiringFrom.cursorY
              )}
              fill="none"
              strokeLinecap="round"
              strokeWidth={2.5}
              strokeDasharray="6 4"
              className="stroke-orange-600 drop-shadow-[0_0_6px_rgba(249,115,22,0.65)] dark:stroke-orange-400"
            />
          )}
        </svg>

        {/* Interactive Node Cards */}
        {blocks.map((block) => {
          const isSelected = selectedBlockId === block.id;
          const isDragging = draggingBlock?.id === block.id;
          const isTraceActive = activeTraceBlockIds.includes(block.id);
          const isTraceError = errorTraceBlockIds.includes(block.id);
          const isWireTarget =
            hoveredTargetId === block.id ||
            (wiringFrom?.clickMode && wiringFrom.sourceId !== block.id);
          const isFileDrop = fileDropTargetId === block.id;
          const isSleeping = block.status === 'Sleeping';
          const rawSecInfo = getBlockSecurityInfo(block);
          const secInfo = showTechDetails ? rawSecInfo : getPlainSecurityCopy(block, rawSecInfo);

          return (
            <div
              key={block.id}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                e.stopPropagation();
                setDraggingBlock({
                  id: block.id,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  origX: block.x,
                  origY: block.y,
                  moved: false,
                });
              }}
              onClick={(e) => handleBlockClick(e, block)}
              onDragOver={
                block.kind === 'storage'
                  ? (e) => {
                      if (e.dataTransfer.types.includes('Files')) {
                        e.preventDefault();
                        e.stopPropagation();
                        setFileDropTargetId(block.id);
                      }
                    }
                  : undefined
              }
              onDragLeave={
                block.kind === 'storage'
                  ? () => setFileDropTargetId(null)
                  : undefined
              }
              onDrop={
                block.kind === 'storage'
                  ? (e) => {
                      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                        e.preventDefault();
                        e.stopPropagation();
                        setFileDropTargetId(null);
                        onDropFilesOnBucket(block.id, Array.from(e.dataTransfer.files));
                      }
                    }
                  : undefined
              }
              style={{
                left: block.x,
                top: block.y,
                width: BLOCK_WIDTH,
                height: BLOCK_HEIGHT,
              }}
              className={`glow-card-hover pointer-events-auto absolute flex flex-col justify-between rounded-xl border bg-[#fffdf8] p-4 transition-shadow dark:bg-[#0e0d0c] ${
                isDragging ? 'z-30 cursor-grabbing shadow-2xl' : 'z-10 cursor-grab'
              } ${
                isTraceError
                  ? 'border-red-500 ring-2 ring-red-500/35 dark:border-red-400'
                  : isTraceActive
                    ? 'border-emerald-600 ring-2 ring-emerald-500/35 dark:border-emerald-400 dark:shadow-[0_0_24px_rgba(16,185,129,0.25)]'
                    : isFileDrop
                      ? 'glow-orange-card border-dashed border-orange-500'
                      : isWireTarget
                        ? 'glow-orange-card border-orange-500'
                        : xrayMode && secInfo.riskLevel === 'warn'
                          ? 'border-orange-500 ring-1 ring-orange-500/30 dark:shadow-[0_0_24px_rgba(249,115,22,0.25)]'
                          : isSelected
                            ? 'glow-orange-card border-orange-600 dark:border-orange-500'
                            : 'border-[#e6decb] hover:border-orange-400/70 dark:border-[#26211c] dark:hover:border-orange-500/50'
              } ${isSleeping && !isTraceError ? 'opacity-65' : ''}`}
            >
              {/* Left Input Port */}
              <div
                aria-hidden="true"
                style={{ top: BLOCK_HEIGHT / 2 }}
                className={`absolute -left-2 h-4 w-4 -translate-y-1/2 rounded-full border-2 bg-[#fffdf8] transition-transform dark:bg-[#0e0d0c] ${
                  isWireTarget
                    ? 'scale-125 border-orange-500 dark:shadow-[0_0_12px_rgba(249,115,22,0.75)]'
                    : 'border-[#d3c7b0] dark:border-[#3b332b]'
                }`}
              />

              {/* Right Output Port */}
              <button
                type="button"
                title="Drag or click to wire this block to another block"
                aria-label={`Connect ${block.name} to another block`}
                style={{ top: BLOCK_HEIGHT / 2 }}
                onPointerDown={(e) => handleStartWire(e, block)}
                onClick={(e) => handleClickOutputPort(e, block)}
                className="group/port absolute -right-3 flex h-6 w-6 -translate-y-1/2 cursor-crosshair items-center justify-center rounded-full border-2 border-[#cbbca1] bg-[#fffdf8] transition-all hover:scale-125 hover:border-orange-500 hover:shadow-[0_0_12px_rgba(249,115,22,0.55)] focus:outline-none sm:-right-2.5 sm:h-5 sm:w-5 dark:border-[#42382f] dark:bg-[#0e0d0c] dark:hover:border-orange-400"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#b9a88b] group-hover/port:bg-orange-500 dark:bg-[#5c4f42] dark:group-hover/port:bg-orange-400" />
              </button>

              {/* Top Row */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#e8e0cf] bg-[#f5efe3] dark:border-[#2b241e] dark:bg-[#171310]">
                    <BlockIcon kind={block.kind} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-semibold text-stone-900 dark:text-stone-100">
                      {block.name}
                    </p>
                    <p className="truncate text-[11px] text-stone-500 dark:text-stone-400">
                      {showTechDetails ? block.awsBacking : PLAIN_KIND_COPY[block.kind].friendlyName}
                    </p>
                  </div>
                </div>

                {block.kind !== 'storage' && block.status !== 'Deploying' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSleep(block.id);
                    }}
                    title={isSleeping ? 'Wake service' : 'Pause to save cost'}
                    aria-label={isSleeping ? `Wake ${block.name}` : `Pause ${block.name}`}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors ${
                      isSleeping
                        ? 'border-[#dcd2be] text-stone-500 hover:bg-[#f2ece0] dark:border-[#2c251f] dark:text-stone-400 dark:hover:bg-[#1a1613]'
                        : 'border-transparent text-stone-400 hover:border-[#e6decb] hover:bg-[#f5efe3] hover:text-orange-700 dark:hover:border-[#2e261f] dark:hover:bg-[#1a1511] dark:hover:text-orange-400'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Middle Row */}
              {block.status === 'Deploying' ? (
                <div className="mt-3">
                  <div className="flex items-center justify-between text-[11px] text-orange-700 dark:text-orange-400">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>
                        {block.deployStage === 1
                          ? showTechDetails
                            ? 'Creating AWS resource...'
                            : 'Packing & starting...'
                          : block.deployStage === 2
                            ? showTechDetails
                              ? 'Securing HTTPS...'
                              : 'Adding security padlock...'
                            : 'Opening live link...'}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums">{block.deployStage ?? 1}/3</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#e9e1d2] dark:bg-[#241f1b]">
                    <div
                      className="h-full rounded-full bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.7)] transition-all duration-300"
                      style={{ width: `${((block.deployStage ?? 1) / 3) * 100}%` }}
                    />
                  </div>
                </div>
              ) : xrayMode ? (
                <div className="mt-3 space-y-1">
                  <div
                    className={`flex items-center gap-1.5 text-xs font-medium ${
                      secInfo.riskLevel === 'warn'
                        ? 'text-orange-700 dark:text-orange-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {secInfo.riskLevel === 'warn' ? (
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                    ) : secInfo.exposure.startsWith('Private') ? (
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{secInfo.exposure}</span>
                  </div>
                  <p className="truncate text-[11px] text-stone-500 dark:text-stone-400">
                    {secInfo.detail}
                  </p>
                </div>
              ) : isFileDrop ? (
                <div className="mt-3 flex items-center gap-1.5 text-xs font-medium text-orange-700 dark:text-orange-400">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{showTechDetails ? 'Drop files to upload to S3' : 'Drop files to upload'}</span>
                </div>
              ) : (
                <p className="mt-3 truncate text-xs text-stone-500 dark:text-stone-400">
                  {block.kind === 'storage'
                    ? `${block.files?.length ?? 0} files · Drop files here`
                    : block.idleDays && block.status === 'Live'
                      ? `Unused ${block.idleDays}d — click power to pause`
                      : block.subtitle}
                </p>
              )}

              {/* Bottom Row */}
              <div className="mt-3 flex items-center justify-between border-t border-[#efe7d8] pt-2.5 text-xs dark:border-[#1f1b17]">
                {block.status === 'Live' && (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Live</span>
                  </span>
                )}
                {block.status === 'Deploying' && (
                  <span className="inline-flex items-center gap-1 font-medium text-orange-700 dark:text-orange-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Deploying</span>
                  </span>
                )}
                {block.status === 'Sleeping' && (
                  <span className="inline-flex items-center gap-1 font-medium text-stone-500 dark:text-stone-400">
                    <PauseCircle className="h-3.5 w-3.5" />
                    <span>Sleeping</span>
                  </span>
                )}

                <span className="font-mono text-[11px] font-medium text-stone-700 tabular-nums dark:text-stone-300">
                  ${block.status === 'Sleeping' ? '0.00' : block.monthlyEstimate.toFixed(2)}/mo
                </span>
              </div>
            </div>
          );
        })}

        {/* Wire Labels Overlay (sits above block cards so labels never clip behind nodes) */}
        {wires.map((wire) => {
          const source = blocks.find((b) => b.id === wire.sourceId);
          const target = blocks.find((b) => b.id === wire.targetId);
          if (!source || !target) return null;

          const x1 = source.x + BLOCK_WIDTH;
          const y1 = source.y + BLOCK_HEIGHT / 2;
          const x2 = target.x;
          const y2 = target.y + BLOCK_HEIGHT / 2;
          const midX = (x1 + x2) / 2;
          const midY = (y1 + y2) / 2;
          const isSelected = selectedWireId === wire.id;
          const isTracing = activeTraceWireIds.includes(wire.id);
          const wireLabel = showTechDetails
            ? xrayMode
              ? getWireIamAction(wire.envKey, wire.iamAction)
              : wire.envKey
            : getPlainWireLabel(wire.envKey);

          return (
            <button
              key={`lbl-${wire.id}`}
              type="button"
              style={{ left: midX, top: midY }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectBlock(null);
                onSelectWire(wire.id);
              }}
              className={`pointer-events-auto absolute z-20 -translate-x-1/2 -translate-y-1/2 rounded-md border px-2 py-0.5 text-[10px] font-medium shadow-xs transition-colors whitespace-nowrap ${
                showTechDetails ? 'font-mono' : 'font-sans'
              } ${
                isTracing
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950 dark:text-emerald-200'
                  : xrayMode
                    ? 'border-orange-400 bg-orange-50 text-orange-950 dark:border-orange-500/70 dark:bg-[#1a1008] dark:text-orange-200'
                    : isSelected
                      ? 'border-orange-500 bg-orange-50 text-orange-950 dark:border-orange-500 dark:bg-[#1a1008] dark:text-orange-200'
                      : 'border-[#e4dac5] bg-[#fffdf8]/95 text-stone-700 hover:border-orange-400 hover:text-stone-950 dark:border-[#2c251f] dark:bg-[#0e0d0c]/95 dark:text-stone-300 dark:hover:border-orange-500/70 dark:hover:text-orange-200'
              }`}
            >
              {wireLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}
