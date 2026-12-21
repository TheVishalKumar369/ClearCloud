import { useState } from 'react';
import cloudWorkspaceHeroImg from '../assets/images/cloud_workspace_hero_1797852524414.jpg';
import dockerAppBoxImg from '../assets/images/docker_appbox_diagram_1797852523410.jpg';
import awsTrustBridgeImg from '../assets/images/aws_trust_bridge_1797852525130.jpg';
import zeroLockinExportImg from '../assets/images/zero_lockin_export_1797852521735.jpg';
import { TemplateId } from '../data/canvasTemplates';

/**
 * Resilient editorial visual frame for generated illustrations with automatic SVG fallback.
 */
function IllustratedBanner({
  src,
  alt,
  caption,
  subcaption,
  compact = false,
}: {
  src: string;
  alt: string;
  caption: string;
  subcaption?: string;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <figure className="overflow-hidden rounded-2xl border border-[#e6decb] bg-[#100e0c] dark:border-[#2a221b]">
      <div className={`relative w-full overflow-hidden ${compact ? 'h-32 sm:h-36' : 'h-44 sm:h-56'}`}>
        {!failed ? (
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#171310] via-[#0e0d0c] to-[#1d1208]">
            <svg viewBox="0 0 120 60" className="h-14 w-28 text-orange-400/80" fill="none">
              <rect x="8" y="14" width="28" height="32" rx="6" stroke="currentColor" strokeWidth="1.75" />
              <rect x="46" y="10" width="28" height="40" rx="6" stroke="currentColor" strokeWidth="1.75" />
              <rect x="84" y="14" width="28" height="32" rx="6" stroke="currentColor" strokeWidth="1.75" />
              <path d="M36 30H46M74 30H84" stroke="currentColor" strokeWidth="1.75" strokeDasharray="3 3" />
            </svg>
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090807]/90 via-[#090807]/25 to-transparent"
        />
        <figcaption className="absolute inset-x-0 bottom-0 px-4 py-3 text-left">
          <p className="text-xs font-semibold text-stone-50">{caption}</p>
          {subcaption && (
            <p className="mt-0.5 text-[11px] leading-snug text-stone-300">{subcaption}</p>
          )}
        </figcaption>
      </div>
    </figure>
  );
}

/**
 * Compact node-and-wire SVG preview tailored to each Ready-Made Template card.
 * Helps users visually recognize what parts connect together before clicking Load.
 */
interface MiniNode {
  x: number;
  y: number;
  label: string;
  accent?: boolean;
  icon: 'box' | 'globe' | 'db' | 'file' | 'ai' | 'docs' | 'lock' | 'clock' | 'git' | 'table';
}

const TEMPLATE_VISUALS: Record<
  TemplateId,
  { nodes: MiniNode[]; edges: [number, number][]; includesText: string }
> = {
  'docker-web': {
    nodes: [
      { x: 24, y: 20, label: 'Docker Box', accent: true, icon: 'box' },
      { x: 144, y: 20, label: 'S3 Files', icon: 'file' },
    ],
    edges: [[0, 1]],
    includesText: 'Docker App Box · HTTPS link · Private S3 files',
  },
  'docker-ai': {
    nodes: [
      { x: 10, y: 20, label: 'Chat Box', accent: true, icon: 'box' },
      { x: 86, y: 8, label: 'Bedrock AI', icon: 'ai' },
      { x: 86, y: 34, label: 'Docs RAG', icon: 'docs' },
      { x: 162, y: 20, label: 'S3 PDFs', icon: 'file' },
    ],
    edges: [
      [0, 1],
      [0, 2],
      [2, 3],
    ],
    includesText: 'Docker AI Box · Bedrock · PDF Search · S3',
  },
  'docker-fullstack': {
    nodes: [
      { x: 10, y: 20, label: 'App Box', accent: true, icon: 'box' },
      { x: 96, y: 6, label: 'Postgres', icon: 'db' },
      { x: 96, y: 34, label: 'S3 Files', icon: 'file' },
      { x: 166, y: 20, label: 'Sign-In', icon: 'lock' },
    ],
    edges: [
      [0, 1],
      [0, 2],
      [0, 3],
    ],
    includesText: 'Docker Box · PostgreSQL · Private S3 · Cognito',
  },
  'docker-worker': {
    nodes: [
      { x: 14, y: 20, label: 'Worker Box', accent: true, icon: 'clock' },
      { x: 102, y: 8, label: 'DynamoDB', icon: 'table' },
      { x: 102, y: 34, label: 'S3 Vault', icon: 'file' },
    ],
    edges: [
      [0, 1],
      [0, 2],
    ],
    includesText: 'Private Docker Worker · Fast Table · S3 Storage',
  },
  'docker-github': {
    nodes: [
      { x: 14, y: 20, label: 'GitHub', icon: 'git' },
      { x: 90, y: 20, label: 'Auto Box', accent: true, icon: 'box' },
      { x: 166, y: 20, label: 'S3 Files', icon: 'file' },
    ],
    edges: [
      [0, 1],
      [1, 2],
    ],
    includesText: 'Public GitHub Detect · Docker Box · Private S3',
  },
  fullstack: {
    nodes: [
      { x: 10, y: 20, label: 'Website', accent: true, icon: 'globe' },
      { x: 84, y: 20, label: 'API Server', icon: 'box' },
      { x: 160, y: 8, label: 'Postgres', icon: 'db' },
      { x: 160, y: 34, label: 'S3 Files', icon: 'file' },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [1, 3],
    ],
    includesText: 'Website · App Server · PostgreSQL · Private S3',
  },
  'ai-rag': {
    nodes: [
      { x: 10, y: 20, label: 'Chat UI', accent: true, icon: 'globe' },
      { x: 86, y: 8, label: 'Bedrock', icon: 'ai' },
      { x: 86, y: 34, label: 'Cognito', icon: 'lock' },
      { x: 162, y: 20, label: 'PDF Docs', icon: 'docs' },
    ],
    edges: [
      [0, 1],
      [0, 2],
      [1, 3],
    ],
    includesText: 'Chat UI · Bedrock AI · PDF Search · User Sign-In',
  },
  'online-store': {
    nodes: [
      { x: 10, y: 20, label: 'Shop Web', accent: true, icon: 'globe' },
      { x: 86, y: 20, label: 'Checkout', icon: 'box' },
      { x: 162, y: 8, label: 'Orders DB', icon: 'db' },
      { x: 162, y: 34, label: 'Photos S3', icon: 'file' },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [1, 3],
    ],
    includesText: 'Storefront · Checkout API · Orders DB · Receipts',
  },
  'booking-app': {
    nodes: [
      { x: 10, y: 20, label: 'Booking', accent: true, icon: 'globe' },
      { x: 88, y: 20, label: 'Slots API', icon: 'box' },
      { x: 164, y: 8, label: 'Fast Table', icon: 'table' },
      { x: 164, y: 34, label: 'Reminders', icon: 'clock' },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [1, 3],
    ],
    includesText: 'Booking Site · Slots API · DynamoDB · Reminders',
  },
  'creator-blog': {
    nodes: [
      { x: 18, y: 20, label: 'Portfolio', accent: true, icon: 'globe' },
      { x: 102, y: 20, label: 'Media S3', icon: 'file' },
      { x: 172, y: 20, label: 'Form Task', icon: 'clock' },
    ],
    edges: [
      [0, 1],
      [0, 2],
    ],
    includesText: 'Fast Website · Private Media Folder · Contact Task',
  },
  'restaurant-orders': {
    nodes: [
      { x: 10, y: 20, label: 'Menu Web', accent: true, icon: 'globe' },
      { x: 86, y: 20, label: 'Order API', icon: 'box' },
      { x: 162, y: 8, label: 'Live Queue', icon: 'table' },
      { x: 162, y: 34, label: 'Menu Pics', icon: 'file' },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [1, 3],
    ],
    includesText: 'Menu Website · Order API · Live Queue · Alerts',
  },
  blank: {
    nodes: [
      { x: 42, y: 20, label: 'Add Part', accent: true, icon: 'box' },
      { x: 132, y: 20, label: 'Auto-Wire', icon: 'file' },
    ],
    edges: [[0, 1]],
    includesText: 'Empty canvas — add only the parts you need',
  },
};

function MiniGlyph({ icon, x, y }: { icon: MiniNode['icon']; x: number; y: number }) {
  switch (icon) {
    case 'box':
      return (
        <path
          d={`M${x - 4} ${y - 2}L${x} ${y - 4.5}L${x + 4} ${y - 2}V${y + 2.5}L${x} ${y + 5}L${x - 4} ${y + 2.5}Z M${x} ${y - 4.5}V${y + 5}`}
          stroke="currentColor"
          strokeWidth="1.2"
          fill="none"
          strokeLinejoin="round"
        />
      );
    case 'globe':
      return (
        <g stroke="currentColor" strokeWidth="1.2" fill="none">
          <circle cx={x} cy={y} r="4.2" />
          <path d={`M${x - 4.2} ${y}H${x + 4.2} M${x} ${y - 4.2}C${x + 2} ${y - 1.5},${x + 2} ${y + 1.5},${x} ${y + 4.2}`} />
        </g>
      );
    case 'db':
      return (
        <g stroke="currentColor" strokeWidth="1.2" fill="none">
          <ellipse cx={x} cy={y - 2.6} rx="3.8" ry="1.6" />
          <path d={`M${x - 3.8} ${y - 2.6}V${y + 2.6}C${x - 3.8} ${y + 3.6},${x + 3.8} ${y + 3.6},${x + 3.8} ${y + 2.6}V${y - 2.6}`} />
        </g>
      );
    case 'file':
      return (
        <path
          d={`M${x - 4} ${y - 3}H${x - 1}L${x} ${y - 1.5}H${x + 4}V${y + 3.2}H${x - 4}Z`}
          stroke="currentColor"
          strokeWidth="1.2"
          fill="none"
          strokeLinejoin="round"
        />
      );
    case 'ai':
      return (
        <path
          d={`M${x} ${y - 4.5}L${x + 1.4} ${y - 1.4}L${x + 4.5} ${y}L${x + 1.4} ${y + 1.4}L${x} ${y + 4.5}L${x - 1.4} ${y + 1.4}L${x - 4.5} ${y}L${x - 1.4} ${y - 1.4}Z`}
          stroke="currentColor"
          strokeWidth="1.15"
          fill="none"
          strokeLinejoin="round"
        />
      );
    case 'docs':
      return (
        <g stroke="currentColor" strokeWidth="1.2" fill="none">
          <rect x={x - 3.2} y={y - 4} width="6.4" height="8" rx="1" />
          <path d={`M${x - 1.5} ${y - 1.2}H${x + 1.5} M${x - 1.5} ${y + 1.2}H${x + 1.5}`} />
        </g>
      );
    case 'lock':
      return (
        <g stroke="currentColor" strokeWidth="1.2" fill="none">
          <rect x={x - 3.2} y={y - 0.5} width="6.4" height="4.5" rx="1" />
          <path d={`M${x - 2} ${y - 0.5}V${y - 2.2}A2 2 0 0 1 ${x + 2} ${y - 2.2}V${y - 0.5}`} />
        </g>
      );
    case 'clock':
      return (
        <g stroke="currentColor" strokeWidth="1.2" fill="none">
          <circle cx={x} cy={y} r="4.2" />
          <path d={`M${x} ${y - 2.2}V${y}L${x + 1.8} ${y + 1.2}`} strokeLinecap="round" />
        </g>
      );
    case 'git':
      return (
        <g stroke="currentColor" strokeWidth="1.2" fill="none">
          <circle cx={x - 2.2} cy={y - 2.5} r="1.4" />
          <circle cx={x - 2.2} cy={y + 2.5} r="1.4" />
          <circle cx={x + 2.4} cy={y} r="1.4" />
          <path d={`M${x - 2.2} ${y - 1.1}V${y + 1.1} M${x - 0.8} ${y - 2}L${x + 1.2} ${y - 0.5}`} />
        </g>
      );
    case 'table':
      return (
        <g stroke="currentColor" strokeWidth="1.2" fill="none">
          <rect x={x - 4} y={y - 3.5} width="8" height="7" rx="1" />
          <path d={`M${x - 4} ${y - 0.5}H${x + 4} M${x} ${y - 3.5}V${y + 3.5}`} />
        </g>
      );
  }
}

export function TemplateMiniDiagram({
  templateId,
  showCaption = true,
}: {
  templateId: TemplateId;
  showCaption?: boolean;
}) {
  const visual = TEMPLATE_VISUALS[templateId] ?? TEMPLATE_VISUALS.fullstack;
  const nodeW = 62;
  const nodeH = 22;

  return (
    <div className="mb-3 w-full">
      <div className="overflow-hidden rounded-xl border border-[#ece3d1] bg-[#f7f2e8]/85 px-2 py-2 dark:border-[#231e19] dark:bg-[#0b0a09]">
        <svg
          viewBox="0 0 236 62"
          className="h-14 w-full"
          role="img"
          aria-label={`Visual layout: ${visual.includesText}`}
        >
          {/* Subtle architectural dot grid */}
          <defs>
            <pattern id={`tpl-grid-${templateId}`} width="16" height="16" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="0.7" className="fill-stone-400/30 dark:fill-orange-300/15" />
            </pattern>
          </defs>
          <rect width="236" height="62" fill={`url(#tpl-grid-${templateId})`} />

          {/* Connecting Wires */}
          {visual.edges.map(([fromIdx, toIdx], idx) => {
            const a = visual.nodes[fromIdx];
            const b = visual.nodes[toIdx];
            if (!a || !b) return null;
            const x1 = a.x + nodeW;
            const y1 = a.y + nodeH / 2;
            const x2 = b.x;
            const y2 = b.y + nodeH / 2;
            const mx = (x1 + x2) / 2;
            return (
              <path
                key={idx}
                d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                fill="none"
                stroke="#f97316"
                strokeOpacity="0.65"
                strokeWidth="1.5"
                strokeDasharray="3 2.5"
              />
            );
          })}

          {/* Service Nodes */}
          {visual.nodes.map((node, idx) => (
            <g key={idx}>
              <rect
                x={node.x}
                y={node.y}
                width={nodeW}
                height={nodeH}
                rx="6"
                className={
                  node.accent
                    ? 'fill-orange-500/15 stroke-orange-500/80 dark:fill-orange-500/20 dark:stroke-orange-400/90'
                    : 'fill-[#fffdf8] stroke-[#d9ceb8] dark:fill-[#161311] dark:stroke-[#322921]'
                }
                strokeWidth="1.1"
              />
              <g
                className={
                  node.accent
                    ? 'text-orange-700 dark:text-orange-400'
                    : 'text-stone-600 dark:text-stone-300'
                }
              >
                <MiniGlyph icon={node.icon} x={node.x + 11} y={node.y + nodeH / 2} />
              </g>
              <text
                x={node.x + 19}
                y={node.y + 14}
                className={
                  node.accent
                    ? 'fill-orange-950 text-[7.5px] font-semibold dark:fill-orange-200'
                    : 'fill-stone-700 text-[7.5px] font-medium dark:fill-stone-300'
                }
              >
                {node.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
      {showCaption && (
        <p className="mt-1.5 truncate text-[10.5px] text-stone-500 dark:text-stone-400">
          {visual.includesText}
        </p>
      )}
    </div>
  );
}

/**
 * Compact vertical visual guide for the Simple Steps left sidebar so beginners always see how it flows.
 */
export function SimpleStepsFlowSvg({ activeStep }: { activeStep: 'start' | 'build' | 'launch' }) {
  const stepIndex = activeStep === 'start' ? 0 : activeStep === 'build' ? 1 : 2;
  const rows = [
    { label: 'Pick a starter', note: 'Pre-wired safely' },
    { label: 'Tune your parts', note: '1-click add & pause' },
    { label: 'Launch or export', note: 'AWS or Docker pack' },
  ];

  return (
    <div className="my-5 rounded-xl border border-[#e6decb] bg-[#fbf7ee]/80 p-3.5 dark:border-[#221d18] dark:bg-[#12100e]">
      <p className="text-[11px] font-semibold text-stone-800 dark:text-stone-200">
        How it works
      </p>
      <p className="mt-0.5 text-[11px] leading-snug text-stone-500 dark:text-stone-400">
        Design for $0 — export files or connect AWS only when ready.
      </p>
      <svg viewBox="0 0 184 118" className="mt-3 w-full" aria-hidden="true">
        {/* Vertical connector */}
        <line
          x1="15"
          y1="20"
          x2="15"
          y2="98"
          className="stroke-[#dfd5c1] dark:stroke-[#2b231c]"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
        {rows.map((r, idx) => {
          const cy = 18 + idx * 40;
          const active = idx === stepIndex;
          const done = idx < stepIndex;
          return (
            <g key={r.label}>
              <circle
                cx="15"
                cy={cy}
                r="10"
                className={
                  active
                    ? 'fill-orange-600 dark:fill-orange-500'
                    : done
                      ? 'fill-emerald-600/20 stroke-emerald-500'
                      : 'fill-[#f2ece0] stroke-[#d6c9b0] dark:fill-[#1a1613] dark:stroke-[#322921]'
                }
                strokeWidth={active ? 0 : 1.2}
              />
              {done ? (
                <path
                  d={`M11.5 ${cy}L14 ${cy + 2.5}L18.5 ${cy - 2.5}`}
                  stroke="#10b981"
                  strokeWidth="1.6"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : (
                <text
                  x="15"
                  y={cy + 3.5}
                  textAnchor="middle"
                  className={
                    active
                      ? 'fill-white text-[9px] font-bold dark:fill-black'
                      : 'fill-stone-600 text-[9px] font-semibold dark:fill-stone-400'
                  }
                >
                  {idx + 1}
                </text>
              )}
              <text
                x="34"
                y={cy - 1}
                className={
                  active
                    ? 'fill-stone-950 text-[10.5px] font-semibold dark:fill-orange-200'
                    : 'fill-stone-700 text-[10px] font-medium dark:fill-stone-300'
                }
              >
                {r.label}
              </text>
              <text
                x="34"
                y={cy + 11}
                className="fill-stone-500 text-[8.5px] dark:fill-stone-500"
              >
                {r.note}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Clean 3-node workflow SVG + visual card for the Download & Run Anywhere drawer.
 */
export function ExportFlowVisual({
  tab,
  showTechDetails,
  showBanner = true,
}: {
  tab: 'docker' | 'cli' | 'terraform';
  showTechDetails: boolean;
  showBanner?: boolean;
}) {
  const steps =
    tab === 'docker'
      ? [
          { title: 'Your Code', sub: 'Any app folder' },
          { title: 'Docker Box', sub: 'Packed & locked' },
          { title: 'Run Anywhere', sub: 'Laptop or AWS' },
        ]
      : tab === 'cli'
        ? [
            { title: 'Your Design', sub: 'Blocks & wires' },
            { title: 'Cloud Script', sub: '1 bash file' },
            { title: 'Your AWS', sub: 'You run it' },
          ]
        : [
            { title: 'Visual Map', sub: 'Full architecture' },
            { title: 'main.tf', sub: 'Terraform HCL' },
            { title: 'Prod AWS', sub: 'Repeatable deploy' },
          ];

  return (
    <div className="space-y-3">
      {showBanner && tab === 'docker' && (
        <IllustratedBanner
          src={dockerAppBoxImg}
          alt="Docker App Box packaging application modules safely onto AWS"
          caption={
            showTechDetails
              ? 'OCI Docker Image → Private ECR & AWS App Runner'
              : 'One tidy App Box — runs identically on your laptop or AWS'
          }
          subcaption="No manual Dockerfiles or server setup required."
          compact
        />
      )}

      {showBanner && tab === 'terraform' && (
        <IllustratedBanner
          src={zeroLockinExportImg}
          alt="Portable cloud blueprints flowing to both local laptop and AWS cloud"
          caption="100% Standard Files — Zero Lock-In"
          subcaption="Export clean Terraform blueprints you own and run in your own AWS account."
          compact
        />
      )}

      <div className="rounded-xl border border-[#e6decb] bg-[#fbf7ee]/90 px-3 py-2.5 dark:border-[#24201c] dark:bg-[#110f0d]">
        <svg
          viewBox="0 0 340 58"
          className="h-14 w-full"
          role="img"
          aria-label={`${steps[0].title} to ${steps[1].title} to ${steps[2].title}`}
        >
          {/* Arrows */}
          <path
            d="M104 29H122 M118 25L122 29L118 33 M220 29H238 M234 25L238 29L234 33"
            stroke="#f97316"
            strokeWidth="1.6"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {steps.map((s, idx) => {
            const x = idx * 116 + 4;
            const isMid = idx === 1;
            return (
              <g key={s.title}>
                <rect
                  x={x}
                  y="7"
                  width="98"
                  height="44"
                  rx="9"
                  className={
                    isMid
                      ? 'fill-orange-500/14 stroke-orange-500/80 dark:fill-orange-500/18 dark:stroke-orange-400'
                      : 'fill-[#fffdf8] stroke-[#dfd5c1] dark:fill-[#171411] dark:stroke-[#2d251e]'
                  }
                  strokeWidth="1.1"
                />
                <text
                  x={x + 49}
                  y="25"
                  textAnchor="middle"
                  className={
                    isMid
                      ? 'fill-orange-950 text-[10px] font-semibold dark:fill-orange-200'
                      : 'fill-stone-900 text-[10px] font-semibold dark:fill-stone-100'
                  }
                >
                  {s.title}
                </text>
                <text
                  x={x + 49}
                  y="39"
                  textAnchor="middle"
                  className="fill-stone-500 text-[8.5px] dark:fill-stone-400"
                >
                  {s.sub}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/**
 * Visual trust diagram explaining how AWS Cross-Account Temporary Pass works with zero passwords.
 */
export function AwsTrustMiniDiagram({ compact = false }: { compact?: boolean }) {
  return (
    <div className="space-y-3">
      {!compact && (
        <IllustratedBanner
          src={awsTrustBridgeImg}
          alt="Temporary glowing security pass connecting MyClearCloud safely to a locked AWS vault"
          caption="Temporary 1-Hour AWS Pass — Zero Passwords Shared"
          subcaption="AWS issues short-lived role tokens with a unique External ID. Delete the stack anytime to revoke access instantly."
          compact
        />
      )}
      <div className="rounded-xl border border-[#e6decb] bg-[#fbf7ee]/90 px-3 py-2.5 dark:border-[#24201c] dark:bg-[#110f0d]">
        <svg
          viewBox="0 0 420 68"
          className="h-16 w-full"
          role="img"
          aria-label="MyClearCloud connects to Your AWS Account using a temporary 1-hour IAM Role pass with 1-click revoke"
        >
          {/* Left box: MyClearCloud */}
          <rect
            x="4"
            y="10"
            width="116"
            height="48"
            rx="10"
            className="fill-[#fffdf8] stroke-[#dfd5c1] dark:fill-[#161311] dark:stroke-[#2e261f]"
            strokeWidth="1.2"
          />
          <text x="62" y="30" textAnchor="middle" className="fill-stone-950 text-[10.5px] font-semibold dark:fill-stone-100">
            MyClearCloud
          </text>
          <text x="62" y="45" textAnchor="middle" className="fill-stone-500 text-[8.5px] dark:fill-stone-400">
            Never stores keys
          </text>

          {/* Center Bridge: Temporary Pass */}
          <line x1="120" y1="34" x2="152" y2="34" stroke="#f97316" strokeWidth="1.6" strokeDasharray="3 3" />
          <line x1="268" y1="34" x2="296" y2="34" stroke="#10b981" strokeWidth="1.6" strokeDasharray="3 3" />
          <path d="M292 30L297 34L292 38" stroke="#10b981" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />

          <rect
            x="152"
            y="12"
            width="116"
            height="44"
            rx="9"
            className="fill-orange-500/14 stroke-orange-500/80 dark:fill-orange-500/18 dark:stroke-orange-400"
            strokeWidth="1.2"
          />
          <text x="210" y="30" textAnchor="middle" className="fill-orange-950 text-[9.5px] font-semibold dark:fill-orange-200">
            1-Hour Temp Pass
          </text>
          <text x="210" y="43" textAnchor="middle" className="fill-orange-800/90 text-[8px] dark:fill-orange-300/90">
            Unique External ID
          </text>

          {/* Right box: Your AWS Account */}
          <rect
            x="300"
            y="10"
            width="116"
            height="48"
            rx="10"
            className="fill-emerald-500/10 stroke-emerald-600/50 dark:fill-emerald-500/12 dark:stroke-emerald-500/55"
            strokeWidth="1.2"
          />
          <text x="358" y="30" textAnchor="middle" className="fill-emerald-950 text-[10.5px] font-semibold dark:fill-emerald-200">
            Your AWS Vault
          </text>
          <text x="358" y="45" textAnchor="middle" className="fill-emerald-800/85 text-[8.5px] dark:fill-emerald-300/85">
            1-click revoke anytime
          </text>
        </svg>
      </div>
    </div>
  );
}

/**
 * Rich visual hero/diagram block for every chapter of the standalone Docs page.
 */
export function DocsChapterVisual({
  sectionId,
  isTech,
}: {
  sectionId:
    | 'getting-started'
    | 'app-boxes'
    | 'services'
    | 'connections-testing'
    | 'aws-trust'
    | 'export-no-connect'
    | 'security-guardrails'
    | 'billing-budgets'
    | 'faq';
  isTech: boolean;
}) {
  if (sectionId === 'getting-started') {
    return (
      <div className="space-y-3">
        <IllustratedBanner
          src={cloudWorkspaceHeroImg}
          alt="MyClearCloud visual building blocks connected safely on a dark architectural grid"
          caption={
            isTech
              ? 'Unified State Graph: Guided Mode & Interactive Canvas Share Live AWS Blueprints'
              : 'Build visually or follow 3 simple steps — both update the same app live'
          }
          subcaption="Switch between Simple Steps and Visual Map anytime without losing your progress."
        />
        <div className="rounded-xl border border-[#e6decb] bg-[#fbf7ee] p-3.5 dark:border-[#24201c] dark:bg-[#12100e]">
          <svg viewBox="0 0 540 82" className="w-full" role="img" aria-label="Comparison between Simple Steps and Visual Map synced to the same app">
            <rect x="6" y="10" width="166" height="62" rx="10" className="fill-[#fffdf8] stroke-[#dfd5c1] dark:fill-[#171411] dark:stroke-[#2e261f]" strokeWidth="1.2" />
            <text x="20" y="31" className="fill-orange-700 text-[10px] font-semibold dark:fill-orange-400">Simple Steps</text>
            <text x="20" y="47" className="fill-stone-800 text-[9.5px] font-medium dark:fill-stone-200">01 Pick → 02 Tune → 03 Launch</text>
            <text x="20" y="61" className="fill-stone-500 text-[8.5px] dark:fill-stone-400">Best for beginners & quick starts</text>

            <path d="M178 41H214 M210 37L215 41L210 45 M182 37L177 41L182 45" stroke="#f97316" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />

            <rect x="220" y="16" width="100" height="50" rx="10" className="fill-orange-500/14 stroke-orange-500/80 dark:fill-orange-500/18 dark:stroke-orange-400" strokeWidth="1.2" />
            <text x="270" y="38" textAnchor="middle" className="fill-orange-950 text-[10px] font-bold dark:fill-orange-200">Same App</text>
            <text x="270" y="52" textAnchor="middle" className="fill-orange-800/90 text-[8.5px] dark:fill-orange-300">Auto-saved live</text>

            <path d="M326 41H362 M358 37L363 41L358 45 M330 37L325 41L330 45" stroke="#f97316" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />

            <rect x="368" y="10" width="166" height="62" rx="10" className="fill-[#fffdf8] stroke-[#dfd5c1] dark:fill-[#171411] dark:stroke-[#2e261f]" strokeWidth="1.2" />
            <text x="382" y="31" className="fill-orange-700 text-[10px] font-semibold dark:fill-orange-400">Visual Map</text>
            <text x="382" y="47" className="fill-stone-800 text-[9.5px] font-medium dark:fill-stone-200">Drag cards, drop files & wire</text>
            <text x="382" y="61" className="fill-stone-500 text-[8.5px] dark:fill-stone-400">See every connection at a glance</text>
          </svg>
        </div>
      </div>
    );
  }

  if (sectionId === 'app-boxes') {
    return (
      <div className="space-y-3">
        <IllustratedBanner
          src={dockerAppBoxImg}
          alt="Docker App Box illustration showing modular app code inside a sealed container launching onto AWS"
          caption={
            isTech
              ? 'Multi-Stage Dockerfile + Compose v3.9 + Private ECR + AWS App Runner'
              : 'Think of an App Box (Docker) as a sealed travel box for your app'
          }
          subcaption="Pack your website, AI chatbot, or GitHub project once — run it identically on your laptop or live on AWS."
        />
        <ExportFlowVisual tab="docker" showTechDetails={isTech} showBanner={false} />
      </div>
    );
  }

  if (sectionId === 'aws-trust') {
    return <AwsTrustMiniDiagram />;
  }

  if (sectionId === 'export-no-connect') {
    return (
      <div className="space-y-3">
        <IllustratedBanner
          src={zeroLockinExportImg}
          alt="Standard Docker, AWS CLI, and Terraform blueprints flowing to laptop and cloud"
          caption={
            isTech
              ? 'Deterministic Client-Side IaC Exports — Zero Proprietary Agents'
              : 'No AWS connection needed — download standard files you own forever'
          }
          subcaption="Take your Docker Pack, Cloud Script, or Terraform blueprint anywhere with zero lock-in."
        />
        <div className="rounded-xl border border-[#e6decb] bg-[#fbf7ee] p-3.5 dark:border-[#24201c] dark:bg-[#12100e]">
          <svg viewBox="0 0 540 76" className="w-full" role="img" aria-label="Three portable export formats: Docker Pack, Cloud Script, and Pro Terraform Blueprint">
            {[
              { x: 6, title: 'Docker Pack (Free)', sub: 'setup-app-box.sh · Compose', accent: true },
              { x: 186, title: 'Cloud Script (Free)', sub: 'myclearcloud-stack.sh · CLI', accent: false },
              { x: 366, title: 'Pro Blueprint', sub: 'main.tf · Terraform HCL', accent: false },
            ].map((card) => (
              <g key={card.title}>
                <rect
                  x={card.x}
                  y="10"
                  width="168"
                  height="56"
                  rx="10"
                  className={
                    card.accent
                      ? 'fill-orange-500/12 stroke-orange-500/80 dark:fill-orange-500/16 dark:stroke-orange-400'
                      : 'fill-[#fffdf8] stroke-[#dfd5c1] dark:fill-[#171411] dark:stroke-[#2e261f]'
                  }
                  strokeWidth="1.2"
                />
                <text x={card.x + 84} y="34" textAnchor="middle" className="fill-stone-950 text-[10.5px] font-semibold dark:fill-stone-100">
                  {card.title}
                </text>
                <text x={card.x + 84} y="50" textAnchor="middle" className="fill-stone-500 text-[9px] dark:fill-stone-400">
                  {card.sub}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>
    );
  }

  if (sectionId === 'services') {
    return (
      <div className="rounded-xl border border-[#e6decb] bg-[#fbf7ee] p-4 dark:border-[#24201c] dark:bg-[#12100e]">
        <p className="mb-2.5 text-xs font-semibold text-stone-900 dark:text-stone-100">
          {isTech ? '3-Layer Serverless AWS Architecture Map' : 'How the 10 building blocks fit together'}
        </p>
        <svg viewBox="0 0 540 108" className="w-full" role="img" aria-label="Three layers of MyClearCloud services: Front Door, Brains and AI, and Private Vaults">
          {/* Layer 1 */}
          <rect x="6" y="8" width="154" height="92" rx="10" className="fill-orange-500/10 stroke-orange-500/60 dark:fill-orange-500/12 dark:stroke-orange-400/70" strokeWidth="1.2" />
          <text x="18" y="27" className="fill-orange-800 text-[10px] font-bold dark:fill-orange-300">1. Front Door</text>
          <text x="18" y="47" className="fill-stone-800 text-[9.5px] dark:fill-stone-200">• Website (CloudFront)</text>
          <text x="18" y="64" className="fill-stone-800 text-[9.5px] dark:fill-stone-200">• App Box (Docker)</text>
          <text x="18" y="84" className="fill-stone-500 text-[8.5px] dark:fill-stone-400">Fast HTTPS for visitors</text>

          <path d="M164 54H186 M182 50L187 54L182 58" stroke="#f97316" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />

          {/* Layer 2 */}
          <rect x="192" y="8" width="156" height="92" rx="10" className="fill-[#fffdf8] stroke-[#dfd5c1] dark:fill-[#171411] dark:stroke-[#2e261f]" strokeWidth="1.2" />
          <text x="204" y="27" className="fill-stone-950 text-[10px] font-bold dark:fill-stone-100">2. Logic &amp; AI</text>
          <text x="204" y="45" className="fill-stone-800 text-[9.5px] dark:fill-stone-200">• App Server (API)</text>
          <text x="204" y="60" className="fill-stone-800 text-[9.5px] dark:fill-stone-200">• Task (Lambda)</text>
          <text x="204" y="75" className="fill-stone-800 text-[9.5px] dark:fill-stone-200">• AI (Bedrock) + RAG</text>
          <text x="204" y="90" className="fill-stone-500 text-[8.5px] dark:fill-stone-400">Actions &amp; smart answers</text>

          <path d="M352 54H374 M370 50L375 54L370 58" stroke="#f97316" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />

          {/* Layer 3 */}
          <rect x="380" y="8" width="154" height="92" rx="10" className="fill-emerald-500/8 stroke-emerald-600/45 dark:fill-emerald-500/10 dark:stroke-emerald-500/45" strokeWidth="1.2" />
          <text x="392" y="27" className="fill-emerald-900 text-[10px] font-bold dark:fill-emerald-300">3. Private Data</text>
          <text x="392" y="45" className="fill-stone-800 text-[9.5px] dark:fill-stone-200">• File Storage (S3)</text>
          <text x="392" y="60" className="fill-stone-800 text-[9.5px] dark:fill-stone-200">• Database (Postgres)</text>
          <text x="392" y="75" className="fill-stone-800 text-[9.5px] dark:fill-stone-200">• DynamoDB + Cognito</text>
          <text x="392" y="90" className="fill-emerald-800/80 text-[8.5px] dark:fill-emerald-400/80">Encrypted &amp; locked</text>
        </svg>
      </div>
    );
  }

  if (sectionId === 'connections-testing') {
    return (
      <div className="rounded-xl border border-[#e6decb] bg-[#fbf7ee] p-4 dark:border-[#24201c] dark:bg-[#12100e]">
        <p className="mb-2.5 text-xs font-semibold text-stone-900 dark:text-stone-100">
          {isTech ? 'Deterministic IAM Wiring & End-to-End Request Trace' : 'How 1-Click Live Journey Testing traces your app'}
        </p>
        <svg viewBox="0 0 540 84" className="w-full" role="img" aria-label="Request trace flowing from Visitor to Website to App Box to Private Storage with checkmarks">
          {[
            { x: 6, title: 'Visitor Clicks', sub: 'Upload / Checkout', ok: true },
            { x: 142, title: 'Website / Box', sub: 'HTTPS Verified', ok: true },
            { x: 278, title: 'Auto-Wired IAM', sub: 'Least-privilege', ok: true },
            { x: 414, title: 'S3 / Database', sub: 'Saved Privately', ok: true },
          ].map((node, idx) => (
            <g key={node.title}>
              {idx > 0 && (
                <path
                  d={`M${node.x - 16} 42H${node.x - 2} M${node.x - 6} 38L${node.x - 2} 42L${node.x - 6} 46`}
                  stroke="#10b981"
                  strokeWidth="1.6"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              <rect
                x={node.x}
                y="14"
                width="120"
                height="56"
                rx="10"
                className="fill-[#fffdf8] stroke-[#dfd5c1] dark:fill-[#171411] dark:stroke-[#2e261f]"
                strokeWidth="1.2"
              />
              <circle cx={node.x + 104} cy="26" r="6" className="fill-emerald-500/20" />
              <path
                d={`M${node.x + 101.5} 26L${node.x + 103.5} 28L${node.x + 107} 24`}
                stroke="#10b981"
                strokeWidth="1.4"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <text x={node.x + 12} y="37" className="fill-stone-950 text-[10px] font-semibold dark:fill-stone-100">
                {node.title}
              </text>
              <text x={node.x + 12} y="53" className="fill-stone-500 text-[8.5px] dark:fill-stone-400">
                {node.sub}
              </text>
            </g>
          ))}
        </svg>
      </div>
    );
  }

  if (sectionId === 'security-guardrails') {
    return (
      <div className="rounded-xl border border-[#e6decb] bg-[#fbf7ee] p-4 dark:border-[#24201c] dark:bg-[#12100e]">
        <p className="mb-2.5 text-xs font-semibold text-stone-900 dark:text-stone-100">
          {isTech ? 'Two-Tier Protection: Automatic Posture Checks + Typed High-Risk Gates' : 'Two layers of built-in safety'}
        </p>
        <svg viewBox="0 0 540 86" className="w-full" role="img" aria-label="Automatic 1-click safety fixes paired with manual confirmation for risky actions">
          <rect x="6" y="10" width="256" height="66" rx="10" className="fill-emerald-500/8 stroke-emerald-600/45 dark:fill-emerald-500/10 dark:stroke-emerald-500/50" strokeWidth="1.2" />
          <text x="22" y="31" className="fill-emerald-900 text-[10.5px] font-bold dark:fill-emerald-300">Automatic Safety Checks (X-Ray)</text>
          <text x="22" y="48" className="fill-stone-700 text-[9px] dark:fill-stone-300">Detects public folders, missing CORS &amp; AI filters</text>
          <text x="22" y="63" className="fill-emerald-800 text-[9px] font-semibold dark:fill-emerald-400">→ Fixed safely in 1 click</text>

          <rect x="278" y="10" width="256" height="66" rx="10" className="fill-orange-500/10 stroke-orange-500/65 dark:fill-orange-500/12 dark:stroke-orange-400/75" strokeWidth="1.2" />
          <text x="294" y="31" className="fill-orange-900 text-[10.5px] font-bold dark:fill-orange-300">Manual Confirmation Gate</text>
          <text x="294" y="48" className="fill-stone-700 text-[9px] dark:fill-stone-300">Deleting databases or making private parts public</text>
          <text x="294" y="63" className="fill-orange-800 text-[9px] font-semibold dark:fill-orange-400">→ Requires typing a safety confirmation word</text>
        </svg>
      </div>
    );
  }

  if (sectionId === 'billing-budgets') {
    return (
      <div className="rounded-xl border border-[#e6decb] bg-[#fbf7ee] p-4 dark:border-[#24201c] dark:bg-[#12100e]">
        <p className="mb-2.5 text-xs font-semibold text-stone-900 dark:text-stone-100">
          {isTech ? 'Live Spend Forecast, Pause ($0/mo) & Server-Verified Billing' : 'Stay in control of cloud spending at every step'}
        </p>
        <svg viewBox="0 0 540 82" className="w-full" role="img" aria-label="Budget cap presets, 1-click pause to $0, and secure verified billing">
          {[
            { x: 6, title: 'Live Budget Cap', sub: 'Pick $10–$150 limit; instant alerts', accent: false },
            { x: 186, title: '1-Click Pause ($0)', sub: 'Sleep idle boxes & wake anytime', accent: true },
            { x: 366, title: 'Solo Free Forever', sub: 'Upgrade only for Pro / Team extras', accent: false },
          ].map((c) => (
            <g key={c.title}>
              <rect
                x={c.x}
                y="10"
                width="168"
                height="62"
                rx="10"
                className={
                  c.accent
                    ? 'fill-orange-500/12 stroke-orange-500/75 dark:fill-orange-500/15 dark:stroke-orange-400'
                    : 'fill-[#fffdf8] stroke-[#dfd5c1] dark:fill-[#171411] dark:stroke-[#2e261f]'
                }
                strokeWidth="1.2"
              />
              <text x={c.x + 84} y="35" textAnchor="middle" className="fill-stone-950 text-[10.5px] font-semibold dark:fill-stone-100">
                {c.title}
              </text>
              <text x={c.x + 84} y="52" textAnchor="middle" className="fill-stone-500 text-[8.5px] dark:fill-stone-400">
                {c.sub}
              </text>
            </g>
          ))}
        </svg>
      </div>
    );
  }

  // FAQ quick decision map
  return (
    <div className="rounded-xl border border-[#e6decb] bg-[#fbf7ee] p-4 dark:border-[#24201c] dark:bg-[#12100e]">
      <p className="mb-2.5 text-xs font-semibold text-stone-900 dark:text-stone-100">
        Quick Start Decision Path
      </p>
      <svg viewBox="0 0 540 78" className="w-full" role="img" aria-label="Design free, then either download Docker pack without AWS or connect Read-Only AWS">
        <rect x="6" y="14" width="144" height="50" rx="10" className="fill-[#fffdf8] stroke-[#dfd5c1] dark:fill-[#171411] dark:stroke-[#2e261f]" strokeWidth="1.2" />
        <text x="78" y="35" textAnchor="middle" className="fill-stone-950 text-[10px] font-semibold dark:fill-stone-100">Just Exploring?</text>
        <text x="78" y="50" textAnchor="middle" className="fill-stone-500 text-[8.5px] dark:fill-stone-400">Practice Mode ($0 AWS)</text>

        <path d="M154 39H184 M180 35L185 39L180 43" stroke="#f97316" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />

        <rect x="190" y="14" width="156" height="50" rx="10" className="fill-orange-500/12 stroke-orange-500/75 dark:fill-orange-500/16 dark:stroke-orange-400" strokeWidth="1.2" />
        <text x="268" y="35" textAnchor="middle" className="fill-orange-950 text-[10px] font-semibold dark:fill-orange-200">Want Zero Connect?</text>
        <text x="268" y="50" textAnchor="middle" className="fill-orange-800/90 text-[8.5px] dark:fill-orange-300">Download Docker Pack</text>

        <path d="M350 39H380 M376 35L381 39L376 43" stroke="#10b981" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />

        <rect x="386" y="14" width="148" height="50" rx="10" className="fill-emerald-500/10 stroke-emerald-600/50 dark:fill-emerald-500/12 dark:stroke-emerald-500/50" strokeWidth="1.2" />
        <text x="460" y="35" textAnchor="middle" className="fill-emerald-950 text-[10px] font-semibold dark:fill-emerald-200">Ready for AWS?</text>
        <text x="460" y="50" textAnchor="middle" className="fill-emerald-800/85 text-[8.5px] dark:fill-emerald-300">Start Read-Only Audit</text>
      </svg>
    </div>
  );
}
