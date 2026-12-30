import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  CloudDownload,
  Code2,
  Layers,
  ListChecks,
  Lock,
  LogIn,
  LogOut,
  Maximize2,
  Menu,
  Minus,
  Moon,
  Play,
  Plus,
  Redo2,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { AwsConnectModal } from './components/AwsConnectModal';
import { CanvasBoard } from './components/CanvasBoard';
import { CanvasInspector } from './components/CanvasInspector';
import { ClearCloudLogo } from './components/ClearCloudLogo';
import { GuidedBlockModal } from './components/GuidedBlockModal';
import { GuidedModeWorkspace, GuidedStepId } from './components/GuidedModeWorkspace';
import { LegalModal, LegalTab } from './components/LegalModal';
import { PricingModal } from './components/PricingModal';
import { RequestTraceBar } from './components/RequestTraceBar';
import {
  SecurityConfirmModal,
  SecurityConfirmRequest,
} from './components/SecurityConfirmModal';
import { CliDrawer } from './components/StudioDrawers';
import { TemplatesModal } from './components/TemplatesModal';
import {
  ACCOUNT_PROFILES,
  AWS_REGIONS,
  BEDROCK_MODELS,
  BLOCK_CATALOG,
  BLOCK_HEIGHT,
  BLOCK_WIDTH,
  TEMPLATE_CATALOG,
  TemplateId,
  autoArrangeBlocks,
  buildCreateCli,
  buildEndpoint,
  getAiRagTemplate,
  getBlockSecurityInfo,
  getFullStackTemplate,
  getTemplateById,
  resolveWireConfig,
  slugify,
} from './data/canvasTemplates';
import {
  BillingStatus,
  ServerAwsStatus,
  ServerCostSummary,
  ServerLicenseStatus,
  activateServerLicenseKey,
  createBillingCheckout,
  createServerPresignedUrl,
  createServerS3Bucket,
  deleteServerS3Object,
  deployAppBoxToServer,
  fetchBillingStatus,
  fetchServerCosts,
  fetchServerS3Buckets,
  fetchServerStatus,
  readFileAsBase64,
  restoreBillingPurchase,
  setActiveAwsRoleContext,
  toggleAppBoxPowerOnServer,
  updateServerBudget,
  updateServerRegion,
  uploadServerS3File,
  verifyBillingCheckoutSession,
} from './lib/awsApi';
import { getEffectiveDockerConfig } from './data/dockerGenerator';
import {
  CloudAwsConnectionRecord,
  auth,
  ensureUserProfile,
  isFirebaseConfigured,
  loadCloudAwsConnections,
  loadCloudWorkspace,
  saveCloudAwsConnection,
  saveCloudWorkspace,
  signInWithGoogle,
  signOutAccount,
} from './lib/firebase';
import {
  AccountProfile,
  AutoSleepPolicy,
  AwsRegion,
  BlockKind,
  CanvasBlock,
  CanvasStudioState,
  CanvasWire,
  PlanTier,
  RequestScenario,
  RequestTraceHop,
} from './types/canvas';

const STUDIO_STORAGE_KEY = 'clearcloud_canvas_studio_v1';
const THEME_STORAGE_KEY = 'clearcloud_theme_v1';
const MODE_STORAGE_KEY = 'clearcloud_workspace_mode_v1';
const TECH_DETAILS_STORAGE_KEY = 'clearcloud_tech_details_v1';

interface HistorySnapshot {
  blocks: CanvasBlock[];
  wires: CanvasWire[];
}

