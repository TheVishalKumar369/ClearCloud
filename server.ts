import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { AssumedAwsContext, AwsBridge } from './server/awsBridge.ts';
import {
  buildCloudFormationBundle,
  isValidAccessMode,
  isValidExternalId,
  isValidIamRoleArn,
  verifyAwsCrossAccountRole,
} from './server/awsOnboarding.ts';
import { DodoPaymentsService } from './server/dodoPayments.ts';
import { verifyFirebaseIdToken } from './server/firebaseAuth.ts';
import { LicenseManager } from './server/licenseManager.ts';
import {
  buildGuestPracticeCostOverview,
  buildTemplateHtml,
  guessContentType,
  isValidBucketOrSlug,
  isValidRegion,
  isValidTenantId,
  normalizeSlug,
  sanitizeObjectKey,
  validateSafeHttpsUrl,
  WorkspaceStoreManager,
} from './server/workspaceStore.ts';
import type { AwsRegion, ComputeTier, ContainerService, OverviewData, ServiceEnvVar } from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral in-memory HMAC key for local presigned download links
const SHARE_LINK_SECRET = crypto.randomBytes(32);

const storeManager = new WorkspaceStoreManager();
const aws = new AwsBridge();
const licenseManager = new LicenseManager();
const dodoPayments = new DodoPaymentsService();

