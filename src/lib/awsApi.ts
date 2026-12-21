import { AwsRegion } from '../types/canvas';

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
    const res = await fetch('/api/status');
    if (!res.ok) return null;
    return (await res.json()) as ServerAwsStatus;
  } catch {
    return null;
  }
}

export async function updateServerRegion(region: AwsRegion): Promise<void> {
  try {
    await fetch('/api/region', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ region }),
    });
  } catch {
    // Graceful fallback if offline
  }
}

export async function fetchServerCosts(): Promise<ServerCostSummary | null> {
  try {
    const res = await fetch('/api/costs');
    if (!res.ok) return null;
    return (await res.json()) as ServerCostSummary;
  } catch {
    return null;
  }
}

export async function updateServerBudget(budgetCapUsd: number): Promise<void> {
  try {
    await fetch('/api/costs/budget', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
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
    const res = await fetch('/api/s3/buckets');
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
  try {
    const res = await fetch('/api/s3/buckets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
    const res = await fetch(`/api/s3/buckets/${encodeURIComponent(bucketName)}/objects`);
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
  try {
    const res = await fetch(`/api/s3/buckets/${encodeURIComponent(bucketName)}/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
  try {
    const res = await fetch(
      `/api/s3/buckets/${encodeURIComponent(bucketName)}/object?key=${encodeURIComponent(key)}`,
      { method: 'DELETE' }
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
  try {
    const res = await fetch(`/api/s3/buckets/${encodeURIComponent(bucketName)}/presign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
  licenseType: 'fair-code-community' | 'commercial-key';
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
    const res = await fetch('/api/license/status');
    if (!res.ok) return null;
    return (await res.json()) as ServerLicenseStatus;
  } catch {
    return null;
  }
}

export async function activateServerLicenseKey(
  licenseKey: string
): Promise<{ ok: boolean; status?: ServerLicenseStatus; error?: string }> {
  try {
    const res = await fetch('/api/license/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ licenseKey }),
    });
    const data = (await res.json()) as { status?: ServerLicenseStatus; error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error || 'License activation failed.', status: data.status };
    }
    return { ok: true, status: data.status };
  } catch {
    return { ok: false, error: 'Could not reach ClearCloud license server.' };
  }
}

export async function deactivateServerLicenseKey(): Promise<{
  ok: boolean;
  status?: ServerLicenseStatus;
  error?: string;
}> {
  try {
    const res = await fetch('/api/license/deactivate', { method: 'POST' });
    const data = (await res.json()) as { status?: ServerLicenseStatus; error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error || 'Could not deactivate license.', status: data.status };
    }
    return { ok: true, status: data.status };
  } catch {
    return { ok: false, error: 'Could not reach ClearCloud license server.' };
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
    const res = await fetch('/api/billing/status');
    if (!res.ok) return null;
    return (await res.json()) as BillingStatus;
  } catch {
    return null;
  }
}

export async function createBillingCheckout(payload: {
  tier: 'pro' | 'team';
  billingCycle: 'monthly' | 'yearly';
  customerEmail: string;
  customerName?: string;
}): Promise<{
  ok: boolean;
  checkoutUrl?: string;
  sessionId?: string;
  error?: string;
  checkoutUnavailable?: boolean;
}> {
  try {
    const res = await fetch('/api/billing/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
    return { ok: false, error: 'Could not reach ClearCloud billing server.' };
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
  try {
    const res = await fetch('/api/billing/verify-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
    return { ok: false, error: 'Could not reach ClearCloud billing server to verify payment.' };
  }
}

export async function restoreBillingPurchase(customerEmail: string): Promise<{
  ok: boolean;
  tier?: 'pro' | 'team';
  email?: string;
  license?: ServerLicenseStatus;
  error?: string;
}> {
  try {
    const res = await fetch('/api/billing/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerEmail }),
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
        error: data.error || 'No completed payment found for that email.',
      };
    }
    return {
      ok: true,
      tier: data.tier,
      email: data.email,
      license: data.license,
    };
  } catch {
    return { ok: false, error: 'Could not reach ClearCloud billing server.' };
  }
}

export interface CloudFormationBundle {
  stackName: string;
  externalId: string;
  trustedAwsAccountId: string;
  region: string;
  yamlTemplate: string;
  consoleLaunchUrl: string;
}

export async function fetchCloudFormationTemplate(
  region: AwsRegion,
  externalId?: string
): Promise<CloudFormationBundle | null> {
  try {
    const qs = new URLSearchParams({ region });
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
  region: AwsRegion
): Promise<{
  verified: boolean;
  mode?: 'sts-live' | 'format-validated';
  accountId?: string;
  message: string;
}> {
  try {
    const res = await fetch('/api/aws/cloudformation/verify-role', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roleArn, externalId, region }),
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
    return { verified: false, message: 'Could not reach ClearCloud server.' };
  }
}


