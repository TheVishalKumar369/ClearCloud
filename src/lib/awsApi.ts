import { AwsRegion } from '../types/canvas';
import { auth } from './firebase';

export interface ActiveAwsRoleContext {
  roleArn: string;
  externalId: string;
  region: AwsRegion;
}

// Held strictly in JS memory per signed-in session; cleared on sign-out.
let activeAwsRoleContext: ActiveAwsRoleContext | null = null;

export function setActiveAwsRoleContext(ctx: ActiveAwsRoleContext | null): void {
  activeAwsRoleContext = ctx;
}

function getAwsRoleContextHeaders(): Record<string, string> {
  if (!activeAwsRoleContext) return {};
  return {
    'X-AWS-Role-Arn': activeAwsRoleContext.roleArn,
    'X-AWS-External-Id': activeAwsRoleContext.externalId,
    'X-AWS-Region': activeAwsRoleContext.region,
  };
}

async function getFirebaseAuthHeaders(
  includeContentType = true
): Promise<Record<string, string> | null> {
  const user = auth?.currentUser ?? null;
  if (!user || !user.emailVerified) return null;
  try {
    const token = await user.getIdToken();
    return {
      ...(includeContentType ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...getAwsRoleContextHeaders(),
    };
  } catch {
    return null;
  }
}

export interface ServerAwsStatus {
  mode: 'aws-live' | 'local-workspace';
  region: AwsRegion;
  accountId: string;
  arn: string | null;
  profileName: string;
  liveCapabilities: {
    s3: boolean;
    costExplorer: boolean;
    sts: boolean;
  };
}

export interface ServerCostSummary {
  source: 'aws' | 'local';
  mtdSpendUsd: number;
  dailyAverageUsd: number;
  forecastedSpendUsd: number;
  budgetCapUsd: number;
  dailySeries: { date: string; spendUsd: number }[];
}

export interface ServerS3Bucket {
  name: string;
  region: AwsRegion;
  createdAt: string;
  publicAccess: 'private' | 'public-read';
  corsEnabled: boolean;
  objectCount: number;
  totalSizeBytes: number;
  source: 'aws' | 'local';
}

export interface ServerS3Object {
  key: string;
  sizeBytes: number;
  lastModified: string;
  contentType: string;
  isFolder: boolean;
}

export async function fetchServerStatus(): Promise<ServerAwsStatus | null> {
  try {
    const authHeaders = await getFirebaseAuthHeaders(false);
    const res = await fetch('/api/status', {
      cache: 'no-store',
      headers: authHeaders ?? undefined,
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerAwsStatus;
  } catch {
    return null;
  }
}

export async function updateServerRegion(region: AwsRegion): Promise<void> {
  const headers = await getFirebaseAuthHeaders();
  if (!headers) return;
  try {
    await fetch('/api/region', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ region }),
    });
  } catch {
    // Graceful fallback if offline
  }
}

export async function fetchServerCosts(): Promise<ServerCostSummary | null> {
  try {
    const authHeaders = await getFirebaseAuthHeaders(false);
    const res = await fetch('/api/costs', {
      cache: 'no-store',
      headers: authHeaders ?? undefined,
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerCostSummary;
  } catch {
    return null;
  }
}

export async function updateServerBudget(budgetCapUsd: number): Promise<void> {
  const headers = await getFirebaseAuthHeaders();
  if (!headers) return;
  try {
    await fetch('/api/costs/budget', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ budgetCapUsd }),
    });
  } catch {
    // Graceful fallback
  }
}

