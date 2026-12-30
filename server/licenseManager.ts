import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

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
  licenseType: 'open-source-apache-2.0' | 'fair-code-community' | 'commercial-key';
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

interface StoredLicenseEntry {
  payload: SignedLicensePayload;
  token: string;
  source: 'env' | 'runtime';
  provider: LicenseProvider;
  keyPreview: string;
}

const TOKEN_PREFIX = 'CC1';
const MAX_KEY_LENGTH = 1024;
const MAX_STORED_LICENSES = 5000;
const DATA_ROOT = path.resolve(process.cwd(), 'data');
const LICENSES_FILE = path.join(DATA_ROOT, 'licenses.json');

function normalizeEmail(raw: string | null | undefined): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function isValidEmailAddress(email: string): boolean {
  return email.length >= 3 && email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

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

export function isCommercialLicensingEnforced(): boolean {
  return process.env.CLEARCLOUD_ENFORCE_COMMERCIAL_LICENSING === 'true';
}

export function buildFreeLicenseStatus(): ServerLicenseStatus {
  if (!isCommercialLicensingEnforced()) {
    return {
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
  }

  return {
    planTier: 'free',
    edition: 'Solo Free · Community',
    licenseType: 'fair-code-community',
    source: 'none',
    provider: 'none',
    licensee: null,
    seats: 1,
    expiresAt: null,
    keyPreview: null,
    envConfigured: false,
    features: {
      autoSleep: false,
      multiAccount: false,
      terraformExport: false,
      teamApprovals: false,
    },
  };
}

function buildStatusFromEntry(entry: StoredLicenseEntry): ServerLicenseStatus {
  const tier: LicensedTier = entry.payload.tier;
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
    source: entry.source,
    provider: entry.provider,
    licensee: entry.payload.licensee,
    seats: entry.payload.seats,
    expiresAt: new Date(entry.payload.exp).toISOString(),
    keyPreview: entry.keyPreview,
    envConfigured: entry.source === 'env',
    features: {
      autoSleep: isProOrTeam,
      multiAccount: isProOrTeam,
      terraformExport: isProOrTeam,
      teamApprovals: tier === 'team',
    },
  };
}

/**
 * Multi-tenant commercial license manager.
 * Every entitlement is strictly keyed and verified per authenticated user email so one
 * account's subscription or email NEVER leaks to another user or signed-out visitor.
 */
export class LicenseManager {
  private readonly signingSecret: Buffer;
  private readonly envSecretConfigured: boolean;

  // Optional env-configured license, still strictly bound to its own licensee email
  private readonly envLicenseEntry: StoredLicenseEntry | null = null;

  // Per-account runtime commercial licenses keyed strictly by normalized email
  private readonly userLicenses = new Map<string, StoredLicenseEntry>();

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
        this.envLicenseEntry = {
          payload: verified.payload,
          token: envKey,
          source: 'env',
          provider: 'env',
          keyPreview: buildKeyPreview(envKey),
        };
      } else {
        console.warn(`[ClearCloud License] Ignoring CLEARCLOUD_LICENSE_KEY: ${verified.error}`);
      }
    }

    this.loadPersistedLicenses();
  }

  private loadPersistedLicenses(): void {
    if (!this.envSecretConfigured) return;
    try {
      if (!fs.existsSync(LICENSES_FILE)) return;
      const raw = fs.readFileSync(LICENSES_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Record<
        string,
        { token?: string; provider?: LicenseProvider }
      >;
      if (!parsed || typeof parsed !== 'object') return;
      for (const [emailKey, record] of Object.entries(parsed)) {
        const cleanEmail = normalizeEmail(emailKey);
        if (!cleanEmail || !record?.token) continue;
        const verified = verifyLicenseKey(record.token, this.signingSecret);
        if (!verified.valid) continue;
        if (normalizeEmail(verified.payload.licensee) !== cleanEmail) continue;
        const provider: LicenseProvider =
          record.provider === 'dodo' || record.provider === 'license_key'
            ? record.provider
            : 'dodo';
        this.userLicenses.set(cleanEmail, {
          payload: verified.payload,
          token: record.token,
          source: 'runtime',
          provider,
          keyPreview: buildKeyPreview(record.token),
        });
      }
    } catch {
      // Ignore corrupt or missing local license cache; Dodo Restore Purchase can always re-hydrate
    }
  }

  private persistLicenses(): void {
    if (!this.envSecretConfigured) return;
    try {
      fs.mkdirSync(DATA_ROOT, { recursive: true });
      const serializable: Record<string, { token: string; provider: LicenseProvider }> = {};
      const now = Date.now();
      for (const [emailKey, entry] of this.userLicenses.entries()) {
        if (entry.payload.exp > now) {
          serializable[emailKey] = {
            token: entry.token,
            provider: entry.provider,
          };
        }
      }
      fs.writeFileSync(LICENSES_FILE, JSON.stringify(serializable, null, 2), 'utf-8');
    } catch {
      // Non-fatal if filesystem is read-only
    }
  }

  /**
   * Returns the authoritative license status strictly for the verified signed-in email.
   * Unauthenticated callers (email === null) ALWAYS receive Solo Free with licensee: null.
   */
  getStatusForEmail(email: string | null | undefined): ServerLicenseStatus {
    const cleanEmail = normalizeEmail(email);
    if (!cleanEmail || !isValidEmailAddress(cleanEmail)) {
      return buildFreeLicenseStatus();
    }

    const runtimeEntry = this.userLicenses.get(cleanEmail);
    if (runtimeEntry) {
      if (Date.now() > runtimeEntry.payload.exp) {
        this.userLicenses.delete(cleanEmail);
        this.persistLicenses();
      } else {
        return buildStatusFromEntry(runtimeEntry);
      }
    }

    if (
      this.envLicenseEntry &&
      Date.now() <= this.envLicenseEntry.payload.exp &&
      normalizeEmail(this.envLicenseEntry.payload.licensee) === cleanEmail
    ) {
      return buildStatusFromEntry(this.envLicenseEntry);
    }

    return buildFreeLicenseStatus();
  }

  activateKeyForEmail(
    rawKey: string,
    accountEmail: string,
    provider: LicenseProvider = 'license_key'
  ): LicenseActivationResult {
    const cleanEmail = normalizeEmail(accountEmail);
    if (!isValidEmailAddress(cleanEmail)) {
      return {
        ok: false,
        error: 'A verified account email is required to activate a license key.',
        status: buildFreeLicenseStatus(),
      };
    }

    const verified = verifyLicenseKey(rawKey, this.signingSecret);
    if (!verified.valid) {
      return {
        ok: false,
        error: verified.error,
        status: this.getStatusForEmail(cleanEmail),
      };
    }

    // Strict account binding: prevent activating another user's license key on a different account
    if (normalizeEmail(verified.payload.licensee) !== cleanEmail) {
      return {
        ok: false,
        error: 'This license key is registered to a different account email.',
        status: this.getStatusForEmail(cleanEmail),
      };
    }

    if (this.userLicenses.size >= MAX_STORED_LICENSES && !this.userLicenses.has(cleanEmail)) {
      const oldestKey = this.userLicenses.keys().next().value;
      if (oldestKey) this.userLicenses.delete(oldestKey);
    }

    this.userLicenses.set(cleanEmail, {
      payload: verified.payload,
      token: rawKey.trim(),
      source: 'runtime',
      provider,
      keyPreview: buildKeyPreview(rawKey),
    });
    this.persistLicenses();

    return {
      ok: true,
      status: this.getStatusForEmail(cleanEmail),
    };
  }

  deactivateForEmail(accountEmail: string): LicenseActivationResult {
    const cleanEmail = normalizeEmail(accountEmail);
    if (!cleanEmail) {
      return {
        ok: false,
        error: 'Account email is required to deactivate a subscription.',
        status: buildFreeLicenseStatus(),
      };
    }

    this.userLicenses.delete(cleanEmail);
    this.persistLicenses();

    return {
      ok: true,
      status: this.getStatusForEmail(cleanEmail),
    };
  }

  /**
   * Issues and activates a signed commercial CC1 license key strictly scoped to one verified
   * customer email after a confirmed billing checkout or signed Dodo Payments webhook event.
   */
  issueAndActivateCommercialLicenseForEmail(
    tier: 'pro' | 'team',
    customerEmail: string,
    durationDays = 35,
    provider: 'dodo' = 'dodo'
  ): LicenseActivationResult {
    const cleanEmail = normalizeEmail(customerEmail);
    if (!isValidEmailAddress(cleanEmail)) {
      return {
        ok: false,
        error: 'A valid customer email is required to issue a commercial license.',
        status: buildFreeLicenseStatus(),
      };
    }

    const now = Date.now();
    const payload: SignedLicensePayload = {
      v: 1,
      tier,
      licensee: cleanEmail.slice(0, 120),
      seats: tier === 'team' ? 5 : 1,
      iat: now,
      exp: now + Math.max(1, durationDays) * 24 * 60 * 60 * 1000,
    };
    const signed = signLicensePayload(payload, this.signingSecret);
    return this.activateKeyForEmail(signed, cleanEmail, provider);
  }
}
