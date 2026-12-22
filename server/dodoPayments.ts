import { Webhook } from 'standardwebhooks';
import { LicenseManager } from './licenseManager.ts';

export type DodoEnvironment = 'live_mode';
export type BillingCycle = 'monthly' | 'yearly';

export interface DodoBillingStatus {
  provider: 'dodo_payments';
  configured: boolean;
  webhookConfigured: boolean;
  environment: DodoEnvironment;
  availableProducts: {
    proMonthly: boolean;
    proYearly: boolean;
    teamMonthly: boolean;
    teamYearly: boolean;
  };
}

export interface DodoCheckoutRequest {
  tier: 'pro' | 'team';
  billingCycle: BillingCycle;
  customerEmail: string;
  customerName?: string;
  returnUrl: string;
}

interface DodoWebhookEvent {
  type?: string;
  data?: {
    subscription_id?: string;
    payment_id?: string;
    product_id?: string;
    product_cart?: Array<{ product_id?: string; quantity?: number }>;
    customer?: {
      email?: string;
      name?: string;
    };
    metadata?: Record<string, string>;
  };
}

interface DodoProductRecord {
  product_id?: string;
  id?: string;
  name?: string;
  description?: string;
  is_recurring?: boolean;
  archived?: boolean;
  price?: {
    type?: string;
    currency?: string;
    price?: number;
    payment_frequency_count?: number;
    payment_frequency_interval?: string;
  };
}

