import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Box,
  CheckCircle2,
  Code2,
  Compass,
  Cpu,
  CreditCard,
  Database,
  Download,
  FolderOpen,
  Globe,
  HelpCircle,
  KeyRound,
  Layers,
  Link2,
  Lock,
  Moon,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Sun,
  Table2,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import { ClearCloudLogo } from './ClearCloudLogo';
import { LegalModal, LegalTab } from './LegalModal';
import { DocsChapterVisual } from './VisualDiagrams';

export type DocsSectionId =
  | 'getting-started'
  | 'app-boxes'
  | 'services'
  | 'connections-testing'
  | 'aws-trust'
  | 'export-no-connect'
  | 'security-guardrails'
  | 'billing-budgets'
  | 'faq';

interface DocsSection {
  id: DocsSectionId;
  title: string;
  shortLabel: string;
  icon: typeof BookOpen;
  tagline: string;
  simpleSummary: string;
  simplePoints: { heading: string; body: string }[];
  techSummary: string;
  techPoints: { heading: string; body: string }[];
  techCode?: { label: string; snippet: string };
}

const SERVICE_REFERENCE: {
  friendly: string;
  aws: string;
  icon: typeof Box;
  simpleRole: string;
  techSpec: string;
}[] = [
  {
    friendly: 'App Box (Docker)',
    aws: 'Docker · AWS App Runner & ECR',
    icon: Box,
    simpleRole:
      'Packs your app or GitHub project into a sealed container so it runs anywhere or live on AWS.',
    techSpec:
      'Multi-stage OCI image (Node 22 / Python 3.12 / Nginx / Repo Dockerfile) pushed to private ECR & run on App Runner with HTTPS.',
  },
  {
    friendly: 'Website (CloudFront)',
    aws: 'Amazon S3 + CloudFront CDN',
    icon: Globe,
    simpleRole: 'Fast public web pages with automatic HTTPS security padlock worldwide.',
    techSpec:
      'Static origin on private S3 bucket fronted by CloudFront distribution with TLS 1.2+ edge termination.',
  },
  {
    friendly: 'App Server (API)',
    aws: 'AWS App Runner',
    icon: Server,
    simpleRole: 'Handles forms, checkouts, webhooks, and custom server rules automatically.',
    techSpec:
      'Managed container HTTP service with health checks, auto-scaling concurrency, and injected runtime env vars.',
  },
  {
    friendly: 'File Storage (S3)',
    aws: 'Amazon S3',
    icon: FolderOpen,
    simpleRole: 'Private encrypted folder for photos, PDFs, and uploads with expiring share links.',
    techSpec:
      'SSE-S3 encrypted bucket, BlockPublicAcls enabled by default, configurable browser CORS, pre-signed 1h GET URLs.',
  },
  {
    friendly: 'Database (PostgreSQL)',
    aws: 'Amazon Aurora Serverless v2',
    icon: Database,
    simpleRole: 'Structured main records for customers, orders, bookings, and accounts.',
    techSpec:
      'Private relational PostgreSQL cluster with TLS connection string injection (DATABASE_URL) & zero public IP.',
  },
  {
    friendly: 'Background Task (Lambda)',
    aws: 'AWS Lambda',
    icon: Zap,
    simpleRole: 'Runs quick automations like sending emails, alerts, or nightly cleanups.',
    techSpec:
      'Serverless event-driven function; supports Auto-Sleep via ReservedConcurrentExecutions = 0.',
  },
  {
    friendly: 'AI Assistant (Bedrock)',
    aws: 'Amazon Bedrock',
    icon: Cpu,
    simpleRole: 'Private AI helper (Claude 3.7, Nova Pro, Llama 3.3) with built-in privacy filters.',
    techSpec:
      'Serverless foundation model invocation with Bedrock Guardrails (PII redaction + prompt-injection blocking).',
  },
  {
    friendly: 'Docs Search (AI RAG)',
    aws: 'Bedrock Knowledge Bases',
    icon: BookOpen,
    simpleRole: 'Lets your AI answer questions accurately from your own uploaded PDFs & guides.',
    techSpec:
      'Managed chunking, embedding, and vector retrieval wired from private S3 document buckets to Bedrock.',
  },
  {
    friendly: 'User Sign-In (Cognito)',
    aws: 'Amazon Cognito',
    icon: KeyRound,
    simpleRole: 'Email/password and Google login built in without writing auth code.',
    techSpec: 'OIDC / OAuth 2.0 User Pool issuing signed JWTs with COGNITO_USER_POOL_ID wiring.',
  },
  {
    friendly: 'Fast Table (DynamoDB)',
    aws: 'Amazon DynamoDB',
    icon: Table2,
    simpleRole: 'Ultra-fast storage for chat messages, shopping carts, sessions, and quick lists.',
    techSpec:
      'Pay-per-request NoSQL table (single-digit ms p99) with least-privilege DynamoDB read/write IAM scope.',
  },
];

