import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache | null = null;
let cachedProjectId: string | null = null;

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
      cachedProjectId = parsed.projectId.trim();
      return cachedProjectId;
    }
  } catch {
    // Fallback to environment variable if config file is absent
  }
  const envId = (process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '').trim();
  cachedProjectId = envId;
  return envId;
}

async function fetchGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && now < certCache.expiresAt) {
    return certCache.certs;
  }

  const response = await fetch(GOOGLE_CERTS_URL, {
    method: 'GET',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    if (certCache) return certCache.certs;
    throw new Error(`Could not fetch Google signing certificates (HTTP ${response.status}).`);
  }

  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeSec = maxAgeMatch ? Math.min(86400, Math.max(60, Number(maxAgeMatch[1]))) : 3600;

  certCache = {
    certs,
    expiresAt: now + maxAgeSec * 1000,
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const decoded = Buffer.from(normalized + pad, 'base64').toString('utf-8');
    return JSON.parse(decoded) as T;
  } catch {
    return null;
  }
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  name?: string;
}

export async function verifyFirebaseIdToken(
  authorizationHeader: string | undefined
): Promise<
  | { ok: true; user: VerifiedFirebaseUser }
  | { ok: false; status: number; error: string }
> {
  const header = typeof authorizationHeader === 'string' ? authorizationHeader.trim() : '';
  if (!header.toLowerCase().startsWith('bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Please sign in to your account before purchasing or managing a plan.',
    };
  }

  const token = header.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid authentication token. Please sign in again.',
    };
  }

  const [rawHeader, rawPayload, rawSignature] = parts;
  const jwtHeader = decodeBase64UrlJson<{ alg?: string; kid?: string }>(rawHeader);
  const jwtPayload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  }>(rawPayload);

  if (!jwtHeader || !jwtPayload || jwtHeader.alg !== 'RS256' || typeof jwtHeader.kid !== 'string') {
    return {
      ok: false,
      status: 401,
      error: 'Unsupported authentication token. Please sign in again.',
    };
  }

  const projectId = getFirebaseProjectId();
  if (!projectId) {
    return {
      ok: false,
      status: 503,
      error: 'Account verification is unavailable on this server.',
    };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (
    jwtPayload.aud !== projectId ||
    jwtPayload.iss !== `https://securetoken.google.com/${projectId}` ||
    typeof jwtPayload.sub !== 'string' ||
    jwtPayload.sub.length === 0 ||
    jwtPayload.sub.length > 128 ||
    typeof jwtPayload.exp !== 'number' ||
    jwtPayload.exp <= nowSec ||
    typeof jwtPayload.iat !== 'number' ||
    jwtPayload.iat > nowSec + 300
  ) {
    return {
      ok: false,
      status: 401,
      error: 'Your sign-in session has expired. Please sign in again.',
    };
  }

  if (
    typeof jwtPayload.email !== 'string' ||
    !jwtPayload.email.trim() ||
    jwtPayload.email_verified !== true
  ) {
    return {
      ok: false,
      status: 403,
      error: 'A verified email account is required before purchasing a plan.',
    };
  }

  try {
    let certs = await fetchGooglePublicCerts(false);
    let certPem = certs[jwtHeader.kid];
    if (!certPem) {
      certs = await fetchGooglePublicCerts(true);
      certPem = certs[jwtHeader.kid];
    }
    if (!certPem) {
      return {
        ok: false,
        status: 401,
        error: 'Could not verify your sign-in token. Please sign in again.',
      };
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${rawHeader}.${rawPayload}`);
    verifier.end();

    const sigNormalized = rawSignature.replace(/-/g, '+').replace(/_/g, '/');
    const sigPad = sigNormalized.length % 4 === 0 ? '' : '='.repeat(4 - (sigNormalized.length % 4));
    const sigBuffer = Buffer.from(sigNormalized + sigPad, 'base64');

    const validSig = verifier.verify(certPem, sigBuffer);
    if (!validSig) {
      return {
        ok: false,
        status: 401,
        error: 'Invalid authentication signature. Please sign in again.',
      };
    }

    return {
      ok: true,
      user: {
        uid: jwtPayload.sub,
        email: jwtPayload.email.trim(),
        name: typeof jwtPayload.name === 'string' ? jwtPayload.name.trim().slice(0, 120) : undefined,
      },
    };
  } catch {
    return {
      ok: false,
      status: 503,
      error: 'Could not verify your sign-in right now. Please try again shortly.',
    };
  }
}
