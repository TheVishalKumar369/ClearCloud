import crypto from 'node:crypto';

export type LicensedTier = 'free' | 'pro' | 'team';
export type LicenseProvider = 'none' | 'env' | 'license_key' | 'dodo';

export interface SignedLicensePayload {
  v: 1;
  tier: 'pro' | 'team';
  licensee: string;
  seats: number;
  iat: number;
  exp: number;
}

export interface ServerLicenseStatus {
  planTier: LicensedTier;
  edition: string;
  licenseType: 'fair-code-community' | 'commercial-key';
  source: 'none' | 'env' | 'runtime';
  provider: LicenseProvider;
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

export interface LicenseActivationResult {
  ok: boolean;
  error?: string;
  status: ServerLicenseStatus;
}

const TOKEN_PREFIX = 'CC1';
const MAX_KEY_LENGTH = 1024;

export function signLicensePayload(payload: SignedLicensePayload, secret: Buffer | string): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${TOKEN_PREFIX}.${encodedPayload}`)
    .digest('base64url');
  return `${TOKEN_PREFIX}.${encodedPayload}.${signature}`;
}

export function verifyLicenseKey(
  rawKey: string,
  secret: Buffer | string
): { valid: true; payload: SignedLicensePayload } | { valid: false; error: string } {
  if (typeof rawKey !== 'string') {
    return { valid: false, error: 'License key must be a string.' };
  }
  const trimmed = rawKey.trim();
  if (!trimmed || trimmed.length > MAX_KEY_LENGTH) {
    return { valid: false, error: 'License key format is invalid.' };
  }

  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX) {
    return {
      valid: false,
      error: 'Expected a signed ClearCloud key starting with CC1.',
    };
  }

  const [, encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) {
    return { valid: false, error: 'License key is incomplete.' };
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${TOKEN_PREFIX}.${encodedPayload}`)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return {
      valid: false,
      error: 'License signature check failed. Verify the key matches this server signing secret.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf-8'));
  } catch {
    return { valid: false, error: 'License payload could not be decoded.' };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { valid: false, error: 'License payload is invalid.' };
  }

  const candidate = parsed as Partial<SignedLicensePayload>;
  if (candidate.v !== 1) {
    return { valid: false, error: 'Unsupported license version.' };
  }
  if (candidate.tier !== 'pro' && candidate.tier !== 'team') {
    return { valid: false, error: 'License tier must be pro or team.' };
  }
  if (
    typeof candidate.licensee !== 'string' ||
    candidate.licensee.trim().length < 2 ||
    candidate.licensee.trim().length > 120
  ) {
    return { valid: false, error: 'Licensee identifier is invalid.' };
  }
  if (
    typeof candidate.seats !== 'number' ||
    !Number.isInteger(candidate.seats) ||
    candidate.seats < 1 ||
    candidate.seats > 500
  ) {
    return { valid: false, error: 'License seat count is invalid.' };
  }
  if (typeof candidate.iat !== 'number' || typeof candidate.exp !== 'number') {
    return { valid: false, error: 'License timestamps are invalid.' };
  }
  if (Date.now() > candidate.exp) {
    return { valid: false, error: 'This license key has expired.' };
  }

  return {
    valid: true,
    payload: {
      v: 1,
      tier: candidate.tier,
      licensee: candidate.licensee.trim(),
      seats: candidate.seats,
      iat: candidate.iat,
      exp: candidate.exp,
    },
  };
}

function buildKeyPreview(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 18) return `${trimmed.slice(0, 6)}...`;
  return `${trimmed.slice(0, 10)}...${trimmed.slice(-6)}`;
}

export class LicenseManager {
  private readonly signingSecret: Buffer;
  private readonly envSecretConfigured: boolean;

  private activePayload: SignedLicensePayload | null = null;
  private activeSource: 'none' | 'env' | 'runtime' = 'none';
  private activeProvider: LicenseProvider = 'none';
  private activeKeyPreview: string | null = null;