function signLocalShareToken(uid: string, bucket: string, key: string, expiresAtMs: number): string {
  const payload = Buffer.from(JSON.stringify({ uid, bucket, key, exp: expiresAtMs })).toString('base64url');
  const sig = crypto.createHmac('sha256', SHARE_LINK_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyLocalShareToken(token: string): { uid: string; bucket: string; key: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SHARE_LINK_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid: string;
      bucket: string;
      key: string;
      exp: number;
    };
    if (Date.now() > decoded.exp) return null;
    if (!isValidTenantId(decoded.uid)) return null;
    if (!isValidBucketOrSlug(decoded.bucket)) return null;
    const safeKey = sanitizeObjectKey(decoded.key);
    if (!safeKey) return null;
    return { uid: decoded.uid, bucket: decoded.bucket, key: safeKey };
  } catch {
    return null;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const SAFE_HOST_PATTERN = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/;

  const resolvePublicBaseUrl = (req: express.Request): string => {
    const configuredAppUrl = (process.env.APP_URL || '').trim();
    if (
      configuredAppUrl &&
      configuredAppUrl.startsWith('https://') &&
      configuredAppUrl !== 'MY_APP_URL'
    ) {
      return configuredAppUrl.replace(/\/+$/, '');
    }
    const rawHost = (req.get('host') || '').trim();
    const safeHost = SAFE_HOST_PATTERN.test(rawHost) ? rawHost : `localhost:${PORT}`;
    const safeProto = req.protocol === 'https' ? 'https' : 'http';
    return `${safeProto}://${safeHost}`;
  };

  const requireAuth = async (
    req: express.Request,
    res: express.Response
  ): Promise<{ uid: string; email: string; name?: string } | null> => {
    const authResult = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return null;
    }
    return authResult.user;
  };

  const getVerifiedUser = async (
    req: express.Request
  ): Promise<{ uid: string; email: string; name?: string } | null> => {
    if (!req.headers.authorization) return null;
    const authResult = await verifyFirebaseIdToken(req.headers.authorization);
    return authResult.ok ? authResult.user : null;
  };

  /**
   * Resolves a verified per-user cross-account AWS STS context from request headers.
   * Returns null unless the caller has a verified Firebase token AND provided a valid
   * IAM Role ARN + External ID. Never falls back to the host server's own AWS account.
   */
  const resolveUserAwsContext = (
    req: express.Request,
    user: { uid: string; email: string; name?: string } | null,
    fallbackRegion: AwsRegion
  ): AssumedAwsContext | null => {
    if (!user) return null;
    const rawRoleArn =
      typeof req.headers['x-aws-role-arn'] === 'string'
        ? req.headers['x-aws-role-arn'].trim()
        : '';
    const rawExternalId =
      typeof req.headers['x-aws-external-id'] === 'string'
        ? req.headers['x-aws-external-id'].trim()
        : '';
    const rawRegion =
      typeof req.headers['x-aws-region'] === 'string'
        ? req.headers['x-aws-region'].trim()
        : '';

    if (!isValidIamRoleArn(rawRoleArn) || !isValidExternalId(rawExternalId)) {
      return null;
    }

    return {
      uid: user.uid,
      roleArn: rawRoleArn,
      externalId: rawExternalId,
      region: isValidRegion(rawRegion) ? rawRegion : fallbackRegion,
    };
  };

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Vary', 'Authorization');
    }
    next();
  });

  // Dodo Payments Standard Webhooks MUST receive raw unparsed JSON bytes before express.json()
  app.post(
    '/api/billing/dodo/webhook',
    express.raw({ type: 'application/json', limit: '1mb' }),
    (req, res) => {
      const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf-8') : '';
      const webhookId = typeof req.headers['webhook-id'] === 'string' ? req.headers['webhook-id'] : '';
      const webhookTimestamp =
        typeof req.headers['webhook-timestamp'] === 'string' ? req.headers['webhook-timestamp'] : '';
      const webhookSignature =
        typeof req.headers['webhook-signature'] === 'string' ? req.headers['webhook-signature'] : '';

      if (!rawBody || !webhookId || !webhookTimestamp || !webhookSignature) {
        res.status(400).json({ error: 'Missing required Dodo Standard Webhooks headers or payload.' });
        return;
      }

      const result = dodoPayments.handleWebhook(
        rawBody,
        {
          'webhook-id': webhookId,
          'webhook-timestamp': webhookTimestamp,
          'webhook-signature': webhookSignature,
        },
        licenseManager
      );

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json({ received: true, eventType: result.eventType, activated: result.activated });
    }
  );

  app.use(express.json({ limit: '8mb' }));

  // ---- Workspace & AWS Status ----
  app.get('/api/status', async (req, res) => {
    const user = await getVerifiedUser(req);
    const defaultRegion = user
      ? storeManager.getForUser(user.uid).getState().defaultRegion
      : 'us-east-1';
    const awsCtx = resolveUserAwsContext(req, user, defaultRegion);
    const status = await aws.getStatus(defaultRegion, awsCtx);
    res.json(status);
  });

  app.patch('/api/region', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const region = req.body?.region;
    if (!isValidRegion(region)) {
      res.status(400).json({ error: 'Invalid AWS region.' });
      return;
    }
    storeManager.getForUser(user.uid).setDefaultRegion(region);
    res.json({ region });
  });

  // ---- Fair-Code Commercial License Verification (Strictly Per-Account) ----
  app.get('/api/license/status', async (req, res) => {
    const user = await getVerifiedUser(req);
    res.json(licenseManager.getStatusForEmail(user?.email ?? null));
  });

  app.post('/api/license/activate', async (req, res) => {
    const authResult = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }
    const rawKey = typeof req.body?.licenseKey === 'string' ? req.body.licenseKey : '';
    const result = licenseManager.activateKeyForEmail(rawKey, authResult.user.email);
    if (!result.ok) {
      res.status(400).json({ error: result.error, status: result.status });
      return;
    }
    res.json({ status: result.status });
  });

  // ---- Dodo Payments Billing (Strictly Per-Account) ----
  app.get('/api/billing/status', async (req, res) => {
    const user = await getVerifiedUser(req);
    const dodo = dodoPayments.getStatus();
    const checkoutAvailable =
      dodo.configured &&
      (dodo.availableProducts.proMonthly ||
        dodo.availableProducts.proYearly ||
        dodo.availableProducts.teamMonthly ||
        dodo.availableProducts.teamYearly);

    res.json({
      provider: 'dodo_payments',
      checkoutAvailable,
      availableProducts: dodo.availableProducts,
      license: licenseManager.getStatusForEmail(user?.email ?? null),
    });
  });

  app.post('/api/billing/checkout', async (req, res) => {
    const authResult = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }

    const tier = req.body?.tier === 'team' ? 'team' : 'pro';
    const billingCycle = req.body?.billingCycle === 'monthly' ? 'monthly' : 'yearly';
    const customerEmail = authResult.user.email;
    const customerName =
      authResult.user.name ||
      (typeof req.body?.customerName === 'string'
        ? req.body.customerName.trim().slice(0, 120)
        : undefined);

    const safeBaseUrl = resolvePublicBaseUrl(req);
    const returnUrl = `${safeBaseUrl}/?billing=success&provider=dodo&tier=${tier}`;
    const session = await dodoPayments.createCheckoutSession({
      tier,
      billingCycle,
      customerEmail,
      customerName,
      returnUrl,
    });
    if (!session.ok) {
      res.status(session.missingConfig ? 503 : 400).json({
        error: session.error,
        checkoutUnavailable: Boolean(session.missingConfig),
      });
      return;
    }
    res.json({
      checkoutUrl: session.checkoutUrl,
      sessionId: session.sessionId,
    });
  });

  app.post('/api/billing/verify-session', async (req, res) => {
    const authResult = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({ verified: false, error: authResult.error });
      return;
    }

    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const paymentId = typeof req.body?.paymentId === 'string' ? req.body.paymentId.trim() : '';
    const subscriptionId =
      typeof req.body?.subscriptionId === 'string' ? req.body.subscriptionId.trim() : '';

    if (!sessionId && !paymentId && !subscriptionId) {
      res.status(400).json({ error: 'Missing checkout session, payment, or subscription ID to verify.' });
      return;
    }

    const verified = await dodoPayments.verifyCheckout(
      { sessionId, paymentId, subscriptionId, expectedEmail: authResult.user.email },
      licenseManager
    );
    if (!verified.ok) {
      res.status(verified.pending ? 202 : 400).json({
        verified: false,
        pending: Boolean(verified.pending),
        error: verified.error,
        license: licenseManager.getStatusForEmail(authResult.user.email),
      });
      return;
    }

    res.json({
      verified: true,
      tier: verified.tier,
      email: verified.email,
      license: licenseManager.getStatusForEmail(authResult.user.email),
    });
  });

  app.post('/api/billing/restore', async (req, res) => {
    const authResult = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({ verified: false, error: authResult.error });
      return;
    }

    const restored = await dodoPayments.restorePurchaseByEmail(authResult.user.email, licenseManager);
    if (!restored.ok) {
      res.status(404).json({
        verified: false,
        error: restored.error,
        license: licenseManager.getStatusForEmail(authResult.user.email),
      });
      return;
    }

    res.json({
      verified: true,
      tier: restored.tier,
      email: restored.email,
      license: licenseManager.getStatusForEmail(authResult.user.email),
    });
  });

  // Backwards-compatible Dodo status & checkout routes
  app.get('/api/billing/dodo/status', (_req, res) => {
    const dodo = dodoPayments.getStatus();
    res.json({
      provider: 'dodo_payments',
      configured: dodo.configured,
      availableProducts: dodo.availableProducts,
    });
  });

  app.post('/api/billing/dodo/checkout', async (req, res) => {
    const authResult = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }

    const tier = req.body?.tier === 'team' ? 'team' : 'pro';
    const billingCycle = req.body?.billingCycle === 'monthly' ? 'monthly' : 'yearly';
    const customerEmail = authResult.user.email;
    const customerName =
      authResult.user.name ||
      (typeof req.body?.customerName === 'string'
        ? req.body.customerName.trim().slice(0, 120)
        : undefined);

    const safeBaseUrl = resolvePublicBaseUrl(req);
    const returnUrl = `${safeBaseUrl}/?billing=success&provider=dodo&tier=${tier}`;

    const session = await dodoPayments.createCheckoutSession({
      tier,
      billingCycle,
      customerEmail,
      customerName,
      returnUrl,
    });

    if (!session.ok) {
      res.status(session.missingConfig ? 503 : 400).json({
        error: session.error,
        missingConfig: Boolean(session.missingConfig),
      });
      return;
    }

    res.json({
      checkoutUrl: session.checkoutUrl,
      sessionId: session.sessionId,
      environment: session.environment,
    });
  });

  // ---- 1-Click AWS CloudFormation Cross-Account IAM Role Onboarding ----
  app.get('/api/aws/cloudformation/template', (req, res) => {
    const region = isValidRegion(req.query.region) ? req.query.region : 'us-east-1';
    const providedExtId =
      typeof req.query.externalId === 'string' ? req.query.externalId : undefined;
    const accessMode = isValidAccessMode(req.query.mode) ? req.query.mode : 'read-only';
    const bundle = buildCloudFormationBundle(region, providedExtId, accessMode);
    res.json(bundle);
  });

  app.post('/api/aws/cloudformation/verify-role', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;

    const acceptedLegalTerms = req.body?.acceptedLegalTerms === true;
    if (!acceptedLegalTerms) {
      res.status(400).json({
        error:
          'You must read and accept the MyClearCloud Privacy Policy and Terms of Service before connecting an AWS account.',
      });
      return;
    }

    const roleArn = typeof req.body?.roleArn === 'string' ? req.body.roleArn.trim() : '';
    const externalId = typeof req.body?.externalId === 'string' ? req.body.externalId.trim() : '';
    const region = isValidRegion(req.body?.region)
      ? req.body.region
      : storeManager.getForUser(user.uid).getState().defaultRegion;

    if (!isValidIamRoleArn(roleArn)) {
      res.status(400).json({
        error:
          'Invalid IAM Role ARN. Expected format: arn:aws:iam::123456789012:role/MyClearCloudReadOnlyRole',
      });
      return;
    }
    if (!isValidExternalId(externalId)) {
      res.status(400).json({
        error: 'External ID must be 12–64 alphanumeric, underscore, or hyphen characters.',
      });
      return;
    }

    const result = await verifyAwsCrossAccountRole(roleArn, externalId, region);
    if (!result.verified) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  // ---- Docker App Box (Live AWS Deploy & Safe Public GitHub Stack Detection) ----
  app.post('/api/containers/inspect-github', async (req, res) => {
    const authResult = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({
        error: 'Please sign in with Google to auto-detect a GitHub project.',
      });
      return;
    }

    const rawUrl = typeof req.body?.githubUrl === 'string' ? req.body.githubUrl.trim() : '';
    const withProto = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    let owner = '';
    let repo = '';
    try {
      const parsed = new URL(withProto);
      const host = parsed.hostname.toLowerCase();
      if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || (host !== 'github.com' && host !== 'www.github.com')) {
        res.status(400).json({ error: 'Please paste a public github.com repository link.' });
        return;
      }
      const parts = parsed.pathname.replace(/\.git$/i, '').split('/').filter(Boolean);
      if (parts.length < 2) {
        res.status(400).json({ error: 'Please include both the owner and repository name (github.com/owner/repo).' });
        return;
      }
      [owner, repo] = parts;
      if (!/^[a-zA-Z0-9_.-]{1,100}$/.test(owner) || !/^[a-zA-Z0-9_.-]{1,100}$/.test(repo)) {
        res.status(400).json({ error: 'Invalid GitHub repository link.' });
        return;
      }
    } catch {
      res.status(400).json({ error: 'Invalid GitHub repository URL.' });
      return;
    }

    const safeOwner = encodeURIComponent(owner);
    const safeRepo = encodeURIComponent(repo);
    const ghHeaders = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'MyClearCloud-AppBox/1.0',
    };

    try {
      const [repoRes, contentsRes] = await Promise.all([
        fetch(`https://api.github.com/repos/${safeOwner}/${safeRepo}`, {
          headers: ghHeaders,
          signal: AbortSignal.timeout(5000),
        }),
        fetch(`https://api.github.com/repos/${safeOwner}/${safeRepo}/contents`, {
          headers: ghHeaders,
          signal: AbortSignal.timeout(5000),
        }),
      ]);

      if (!repoRes.ok) {
        res.status(404).json({
          error: 'Could not read this GitHub repo. Make sure it is public, or pick your app type manually.',
        });
        return;
      }

      const repoMeta = (await repoRes.json()) as {
        name?: string;
        description?: string | null;
        language?: string | null;
        default_branch?: string;
      };
      const files = contentsRes.ok
        ? ((await contentsRes.json()) as { name?: string }[])
        : [];
      const names = new Set(
        Array.isArray(files) ? files.map((f) => (f.name || '').toLowerCase()) : []
      );

      let runtime: 'node' | 'python' | 'static' | 'custom-dockerfile' = 'node';
      let port = 3000;
      let detectedStack = 'JavaScript / Web App';

      if (names.has('dockerfile')) {
        runtime = 'custom-dockerfile';
        port = 8080;
        detectedStack = 'Includes its own App Box setup (Dockerfile)';
      } else if (names.has('requirements.txt') || names.has('pyproject.toml') || (repoMeta.language || '').toLowerCase() === 'python') {
        runtime = 'python';
        port = 8000;
        detectedStack = 'Python / AI App';
      } else if (names.has('package.json')) {
        runtime = 'node';
        port = 3000;
        detectedStack = names.has('next.config.js') || names.has('next.config.mjs') || names.has('next.config.ts')
          ? 'Next.js Web App'
          : names.has('vite.config.ts') || names.has('vite.config.js')
            ? 'React / Vite Web App'
            : 'Node.js Web App';
      } else if (names.has('index.html')) {
        runtime = 'static';
        port = 80;
        detectedStack = 'Simple Static Website';
      }

      res.json({
        ok: true,
        normalizedUrl: `https://github.com/${owner}/${repo}`,
        suggestedName: normalizeSlug(repoMeta.name || repo),
        runtime,
        port,
        detectedStack,
        description: typeof repoMeta.description === 'string' ? repoMeta.description.slice(0, 140) : '',
      });
    } catch {
      res.status(502).json({
        error: 'GitHub took too long to respond. You can still save the link and pick your app type manually.',
      });
    }
  });

  app.post('/api/containers/deploy', async (req, res) => {
    const authResult = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }

    const rawName = typeof req.body?.name === 'string' ? req.body.name : '';
    const slug = normalizeSlug(rawName);
    if (!isValidBucketOrSlug(slug)) {
      res.status(400).json({ error: 'App Box name must be 3–60 letters, numbers, or hyphens.' });
      return;
    }
    const userStore = storeManager.getForUser(authResult.user.uid);
    const region = isValidRegion(req.body?.region) ? req.body.region : userStore.getState().defaultRegion;
    const rawPort = Number(req.body?.port || 3000);
    const port =
      Number.isInteger(rawPort) && (rawPort === 80 || rawPort === 443 || (rawPort >= 1024 && rawPort <= 65535))
        ? rawPort
        : 3000;
    const sizeTier: 'starter' | 'growth' | 'scale' =
      req.body?.sizeTier === 'scale' || req.body?.sizeTier === 'growth' ? req.body.sizeTier : 'starter';
    const exposePublicUrl = req.body?.exposePublicUrl !== false;

    const envVars: Record<string, string> = {};
    if (Array.isArray(req.body?.envVars)) {
      for (const item of req.body.envVars.slice(0, 25)) {
        if (
          item &&
          typeof item.key === 'string' &&
          /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(item.key.trim()) &&
          typeof item.value === 'string'
        ) {
          envVars[item.key.trim()] = item.value.slice(0, 300);
        }
      }
    }

    const awsCtx = resolveUserAwsContext(req, authResult.user, region);
    const result = await aws.deployAppBoxToAws(
      {
        slug,
        region,
        port,
        sizeTier,
        exposePublicUrl,
        envVars,
      },
      awsCtx
    );
    res.json(result);
  });

  app.post('/api/containers/power', async (req, res) => {
    const authResult = await verifyFirebaseIdToken(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }
    const action = req.body?.action === 'pause' ? 'pause' : req.body?.action === 'resume' ? 'resume' : null;
    const serviceArn = typeof req.body?.serviceArn === 'string' ? req.body.serviceArn.trim() : '';
    const region = isValidRegion(req.body?.region)
      ? req.body.region
      : storeManager.getForUser(authResult.user.uid).getState().defaultRegion;
    if (!action || !serviceArn) {
      res.status(400).json({ error: 'Missing App Box power action or AWS service reference.' });
      return;
    }
    const awsCtx = resolveUserAwsContext(req, authResult.user, region);
    const result = await aws.toggleAppBoxPowerOnAws(action, serviceArn, region, awsCtx);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  // ---- Overview (Strictly Per-Account) ----
  app.get('/api/overview', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const userStore = storeManager.getForUser(user.uid);
    const state = userStore.getState();
    const awsCtx = resolveUserAwsContext(req, user, state.defaultRegion);
    const status = await aws.getStatus(state.defaultRegion, awsCtx);
    const liveBuckets = status.mode === 'aws-live' ? await aws.listS3Buckets(awsCtx) : null;
    const buckets = liveBuckets ?? userStore.listLocalBuckets();
    const costs = userStore.computeLocalCostOverview();

    const idleActive = state.idleResources.filter((r) => r.status === 'idle');
    const idleSavingsUsd = Number(
      idleActive.reduce((sum, r) => sum + r.monthlySavingsUsd, 0).toFixed(2)
    );

    const recentDeployments = [
      ...state.sites.map((s) => ({
        id: s.id,
        kind: 'static' as const,
        name: s.name,
        stack: 'S3 + CloudFront',
        region: s.region,
        status: s.status,
        url: `/preview/${s.slug}/`,
        updatedAt: s.updatedAt,
      })),
      ...state.services.map((svc) => ({
        id: svc.id,
        kind: 'service' as const,
        name: svc.name,
        stack: `App Runner · ${svc.runtime}`,
        region: svc.region,
        status: svc.status,
        url: svc.endpointUrl,
        updatedAt: svc.updatedAt,
      })),
    ].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    const payload: OverviewData = {
      status,
      summary: {
        totalSites: state.sites.length,
        liveSites: state.sites.filter((s) => s.status === 'live').length,
        totalServices: state.services.length,
        runningServices: state.services.filter((s) => s.status === 'running').length,
        totalBuckets: buckets.length,
        totalStorageBytes: buckets.reduce((sum, b) => sum + b.totalSizeBytes, 0),
        mtdSpendUsd: costs.mtdSpendUsd,
        forecastedSpendUsd: costs.forecastedSpendUsd,
        budgetCapUsd: costs.budgetCapUsd,
        idleSavingsUsd,
        idleCount: idleActive.length,
      },
      recentDeployments: recentDeployments.slice(0, 8),
      activities: state.activities.slice(0, 12),
      idleResources: state.idleResources,
    };

    res.json(payload);
  });

  // ---- Static Sites (Strictly Per-Account) ----
  app.get('/api/sites', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    res.json({ sites: storeManager.getForUser(user.uid).getState().sites });
  });

  app.post('/api/sites', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const userStore = storeManager.getForUser(user.uid);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 64) {
      res.status(400).json({ error: 'Site name is required (max 64 characters).' });
      return;
    }

    const rawSlug = typeof req.body?.slug === 'string' && req.body.slug.trim() ? req.body.slug : name;
    const slug = normalizeSlug(rawSlug);
    if (!isValidBucketOrSlug(slug)) {
      res.status(400).json({ error: 'Site slug must be 3–60 lowercase letters, numbers, or hyphens.' });
      return;
    }

    const existing = userStore.getState().sites.find((s) => s.slug === slug);
    if (existing) {
      res.status(409).json({ error: `A site with slug "${slug}" already exists.` });
      return;
    }

    const region = isValidRegion(req.body?.region) ? req.body.region : userStore.getState().defaultRegion;
    const sourceType =
      req.body?.sourceType === 'upload' || req.body?.sourceType === 'git'
        ? req.body.sourceType
        : 'template';

    const customDomain = typeof req.body?.customDomain === 'string' ? req.body.customDomain.trim().slice(0, 120) : '';
    const autoHttps = req.body?.autoHttps !== false;

    let repoUrl: string | undefined;
    let sourceLabel = 'SaaS Product Landing';
    let files: { path: string; contentBase64: string }[] = [];

    if (sourceType === 'git') {
      const candidateUrl = typeof req.body?.repoUrl === 'string' ? req.body.repoUrl.trim() : '';
      if (!validateSafeHttpsUrl(candidateUrl)) {
        res.status(400).json({ error: 'Please provide a valid public https:// Git repository URL.' });
        return;
      }
      repoUrl = candidateUrl;
      sourceLabel = candidateUrl.replace(/^https:\/\//, '');
      const html = buildTemplateHtml('saas-landing', name, slug);
      files = [{ path: 'index.html', contentBase64: Buffer.from(html, 'utf-8').toString('base64') }];
    } else if (sourceType === 'upload') {
      const incoming = Array.isArray(req.body?.files) ? req.body.files : [];
      if (incoming.length === 0 || incoming.length > 25) {
        res.status(400).json({ error: 'Upload between 1 and 25 static files.' });
        return;
      }
      files = incoming
        .filter(
          (f: unknown): f is { path: string; contentBase64: string } =>
            typeof f === 'object' &&
            f !== null &&
            typeof (f as { path?: unknown }).path === 'string' &&
            typeof (f as { contentBase64?: unknown }).contentBase64 === 'string'
        )
        .slice(0, 25);
      sourceLabel = `${files.length} uploaded file${files.length === 1 ? '' : 's'}`;
    } else {
      const templateId: 'saas-landing' | 'docs-portal' | 'portfolio' =
        req.body?.templateId === 'docs-portal' || req.body?.templateId === 'portfolio'
          ? req.body.templateId
          : 'saas-landing';
      const labels = {
        'saas-landing': 'SaaS Product Landing',
        'docs-portal': 'Developer Documentation',
        portfolio: 'Personal Portfolio',
      };
      sourceLabel = labels[templateId];
      const html = buildTemplateHtml(templateId, name, slug);
      files = [{ path: 'index.html', contentBase64: Buffer.from(html, 'utf-8').toString('base64') }];
    }

    try {
      const site = userStore.createSite({
        name,
        slug,
        region,
        sourceType,
        sourceLabel,
        repoUrl,
        customDomain,
        autoHttps,
        files,
      });
      res.status(201).json({ site });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to deploy site.' });
    }
  });

  app.post('/api/sites/:id/redeploy', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 140) : '';
    const files = Array.isArray(req.body?.files) ? req.body.files : undefined;
    const site = storeManager.getForUser(user.uid).redeploySite(req.params.id, note, files);
    if (!site) {
      res.status(404).json({ error: 'Static site not found.' });
      return;
    }
    res.json({ site });
  });

  app.post('/api/sites/:id/rollback', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const version = Number(req.body?.version);
    if (!Number.isInteger(version) || version < 1) {
      res.status(400).json({ error: 'Valid revision version is required.' });
      return;
    }
    const site = storeManager.getForUser(user.uid).rollbackSite(req.params.id, version);
    if (!site) {
      res.status(404).json({ error: 'Site or revision not found.' });
      return;
    }
    res.json({ site });
  });

  app.post('/api/sites/:id/purge-cache', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const site = storeManager.getForUser(user.uid).purgeSiteCache(req.params.id);
    if (!site) {
      res.status(404).json({ error: 'Static site not found.' });
      return;
    }
    res.json({ site });
  });

  app.delete('/api/sites/:id', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const ok = storeManager.getForUser(user.uid).deleteSite(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Static site not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // Sandboxed live preview of deployed static sites (Owner-Isolated)
  app.get('/preview/:slug', (req, res) => {
    res.redirect(302, `/preview/${encodeURIComponent(req.params.slug)}/`);
  });

  app.get('/preview/:slug/*', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const slug = req.params.slug;
    const relPath = (req.params as Record<string, string>)[0] || 'index.html';
    const filePath = storeManager.getForUser(user.uid).getSiteFilePath(slug, relPath);
    if (!filePath) {
      res.status(404).type('text/plain').send('Site preview not found.');
      return;
    }
    // Isolate untrusted uploaded site preview from the control-plane origin
    res.setHeader('Content-Security-Policy', 'sandbox allow-scripts; default-src \'self\' \'unsafe-inline\' data:;');
    res.setHeader('Content-Type', guessContentType(filePath));
    res.sendFile(filePath);
  });

  // ---- APIs & Containers (Strictly Per-Account) ----
  app.get('/api/services', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    res.json({ services: storeManager.getForUser(user.uid).getState().services });
  });

  app.post('/api/services', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const userStore = storeManager.getForUser(user.uid);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 64) {
      res.status(400).json({ error: 'Service name is required (max 64 characters).' });
      return;
    }

    const slug = normalizeSlug(name);
    if (!isValidBucketOrSlug(slug)) {
      res.status(400).json({ error: 'Service name must produce a valid slug (3+ letters/numbers).' });
      return;
    }

    if (userStore.getState().services.some((s) => s.slug === slug)) {
      res.status(409).json({ error: `A service named "${name}" already exists.` });
      return;
    }

    const sourceType = req.body?.sourceType === 'image' ? 'image' : 'git';
    const sourceUri = typeof req.body?.sourceUri === 'string' ? req.body.sourceUri.trim() : '';
    if (!sourceUri || sourceUri.length > 240) {
      res.status(400).json({ error: 'Container image or Git repository URL is required.' });
      return;
    }
    if (sourceType === 'git' && !validateSafeHttpsUrl(sourceUri)) {
      res.status(400).json({ error: 'Git source must be a valid public https:// repository URL.' });
      return;
    }

    const allowedRuntimes: ContainerService['runtime'][] = [
      'Node.js 22',
      'Python 3.12',
      'Go 1.23',
      'Docker',
    ];
    const runtime: ContainerService['runtime'] = allowedRuntimes.includes(req.body?.runtime)
      ? req.body.runtime
      : 'Node.js 22';

    const port = Number(req.body?.port || 8080);
    if (!Number.isInteger(port) || port < 80 || port > 65535) {
      res.status(400).json({ error: 'Port must be an integer between 80 and 65535.' });
      return;
    }

    const region = isValidRegion(req.body?.region) ? req.body.region : userStore.getState().defaultRegion;
    const allowedTiers: ComputeTier[] = ['starter', 'standard', 'scale'];
    const tier: ComputeTier = allowedTiers.includes(req.body?.tier) ? req.body.tier : 'starter';
    const scaleToZero = Boolean(req.body?.scaleToZero);
    const minInstances = scaleToZero ? 0 : Math.max(1, Math.min(5, Number(req.body?.minInstances || 1)));
    const maxInstances = Math.max(Math.max(1, minInstances), Math.min(10, Number(req.body?.maxInstances || 3)));

    const rawEnv: unknown[] = Array.isArray(req.body?.envVars) ? req.body.envVars : [];
    const envVars: ServiceEnvVar[] = rawEnv
      .filter(
        (e): e is ServiceEnvVar =>
          typeof e === 'object' &&
          e !== null &&
          typeof (e as ServiceEnvVar).key === 'string' &&
          /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test((e as ServiceEnvVar).key.trim()) &&
          typeof (e as ServiceEnvVar).value === 'string'
      )
      .slice(0, 40)
      .map((e) => ({
        key: e.key.trim(),
        value: e.value.slice(0, 500),
        secret: Boolean(e.secret),
      }));

    const service = userStore.createService({
      name,
      slug,
      sourceType,
      sourceUri,
      runtime,
      port,
      region,
      tier,
      minInstances,
      maxInstances,
      scaleToZero,
      envVars,
    });
    res.status(201).json({ service });
  });

  app.post('/api/services/:id/action', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const action = req.body?.action;
    if (!['pause', 'start', 'redeploy', 'rollback'].includes(action)) {
      res.status(400).json({ error: 'Unsupported service action.' });
      return;
    }
    const service = storeManager.getForUser(user.uid).performServiceAction(req.params.id, action, {
      note: typeof req.body?.note === 'string' ? req.body.note.slice(0, 140) : undefined,
      version: typeof req.body?.version === 'number' ? req.body.version : undefined,
    });
    if (!service) {
      res.status(404).json({ error: 'Service or revision not found.' });
      return;
    }
    res.json({ service });
  });

  app.put('/api/services/:id/env', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const rawEnv: unknown[] = Array.isArray(req.body?.envVars) ? req.body.envVars : [];
    const envVars: ServiceEnvVar[] = rawEnv
      .filter(
        (e): e is ServiceEnvVar =>
          typeof e === 'object' &&
          e !== null &&
          typeof (e as ServiceEnvVar).key === 'string' &&
          /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test((e as ServiceEnvVar).key.trim()) &&
          typeof (e as ServiceEnvVar).value === 'string'
      )
      .slice(0, 40)
      .map((e) => ({
        key: e.key.trim(),
        value: e.value.slice(0, 500),
        secret: Boolean(e.secret),
      }));

    const service = storeManager.getForUser(user.uid).updateServiceEnvVars(req.params.id, envVars);
    if (!service) {
      res.status(404).json({ error: 'Service not found.' });
      return;
    }
    res.json({ service });
  });

  app.delete('/api/services/:id', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const ok = storeManager.getForUser(user.uid).deleteService(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Service not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // ---- S3 Storage Manager (Strictly Per-Account) ----
  app.get('/api/s3/buckets', async (req, res) => {
    const user = await getVerifiedUser(req);
    if (!user) {
      res.json({ buckets: [], mode: 'local-workspace' });
      return;
    }
    const userStore = storeManager.getForUser(user.uid);
    const awsCtx = resolveUserAwsContext(req, user, userStore.getState().defaultRegion);
    if (awsCtx) {
      const liveBuckets = await aws.listS3Buckets(awsCtx);
      if (liveBuckets) {
        res.json({ buckets: liveBuckets, mode: 'aws-live' });
        return;
      }
    }
    res.json({ buckets: userStore.listLocalBuckets(), mode: 'local-workspace' });
  });

  app.post('/api/s3/buckets', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const userStore = storeManager.getForUser(user.uid);
    const rawName = typeof req.body?.name === 'string' ? req.body.name : '';
    const name = normalizeSlug(rawName);
    if (!isValidBucketOrSlug(name)) {
      res.status(400).json({ error: 'Bucket name must be 3–63 lowercase letters, numbers, or hyphens.' });
      return;
    }
    const region = isValidRegion(req.body?.region) ? req.body.region : userStore.getState().defaultRegion;
    const publicAccess = req.body?.publicAccess === 'public-read' ? 'public-read' : 'private';
    const corsEnabled = req.body?.corsEnabled !== false;

    const awsCtx = resolveUserAwsContext(req, user, region);
    if (awsCtx) {
      try {
        const created = await aws.createS3Bucket(name, region, awsCtx);
        if (created) {
          res.status(201).json({
            bucket: {
              name,
              region,
              createdAt: new Date().toISOString(),
              publicAccess,
              corsEnabled,
              objectCount: 0,
              totalSizeBytes: 0,
              source: 'aws',
            },
          });
          return;
        }
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'AWS S3 bucket creation failed.' });
        return;
      }
    }

    try {
      const bucket = userStore.createLocalBucket(name, region, publicAccess, corsEnabled);
      res.status(201).json({ bucket });
    } catch (err) {
      res.status(409).json({ error: err instanceof Error ? err.message : 'Bucket creation failed.' });
    }
  });

  app.patch('/api/s3/buckets/:bucket/settings', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const bucketName = req.params.bucket;
    if (!isValidBucketOrSlug(bucketName)) {
      res.status(400).json({ error: 'Invalid bucket name.' });
      return;
    }
    const publicAccess =
      req.body?.publicAccess === 'public-read' || req.body?.publicAccess === 'private'
        ? req.body.publicAccess
        : undefined;
    const corsEnabled = typeof req.body?.corsEnabled === 'boolean' ? req.body.corsEnabled : undefined;

    const updated = storeManager
      .getForUser(user.uid)
      .updateLocalBucketSettings(bucketName, { publicAccess, corsEnabled });
    if (!updated) {
      res.status(404).json({ error: 'Bucket not found.' });
      return;
    }
    res.json({ bucket: updated });
  });

  app.delete('/api/s3/buckets/:bucket', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const userStore = storeManager.getForUser(user.uid);
    const bucketName = req.params.bucket;
    if (!isValidBucketOrSlug(bucketName)) {
      res.status(400).json({ error: 'Invalid bucket name.' });
      return;
    }
    const awsCtx = resolveUserAwsContext(req, user, userStore.getState().defaultRegion);
    if (awsCtx) {
      try {
        const deleted = await aws.deleteS3Bucket(bucketName, awsCtx);
        if (deleted) {
          res.json({ deleted: true });
          return;
        }
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete AWS bucket.' });
        return;
      }
    }
    const ok = userStore.deleteLocalBucket(bucketName);
    if (!ok) {
      res.status(404).json({ error: 'Bucket not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/s3/buckets/:bucket/objects', async (req, res) => {
    const bucketName = req.params.bucket;
    if (!isValidBucketOrSlug(bucketName)) {
      res.status(400).json({ error: 'Invalid bucket name.' });
      return;
    }
    const user = await getVerifiedUser(req);
    if (!user) {
      res.json({ objects: [] });
      return;
    }
    const userStore = storeManager.getForUser(user.uid);
    const awsCtx = resolveUserAwsContext(req, user, userStore.getState().defaultRegion);
    if (awsCtx) {
      const liveObjects = await aws.listS3Objects(bucketName, awsCtx);
      if (liveObjects) {
        res.json({ objects: liveObjects });
        return;
      }
    }
    res.json({ objects: userStore.listLocalObjects(bucketName) });
  });

  app.post('/api/s3/buckets/:bucket/upload', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const userStore = storeManager.getForUser(user.uid);
    const bucketName = req.params.bucket;
    if (!isValidBucketOrSlug(bucketName)) {
      res.status(400).json({ error: 'Invalid bucket name.' });
      return;
    }
    const rawKey = typeof req.body?.key === 'string' ? req.body.key : '';
    const safeKey = sanitizeObjectKey(rawKey);
    if (!safeKey) {
      res.status(400).json({ error: 'Invalid file name or object key.' });
      return;
    }
    const contentBase64 = typeof req.body?.contentBase64 === 'string' ? req.body.contentBase64 : '';
    const buffer = Buffer.from(contentBase64, 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      res.status(413).json({ error: 'File exceeds 5 MB upload limit.' });
      return;
    }

    const awsCtx = resolveUserAwsContext(req, user, userStore.getState().defaultRegion);
    if (awsCtx) {
      try {
        const uploaded = await aws.putS3Object(bucketName, safeKey, buffer, awsCtx);
        if (uploaded) {
          res.status(201).json({
            object: {
              key: safeKey,
              sizeBytes: buffer.length,
              lastModified: new Date().toISOString(),
              contentType: guessContentType(safeKey),
              etag: '-',
              storageClass: 'STANDARD',
              isFolder: false,
            },
          });
          return;
        }
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'AWS S3 upload failed.' });
        return;
      }
    }

    try {
      const object = userStore.putLocalObject(bucketName, safeKey, buffer);
      res.status(201).json({ object });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
    }
  });

  app.post('/api/s3/buckets/:bucket/folder', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const userStore = storeManager.getForUser(user.uid);
    const bucketName = req.params.bucket;
    if (!isValidBucketOrSlug(bucketName)) {
      res.status(400).json({ error: 'Invalid bucket name.' });
      return;
    }
    const folderName = typeof req.body?.folderName === 'string' ? req.body.folderName.trim() : '';
    const safeKey = sanitizeObjectKey(folderName.replace(/\/+$/, ''));
    if (!safeKey) {
      res.status(400).json({ error: 'Invalid folder name.' });
      return;
    }

    const awsCtx = resolveUserAwsContext(req, user, userStore.getState().defaultRegion);
    if (awsCtx) {
      try {
        const uploaded = await aws.putS3Object(bucketName, `${safeKey}/`, Buffer.alloc(0), awsCtx);
        if (uploaded) {
          res.status(201).json({ folder: `${safeKey}/` });
          return;
        }
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Folder creation failed.' });
        return;
      }
    }

    try {
      userStore.createLocalFolder(bucketName, safeKey);
      res.status(201).json({ folder: `${safeKey}/` });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Folder creation failed.' });
    }
  });

  app.get('/api/s3/buckets/:bucket/download', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const userStore = storeManager.getForUser(user.uid);
    const bucketName = req.params.bucket;
    const key = typeof req.query.key === 'string' ? req.query.key : '';
    if (!isValidBucketOrSlug(bucketName)) {
      res.status(400).json({ error: 'Invalid bucket name.' });
      return;
    }
    const safeKey = sanitizeObjectKey(key);
    if (!safeKey) {
      res.status(400).json({ error: 'Invalid object key.' });
      return;
    }

    const awsCtx = resolveUserAwsContext(req, user, userStore.getState().defaultRegion);
    if (awsCtx) {
      const signed = await aws.createPresignedUrl(bucketName, safeKey, 300, awsCtx);
      if (signed) {
        res.redirect(302, signed);
        return;
      }
    }

    const filePath = userStore.getLocalObjectPath(bucketName, safeKey);
    if (!filePath) {
      res.status(404).json({ error: 'Object not found.' });
      return;
    }
    const filename = path.basename(filePath).replace(/["\r\n]/g, '_');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', guessContentType(filePath));
    res.sendFile(filePath);
  });

  app.post('/api/s3/buckets/:bucket/presign', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const userStore = storeManager.getForUser(user.uid);
    const bucketName = req.params.bucket;
    const key = typeof req.body?.key === 'string' ? req.body.key : '';
    const expiresInSeconds = Math.max(60, Math.min(86400, Number(req.body?.expiresInSeconds || 3600)));

    if (!isValidBucketOrSlug(bucketName)) {
      res.status(400).json({ error: 'Invalid bucket name.' });
      return;
    }
    const safeKey = sanitizeObjectKey(key);
    if (!safeKey) {
      res.status(400).json({ error: 'Invalid object key.' });
      return;
    }

    const awsCtx = resolveUserAwsContext(req, user, userStore.getState().defaultRegion);
    if (awsCtx) {
      const signed = await aws.createPresignedUrl(bucketName, safeKey, expiresInSeconds, awsCtx);
      if (signed) {
        res.json({ url: signed, expiresInSeconds });
        return;
      }
    }

    const filePath = userStore.getLocalObjectPath(bucketName, safeKey);
    if (!filePath) {
      res.status(404).json({ error: 'Object not found.' });
      return;
    }

    const token = signLocalShareToken(user.uid, bucketName, safeKey, Date.now() + expiresInSeconds * 1000);
    const origin = resolvePublicBaseUrl(req);
    res.json({ url: `${origin}/api/s3/shared/${token}`, expiresInSeconds });
  });

  app.get('/api/s3/shared/:token', (req, res) => {
    const verified = verifyLocalShareToken(req.params.token);
    if (!verified) {
      res.status(403).type('text/plain').send('Share link expired or invalid.');
      return;
    }
    const filePath = storeManager.getForUser(verified.uid).getLocalObjectPath(verified.bucket, verified.key);
    if (!filePath) {
      res.status(404).type('text/plain').send('Object no longer exists.');
      return;
    }
    const filename = path.basename(filePath).replace(/["\r\n]/g, '_');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', guessContentType(filePath));
    res.sendFile(filePath);
  });

  app.delete('/api/s3/buckets/:bucket/object', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const userStore = storeManager.getForUser(user.uid);
    const bucketName = req.params.bucket;
    const key = typeof req.query.key === 'string' ? req.query.key : '';
    if (!isValidBucketOrSlug(bucketName)) {
      res.status(400).json({ error: 'Invalid bucket name.' });
      return;
    }
    const safeKey = sanitizeObjectKey(key.replace(/\/+$/, ''));
    if (!safeKey) {
      res.status(400).json({ error: 'Invalid object key.' });
      return;
    }
    const normalizedAwsKey = key.endsWith('/') ? `${safeKey}/` : safeKey;

    const awsCtx = resolveUserAwsContext(req, user, userStore.getState().defaultRegion);
    if (awsCtx) {
      try {
        const deleted = await aws.deleteS3Object(bucketName, normalizedAwsKey, awsCtx);
        if (deleted) {
          res.json({ deleted: true });
          return;
        }
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete AWS object.' });
        return;
      }
    }

    const ok = userStore.deleteLocalObject(bucketName, safeKey);
    if (!ok) {
      res.status(404).json({ error: 'Object not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // ---- Costs & Guardrails (Strictly Per-Account) ----
  app.get('/api/costs', async (req, res) => {
    const user = await getVerifiedUser(req);
    if (!user) {
      res.json(buildGuestPracticeCostOverview());
      return;
    }
    const userStore = storeManager.getForUser(user.uid);
    const localCosts = userStore.computeLocalCostOverview();
    const awsCtx = resolveUserAwsContext(req, user, userStore.getState().defaultRegion);

    if (awsCtx) {
      const liveCost = await aws.getLiveCostSummary(awsCtx);
      if (liveCost) {
        const dayCount = Math.max(1, liveCost.dailySeries.length);
        const now = new Date();
        const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const dailyAvg = Number((liveCost.mtdSpendUsd / dayCount).toFixed(2));
        res.json({
          ...localCosts,
          source: 'aws',
          mtdSpendUsd: liveCost.mtdSpendUsd,
          dailyAverageUsd: dailyAvg,
          forecastedSpendUsd: Number((dailyAvg * daysInMonth).toFixed(2)),
          dailySeries: liveCost.dailySeries.length > 0 ? liveCost.dailySeries : localCosts.dailySeries,
        });
        return;
      }
    }
    res.json(localCosts);
  });

  app.patch('/api/costs/budget', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const userStore = storeManager.getForUser(user.uid);
    const budgetCapUsd = typeof req.body?.budgetCapUsd === 'number' ? req.body.budgetCapUsd : undefined;
    const alertThresholds = Array.isArray(req.body?.alertThresholds)
      ? req.body.alertThresholds
      : undefined;
    userStore.updateBudget(budgetCapUsd, alertThresholds);
    res.json(userStore.computeLocalCostOverview());
  });

  app.post('/api/costs/idle/:id/cleanup', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const userStore = storeManager.getForUser(user.uid);
    const updated = userStore.cleanupIdleResource(req.params.id);
    if (!updated) {
      res.status(404).json({ error: 'Idle resource not found.' });
      return;
    }
    res.json({ resource: updated, costs: userStore.computeLocalCostOverview() });
  });

  app.post('/api/costs/idle/cleanup-all', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const userStore = storeManager.getForUser(user.uid);
    const reclaimedUsd = userStore.cleanupAllIdleResources();
    res.json({ reclaimedUsd, costs: userStore.computeLocalCostOverview() });
  });

  // ---- Fair-Code Blueprint Export (Strictly Per-Account) ----
  app.get('/api/export/blueprint', async (req, res) => {
    const user = await requireAuth(req, res);
    if (!user) return;
    const state = storeManager.getForUser(user.uid).getState();
    const blueprint = {
      generator: 'MyClearCloud Fair-Code AWS Blueprint',
      exportedAt: new Date().toISOString(),
      defaultRegion: state.defaultRegion,
      resources: {
        staticSites: state.sites.map((s) => ({
          name: s.name,
          s3Bucket: s.bucketName,
          cloudFrontDistribution: s.distributionId,
          region: s.region,
          customDomain: s.customDomain || null,
          autoHttps: s.autoHttps,
        })),
        containerServices: state.services.map((svc) => ({
          name: svc.name,
          runtime: svc.runtime,
          sourceUri: svc.sourceUri,
          port: svc.port,
          region: svc.region,
          tier: svc.tier,
          scaleToZero: svc.scaleToZero,
          appRunnerArn: svc.awsResources.appRunnerArn,
          envKeys: svc.envVars.map((e) => e.key),
        })),
        s3Buckets: state.buckets.map((b) => ({
          name: b.name,
          region: b.region,
          publicAccess: b.publicAccess,
          corsEnabled: b.corsEnabled,
        })),
        budgetGuardrail: {
          monthlyCapUsd: state.budgetCapUsd,
          alertThresholdsPct: state.alertThresholds.filter((t) => t.enabled).map((t) => t.pct),
        },
      },
    };
    res.json(blueprint);
  });

  // ---- Frontend Serving ----
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MyClearCloud server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
