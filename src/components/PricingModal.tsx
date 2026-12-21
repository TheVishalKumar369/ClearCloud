import { useEffect, useState } from 'react';
import {
  Check,
  CreditCard,
  ExternalLink,
  KeyRound,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { BillingStatus, ServerLicenseStatus } from '../lib/awsApi';
import { AutoSleepPolicy, PlanTier } from '../types/canvas';

interface PricingModalProps {
  isOpen: boolean;
  planTier: PlanTier;
  autoSleepPolicy: AutoSleepPolicy;
  canvasIdleSavingsUsd: number;
  licenseStatus: ServerLicenseStatus | null;
  billingStatus: BillingStatus | null;
  userEmail?: string | null;
  onChangeAutoSleepPolicy: (policy: AutoSleepPolicy) => void;
  onOpenTerraformExport: () => void;
  onStartCheckout: (
    tier: 'pro' | 'team',
    billingCycle: 'monthly' | 'yearly',
    email: string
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
  onRestorePurchase: (
    email: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onActivateLicenseKey: (key: string) => Promise<{ ok: boolean; error?: string }>;
  onDeactivateLicenseKey: () => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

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

export function PricingModal({
  isOpen,
  planTier,
  autoSleepPolicy,
  canvasIdleSavingsUsd,
  licenseStatus,
  billingStatus,
  userEmail,
  onChangeAutoSleepPolicy,
  onOpenTerraformExport,
  onStartCheckout,
  onVerifyCheckoutSession,
  onRestorePurchase,
  onActivateLicenseKey,
  onDeactivateLicenseKey,
  onClose,
}: PricingModalProps) {
  const [annual, setAnnual] = useState(true);
  const [idleStagingCount, setIdleStagingCount] = useState(3);
  const [billingEmail, setBillingEmail] = useState(userEmail || '');
  const [checkoutBusyTier, setCheckoutBusyTier] = useState<'pro' | 'team' | null>(null);
  const [checkoutSession, setCheckoutSession] = useState<{
    tier: 'pro' | 'team';
    url: string;
    sessionId?: string;
  } | null>(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [checkoutNotice, setCheckoutNotice] = useState<{
    type: 'ok' | 'err' | 'info';
    message: string;
  } | null>(null);
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseBusy, setLicenseBusy] = useState(false);
  const [licenseFeedback, setLicenseFeedback] = useState<{
    type: 'ok' | 'err';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (userEmail && !billingEmail) {
      setBillingEmail(userEmail);
    }
  }, [userEmail, billingEmail]);

  // Automatically verify pending checkout session when user returns or completes payment in another tab
  useEffect(() => {
    if (!isOpen || !checkoutSession?.sessionId) return;
    let cancelled = false;
    const sessionId = checkoutSession.sessionId;

    const checkStatus = async () => {
      const res = await onVerifyCheckoutSession(sessionId);
      if (cancelled) return;
      if (res.ok) {
        setCheckoutSession(null);
        setCheckoutNotice({
          type: 'ok',
          message: 'Payment confirmed — your upgraded plan is now active!',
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
  }, [isOpen, checkoutSession?.sessionId, onVerifyCheckoutSession]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isTierAvailable = (tier: 'pro' | 'team'): boolean => {
    if (!billingStatus?.checkoutAvailable) return false;
    const p = billingStatus.availableProducts;
    if (tier === 'pro') return annual ? p.proYearly : p.proMonthly;
    return annual ? p.teamYearly : p.teamMonthly;
  };

  const handleCheckoutClick = async (tier: 'pro' | 'team') => {
    const emailToUse = billingEmail.trim() || userEmail?.trim() || '';
    if (!emailToUse || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailToUse)) {
      setCheckoutNotice({
        type: 'err',
        message: 'Enter your billing email below to continue to secure checkout.',
      });
      return;
    }

    setCheckoutBusyTier(tier);
    setCheckoutNotice(null);
    setCheckoutSession(null);

    const res = await onStartCheckout(tier, annual ? 'yearly' : 'monthly', emailToUse);
    setCheckoutBusyTier(null);

    if (res.ok && res.checkoutUrl && isAllowedDodoCheckoutLink(res.checkoutUrl)) {
      if (res.sessionId) {
        try {
          sessionStorage.setItem('clearcloud_pending_checkout_session', res.sessionId);
        } catch {
          // Ignore storage restrictions
        }
      }
      setCheckoutSession({ tier, url: res.checkoutUrl, sessionId: res.sessionId });
      setCheckoutNotice({
        type: 'ok',
        message: `Secure checkout ready for ${tier === 'pro' ? 'Pro Automation' : 'Team & Agency'}.`,
      });
    } else if (res.checkoutUnavailable) {
      setCheckoutNotice({
        type: 'info',
        message:
          res.error ||
          'Online checkout is not live yet. Please check back shortly or activate a commercial license key.',
      });
    } else {
      setCheckoutNotice({
        type: 'err',
        message: res.error || 'Could not start checkout right now. Please try again.',
      });
    }
  };

  const handleManualVerifyPayment = async () => {
    setVerifyingPayment(true);
    setCheckoutNotice(null);

    if (checkoutSession?.sessionId) {
      const res = await onVerifyCheckoutSession(checkoutSession.sessionId);
      setVerifyingPayment(false);
      if (res.ok) {
        setCheckoutSession(null);
        setCheckoutNotice({
          type: 'ok',
          message: 'Payment confirmed — your plan has been upgraded!',
        });
        return;
      }
      if (res.pending) {
        setCheckoutNotice({
          type: 'info',
          message: 'Still waiting for Dodo Payments confirmation. If you already paid, wait a few seconds and click again.',
        });
        return;
      }
    }

    const emailToUse = billingEmail.trim() || userEmail?.trim() || '';
    if (!emailToUse || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailToUse)) {
      setVerifyingPayment(false);
      setCheckoutNotice({
        type: 'err',
        message: 'Enter the billing email you used at checkout, then click Verify Purchase.',
      });
      return;
    }

    const restored = await onRestorePurchase(emailToUse);
    setVerifyingPayment(false);
    if (restored.ok) {
      setCheckoutSession(null);
      setCheckoutNotice({
        type: 'ok',
        message: 'Purchase verified — your plan is now active!',
      });
    } else {
      setCheckoutNotice({
        type: 'err',
        message: restored.error || 'Could not find a completed payment for that email yet.',
      });
    }
  };

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseInput.trim()) return;
    setLicenseBusy(true);
    setLicenseFeedback(null);
    const res = await onActivateLicenseKey(licenseInput.trim());
    setLicenseBusy(false);
    if (res.ok) {
      setLicenseInput('');
      setLicenseFeedback({
        type: 'ok',
        message: 'Commercial license key verified.',
      });
    } else {
      setLicenseFeedback({
        type: 'err',
        message: res.error || 'License verification failed.',
      });
    }
  };

  const handleDeactivateClick = async () => {
    setLicenseBusy(true);
    setLicenseFeedback(null);
    const res = await onDeactivateLicenseKey();
    setLicenseBusy(false);
    if (res.ok) {
      setLicenseFeedback({
        type: 'ok',
        message: 'Reverted workspace to Solo Free.',
      });
    } else {
      setLicenseFeedback({
        type: 'err',
        message: res.error || 'Could not deactivate license.',
      });
    }
  };

  const estimatedAutoSavings = Math.max(canvasIdleSavingsUsd, idleStagingCount * 7.4);
  const proMonthlyPrice = annual ? 15 : 19;
  const teamMonthlyPrice = annual ? 39 : 49;
  const netSavingsWithPro = estimatedAutoSavings - proMonthlyPrice;

  const tiers: {
    id: PlanTier;
    audience: string;
    name: string;
    price: string;
    cadence: string;
    summary: string;
    limits: { label: string; value: string }[];
  }[] = [
    {
      id: 'free',
      audience: 'For solo builders & students',
      name: 'Solo Free',
      price: '$0',
      cadence: 'forever · fair-code',
      summary:
        'Full visual & step-by-step cloud builder with zero paywalls for personal projects.',
      limits: [
        { label: 'Services', value: 'All 9 AWS & AI blocks' },
        { label: 'Accounts', value: '1 personal + sandbox' },
        { label: 'Export', value: 'Unlimited AWS CLI (.sh)' },
        { label: 'Cost & Safety', value: 'Manual sleep & X-Ray' },
      ],
    },
    {
      id: 'pro',
      audience: 'For freelancers & startups',
      name: 'Pro Automation',
      price: `$${proMonthlyPrice}`,
      cadence: annual ? '/mo billed yearly (-20%)' : '/mo billed monthly',
      summary:
        'Pays for itself by auto-sleeping idle servers and exporting production Terraform.',
      limits: [
        { label: 'Auto-Sleep', value: 'Scheduled 7d / 14d idle' },
        { label: 'Accounts', value: 'Up to 5 (Dev/Stage/Prod)' },
        { label: 'IaC Export', value: 'Production Terraform (.tf)' },
        { label: 'Monitoring', value: 'Daily X-Ray & budget checks' },
      ],
    },
    {
      id: 'team',
      audience: 'For agencies & scaling teams',
      name: 'Team & Agency',
      price: `$${teamMonthlyPrice}`,
      cadence: '/mo per workspace · 5 seats',
      summary:
        'Shared cloud control plane with approval gates across client and live accounts.',
      limits: [
        { label: 'Accounts', value: 'Unlimited client accounts' },
        { label: 'Teamwork', value: 'Shared canvases + approvals' },
        { label: 'Guardrails', value: 'Hard cap Slack/Discord alerts' },
        { label: 'Compliance', value: 'Enforced AI guardrails & log' },
      ],
    },
  ];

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
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#e6decb] bg-[#fffdf8] shadow-2xl dark:border-[#2a221b] dark:bg-[#0d0c0b] dark:shadow-[0_24px_72px_-16px_rgba(249,115,22,0.3)]">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e6decb] bg-[#fbf7ee]/90 px-5 py-4 sm:px-6 dark:border-[#221d18] dark:bg-[#110f0d]/95">
          <div>
            <h2
              id="pricing-modal-title"
              className="font-display text-lg font-bold tracking-tight text-stone-950 sm:text-xl dark:text-stone-50"
            >
              Plans &amp; Checkout
            </h2>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
              Free to build. Upgrade anytime with global checkout via Dodo Payments.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 rounded-xl border border-[#e2d7c2] bg-[#f2ece0] p-1 dark:border-[#2a241e] dark:bg-[#171412]">
              <button
                type="button"
                onClick={() => setAnnual(false)}
                className={`h-8 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                  !annual
                    ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                    : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-orange-300'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setAnnual(true)}
                className={`h-8 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                  annual
                    ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                    : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-orange-300'
                }`}
              >
                Yearly · -20%
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close pricing window"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-stone-500 transition-colors hover:bg-[#f2ece0] hover:text-stone-950 dark:text-stone-400 dark:hover:bg-[#1a1613] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="studio-scroll flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {/* 3-Column Pricing Tier Cards */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {tiers.map((tier) => {
              const isActive = planTier === tier.id;
              const isPaidTier = tier.id === 'pro' || tier.id === 'team';
              const isCheckoutBusy = checkoutBusyTier === tier.id;
              const available = isPaidTier ? isTierAvailable(tier.id as 'pro' | 'team') : true;

              return (
                <div
                  key={tier.id}
                  className={`flex flex-col justify-between rounded-2xl border p-5 transition-all ${
                    isActive
                      ? 'glow-orange-card border-orange-500 bg-[#fffdf8] dark:border-orange-500 dark:bg-[#12100e]'
                      : tier.id === 'pro'
                        ? 'border-orange-400/60 bg-[#fffdf8] dark:border-orange-500/45 dark:bg-[#110f0d]'
                        : 'border-[#e6decb] bg-[#fffdf8] dark:border-[#24201c] dark:bg-[#100e0c]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
                        {tier.audience}
                      </p>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          <Check className="h-3.5 w-3.5" />
                          Active
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-stone-950 dark:text-stone-50">
                        {tier.name}
                      </h3>
                      <p className="font-mono text-2xl font-bold text-stone-950 tabular-nums dark:text-orange-400">
                        {tier.price}
                      </p>
                    </div>
                    <p className="text-right text-[11px] text-stone-500 dark:text-stone-400">
                      {tier.cadence}
                    </p>

                    <p className="mt-3 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                      {tier.summary}
                    </p>

                    <dl className="mt-4 divide-y divide-[#efe7d8] border-t border-[#efe7d8] text-xs dark:divide-[#201c18] dark:border-[#201c18]">
                      {tier.limits.map((row) => (
                        <div
                          key={row.label}
                          className="flex items-center justify-between gap-3 py-2"
                        >
                          <dt className="text-stone-500 dark:text-stone-400">{row.label}</dt>
                          <dd className="text-right font-medium text-stone-800 dark:text-stone-200">
                            {row.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  {isPaidTier ? (
                    <div className="mt-5">
                      {isActive ? (
                        <div className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                          <ShieldCheck className="h-4 w-4" />
                          <span>Active Subscription</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isCheckoutBusy}
                          onClick={() => handleCheckoutClick(tier.id as 'pro' | 'team')}
                          className={`flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 ${
                            tier.id === 'pro'
                              ? 'glow-orange-cta bg-orange-600 text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400'
                              : 'border border-orange-500/50 bg-orange-500/10 text-orange-800 hover:bg-orange-500/20 dark:border-orange-500/45 dark:bg-orange-500/15 dark:text-orange-300 dark:hover:bg-orange-500/25'
                          }`}
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          <span>
                            {isCheckoutBusy
                              ? 'Starting Checkout...'
                              : available
                                ? `Subscribe (${annual ? 'Yearly' : 'Monthly'})`
                                : `Upgrade to ${tier.name}`}
                          </span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div
                      className={`mt-5 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border text-xs font-medium ${
                        isActive
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'border-[#e6decb] bg-[#f5efe3] text-stone-600 dark:border-[#24201c] dark:bg-[#151311] dark:text-stone-400'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{isActive ? 'Current Plan (Solo Free)' : 'Included in Your Plan'}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Two-Column Bottom Row: Checkout & Savings | Commercial License Key */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Left Column: Billing Email + Checkout Session + Savings Estimator */}
            <div className="space-y-4">
              <div className="space-y-3 rounded-2xl border border-[#e6decb] bg-[#fbf7ee] p-4 dark:border-[#24201c] dark:bg-[#110f0d]">
                <div>
                  <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                    Secure Checkout via Dodo Payments
                  </p>
                  <p className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
                    Global cards &amp; local taxes handled automatically. Your plan activates right after payment.
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="clearcloud-billing-email"
                      className="block text-[11px] font-medium text-stone-600 dark:text-stone-400"
                    >
                      Billing &amp; Receipt Email
                    </label>
                    {planTier === 'free' && (
                      <button
                        type="button"
                        disabled={verifyingPayment}
                        onClick={handleManualVerifyPayment}
                        className="text-[11px] font-medium text-orange-700 transition-colors hover:underline disabled:opacity-50 dark:text-orange-400"
                      >
                        {verifyingPayment ? 'Checking...' : 'Already paid? Verify purchase'}
                      </button>
                    )}
                  </div>
                  <input
                    id="clearcloud-billing-email"
                    type="email"
                    value={billingEmail}
                    onChange={(e) => setBillingEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="h-9 w-full rounded-xl border border-[#dfd5c1] bg-[#fffdf8] px-3 text-xs text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:outline-none dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-100 dark:placeholder:text-stone-500"
                  />
                </div>

                {checkoutSession && (
                  <div className="space-y-2.5 rounded-xl border border-orange-500/45 bg-orange-500/10 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                          Checkout ready (
                          {checkoutSession.tier === 'pro' ? 'Pro Automation' : 'Team & Agency'})
                        </p>
                        <p className="text-[11px] text-stone-600 dark:text-stone-300">
                          Complete payment on Dodo Payments — this window detects your payment automatically.
                        </p>
                      </div>
                      <a
                        href={checkoutSession.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="glow-orange-cta inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-orange-600 px-3 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                      >
                        <span>Continue to Checkout</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-orange-500/20 pt-2 text-[11px]">
                      <span className="text-stone-600 dark:text-stone-400">
                        Waiting for payment confirmation...
                      </span>
                      <button
                        type="button"
                        disabled={verifyingPayment}
                        onClick={handleManualVerifyPayment}
                        className="font-semibold text-orange-700 hover:underline disabled:opacity-50 dark:text-orange-400"
                      >
                        {verifyingPayment ? 'Checking...' : "I've Paid — Check Now"}
                      </button>
                    </div>
                  </div>
                )}

                {checkoutNotice && !checkoutSession && (
                  <div
                    className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
                      checkoutNotice.type === 'info'
                        ? 'border-orange-500/35 bg-[#f5efe3] text-stone-700 dark:border-orange-500/30 dark:bg-[#171412] dark:text-stone-300'
                        : checkoutNotice.type === 'err'
                          ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
                          : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                    }`}
                  >
                    <p className="font-medium">{checkoutNotice.message}</p>
                  </div>
                )}
              </div>

              {/* Auto-Sleep Savings Estimator */}
              <div className="rounded-2xl border border-[#e6decb] bg-[#f5efe3] p-4 dark:border-[#24201c] dark:bg-[#141210]">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-stone-800 dark:text-stone-200">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                    <span>Idle preview/staging services</span>
                  </span>
                  <span className="font-mono font-semibold text-stone-900 tabular-nums dark:text-orange-300">
                    {idleStagingCount} services
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={idleStagingCount}
                  onChange={(e) => setIdleStagingCount(Number(e.target.value))}
                  aria-label="Idle staging services count"
                  className="mt-2.5 w-full accent-orange-600 dark:accent-orange-500"
                />
                <div className="mt-2.5 flex items-baseline justify-between gap-2 border-t border-[#e4dac5] pt-2.5 text-xs dark:border-[#26211c]">
                  <span className="text-stone-600 dark:text-stone-400">
                    Estimated AWS savings with Auto-Sleep
                  </span>
                  <span className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                    ${estimatedAutoSavings.toFixed(2)}/mo
                    {netSavingsWithPro > 0 && (
                      <span className="font-normal text-stone-500 dark:text-stone-400">
                        {' '}
                        (net +${netSavingsWithPro.toFixed(2)}/mo)
                      </span>
                    )}
                  </span>
                </div>

                {(planTier === 'pro' || planTier === 'team') && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e4dac5] pt-3 text-xs dark:border-[#26211c]">
                    <select
                      aria-label="Scheduled auto-sleep threshold"
                      value={autoSleepPolicy}
                      onChange={(e) =>
                        onChangeAutoSleepPolicy(e.target.value as AutoSleepPolicy)
                      }
                      className="h-8 rounded-lg border border-[#dfd5c1] bg-[#fffdf8] px-2.5 text-xs text-stone-900 focus:border-orange-500 focus:outline-none dark:border-[#2e2720] dark:bg-[#0d0c0b] dark:text-stone-100"
                    >
                      <option value="off">Auto-Sleep: Off (Manual)</option>
                      <option value="7d">Auto-Sleep: After 7d idle</option>
                      <option value="14d">Auto-Sleep: After 14d idle</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenTerraformExport();
                      }}
                      className="font-medium text-orange-700 hover:underline dark:text-orange-400"
                    >
                      Open main.tf Export →
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Commercial License Key */}
            <div className="flex flex-col justify-between space-y-3 rounded-2xl border border-[#e6decb] bg-[#fbf7ee] p-4 dark:border-[#24201c] dark:bg-[#110f0d]">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-900 dark:text-stone-100">
                      <KeyRound className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
                      <span>Commercial License Key</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
                      {licenseStatus?.edition ?? 'Solo Free · Fair-Code Community'}
                    </p>
                  </div>
                  {licenseStatus?.licenseType === 'commercial-key' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Verified</span>
                    </span>
                  )}
                </div>

                {licenseStatus?.licenseType === 'commercial-key' && (
                  <dl className="divide-y divide-[#efe7d8] rounded-xl border border-[#e4dac5] bg-[#fffdf8] px-3 py-1.5 text-[11px] dark:divide-[#24201c] dark:border-[#26211c] dark:bg-[#161311]">
                    <div className="flex items-center justify-between py-1">
                      <dt className="text-stone-500 dark:text-stone-400">Account</dt>
                      <dd className="font-mono font-medium text-stone-800 dark:text-stone-200">
                        {licenseStatus.licensee}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-1">
                      <dt className="text-stone-500 dark:text-stone-400">Seats · Source</dt>
                      <dd className="font-mono text-stone-800 tabular-nums dark:text-stone-200">
                        {licenseStatus.seats} ·{' '}
                        {licenseStatus.provider === 'dodo' ? 'Dodo Payments' : 'License Key'}
                      </dd>
                    </div>
                    {licenseStatus.expiresAt && (
                      <div className="flex items-center justify-between py-1">
                        <dt className="text-stone-500 dark:text-stone-400">Valid Until</dt>
                        <dd className="font-mono text-stone-800 tabular-nums dark:text-stone-200">
                          {new Date(licenseStatus.expiresAt).toLocaleDateString()}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}

                <form onSubmit={handleActivateSubmit} className="space-y-2">
                  <label
                    htmlFor="clearcloud-license-key"
                    className="block text-[11px] font-medium text-stone-600 dark:text-stone-400"
                  >
                    Already have an enterprise license key? Paste it below to unlock your workspace:
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="clearcloud-license-key"
                      type="text"
                      value={licenseInput}
                      onChange={(e) => setLicenseInput(e.target.value)}
                      placeholder="CC1.eyJ2IjoxLCJ0aWVyIjoicHJvIi4uLn0...."
                      className="h-9 min-w-0 flex-1 rounded-xl border border-[#dfd5c1] bg-[#fffdf8] px-3 font-mono text-xs text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:outline-none dark:border-[#2e261f] dark:bg-[#171412] dark:text-stone-100 dark:placeholder:text-stone-500"
                    />
                    <button
                      type="submit"
                      disabled={licenseBusy || !licenseInput.trim()}
                      className="glow-orange-cta inline-flex h-9 shrink-0 items-center rounded-xl bg-orange-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-orange-500 disabled:opacity-45 whitespace-nowrap dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                    >
                      {licenseBusy ? 'Checking...' : 'Activate'}
                    </button>
                  </div>
                </form>

                {licenseStatus?.licenseType === 'commercial-key' && !licenseStatus.envConfigured && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={licenseBusy}
                      onClick={handleDeactivateClick}
                      className="text-[11px] font-medium text-stone-500 hover:text-red-600 dark:text-stone-400 dark:hover:text-red-400"
                    >
                      Deactivate License
                    </button>
                  </div>
                )}

                {licenseFeedback && (
                  <p
                    className={`text-[11px] font-medium ${
                      licenseFeedback.type === 'ok'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {licenseFeedback.message}
                  </p>
                )}
              </div>

              <p className="border-t border-[#e6decb] pt-3 text-[11px] leading-relaxed text-stone-500 dark:border-[#201c18] dark:text-stone-400">
                <strong className="font-medium text-stone-700 dark:text-stone-300">
                  Fair-Code Sustainable Use License:
                </strong>{' '}
                Free for personal and internal projects. Pro and Team plans fund ongoing automation
                and security updates.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