  constructor() {
    const envSecret = (process.env.CLEARCLOUD_LICENSE_SIGNING_SECRET || '').trim();
    this.envSecretConfigured = envSecret.length >= 16;
    this.signingSecret = this.envSecretConfigured
      ? Buffer.from(envSecret, 'utf-8')
      : crypto.randomBytes(32);

    const envKey = (process.env.CLEARCLOUD_LICENSE_KEY || '').trim();
    if (envKey) {
      const verified = verifyLicenseKey(envKey, this.signingSecret);
      if (verified.valid) {
        this.activePayload = verified.payload;
        this.activeSource = 'env';
        this.activeProvider = 'env';
        this.activeKeyPreview = buildKeyPreview(envKey);
      } else {
        console.warn(`[ClearCloud License] Ignoring CLEARCLOUD_LICENSE_KEY: ${verified.error}`);
      }
    }
  }

  getStatus(): ServerLicenseStatus {
    // Re-check expiration dynamically on every read
    if (this.activePayload && Date.now() > this.activePayload.exp) {
      this.activePayload = null;
      this.activeSource = 'none';
      this.activeProvider = 'none';
      this.activeKeyPreview = null;
    }

    const tier: LicensedTier = this.activePayload?.tier ?? 'free';
    const isProOrTeam = tier === 'pro' || tier === 'team';

    return {
      planTier: tier,
      edition:
        tier === 'team'
          ? 'Team & Agency (Verified)'
          : tier === 'pro'
            ? 'Pro Automation (Verified)'
            : 'Solo Free · Fair-Code Community',
      licenseType: isProOrTeam ? 'commercial-key' : 'fair-code-community',
      source: this.activeSource,
      provider: this.activeProvider,
      licensee: this.activePayload?.licensee ?? null,
      seats: this.activePayload?.seats ?? 1,
      expiresAt: this.activePayload ? new Date(this.activePayload.exp).toISOString() : null,
      keyPreview: this.activeKeyPreview,
      envConfigured: this.activeSource === 'env',
      features: {
        autoSleep: isProOrTeam,
        multiAccount: isProOrTeam,
        terraformExport: isProOrTeam,
        teamApprovals: tier === 'team',
      },
    };
  }

  activateKey(rawKey: string, provider: LicenseProvider = 'license_key'): LicenseActivationResult {
    const verified = verifyLicenseKey(rawKey, this.signingSecret);
    if (!verified.valid) {
      return {
        ok: false,
        error: verified.error,
        status: this.getStatus(),
      };
    }

    this.activePayload = verified.payload;
    this.activeSource = 'runtime';
    this.activeProvider = provider;
    this.activeKeyPreview = buildKeyPreview(rawKey);
    return {
      ok: true,
      status: this.getStatus(),
    };
  }

  deactivate(): LicenseActivationResult {
    if (this.activeSource === 'env') {
      return {
        ok: false,
        error:
          'License is pinned via CLEARCLOUD_LICENSE_KEY in server environment variables. Remove it and restart to revert to Solo Free.',
        status: this.getStatus(),
      };
    }
    this.activePayload = null;
    this.activeSource = 'none';
    this.activeProvider = 'none';
    this.activeKeyPreview = null;
    return {
      ok: true,
      status: this.getStatus(),
    };
  }

  /**
   * Issues and activates a signed commercial CC1 license key strictly after a verified
   * billing checkout or signed Dodo Payments webhook event.
   */
  issueAndActivateCommercialLicense(
    tier: 'pro' | 'team',
    licensee: string,
    durationDays = 35,
    provider: 'dodo' = 'dodo'
  ): LicenseActivationResult {
    const now = Date.now();
    const cleanLicensee = licensee.trim().slice(0, 120) || 'customer@clearcloud.dev';
    const payload: SignedLicensePayload = {
      v: 1,
      tier,
      licensee: cleanLicensee,
      seats: tier === 'team' ? 5 : 1,
      iat: now,
      exp: now + Math.max(1, durationDays) * 24 * 60 * 60 * 1000,
    };
    const signed = signLicensePayload(payload, this.signingSecret);
    return this.activateKey(signed, provider);
  }
}