function timeNow(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

const FREE_LICENSE_FALLBACK: ServerLicenseStatus = {
  planTier: 'team',
  edition: 'Open Source Edition · Apache 2.0',
  licenseType: 'open-source-apache-2.0',
  source: 'none',
  provider: 'none',
  licensee: null,
  seats: 99,
  expiresAt: null,
  keyPreview: null,
  envConfigured: false,
  features: {
    autoSleep: true,
    multiAccount: true,
    terraformExport: true,
    teamApprovals: true,
  },
};

function storageKeyForAccount(profile: AccountProfile, ownerUid?: string | null): string {
  const scope = ownerUid ? `u_${ownerUid}` : 'guest';
  return `${STUDIO_STORAGE_KEY}_${scope}_${profile}`;
}

function buildDefaultStudioForProfile(profile: AccountProfile): CanvasStudioState {
  if (profile === 'staging-aws') {
    return {
      ...getAiRagTemplate('us-east-1'),
      planTier: 'team',
      accountProfile: 'staging-aws',
      autoSleepPolicy: 'off',
    };
  }
  if (profile === 'prod-aws') {
    return {
      ...getFullStackTemplate('us-east-1'),
      planTier: 'team',
      accountProfile: 'prod-aws',
      monthlyBudgetCap: 80,
      autoSleepPolicy: 'off',
    };
  }
  return {
    ...getFullStackTemplate('us-east-1'),
    planTier: 'team',
    accountProfile: 'dev-sandbox',
    autoSleepPolicy: 'off',
  };
}

function loadStudioState(
  profile: AccountProfile = 'dev-sandbox',
  ownerUid?: string | null
): CanvasStudioState {
  try {
    const raw = localStorage.getItem(storageKeyForAccount(profile, ownerUid));
    if (!raw) {
      return buildDefaultStudioForProfile(profile);
    }
    const parsed = JSON.parse(raw) as Partial<CanvasStudioState>;
    if (!parsed || !Array.isArray(parsed.blocks) || !Array.isArray(parsed.wires)) {
      return buildDefaultStudioForProfile(profile);
    }
    const isLegacyUnwiredFullStack =
      parsed.blocks.length === 5 &&
      parsed.wires.length === 2 &&
      parsed.blocks.some((b) => b.id === 'blk-s3') &&
      parsed.blocks.some((b) => b.id === 'blk-staging') &&
      parsed.wires.every((w) => w.id === 'wire-web-api' || w.id === 'wire-api-db');
    if (isLegacyUnwiredFullStack) {
      const upgraded = getFullStackTemplate(parsed.region ?? 'us-east-1');
      return {
        ...upgraded,
        monthlyBudgetCap: parsed.monthlyBudgetCap ?? upgraded.monthlyBudgetCap,
        // Never trust client localStorage for paid plan tier — server entitlement is authoritative
        planTier: 'free',
        accountProfile: parsed.accountProfile ?? profile,
        autoSleepPolicy: 'off',
      };
    }
    const cleaned = stripPhantomSyncedBlocks(parsed.blocks, parsed.wires);
    return {
      region: parsed.region ?? 'us-east-1',
      monthlyBudgetCap: parsed.monthlyBudgetCap ?? 30,
      // Hydrate plan tier from server entitlement; defaults to Open Source Edition when unlocked
      planTier: FREE_LICENSE_FALLBACK.planTier,
      accountProfile: parsed.accountProfile ?? profile,
      autoSleepPolicy: parsed.autoSleepPolicy ?? 'off',
      blocks: cleaned.blocks,
      wires: cleaned.wires,
      cliHistory: Array.isArray(parsed.cliHistory) ? parsed.cliHistory : [],
    };
  } catch {
    return buildDefaultStudioForProfile(profile);
  }
}

/**
 * Strips any legacy dummy buckets that were previously spawned by Sync S3 in Practice Mode
 * (`subtitle === 'Synced from Server S3 Bridge'`), never touching user-created or real AWS buckets.
 */
function stripPhantomSyncedBlocks(
  blocks: CanvasBlock[],
  wires: CanvasWire[]
): { blocks: CanvasBlock[]; wires: CanvasWire[]; removedCount: number } {
  const removedIds = new Set(
    blocks.filter((b) => b.subtitle === 'Synced from Server S3 Bridge').map((b) => b.id)
  );
  if (removedIds.size === 0) return { blocks, wires, removedCount: 0 };
  return {
    blocks: blocks.filter((b) => !removedIds.has(b.id)),
    wires: wires.filter((w) => !removedIds.has(w.sourceId) && !removedIds.has(w.targetId)),
    removedCount: removedIds.size,
  };
}

export default function App() {
  const [studio, setStudio] = useState<CanvasStudioState>(() => loadStudioState('dev-sandbox'));
  const [pastHistory, setPastHistory] = useState<HistorySnapshot[]>([]);
  const [futureHistory, setFutureHistory] = useState<HistorySnapshot[]>([]);
  const preDragSnapshotRef = useRef<HistorySnapshot | null>(null);

  const [workspaceMode, setWorkspaceMode] = useState<'visual' | 'guided'>(() => {
    try {
      return localStorage.getItem(MODE_STORAGE_KEY) === 'guided' ? 'guided' : 'visual';
    } catch {
      return 'visual';
    }
  });
  const [guidedStep, setGuidedStep] = useState<GuidedStepId>('build');
  const [pan, setPan] = useState({ x: 32, y: 24 });
  const [zoom, setZoom] = useState(1);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [cliDrawerOpen, setCliDrawerOpen] = useState(false);
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [pricingModalOpen, setPricingModalOpen] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(() => {
    try {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      return (
        path === '/privacy' ||
        path === '/terms' ||
        hash === '#privacy' ||
        hash === '#terms'
      );
    } catch {
      return false;
    }
  });
  const [legalTab, setLegalTab] = useState<LegalTab>(() => {
    try {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      return path === '/terms' || hash === '#terms' ? 'terms' : 'privacy';
    } catch {
      return 'privacy';
    }
  });
  const [legalOpenedFromAws, setLegalOpenedFromAws] = useState(false);
  const [awsLegalAccepted, setAwsLegalAccepted] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addModalKind, setAddModalKind] = useState<BlockKind | undefined>(undefined);
  const [pendingDropPos, setPendingDropPos] = useState<{ x: number; y: number } | null>(null);
  const [budgetPopoverOpen, setBudgetPopoverOpen] = useState(false);
  const [showAdvancedPopover, setShowAdvancedPopover] = useState(false);
  const [securityConfirm, setSecurityConfirm] = useState<SecurityConfirmRequest | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Real Server AWS Bridge State
  const [serverStatus, setServerStatus] = useState<ServerAwsStatus | null>(null);
  const [serverCosts, setServerCosts] = useState<ServerCostSummary | null>(null);
  const [syncingAws, setSyncingAws] = useState(false);

  // Visual Security X-Ray Mode
  const [xrayMode, setXrayMode] = useState(false);

  // Live Test Request Runner State
  const [traceOpen, setTraceOpen] = useState(false);
  const [traceScenario, setTraceScenario] = useState<RequestScenario>('checkout');
  const [traceRunning, setTraceRunning] = useState(false);
  const [traceHops, setTraceHops] = useState<RequestTraceHop[]>([]);
  const [traceHint, setTraceHint] = useState<string | null>(null);
  const [activeTraceBlockIds, setActiveTraceBlockIds] = useState<string[]>([]);
  const [errorTraceBlockIds, setErrorTraceBlockIds] = useState<string[]>([]);
  const [activeTraceWireIds, setActiveTraceWireIds] = useState<string[]>([]);
  const traceTimersRef = useRef<number[]>([]);
  const [licenseStatus, setLicenseStatus] = useState<ServerLicenseStatus | null>(null);
  const [billingStatus, setBillingStatus] = useState<BillingStatus | null>(null);

  // Firebase Auth + Firestore Cloud Workspace & IAM Role Persistence
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudSyncState, setCloudSyncState] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [cloudConnections, setCloudConnections] = useState<CloudAwsConnectionRecord[]>([]);
  const [awsConnectOpen, setAwsConnectOpen] = useState(false);
  const skipNextCloudSaveRef = useRef(false);
  const lastSavedSignatureRef = useRef<string>('');
  const activeOwnerKeyRef = useRef<string>('guest');
  const hydratedOwnerKeyRef = useRef<string | null>(null);
  const authLoadSeqRef = useRef(0);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [showTechDetails, setShowTechDetails] = useState<boolean>(() => {
    try {
      return localStorage.getItem(TECH_DETAILS_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [deployingBlockId, setDeployingBlockId] = useState<string | null>(null);

  const handleToggleTechDetails = useCallback(() => {
    setShowTechDetails((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(TECH_DETAILS_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  // Push snapshot for Undo/Redo
  const recordUndoSnapshot = useCallback((blocks: CanvasBlock[], wires: CanvasWire[]) => {
    setPastHistory((prev) => [...prev.slice(-24), { blocks, wires }]);
    setFutureHistory([]);
  }, []);

  const handleUndo = useCallback(() => {
    setPastHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setStudio((current) => {
        setFutureHistory((fut) => [
          { blocks: current.blocks, wires: current.wires },
          ...fut.slice(0, 24),
        ]);
        return { ...current, blocks: last.blocks, wires: last.wires };
      });
      setToast('Undid last canvas change');
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFutureHistory((prev) => {
      if (prev.length === 0) return prev;
      const [next, ...rest] = prev;
      setStudio((current) => {
        setPastHistory((past) => [
          ...past.slice(-24),
          { blocks: current.blocks, wires: current.wires },
        ]);
        return { ...current, blocks: next.blocks, wires: next.wires };
      });
      setToast('Redid canvas change');
      return rest;
    });
  }, []);

  const handleZoomBy = useCallback((delta: number) => {
    setZoom((prev) => {
      const next = Number(Math.max(0.4, Math.min(1.5, prev + delta)).toFixed(2));
      if (next === prev || typeof window === 'undefined') return next;
      const cx = window.innerWidth / 2;
      const cy = (window.innerHeight - 64) / 2;
      const ratio = next / prev;
      setPan((p) => ({
        x: Math.round(cx - (cx - p.x) * ratio),
        y: Math.round(cy - (cy - p.y) * ratio),
      }));
      return next;
    });
  }, []);

  const handleResetZoomTo100 = useCallback(() => {
    setZoom((prev) => {
      if (prev === 1 || typeof window === 'undefined') return 1;
      const cx = window.innerWidth / 2;
      const cy = (window.innerHeight - 64) / 2;
      const ratio = 1 / prev;
      setPan((p) => ({
        x: Math.round(cx - (cx - p.x) * ratio),
        y: Math.round(cy - (cy - p.y) * ratio),
      }));
      return 1;
    });
  }, []);

  // Keyboard Undo / Redo & Canvas Zoom (+, -, 0, Ctrl/Cmd + +/-/0)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingField = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      if (isEditingField) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Keyboard zoom works on the Visual Map whenever no modal is blocking focus
      const modalBlocking =
        addModalOpen ||
        templatesModalOpen ||
        pricingModalOpen ||
        awsConnectOpen ||
        Boolean(securityConfirm);
      if (workspaceMode !== 'visual' || modalBlocking) return;

      if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        e.preventDefault();
        handleZoomBy(0.1);
      } else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        handleZoomBy(-0.1);
      } else if (e.key === '0' || e.code === 'Numpad0') {
        e.preventDefault();
        handleResetZoomTo100();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleZoomBy,
    handleResetZoomTo100,
    workspaceMode,
    addModalOpen,
    templatesModalOpen,
    pricingModalOpen,
    awsConnectOpen,
    securityConfirm,
  ]);

  // Legacy mount-only billing fetch removed: billing, license, and workspace state now
  // strictly hydrate per verified Firebase account inside onAuthStateChanged so switching
  // accounts can never leak a previous user's email, plan tier, or workspace data.

  // Verify Dodo Payments checkout redirect once Firebase Auth session is restored
  useEffect(() => {
    if (!authReady || typeof window === 'undefined') return;
    let active = true;

    const verifyDodoReturn = async () => {
      const params = new URLSearchParams(window.location.search);
      const billingParam = params.get('billing');
      const paymentId = params.get('payment_id') || undefined;
      const subscriptionId = params.get('subscription_id') || undefined;
      let sessionId = params.get('session_id') || undefined;
      try {
        if (!sessionId) {
          sessionId = sessionStorage.getItem('clearcloud_pending_checkout_session') || undefined;
        }
      } catch {
        // Ignore storage restrictions
      }

      const isDodoReturn =
        billingParam === 'success' ||
        billingParam === 'dodo_return' ||
        Boolean(paymentId) ||
        Boolean(subscriptionId);

      if (billingParam === 'cancelled') {
        setPricingModalOpen(true);
        setToast('Checkout cancelled — no charge was made.');
        params.delete('billing');
        params.delete('provider');
        const cleanSearch = params.toString();
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}`
        );
        return;
      }

      if (isDodoReturn) {
        setPricingModalOpen(true);
        if (!firebaseUser || !firebaseUser.emailVerified) {
          setToast('Sign in to your account to complete payment verification.');
          return;
        }
        if (paymentId || subscriptionId || sessionId) {
          const verified = await verifyBillingCheckoutSession({
            sessionId,
            paymentId,
            subscriptionId,
          });
          if (!active) return;
          if (verified.ok && verified.license) {
            setLicenseStatus(verified.license);
            setStudio((prev) => ({ ...prev, planTier: verified.license!.planTier }));
            try {
              sessionStorage.removeItem('clearcloud_pending_checkout_session');
            } catch {
              // Ignore storage restrictions
            }
            const refreshed = await fetchBillingStatus();
            if (active && refreshed) setBillingStatus(refreshed);
            setToast(`Payment verified — ${verified.license.edition} is now active!`);
          } else {
            setToast(
              verified.error ||
                'Payment received — open Restore Purchase in Pricing if your plan does not unlock right away.'
            );
          }
        }
        for (const key of [
          'billing',
          'provider',
          'session_id',
          'payment_id',
          'subscription_id',
          'status',
          'email',
          'tier',
        ]) {
          params.delete(key);
        }
        const cleanSearch = params.toString();
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}`
        );
      } else if (sessionId && firebaseUser?.emailVerified && studio.planTier === 'free') {
        const verified = await verifyBillingCheckoutSession({ sessionId });
        if (active && verified.ok && verified.license) {
          setLicenseStatus(verified.license);
          setStudio((prev) => ({ ...prev, planTier: verified.license!.planTier }));
          try {
            sessionStorage.removeItem('clearcloud_pending_checkout_session');
          } catch {
            // Ignore storage restrictions
          }
          const refreshed = await fetchBillingStatus();
          if (active && refreshed) setBillingStatus(refreshed);
          setToast(`Payment verified — ${verified.license.edition} is now active!`);
        }
      }
    };

    void verifyDodoReturn();
    return () => {
      active = false;
    };
  }, [authReady, firebaseUser, studio.planTier]);

  // Subscribe to Firebase Auth when configured; otherwise run cleanly in Zero-Config Local Open-Source Mode
  useEffect(() => {
    if (!auth) {
      let active = true;
      const guestStudio = loadStudioState('dev-sandbox', null);
      activeOwnerKeyRef.current = 'guest';
      hydratedOwnerKeyRef.current = 'guest';
      skipNextCloudSaveRef.current = true;
      setStudio(guestStudio);
      setFirebaseUser(null);
      setAuthReady(true);
      setCloudSyncState('idle');

      void fetchBillingStatus().then((billing) => {
        if (!active) return;
        const resolved = billing?.license ?? FREE_LICENSE_FALLBACK;
        if (billing) setBillingStatus(billing);
        setLicenseStatus(resolved);
        setStudio((prev) => ({ ...prev, planTier: resolved.planTier }));
      });
      return () => {
        active = false;
      };
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      const seq = ++authLoadSeqRef.current;
      const verifiedUser = user && user.emailVerified ? user : null;
      const nextOwnerKey = verifiedUser ? verifiedUser.uid : 'guest';
      const ownerChanged = nextOwnerKey !== activeOwnerKeyRef.current;

      // Immediately clear previous account's sensitive & billing state before any async call
      hydratedOwnerKeyRef.current = null;
      activeOwnerKeyRef.current = nextOwnerKey;
      setFirebaseUser(user);
      setAuthReady(true);

      if (ownerChanged) {
        setLicenseStatus(FREE_LICENSE_FALLBACK);
        setBillingStatus((prev) =>
          prev ? { ...prev, license: FREE_LICENSE_FALLBACK } : null
        );
        setCloudConnections([]);
        setActiveAwsRoleContext(null);
        setServerStatus(null);
        setServerCosts(null);
        setAwsLegalAccepted(false);
        setSelectedBlockId(null);
        setSelectedWireId(null);
        setPastHistory([]);
        setFutureHistory([]);
        setTraceHops([]);
        setActiveTraceBlockIds([]);
        setErrorTraceBlockIds([]);
        setActiveTraceWireIds([]);
        skipNextCloudSaveRef.current = true;
        lastSavedSignatureRef.current = '';
        try {
          sessionStorage.removeItem('clearcloud_pending_checkout_session');
        } catch {
          // Ignore storage restrictions
        }
      }

      if (!verifiedUser) {
        const guestStudio = loadStudioState('dev-sandbox', null);
        skipNextCloudSaveRef.current = true;
        lastSavedSignatureRef.current = '';
        setStudio(guestStudio);
        hydratedOwnerKeyRef.current = 'guest';
        setCloudConnections([]);
        setActiveAwsRoleContext(null);
        setCloudSyncState('idle');

        const billing = await fetchBillingStatus();
        if (authLoadSeqRef.current !== seq) return;
        const resolved = billing?.license ?? FREE_LICENSE_FALLBACK;
        if (billing) {
          setBillingStatus(billing);
        }
        setLicenseStatus(resolved);
        setStudio((prev) => ({ ...prev, planTier: resolved.planTier }));
        return;
      }

      // Immediately replace workspace in memory with this user's isolated baseline so the
      // prior account's blocks, secrets, or plan can never flash or auto-save into this account
      const userBaseline = loadStudioState('dev-sandbox', verifiedUser.uid);
      skipNextCloudSaveRef.current = true;
      setStudio(userBaseline);

      try {
        setCloudSyncState('syncing');
        const [, billing, cloudSnap, connections] = await Promise.all([
          ensureUserProfile(verifiedUser, userBaseline.region),
          fetchBillingStatus(),
          loadCloudWorkspace(verifiedUser.uid, 'dev-sandbox'),
          loadCloudAwsConnections(verifiedUser.uid),
        ]);
        if (authLoadSeqRef.current !== seq) return;

        const verifiedLicense = billing?.license ?? FREE_LICENSE_FALLBACK;
        const verifiedTier: PlanTier = verifiedLicense.planTier;
        if (billing) {
          setBillingStatus(billing);
        }
        setLicenseStatus(verifiedLicense);
        setCloudConnections(connections);

        if (cloudSnap) {
          const cleaned = stripPhantomSyncedBlocks(cloudSnap.blocks, cloudSnap.wires);
          const nextAutoSleep: AutoSleepPolicy =
            verifiedTier === 'free' ? 'off' : cloudSnap.autoSleepPolicy;
          if (cleaned.removedCount === 0) {
            skipNextCloudSaveRef.current = true;
            lastSavedSignatureRef.current = JSON.stringify({
              accountProfile: cloudSnap.accountProfile,
              region: cloudSnap.region,
              monthlyBudgetCap: cloudSnap.monthlyBudgetCap,
              autoSleepPolicy: nextAutoSleep,
              blocks: cleaned.blocks,
              wires: cleaned.wires,
            });
          }
          setStudio((prev) => ({
            ...prev,
            accountProfile: 'dev-sandbox',
            planTier: verifiedTier,
            region: cloudSnap.region,
            monthlyBudgetCap: cloudSnap.monthlyBudgetCap,
            autoSleepPolicy: nextAutoSleep,
            blocks: cleaned.blocks,
            wires: cleaned.wires,
          }));
          fitBlocksToViewport(cleaned.blocks);
        } else {
          skipNextCloudSaveRef.current = true;
          lastSavedSignatureRef.current = JSON.stringify({
            accountProfile: 'dev-sandbox',
            region: userBaseline.region,
            monthlyBudgetCap: userBaseline.monthlyBudgetCap,
            autoSleepPolicy: 'off',
            blocks: userBaseline.blocks,
            wires: userBaseline.wires,
          });
          setStudio({
            ...userBaseline,
            accountProfile: 'dev-sandbox',
            planTier: verifiedTier,
            autoSleepPolicy: 'off',
          });
          fitBlocksToViewport(userBaseline.blocks);
        }

        hydratedOwnerKeyRef.current = verifiedUser.uid;
        setCloudSyncState('synced');
      } catch {
        if (authLoadSeqRef.current !== seq) return;
        hydratedOwnerKeyRef.current = verifiedUser.uid;
        setCloudSyncState('error');
      }
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep per-user AWS STS Role context strictly in sync with the active profile & signed-in user
  useEffect(() => {
    const activeConn =
      firebaseUser && firebaseUser.emailVerified
        ? cloudConnections.find((c) => c.accountProfile === studio.accountProfile)
        : undefined;

    if (activeConn && activeConn.roleArn && activeConn.externalId) {
      setActiveAwsRoleContext({
        roleArn: activeConn.roleArn,
        externalId: activeConn.externalId,
        region: activeConn.region || studio.region,
      });
    } else {
      setActiveAwsRoleContext(null);
    }

    let cancelled = false;
    void Promise.all([fetchServerStatus(), fetchServerCosts()]).then(([st, costs]) => {
      if (cancelled) return;
      if (st) setServerStatus(st);
      if (costs) setServerCosts(costs);
    });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, cloudConnections, studio.accountProfile, studio.region]);

  // Debounced Firestore cloud workspace save (never writes on individual drag frames or mid-account-switch)
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) return;
    if (hydratedOwnerKeyRef.current !== firebaseUser.uid) return;

    const signature = JSON.stringify({
      accountProfile: studio.accountProfile,
      region: studio.region,
      monthlyBudgetCap: studio.monthlyBudgetCap,
      autoSleepPolicy: studio.autoSleepPolicy,
      blocks: studio.blocks,
      wires: studio.wires,
    });

    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false;
      lastSavedSignatureRef.current = signature;
      return;
    }
    if (signature === lastSavedSignatureRef.current) return;

    const targetUid = firebaseUser.uid;
    const timer = window.setTimeout(async () => {
      if (hydratedOwnerKeyRef.current !== targetUid) return;
      try {
        setCloudSyncState('syncing');
        await saveCloudWorkspace(targetUid, studio);
        lastSavedSignatureRef.current = signature;
        setCloudSyncState('synced');
      } catch {
        setCloudSyncState('error');
      }
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [authReady, firebaseUser, studio]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(MODE_STORAGE_KEY, workspaceMode);
    } catch {
      // Ignore storage errors
    }
  }, [workspaceMode]);

  useEffect(() => {
    const ownerUid = firebaseUser && firebaseUser.emailVerified ? firebaseUser.uid : null;
    const ownerKey = ownerUid ?? 'guest';
    if (hydratedOwnerKeyRef.current !== ownerKey) return;
    try {
      localStorage.setItem(
        storageKeyForAccount(studio.accountProfile, ownerUid),
        JSON.stringify(studio)
      );
    } catch {
      // Ignore storage errors
    }
  }, [studio, firebaseUser]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const clearTraceTimers = () => {
    traceTimersRef.current.forEach((id) => window.clearTimeout(id));
    traceTimersRef.current = [];
  };

  useEffect(() => () => clearTraceTimers(), []);

  const fitBlocksToViewport = useCallback((blocksToFit: CanvasBlock[]) => {
    if (blocksToFit.length === 0) {
      setPan({ x: 32, y: 24 });
      setZoom(1);
      return;
    }
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const headerH = vw < 640 ? 56 : 64;
    const padX = vw < 640 ? 24 : 56;
    const padTop = vw < 640 ? 56 : 72;
    const padBottom = vw < 640 ? 84 : 96;
    const availW = Math.max(260, vw - padX * 2);
    const availH = Math.max(240, vh - headerH - padTop - padBottom);

    const minX = Math.min(...blocksToFit.map((b) => b.x));
    const minY = Math.min(...blocksToFit.map((b) => b.y));
    const maxX = Math.max(...blocksToFit.map((b) => b.x + BLOCK_WIDTH));
    const maxY = Math.max(...blocksToFit.map((b) => b.y + BLOCK_HEIGHT));
    const contentW = Math.max(BLOCK_WIDTH, maxX - minX);
    const contentH = Math.max(BLOCK_HEIGHT, maxY - minY);

    const rawZoom = Math.min(availW / contentW, availH / contentH, 1);
    const nextZoom = Number(Math.max(0.42, Math.min(1, rawZoom)).toFixed(2));
    const nextPanX = Math.round((vw - contentW * nextZoom) / 2 - minX * nextZoom);
    const nextPanY = Math.round(
      padTop + (availH - contentH * nextZoom) / 2 - minY * nextZoom
    );
    setZoom(nextZoom);
    setPan({ x: nextPanX, y: nextPanY });
  }, []);

  // Automatically fit canvas on initial mount for mobile/tablet viewports
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 1200) {
      fitBlocksToViewport(studio.blocks);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const monthlySpend = useMemo(
    () =>
      studio.blocks.reduce(
        (sum, b) => sum + (b.status === 'Sleeping' ? 0 : b.monthlyEstimate),
        0
      ),
    [studio.blocks]
  );

  const canvasIdleSavingsUsd = useMemo(
    () =>
      studio.blocks.reduce(
        (sum, b) => sum + (b.idleDays && b.idleDays >= 7 ? b.monthlyEstimate : 0),
        0
      ),
    [studio.blocks]
  );

  const securityStats = useMemo(() => {
    let publicCount = 0;
    let privateCount = 0;
    let warnCount = 0;
    studio.blocks.forEach((b) => {
      const info = getBlockSecurityInfo(b);
      if (info.exposure.startsWith('Public')) publicCount += 1;
      else privateCount += 1;
      if (info.riskLevel === 'warn') warnCount += 1;
    });
    return { publicCount, privateCount, warnCount };
  }, [studio.blocks]);

  const selectedBlock =
    studio.blocks.find((b) => b.id === selectedBlockId) ?? null;
  const selectedWire =
    studio.wires.find((w) => w.id === selectedWireId) ?? null;

  const isProOrTeam = studio.planTier === 'pro' || studio.planTier === 'team';

  const openInspectorBlock = (id: string | null) => {
    setSelectedBlockId(id);
    if (id) {
      setSelectedWireId(null);
      setCliDrawerOpen(false);
    }
  };

  const openInspectorWire = (id: string | null) => {
    setSelectedWireId(id);
    if (id) {
      setSelectedBlockId(null);
      setCliDrawerOpen(false);
    }
  };

  const handleMoveBlock = useCallback((id: string, x: number, y: number) => {
    setStudio((prev) => {
      if (!preDragSnapshotRef.current) {
        preDragSnapshotRef.current = { blocks: prev.blocks, wires: prev.wires };
      }
      return {
        ...prev,
        blocks: prev.blocks.map((b) => (b.id === id ? { ...b, x, y } : b)),
      };
    });
  }, []);

  const handleCommitBlockMove = useCallback(() => {
    if (preDragSnapshotRef.current) {
      recordUndoSnapshot(
        preDragSnapshotRef.current.blocks,
        preDragSnapshotRef.current.wires
      );
      preDragSnapshotRef.current = null;
    }
  }, [recordUndoSnapshot]);

  const handleConnectBlocks = useCallback(
    (sourceId: string, targetId: string) => {
      if (sourceId === targetId) return;

      setStudio((prev) => {
        const exists = prev.wires.some(
          (w) =>
            (w.sourceId === sourceId && w.targetId === targetId) ||
            (w.sourceId === targetId && w.targetId === sourceId)
        );
        if (exists) return prev;

        const source = prev.blocks.find((b) => b.id === sourceId);
        const target = prev.blocks.find((b) => b.id === targetId);
        if (!source || !target) return prev;

        recordUndoSnapshot(prev.blocks, prev.wires);

        const config = resolveWireConfig(source, target);
        const newWire: CanvasWire = {
          id: `wire-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          sourceId,
          targetId,
          envKey: config.envKey,
          iamSummary: config.iamSummary,
          iamAction: config.iamAction,
          createdAt: 'Just now',
        };

        const nextBlocks = prev.blocks.map((b) => {
          if (b.id === sourceId) {
            return {
              ...b,
              envVars: [
                ...b.envVars.filter((ev) => ev.key !== config.envKey),
                { key: config.envKey, value: target.endpoint, autoWired: true },
              ],
              logs: [
                ...b.logs,
                {
                  id: `log-${Date.now()}`,
                  time: timeNow(),
                  message: `Auto-wired ${config.envKey} (${config.iamAction}) → ${target.name}`,
                },
              ],
            };
          }
          if (b.id === targetId && b.kind === 'storage' && !b.corsEnabled) {
            return { ...b, corsEnabled: true };
          }
          if (b.id === targetId && b.kind === 'knowledgebase' && source.kind === 'storage') {
            return {
              ...b,
              indexedDocs: (b.indexedDocs ?? 0) + (source.files?.length ?? 0),
            };
          }
          return b;
        });

        setToast(`Wired ${source.name} → ${target.name} (${config.envKey})`);

        return {
          ...prev,
          blocks: nextBlocks,
          wires: [...prev.wires, newWire],
          cliHistory: [
            {
              id: `cli-${Date.now()}`,
              timestamp: 'Just now',
              summary: `Wired ${source.name} → ${target.name} (${config.envKey})`,
              region: source.region,
              command: config.cliCommand,
            },
            ...prev.cliHistory,
          ],
        };
      });
    },
    [recordUndoSnapshot]
  );

  const handleDisconnectWire = (wireId: string) => {
    const wire = studio.wires.find((w) => w.id === wireId);
    if (!wire) return;
    recordUndoSnapshot(studio.blocks, studio.wires);

    setStudio((prev) => ({
      ...prev,
      wires: prev.wires.filter((w) => w.id !== wireId),
      blocks: prev.blocks.map((b) =>
        b.id === wire.sourceId
          ? {
              ...b,
              envVars: b.envVars.filter((ev) => ev.key !== wire.envKey),
            }
          : b
      ),
    }));
    setSelectedWireId(null);
    setToast(`Disconnected ${wire.envKey}`);
  };

  const handleRequestAddBlockAt = (
    pos?: { x: number; y: number },
    kind?: BlockKind
  ) => {
    setPendingDropPos(pos ?? null);
    setAddModalKind(kind);
    setAddModalOpen(true);
  };

  const spawnBlock = (payload: {
    kind: BlockKind;
    name: string;
    repo?: string;
    autoWireToId?: string;
    pos?: { x: number; y: number };
  }) => {
    const meta =
      BLOCK_CATALOG.find((c) => c.kind === payload.kind) ?? BLOCK_CATALOG[0];
    const id = `blk-${Date.now()}`;
    const fallbackX = 140 + ((studio.blocks.length * 96) % 520);
    const fallbackY = 140 + ((studio.blocks.length * 72) % 280);
    const pos = payload.pos ?? pendingDropPos ?? { x: fallbackX, y: fallbackY };

    recordUndoSnapshot(studio.blocks, studio.wires);

    const isGitHubRepo = Boolean(
      payload.repo && /github\.com\//i.test(payload.repo)
    );

    const newBlock: CanvasBlock = {
      id,
      kind: payload.kind,
      name: payload.name,
      subtitle:
        payload.kind === 'container'
          ? isGitHubRepo
            ? 'Custom App · From GitHub (Docker)'
            : 'Website / Web App · Docker Box'
          : payload.kind === 'bedrock'
            ? 'Claude 3.7 Sonnet · Serverless'
            : payload.kind === 'cognito'
              ? 'Email + Google OAuth JWT'
              : meta.plainRole,
      awsBacking: meta.awsBacking,
      region: studio.region,
      x: pos.x,
      y: pos.y,
      status: 'Deploying',
      deployStage: 1,
      monthlyEstimate: meta.monthlyEstimate,
      endpoint: buildEndpoint(payload.kind, payload.name, studio.region),
      repo: payload.repo,
      version:
        payload.kind === 'container'
          ? 'Box v1.0'
          : payload.kind === 'bedrock'
            ? '3.7 Sonnet'
            : payload.kind === 'knowledgebase'
              ? 'RAG v2'
              : payload.kind === 'cognito'
                ? 'OIDC'
                : payload.kind === 'dynamodb'
                  ? 'On-Demand'
                  : 'v1.0',
      corsEnabled: payload.kind === 'storage' ? true : undefined,
      publicAccess: payload.kind === 'storage' ? false : undefined,
      aiModel: payload.kind === 'bedrock' ? BEDROCK_MODELS[0].id : undefined,
      guardrailsEnabled: payload.kind === 'bedrock' ? true : undefined,
      authProvider: payload.kind === 'cognito' ? 'Email + Google OAuth' : undefined,
      tableBillingMode: payload.kind === 'dynamodb' ? 'PAY_PER_REQUEST' : undefined,
      indexedDocs: payload.kind === 'knowledgebase' ? 0 : undefined,
      dockerConfig:
        payload.kind === 'container'
          ? {
              blueprint: isGitHubRepo ? 'github' : 'web-app',
              runtime: 'node',
              sizeTier: 'starter',
              port: 3000,
              githubUrl: isGitHubRepo
                ? `https://${payload.repo!.replace(/^https?:\/\//, '')}`
                : undefined,
              autoPause: true,
              exposePublicUrl: true,
            }
          : undefined,
      envVars:
        payload.kind === 'api' || payload.kind === 'container'
          ? [{ key: 'NODE_ENV', value: 'production' }]
          : [],
      files: payload.kind === 'storage' ? [] : undefined,
      logs: [
        {
          id: `log-${Date.now()}-1`,
          time: timeNow(),
          message:
            payload.kind === 'container'
              ? `Packing Docker App Box in ${studio.region}...`
              : `Creating ${meta.awsBacking} in ${studio.region}...`,
        },
      ],
    };

    if (payload.kind === 'storage') {
      void createServerS3Bucket(slugify(`${payload.name}-bucket`), studio.region, true);
    }

    // Automatically choose the smartest logical partner when no manual wire override was set
    const resolvedAutoWireId = (() => {
      if (payload.autoWireToId === '__none__') return undefined;
      if (payload.autoWireToId) return payload.autoWireToId;
      const appBox = studio.blocks.find((b) => b.kind === 'container');
      const api = studio.blocks.find((b) => b.kind === 'api');
      const storage = studio.blocks.find((b) => b.kind === 'storage');
      const website = studio.blocks.find((b) => b.kind === 'website');
      const db = studio.blocks.find((b) => b.kind === 'database' || b.kind === 'dynamodb');
      if (
        payload.kind === 'database' ||
        payload.kind === 'storage' ||
        payload.kind === 'bedrock' ||
        payload.kind === 'dynamodb'
      ) {
        return appBox?.id ?? api?.id ?? website?.id;
      }
      if (payload.kind === 'knowledgebase') return storage?.id ?? appBox?.id ?? api?.id;
      if (payload.kind === 'cognito') return website?.id ?? appBox?.id ?? api?.id;
      if (payload.kind === 'website') return appBox?.id ?? api?.id;
      return db?.id ?? storage?.id ?? api?.id;
    })();

    const shouldAutoTidy = !payload.pos && !pendingDropPos;

    setStudio((prev) => {
      const nextRaw = [...prev.blocks, newBlock];
      const nextBlocks = shouldAutoTidy ? autoArrangeBlocks(nextRaw) : nextRaw;
      if (shouldAutoTidy) {
        window.setTimeout(() => fitBlocksToViewport(nextBlocks), 40);
      }
      return {
        ...prev,
        blocks: nextBlocks,
        cliHistory: [
          {
            id: `cli-${Date.now()}`,
            timestamp: 'Just now',
            summary: `Launched ${payload.name} (${meta.awsBacking})`,
            region: prev.region,
            command: buildCreateCli(payload.kind, payload.name, prev.region),
          },
          ...prev.cliHistory,
        ],
      };
    });

    setPendingDropPos(null);
    setToast(`Adding ${payload.name} automatically...`);

    window.setTimeout(() => {
      setStudio((prev) => ({
        ...prev,
        blocks: prev.blocks.map((b) =>
          b.id === id ? { ...b, deployStage: 2 } : b
        ),
      }));
    }, 350);

    window.setTimeout(() => {
      setStudio((prev) => ({
        ...prev,
        blocks: prev.blocks.map((b) =>
          b.id === id ? { ...b, deployStage: 3 } : b
        ),
      }));
    }, 700);

    window.setTimeout(() => {
      setStudio((prev) => ({
        ...prev,
        blocks: prev.blocks.map((b) =>
          b.id === id
            ? {
                ...b,
                status: 'Live',
                deployStage: undefined,
                logs: [
                  ...b.logs,
                  {
                    id: `log-${Date.now()}-ok`,
                    time: timeNow(),
                    message: 'Secured with least-privilege IAM and live.',
                  },
                ],
              }
            : b
        ),
      }));
      if (resolvedAutoWireId) {
        const isTargetService =
          payload.kind === 'database' ||
          payload.kind === 'storage' ||
          payload.kind === 'bedrock' ||
          payload.kind === 'knowledgebase' ||
          payload.kind === 'cognito' ||
          payload.kind === 'dynamodb';
        if (isTargetService) handleConnectBlocks(resolvedAutoWireId, id);
        else handleConnectBlocks(id, resolvedAutoWireId);
      } else {
        setToast(`${payload.name} is live and secured`);
      }
    }, 1050);
  };

  const handleDropNewBlockKind = (kind: BlockKind, pos: { x: number; y: number }) => {
    const meta = BLOCK_CATALOG.find((c) => c.kind === kind) ?? BLOCK_CATALOG[0];
    const count = studio.blocks.filter((b) => b.kind === kind).length + 1;
    const uniqueName = count === 1 ? meta.defaultName : `${meta.defaultName}-${count}`;
    spawnBlock({
      kind,
      name: uniqueName,
      repo: meta.sampleRepo || undefined,
      pos,
    });
  };

  const handleUpdateBlock = (
    blockId: string,
    patch: Partial<CanvasBlock>,
    logMsg?: string
  ) => {
    recordUndoSnapshot(studio.blocks, studio.wires);
    setStudio((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === blockId
          ? {
              ...b,
              ...patch,
              logs: logMsg
                ? [...b.logs, { id: `log-${Date.now()}`, time: timeNow(), message: logMsg }]
                : b.logs,
            }
          : b
      ),
    }));
    if (logMsg) setToast(logMsg);
  };

  const handleSyncKnowledgeBase = (blockId: string) => {
    const kb = studio.blocks.find((b) => b.id === blockId);
    if (!kb) return;
    const connectedStorageIds = studio.wires
      .filter((w) => w.sourceId === blockId || w.targetId === blockId)
      .map((w) => (w.sourceId === blockId ? w.targetId : w.sourceId));
    const connectedBuckets = studio.blocks.filter(
      (b) => b.kind === 'storage' && connectedStorageIds.includes(b.id)
    );
    const docCount = connectedBuckets.reduce((sum, b) => sum + (b.files?.length ?? 0), 0);
    const finalCount = Math.max(docCount, kb.indexedDocs ?? 0);

    setStudio((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === blockId
          ? {
              ...b,
              indexedDocs: finalCount,
              logs: [
                ...b.logs,
                {
                  id: `log-${Date.now()}-rag`,
                  time: timeNow(),
                  message:
                    connectedBuckets.length > 0
                      ? `Vector sync complete: ${finalCount} documents embedded from S3.`
                      : 'No S3 bucket wired yet — drag a wire from File Storage to index PDFs.',
                },
              ],
            }
          : b
      ),
      cliHistory: [
        {
          id: `cli-${Date.now()}`,
          timestamp: 'Just now',
          summary: `Synced Bedrock Knowledge Base (${kb.name})`,
          region: kb.region,
          command: `aws bedrock-agent start-ingestion-job --knowledge-base-id ${kb.name} --region ${kb.region}`,
        },
        ...prev.cliHistory,
      ],
    }));
    setToast(
      connectedBuckets.length > 0
        ? `Indexed ${finalCount} S3 docs into ${kb.name}`
        : `Wire an S3 Storage block to ${kb.name} to index documents`
    );
  };

  const handleToggleSleep = (id: string) => {
    const target = studio.blocks.find((b) => b.id === id);
    if (!target) return;
    recordUndoSnapshot(studio.blocks, studio.wires);
    const nextStatus = target.status === 'Sleeping' ? 'Live' : 'Sleeping';

    setStudio((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === id
          ? {
              ...b,
              status: nextStatus,
              idleDays: nextStatus === 'Sleeping' ? undefined : b.idleDays,
              logs: [
                ...b.logs,
                {
                  id: `log-${Date.now()}-slp`,
                  time: timeNow(),
                  message:
                    nextStatus === 'Sleeping'
                      ? 'Service put to sleep ($0/mo compute).'
                      : 'Service woken up and serving requests.',
                },
              ],
            }
          : b
      ),
      cliHistory: [
        {
          id: `cli-${Date.now()}`,
          timestamp: 'Just now',
          summary: `${nextStatus === 'Sleeping' ? 'Slept' : 'Woke'} ${target.name}`,
          region: target.region,
          command: `aws apprunner ${nextStatus === 'Sleeping' ? 'pause-service' : 'resume-service'} --service-name ${target.name} --region ${target.region}`,
        },
        ...prev.cliHistory,
      ],
    }));

    if (target.kind === 'container' && target.dockerConfig?.awsServiceArn) {
      void toggleAppBoxPowerOnServer({
        action: nextStatus === 'Sleeping' ? 'pause' : 'resume',
        serviceArn: target.dockerConfig.awsServiceArn,
        region: target.region,
      });
    }

    setToast(
      nextStatus === 'Sleeping'
        ? `${target.name} is paused (saving $${target.monthlyEstimate.toFixed(2)}/mo)`
        : `${target.name} is awake and live`
    );
  };

  const handleDeployAppBox = async (blockId: string) => {
    const target = studio.blocks.find((b) => b.id === blockId);
    if (!target) return;
    const cfg = getEffectiveDockerConfig(target);
    setDeployingBlockId(blockId);

    setStudio((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === blockId ? { ...b, status: 'Deploying', deployStage: 1 } : b
      ),
    }));

    window.setTimeout(() => {
      setStudio((prev) => ({
        ...prev,
        blocks: prev.blocks.map((b) =>
          b.id === blockId && b.status === 'Deploying' ? { ...b, deployStage: 2 } : b
        ),
      }));
    }, 320);

    const res = await deployAppBoxToServer({
      name: target.name,
      region: target.region,
      port: cfg.port,
      sizeTier: cfg.sizeTier,
      exposePublicUrl: cfg.exposePublicUrl,
      envVars: target.envVars.map((e) => ({ key: e.key, value: e.value })),
    });

    setDeployingBlockId(null);

    setStudio((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => {
        if (b.id !== blockId) return b;
        const currentCfg = getEffectiveDockerConfig(b);
        return {
          ...b,
          status: 'Live',
          deployStage: undefined,
          endpoint: res.serviceUrl || b.endpoint,
          dockerConfig: {
            ...currentCfg,
            awsServiceArn: res.serviceArn ?? currentCfg.awsServiceArn,
            ecrRepoUri: res.ecrRepoUri ?? currentCfg.ecrRepoUri,
            liveAwsDeployed: Boolean(res.ok && res.deployed && res.mode === 'aws-live'),
          },
          logs: [
            ...b.logs,
            {
              id: `log-${Date.now()}-box`,
              time: timeNow(),
              message: res.message,
            },
          ],
        };
      }),
    }));

    setToast(res.message);
  };

  const handleRedeploy = (id: string) => {
    const target = studio.blocks.find((b) => b.id === id);
    if (!target) return;

    setStudio((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === id ? { ...b, status: 'Deploying', deployStage: 1 } : b
      ),
    }));

    window.setTimeout(() => {
      setStudio((prev) => ({
        ...prev,
        blocks: prev.blocks.map((b) =>
          b.id === id ? { ...b, deployStage: 2 } : b
        ),
      }));
    }, 450);

    window.setTimeout(() => {
      setStudio((prev) => ({
        ...prev,
        blocks: prev.blocks.map((b) =>
          b.id === id
            ? {
                ...b,
                status: 'Live',
                deployStage: undefined,
                logs: [
                  ...b.logs,
                  {
                    id: `log-${Date.now()}-red`,
                    time: timeNow(),
                    message: 'Zero-downtime redeploy completed.',
                  },
                ],
              }
            : b
        ),
        cliHistory: [
          {
            id: `cli-${Date.now()}`,
            timestamp: 'Just now',
            summary: `Redeployed ${target.name}`,
            region: target.region,
            command: `aws apprunner start-deployment --service-name ${target.name} --region ${target.region}`,
          },
          ...prev.cliHistory,
        ],
      }));
      setToast(`${target.name} redeployed`);
    }, 1050);
  };

  const handleDeleteBlock = (id: string) => {
    const target = studio.blocks.find((b) => b.id === id);
    if (!target) return;
    recordUndoSnapshot(studio.blocks, studio.wires);

    setStudio((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => b.id !== id),
      wires: prev.wires.filter((w) => w.sourceId !== id && w.targetId !== id),
      cliHistory: [
        {
          id: `cli-${Date.now()}`,
          timestamp: 'Just now',
          summary: `Removed ${target.name} from canvas`,
          region: target.region,
          command: `aws resourcegroupstaggingapi untag-resources --resource-arn-list arn:aws:${target.region}:482910384721:${target.name}`,
        },
        ...prev.cliHistory,
      ],
    }));
    setSelectedBlockId(null);
    setToast(`Removed ${target.name}`);
  };

  // Real Server S3 Upload Handler
  const handleDropFilesOnBucket = async (blockId: string, files: File[]) => {
    const target = studio.blocks.find((b) => b.id === blockId);
    if (!target || files.length === 0) return;

    const bucketSlug = slugify(target.endpoint.replace(/^s3:\/\//, '') || `${target.name}-bucket`);
    await createServerS3Bucket(bucketSlug, target.region, Boolean(target.corsEnabled));

    let syncedCount = 0;
    for (const file of files.slice(0, 6)) {
      try {
        const b64 = await readFileAsBase64(file);
        const ok = await uploadServerS3File(bucketSlug, file.name, b64);
        if (ok) syncedCount += 1;
      } catch {
        // Continue uploading remaining files
      }
    }

    const newFiles = files.map((f) => ({
      id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: f.name,
      sizeBytes: f.size,
      uploadedAt: 'Just now',
    }));

    setStudio((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === blockId
          ? {
              ...b,
              files: [...newFiles, ...(b.files ?? [])],
              logs: [
                ...b.logs,
                {
                  id: `log-${Date.now()}-up`,
                  time: timeNow(),
                  message: `Uploaded ${files.length} file${files.length > 1 ? 's' : ''} (${syncedCount > 0 ? 'synced via S3 API' : 'saved locally'}).`,
                },
              ],
            }
          : b
      ),
      cliHistory: [
        {
          id: `cli-${Date.now()}`,
          timestamp: 'Just now',
          summary: `Uploaded ${files.length} file${files.length > 1 ? 's' : ''} to ${target.name}`,
          region: target.region,
          command: `aws s3 cp ./${files[0].name} s3://${bucketSlug}/${files[0].name} --region ${target.region}`,
        },
        ...prev.cliHistory,
      ],
    }));

    setToast(
      `Uploaded ${files.length} file${files.length > 1 ? 's' : ''} to ${target.name}`
    );
  };

  const handleDeleteFile = (blockId: string, fileId: string) => {
    const target = studio.blocks.find((b) => b.id === blockId);
    const file = target?.files?.find((f) => f.id === fileId);
    if (target && file) {
      const bucketSlug = slugify(target.endpoint.replace(/^s3:\/\//, '') || `${target.name}-bucket`);
      void deleteServerS3Object(bucketSlug, file.name);
    }
    setStudio((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === blockId
          ? { ...b, files: (b.files ?? []).filter((f) => f.id !== fileId) }
          : b
      ),
    }));
  };

  const handleShareFile = async (blockId: string, fileName: string) => {
    const target = studio.blocks.find((b) => b.id === blockId);
    if (!target) return;
    const bucketSlug = slugify(target.endpoint.replace(/^s3:\/\//, '') || `${target.name}-bucket`);
    const signed = await createServerPresignedUrl(bucketSlug, fileName);
    const shareUrl = signed ?? `https://${bucketSlug}.s3.${target.region}.amazonaws.com/${fileName}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setToast(signed ? 'Copied 1-hour signed S3 share link' : 'Copied S3 object URL');
    } catch {
      setToast('Share link ready');
    }
  };

  const handleToggleCors = (blockId: string) => {
    const target = studio.blocks.find((b) => b.id === blockId);
    if (!target) return;
    const next = !target.corsEnabled;
    setStudio((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === blockId ? { ...b, corsEnabled: next } : b
      ),
      cliHistory: [
        {
          id: `cli-${Date.now()}`,
          timestamp: 'Just now',
          summary: `${next ? 'Enabled' : 'Disabled'} browser CORS on ${target.name}`,
          region: target.region,
          command: `aws s3api put-bucket-cors --bucket ${target.name}-bucket --cors-configuration file://clearcloud-cors.json`,
        },
        ...prev.cliHistory,
      ],
    }));
    setToast(`CORS ${next ? 'enabled' : 'disabled'} on ${target.name}`);
  };

  const handleSyncAwsFromServer = async () => {
    setSyncingAws(true);
    const [st, costs, s3Res] = await Promise.all([
      fetchServerStatus(),
      fetchServerCosts(),
      fetchServerS3Buckets(),
    ]);
    setSyncingAws(false);
    if (st) setServerStatus(st);
    if (costs) setServerCosts(costs);

    // Never spawn local demo/practice buckets onto the canvas when AWS is not connected
    if (st?.mode !== 'aws-live' || s3Res?.mode !== 'aws-live') {
      setBudgetPopoverOpen(false);
      setAwsConnectOpen(true);
      setToast('Connect your AWS account first to sync real S3 buckets.');
      return;
    }

    const liveAwsBuckets = s3Res.buckets.filter((bkt) => bkt.source === 'aws');
    if (liveAwsBuckets.length > 0) {
      let added = 0;
      setStudio((prev) => {
        const existingNames = new Set(prev.blocks.map((b) => b.name));
        const newBlocks: CanvasBlock[] = [];
        liveAwsBuckets.slice(0, 4).forEach((bkt, idx) => {
          if (!existingNames.has(bkt.name)) {
            added += 1;
            newBlocks.push({
              id: `blk-sync-${Date.now()}-${idx}`,
              kind: 'storage',
              name: bkt.name,
              subtitle: 'Synced from AWS S3',
              awsBacking: 'Amazon S3',
              region: bkt.region,
              x: 820,
              y: 120 + (prev.blocks.length + idx) * 145,
              status: 'Live',
              monthlyEstimate: 0.45,
              endpoint: `s3://${bkt.name}`,
              version: 'S3',
              corsEnabled: bkt.corsEnabled,
              publicAccess: bkt.publicAccess === 'public-read',
              envVars: [],
              files: [],
              logs: [
                {
                  id: `log-sync-${Date.now()}-${idx}`,
                  time: timeNow(),
                  message: 'Synced bucket from live AWS account.',
                },
              ],
            });
          }
        });
        if (newBlocks.length === 0) return prev;
        recordUndoSnapshot(prev.blocks, prev.wires);
        return { ...prev, blocks: [...prev.blocks, ...newBlocks] };
      });
      setToast(
        added > 0
          ? `Synced ${added} real AWS S3 bucket${added > 1 ? 's' : ''} onto canvas`
          : 'Live AWS S3 buckets are already up to date on your canvas'
      );
    } else {
      setToast('Connected to AWS — no S3 buckets found in this account yet');
    }
  };

  // Auto-Fix Security, Bedrock Guardrails & Idle Warnings
  const handleAutoFixSecurity = () => {
    if (securityStats.warnCount === 0) {
      setToast('No security or idle warnings found');
      return;
    }
    recordUndoSnapshot(studio.blocks, studio.wires);
    let saved = 0;

    setStudio((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => {
        if (b.status === 'Live' && b.idleDays && b.idleDays >= 7) {
          saved += b.monthlyEstimate;
          return {
            ...b,
            status: 'Sleeping',
            idleDays: undefined,
            logs: [
              ...b.logs,
              {
                id: `log-${Date.now()}-sec-slp`,
                time: timeNow(),
                message: 'Security X-Ray slept exposed idle service ($0/mo).',
              },
            ],
          };
        }
        if (b.kind === 'storage' && (!b.corsEnabled || b.publicAccess)) {
          return {
            ...b,
            corsEnabled: true,
            publicAccess: false,
            logs: [
              ...b.logs,
              {
                id: `log-${Date.now()}-sec-s3`,
                time: timeNow(),
                message: 'Locked bucket to private encryption and enabled browser CORS.',
              },
            ],
          };
        }
        if (b.kind === 'bedrock' && !b.guardrailsEnabled) {
          return {
            ...b,
            guardrailsEnabled: true,
            logs: [
              ...b.logs,
              {
                id: `log-${Date.now()}-sec-ai`,
                time: timeNow(),
                message: 'Security X-Ray activated Bedrock PII & prompt guardrails.',
              },
            ],
          };
        }
        return b;
      }),
      cliHistory: [
        {
          id: `cli-${Date.now()}`,
          timestamp: 'Just now',
          summary: 'Security X-Ray auto-fixed idle exposure, S3 CORS & AI guardrails',
          region: prev.region,
          command: `aws bedrock create-guardrail --name clearcloud-default --region ${prev.region} && aws s3api put-bucket-cors --bucket user-uploads-bucket --cors-configuration file://clearcloud-cors.json`,
        },
        ...prev.cliHistory,
      ],
    }));

    setToast(
      saved > 0
        ? `Fixed all security warnings & saved $${saved.toFixed(2)}/mo`
        : 'Fixed all security warnings'
    );
  };

  // Pro Automation: Scheduled Auto-Sleep Policy
  const handleAutoSleepPolicyChange = (policy: AutoSleepPolicy) => {
    if (!isProOrTeam && policy !== 'off') {
      setPricingModalOpen(true);
      setToast('Scheduled Auto-Sleep is included in Pro Automation');
      return;
    }

    const threshold = policy === '7d' ? 7 : policy === '14d' ? 14 : 9999;
    let sleptCount = 0;
    let savedUsd = 0;

    setStudio((prev) => {
      const nextBlocks = prev.blocks.map((b) => {
        if (policy !== 'off' && b.status === 'Live' && b.idleDays && b.idleDays >= threshold) {
          sleptCount += 1;
          savedUsd += b.monthlyEstimate;
          return {
            ...b,
            status: 'Sleeping' as const,
            idleDays: undefined,
            logs: [
              ...b.logs,
              {
                id: `log-${Date.now()}-auto`,
                time: timeNow(),
                message: `Scheduled Auto-Sleep (${policy}) paused idle service ($0/mo).`,
              },
            ],
          };
        }
        return b;
      });
      return {
        ...prev,
        autoSleepPolicy: policy,
        blocks: nextBlocks,
      };
    });

    if (sleptCount > 0) {
      setToast(
        `Auto-Sleep (${policy}) paused ${sleptCount} idle service${sleptCount > 1 ? 's' : ''} — saved $${savedUsd.toFixed(2)}/mo`
      );
    } else {
      setToast(
        policy === 'off'
          ? 'Scheduled Auto-Sleep turned off'
          : `Scheduled Auto-Sleep active (${policy} idle threshold)`
      );
    }
  };

  // Pro Automation: Multi-Account Environment Switcher (Prod requires manual confirmation)
  const performSwitchAccountProfile = async (nextProfile: AccountProfile) => {
    const meta = ACCOUNT_PROFILES.find((a) => a.id === nextProfile);
    const ownerUid = firebaseUser && firebaseUser.emailVerified ? firebaseUser.uid : null;
    const loaded = loadStudioState(nextProfile, ownerUid);
    let nextState: CanvasStudioState = {
      ...loaded,
      planTier: studio.planTier,
      accountProfile: nextProfile,
    };

    if (firebaseUser && firebaseUser.emailVerified) {
      try {
        const cloudSnap = await loadCloudWorkspace(firebaseUser.uid, nextProfile);
        if (cloudSnap) {
          skipNextCloudSaveRef.current = true;
          nextState = {
            ...nextState,
            region: cloudSnap.region,
            monthlyBudgetCap: cloudSnap.monthlyBudgetCap,
            autoSleepPolicy: cloudSnap.autoSleepPolicy,
            blocks: cloudSnap.blocks,
            wires: cloudSnap.wires,
          };
        }
      } catch {
        // Fallback to local profile state if offline
      }
    }

    setStudio(nextState);
    setPastHistory([]);
    setFutureHistory([]);
    setSelectedBlockId(null);
    setSelectedWireId(null);
    fitBlocksToViewport(nextState.blocks);
    setToast(`Switched workspace to ${meta?.label ?? nextProfile}`);
  };

  const handleSwitchAccountProfile = async (nextProfile: AccountProfile) => {
    if (nextProfile === studio.accountProfile) return;
    const meta = ACCOUNT_PROFILES.find((a) => a.id === nextProfile);
    if (meta?.requiresPro && !isProOrTeam) {
      setPricingModalOpen(true);
      setBudgetPopoverOpen(false);
      setToast('Multi-Account switching is included in Pro Automation');
      return;
    }
    if (nextProfile === 'prod-aws') {
      setBudgetPopoverOpen(false);
      setSecurityConfirm({
        title: 'Switch to Live Production workspace?',
        description:
          'Live Production connects to real customer-facing infrastructure. Confirm manually before making edits here.',
        consequences: [
          'Changes made in Production affect live customer services and billing.',
          'You can switch back to Practice (Dev) anytime.',
        ],
        confirmLabel: 'Enter Live Production',
        requireTypedText: 'PROD',
        tone: 'security',
        onConfirm: () => {
          void performSwitchAccountProfile(nextProfile);
        },
      });
      return;
    }
    await performSwitchAccountProfile(nextProfile);
  };

  const handleActivateLicenseKey = async (key: string) => {
    const res = await activateServerLicenseKey(key);
    if (res.status) {
      setLicenseStatus(res.status);
    }
    if (res.ok && res.status) {
      setStudio((prev) => ({ ...prev, planTier: res.status!.planTier }));
      const refreshed = await fetchBillingStatus();
      if (refreshed) setBillingStatus(refreshed);
      setToast(`Activated ${res.status.edition}`);
    }
    return { ok: res.ok, error: res.error };
  };

  const handleStartCheckout = async (
    tier: 'pro' | 'team',
    billingCycle: 'monthly' | 'yearly'
  ) => {
    if (!firebaseUser || !firebaseUser.emailVerified || !firebaseUser.email) {
      return { ok: false, error: 'Please sign in to your account before purchasing a plan.' };
    }
    return createBillingCheckout({
      tier,
      billingCycle,
      customerEmail: firebaseUser.email,
      customerName: firebaseUser.displayName || undefined,
    });
  };

  const handleVerifyCheckoutSession = async (sessionId: string) => {
    const res = await verifyBillingCheckoutSession({ sessionId });
    if (res.ok && res.license) {
      setLicenseStatus(res.license);
      setStudio((prev) => ({ ...prev, planTier: res.license!.planTier }));
      try {
        sessionStorage.removeItem('clearcloud_pending_checkout_session');
      } catch {
        // Ignore storage restrictions
      }
      const refreshed = await fetchBillingStatus();
      if (refreshed) setBillingStatus(refreshed);
      setToast(`Payment verified — ${res.license.edition} is now active!`);
    }
    return { ok: res.ok, pending: res.pending, error: res.error };
  };

  const handleRestorePurchase = async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      return { ok: false, error: 'Please sign in to your account first.' };
    }
    const res = await restoreBillingPurchase();
    if (res.ok && res.license) {
      setLicenseStatus(res.license);
      setStudio((prev) => ({ ...prev, planTier: res.license!.planTier }));
      const refreshed = await fetchBillingStatus();
      if (refreshed) setBillingStatus(refreshed);
      setToast(`Subscription verified — ${res.license.edition} is now active!`);
    }
    return { ok: res.ok, error: res.error };
  };

  const handleGoogleSignIn = async () => {
    if (!isFirebaseConfigured) {
      setToast('Running in Local Open-Source Mode — workspace saves automatically in your browser');
      return;
    }
    setAuthBusy(true);
    try {
      const user = await signInWithGoogle();
      setToast(`Signed in as ${user.email || user.displayName || 'Builder'} — cloud sync active`);
    } catch {
      setToast('Google sign-in was cancelled or blocked by popup settings');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      setActiveAwsRoleContext(null);
      setLicenseStatus(FREE_LICENSE_FALLBACK);
      setBillingStatus((prev) =>
        prev ? { ...prev, license: FREE_LICENSE_FALLBACK } : null
      );
      try {
        sessionStorage.removeItem('clearcloud_pending_checkout_session');
      } catch {
        // Ignore storage restrictions
      }
      await signOutAccount();
      setToast('Signed out — session and account data cleared');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveAwsConnection = async (payload: {
    accountProfile: AccountProfile;
    label: string;
    roleArn: string;
    externalId: string;
    region: AwsRegion;
  }) => {
    if (firebaseUser && firebaseUser.emailVerified) {
      await ensureUserProfile(firebaseUser, payload.region);
      await saveCloudAwsConnection(firebaseUser.uid, payload);
      const refreshed = await loadCloudAwsConnections(firebaseUser.uid);
      setActiveAwsRoleContext({
        roleArn: payload.roleArn,
        externalId: payload.externalId,
        region: payload.region,
      });
      setCloudConnections(refreshed);
      const [st, costs] = await Promise.all([fetchServerStatus(), fetchServerCosts()]);
      if (st) setServerStatus(st);
      if (costs) setServerCosts(costs);
      setToast(`Saved scoped IAM Role for ${payload.label}`);
    } else {
      setCloudConnections((prev) => [
        ...prev.filter((c) => c.accountProfile !== payload.accountProfile),
        { ...payload, ownerId: 'local' },
      ]);
      setToast(`Verified IAM Role for ${payload.label} (sign in to sync across devices)`);
    }
  };

  // Playable Live Test Request Runner (including POST /ask-ai)
  const runLiveRequest = useCallback(
    (scenarioToRun: RequestScenario = traceScenario) => {
      clearTraceTimers();
      setTraceRunning(true);
      setTraceHops([]);
      setTraceHint(null);
      setActiveTraceBlockIds([]);
      setErrorTraceBlockIds([]);
      setActiveTraceWireIds([]);

      const entry =
        studio.blocks.find((b) => b.kind === 'website') ??
        studio.blocks.find((b) => b.kind === 'container') ??
        studio.blocks.find((b) => b.kind === 'api') ??
        studio.blocks[0];

      if (!entry) {
        setTraceRunning(false);
        setTraceHint('Add a Website, Docker App Box, or App Server to test your app.');
        return;
      }

      const plannedHops: RequestTraceHop[] = [];
      const visited = new Set<string>();
      const queue: { block: CanvasBlock; viaWireId?: string }[] = [{ block: entry }];
      let sawStorage = false;
      let sawAi = false;
      let stoppedOnError = false;

      while (queue.length > 0 && plannedHops.length < 7) {
        const current = queue.shift()!;
        if (visited.has(current.block.id)) continue;
        visited.add(current.block.id);

        if (current.block.kind === 'storage') sawStorage = true;
        if (current.block.kind === 'bedrock' || current.block.kind === 'knowledgebase') {
          sawAi = true;
        }

        if (current.block.status === 'Sleeping') {
          plannedHops.push({
            id: `hop-${current.block.id}`,
            blockId: current.block.id,
            blockName: current.block.name,
            wireId: current.viaWireId,
            status: 'error',
            code: 503,
            latencyMs: 9,
            detail: `${current.block.name} is Sleeping — wake it up so live requests succeed.`,
            fixAction: 'wake',
          });
          stoppedOnError = true;
          break;
        }

        if (
          scenarioToRun === 'upload' &&
          current.block.kind === 'storage' &&
          !current.block.corsEnabled
        ) {
          plannedHops.push({
            id: `hop-${current.block.id}`,
            blockId: current.block.id,
            blockName: current.block.name,
            wireId: current.viaWireId,
            status: 'error',
            code: 403,
            latencyMs: 16,
            detail: showTechDetails
              ? `Browser upload blocked by missing CORS policy on ${current.block.name}.`
              : `File uploads are currently blocked on ${current.block.name} — turn on Upload Access to allow them.`,
            fixAction: 'cors',
          });
          stoppedOnError = true;
          break;
        }

        if (
          scenarioToRun === 'ask-ai' &&
          current.block.kind === 'bedrock' &&
          !current.block.guardrailsEnabled
        ) {
          plannedHops.push({
            id: `hop-${current.block.id}`,
            blockId: current.block.id,
            blockName: current.block.name,
            wireId: current.viaWireId,
            status: 'warn',
            code: 206,
            latencyMs: 142,
            detail: showTechDetails
              ? `${current.block.name} responded, but PII & Prompt Guardrails are disabled.`
              : `${current.block.name} responded, but AI Safety Filter is turned off.`,
            fixAction: 'guardrails',
          });
          stoppedOnError = true;
          break;
        }

        plannedHops.push({
          id: `hop-${current.block.id}`,
          blockId: current.block.id,
          blockName: current.block.name,
          wireId: current.viaWireId,
          status: 'ok',
          code: 200,
          latencyMs:
            current.block.kind === 'website'
              ? 14
              : current.block.kind === 'cognito'
                ? 21
                : current.block.kind === 'api'
                  ? 34
                  : current.block.kind === 'knowledgebase'
                    ? 58
                    : current.block.kind === 'bedrock'
                      ? 148
                      : current.block.kind === 'dynamodb'
                        ? 11
                        : 19,
          detail: 'OK',
        });

        if (
          scenarioToRun === 'health' &&
          (current.block.kind === 'api' || current.block.kind === 'container')
        ) {
          break;
        }

        const outgoing = studio.wires.filter((w) => w.sourceId === current.block.id);
        for (const wire of outgoing) {
          const target = studio.blocks.find((b) => b.id === wire.targetId);
          if (!target) continue;
          if (scenarioToRun === 'checkout' && (target.kind === 'storage' || target.kind === 'bedrock' || target.kind === 'knowledgebase')) continue;
          if (scenarioToRun === 'upload' && (target.kind === 'database' || target.kind === 'bedrock' || target.kind === 'dynamodb')) continue;
          if (scenarioToRun === 'ask-ai' && target.kind === 'database') continue;
          queue.push({ block: target, viaWireId: wire.id });
        }
      }

      plannedHops.forEach((hop, idx) => {
        const timer = window.setTimeout(() => {
          if (hop.wireId) {
            setActiveTraceWireIds((prev) => [...prev, hop.wireId!]);
          }
          if (hop.status === 'error' || hop.status === 'warn') {
            setErrorTraceBlockIds((prev) => [...prev, hop.blockId]);
          } else {
            setActiveTraceBlockIds((prev) => [...prev, hop.blockId]);
          }
          setTraceHops((prev) => [...prev, hop]);

          if (idx === plannedHops.length - 1) {
            setTraceRunning(false);
            if (!stoppedOnError && scenarioToRun === 'upload' && !sawStorage) {
              setTraceHint(
                'No File Storage (S3) is connected yet — connect one to test file uploads.'
              );
            } else if (!stoppedOnError && scenarioToRun === 'ask-ai' && !sawAi) {
              setTraceHint(
                'No AI Assistant (Bedrock) is connected yet — add one or load an AI Docker template.'
              );
            } else if (!stoppedOnError) {
              const totalMs = plannedHops.reduce((s, h) => s + h.latencyMs, 0);
              setTraceHint(
                showTechDetails
                  ? `All ${plannedHops.length} hops succeeded in ${totalMs}ms.`
                  : `All ${plannedHops.length} connected parts responded smoothly.`
              );
            }
          }
        }, idx * 480 + 120);
        traceTimersRef.current.push(timer);
      });
    },
    [studio.blocks, studio.wires, traceScenario, showTechDetails]
  );

  const handleFixTraceHop = (hop: RequestTraceHop) => {
    if (hop.fixAction === 'wake') {
      handleToggleSleep(hop.blockId);
    } else if (hop.fixAction === 'cors') {
      handleToggleCors(hop.blockId);
    } else if (hop.fixAction === 'guardrails') {
      handleUpdateBlock(
        hop.blockId,
        { guardrailsEnabled: true },
        'Enabled Bedrock PII & Prompt Guardrails.'
      );
    }
    window.setTimeout(() => runLiveRequest(traceScenario), 220);
  };

  const handleAutoArrange = () => {
    if (studio.blocks.length === 0) return;
    recordUndoSnapshot(studio.blocks, studio.wires);
    const arranged = autoArrangeBlocks(studio.blocks);
    setStudio((prev) => ({
      ...prev,
      blocks: arranged,
    }));
    fitBlocksToViewport(arranged);
    setToast('Auto-arranged stack layout');
  };

  const handleLoadTemplate = (template: TemplateId) => {
    recordUndoSnapshot(studio.blocks, studio.wires);
    const base = getTemplateById(template, studio.region);
    const meta = TEMPLATE_CATALOG.find((t) => t.id === template);

    setStudio({
      ...base,
      planTier: studio.planTier,
      accountProfile: studio.accountProfile,
      autoSleepPolicy: studio.autoSleepPolicy,
    });
    setSelectedBlockId(null);
    setSelectedWireId(null);
    fitBlocksToViewport(base.blocks);
    setTraceHops([]);
    setActiveTraceBlockIds([]);
    setErrorTraceBlockIds([]);
    setActiveTraceWireIds([]);
    if (meta?.suggestedScenario) {
      setTraceScenario(meta.suggestedScenario);
    }
    setToast(
      template === 'blank'
        ? 'Started a fresh blank canvas'
        : `Loaded ${meta?.title ?? 'template'} onto your canvas`
    );
  };

  const handleFitView = () => {
    fitBlocksToViewport(studio.blocks);
  };

  const handleRegionChange = (region: AwsRegion) => {
    setStudio((prev) => ({ ...prev, region }));
    void updateServerRegion(region);
    setToast(`Default region switched to ${region}`);
  };

  const handleBudgetChange = (cap: number) => {
    setStudio((prev) => ({ ...prev, monthlyBudgetCap: cap }));
    void updateServerBudget(cap);
  };

  const overBudget = monthlySpend > studio.monthlyBudgetCap;
  const currentAccountMeta =
    ACCOUNT_PROFILES.find((a) => a.id === studio.accountProfile) ?? ACCOUNT_PROFILES[0];
  const rightPanelOffsetClass = cliDrawerOpen
    ? 'sm:right-[28rem]'
    : selectedBlock || selectedWire
      ? 'sm:right-96'
      : '';

  const handleSwitchMode = (nextMode: 'visual' | 'guided') => {
    setMobileMenuOpen(false);
    setWorkspaceMode(nextMode);
    setBudgetPopoverOpen(false);
    if (nextMode === 'visual') {
      const arranged = autoArrangeBlocks(studio.blocks);
      setStudio((prev) => ({ ...prev, blocks: arranged }));
      window.setTimeout(() => fitBlocksToViewport(arranged), 60);
      setToast('Switched to Visual Map');
    } else {
      setTraceOpen(false);
      setXrayMode(false);
      setToast('Switched to Simple Steps');
    }
  };

  const handleReturnToWorkspace = () => {
    setMobileMenuOpen(false);
    setSelectedBlockId(null);
    setSelectedWireId(null);
    setCliDrawerOpen(false);
    setTemplatesModalOpen(false);
    setPricingModalOpen(false);
    setAddModalOpen(false);
    setAwsConnectOpen(false);
    setBudgetPopoverOpen(false);
    setShowAdvancedPopover(false);
    setXrayMode(false);
    setTraceOpen(false);
    clearTraceTimers();
    setActiveTraceBlockIds([]);
    setErrorTraceBlockIds([]);
    setActiveTraceWireIds([]);
    if (workspaceMode === 'guided') {
      setGuidedStep('build');
    } else {
      handleFitView();
    }
  };

  const toggleHealthCheck = () => {
    setMobileMenuOpen(false);
    setTemplatesModalOpen(false);
    setPricingModalOpen(false);
    setAddModalOpen(false);
    setAwsConnectOpen(false);
    if (workspaceMode === 'guided') {
      setGuidedStep('launch');
      return;
    }
    const nextOpen = !(xrayMode || traceOpen);
    setXrayMode(nextOpen);
    if (!nextOpen) {
      setTraceOpen(false);
      clearTraceTimers();
      setActiveTraceBlockIds([]);
      setErrorTraceBlockIds([]);
      setActiveTraceWireIds([]);
    }
  };

  const runQuickHealthTest = () => {
    setTraceOpen(true);
    const hasAi = studio.blocks.some(
      (b) => b.kind === 'bedrock' || b.kind === 'knowledgebase'
    );
    const scenarioToUse = hasAi ? 'ask-ai' : traceScenario;
    setTraceScenario(scenarioToUse);
    runLiveRequest(scenarioToUse);
  };

  const openTemplatesModal = () => {
    setMobileMenuOpen(false);
    setPricingModalOpen(false);
    setAddModalOpen(false);
    setAwsConnectOpen(false);
    setCliDrawerOpen(false);
    setBudgetPopoverOpen(false);
    setTemplatesModalOpen((prev) => !prev);
  };

  const openPricingModal = () => {
    setMobileMenuOpen(false);
    setTemplatesModalOpen(false);
    setAddModalOpen(false);
    setAwsConnectOpen(false);
    setCliDrawerOpen(false);
    setBudgetPopoverOpen(false);
    setPricingModalOpen((prev) => !prev);
  };

  const toggleCliDrawer = () => {
    setMobileMenuOpen(false);
    setTemplatesModalOpen(false);
    setPricingModalOpen(false);
    setAddModalOpen(false);
    setAwsConnectOpen(false);
    setSelectedBlockId(null);
    setSelectedWireId(null);
    setCliDrawerOpen((prev) => !prev);
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#f7f2e8] text-stone-900 dark:bg-[#050505] dark:text-stone-100">
      {/* Strict 3-Zone Single-Row Top Bar (Mobile Menu + Wordmark | 4 Single-Line Links on md+ | 1 Primary CTA) */}
      <header className="z-[55] flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#e6decb] bg-[#fffdf8]/95 px-3.5 backdrop-blur-md sm:h-16 sm:px-6 md:gap-8 dark:border-[#221d18] dark:bg-[#0b0a09]/95 dark:shadow-[0_1px_24px_-8px_rgba(249,115,22,0.22)]">
        {/* Zone 1: Brand Wordmark (+ mobile menu trigger on <md) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-600 hover:bg-[#f2ece0] hover:text-stone-950 md:hidden dark:text-stone-300 dark:hover:bg-[#1a1613] dark:hover:text-orange-400"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={handleReturnToWorkspace}
            title="Go to working area"
            aria-label="MyClearCloud — Go to working area"
            className="flex cursor-pointer items-center rounded-lg py-1 transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <ClearCloudLogo size="md" />
          </button>
        </div>

        {/* Zone 2: 4 calm plain-English navigation links */}
        <nav className="hidden items-center gap-6 text-sm font-medium text-stone-600 md:flex lg:gap-7 dark:text-stone-400">
          <button
            type="button"
            onClick={openTemplatesModal}
            className={`transition-colors hover:text-stone-950 whitespace-nowrap shrink-0 dark:hover:text-orange-300 ${
              templatesModalOpen
                ? 'text-stone-950 underline decoration-orange-500 underline-offset-4 dark:text-orange-400'
                : ''
            }`}
          >
            Templates
          </button>

          <button
            type="button"
            onClick={toggleHealthCheck}
            className={`transition-colors hover:text-stone-950 whitespace-nowrap shrink-0 dark:hover:text-orange-300 ${
              xrayMode || traceOpen
                ? 'text-orange-700 underline decoration-orange-500 underline-offset-4 dark:text-orange-400'
                : ''
            }`}
          >
            {securityStats.warnCount > 0
              ? `Safety Check (${securityStats.warnCount})`
              : 'Safety Check'}
          </button>

          <button
            type="button"
            onClick={openPricingModal}
            className={`transition-colors hover:text-stone-950 whitespace-nowrap shrink-0 dark:hover:text-orange-300 ${
              pricingModalOpen
                ? 'text-orange-700 underline decoration-orange-500 underline-offset-4 dark:text-orange-400'
                : ''
            }`}
          >
            Pricing
          </button>

          <button
            type="button"
            onClick={toggleCliDrawer}
            className={`transition-colors hover:text-stone-950 whitespace-nowrap shrink-0 dark:hover:text-orange-300 ${
              cliDrawerOpen
                ? 'text-stone-950 underline decoration-orange-500 underline-offset-4 dark:text-orange-400'
                : ''
            }`}
          >
            {showTechDetails ? 'Docker & IaC' : 'Docker & Pack'}
          </button>

          <a
            href="/docs"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 transition-colors hover:text-stone-950 whitespace-nowrap shrink-0 dark:hover:text-orange-300"
          >
            <span>Docs</span>
            <span className="text-[11px] opacity-65" aria-hidden="true">↗</span>
          </a>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setTemplatesModalOpen(false);
              setPricingModalOpen(false);
              setAwsConnectOpen(false);
              handleRequestAddBlockAt();
            }}
            className="glow-orange-cta inline-flex h-10 items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-sm font-semibold text-white transition-all hover:bg-orange-500 whitespace-nowrap shrink-0 sm:gap-2 sm:px-4 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
          >
            <Plus className="h-4 w-4" />
            <span>Add</span>
          </button>
        </div>
      </header>

      {/* Mobile Navigation Sheet (<md) */}
      {mobileMenuOpen && (
        <div className="fixed inset-x-0 top-14 z-40 border-b border-[#e6decb] bg-[#fffdf8]/98 p-4 shadow-xl backdrop-blur-md md:hidden dark:border-[#24201c] dark:bg-[#0d0c0b]/98 dark:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.9)]">
          {/* Mobile Mode Switcher */}
          <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-[#e6decb] bg-[#f2ece0] p-1 dark:border-[#24201c] dark:bg-[#161311]">
            <button
              type="button"
              onClick={() => handleSwitchMode('visual')}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all ${
                workspaceMode === 'visual'
                  ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Visual Map</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('guided')}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all ${
                workspaceMode === 'guided'
                  ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" />
              <span>Simple Steps</span>
            </button>
          </div>

          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={openTemplatesModal}
              className="flex h-11 items-center justify-between rounded-lg px-3 text-left text-sm font-medium text-stone-800 hover:bg-[#f2ece0] dark:text-stone-100 dark:hover:bg-[#1a1613]"
            >
              <span>Templates</span>
              <span className="text-xs text-stone-500 tabular-nums dark:text-stone-400">
                {TEMPLATE_CATALOG.length} Ready
              </span>
            </button>
            <button
              type="button"
              onClick={toggleHealthCheck}
              className="flex h-11 items-center justify-between rounded-lg px-3 text-left text-sm font-medium text-stone-800 hover:bg-[#f2ece0] dark:text-stone-100 dark:hover:bg-[#1a1613]"
            >
              <span>Health Check</span>
              <span className="font-mono text-xs text-stone-500 tabular-nums dark:text-stone-400">
                {securityStats.warnCount > 0 ? `${securityStats.warnCount} notice` : 'Healthy'}
              </span>
            </button>
            <button
              type="button"
              onClick={openPricingModal}
              className="flex h-11 items-center justify-between rounded-lg px-3 text-left text-sm font-medium text-stone-800 hover:bg-[#f2ece0] dark:text-stone-100 dark:hover:bg-[#1a1613]"
            >
              <span>Pricing</span>
              <span className="text-xs font-medium text-orange-700 dark:text-orange-400">
                {licenseStatus?.licenseType === 'open-source-apache-2.0'
                  ? 'Open Source'
                  : studio.planTier === 'free'
                    ? 'Solo Free'
                    : studio.planTier === 'pro'
                      ? 'Pro'
                      : 'Team'}
              </span>
            </button>
            <button
              type="button"
              onClick={toggleCliDrawer}
              className="flex h-11 items-center justify-between rounded-lg px-3 text-left text-sm font-medium text-stone-800 hover:bg-[#f2ece0] dark:text-stone-100 dark:hover:bg-[#1a1613]"
            >
              <span>{showTechDetails ? 'Docker & IaC' : 'Docker & Pack'}</span>
              <span className="font-mono text-xs text-stone-500 dark:text-stone-400">
                Docker · .sh
              </span>
            </button>
            <a
              href="/docs"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileMenuOpen(false)}
              className="flex h-11 items-center justify-between rounded-lg px-3 text-left text-sm font-medium text-stone-800 hover:bg-[#f2ece0] dark:text-stone-100 dark:hover:bg-[#1a1613]"
            >
              <span>Documentation</span>
              <span className="text-xs text-stone-500 dark:text-stone-400">
                New Tab ↗
              </span>
            </a>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e6decb] pt-3 dark:border-[#24201c]">
            {firebaseUser ? (
              <div className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#e6decb] bg-[#f5efe3] px-3 py-2 text-xs dark:border-[#24201c] dark:bg-[#141210]">
                <span className="truncate font-medium text-stone-800 dark:text-stone-200">
                  {firebaseUser.email || firebaseUser.displayName}
                </span>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleSignOut}
                  className="inline-flex shrink-0 items-center gap-1 font-medium text-stone-600 hover:text-orange-700 dark:text-stone-300 dark:hover:text-orange-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => {
                  setMobileMenuOpen(false);
                  void handleGoogleSignIn();
                }}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#dfd5c0] bg-[#f5efe3] px-3 text-xs font-semibold text-stone-900 hover:border-orange-500/50 dark:border-[#2c251e] dark:bg-[#141210] dark:text-stone-100"
              >
                <LogIn className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                <span>Sign in with Google for Cloud Saves</span>
              </button>
            )}
            <select
              aria-label="Mobile AWS region selector"
              value={studio.region}
              onChange={(e) => handleRegionChange(e.target.value as AwsRegion)}
              className="h-10 flex-1 rounded-lg border border-[#dfd5c0] bg-[#f5efe3] px-3 font-mono text-xs text-stone-800 focus:border-orange-500 focus:outline-none dark:border-[#2c251e] dark:bg-[#141210] dark:text-stone-200"
            >
              {AWS_REGIONS.map((r) => (
                <option key={r.id} value={r.id} className="bg-[#fffdf8] dark:bg-[#0e0d0c]">
                  {r.id} ({r.label})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#dfd5c0] bg-[#fffdf8] px-3 text-xs font-medium text-stone-700 hover:border-orange-500/50 dark:border-[#2c251e] dark:bg-[#141210] dark:text-stone-200 dark:hover:border-orange-500/50 dark:hover:text-orange-400"
            >
              {isDark ? <Sun className="h-4 w-4 text-orange-400" /> : <Moon className="h-4 w-4 text-orange-600" />}
              <span>{isDark ? 'Cream' : 'Obsidian'}</span>
            </button>
            <div className="flex w-full items-center justify-center gap-3 pt-1 text-[11px] text-stone-500 dark:text-stone-400">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setLegalOpenedFromAws(false);
                  setLegalTab('privacy');
                  setLegalModalOpen(true);
                }}
                className="underline-offset-2 hover:text-stone-900 hover:underline dark:hover:text-orange-300"
              >
                Privacy Policy
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setLegalOpenedFromAws(false);
                  setLegalTab('terms');
                  setLegalModalOpen(true);
                }}
                className="underline-offset-2 hover:text-stone-900 hover:underline dark:hover:text-orange-300"
              >
                Terms of Service
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Viewport Workspace: Visual Map OR Simple Steps Guided Mode */}
      <main className="relative flex-1 overflow-hidden">
        {workspaceMode === 'guided' ? (
          <GuidedModeWorkspace
            studio={studio}
            activeStep={guidedStep}
            onStepChange={setGuidedStep}
            onSwitchToVisual={() => handleSwitchMode('visual')}
            isDark={isDark}
            onToggleTheme={() => setIsDark((prev) => !prev)}
            canUndo={pastHistory.length > 0}
            canRedo={futureHistory.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            monthlySpend={monthlySpend}
            securityStats={securityStats}
            onLoadTemplate={handleLoadTemplate}
            onQuickAddPart={(payload) => spawnBlock(payload)}
            onToggleSleep={handleToggleSleep}
            onRedeploy={handleRedeploy}
            onDeleteBlock={handleDeleteBlock}
            onUploadFiles={handleDropFilesOnBucket}
            onDeleteFile={handleDeleteFile}
            onShareFile={handleShareFile}
            onToggleCors={handleToggleCors}
            onUpdateBlock={handleUpdateBlock}
            onSyncKnowledgeBase={handleSyncKnowledgeBase}
            onConnectBlocks={handleConnectBlocks}
            onDisconnectWire={handleDisconnectWire}
            onAutoFixSecurity={handleAutoFixSecurity}
            traceScenario={traceScenario}
            traceRunning={traceRunning}
            traceHops={traceHops}
            traceHint={traceHint}
            onRunTrace={(scenario) => {
              setTraceScenario(scenario);
              runLiveRequest(scenario);
            }}
            onFixTraceHop={handleFixTraceHop}
            onRegionChange={handleRegionChange}
            onBudgetChange={handleBudgetChange}
            onAutoSleepPolicyChange={handleAutoSleepPolicyChange}
            firebaseUser={firebaseUser}
            authBusy={authBusy}
            cloudSyncState={cloudSyncState}
            onGoogleSignIn={() => void handleGoogleSignIn()}
            onSignOut={() => void handleSignOut()}
            onSwitchAccountProfile={(profile) => void handleSwitchAccountProfile(profile)}
            serverStatus={serverStatus}
            serverCosts={serverCosts}
            cloudConnections={cloudConnections}
            syncingAws={syncingAws}
            onSyncAws={() => void handleSyncAwsFromServer()}
            onOpenAwsConnect={() => {
              setAwsLegalAccepted(false);
              setAwsConnectOpen(true);
            }}
            onOpenCliDrawer={toggleCliDrawer}
            onOpenPricingDrawer={() => {
              setTemplatesModalOpen(false);
              setPricingModalOpen(true);
            }}
            onRequestSecurityConfirm={setSecurityConfirm}
            showTechDetails={showTechDetails}
            onToggleTechDetails={handleToggleTechDetails}
            onDeployAppBox={handleDeployAppBox}
            deployingBlockId={deployingBlockId}
            onOpenLegal={(tab) => {
              setLegalOpenedFromAws(false);
              setLegalTab(tab);
              setLegalModalOpen(true);
            }}
            rightOffsetClass={rightPanelOffsetClass}
          />
        ) : (
          <>
            <CanvasBoard
              blocks={studio.blocks}
              wires={studio.wires}
              pan={pan}
              zoom={zoom}
              selectedBlockId={selectedBlockId}
              selectedWireId={selectedWireId}
              xrayMode={xrayMode}
              showTechDetails={showTechDetails}
              activeTraceBlockIds={activeTraceBlockIds}
              errorTraceBlockIds={errorTraceBlockIds}
              activeTraceWireIds={activeTraceWireIds}
              showWireTip={false}
              rightOffsetClass={rightPanelOffsetClass}
              onPanChange={setPan}
              onSelectBlock={openInspectorBlock}
              onSelectWire={openInspectorWire}
              onMoveBlock={handleMoveBlock}
              onCommitBlockMove={handleCommitBlockMove}
              onConnectBlocks={handleConnectBlocks}
              onToggleSleep={handleToggleSleep}
              onDropFilesOnBucket={handleDropFilesOnBucket}
              onDropNewBlockKind={handleDropNewBlockKind}
              onRequestAddBlockAt={(pos) => handleRequestAddBlockAt(pos)}
              onDismissWireTip={() => {}}
            />

            {/* Calm Minimal Canvas Overlay (Zero redundant docks or nag tips) */}
            <div
              className={`pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 transition-[right] duration-200 sm:p-5 ${rightPanelOffsetClass}`}
            >
              {/* Top Row: Compact Mode Switcher + Plain English / Tech Details Toggle */}
              <div className="flex w-full flex-col gap-2">
                <div className="flex w-full items-start justify-between gap-2">
                  <div
                    role="group"
                    aria-label="Workspace mode"
                    className="pointer-events-auto inline-flex shrink-0 items-center gap-0.5 rounded-2xl border border-[#e6decb] bg-[#fffdf8]/95 p-1 shadow-sm backdrop-blur-xl dark:border-[#24201c] dark:bg-[#0d0c0b]/95"
                  >
                    <button
                      type="button"
                      aria-current="page"
                      className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#f2ece0] px-2.5 text-xs font-semibold text-stone-950 whitespace-nowrap sm:px-3 dark:bg-orange-500 dark:text-black"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      <span>Visual Map</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchMode('guided')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-stone-600 transition-colors hover:bg-[#f5efe3] hover:text-stone-950 whitespace-nowrap sm:px-3 dark:text-stone-300 dark:hover:bg-[#1a1613] dark:hover:text-orange-300"
                    >
                      <ListChecks className="h-3.5 w-3.5" />
                      <span>Simple Steps</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleTechDetails}
                    aria-pressed={showTechDetails}
                    title="Switch between Plain English and technical cloud details"
                    className={`pointer-events-auto inline-flex h-10 shrink-0 items-center gap-1.5 rounded-2xl border px-3 text-xs font-medium shadow-sm backdrop-blur-xl transition-colors whitespace-nowrap ${
                      showTechDetails
                        ? 'border-orange-500/70 bg-orange-50/95 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300'
                        : 'border-[#e6decb] bg-[#fffdf8]/95 text-stone-600 hover:border-orange-500/50 hover:text-stone-950 dark:border-[#24201c] dark:bg-[#0d0c0b]/95 dark:text-stone-300 dark:hover:text-orange-300'
                    }`}
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {showTechDetails ? 'Tech Details: On' : 'Plain English'}
                    </span>
                  </button>
                </div>

                {/* Unified Health Check + Live Flow Test Overlay */}
                <div className="flex w-full flex-col items-center gap-2">
                  {xrayMode && (
                    <div className="glow-orange-card pointer-events-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-2.5 rounded-xl border border-orange-500/40 bg-[#fffdf8]/95 px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md sm:w-auto sm:gap-4 sm:px-4 dark:border-orange-500/45 dark:bg-[#0e0d0c]/95">
                      <div className="flex items-center gap-2 font-medium text-stone-900 dark:text-stone-100">
                        {securityStats.warnCount > 0 ? (
                          <ShieldAlert className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                        ) : (
                          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        )}
                        <span>
                          {securityStats.warnCount > 0
                            ? `${securityStats.warnCount} routine fix${securityStats.warnCount === 1 ? '' : 'es'} available`
                            : 'All automatic safety checks passed'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {securityStats.warnCount > 0 && (
                          <button
                            type="button"
                            onClick={handleAutoFixSecurity}
                            className="glow-orange-cta inline-flex h-7 items-center gap-1.5 rounded-lg bg-orange-600 px-2.5 text-xs font-semibold text-white hover:bg-orange-500 whitespace-nowrap dark:bg-orange-500 dark:text-black"
                          >
                            <Wand2 className="h-3 w-3" />
                            <span>Auto-Fix</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={runQuickHealthTest}
                          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#dfd5c0] bg-[#f5efe3] px-2.5 text-xs font-medium text-stone-800 hover:border-orange-500/60 whitespace-nowrap dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-200"
                        >
                          <Play className="h-3 w-3 text-orange-600 dark:text-orange-400" />
                          <span>Test App</span>
                        </button>
                        <button
                          type="button"
                          onClick={toggleHealthCheck}
                          aria-label="Close health check"
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-400 hover:bg-[#f2ece0] hover:text-stone-900 dark:hover:bg-[#1a1613] dark:hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  <RequestTraceBar
                    isOpen={traceOpen}
                    scenario={traceScenario}
                    running={traceRunning}
                    hops={traceHops}
                    hintMessage={traceHint}
                    showTechDetails={showTechDetails}
                    onScenarioChange={(next) => {
                      setTraceScenario(next);
                      runLiveRequest(next);
                    }}
                    onRun={() => runLiveRequest(traceScenario)}
                    onFixHop={handleFixTraceHop}
                    onClose={() => {
                      setTraceOpen(false);
                      clearTraceTimers();
                      setActiveTraceBlockIds([]);
                      setErrorTraceBlockIds([]);
                      setActiveTraceWireIds([]);
                    }}
                  />
                </div>
              </div>

              {/* Minimal Bottom Bar: 3 Essentials (Left) + Quiet Spend & Settings (Right) */}
              <div className="flex w-full items-end justify-between gap-3">
                {/* Bottom-Left Controls: Undo/Redo + Zoom In/Out (with + / - / 0 shortcuts) + Fit + Theme */}
                <div className="pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-2xl border border-[#e6decb] bg-[#fffdf8]/95 p-1.5 shadow-sm backdrop-blur-xl dark:border-[#24201c] dark:bg-[#0d0c0b]/95">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={pastHistory.length === 0}
                    title="Undo (Ctrl+Z)"
                    aria-label="Undo"
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-stone-600 transition-colors hover:bg-[#f2ece0] hover:text-stone-950 disabled:opacity-35 dark:text-stone-300 dark:hover:bg-[#1a1613] dark:hover:text-orange-400"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={futureHistory.length === 0}
                    title="Redo (Ctrl+Shift+Z)"
                    aria-label="Redo"
                    className="hidden h-8 w-8 items-center justify-center rounded-xl text-stone-600 transition-colors hover:bg-[#f2ece0] hover:text-stone-950 disabled:opacity-35 sm:flex dark:text-stone-300 dark:hover:bg-[#1a1613] dark:hover:text-orange-400"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                  </button>

                  <div className="mx-0.5 h-4 w-px bg-[#e6decb] dark:bg-[#24201c]" />

                  <button
                    type="button"
                    onClick={() => handleZoomBy(-0.1)}
                    disabled={zoom <= 0.4}
                    title="Zoom out (-)"
                    aria-label="Zoom out"
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-stone-600 transition-colors hover:bg-[#f2ece0] hover:text-stone-950 disabled:opacity-35 dark:text-stone-300 dark:hover:bg-[#1a1613] dark:hover:text-orange-400"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleResetZoomTo100}
                    title="Reset zoom to 100% (0)"
                    aria-label="Reset zoom to 100%"
                    className="flex h-8 min-w-[3rem] items-center justify-center rounded-xl px-1.5 font-mono text-xs text-stone-700 tabular-nums transition-colors hover:bg-[#f2ece0] hover:text-stone-950 dark:text-stone-300 dark:hover:bg-[#1a1613] dark:hover:text-orange-400"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => handleZoomBy(0.1)}
                    disabled={zoom >= 1.5}
                    title="Zoom in (+)"
                    aria-label="Zoom in"
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-stone-600 transition-colors hover:bg-[#f2ece0] hover:text-stone-950 disabled:opacity-35 dark:text-stone-300 dark:hover:bg-[#1a1613] dark:hover:text-orange-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleAutoArrange}
                    title="Tidy & fit map to screen"
                    aria-label="Tidy and fit map"
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-stone-600 transition-colors hover:bg-[#f2ece0] hover:text-stone-950 dark:text-stone-300 dark:hover:bg-[#1a1613] dark:hover:text-orange-400"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>

                  <div className="mx-0.5 h-4 w-px bg-[#e6decb] dark:bg-[#24201c]" />

                  <button
                    type="button"
                    onClick={() => setIsDark((prev) => !prev)}
                    title={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
                    aria-label={isDark ? 'Switch to light studio' : 'Switch to dark studio'}
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-orange-600 transition-colors hover:bg-[#f2ece0] hover:text-orange-700 dark:text-orange-400 dark:hover:bg-[#1a1613] dark:hover:text-orange-300"
                  >
                    {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                  </button>

                  <div className="mx-0.5 hidden h-4 w-px bg-[#e6decb] md:block dark:bg-[#24201c]" />

                  <button
                    type="button"
                    onClick={() => {
                      setLegalOpenedFromAws(false);
                      setLegalTab('privacy');
                      setLegalModalOpen(true);
                    }}
                    className="hidden h-8 items-center rounded-xl px-2 text-[11px] font-medium text-stone-500 transition-colors hover:bg-[#f2ece0] hover:text-stone-900 md:inline-flex dark:text-stone-400 dark:hover:bg-[#1a1613] dark:hover:text-orange-300"
                  >
                    Privacy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalOpenedFromAws(false);
                      setLegalTab('terms');
                      setLegalModalOpen(true);
                    }}
                    className="hidden h-8 items-center rounded-xl px-2 text-[11px] font-medium text-stone-500 transition-colors hover:bg-[#f2ece0] hover:text-stone-900 md:inline-flex dark:text-stone-400 dark:hover:bg-[#1a1613] dark:hover:text-orange-300"
                  >
                    Terms
                  </button>
                </div>

                {/* Bottom-Right Quiet Spend & Manual Security Popover */}
                <div className="pointer-events-auto relative flex shrink-0 flex-col items-end gap-2">
                  {budgetPopoverOpen && (
                    <div className="studio-scroll absolute right-0 bottom-full mb-2.5 max-h-[72dvh] w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-[#e6decb] bg-[#fffdf8]/98 p-4 shadow-2xl backdrop-blur-xl dark:border-[#2a221b] dark:bg-[#0d0c0b]/98 dark:shadow-[0_18px_48px_-14px_rgba(249,115,22,0.28)]">
                      {/* Account Sync */}
                      <div className="border-b border-[#e6decb] pb-3.5 dark:border-[#24201c]">
                        {firebaseUser ? (
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-stone-900 dark:text-stone-100">
                                {firebaseUser.displayName || firebaseUser.email}
                              </p>
                              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                                {cloudSyncState === 'syncing'
                                  ? 'Saving to cloud...'
                                  : 'Cloud backup active'}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={authBusy}
                              onClick={handleSignOut}
                              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-[#dfd5c0] px-2 text-[11px] font-medium text-stone-600 hover:text-stone-950 dark:border-[#2e261f] dark:text-stone-300"
                            >
                              <LogOut className="h-3 w-3" />
                              <span>Sign out</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={handleGoogleSignIn}
                            className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-[#dfd5c0] bg-[#f5efe3] px-3 text-xs font-semibold text-stone-900 hover:border-orange-500/60 dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-100"
                          >
                            <LogIn className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                            <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
                          </button>
                        )}
                      </div>

                      {/* Monthly Budget Cap (Button Presets + Stepper — Zero Sliders) */}
                      <div className="mt-3.5 space-y-2.5 border-b border-[#e6decb] pb-3.5 dark:border-[#24201c]">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-stone-700 dark:text-stone-300">
                            Monthly Budget Cap
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label="Decrease monthly budget cap by $5"
                              disabled={studio.monthlyBudgetCap <= 5}
                              onClick={() => handleBudgetChange(Math.max(5, studio.monthlyBudgetCap - 5))}
                              className="flex h-6 w-6 items-center justify-center rounded-md border border-[#dfd5c0] bg-[#f5efe3] font-mono text-xs font-semibold text-stone-800 transition-colors hover:border-orange-500/60 disabled:opacity-35 dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-200"
                            >
                              −
                            </button>
                            <span className="min-w-[4.25rem] text-center font-mono font-semibold text-stone-900 tabular-nums dark:text-orange-400">
                              ${studio.monthlyBudgetCap}/mo
                            </span>
                            <button
                              type="button"
                              aria-label="Increase monthly budget cap by $5"
                              disabled={studio.monthlyBudgetCap >= 250}
                              onClick={() => handleBudgetChange(Math.min(250, studio.monthlyBudgetCap + 5))}
                              className="flex h-6 w-6 items-center justify-center rounded-md border border-[#dfd5c0] bg-[#f5efe3] font-mono text-xs font-semibold text-stone-800 transition-colors hover:border-orange-500/60 disabled:opacity-35 dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-200"
                            >
                              +
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-5 gap-1">
                          {[10, 25, 50, 100, 150].map((preset) => {
                            const active = studio.monthlyBudgetCap === preset;
                            return (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => handleBudgetChange(preset)}
                                className={`flex h-7 items-center justify-center rounded-lg border font-mono text-[11px] font-medium tabular-nums transition-colors ${
                                  active
                                    ? 'border-orange-500 bg-orange-600 text-white dark:bg-orange-500 dark:text-black'
                                    : 'border-[#dfd5c0] bg-[#f5efe3] text-stone-700 hover:border-orange-500/50 hover:text-stone-950 dark:border-[#2a241e] dark:bg-[#161311] dark:text-stone-300 dark:hover:text-orange-300'
                                }`}
                              >
                                ${preset}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Manual Security Section: Real AWS + Stage */}
                      <div className="mt-3.5 space-y-2.5 border-b border-[#e6decb] pb-3.5 dark:border-[#24201c]">
                        <p className="text-[11px] font-semibold text-orange-700 dark:text-orange-400">
                          Manual Security Controls
                        </p>

                        <button
                          type="button"
                          onClick={() => {
                            setBudgetPopoverOpen(false);
                            setAwsLegalAccepted(false);
                            setAwsConnectOpen(true);
                          }}
                          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-orange-500/40 bg-orange-500/10 px-2.5 text-xs font-semibold text-orange-800 transition-colors hover:bg-orange-500/20 dark:border-orange-500/45 dark:bg-orange-500/12 dark:text-orange-300 dark:hover:bg-orange-500/22"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>
                            {cloudConnections.some((c) => c.accountProfile === studio.accountProfile)
                              ? 'Manage AWS Role (Manual)'
                              : 'Connect Real AWS (Manual)'}
                          </span>
                        </button>

                        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#f2ece0] p-1 dark:bg-[#161311]">
                          {ACCOUNT_PROFILES.map((acct) => {
                            const locked = acct.requiresPro && !isProOrTeam;
                            const active = studio.accountProfile === acct.id;
                            return (
                              <button
                                key={acct.id}
                                type="button"
                                onClick={() => handleSwitchAccountProfile(acct.id)}
                                className={`flex h-7 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-medium transition-all whitespace-nowrap ${
                                  active
                                    ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                                    : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-orange-300'
                                }`}
                              >
                                {locked && <Lock className="h-2.5 w-2.5 opacity-70" />}
                                <span>
                                  {acct.id === 'dev-sandbox'
                                    ? 'Practice'
                                    : acct.id === 'staging-aws'
                                      ? 'Staging'
                                      : 'Prod'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Hidden-by-Default Advanced Settings */}
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => setShowAdvancedPopover((prev) => !prev)}
                          className="flex w-full items-center justify-between text-xs font-medium text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-orange-300"
                        >
                          <span>Advanced settings</span>
                          {showAdvancedPopover ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>

                        {showAdvancedPopover && (
                          <div className="mt-3 space-y-3">
                            {/* Region */}
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="text-stone-500 dark:text-stone-400">Region</span>
                              <select
                                aria-label="Default AWS region"
                                value={studio.region}
                                onChange={(e) => handleRegionChange(e.target.value as AwsRegion)}
                                className="h-8 rounded-lg border border-[#dfd5c0] bg-[#f5efe3] px-2 font-mono text-xs text-stone-900 focus:border-orange-500 focus:outline-none dark:border-[#2e261f] dark:bg-[#141210] dark:text-stone-100"
                              >
                                {AWS_REGIONS.map((r) => (
                                  <option key={r.id} value={r.id}>
                                    {r.id}
                                  </option>
                                ))}
                              </select>
                            </div>

                            {/* Auto-Sleep */}
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="text-stone-500 dark:text-stone-400">Auto-Sleep</span>
                              <select
                                aria-label="Auto-sleep idle policy"
                                value={studio.autoSleepPolicy}
                                onChange={(e) =>
                                  handleAutoSleepPolicyChange(e.target.value as AutoSleepPolicy)
                                }
                                className="h-8 rounded-lg border border-[#dfd5c0] bg-[#f5efe3] px-2 text-xs text-stone-900 dark:border-[#2e261f] dark:bg-[#141210] dark:text-stone-100"
                              >
                                <option value="off">Manual (Free)</option>
                                <option value="7d">7d idle (Pro)</option>
                                <option value="14d">14d idle (Pro)</option>
                              </select>
                            </div>

                            {/* Sync S3 + Live AWS MTD */}
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <span className="font-mono text-[11px] text-stone-500 tabular-nums">
                                {serverCosts?.source === 'aws'
                                  ? `AWS MTD $${serverCosts.mtdSpendUsd.toFixed(2)}`
                                  : serverStatus?.mode === 'aws-live'
                                    ? 'AWS Live'
                                    : 'Practice ($0 AWS)'}
                              </span>
                              <button
                                type="button"
                                onClick={handleSyncAwsFromServer}
                                disabled={syncingAws}
                                title={
                                  serverStatus?.mode === 'aws-live'
                                    ? 'Import real S3 buckets from your connected AWS account'
                                    : 'Connect your AWS account first to import real S3 buckets'
                                }
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#dfd5c0] bg-[#f5efe3] px-2.5 text-[11px] font-medium text-stone-800 hover:border-orange-500/50 disabled:opacity-50 dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-200"
                              >
                                <CloudDownload className="h-3 w-3" />
                                <span>{syncingAws ? 'Syncing...' : 'Sync AWS S3'}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setBudgetPopoverOpen((prev) => !prev)}
                    className={`flex items-center gap-2.5 rounded-2xl border bg-[#fffdf8]/95 px-3.5 py-2 text-left shadow-sm backdrop-blur-xl transition-all hover:border-orange-500/60 dark:bg-[#0d0c0b]/95 dark:hover:border-orange-500/60 ${
                      overBudget
                        ? 'glow-orange-card border-orange-500 dark:border-orange-500'
                        : 'border-[#e6decb] dark:border-[#24201c]'
                    }`}
                  >
                    <div>
                      <p className="text-[10px] font-medium text-stone-500 whitespace-nowrap dark:text-stone-400">
                        {currentAccountMeta.id === 'dev-sandbox'
                          ? 'Practice'
                          : currentAccountMeta.id === 'staging-aws'
                            ? 'Staging'
                            : 'Live Prod'}
                      </p>
                      <p className="font-mono text-xs font-semibold text-stone-900 tabular-nums whitespace-nowrap sm:text-sm dark:text-stone-100">
                        ${monthlySpend.toFixed(2)}
                        <span className="font-normal text-stone-400 dark:text-stone-500">
                          {' '}
                          / ${studio.monthlyBudgetCap}
                        </span>
                      </p>
                    </div>
                    {budgetPopoverOpen ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" />
                    ) : (
                      <ChevronUp className="h-4 w-4 shrink-0 text-stone-400 dark:text-stone-500" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Slide-Over Contextual Inspector */}
        <CanvasInspector
          selectedBlock={selectedBlock}
          selectedWire={selectedWire}
          blocks={studio.blocks}
          wires={studio.wires}
          showTechDetails={showTechDetails}
          deployingBlockId={deployingBlockId}
          onDeployAppBox={handleDeployAppBox}
          onOpenExportDrawer={() => {
            setSelectedBlockId(null);
            setSelectedWireId(null);
            setCliDrawerOpen(true);
          }}
          onClose={() => {
            setSelectedBlockId(null);
            setSelectedWireId(null);
          }}
          onToggleSleep={handleToggleSleep}
          onRedeploy={handleRedeploy}
          onDeleteBlock={handleDeleteBlock}
          onConnectBlocks={handleConnectBlocks}
          onDisconnectWire={handleDisconnectWire}
          onUploadFiles={handleDropFilesOnBucket}
          onDeleteFile={handleDeleteFile}
          onShareFile={handleShareFile}
          onToggleCors={handleToggleCors}
          onUpdateBlock={handleUpdateBlock}
          onSyncKnowledgeBase={handleSyncKnowledgeBase}
          onRequestSecurityConfirm={setSecurityConfirm}
        />

        {/* Slide-Over CLI & IaC Drawer */}
        <CliDrawer
          isOpen={cliDrawerOpen}
          history={studio.cliHistory}
          blocks={studio.blocks}
          wires={studio.wires}
          region={studio.region}
          planTier={studio.planTier}
          showTechDetails={showTechDetails}
          onOpenPricing={() => {
            setCliDrawerOpen(false);
            setTemplatesModalOpen(false);
            setPricingModalOpen(true);
          }}
          onClose={() => setCliDrawerOpen(false)}
        />
      </main>

      {/* Centered Pop-Out Templates Window */}
      <TemplatesModal
        isOpen={templatesModalOpen}
        onClose={() => setTemplatesModalOpen(false)}
        onLoadTemplate={handleLoadTemplate}
      />

      {/* Centered Pop-Out Pricing & Checkout Window */}
      <PricingModal
        isOpen={pricingModalOpen}
        planTier={studio.planTier}
        autoSleepPolicy={studio.autoSleepPolicy}
        canvasIdleSavingsUsd={canvasIdleSavingsUsd}
        licenseStatus={licenseStatus}
        billingStatus={billingStatus}
        isSignedIn={Boolean(firebaseUser?.emailVerified)}
        authBusy={authBusy}
        userEmail={firebaseUser?.email}
        onGoogleSignIn={handleGoogleSignIn}
        onChangeAutoSleepPolicy={handleAutoSleepPolicyChange}
        onOpenTerraformExport={() => {
          setPricingModalOpen(false);
          setSelectedBlockId(null);
          setSelectedWireId(null);
          setCliDrawerOpen(true);
        }}
        onStartCheckout={handleStartCheckout}
        onVerifyCheckoutSession={handleVerifyCheckoutSession}
        onRestorePurchase={handleRestorePurchase}
        onActivateLicenseKey={handleActivateLicenseKey}
        onOpenLegal={(tab) => {
          setLegalOpenedFromAws(false);
          setLegalTab(tab);
          setLegalModalOpen(true);
        }}
        onClose={() => setPricingModalOpen(false)}
      />

      {/* 1-Click AWS CloudFormation Cross-Account IAM Role Modal */}
      <AwsConnectModal
        isOpen={awsConnectOpen}
        region={studio.region}
        accountProfile={studio.accountProfile}
        existingRoleArn={
          cloudConnections.find((c) => c.accountProfile === studio.accountProfile)?.roleArn
        }
        existingExternalId={
          cloudConnections.find((c) => c.accountProfile === studio.accountProfile)?.externalId
        }
        isSignedIn={Boolean(firebaseUser?.emailVerified)}
        showTechDetails={showTechDetails}
        legalAccepted={awsLegalAccepted}
        onLegalAcceptedChange={setAwsLegalAccepted}
        onOpenLegal={(tab, fromAws) => {
          setLegalOpenedFromAws(Boolean(fromAws));
          setLegalTab(tab);
          setLegalModalOpen(true);
        }}
        onSaveConnection={handleSaveAwsConnection}
        onOpenExportDrawer={() => {
          setSelectedBlockId(null);
          setSelectedWireId(null);
          setCliDrawerOpen(true);
        }}
        onClose={() => setAwsConnectOpen(false)}
      />

      {/* Privacy Policy & Terms of Service Page */}
      <LegalModal
        isOpen={legalModalOpen}
        activeTab={legalTab}
        onTabChange={setLegalTab}
        showAcceptAction={legalOpenedFromAws}
        onAcceptAndClose={() => {
          setAwsLegalAccepted(true);
          setLegalOpenedFromAws(false);
          setLegalModalOpen(false);
        }}
        onClose={() => {
          setLegalOpenedFromAws(false);
          setLegalModalOpen(false);
        }}
      />

      {/* Calm 3-Step Guided Block Launcher */}
      <GuidedBlockModal
        isOpen={addModalOpen}
        region={studio.region}
        initialKind={addModalKind}
        existingBlocks={studio.blocks}
        showTechDetails={showTechDetails}
        onClose={() => {
          setAddModalOpen(false);
          setAddModalKind(undefined);
          setPendingDropPos(null);
        }}
        onLaunch={(payload) => spawnBlock(payload)}
      />

      {/* Manual Security Confirmation Gate for High-Risk Actions */}
      <SecurityConfirmModal
        request={securityConfirm}
        onCancel={() => setSecurityConfirm(null)}
      />

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-lg border border-orange-500/35 bg-stone-900 px-4 py-2 text-center text-xs font-medium text-[#fffdf8] shadow-lg dark:border-orange-500/45 dark:bg-[#12100e] dark:text-orange-100 dark:shadow-[0_0_24px_-4px_rgba(249,115,22,0.45)]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
