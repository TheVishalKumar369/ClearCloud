#!/usr/bin/env tsx
/**
 * ClearCloud Commercial License Key Issuer (Maintainer CLI)
 *
 * Usage:
 *   CLEARCLOUD_LICENSE_SIGNING_SECRET="your-secret-min-16-chars" \
 *     npx tsx scripts/issue-license.ts --tier pro --email founder@company.com --seats 1 --days 365
 */
import dotenv from 'dotenv';
import { signLicensePayload, type SignedLicensePayload } from '../server/licenseManager.ts';

dotenv.config();

function readArg(flag: string, fallback?: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return fallback;
  return process.argv[idx + 1];
}

const secret = (process.env.CLEARCLOUD_LICENSE_SIGNING_SECRET || '').trim();
if (secret.length < 16) {
  console.error(
    'Error: CLEARCLOUD_LICENSE_SIGNING_SECRET must be set and at least 16 characters long.'
  );
  process.exit(1);
}

const rawTier = (readArg('--tier', 'pro') || 'pro').toLowerCase();
if (rawTier !== 'pro' && rawTier !== 'team') {
  console.error('Error: --tier must be "pro" or "team".');
  process.exit(1);
}

const email = (readArg('--email') || '').trim();
if (!email || email.length < 3 || email.length > 120) {
  console.error('Error: --email <customer@domain.com> is required.');
  process.exit(1);
}

const seats = Number(readArg('--seats', rawTier === 'team' ? '5' : '1'));
if (!Number.isInteger(seats) || seats < 1 || seats > 500) {
  console.error('Error: --seats must be an integer between 1 and 500.');
  process.exit(1);
}

const days = Number(readArg('--days', '365'));
if (!Number.isFinite(days) || days < 1 || days > 3650) {
  console.error('Error: --days must be between 1 and 3650.');
  process.exit(1);
}

const now = Date.now();
const payload: SignedLicensePayload = {
  v: 1,
  tier: rawTier,
  licensee: email,
  seats,
  iat: now,
  exp: now + Math.round(days * 24 * 60 * 60 * 1000),
};

const key = signLicensePayload(payload, secret);

console.log('\nClearCloud Commercial License Issued');
console.log('------------------------------------');
console.log(`Tier:      ${payload.tier.toUpperCase()}`);
console.log(`Licensee:  ${payload.licensee}`);
console.log(`Seats:     ${payload.seats}`);
console.log(`Expires:   ${new Date(payload.exp).toISOString()}`);
console.log('\nLicense Key (set as CLEARCLOUD_LICENSE_KEY or paste in Pricing drawer):\n');
console.log(key);
console.log('');