export async function fetchServerS3Buckets(): Promise<{
  buckets: ServerS3Bucket[];
  mode: 'aws-live' | 'local-workspace';
} | null> {
  try {
    const authHeaders = await getFirebaseAuthHeaders(false);
    const res = await fetch('/api/s3/buckets', {
      cache: 'no-store',
      headers: authHeaders ?? undefined,
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      buckets: ServerS3Bucket[];
      mode: 'aws-live' | 'local-workspace';
    };
  } catch {
    return null;
  }
}

export async function createServerS3Bucket(
  name: string,
  region: AwsRegion,
  corsEnabled = true
): Promise<boolean> {
  const headers = await getFirebaseAuthHeaders();
  if (!headers) return false;
  try {
    const res = await fetch('/api/s3/buckets', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name,
        region,
        publicAccess: 'private',
        corsEnabled,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchServerS3Objects(
  bucketName: string
): Promise<ServerS3Object[] | null> {
  try {
    const authHeaders = await getFirebaseAuthHeaders(false);
    const res = await fetch(`/api/s3/buckets/${encodeURIComponent(bucketName)}/objects`, {
      cache: 'no-store',
      headers: authHeaders ?? undefined,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { objects: ServerS3Object[] };
    return data.objects;
  } catch {
    return null;
  }
}

export async function uploadServerS3File(
  bucketName: string,
  key: string,
  contentBase64: string
): Promise<boolean> {
  const headers = await getFirebaseAuthHeaders();
  if (!headers) return false;
  try {
    const res = await fetch(`/api/s3/buckets/${encodeURIComponent(bucketName)}/upload`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ key, contentBase64 }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteServerS3Object(
  bucketName: string,
  key: string
): Promise<boolean> {
  const headers = await getFirebaseAuthHeaders(false);
  if (!headers) return false;
  try {
    const res = await fetch(
      `/api/s3/buckets/${encodeURIComponent(bucketName)}/object?key=${encodeURIComponent(key)}`,
      { method: 'DELETE', headers }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function createServerPresignedUrl(
  bucketName: string,
  key: string
): Promise<string | null> {
  const headers = await getFirebaseAuthHeaders();
  if (!headers) return null;
  try {
    const res = await fetch(`/api/s3/buckets/${encodeURIComponent(bucketName)}/presign`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ key, expiresInSeconds: 3600 }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { url?: string };
    return data.url ?? null;
  } catch {
    return null;
  }
}

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export interface ServerLicenseStatus {
  planTier: 'free' | 'pro' | 'team';
  edition: string;
  licenseType: 'open-source-apache-2.0' | 'fair-code-community' | 'commercial-key';
  source: 'none' | 'env' | 'runtime';
  provider: 'none' | 'env' | 'license_key' | 'dodo';
  licensee: string | null;
  seats: number;
  expiresAt: string | null;
  keyPreview: string | null;
  envConfigured: boolean;
  features: {
    autoSleep: boolean;
    multiAccount: boolean;
    terraformExport: boolean;
    teamApprovals: boolean;
  };
}

export async function fetchServerLicenseStatus(): Promise<ServerLicenseStatus | null> {
  try {
    const authHeaders = await getFirebaseAuthHeaders(false);
    const res = await fetch('/api/license/status', {
      cache: 'no-store',
      headers: authHeaders ?? undefined,
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerLicenseStatus;
  } catch {
    return null;
  }
}

export async function activateServerLicenseKey(
  licenseKey: string
): Promise<{ ok: boolean; status?: ServerLicenseStatus; error?: string }> {
  const headers = await getFirebaseAuthHeaders();
  if (!headers) {
    return { ok: false, error: 'Please sign in to your account before activating a license key.' };
  }
  try {
    const res = await fetch('/api/license/activate', {
      method: 'POST',
      headers,
      body: JSON.stringify({ licenseKey }),
    });
    const data = (await res.json()) as { status?: ServerLicenseStatus; error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error || 'License activation failed.', status: data.status };
    }
    return { ok: true, status: data.status };
  } catch {
    return { ok: false, error: 'Could not reach MyClearCloud license server.' };
  }
}

export interface BillingStatus {
  provider: 'dodo_payments';
  checkoutAvailable: boolean;
  availableProducts: {
    proMonthly: boolean;
    proYearly: boolean;
    teamMonthly: boolean;
    teamYearly: boolean;
  };
  license: ServerLicenseStatus;
}

export async function fetchBillingStatus(): Promise<BillingStatus | null> {
  try {
    const authHeaders = await getFirebaseAuthHeaders(false);
    const res = await fetch('/api/billing/status', {
      cache: 'no-store',
      headers: authHeaders ?? undefined,
    });
    if (!res.ok) return null;
    return (await res.json()) as BillingStatus;
  } catch {
    return null;
  }
}

export async function createBillingCheckout(payload: {
  tier: 'pro' | 'team';
  billingCycle: 'monthly' | 'yearly';
  customerEmail?: string;
  customerName?: string;
}): Promise<{
  ok: boolean;
  checkoutUrl?: string;
  sessionId?: string;
  error?: string;
  checkoutUnavailable?: boolean;
}> {
  const headers = await getFirebaseAuthHeaders();
  if (!headers) {
    return {
      ok: false,
      error: 'Please sign in to your account before purchasing a plan.',
    };
  }
  try {
    const res = await fetch('/api/billing/checkout', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      checkoutUrl?: string;
      sessionId?: string;
      error?: string;
      checkoutUnavailable?: boolean;
    };
    if (!res.ok || !data.checkoutUrl || !data.checkoutUrl.startsWith('https://')) {
      return {
        ok: false,
        error: data.error || 'Could not start checkout session.',
        checkoutUnavailable: data.checkoutUnavailable,
      };
    }
    return {
      ok: true,
      checkoutUrl: data.checkoutUrl,
      sessionId: data.sessionId,
    };
  } catch {
    return { ok: false, error: 'Could not reach MyClearCloud billing server.' };
  }
}

export async function verifyBillingCheckoutSession(payload: {
  sessionId?: string;
  paymentId?: string;
  subscriptionId?: string;
}): Promise<{
  ok: boolean;
  pending?: boolean;
  tier?: 'pro' | 'team';
  email?: string;
  license?: ServerLicenseStatus;
  error?: string;
}> {
  const headers = await getFirebaseAuthHeaders();
  if (!headers) {
    return {
      ok: false,
      error: 'Please sign in to verify your purchase.',
    };
  }
  try {
    const res = await fetch('/api/billing/verify-session', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      verified?: boolean;
      pending?: boolean;
      tier?: 'pro' | 'team';
      email?: string;
      license?: ServerLicenseStatus;
      error?: string;
    };
    if (!res.ok || !data.verified) {
      return {
        ok: false,
        pending: Boolean(data.pending || res.status === 202),
        license: data.license,
        error: data.error || 'Could not verify payment session.',
      };
    }
    return {
      ok: true,
      tier: data.tier,
      email: data.email,
      license: data.license,
    };
  } catch {
    return { ok: false, error: 'Could not reach MyClearCloud billing server to verify payment.' };
  }
}

export async function restoreBillingPurchase(): Promise<{
  ok: boolean;
  tier?: 'pro' | 'team';
  email?: string;
  license?: ServerLicenseStatus;
  error?: string;
}> {
  const headers = await getFirebaseAuthHeaders();
  if (!headers) {
    return {
      ok: false,
      error: 'Please sign in to your account to restore your purchase.',
    };
  }
  try {
    const res = await fetch('/api/billing/restore', {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    const data = (await res.json()) as {
      verified?: boolean;
      tier?: 'pro' | 'team';
      email?: string;
      license?: ServerLicenseStatus;
      error?: string;
    };
    if (!res.ok || !data.verified) {
      return {
        ok: false,
        license: data.license,
        error: data.error || 'No completed payment found for your account.',
      };
    }
    return {
      ok: true,
      tier: data.tier,
      email: data.email,
      license: data.license,
    };
  } catch {
    return { ok: false, error: 'Could not reach MyClearCloud billing server.' };
  }
}

export type AwsAccessMode = 'read-only' | 'deploy';

export interface CloudFormationBundle {
  accessMode: AwsAccessMode;
  roleName: string;
  stackName: string;
  externalId: string;
  trustedAwsAccountId: string;
  region: string;
  yamlTemplate: string;
  consoleLaunchUrl: string;
}

export async function fetchCloudFormationTemplate(
  region: AwsRegion,
  externalId?: string,
  accessMode: AwsAccessMode = 'read-only'
): Promise<CloudFormationBundle | null> {
  try {
    const qs = new URLSearchParams({ region, mode: accessMode });
    if (externalId) qs.set('externalId', externalId);
    const res = await fetch(`/api/aws/cloudformation/template?${qs.toString()}`);
    if (!res.ok) return null;
    return (await res.json()) as CloudFormationBundle;
  } catch {
    return null;
  }
}

export async function verifyAwsRoleArn(
  roleArn: string,
  externalId: string,
  region: AwsRegion,
  acceptedLegalTerms = false
): Promise<{
  verified: boolean;
  mode?: 'sts-live' | 'format-validated';
  accountId?: string;
  message: string;
}> {
  const headers = await getFirebaseAuthHeaders();
  if (!headers) {
    return {
      verified: false,
      message: 'Please sign in with Google before connecting an AWS account.',
    };
  }
  try {
    const res = await fetch('/api/aws/cloudformation/verify-role', {
      method: 'POST',
      headers,
      body: JSON.stringify({ roleArn, externalId, region, acceptedLegalTerms }),
    });
    const data = (await res.json()) as {
      verified?: boolean;
      mode?: 'sts-live' | 'format-validated';
      accountId?: string;
      message?: string;
      error?: string;
    };
    if (!res.ok || !data.verified) {
      return {
        verified: false,
        message: data.error || data.message || 'IAM Role verification failed.',
      };
    }
    return {
      verified: true,
      mode: data.mode,
      accountId: data.accountId,
      message: data.message || 'IAM Role verified.',
    };
  } catch {
    return { verified: false, message: 'Could not reach MyClearCloud server.' };
  }
}

export async function inspectGitHubRepo(githubUrl: string): Promise<{
  ok: boolean;
  normalizedUrl?: string;
  suggestedName?: string;
  runtime?: 'node' | 'python' | 'static' | 'custom-dockerfile';
  port?: number;
  detectedStack?: string;
  description?: string;
  error?: string;
}> {
  const headers = await getFirebaseAuthHeaders();
  if (!headers) {
    return {
      ok: false,
      error: 'Sign in with Google to auto-detect GitHub links, or pick your app type below.',
    };
  }
  try {
    const res = await fetch('/api/containers/inspect-github', {
      method: 'POST',
      headers,
      body: JSON.stringify({ githubUrl }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      normalizedUrl?: string;
      suggestedName?: string;
      runtime?: 'node' | 'python' | 'static' | 'custom-dockerfile';
      port?: number;
      detectedStack?: string;
      description?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Could not inspect this GitHub repository.' };
    }
    return {
      ok: true,
      normalizedUrl: data.normalizedUrl,
      suggestedName: data.suggestedName,
      runtime: data.runtime,
      port: data.port,
      detectedStack: data.detectedStack,
      description: data.description,
    };
  } catch {
    return { ok: false, error: 'Could not reach MyClearCloud server to inspect GitHub.' };
  }
}

export async function deployAppBoxToServer(payload: {
  name: string;
  region: AwsRegion;
  port: number;
  sizeTier: 'starter' | 'growth' | 'scale';
  exposePublicUrl: boolean;
  envVars: { key: string; value: string }[];
}): Promise<{
  ok: boolean;
  mode?: 'aws-live' | 'local-workspace';
  deployed?: boolean;
  serviceArn?: string;
  serviceUrl?: string;
  ecrRepoUri?: string;
  message: string;
}> {
  const headers = await getFirebaseAuthHeaders();
  if (!headers) {
    return {
      ok: false,
      mode: 'local-workspace',
      deployed: false,
      message: 'Sign in with Google to launch live to AWS, or download your App Box Pack anytime.',
    };
  }
  try {
    const res = await fetch('/api/containers/deploy', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      mode?: 'aws-live' | 'local-workspace';
      deployed?: boolean;
      serviceArn?: string;
      serviceUrl?: string;
      ecrRepoUri?: string;
      message?: string;
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        message: data.error || data.message || 'Could not deploy App Box right now.',
      };
    }
    return {
      ok: true,
      mode: data.mode,
      deployed: data.deployed,
      serviceArn: data.serviceArn,
      serviceUrl: data.serviceUrl,
      ecrRepoUri: data.ecrRepoUri,
      message: data.message || 'App Box launch triggered.',
    };
  } catch {
    return { ok: false, message: 'Could not reach MyClearCloud server.' };
  }
}

export async function toggleAppBoxPowerOnServer(payload: {
  action: 'pause' | 'resume';
  serviceArn: string;
  region: AwsRegion;
}): Promise<{ ok: boolean; message: string }> {
  const headers = await getFirebaseAuthHeaders();
  if (!headers) {
    return { ok: false, message: 'Sign in with Google to control live AWS App Boxes.' };
  }
  try {
    const res = await fetch('/api/containers/power', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
    return {
      ok: Boolean(res.ok && data.ok),
      message: data.message || data.error || 'Updated App Box power state.',
    };
  } catch {
    return { ok: false, message: 'Could not reach MyClearCloud server.' };
  }
}