const DOCS_SECTIONS: DocsSection[] = [
  {
    id: 'getting-started',
    title: 'Getting Started: Simple Steps vs. Visual Map',
    shortLabel: 'Getting Started',
    icon: Compass,
    tagline: 'Build your cloud setup in plain English or drag blocks on an interactive map.',
    simpleSummary:
      'MyClearCloud gives you two ways to work on the exact same app—switch between them anytime without losing a single change.',
    simplePoints: [
      {
        heading: 'Simple Steps (Recommended for Beginners)',
        body: 'Follow 3 clear steps: Step 01 picks a ready-made starter (Shop, Booking, AI Assistant, or Docker App Box). Step 02 lets you add, pause, or adjust parts with simple buttons. Step 03 runs safety checks and helps you connect AWS or download your files.',
      },
      {
        heading: 'Visual Map (Interactive Architecture Canvas)',
        body: 'See every part of your app as a visual card connected by live wires. Drag cards to organize them, drop files directly onto File Storage (S3), zoom in/out, and click any card or wire to inspect it.',
      },
      {
        heading: 'Plain English / Tech Details Switch',
        body: 'Plain English is turned on by default across the whole app so technical jargon stays out of your way. Flip "Tech Details" on anytime in the toolbar to view Dockerfiles, AWS IAM actions, HTTP codes, and exact AWS resource specs.',
      },
      {
        heading: 'Automatic Saving & Cloud Backup',
        body: 'Your workspace saves automatically in your browser. Sign in with Google to back up and sync your workspaces privately across devices.',
      },
    ],
    techSummary:
      'Both Guided Mode and Visual Canvas share a single immutable React state tree with undo/redo history snapshots and optional Firestore synchronization.',
    techPoints: [
      {
        heading: 'State & History Architecture',
        body: 'CanvasStudioState stores blocks, directed wires, region, accountProfile, monthlyBudgetCap, and autoSleepPolicy. Every structural mutation records a snapshot for Ctrl+Z / Ctrl+Shift+Z undo/redo.',
      },
      {
        heading: 'Cloud Persistence & Isolation',
        body: 'Signed-in verified users sync workspaces to Firestore at users/{uid}/workspaces/{accountProfile}, protected by owner-only Firestore security rules with strict schema validation and array bounds.',
      },
      {
        heading: 'Dual-Terminology Preference',
        body: 'The global showTechDetails toggle persists in localStorage (clearcloud_tech_details_v1) and dynamically switches labels, trace telemetry (HTTP status + ms), security diagnostics, and raw IaC previews.',
      },
    ],
  },
  {
    id: 'app-boxes',
    title: 'App Boxes (Docker Containers + AWS Launch)',
    shortLabel: 'App Boxes (Docker)',
    icon: Box,
    tagline:
      'Pack any website, AI chatbot, worker, or GitHub repo into Docker without writing config files.',
    simpleSummary:
      'People usually combine Docker + AWS so their app runs the exact same way everywhere, but setting it up by hand is complex. App Boxes turn Docker into visual buttons.',
    simplePoints: [
      {
        heading: '5 Ready-to-Launch Docker Starters',
        body: 'Start in 1 click with Website/Web App, AI Assistant/Chatbot, Full-Stack App (with PostgreSQL + S3 + Cognito), Scheduled Automation/Worker (private by default), or Custom App from a public GitHub link.',
      },
      {
        heading: 'Paste a GitHub Link — Auto-Detected',
        body: 'Paste any public GitHub URL and click "Detect App Setup". MyClearCloud inspects the repository files to detect JavaScript/Node.js, Python/FastAPI, Static Website, or an existing Dockerfile automatically.',
      },
      {
        heading: 'Simple Power Buttons (No Sliders)',
        body: 'Pick Starter ($7/mo), Growth ($19/mo), or Scale ($39/mo) with one click. Turn on "Auto-Pause when idle" to pause the container when nobody is using it.',
      },
      {
        heading: 'Public Website vs. Private Worker Safety',
        body: 'Websites and chatbots get an automatic HTTPS link. Background Workers stay private by default—making a private worker public requires an explicit manual confirmation.',
      },
    ],
    techSummary:
      'App Boxes generate hardened multi-stage Dockerfiles, local docker-compose stacks, and live AWS ECR + App Runner deployments.',
    techPoints: [
      {
        heading: 'Runtime & Port Sanitization',
        body: 'All service slugs, container ports (1–65535), env keys, and GitHub URLs are strictly sanitized server-side and client-side before generating Dockerfiles or invoking AWS SDK commands.',
      },
      {
        heading: 'Live AWS Deployment Flow',
        body: 'POST /api/containers/deploy (Firebase ID Token authenticated) ensures a private Amazon ECR repository exists and creates an AWS App Runner service with CPU/Memory mapped to Starter (512/1024), Growth (1024/2048), or Scale (2048/4096) and APP_PORT env injection.',
      },
      {
        heading: 'Safe Public GitHub Inspection',
        body: 'POST /api/containers/inspect-github validates https://github.com/{owner}/{repo} format, queries the public GitHub REST API with a timeout, and infers runtime/port from Dockerfile, package.json, requirements.txt, pyproject.toml, or index.html.',
      },
    ],
    techCode: {
      label: 'Generated 1-Click Unpack & Local/AWS Run',
      snippet: `# 1. Unpack Dockerfile, docker-compose.yml, .dockerignore & deploy-to-aws.sh
bash setup-app-box.sh

# 2. Run your full app + local Postgres/S3/DynamoDB on your laptop
docker compose up --build

# 3. Or push to AWS ECR & launch on AWS App Runner
bash deploy-to-aws.sh`,
    },
  },
  {
    id: 'services',
    title: 'All 10 Cloud Building Blocks',
    shortLabel: 'Cloud Services',
    icon: Layers,
    tagline: 'Every visual block paired with the exact AWS service running behind it.',
    simpleSummary:
      'Every card in MyClearCloud shows a plain-English name alongside the familiar cloud service name in parentheses so beginners and engineers speak the same language.',
    simplePoints: [
      {
        heading: 'Core App Parts',
        body: 'Combine App Box (Docker), Website (CloudFront), App Server (API), File Storage (S3), Database (PostgreSQL), and Background Task (Lambda) to cover websites, SaaS apps, stores, and automations.',
      },
      {
        heading: 'AI & Identity Parts',
        body: 'Add AI Assistant (Bedrock), Docs Search (AI RAG), User Sign-In (Cognito), and Fast Table (DynamoDB) to build private AI tools that read your PDFs and protect personal data.',
      },
    ],
    techSummary:
      'Each BlockKind maps 1-to-1 to managed, serverless-first AWS services with least-privilege defaults and zero manual VPC subnet math.',
    techPoints: [
      {
        heading: 'Serverless & Managed First',
        body: 'Prioritizes App Runner, Aurora Serverless v2, DynamoDB On-Demand, Lambda, S3, Cognito, and Bedrock so idle development environments minimize fixed compute burn.',
      },
    ],
  },
  {
    id: 'connections-testing',
    title: 'Automatic Connections & Live App Testing',
    shortLabel: 'Wiring & Testing',
    icon: Link2,
    tagline:
      'Parts connect themselves with private permissions—and you can test full user journeys in 1 click.',
    simpleSummary:
      'When you add a Database or File Storage, MyClearCloud automatically links it to your app so you never have to copy-paste secret keys by hand.',
    simplePoints: [
      {
        heading: 'Smart Auto-Connections',
        body: 'Adding a new part automatically connects it to the best matching part (for example, File Storage connects to your App Box or App Server, and Docs Search connects to your AI Assistant).',
      },
      {
        heading: 'Visual Drag-to-Connect',
        body: 'On the Visual Map, drag from the right dot of any card to another card to create a secure connection. Click any line to see what it does or disconnect it safely.',
      },
      {
        heading: '1-Click Live Journey Tests',
        body: 'Run Checkout, File Upload, Ask AI, or Health tests to watch requests flow step-by-step across your app. If a part is paused or missing a permission, MyClearCloud highlights it and gives you a 1-click Fix button.',
      },
    ],
    techSummary:
      'Each directed CanvasWire deterministically resolves both the injected environment variable and the exact least-privilege IAM action required.',
    techPoints: [
      {
        heading: 'Deterministic IAM & Env Wiring',
        body: 'resolveWireConfig maps source→target pairs to specific IAM actions (e.g., s3:PutObject + s3:GetObject, bedrock:InvokeModel, rds-data:ExecuteStatement) and environment variables (S3_BUCKET_NAME, DATABASE_URL, BEDROCK_MODEL_ID).',
      },
      {
        heading: 'Path Trace Diagnostics',
        body: 'BFS traversal from entry node (website → container → api) validates operational state: Sleeping services flag HTTP 503, missing S3 CORS on upload flags HTTP 403, and disabled Bedrock Guardrails on /ask-ai flag HTTP 206 warning.',
      },
    ],
  },
  {
    id: 'aws-trust',
    title: 'Connecting AWS Safely (Zero Passwords & Read-Only Mode)',
    shortLabel: 'AWS Trust & Safety',
    icon: ShieldCheck,
    tagline:
      'Never share your AWS password or permanent keys—use AWS’s official temporary Cross-Account Role.',
    simpleSummary:
      'Trust comes first. MyClearCloud never asks for your AWS password or permanent Access Keys. You stay 100% in control inside your own AWS account.',
    simplePoints: [
      {
        heading: 'Start in Read-Only Audit Mode (Safest)',
        body: 'By default, Connect AWS selects Read-Only Audit. This permission file can only read your AWS spend and check S3 security—it literally cannot create, change, or delete anything in your AWS account.',
      },
      {
        heading: 'Upgrade to Scoped Deploy Only When Ready',
        body: 'When you want 1-click Docker launches and Auto-Pause, switch to Scoped Deploy. Even then, it has zero permission to delete S3 buckets, read database rows, create IAM admins, or alter AWS billing.',
      },
      {
        heading: 'Explicit Legal Consent Before Connecting',
        body: 'Before any AWS role is verified, you must explicitly read and accept the Privacy Policy and Terms of Service. Your consent is checked both in the app and on our server.',
      },
      {
        heading: 'Revoke Access in 1 Click Anytime',
        body: 'Every action uses temporary 1-hour passes logged in your own AWS CloudTrail. Delete the CloudFormation stack in AWS anytime to cut off access immediately.',
      },
    ],
    techSummary:
      'Implements AWS’s official third-party Cross-Account IAM Role pattern via STS AssumeRole with mandatory sts:ExternalId binding.',
    techPoints: [
      {
        heading: 'Read-Only Role (MyClearCloudReadOnlyRole)',
        body: 'Grants only ce:GetCostAndUsage, ce:GetCostForecast, s3:ListAllMyBuckets, s3:GetBucketLocation, s3:GetBucketCors, s3:GetBucketPublicAccessBlock, s3:ListBucket, ecr:DescribeRepositories, apprunner:ListServices, and apprunner:DescribeService.',
      },
      {
        heading: 'Scoped Deploy Role (ClearCloudControlPlaneRole)',
        body: 'Adds ecr:CreateRepository, apprunner:CreateService, apprunner:PauseService, apprunner:ResumeService, lambda:PutFunctionConcurrency, and lambda:DeleteFunctionConcurrency. Explicitly omits s3:DeleteBucket, rds:*, dynamodb:*, iam:*, and account/billing mutations.',
      },
      {
        heading: 'Confused-Deputy & Session Hardening',
        body: 'Each connection binds a cryptographically generated 24-hex ExternalId (cc-ext-*) inside AssumeRolePolicyDocument Condition StringEquals sts:ExternalId, capped at MaxSessionDuration: 3600 seconds.',
      },
    ],
  },
  {
    id: 'export-no-connect',
    title: 'No-Connect Mode & Exporting Files (Zero Lock-In)',
    shortLabel: 'Export & No-Connect',
    icon: Download,
    tagline:
      'Prefer not to connect AWS? Design visually and download ready-to-run Docker, CLI, or Terraform files.',
    simpleSummary:
      'You never have to connect your AWS account to get full value from MyClearCloud. Everything you design exports as clean standard files you own forever.',
    simplePoints: [
      {
        heading: 'Docker Pack (Free)',
        body: 'Download setup-app-box.sh (a 1-file pack containing Dockerfile, docker-compose.yml, .dockerignore, and deploy-to-aws.sh) or download each file individually to run on your laptop or AWS.',
      },
      {
        heading: 'Cloud Script (Free)',
        body: 'Exports every action you took on the canvas as a clean bash script (myclearcloud-stack.sh) you can review line-by-line and run using your own AWS CLI.',
      },
      {
        heading: 'Pro Blueprint (Terraform)',
        body: 'Pro and Team workspaces export a full production Terraform (main.tf) blueprint covering S3 encryption, CloudFront, App Runner, Aurora, DynamoDB, Cognito, and Bedrock Guardrails.',
      },
    ],
    techSummary:
      'Pure client-side deterministic IaC generators produce standard OCI Dockerfiles, Compose v3.9 specs, bash AWS CLI scripts, and Terraform HCL.',
    techPoints: [
      {
        heading: 'Zero Proprietary Runtime Lock-In',
        body: 'Generated Dockerfiles, docker-compose.yml (including MinIO/Postgres/DynamoDB Local dev services), and Terraform HCL use standard upstream providers with zero MyClearCloud runtime agents.',
      },
      {
        heading: 'Server-Verified Entitlement for Terraform',
        body: 'Docker Pack and AWS CLI exports are free for all users; Terraform HCL export checks server-verified Pro/Team entitlement.',
      },
    ],
  },
  {
    id: 'security-guardrails',
    title: 'Safety Check (X-Ray), Guardrails & Manual Approvals',
    shortLabel: 'Security & Guardrails',
    icon: Lock,
    tagline:
      'Routine safety fixes run in 1 click; sensitive or destructive changes always require your manual confirmation.',
    simpleSummary:
      'MyClearCloud watches for common cloud mistakes—like accidentally leaving a file folder public or turning off AI privacy filters—before they become costly problems.',
    simplePoints: [
      {
        heading: 'Safety Check (X-Ray Mode)',
        body: 'Click "Safety Check" in the top bar to see which parts are Public vs. Private across your entire app. Warnings light up in orange with a 1-click "Auto-Fix" button.',
      },
      {
        heading: 'Private File Lock by Default',
        body: 'Every File Storage (S3) folder starts private and encrypted. Visitors can only view a file if you create a temporary expiring share link.',
      },
      {
        heading: 'AI Safety Filters (PII Guardrails)',
        body: 'AI Assistants automatically redact personal data (like emails or phone numbers) and block prompt-injection attempts by default.',
      },
      {
        heading: 'Manual Typed Confirmation for Risky Actions',
        body: 'Removing databases, making a private folder public, turning off AI safety filters, or exposing a private worker publicly requires typing a confirmation word so nothing dangerous happens by accident.',
      },
    ],
    techSummary:
      'Defense-in-depth combines secure-by-default block properties, X-Ray static posture checks, and typed manual confirmation gates.',
    techPoints: [
      {
        heading: 'High-Risk Action Gates',
        body: 'SecurityConfirmModal enforces explicit user acknowledgement (including typed confirmation strings: PUBLIC, DISABLE, EXPOSE, or resource slug) before mutating publicAccess, guardrailsEnabled, exposePublicUrl, or deleting stateful blocks.',
      },
      {
        heading: 'Authenticated Server Endpoints',
        body: 'Sensitive backend routes (/api/containers/*, /api/billing/dodo/checkout, /api/billing/dodo/verify, /api/billing/dodo/restore) verify Firebase ID tokens via Authorization: Bearer before execution.',
      },
    ],
  },
  {
    id: 'billing-budgets',
    title: 'Budgets, Auto-Pause & Plans (Solo Free, Pro, Team)',
    shortLabel: 'Budgets & Plans',
    icon: CreditCard,
    tagline: 'Keep cloud costs predictable with budget caps, 1-click Pause ($0/mo), and transparent plans.',
    simpleSummary:
      'MyClearCloud shows your estimated monthly cloud cost live as you build, lets you pause parts you are not using, and keeps core features free forever.',
    simplePoints: [
      {
        heading: 'Live Spend & Budget Cap',
        body: 'Set a monthly budget limit using simple preset buttons. If your planned services go over your cap, MyClearCloud alerts you immediately.',
      },
      {
        heading: '1-Click Pause ($0/mo) & Auto-Sleep',
        body: 'Click the power button on any running App Box, Website, or Server to pause it to $0/mo until you wake it. Pro & Team add automatic sleep after 7 or 14 idle days.',
      },
      {
        heading: 'Plans: Solo Free, Pro & Team',
        body: 'Solo Free ($0 forever) includes the Visual Map, Simple Steps, Docker Packs, and Practice stage. Pro (early launch: $3.99/mo yearly or $4.99/mo) unlocks Staging/Production stages, Auto-Sleep rules, and Terraform export. Team (early launch: $11.99/mo yearly or $14.99/mo for 5 seats) adds multi-seat approval workflows.',
      },
      {
        heading: 'Secure Live Billing (Sign-In Required)',
        body: 'To purchase Pro or Team, sign in with Google first so your subscription is tied safely to your account. Checkout runs on Dodo Payments—your card details never touch MyClearCloud.',
      },
    ],
    techSummary:
      'Server-authoritative entitlements backed by Dodo Payments Live Mode sessions, HMAC-signed offline license keys, and AWS pause APIs.',
    techPoints: [
      {
        heading: 'Server-Verified Plan Entitlements',
        body: 'Client localStorage never determines paid tier access; App hydrates entitlements from /api/license/status and verifies Dodo checkout sessions server-side via /api/billing/dodo/verify and /api/billing/dodo/restore.',
      },
      {
        heading: 'Live AWS Sleep Execution',
        body: 'POST /api/containers/power invokes AWS App Runner PauseService / ResumeService (when liveAwsDeployed & awsServiceArn are present), while Lambda auto-sleep sets concurrency to 0.',
      },
    ],
  },
  {
    id: 'faq',
    title: 'Frequently Asked Questions & Troubleshooting',
    shortLabel: 'FAQ & Help',
    icon: HelpCircle,
    tagline: 'Quick plain-English answers to the most common questions.',
    simpleSummary:
      'Everything you need to know about AWS billing, switching modes, private GitHub repos, and disconnecting.',
    simplePoints: [
      {
        heading: 'Does AWS charge me while I am just designing in MyClearCloud?',
        body: 'No. Designing in Simple Steps or on the Visual Map, testing journeys, and exporting Docker packs costs $0 on AWS. AWS only bills you if you connect a Deploy Role and launch live resources—or run the exported scripts yourself.',
      },
      {
        heading: 'Why did AWS reject my Role ARN when connecting?',
        body: 'Double-check that you uploaded the downloaded YAML file in AWS CloudFormation, waited for stack status CREATE_COMPLETE, copied the full ARN starting with arn:aws:iam::, and checked the Privacy Policy & Terms consent box.',
      },
      {
        heading: 'Can I use a private GitHub repository with an App Box?',
        body: 'Auto-detect works with public GitHub links (we never ask for your private GitHub token). For private repos, simply pick your app type manually (Node.js, Python, Static, or Existing Dockerfile) and download the Docker Pack to run in your private repo folder.',
      },
      {
        heading: 'How do I disconnect my AWS account completely?',
        body: 'Open AWS CloudFormation in your AWS Console, select MyClearCloud-ReadOnly-Access (or MyClearCloud-Scoped-Deploy), and click Delete. AWS immediately revokes all temporary role access.',
      },
    ],
    techSummary:
      'Diagnostic checklist for STS AssumeRole verification, CORS preflight checks, and local Docker Compose networking.',
    techPoints: [
      {
        heading: 'STS AssumeRole Verification Failures',
        body: 'Ensure the CloudFormation stack deployed in your AWS account uses the exact ExternalId shown in Connect AWS and the RoleName matches the pasted ARN. Verify AWS CloudTrail for AssumeRole AccessDenied details.',
      },
      {
        heading: 'Local Docker Compose Port Conflicts',
        body: 'Generated docker-compose.yml maps app containers to their configured port (3000/8000/80), Postgres to 5432, MinIO (local S3) to 9000/9001, and DynamoDB Local to 8001. Stop conflicting local daemons before running docker compose up --build.',
      },
    ],
  },
];

