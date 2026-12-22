import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  KeyRound,
  Lock,
  LogIn,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { BillingStatus, ServerLicenseStatus } from '../lib/awsApi';
import { AutoSleepPolicy, PlanTier } from '../types/canvas';
import type { LegalTab } from './LegalModal';

interface PricingModalProps {
  isOpen: boolean;
  planTier: PlanTier;
  autoSleepPolicy: AutoSleepPolicy;
  canvasIdleSavingsUsd: number;
  licenseStatus: ServerLicenseStatus | null;
  billingStatus: BillingStatus | null;
  isSignedIn: boolean;
  authBusy: boolean;
  userEmail?: string | null;
  onGoogleSignIn: () => Promise<void>;
  onChangeAutoSleepPolicy: (policy: AutoSleepPolicy) => void;
  onOpenTerraformExport: () => void;
  onStartCheckout: (
    tier: 'pro' | 'team',
    billingCycle: 'monthly' | 'yearly'
  ) => Promise<{
    ok: boolean;
    checkoutUrl?: string;
    sessionId?: string;
    error?: string;
    checkoutUnavailable?: boolean;
  }>;
  onVerifyCheckoutSession: (
    sessionId: string
  ) => Promise<{ ok: boolean; pending?: boolean; error?: string }>;
  onRestorePurchase: () => Promise<{ ok: boolean; error?: string }>;
  onActivateLicenseKey: (key: string) => Promise<{ ok: boolean; error?: string }>;
  onOpenLegal?: (tab: LegalTab) => void;
  onClose: () => void;
}

type ModalView = 'plans' | 'checkout' | 'restore' | 'license';

function isAllowedDodoCheckoutLink(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'dodopayments.com' || parsed.hostname.endsWith('.dodopayments.com'))
    );
  } catch {
    return false;
  }
}

const PLAN_PRICING = {
  pro: {
    name: 'Pro Automation',
    shortName: 'Pro',
    audience: 'For solo founders & startups',
    summary: 'Automate idle cloud savings and export production-ready Terraform.',
    regularMonthlyUsd: 19,
    regularYearlyMonthlyUsd: 15,
    monthlyUsd: 4.99,
    yearlyMonthlyUsd: 3.99,
    yearlyTotalUsd: 47.88,
    yearlySavingsUsd: 12,
    annualDiscountLabel: '20%',
    features: [
      'Everything in Solo Free',
      'Scheduled Auto-Sleep (7d / 14d idle)',
      'Up to 5 AWS accounts (Dev, Stage, Prod)',
      'Production Terraform (.tf) export',
      'Daily Health Check & spend alerts',
    ],
    unlockHighlights: [
      'Early launch rate locked in while your subscription stays active',
      'Instant unlock of scheduled Auto-Sleep & multi-stage AWS accounts',
      'Unlimited production Terraform (.tf) infrastructure exports',
    ],
  },
  team: {
    name: 'Team & Agency',
    shortName: 'Team',
    audience: 'For agencies & scaling teams',
    summary: 'Shared cloud control plane with approval gates across client accounts.',
    regularMonthlyUsd: 49,
    regularYearlyMonthlyUsd: 39,
    monthlyUsd: 14.99,
    yearlyMonthlyUsd: 11.99,
    yearlyTotalUsd: 143.88,
    yearlySavingsUsd: 36,
    annualDiscountLabel: '20%',
    features: [
      'Everything in Pro Automation',
      '5 team seats included per workspace',
      'Unlimited client AWS accounts',
      'Shared canvases & change approvals',
      'Hard spend caps & compliance audit log',
    ],
    unlockHighlights: [
      'Early launch rate locked in — just $2.40/seat/mo billed yearly',
      '5 workspace seats with shared architecture canvases',
      'Unlimited client AWS account profiles & approval gates',
    ],
  },
} as const;

