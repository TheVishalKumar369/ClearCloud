import { Webhook } from 'standardwebhooks';
import { LicenseManager } from './licenseManager.ts';

export type DodoEnvironment = 'test_mode' | 'live_mode';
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
  recentFulfillment: {
    tier: 'pro' | 'team';
    email: string;
    eventType: string;
    fulfilledAt: string;
    keyPreview: string;
  } | null;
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
    customer?: {
      email?: string;
      name?: string;
    };
    metadata?: Record<string, string>;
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

function pickEnv(...keys: string[]): string {
  for (const key of keys) {
    const val = (process.env[key] || '').trim();
    if (val) return val;
  }
  return '';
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

export class DodoPaymentsService {
  private recentFulfillment: DodoBillingStatus['recentFulfillment'] = null;
  private readonly pendingSessions = new Map<string, PendingCheckoutRecord>();

  private getEnvironment(): DodoEnvironment {
    const raw = (process.env.DODO_PAYMENTS_ENVIRONMENT || process.env.DODO_ENVIRONMENT || '')
      .trim()
      .toLowerCase();
    return raw === 'live_mode' || raw === 'live' ? 'live_mode' : 'test_mode';
  }

  private getApiKey(): string {
    if (this.getEnvironment() === 'live_mode') {
      return pickEnv(
        'DODO_PAYMENTS_LIVE_API_KEY',
        'DODO_PAYMENTS_API_KEY_LIVE',
        'DODO_LIVE_API_KEY',
        'DODO_PAYMENTS_API_KEY'
      );
    }
    return pickEnv(
      'DODO_PAYMENTS_TEST_API_KEY',
      'DODO_PAYMENTS_API_KEY_TEST',
      'DODO_TEST_API_KEY',
      'DODO_PAYMENTS_API_KEY'
    );
  }

  private getWebhookSecret(): string {
    if (this.getEnvironment() === 'live_mode') {
      return pickEnv(
        'DODO_PAYMENTS_LIVE_WEBHOOK_KEY',
        'DODO_PAYMENTS_WEBHOOK_KEY_LIVE',
        'DODO_LIVE_WEBHOOK_KEY',
        'DODO_PAYMENTS_WEBHOOK_KEY'
      );
    }
    return pickEnv(
      'DODO_PAYMENTS_TEST_WEBHOOK_KEY',
      'DODO_PAYMENTS_WEBHOOK_KEY_TEST',
      'DODO_TEST_WEBHOOK_KEY',
      'DODO_PAYMENTS_WEBHOOK_KEY'
    );
  }

  private getProductIds() {
    const isLive = this.getEnvironment() === 'live_mode';
    const resolvePlan = (plan: 'PRO_MONTHLY' | 'PRO_YEARLY' | 'TEAM_MONTHLY' | 'TEAM_YEARLY') =>
      isLive
        ? pickEnv(`DODO_LIVE_PRODUCT_${plan}`, `DODO_PRODUCT_${plan}_LIVE`, `DODO_PRODUCT_${plan}`)
        : pickEnv(`DODO_TEST_PRODUCT_${plan}`, `DODO_PRODUCT_${plan}_TEST`, `DODO_PRODUCT_${plan}`);

    return {
      proMonthly: resolvePlan('PRO_MONTHLY'),
      proYearly: resolvePlan('PRO_YEARLY'),
      teamMonthly: resolvePlan('TEAM_MONTHLY'),
      teamYearly: resolvePlan('TEAM_YEARLY'),
    };
  }

  private getBaseUrl(): string {
    return this.getEnvironment() === 'live_mode'
      ? 'https://live.dodopayments.com'
      : 'https://test.dodopayments.com';
  }

  private resolveProductId(tier: 'pro' | 'team', cycle: BillingCycle): string {
    const products = this.getProductIds();
    if (tier === 'pro') {
      return cycle === 'yearly' ? products.proYearly : products.proMonthly;
    }
    return cycle === 'yearly' ? products.teamYearly : products.teamMonthly;
  }

  private resolveTierFromProductId(
    productId?: string | null
  ): { tier: 'pro' | 'team'; billingCycle: BillingCycle } | null {
    if (!productId) return null;
    const clean = productId.trim();
    const products = this.getProductIds();
    if (clean && clean === products.proMonthly) return { tier: 'pro', billingCycle: 'monthly' };
    if (clean && clean === products.proYearly) return { tier: 'pro', billingCycle: 'yearly' };
    if (clean && clean === products.teamMonthly) return { tier: 'team', billingCycle: 'monthly' };
    if (clean && clean === products.teamYearly) return { tier: 'team', billingCycle: 'yearly' };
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

  private activateVerifiedPlan(
    tier: 'pro' | 'team',
    billingCycle: BillingCycle,
    email: string,
    eventType: string,
    licenseManager: LicenseManager
  ): { ok: true; tier: 'pro' | 'team'; email: string; activated: boolean } | { ok: false; error: string } {
    const cleanEmail = email.trim() || 'customer@clearcloud.dev';
    const durationDays = billingCycle === 'yearly' ? 370 : 35;
    const issued = licenseManager.issueAndActivateCommercialLicense(
      tier,
      cleanEmail,
      durationDays,
      'dodo'
    );
    if (issued.ok) {
      this.recentFulfillment = {
        tier,
        email: cleanEmail,
        eventType,
        fulfilledAt: new Date().toISOString(),
        keyPreview: issued.status.keyPreview ?? 'CC1...',
      };
      return { ok: true, tier, email: cleanEmail, activated: true };
    }
    return { ok: false, error: issued.error || 'Could not activate commercial license.' };
  }

  getStatus(): DodoBillingStatus {
    const products = this.getProductIds();
    return {
      provider: 'dodo_payments',
      configured: this.getApiKey().length > 0,
      webhookConfigured: this.getWebhookSecret().length > 0,
      environment: this.getEnvironment(),
      availableProducts: {
        proMonthly: products.proMonthly.length > 0,
        proYearly: products.proYearly.length > 0,
        teamMonthly: products.teamMonthly.length > 0,
        teamYearly: products.teamYearly.length > 0,
      },
      recentFulfillment: this.recentFulfillment,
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

    const productId = this.resolveProductId(req.tier, req.billingCycle);
    if (!productId) {
      return {
        ok: false,
        missingConfig: true,
        error:
          'This plan billing option is currently unavailable for online checkout. Please try another billing cycle or contact support.',
      };
    }

    try {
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

      if (!response.ok || !data.checkout_url || !data.session_id || !isAllowedDodoUrl(data.checkout_url)) {
        return {
          ok: false,
          error:
            data.message ||
            data.error ||
            `Dodo Payments checkout failed (HTTP ${response.status}).`,
        };
      }

      this.prunePendingSessions();
      this.pendingSessions.set(data.session_id, {
        tier: req.tier,
        billingCycle: req.billingCycle,
        customerEmail: req.customerEmail,
        createdAt: Date.now(),
      });

      return {
        ok: true,
        checkoutUrl: data.checkout_url,
        sessionId: data.session_id,
        environment: this.getEnvironment(),
      };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? `Unable to reach Dodo Payments API: ${err.message}`
            : 'Unable to reach Dodo Payments API.',
      };
    }
  }

  async verifyCheckout(
    input: { sessionId?: string; paymentId?: string; subscriptionId?: string },
    licenseManager: LicenseManager
  ): Promise<
    | { ok: true; tier: 'pro' | 'team'; email: string; activated: boolean }
    | { ok: false; pending?: boolean; error: string }
  > {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      return { ok: false, error: 'Dodo Payments is not configured on this server.' };
    }

    const idPattern = /^[A-Za-z0-9_-]{6,120}$/;
    const subscriptionId = input.subscriptionId?.trim() || '';
    const paymentId = input.paymentId?.trim() || '';
    const sessionId = input.sessionId?.trim() || '';

    try {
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
              'customer@clearcloud.dev';
            if (sessionId) this.pendingSessions.delete(sessionId);
            return this.activateVerifiedPlan(
              resolved.tier,
              resolved.billingCycle,
              email,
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
            const resolved = this.resolveTierAndCycle(productId, metadata, pending);
            if (sessionId) this.pendingSessions.delete(sessionId);
            return this.activateVerifiedPlan(
              resolved.tier,
              resolved.billingCycle,
              email || pending?.customerEmail || 'customer@clearcloud.dev',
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

        // Payment succeeded! Enrich with payment details if available, plus server pending record.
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
        const resolved = this.resolveTierAndCycle(productId, metadata, pending);
        this.pendingSessions.delete(sessionId);
        return this.activateVerifiedPlan(
          resolved.tier,
          resolved.billingCycle,
          email || pending?.customerEmail || 'customer@clearcloud.dev',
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
          'No active subscription or completed payment was found for that email in the current payment mode.',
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

    let event: DodoWebhookEvent & { data?: { product_id?: string; product_cart?: Array<{ product_id?: string }> } };
    try {
      const wh = new Webhook(webhookSecret);
      event = wh.verify(rawBody, headers) as DodoWebhookEvent & {
        data?: { product_id?: string; product_cart?: Array<{ product_id?: string }> };
      };
    } catch {
      return {
        ok: false,
        status: 401,
        error: 'Invalid Dodo Payments webhook signature.',
      };
    }

    const eventType = typeof event.type === 'string' ? event.type : 'unknown';
    const isFulfillmentEvent =
      eventType === 'subscription.active' ||
      eventType === 'subscription.renewed' ||
      eventType === 'payment.succeeded';

    if (isFulfillmentEvent) {
      const productId = event.data?.product_id || event.data?.product_cart?.[0]?.product_id;
      const resolved = this.resolveTierAndCycle(productId, event.data?.metadata);
      const email =
        (typeof event.data?.customer?.email === 'string' && event.data.customer.email.trim()) ||
        'customer@clearcloud.dev';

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

    if (eventType === 'subscription.cancelled' || eventType === 'subscription.expired') {
      licenseManager.deactivate();
      return { ok: true, eventType, activated: false };
    }

    return { ok: true, eventType, activated: false };
  }
}