function isAllowedDodoUrl(rawUrl: string): boolean {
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

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/^["']+|["']+$/g, '').trim();
}

function pickEnv(...keys: string[]): string {
  for (const key of keys) {
    const val = cleanEnvValue(process.env[key]);
    if (val) return val;
  }
  return '';
}

function collectEnvValues(...keys: string[]): string[] {
  const seen = new Set<string>();
  for (const key of keys) {
    const val = cleanEnvValue(process.env[key]);
    if (val) seen.add(val);
  }
  return Array.from(seen);
}

interface PendingCheckoutRecord {
  tier: 'pro' | 'team';
  billingCycle: BillingCycle;
  customerEmail: string;
  createdAt: number;
}

interface DodoPaymentRecord {
  payment_id?: string;
  subscription_id?: string;
  status?: string;
  product_id?: string;
  product_cart?: Array<{ product_id?: string; quantity?: number }>;
  customer?: { email?: string; name?: string };
  customer_email?: string;
  metadata?: Record<string, string>;
  created_at?: string;
}

interface DodoSubscriptionRecord {
  subscription_id?: string;
  status?: string;
  product_id?: string;
  customer?: { email?: string; name?: string };
  customer_email?: string;
  metadata?: Record<string, string>;
  created_at?: string;
}

const LIVE_BASE_URL = 'https://live.dodopayments.com';

const EXPECTED_CENTS: Record<'pro' | 'team', Record<BillingCycle, number>> = {
  pro: { monthly: 499, yearly: 4788 },
  team: { monthly: 1499, yearly: 14388 },
};

export class DodoPaymentsService {
  private readonly pendingSessions = new Map<string, PendingCheckoutRecord>();
  private readonly processedWebhookIds = new Map<string, number>();
  private liveCatalogCache: { fetchedAt: number; items: DodoProductRecord[] } | null = null;

  private getEnvironment(): DodoEnvironment {
    return 'live_mode';
  }

  private getApiKey(): string {
    return pickEnv(
      'DODO_PAYMENTS_LIVE_API_KEY',
      'DODO_PAYMENTS_API_KEY_LIVE',
      'DODO_LIVE_API_KEY',
      'DODO_PAYMENTS_API_KEY'
    );
  }

  private getWebhookSecret(): string {
    return pickEnv(
      'DODO_PAYMENTS_LIVE_WEBHOOK_KEY',
      'DODO_PAYMENTS_WEBHOOK_KEY_LIVE',
      'DODO_LIVE_WEBHOOK_KEY',
      'DODO_PAYMENTS_WEBHOOK_KEY'
    );
  }

  private getCandidateProductIds(plan: 'PRO_MONTHLY' | 'PRO_YEARLY' | 'TEAM_MONTHLY' | 'TEAM_YEARLY'): string[] {
    return collectEnvValues(
      `DODO_LIVE_PRODUCT_${plan}`,
      `DODO_PAYMENTS_LIVE_PRODUCT_${plan}`,
      `DODO_PRODUCT_${plan}_LIVE`,
      `DODO_PAYMENTS_PRODUCT_${plan}_LIVE`,
      `DODO_${plan}_PRODUCT_ID`,
      `DODO_PRODUCT_${plan}`,
      `DODO_PAYMENTS_PRODUCT_${plan}`
    );
  }

  private getProductIds() {
    return {
      proMonthly: this.getCandidateProductIds('PRO_MONTHLY')[0] || '',
      proYearly: this.getCandidateProductIds('PRO_YEARLY')[0] || '',
      teamMonthly: this.getCandidateProductIds('TEAM_MONTHLY')[0] || '',
      teamYearly: this.getCandidateProductIds('TEAM_YEARLY')[0] || '',
    };
  }

  private getBaseUrl(): string {
    return LIVE_BASE_URL;
  }

  private getPlanKey(tier: 'pro' | 'team', cycle: BillingCycle): 'PRO_MONTHLY' | 'PRO_YEARLY' | 'TEAM_MONTHLY' | 'TEAM_YEARLY' {
    if (tier === 'pro') return cycle === 'yearly' ? 'PRO_YEARLY' : 'PRO_MONTHLY';
    return cycle === 'yearly' ? 'TEAM_YEARLY' : 'TEAM_MONTHLY';
  }

  private resolveTierFromProductId(
    productId?: string | null
  ): { tier: 'pro' | 'team'; billingCycle: BillingCycle } | null {
    if (!productId) return null;
    const clean = productId.trim();
    if (!clean) return null;

    if (this.getCandidateProductIds('PRO_MONTHLY').includes(clean)) {
      return { tier: 'pro', billingCycle: 'monthly' };
    }
    if (this.getCandidateProductIds('PRO_YEARLY').includes(clean)) {
      return { tier: 'pro', billingCycle: 'yearly' };
    }
    if (this.getCandidateProductIds('TEAM_MONTHLY').includes(clean)) {
      return { tier: 'team', billingCycle: 'monthly' };
    }
    if (this.getCandidateProductIds('TEAM_YEARLY').includes(clean)) {
      return { tier: 'team', billingCycle: 'yearly' };
    }

    // Check cached live catalog products if resolved dynamically
    const cachedItem = this.liveCatalogCache?.items.find(
      (item) => (item.product_id || item.id || '').trim() === clean
    );
    if (cachedItem) {
      const classified = this.classifyLiveCatalogProduct(cachedItem);
      if (classified) return classified;
    }

    return null;
  }

  private classifyLiveCatalogProduct(
    item: DodoProductRecord
  ): { tier: 'pro' | 'team'; billingCycle: BillingCycle } | null {
    const name = (item.name || '').toLowerCase();
    const desc = (item.description || '').toLowerCase();
    const combined = `${name} ${desc}`;
    const interval = (item.price?.payment_frequency_interval || '').toLowerCase();
    const priceCents = typeof item.price?.price === 'number' ? item.price.price : -1;

    let tier: 'pro' | 'team' | null = null;
    if (/\bteam\b|\bagency\b/.test(combined)) tier = 'team';
    else if (/\bpro\b/.test(combined)) tier = 'pro';

    let billingCycle: BillingCycle | null = null;
    if (interval.includes('year') || /\byear|annual\b/.test(combined)) {
      billingCycle = 'yearly';
    } else if (interval.includes('month') || /\bmonth/.test(combined)) {
      billingCycle = 'monthly';
    }

    if (tier && billingCycle) {
      return { tier, billingCycle };
    }

    // Exact ClearCloud price fallback (in USD cents)
    if (priceCents === EXPECTED_CENTS.pro.monthly) return { tier: 'pro', billingCycle: 'monthly' };
    if (priceCents === EXPECTED_CENTS.pro.yearly) return { tier: 'pro', billingCycle: 'yearly' };
    if (priceCents === EXPECTED_CENTS.team.monthly) return { tier: 'team', billingCycle: 'monthly' };
    if (priceCents === EXPECTED_CENTS.team.yearly) return { tier: 'team', billingCycle: 'yearly' };

    return null;
  }

  private async fetchLiveCatalog(apiKey: string, forceRefresh = false): Promise<DodoProductRecord[]> {
    const now = Date.now();
    if (!forceRefresh && this.liveCatalogCache && now - this.liveCatalogCache.fetchedAt < 60_000) {
      return this.liveCatalogCache.items;
    }

    const res = await this.fetchDodoJson<
      { items?: DodoProductRecord[] } | DodoProductRecord[]
    >(apiKey, '/products?page_size=50');

    if (!res.ok) {
      return this.liveCatalogCache?.items ?? [];
    }

    const items = Array.isArray(res.data)
      ? res.data
      : Array.isArray(res.data?.items)
        ? res.data.items
        : [];
    const activeItems = items.filter((item) => !item.archived);
    this.liveCatalogCache = { fetchedAt: now, items: activeItems };
    return activeItems;
  }

  private async findMatchingLiveProductId(
    apiKey: string,
    tier: 'pro' | 'team',
    cycle: BillingCycle,
    forceRefresh = false
  ): Promise<string | null> {
    const catalog = await this.fetchLiveCatalog(apiKey, forceRefresh);
    if (catalog.length === 0) return null;

    const targetCents = EXPECTED_CENTS[tier][cycle];

    // 1. Prefer exact match on both classified tier/cycle AND expected price
    const exactMatch = catalog.find((item) => {
      const classified = this.classifyLiveCatalogProduct(item);
      return (
        classified?.tier === tier &&
        classified?.billingCycle === cycle &&
        item.price?.price === targetCents
      );
    });
    if (exactMatch) return (exactMatch.product_id || exactMatch.id || '').trim() || null;

    // 2. Next prefer match on classified tier & billing cycle (handles custom pricing adjustments)
    const semanticMatch = catalog.find((item) => {
      const classified = this.classifyLiveCatalogProduct(item);
      return classified?.tier === tier && classified?.billingCycle === cycle;
    });
    if (semanticMatch) return (semanticMatch.product_id || semanticMatch.id || '').trim() || null;

    return null;
  }

  private resolveTierAndCycle(
    productId: string | undefined,
    metadata: Record<string, string> | undefined,
    fallback?: PendingCheckoutRecord
  ): { tier: 'pro' | 'team'; billingCycle: BillingCycle } {
    const byProduct = this.resolveTierFromProductId(productId);
    if (byProduct) return byProduct;

    if (metadata?.tier === 'team' || metadata?.tier === 'pro') {
      return {
        tier: metadata.tier,
        billingCycle: metadata.billing_cycle === 'monthly' ? 'monthly' : 'yearly',
      };
    }

    if (fallback) {
      return { tier: fallback.tier, billingCycle: fallback.billingCycle };
    }

    return { tier: 'pro', billingCycle: 'yearly' };
  }

  private prunePendingSessions() {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const [id, rec] of this.pendingSessions.entries()) {
      if (rec.createdAt < cutoff) {
        this.pendingSessions.delete(id);
      }
    }
  }

  private async fetchDodoJson<T>(apiKey: string, endpointPath: string): Promise<{ ok: boolean; status: number; data: T }> {
    const response = await fetch(`${this.getBaseUrl()}${endpointPath}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });
    const data = (await response.json().catch(() => ({}))) as T;
    return { ok: response.ok, status: response.status, data };
  }

  private async postCheckoutForProduct(
    apiKey: string,
    productId: string,
    req: DodoCheckoutRequest
  ): Promise<{
    ok: boolean;
    status: number;
    checkoutUrl?: string;
    sessionId?: string;
    message?: string;
  }> {
    const response = await fetch(`${this.getBaseUrl()}/checkouts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        product_cart: [{ product_id: productId, quantity: 1 }],
        customer: {
          email: req.customerEmail,
          ...(req.customerName ? { name: req.customerName } : {}),
        },
        metadata: {
          app: 'clearcloud',
          tier: req.tier,
          billing_cycle: req.billingCycle,
        },
        return_url: req.returnUrl,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      checkout_url?: string;
      session_id?: string;
      message?: string;
      error?: string;
    };

    return {
      ok: response.ok && Boolean(data.checkout_url && data.session_id && isAllowedDodoUrl(data.checkout_url)),
      status: response.status,
      checkoutUrl: data.checkout_url,
      sessionId: data.session_id,
      message: data.message || data.error,
    };
  }

  private activateVerifiedPlan(
    tier: 'pro' | 'team',
    billingCycle: BillingCycle,
    email: string,
    _eventType: string,
    licenseManager: LicenseManager
  ): { ok: true; tier: 'pro' | 'team'; email: string; activated: boolean } | { ok: false; error: string } {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'A verified customer email is required to activate a plan.' };
    }
    const durationDays = billingCycle === 'yearly' ? 370 : 35;
    const issued = licenseManager.issueAndActivateCommercialLicenseForEmail(
      tier,
      cleanEmail,
      durationDays,
      'dodo'
    );
    if (issued.ok) {
      return { ok: true, tier, email: cleanEmail, activated: true };
    }
    return { ok: false, error: issued.error || 'Could not activate commercial license.' };
  }

  getStatus(): DodoBillingStatus {
    const configured = this.getApiKey().length > 0;
    return {
      provider: 'dodo_payments',
      configured,
      webhookConfigured: this.getWebhookSecret().length > 0,
      environment: this.getEnvironment(),
      availableProducts: {
        proMonthly: configured,
        proYearly: configured,
        teamMonthly: configured,
        teamYearly: configured,
      },
    };
  }

  async createCheckoutSession(
    req: DodoCheckoutRequest
  ): Promise<
    | { ok: true; checkoutUrl: string; sessionId: string; environment: DodoEnvironment }
    | { ok: false; error: string; missingConfig?: boolean }
  > {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return {
        ok: false,
        missingConfig: true,
        error:
          'Online checkout is not live yet. Please check back shortly or activate a commercial license key.',
      };
    }

    const planKey = this.getPlanKey(req.tier, req.billingCycle);
    const candidates = this.getCandidateProductIds(planKey);

    try {
      let lastError = '';
      let triedProductIds = new Set<string>();

      // 1. Try each configured Live product ID candidate in priority order
      for (const productId of candidates) {
        if (triedProductIds.has(productId)) continue;
        triedProductIds.add(productId);

        const attempt = await this.postCheckoutForProduct(apiKey, productId, req);
        if (attempt.ok && attempt.checkoutUrl && attempt.sessionId) {
          this.prunePendingSessions();
          this.pendingSessions.set(attempt.sessionId, {
            tier: req.tier,
            billingCycle: req.billingCycle,
            customerEmail: req.customerEmail,
            createdAt: Date.now(),
          });
          return {
            ok: true,
            checkoutUrl: attempt.checkoutUrl,
            sessionId: attempt.sessionId,
            environment: this.getEnvironment(),
          };
        }

        lastError = attempt.message || `Checkout could not be created (HTTP ${attempt.status}).`;

        // If unauthorized (wrong API key), no need to retry other product IDs
        if (attempt.status === 401 || attempt.status === 403) {
          return {
            ok: false,
            error: 'Payment provider authentication failed. Please contact support.',
          };
        }
      }

      // 2. Fallback: look up the exact matching active product directly in Dodo Live catalog
      const catalogProductId = await this.findMatchingLiveProductId(
        apiKey,
        req.tier,
        req.billingCycle,
        true
      );
      if (catalogProductId && !triedProductIds.has(catalogProductId)) {
        const attempt = await this.postCheckoutForProduct(apiKey, catalogProductId, req);
        if (attempt.ok && attempt.checkoutUrl && attempt.sessionId) {
          this.prunePendingSessions();
          this.pendingSessions.set(attempt.sessionId, {
            tier: req.tier,
            billingCycle: req.billingCycle,
            customerEmail: req.customerEmail,
            createdAt: Date.now(),
          });
          return {
            ok: true,
            checkoutUrl: attempt.checkoutUrl,
            sessionId: attempt.sessionId,
            environment: this.getEnvironment(),
          };
        }
        lastError = attempt.message || lastError;
      }

      if (candidates.length === 0 && !catalogProductId) {
        return {
          ok: false,
          missingConfig: true,
          error:
            'This plan billing option is currently unavailable for online checkout. Please try another billing cycle or contact support.',
        };
      }

      return {
        ok: false,
        error:
          lastError ||
          'Could not start Dodo Payments checkout for this plan right now. Please try again shortly.',
      };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? `Unable to reach Dodo Payments: ${err.message}`
            : 'Unable to reach Dodo Payments.',
      };
    }
  }

  async verifyCheckout(
    input: {
      sessionId?: string;
      paymentId?: string;
      subscriptionId?: string;
      expectedEmail?: string;
    },
    licenseManager: LicenseManager
  ): Promise<
    | { ok: true; tier: 'pro' | 'team'; email: string; activated: boolean }
    | { ok: false; pending?: boolean; error: string }
  > {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return { ok: false, error: 'Online checkout is not configured on this server.' };
    }

    const idPattern = /^[A-Za-z0-9_-]{6,120}$/;
    const subscriptionId = input.subscriptionId?.trim() || '';
    const paymentId = input.paymentId?.trim() || '';
    const sessionId = input.sessionId?.trim() || '';
    const expectedEmail = (input.expectedEmail || '').trim().toLowerCase();
    if (!expectedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(expectedEmail)) {
      return { ok: false, error: 'A verified signed-in account email is required to verify payment.' };
    }

    // Reject immediately if a cached pending checkout session belongs to a different account
    if (sessionId) {
      const cachedPending = this.pendingSessions.get(sessionId);
      if (cachedPending && cachedPending.customerEmail.trim().toLowerCase() !== expectedEmail) {
        return { ok: false, error: 'This checkout session belongs to a different account email.' };
      }
    }

    const matchesExpectedEmail = (recordEmail?: string | null): boolean => {
      const cleanRecord = (recordEmail || '').trim().toLowerCase();
      if (!cleanRecord) return false;
      return cleanRecord === expectedEmail;
    };

    try {
      // Ensure live catalog cache is warm if needed for product-to-tier mapping
      await this.fetchLiveCatalog(apiKey, false);

      // 1. Direct verification by subscription_id (returned in Dodo redirect URL for subscriptions)
      if (subscriptionId && idPattern.test(subscriptionId)) {
        const subRes = await this.fetchDodoJson<DodoSubscriptionRecord & { message?: string; error?: string }>(
          apiKey,
          `/subscriptions/${encodeURIComponent(subscriptionId)}`
        );
        if (subRes.ok) {
          const status = (subRes.data.status || '').toLowerCase();
          if (status === 'active') {
            const pending = sessionId ? this.pendingSessions.get(sessionId) : undefined;
            const resolved = this.resolveTierAndCycle(
              subRes.data.product_id,
              subRes.data.metadata,
              pending
            );
            const email =
              subRes.data.customer?.email ||
              subRes.data.customer_email ||
              pending?.customerEmail ||
              '';
            if (!matchesExpectedEmail(email)) {
              return {
                ok: false,
                error: 'This subscription belongs to a different account email.',
              };
            }
            if (sessionId) this.pendingSessions.delete(sessionId);
            return this.activateVerifiedPlan(
              resolved.tier,
              resolved.billingCycle,
              expectedEmail,
              'subscription.verified',
              licenseManager
            );
          }
          if (status === 'pending' || status === 'processing') {
            return { ok: false, pending: true, error: 'Waiting for subscription confirmation...' };
          }
        }
      }

      // 2. Direct verification by payment_id (returned in Dodo redirect URL & Checkout Session)
      if (paymentId && idPattern.test(paymentId)) {
        const payRes = await this.fetchDodoJson<DodoPaymentRecord & { message?: string; error?: string }>(
          apiKey,
          `/payments/${encodeURIComponent(paymentId)}`
        );
        if (payRes.ok) {
          const status = (payRes.data.status || '').toLowerCase();
          if (status === 'succeeded') {
            let productId =
              payRes.data.product_id || payRes.data.product_cart?.[0]?.product_id;
            let metadata = payRes.data.metadata;
            let email = payRes.data.customer?.email || payRes.data.customer_email;

            if (!productId && payRes.data.subscription_id && idPattern.test(payRes.data.subscription_id)) {
              const subRes = await this.fetchDodoJson<DodoSubscriptionRecord>(
                apiKey,
                `/subscriptions/${encodeURIComponent(payRes.data.subscription_id)}`
              );
              if (subRes.ok) {
                productId = subRes.data.product_id;
                metadata = metadata || subRes.data.metadata;
                email = email || subRes.data.customer?.email || subRes.data.customer_email;
              }
            }

            const pending = sessionId ? this.pendingSessions.get(sessionId) : undefined;
            const verifiedEmail = email || pending?.customerEmail || '';
            if (!matchesExpectedEmail(verifiedEmail)) {
              return {
                ok: false,
                error: 'This payment belongs to a different account email.',
              };
            }
            const resolved = this.resolveTierAndCycle(productId, metadata, pending);
            if (sessionId) this.pendingSessions.delete(sessionId);
            return this.activateVerifiedPlan(
              resolved.tier,
              resolved.billingCycle,
              expectedEmail,
              'payment.verified',
              licenseManager
            );
          }
          if (status === 'processing' || status === 'requires_confirmation') {
            return { ok: false, pending: true, error: 'Payment is still processing...' };
          }
        }
      }

      // 3. Direct verification by checkout session_id (used by background polling & return tab)
      if (sessionId && idPattern.test(sessionId)) {
        const sessRes = await this.fetchDodoJson<{
          id?: string;
          payment_id?: string | null;
          payment_status?: string | null;
          status?: string | null;
          customer_email?: string | null;
          customer?: { email?: string };
          metadata?: Record<string, string>;
          message?: string;
          error?: string;
        }>(apiKey, `/checkouts/${encodeURIComponent(sessionId)}`);

        if (!sessRes.ok) {
          return {
            ok: false,
            error:
              sessRes.data.message ||
              sessRes.data.error ||
              `Could not verify checkout session (HTTP ${sessRes.status}).`,
          };
        }

        const payStatus = (sessRes.data.payment_status || sessRes.data.status || '').toLowerCase();
        if (payStatus !== 'succeeded' && payStatus !== 'completed') {
          const isWaiting =
            !payStatus ||
            payStatus === 'processing' ||
            payStatus === 'requires_customer_action' ||
            payStatus === 'requires_payment_method' ||
            payStatus === 'requires_confirmation';
          return {
            ok: false,
            pending: isWaiting,
            error: isWaiting
              ? 'Waiting for payment completion on Dodo Payments...'
              : `Checkout status is "${payStatus}".`,
          };
        }

        let productId: string | undefined;
        let metadata = sessRes.data.metadata;
        let email = sessRes.data.customer_email || sessRes.data.customer?.email || '';

        if (sessRes.data.payment_id && idPattern.test(sessRes.data.payment_id)) {
          const payRes = await this.fetchDodoJson<DodoPaymentRecord>(
            apiKey,
            `/payments/${encodeURIComponent(sessRes.data.payment_id)}`
          );
          if (payRes.ok) {
            productId = payRes.data.product_id || payRes.data.product_cart?.[0]?.product_id;
            metadata = metadata || payRes.data.metadata;
            email = email || payRes.data.customer?.email || payRes.data.customer_email || '';
            if (!productId && payRes.data.subscription_id && idPattern.test(payRes.data.subscription_id)) {
              const subRes = await this.fetchDodoJson<DodoSubscriptionRecord>(
                apiKey,
                `/subscriptions/${encodeURIComponent(payRes.data.subscription_id)}`
              );
              if (subRes.ok) {
                productId = subRes.data.product_id;
                metadata = metadata || subRes.data.metadata;
              }
            }
          }
        }

        const pending = this.pendingSessions.get(sessionId);
        const verifiedEmail = email || pending?.customerEmail || '';
        if (!matchesExpectedEmail(verifiedEmail)) {
          return {
            ok: false,
            error: 'This checkout session belongs to a different account email.',
          };
        }
        const resolved = this.resolveTierAndCycle(productId, metadata, pending);
        this.pendingSessions.delete(sessionId);
        return this.activateVerifiedPlan(
          resolved.tier,
          resolved.billingCycle,
          expectedEmail,
          'checkout.verified',
          licenseManager
        );
      }

      return { ok: false, error: 'Missing valid payment, subscription, or checkout session ID.' };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? `Unable to verify Dodo Payments transaction: ${err.message}`
            : 'Unable to verify Dodo Payments transaction.',
      };
    }
  }

  async restorePurchaseByEmail(
    customerEmail: string,
    licenseManager: LicenseManager
  ): Promise<
    | { ok: true; tier: 'pro' | 'team'; email: string; activated: boolean }
    | { ok: false; error: string }
  > {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return { ok: false, error: 'Online checkout is not live yet.' };
    }

    const targetEmail = customerEmail.trim().toLowerCase();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      return { ok: false, error: 'Please enter the email address you used at checkout.' };
    }

    try {
      await this.fetchLiveCatalog(apiKey, false);

      // 1. Check active subscriptions matching this customer email
      const subsRes = await this.fetchDodoJson<
        { items?: DodoSubscriptionRecord[] } | DodoSubscriptionRecord[]
      >(apiKey, '/subscriptions?status=active&page_size=50');

      if (subsRes.ok) {
        const items = Array.isArray(subsRes.data)
          ? subsRes.data
          : Array.isArray(subsRes.data?.items)
            ? subsRes.data.items
            : [];

        const matchedSub = items.find((sub) => {
          const email = (sub.customer?.email || sub.customer_email || '').trim().toLowerCase();
          const status = (sub.status || '').toLowerCase();
          return email === targetEmail && status === 'active';
        });

        if (matchedSub) {
          const resolved = this.resolveTierAndCycle(matchedSub.product_id, matchedSub.metadata);
          return this.activateVerifiedPlan(
            resolved.tier,
            resolved.billingCycle,
            targetEmail,
            'subscription.restored',
            licenseManager
          );
        }
      }

      // 2. Fallback: check recent succeeded payments matching this customer email
      const payRes = await this.fetchDodoJson<
        { items?: DodoPaymentRecord[] } | DodoPaymentRecord[]
      >(apiKey, '/payments?status=succeeded&page_size=50');

      if (payRes.ok) {
        const items = Array.isArray(payRes.data)
          ? payRes.data
          : Array.isArray(payRes.data?.items)
            ? payRes.data.items
            : [];

        const matchedPay = items.find((pay) => {
          const email = (pay.customer?.email || pay.customer_email || '').trim().toLowerCase();
          const status = (pay.status || '').toLowerCase();
          return email === targetEmail && status === 'succeeded';
        });

        if (matchedPay) {
          let productId =
            matchedPay.product_id || matchedPay.product_cart?.[0]?.product_id;
          let metadata = matchedPay.metadata;

          if (!productId && matchedPay.subscription_id && /^[A-Za-z0-9_-]{6,120}$/.test(matchedPay.subscription_id)) {
            const subRes = await this.fetchDodoJson<DodoSubscriptionRecord>(
              apiKey,
              `/subscriptions/${encodeURIComponent(matchedPay.subscription_id)}`
            );
            if (subRes.ok) {
              productId = subRes.data.product_id;
              metadata = metadata || subRes.data.metadata;
            }
          }

          const resolved = this.resolveTierAndCycle(productId, metadata);
          return this.activateVerifiedPlan(
            resolved.tier,
            resolved.billingCycle,
            targetEmail,
            'payment.restored',
            licenseManager
          );
        }
      }

      return {
        ok: false,
        error:
          'No active subscription or completed payment was found for that email address.',
      };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? `Could not check completed payments: ${err.message}`
            : 'Could not check completed payments.',
      };
    }
  }

  handleWebhook(
    rawBody: string,
    headers: {
      'webhook-id': string;
      'webhook-timestamp': string;
      'webhook-signature': string;
    },
    licenseManager: LicenseManager
  ): { ok: true; eventType: string; activated: boolean } | { ok: false; status: number; error: string } {
    const webhookSecret = this.getWebhookSecret();
    if (!webhookSecret) {
      return {
        ok: false,
        status: 503,
        error: 'Webhook verification secret is not configured on the server.',
      };
    }

    let event: DodoWebhookEvent;
    try {
      const wh = new Webhook(webhookSecret);
      event = wh.verify(rawBody, headers) as DodoWebhookEvent;
    } catch {
      return {
        ok: false,
        status: 401,
        error: 'Invalid Dodo Payments webhook signature.',
      };
    }

    // Deduplicate webhook IDs to prevent replay within the signature window
    const now = Date.now();
    const webhookId = headers['webhook-id'].trim();
    for (const [id, seenAt] of this.processedWebhookIds.entries()) {
      if (now - seenAt > 15 * 60 * 1000) {
        this.processedWebhookIds.delete(id);
      }
    }
    if (this.processedWebhookIds.has(webhookId)) {
      return { ok: true, eventType: 'duplicate.ignored', activated: false };
    }
    if (this.processedWebhookIds.size >= 2000) {
      const oldestKey = this.processedWebhookIds.keys().next().value;
      if (oldestKey) this.processedWebhookIds.delete(oldestKey);
    }
    this.processedWebhookIds.set(webhookId, now);

    const eventType = typeof event.type === 'string' ? event.type : 'unknown';
    const isFulfillmentEvent =
      eventType === 'subscription.active' ||
      eventType === 'subscription.renewed' ||
      eventType === 'payment.succeeded';

    if (isFulfillmentEvent) {
      const productId = event.data?.product_id || event.data?.product_cart?.[0]?.product_id;
      const resolved = this.resolveTierAndCycle(productId, event.data?.metadata);
      const email =
        typeof event.data?.customer?.email === 'string' ? event.data.customer.email.trim().toLowerCase() : '';

      if (email) {
        const activated = this.activateVerifiedPlan(
          resolved.tier,
          resolved.billingCycle,
          email,
          eventType,
          licenseManager
        );
        if (activated.ok) {
          return { ok: true, eventType, activated: true };
        }
      }
    }

    if (eventType === 'subscription.cancelled' || eventType === 'subscription.expired') {
      const email =
        typeof event.data?.customer?.email === 'string' ? event.data.customer.email.trim().toLowerCase() : '';
      if (email) {
        licenseManager.deactivateForEmail(email);
      }
      return { ok: true, eventType, activated: false };
    }

    return { ok: true, eventType, activated: false };
  }
}