const THEME_STORAGE_KEY = 'clearcloud_theme_v1';
const TECH_DETAILS_STORAGE_KEY = 'clearcloud_tech_details_v1';

function resolveInitialSection(): DocsSectionId {
  try {
    const hash = window.location.hash.replace(/^#/, '') as DocsSectionId;
    if (DOCS_SECTIONS.some((s) => s.id === hash)) {
      return hash;
    }
  } catch {
    // ignore
  }
  return 'getting-started';
}

export function DocsPage() {
  const [activeSectionId, setActiveSectionId] = useState<DocsSectionId>(resolveInitialSection);
  const [audienceMode, setAudienceMode] = useState<'simple' | 'tech'>(() => {
    try {
      return localStorage.getItem(TECH_DETAILS_STORAGE_KEY) === 'true' ? 'tech' : 'simple';
    } catch {
      return 'simple';
    }
  });
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });
  const [query, setQuery] = useState('');
  const [peekTechInSimple, setPeekTechInSimple] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab>('privacy');

  useEffect(() => {
    document.title = 'MyClearCloud Docs — Simple Guide & Technical Specs';
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  const selectSection = (id: DocsSectionId) => {
    setActiveSectionId(id);
    setPeekTechInSimple(false);
    try {
      window.history.replaceState(null, '', `/docs#${id}`);
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOCS_SECTIONS;
    return DOCS_SECTIONS.filter((sec) => {
      const hay = [
        sec.title,
        sec.shortLabel,
        sec.tagline,
        sec.simpleSummary,
        sec.techSummary,
        ...sec.simplePoints.flatMap((p) => [p.heading, p.body]),
        ...sec.techPoints.flatMap((p) => [p.heading, p.body]),
        sec.techCode?.snippet ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [query]);

  const activeSection = useMemo(() => {
    const inFiltered = filteredSections.find((s) => s.id === activeSectionId);
    return inFiltered ?? filteredSections[0] ?? DOCS_SECTIONS[0];
  }, [filteredSections, activeSectionId]);

  const isTech = audienceMode === 'tech';
  const ActiveIcon = activeSection.icon;

  return (
    <div className="min-h-dvh bg-[#f7f2e8] text-stone-900 dark:bg-[#050505] dark:text-stone-100">
      {/* Standalone Documentation Header */}
      <header className="sticky top-0 z-40 border-b border-[#e6decb] bg-[#fffdf8]/95 backdrop-blur-md dark:border-[#221d18] dark:bg-[#0b0a09]/95">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <a
              href="/docs"
              className="flex items-center gap-2 transition-opacity hover:opacity-90"
              aria-label="MyClearCloud Documentation Home"
            >
              <ClearCloudLogo size="md" />
              <span className="rounded-md border border-orange-500/35 bg-orange-500/10 px-2 py-0.5 text-[11px] font-semibold text-orange-800 dark:text-orange-300">
                Docs
              </span>
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search Input */}
            <div className="relative w-44 sm:w-56">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search docs, Docker, IAM..."
                aria-label="Search documentation"
                className="h-9 w-full rounded-xl border border-[#dfd5c1] bg-[#f5efe3] pr-7 pl-8 text-xs text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:outline-none dark:border-[#2e261f] dark:bg-[#141210] dark:text-stone-100 dark:placeholder:text-stone-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Dual-Audience Switcher */}
            <div className="inline-flex rounded-xl border border-[#e2d7c2] bg-[#f2ece0] p-1 dark:border-[#2a241e] dark:bg-[#161311]">
              <button
                type="button"
                onClick={() => {
                  setAudienceMode('simple');
                  setPeekTechInSimple(false);
                }}
                className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  !isTech
                    ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                    : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-orange-300'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                <span>Simple Guide</span>
              </button>
              <button
                type="button"
                onClick={() => setAudienceMode('tech')}
                className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isTech
                    ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                    : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-orange-300'
                }`}
              >
                <Code2 className="h-3 w-3" />
                <span>Technical Specs</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#dfd5c1] bg-[#fffdf8] text-orange-600 hover:border-orange-500/50 dark:border-[#2e261f] dark:bg-[#141210] dark:text-orange-400"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <a
              href="/"
              className="glow-orange-cta inline-flex h-9 items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 text-xs font-semibold text-white transition-all hover:bg-orange-500 whitespace-nowrap dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
            >
              <span>Open App</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {/* Mobile Chapter Strip */}
        <div className="flex gap-1.5 overflow-x-auto border-t border-[#e6decb] bg-[#fbf7ee]/80 px-4 py-2 md:hidden dark:border-[#221d18] dark:bg-[#0f0d0b]">
          {filteredSections.map((sec) => {
            const active = activeSection.id === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => selectSection(sec.id)}
                className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-orange-600 text-white dark:bg-orange-500 dark:text-black'
                    : 'border border-[#e4dac5] bg-[#fffdf8] text-stone-700 dark:border-[#28221c] dark:bg-[#151210] dark:text-stone-300'
                }`}
              >
                {sec.shortLabel}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Standalone Two-Column Documentation Layout */}
      <div className="mx-auto flex max-w-6xl gap-8 px-4 py-8 sm:px-6">
        {/* Sticky Left Sidebar */}
        <aside className="hidden w-64 shrink-0 md:block">
          <div className="sticky top-24 space-y-6">
            <div>
              <p className="px-3 text-[11px] font-semibold tracking-wider text-stone-500 uppercase dark:text-stone-400">
                Documentation
              </p>
              <nav className="mt-2 space-y-1">
                {filteredSections.map((sec, idx) => {
                  const Icon = sec.icon;
                  const active = activeSection.id === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => selectSection(sec.id)}
                      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                        active
                          ? 'bg-orange-600/12 font-semibold text-orange-800 dark:bg-orange-500/15 dark:text-orange-300'
                          : 'text-stone-600 hover:bg-[#efe8da] hover:text-stone-950 dark:text-stone-400 dark:hover:bg-[#141210] dark:hover:text-stone-100'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 opacity-85" />
                      <span className="truncate">{sec.shortLabel}</span>
                      <span className="ml-auto font-mono text-[10px] opacity-50 tabular-nums">
                        0{idx + 1}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Compact Reading Mode Guide Card */}
            <div className="rounded-xl border border-[#e6decb] bg-[#fffdf8] p-3.5 dark:border-[#24201c] dark:bg-[#110f0d]">
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-900 dark:text-stone-100">
                {isTech ? (
                  <Code2 className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                )}
                <span>{isTech ? 'Technical Specs Active' : 'Simple Guide Active'}</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-stone-500 dark:text-stone-400">
                {isTech
                  ? 'Showing exact AWS APIs, IAM scopes, and code examples. Switch to Simple Guide above for plain English.'
                  : 'Written in everyday language. Flip to Technical Specs above anytime to inspect AWS IAM & Docker details.'}
              </p>
            </div>

            <div className="space-y-2 border-t border-[#e6decb] px-3 pt-4 text-xs text-stone-500 dark:border-[#221d18] dark:text-stone-400">
              <p className="font-semibold text-stone-800 dark:text-stone-200">
                Legal &amp; Trust
              </p>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setLegalTab('privacy');
                    setLegalOpen(true);
                  }}
                  className="underline-offset-2 hover:text-orange-700 hover:underline dark:hover:text-orange-300"
                >
                  Privacy Policy
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => {
                    setLegalTab('terms');
                    setLegalOpen(true);
                  }}
                  className="underline-offset-2 hover:text-orange-700 hover:underline dark:hover:text-orange-300"
                >
                  Terms of Service
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Editorial Article Column */}
        <main className="min-w-0 flex-1 pb-16">
          {filteredSections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#dfd5c1] bg-[#fffdf8] p-10 text-center dark:border-[#2a231c] dark:bg-[#0e0d0c]">
              <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                No documentation topics match &ldquo;{query}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-3 inline-flex h-8 items-center rounded-lg border border-[#dfd5c1] bg-[#f5efe3] px-3 text-xs font-medium text-stone-800 hover:border-orange-500 dark:border-[#2e261f] dark:bg-[#161311] dark:text-stone-200"
              >
                Clear search
              </button>
            </div>
          ) : (
            <article className="mx-auto max-w-3xl space-y-7 rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-6 shadow-xs sm:p-9 dark:border-[#24201c] dark:bg-[#0d0c0b]">
              {/* Chapter Header */}
              <div className="border-b border-[#e6decb] pb-5 dark:border-[#24201c]">
                <div className="flex items-center gap-2 text-xs font-semibold text-orange-700 dark:text-orange-400">
                  <ActiveIcon className="h-4 w-4" />
                  <span>{isTech ? 'Technical Reference' : 'Simple Language Guide'}</span>
                </div>
                <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-stone-950 sm:text-3xl dark:text-stone-50">
                  {activeSection.title}
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-stone-600 dark:text-stone-400">
                  {activeSection.tagline}
                </p>
              </div>

              {/* Chapter Visual Illustration & Diagram */}
              <DocsChapterVisual sectionId={activeSection.id} isTech={isTech} />

              {/* Primary Summary Callout */}
              <div
                className={`rounded-xl border p-4 text-sm leading-relaxed ${
                  isTech
                    ? 'border-orange-500/30 bg-orange-500/8 text-stone-800 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-stone-200'
                    : 'border-[#e4dac5] bg-[#fbf7ee] text-stone-700 dark:border-[#26211c] dark:bg-[#13110f] dark:text-stone-300'
                }`}
              >
                <p className="text-xs font-semibold tracking-wide text-stone-950 uppercase dark:text-stone-100">
                  {isTech ? 'Architecture Overview' : 'In Plain English'}
                </p>
                <p className="mt-1.5">
                  {isTech ? activeSection.techSummary : activeSection.simpleSummary}
                </p>
              </div>

              {/* Chapter Points */}
              <div className="space-y-4">
                {(isTech ? activeSection.techPoints : activeSection.simplePoints).map((pt) => (
                  <section
                    key={pt.heading}
                    className="rounded-xl border border-[#e6decb] bg-[#fbf7ee]/55 p-4.5 dark:border-[#24201c] dark:bg-[#12100e]"
                  >
                    <h2 className="flex items-center gap-2 font-display text-base font-semibold text-stone-950 dark:text-stone-100">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" />
                      <span>{pt.heading}</span>
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-stone-600 dark:text-stone-400">
                      {pt.body}
                    </p>
                  </section>
                ))}
              </div>

              {/* Complete 10-Service Reference Table inside the 'services' chapter */}
              {activeSection.id === 'services' && (
                <div className="space-y-3">
                  <h2 className="font-display text-sm font-bold text-stone-950 dark:text-stone-100">
                    Complete Block-to-AWS Reference (10 Services)
                  </h2>
                  <div className="grid grid-cols-1 gap-3">
                    {SERVICE_REFERENCE.map((svc) => {
                      const SvcIcon = svc.icon;
                      return (
                        <div
                          key={svc.friendly}
                          className="flex items-start gap-3.5 rounded-xl border border-[#e6decb] bg-[#fbf7ee]/70 p-4 dark:border-[#24201c] dark:bg-[#12100e]"
                        >
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-orange-500/25 bg-orange-500/10 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-400">
                            <SvcIcon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-bold text-stone-950 dark:text-stone-100">
                                {svc.friendly}
                              </span>
                              <span className="rounded-md border border-[#e2d7c2] bg-[#fffdf8] px-2.5 py-0.5 font-mono text-[11px] font-medium text-orange-800 dark:border-[#2e261f] dark:bg-[#0d0c0b] dark:text-orange-300">
                                {svc.aws}
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                              {isTech ? svc.techSpec : svc.simpleRole}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Optional Code Block in Technical Specs Mode */}
              {isTech && activeSection.techCode && (
                <div className="space-y-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-900 dark:text-stone-100">
                    <Terminal className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                    <span>{activeSection.techCode.label}</span>
                  </p>
                  <pre className="overflow-x-auto rounded-xl border border-[#2a231c] bg-[#0a0908] p-4 font-mono text-xs leading-relaxed text-orange-100/90">
                    {activeSection.techCode.snippet}
                  </pre>
                </div>
              )}

              {/* Per-Section "Show Technical Specs" Drawer when reading in Simple Guide */}
              {!isTech && (
                <div className="rounded-xl border border-[#e4dac5] bg-[#f5efe3]/80 p-4.5 dark:border-[#26211c] dark:bg-[#141210]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                        Want to know the technicalities for this section?
                      </p>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        Expand to see exact AWS APIs, IAM permissions, Docker &amp; architecture specs.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPeekTechInSimple((prev) => !prev)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#d6c9b0] bg-[#fffdf8] px-3 text-xs font-semibold text-stone-800 hover:border-orange-500 hover:text-orange-700 dark:border-[#322921] dark:bg-[#0d0c0b] dark:text-stone-200 dark:hover:border-orange-500 dark:hover:text-orange-300"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>{peekTechInSimple ? 'Hide Tech Specs' : 'Show Tech Specs'}</span>
                    </button>
                  </div>

                  {peekTechInSimple && (
                    <div className="mt-4 space-y-3 border-t border-[#e4dac5] pt-4 dark:border-[#26211c]">
                      <p className="text-xs leading-relaxed text-stone-700 dark:text-stone-300">
                        {activeSection.techSummary}
                      </p>
                      <ul className="space-y-2 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                        {activeSection.techPoints.map((tp) => (
                          <li key={tp.heading}>
                            <strong className="text-stone-900 dark:text-stone-100">
                              {tp.heading}:
                            </strong>{' '}
                            {tp.body}
                          </li>
                        ))}
                      </ul>
                      {activeSection.techCode && (
                        <pre className="overflow-x-auto rounded-lg border border-[#2a231c] bg-[#0a0908] p-3.5 font-mono text-[11px] leading-relaxed text-orange-100/90">
                          {activeSection.techCode.snippet}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Prev / Next Chapter Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e6decb] pt-5 dark:border-[#24201c]">
                {(() => {
                  const idx = DOCS_SECTIONS.findIndex((s) => s.id === activeSection.id);
                  const prev = idx > 0 ? DOCS_SECTIONS[idx - 1] : null;
                  const next = idx < DOCS_SECTIONS.length - 1 ? DOCS_SECTIONS[idx + 1] : null;
                  return (
                    <>
                      {prev ? (
                        <button
                          type="button"
                          onClick={() => selectSection(prev.id)}
                          className="inline-flex h-9 items-center rounded-xl border border-[#dfd5c1] bg-[#fbf7ee] px-3.5 text-xs font-medium text-stone-700 hover:border-orange-500 dark:border-[#2c251e] dark:bg-[#141210] dark:text-stone-300"
                        >
                          ← {prev.shortLabel}
                        </button>
                      ) : (
                        <span />
                      )}
                      {next ? (
                        <button
                          type="button"
                          onClick={() => selectSection(next.id)}
                          className="glow-orange-cta inline-flex h-9 items-center rounded-xl bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                        >
                          Next: {next.shortLabel} →
                        </button>
                      ) : (
                        <a
                          href="/"
                          className="glow-orange-cta inline-flex h-9 items-center gap-1.5 rounded-xl bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                        >
                          <span>Launch MyClearCloud</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </>
                  );
                })()}
              </div>
            </article>
          )}
        </main>
      </div>

      {/* Legal Modal for Privacy / Terms links inside standalone Docs */}
      <LegalModal
        isOpen={legalOpen}
        activeTab={legalTab}
        onTabChange={setLegalTab}
        onClose={() => setLegalOpen(false)}
      />
    </div>
  );
}