export function PricingModal({
  isOpen,
  planTier,
  autoSleepPolicy,
  licenseStatus,
  billingStatus,
  isSignedIn,
  authBusy,
  userEmail,
  onGoogleSignIn,
  onChangeAutoSleepPolicy,
  onOpenTerraformExport,
  onStartCheckout,
  onVerifyCheckoutSession,
  onRestorePurchase,
  onActivateLicenseKey,
  onOpenLegal,
  onClose,
}: PricingModalProps) {
  const [view, setView] = useState<ModalView>('plans');
  const [annual, setAnnual] = useState(true);
  const [selectedTier, setSelectedTier] = useState<'pro' | 'team'>('pro');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutSession, setCheckoutSession] = useState<{
    tier: 'pro' | 'team';
    cycle: 'monthly' | 'yearly';
    url: string;
    sessionId?: string;
  } | null>(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [notice, setNotice] = useState<{
    type: 'ok' | 'err' | 'info';
    message: string;
  } | null>(null);
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseBusy, setLicenseBusy] = useState(false);

  // Clear pending checkout session, notices, and sub-views whenever user signs out or switches accounts
  useEffect(() => {
    setCheckoutSession(null);
    setNotice(null);
    setLicenseInput('');
    setView('plans');
  }, [isSignedIn, userEmail]);

  // Reset transient sub-views cleanly when modal re-opens
  useEffect(() => {
    if (isOpen) {
      setNotice(null);
      if (!checkoutSession) {
        setView('plans');
      }
    }
  }, [isOpen, checkoutSession]);

  // Automatically verify pending checkout session while signed-in user completes payment in another tab
  useEffect(() => {
    if (!isOpen || !isSignedIn || !checkoutSession?.sessionId) return;
    let cancelled = false;
    const sessionId = checkoutSession.sessionId;

    const checkStatus = async () => {
      const res = await onVerifyCheckoutSession(sessionId);
      if (cancelled) return;
      if (res.ok) {
        setCheckoutSession(null);
        setView('plans');
        setNotice({
          type: 'ok',
          message: 'Payment confirmed — your upgraded plan is now active.',
        });
      }
    };

    const intervalId = window.setInterval(() => {
      void checkStatus();
    }, 3000);

    const handleFocus = () => {
      void checkStatus();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkStatus();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isOpen, isSignedIn, checkoutSession?.sessionId, onVerifyCheckoutSession]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const openCheckoutForTier = (tier: 'pro' | 'team') => {
    setSelectedTier(tier);
    setNotice(null);
    if (
      checkoutSession &&
      (checkoutSession.tier !== tier || checkoutSession.cycle !== (annual ? 'yearly' : 'monthly'))
    ) {
      setCheckoutSession(null);
    }
    setView('checkout');
  };

  const handleBillingCycleChange = (nextAnnual: boolean) => {
    setAnnual(nextAnnual);
    if (checkoutSession && checkoutSession.cycle !== (nextAnnual ? 'yearly' : 'monthly')) {
      setCheckoutSession(null);
      setNotice(null);
    }
  };

  const handleCreateCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn || !userEmail) {
      setNotice({
        type: 'err',
        message: 'Please sign in to your account before purchasing a plan.',
      });
      return;
    }

    const cycle: 'monthly' | 'yearly' = annual ? 'yearly' : 'monthly';
    setCheckoutBusy(true);
    setNotice(null);
    setCheckoutSession(null);

    const res = await onStartCheckout(selectedTier, cycle);
    setCheckoutBusy(false);

    if (res.ok && res.checkoutUrl && isAllowedDodoCheckoutLink(res.checkoutUrl)) {
      if (res.sessionId) {
        try {
          sessionStorage.setItem('clearcloud_pending_checkout_session', res.sessionId);
        } catch {
          // Ignore storage restrictions
        }
      }
      setCheckoutSession({
        tier: selectedTier,
        cycle,
        url: res.checkoutUrl,
        sessionId: res.sessionId,
      });
    } else if (res.checkoutUnavailable) {
      setNotice({
        type: 'info',
        message:
          res.error ||
          'Online checkout is currently unavailable. Please try again shortly or use a commercial license key.',
      });
    } else {
      setNotice({
        type: 'err',
        message: res.error || 'Could not start checkout right now. Please try again.',
      });
    }
  };

  const handleVerifyActiveCheckout = async () => {
    if (!isSignedIn) {
      setNotice({
        type: 'err',
        message: 'Please sign in to verify your purchase.',
      });
      return;
    }
    setVerifyingPayment(true);
    setNotice(null);

    if (checkoutSession?.sessionId) {
      const res = await onVerifyCheckoutSession(checkoutSession.sessionId);
      setVerifyingPayment(false);
      if (res.ok) {
        setCheckoutSession(null);
        setView('plans');
        setNotice({
          type: 'ok',
          message: 'Payment confirmed — your plan has been upgraded.',
        });
        return;
      }
      if (res.pending) {
        setNotice({
          type: 'info',
          message:
            'Waiting for Dodo Payments confirmation. If you just paid, try again in a few seconds.',
        });
        return;
      }
    }

    const restored = await onRestorePurchase();
    setVerifyingPayment(false);
    if (restored.ok) {
      setCheckoutSession(null);
      setView('plans');
      setNotice({
        type: 'ok',
        message: 'Purchase verified — your upgraded plan is now active.',
      });
    } else {
      setNotice({
        type: 'err',
        message: restored.error || 'No completed payment was found for your account yet.',
      });
    }
  };

  const handleRestoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setNotice({
        type: 'err',
        message: 'Please sign in first so we can verify purchases linked to your account.',
      });
      return;
    }

    setVerifyingPayment(true);
    setNotice(null);
    const restored = await onRestorePurchase();
    setVerifyingPayment(false);

    if (restored.ok) {
      setView('plans');
      setNotice({
        type: 'ok',
        message: 'Purchase restored — your upgraded plan is now active.',
      });
    } else {
      setNotice({
        type: 'err',
        message:
          restored.error ||
          'No active subscription or completed payment was found for your signed-in account.',
      });
    }
  };

  const handleLicenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      setNotice({
        type: 'err',
        message: 'Please sign in to your account before activating a license key.',
      });
      return;
    }
    if (!licenseInput.trim()) return;
    setLicenseBusy(true);
    setNotice(null);
    const res = await onActivateLicenseKey(licenseInput.trim());
    setLicenseBusy(false);
    if (res.ok) {
      setLicenseInput('');
      setView('plans');
      setNotice({
        type: 'ok',
        message: 'Commercial license key verified and activated.',
      });
    } else {
      setNotice({
        type: 'err',
        message: res.error || 'Invalid commercial license key.',
      });
    }
  };

  const selectedPlan = PLAN_PRICING[selectedTier];
  const dueTodayUsd = annual ? selectedPlan.yearlyTotalUsd : selectedPlan.monthlyUsd;
  const effectiveMonthlyUsd = annual ? selectedPlan.yearlyMonthlyUsd : selectedPlan.monthlyUsd;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pricing-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-x-0 top-14 bottom-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:top-16 sm:p-6"
    >
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#e6decb] bg-[#fffdf8] shadow-2xl dark:border-[#2a221b] dark:bg-[#0d0c0b] dark:shadow-[0_24px_72px_-16px_rgba(249,115,22,0.28)]">
        {/* Clean Minimal Modal Top Bar */}
        <div className="flex items-center justify-between gap-4 border-b border-[#e6decb] px-5 py-3.5 sm:px-7 dark:border-[#221d18]">
          {view === 'plans' ? (
            <div className="flex items-center gap-2 text-xs font-medium text-stone-500 dark:text-stone-400">
              <span className="font-display text-sm font-semibold text-stone-950 dark:text-stone-100">
                Plans &amp; Billing
              </span>
              {billingStatus?.checkoutAvailable && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Dodo Payments</span>
                </>
              )}
              {isSignedIn && userEmail && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="hidden font-mono text-stone-600 sm:inline dark:text-stone-300">
                    {userEmail}
                  </span>
                </>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setView('plans');
                setNotice(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 transition-colors hover:text-stone-950 dark:text-stone-300 dark:hover:text-orange-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to plans</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close pricing window"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-[#f2ece0] hover:text-stone-950 dark:text-stone-400 dark:hover:bg-[#1a1613] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="studio-scroll flex-1 overflow-y-auto px-5 py-6 sm:px-8 sm:py-8">
          {/* Global Status Notice */}
          {notice && (
            <div
              className={`mb-6 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
                notice.type === 'ok'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-300'
                  : notice.type === 'info'
                    ? 'border-orange-500/35 bg-[#fbf7ee] text-stone-800 dark:border-orange-500/30 dark:bg-[#151210] dark:text-stone-200'
                    : 'border-red-300 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-300'
              }`}
            >
              <span>{notice.message}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notice"
                className="opacity-65 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* ==================== VIEW 1: CLASSIC SAAS PRICING ==================== */}
          {view === 'plans' && (
            <div className="space-y-8">
              {/* Active Subscription Control Strip (shown strictly for the verified signed-in subscriber) */}
              {isSignedIn &&
                (planTier === 'pro' || planTier === 'team') &&
                (!licenseStatus?.licensee ||
                  (userEmail &&
                    licenseStatus.licensee.trim().toLowerCase() ===
                      userEmail.trim().toLowerCase())) && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-300/80 bg-emerald-50/70 px-4 py-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/25">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                      <span className="font-semibold text-stone-950 dark:text-stone-50">
                        {licenseStatus?.edition ??
                          (planTier === 'team' ? 'Team & Agency' : 'Pro Automation')}
                      </span>
                      {userEmail && (
                        <>
                          <span aria-hidden="true" className="text-stone-400">
                            ·
                          </span>
                          <span className="font-mono text-stone-600 dark:text-stone-300">
                            {userEmail}
                          </span>
                        </>
                      )}
                      {licenseStatus?.expiresAt && (
                        <>
                          <span aria-hidden="true" className="text-stone-400">
                            ·
                          </span>
                          <span className="font-mono text-stone-600 tabular-nums dark:text-stone-400">
                            Active through {new Date(licenseStatus.expiresAt).toLocaleDateString()}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1 rounded-lg border border-[#dfd5c1] bg-[#fffdf8] p-0.5 dark:border-[#2a241e] dark:bg-[#12100e]">
                      {(
                        [
                          { id: 'off', label: 'Manual' },
                          { id: '7d', label: 'Sleep 7d' },
                          { id: '14d', label: 'Sleep 14d' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeAutoSleepPolicy(opt.id)}
                          className={`h-7 rounded-md px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            autoSleepPolicy === opt.id
                              ? 'bg-stone-900 text-[#fffdf8] dark:bg-orange-500 dark:text-black'
                              : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-stone-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenTerraformExport();
                      }}
                      className="text-xs font-semibold text-orange-700 hover:underline whitespace-nowrap dark:text-orange-400"
                    >
                      Export main.tf →
                    </button>
                  </div>
                </div>
              )}

              {/* Classic Centered Pricing Header + Billing Cycle Toggle */}
              <div className="mx-auto max-w-2xl text-center">
                <h2
                  id="pricing-modal-title"
                  className="font-display text-2xl font-bold tracking-tight text-balance text-stone-950 sm:text-3xl dark:text-stone-50"
                >
                  Early launch pricing, built for builders
                </h2>
                <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
                  Start free forever on Solo. Lock in early-bird Pro &amp; Team rates while we grow — cancel anytime.
                </p>

                {/* Classic Segmented Billing Toggle */}
                <div className="mt-5 inline-flex items-center rounded-xl border border-[#e2d7c2] bg-[#f5efe3] p-1 dark:border-[#2a241e] dark:bg-[#151210]">
                  <button
                    type="button"
                    onClick={() => handleBillingCycleChange(false)}
                    className={`h-9 rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                      !annual
                        ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                        : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-stone-100'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBillingCycleChange(true)}
                    className={`h-9 rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                      annual
                        ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                        : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-stone-100'
                    }`}
                  >
                    Yearly · Save 20%
                  </button>
                </div>
              </div>

              {/* 3-Column Classic SaaS Plan Grid */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                {/* Solo Free */}
                <div className="flex flex-col rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-6 dark:border-[#24201c] dark:bg-[#100e0c]">
                  <div>
                    <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
                      For solo builders &amp; students
                    </p>
                    <h3 className="mt-1 font-display text-lg font-bold text-stone-950 dark:text-stone-50">
                      Solo Free
                    </h3>
                    <div className="mt-4 flex items-baseline gap-1.5">
                      <span className="font-mono text-4xl font-bold tracking-tight text-stone-950 tabular-nums dark:text-stone-50">
                        $0
                      </span>
                      <span className="text-xs text-stone-500 dark:text-stone-400">/ forever</span>
                    </div>
                    <p className="mt-1.5 text-xs text-stone-500 dark:text-stone-400">
                      Fair-code · No credit card required
                    </p>
                    <p className="mt-3 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                      Full visual &amp; step-by-step cloud builder for personal projects and learning.
                    </p>
                  </div>

                  <div className="mt-6">
                    <div
                      className={`flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold ${
                        planTier === 'free'
                          ? 'border-[#dfd5c1] bg-[#f5efe3] text-stone-700 dark:border-[#2a241e] dark:bg-[#171412] dark:text-stone-300'
                          : 'border-[#e6decb] bg-transparent text-stone-500 dark:border-[#24201c] dark:text-stone-400'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{planTier === 'free' ? 'Current Plan' : 'Included in Your Plan'}</span>
                    </div>
                  </div>

                  <ul className="mt-6 space-y-2.5 border-t border-[#efe7d8] pt-5 text-xs text-stone-700 dark:border-[#201c18] dark:text-stone-300">
                    {[
                      'All 10 AWS, Docker & AI visual blocks',
                      'Personal Practice workspace',
                      'Unlimited Docker Pack & AWS CLI (.sh) export',
                      'Manual sleep & Safety Check',
                    ].map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-500 dark:text-stone-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Pro Automation (Featured) */}
                <div className="glow-orange-card flex flex-col rounded-2xl border-2 border-orange-500 bg-[#fffdf8] p-6 dark:border-orange-500 dark:bg-[#12100e]">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-stone-500 dark:text-stone-400">
                        {PLAN_PRICING.pro.audience}
                      </span>
                      <span className="font-semibold text-orange-700 dark:text-orange-400">
                        Most popular
                      </span>
                    </div>
                    <h3 className="mt-1 font-display text-lg font-bold text-stone-950 dark:text-stone-50">
                      {PLAN_PRICING.pro.name}
                    </h3>
                    <div className="mt-4 flex items-baseline gap-2">
                      <span className="font-mono text-4xl font-bold tracking-tight text-stone-950 tabular-nums dark:text-orange-400">
                        $
                        {(annual
                          ? PLAN_PRICING.pro.yearlyMonthlyUsd
                          : PLAN_PRICING.pro.monthlyUsd
                        ).toFixed(2)}
                      </span>
                      <span className="font-mono text-sm text-stone-400 line-through tabular-nums dark:text-stone-500">
                        $
                        {annual
                          ? PLAN_PRICING.pro.regularYearlyMonthlyUsd
                          : PLAN_PRICING.pro.regularMonthlyUsd}
                      </span>
                      <span className="text-xs text-stone-500 dark:text-stone-400">/ month</span>
                    </div>
                    <p className="mt-1.5 font-mono text-xs text-stone-500 tabular-nums dark:text-stone-400">
                      {annual
                        ? `Launch rate · $${PLAN_PRICING.pro.yearlyTotalUsd.toFixed(2)}/yr (save $${PLAN_PRICING.pro.yearlySavingsUsd})`
                        : `Launch rate · $${PLAN_PRICING.pro.monthlyUsd.toFixed(2)}/mo (reg. $${PLAN_PRICING.pro.regularMonthlyUsd})`}
                    </p>
                    <p className="mt-3 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                      {PLAN_PRICING.pro.summary}
                    </p>
                  </div>

                  <div className="mt-6">
                    {planTier === 'pro' ? (
                      <div className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                        <Check className="h-4 w-4" />
                        <span>Current Plan</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openCheckoutForTier('pro')}
                        className="glow-orange-cta flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-xs font-semibold text-white transition-colors hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                      >
                        <span>
                          {!isSignedIn
                            ? 'Sign in to Get Pro'
                            : planTier === 'team'
                              ? 'Switch to Pro'
                              : 'Get Pro'}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <ul className="mt-6 space-y-2.5 border-t border-[#efe7d8] pt-5 text-xs text-stone-700 dark:border-[#241f1a] dark:text-stone-200">
                    {PLAN_PRICING.pro.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Team & Agency */}
                <div className="flex flex-col rounded-2xl border border-[#e6decb] bg-[#fffdf8] p-6 dark:border-[#24201c] dark:bg-[#100e0c]">
                  <div>
                    <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
                      {PLAN_PRICING.team.audience}
                    </p>
                    <h3 className="mt-1 font-display text-lg font-bold text-stone-950 dark:text-stone-50">
                      {PLAN_PRICING.team.name}
                    </h3>
                    <div className="mt-4 flex items-baseline gap-2">
                      <span className="font-mono text-4xl font-bold tracking-tight text-stone-950 tabular-nums dark:text-stone-50">
                        $
                        {(annual
                          ? PLAN_PRICING.team.yearlyMonthlyUsd
                          : PLAN_PRICING.team.monthlyUsd
                        ).toFixed(2)}
                      </span>
                      <span className="font-mono text-sm text-stone-400 line-through tabular-nums dark:text-stone-500">
                        $
                        {annual
                          ? PLAN_PRICING.team.regularYearlyMonthlyUsd
                          : PLAN_PRICING.team.regularMonthlyUsd}
                      </span>
                      <span className="text-xs text-stone-500 dark:text-stone-400">/ month</span>
                    </div>
                    <p className="mt-1.5 font-mono text-xs text-stone-500 tabular-nums dark:text-stone-400">
                      {annual
                        ? `Launch rate · $${PLAN_PRICING.team.yearlyTotalUsd.toFixed(2)}/yr ($2.40/seat/mo)`
                        : `Launch rate · $${PLAN_PRICING.team.monthlyUsd.toFixed(2)}/mo (reg. $${PLAN_PRICING.team.regularMonthlyUsd})`}
                    </p>
                    <p className="mt-3 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                      {PLAN_PRICING.team.summary}
                    </p>
                  </div>

                  <div className="mt-6">
                    {planTier === 'team' ? (
                      <div className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                        <Check className="h-4 w-4" />
                        <span>Current Plan</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openCheckoutForTier('team')}
                        className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-stone-900 bg-stone-900 text-xs font-semibold text-[#fffdf8] transition-colors hover:bg-stone-800 dark:border-orange-500/50 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:bg-orange-500/25"
                      >
                        <span>{!isSignedIn ? 'Sign in to Get Team' : 'Get Team'}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <ul className="mt-6 space-y-2.5 border-t border-[#efe7d8] pt-5 text-xs text-stone-700 dark:border-[#201c18] dark:text-stone-300">
                    {PLAN_PRICING.team.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Clean Footer Utility Strip (Zero Box Clutter) */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#e6decb] pt-5 text-xs text-stone-500 dark:border-[#221d18] dark:text-stone-400">
                <div className="flex flex-wrap items-center gap-2">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-stone-400 dark:text-stone-500" />
                  <span>Secure checkout by Dodo Payments</span>
                  <span aria-hidden="true">·</span>
                  <span>Account required before purchase</span>
                </div>

                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setNotice(null);
                      setView('restore');
                    }}
                    className="font-medium text-stone-700 transition-colors hover:text-orange-700 hover:underline dark:text-stone-300 dark:hover:text-orange-400"
                  >
                    Already paid? Restore purchase
                  </button>
                  <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                    |
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setNotice(null);
                      setView('license');
                    }}
                    className="font-medium text-stone-700 transition-colors hover:text-orange-700 hover:underline dark:text-stone-300 dark:hover:text-orange-400"
                  >
                    Use license key
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ==================== VIEW 2: CLASSIC TWO-COLUMN SAAS CHECKOUT ==================== */}
          {view === 'checkout' && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              {/* Left Column: Classic Order Summary Receipt */}
              <div className="space-y-6 rounded-2xl border border-[#e6decb] bg-[#fbf7ee] p-6 lg:col-span-5 dark:border-[#24201c] dark:bg-[#12100e]">
                <div>
                  <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
                    Order summary
                  </p>
                  <h3 className="mt-1 font-display text-xl font-bold text-stone-950 dark:text-stone-50">
                    MyClearCloud {selectedPlan.name}
                  </h3>
                  <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">
                    {selectedPlan.summary}
                  </p>
                </div>

                {/* Plan Tier Switcher Buttons */}
                <div className="space-y-2">
                  <p className="text-xs font-medium text-stone-600 dark:text-stone-400">Plan</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(['pro', 'team'] as const).map((tierOption) => (
                      <button
                        key={tierOption}
                        type="button"
                        onClick={() => {
                          setSelectedTier(tierOption);
                          setCheckoutSession(null);
                          setNotice(null);
                        }}
                        className={`flex h-9 items-center justify-center rounded-xl border text-xs font-semibold transition-colors ${
                          selectedTier === tierOption
                            ? 'border-orange-500 bg-[#fffdf8] text-stone-950 dark:bg-orange-500/15 dark:text-orange-300'
                            : 'border-[#dfd5c1] bg-transparent text-stone-600 hover:text-stone-950 dark:border-[#2a241e] dark:text-stone-400 dark:hover:text-stone-200'
                        }`}
                      >
                        {PLAN_PRICING[tierOption].shortName} · $
                        {(annual
                          ? PLAN_PRICING[tierOption].yearlyMonthlyUsd
                          : PLAN_PRICING[tierOption].monthlyUsd
                        ).toFixed(2)}
                        /mo
                      </button>
                    ))}
                  </div>
                </div>

                {/* Billing Cycle Switcher Buttons */}
                <div className="space-y-2">
                  <p className="text-xs font-medium text-stone-600 dark:text-stone-400">
                    Billing cycle
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleBillingCycleChange(false)}
                      className={`flex h-9 items-center justify-center rounded-xl border text-xs font-semibold transition-colors ${
                        !annual
                          ? 'border-orange-500 bg-[#fffdf8] text-stone-950 dark:bg-orange-500/15 dark:text-orange-300'
                          : 'border-[#dfd5c1] bg-transparent text-stone-600 hover:text-stone-950 dark:border-[#2a241e] dark:text-stone-400 dark:hover:text-stone-200'
                      }`}
                    >
                      Monthly
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBillingCycleChange(true)}
                      className={`flex h-9 items-center justify-center rounded-xl border text-xs font-semibold transition-colors ${
                        annual
                          ? 'border-orange-500 bg-[#fffdf8] text-stone-950 dark:bg-orange-500/15 dark:text-orange-300'
                          : 'border-[#dfd5c1] bg-transparent text-stone-600 hover:text-stone-950 dark:border-[#2a241e] dark:text-stone-400 dark:hover:text-stone-200'
                      }`}
                    >
                      Yearly · Save {selectedPlan.annualDiscountLabel}
                    </button>
                  </div>
                </div>

                {/* Itemized Price Breakdown */}
                <dl className="space-y-2.5 border-t border-[#e6decb] pt-4 text-xs dark:border-[#24201c]">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-stone-600 dark:text-stone-400">
                      {selectedPlan.name} ({annual ? '12 months' : '1 month'})
                    </dt>
                    <dd className="font-mono font-medium text-stone-900 tabular-nums dark:text-stone-100">
                      $
                      {annual
                        ? (selectedPlan.monthlyUsd * 12).toFixed(2)
                        : selectedPlan.monthlyUsd.toFixed(2)}
                    </dd>
                  </div>
                  {annual && (
                    <div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-400">
                      <dt>Annual discount ({selectedPlan.annualDiscountLabel})</dt>
                      <dd className="font-mono font-medium tabular-nums">
                        -${selectedPlan.yearlySavingsUsd.toFixed(2)}
                      </dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-stone-600 dark:text-stone-400">Tax / VAT</dt>
                    <dd className="text-stone-500 dark:text-stone-400">Calculated at payment</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 border-t border-[#e6decb] pt-3 dark:border-[#24201c]">
                    <dt className="font-semibold text-stone-950 dark:text-stone-50">
                      Total due today
                    </dt>
                    <dd className="text-right">
                      <span className="font-mono text-xl font-bold text-stone-950 tabular-nums dark:text-orange-400">
                        ${dueTodayUsd.toFixed(2)}
                      </span>
                      <span className="block font-mono text-[11px] text-stone-500 tabular-nums dark:text-stone-400">
                        USD · ${effectiveMonthlyUsd.toFixed(2)}/mo{' '}
                        {annual ? 'billed yearly' : 'billed monthly'}
                      </span>
                    </dd>
                  </div>
                </dl>

                <ul className="space-y-2 border-t border-[#e6decb] pt-4 text-xs text-stone-600 dark:border-[#24201c] dark:text-stone-400">
                  {selectedPlan.unlockHighlights.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Right Column: Sign-In Gate OR Verified Account Payment */}
              <div className="flex flex-col justify-between lg:col-span-7">
                {!isSignedIn ? (
                  <div className="space-y-6">
                    <div>
                      <h3
                        id="pricing-modal-title"
                        className="font-display text-xl font-bold text-stone-950 dark:text-stone-50"
                      >
                        Sign in or create an account
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                        An account is required before purchasing a plan so your subscription, receipts, and saved cloud workspaces stay securely tied to you.
                      </p>
                    </div>

                    <div className="space-y-4 rounded-2xl border border-[#e6decb] bg-[#fbf7ee] p-5 dark:border-[#24201c] dark:bg-[#12100e]">
                      <div className="flex items-start gap-3">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-orange-600 dark:text-orange-400" />
                        <p className="text-xs leading-relaxed text-stone-700 dark:text-stone-300">
                          Sign in with Google in one click — you will return right here to complete checkout for{' '}
                          <strong className="font-semibold text-stone-950 dark:text-stone-100">
                            {selectedPlan.name} (${dueTodayUsd.toFixed(2)})
                          </strong>
                          .
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void onGoogleSignIn()}
                        className="glow-orange-cta flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-sm font-semibold text-white transition-colors hover:bg-orange-500 disabled:opacity-55 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                      >
                        <LogIn className="h-4 w-4" />
                        <span>{authBusy ? 'Signing in...' : 'Continue with Google to Purchase'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div>
                      <h3
                        id="pricing-modal-title"
                        className="font-display text-xl font-bold text-stone-950 dark:text-stone-50"
                      >
                        Complete your subscription
                      </h3>
                      <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                        Your subscription and invoice will be linked to your verified account below.
                      </p>
                    </div>

                    {!checkoutSession ? (
                      <form onSubmit={handleCreateCheckout} className="space-y-5">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="clearcloud-checkout-email"
                            className="block text-xs font-medium text-stone-700 dark:text-stone-300"
                          >
                            Verified account email
                          </label>
                          <div className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-[#dfd5c1] bg-[#f5efe3]/70 px-3.5 text-sm text-stone-950 dark:border-[#2e261f] dark:bg-[#141210] dark:text-stone-100">
                            <span id="clearcloud-checkout-email" className="truncate font-mono text-xs sm:text-sm">
                              {userEmail}
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                              <Check className="h-3.5 w-3.5" />
                              <span>Signed in</span>
                            </span>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={checkoutBusy}
                          className="glow-orange-cta flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-sm font-semibold text-white transition-colors hover:bg-orange-500 disabled:opacity-55 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                        >
                          <Lock className="h-4 w-4" />
                          <span>
                            {checkoutBusy
                              ? 'Preparing secure payment...'
                              : `Continue to Payment — $${dueTodayUsd.toFixed(2)}`}
                          </span>
                        </button>
                      </form>
                    ) : (
                      <div className="space-y-5 rounded-2xl border border-orange-500/45 bg-[#fbf7ee] p-5 dark:border-orange-500/40 dark:bg-[#13110e]">
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-stone-950 dark:text-stone-50">
                            Secure payment page is ready
                          </p>
                          <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                            Click below to complete your ${dueTodayUsd.toFixed(2)} payment on Dodo Payments for{' '}
                            <span className="font-mono">{userEmail}</span>. Keep this tab open — MyClearCloud unlocks{' '}
                            {selectedPlan.name} automatically as soon as payment succeeds.
                          </p>
                        </div>

                        <a
                          href={checkoutSession.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="glow-orange-cta flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-sm font-semibold text-white transition-colors hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                        >
                          <span>Pay ${dueTodayUsd.toFixed(2)} on Dodo Payments</span>
                          <ExternalLink className="h-4 w-4" />
                        </a>

                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e6decb] pt-4 text-xs dark:border-[#24201c]">
                          <span className="inline-flex items-center gap-2 text-stone-600 dark:text-stone-400">
                            <RefreshCw className="h-3.5 w-3.5 animate-spin text-orange-600 dark:text-orange-400" />
                            <span>Listening for payment confirmation...</span>
                          </span>

                          <button
                            type="button"
                            disabled={verifyingPayment}
                            onClick={handleVerifyActiveCheckout}
                            className="font-semibold text-orange-700 hover:underline disabled:opacity-50 dark:text-orange-400"
                          >
                            {verifyingPayment ? 'Checking...' : "I've paid — verify now"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Classic Payment Trust Footer */}
                <div className="mt-8 space-y-2 border-t border-[#e6decb] pt-4 text-[11px] text-stone-500 dark:border-[#221d18] dark:text-stone-400">
                  <p className="font-medium text-stone-700 dark:text-stone-300">
                    Visa · Mastercard · American Express · Apple Pay · Google Pay
                  </p>
                  <p>
                    Encrypted payment processing and global tax compliance handled by Dodo Payments.
                    Your card details never touch MyClearCloud servers.
                  </p>
                  {onOpenLegal && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenLegal('privacy')}
                        className="font-medium text-stone-600 underline-offset-2 hover:text-orange-700 hover:underline dark:text-stone-400 dark:hover:text-orange-300"
                      >
                        Privacy Policy
                      </button>
                      <span>·</span>
                      <button
                        type="button"
                        onClick={() => onOpenLegal('terms')}
                        className="font-medium text-stone-600 underline-offset-2 hover:text-orange-700 hover:underline dark:text-stone-400 dark:hover:text-orange-300"
                      >
                        Terms of Service
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ==================== VIEW 3: RESTORE EXISTING PURCHASE ==================== */}
          {view === 'restore' && (
            <div className="mx-auto max-w-md space-y-6 py-4">
              <div>
                <h3
                  id="pricing-modal-title"
                  className="font-display text-xl font-bold text-stone-950 dark:text-stone-50"
                >
                  Restore your purchase
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                  Already completed checkout on Dodo Payments? Sign in with the same account email and we will verify your active subscription immediately.
                </p>
              </div>

              {!isSignedIn ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void onGoogleSignIn()}
                  className="glow-orange-cta flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-xs font-semibold text-white transition-colors hover:bg-orange-500 disabled:opacity-55 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{authBusy ? 'Signing in...' : 'Sign in with Google to Restore'}</span>
                </button>
              ) : (
                <form onSubmit={handleRestoreSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-stone-700 dark:text-stone-300">
                      Signed-in account
                    </p>
                    <div className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-[#dfd5c1] bg-[#f5efe3]/70 px-3.5 text-xs text-stone-950 dark:border-[#2e261f] dark:bg-[#141210] dark:text-stone-100">
                      <span className="truncate font-mono">{userEmail}</span>
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={verifyingPayment}
                    className="glow-orange-cta flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-xs font-semibold text-white transition-colors hover:bg-orange-500 disabled:opacity-55 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>{verifyingPayment ? 'Verifying purchase...' : 'Verify & Restore Plan'}</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ==================== VIEW 4: COMMERCIAL LICENSE KEY ==================== */}
          {view === 'license' && (
            <div className="mx-auto max-w-md space-y-6 py-4">
              <div>
                <h3
                  id="pricing-modal-title"
                  className="font-display text-xl font-bold text-stone-950 dark:text-stone-50"
                >
                  Activate a license key
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                  Have a signed enterprise or team license key? Sign in and paste it below to unlock your MyClearCloud workspace.
                </p>
              </div>

              {!isSignedIn ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void onGoogleSignIn()}
                  className="glow-orange-cta flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-xs font-semibold text-white transition-colors hover:bg-orange-500 disabled:opacity-55 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{authBusy ? 'Signing in...' : 'Sign in with Google to Activate'}</span>
                </button>
              ) : (
                <form onSubmit={handleLicenseSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="clearcloud-license-input"
                      className="block text-xs font-medium text-stone-700 dark:text-stone-300"
                    >
                      License key
                    </label>
                    <input
                      id="clearcloud-license-input"
                      type="text"
                      required
                      value={licenseInput}
                      onChange={(e) => setLicenseInput(e.target.value)}
                      placeholder="CC1.eyJ2IjoxLCJ0aWVyIjoicHJvIi4uLn0...."
                      className="h-11 w-full rounded-xl border border-[#dfd5c1] bg-[#fffdf8] px-3.5 font-mono text-xs text-stone-950 placeholder:text-stone-400 focus:border-orange-500 focus:outline-none dark:border-[#2e261f] dark:bg-[#141210] dark:text-stone-100 dark:placeholder:text-stone-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={licenseBusy || !licenseInput.trim()}
                    className="glow-orange-cta flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-xs font-semibold text-white transition-colors hover:bg-orange-500 disabled:opacity-50 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>{licenseBusy ? 'Verifying key...' : 'Activate License Key'}</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
