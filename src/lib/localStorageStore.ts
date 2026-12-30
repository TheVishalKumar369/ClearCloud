import type { AccountProfile, AwsRegion } from '../types/canvas';

const AWS_CONNECTIONS_STORAGE_KEY = 'myclearcloud_local_aws_connections_v1';
const VALID_REGIONS: AwsRegion[] = ['us-east-1', 'us-west-2', 'eu-central-1', 'ap-south-1'];
const ROLE_ARN_REGEX = /^arn:aws:iam::[0-9]{12}:role\/[a-zA-Z0-9_+=,.@-]{1,64}$/;
const EXTERNAL_ID_REGEX = /^[a-zA-Z0-9_-]{12,64}$/;

export interface CloudAwsConnectionRecord {
  ownerId: string;
  accountProfile: AccountProfile;
  label: string;
  roleArn: string;
  externalId: string;
  region: AwsRegion;
}

function safeRegion(r: string): AwsRegion {
  return VALID_REGIONS.includes(r as AwsRegion) ? (r as AwsRegion) : 'us-east-1';
}

export function loadLocalAwsConnections(): CloudAwsConnectionRecord[] {
  try {
    const raw = localStorage.getItem(AWS_CONNECTIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is Partial<CloudAwsConnectionRecord> =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as Partial<CloudAwsConnectionRecord>).roleArn === 'string' &&
          typeof (item as Partial<CloudAwsConnectionRecord>).externalId === 'string'
      )
      .map((item) => ({
        ownerId: 'local-builder',
        accountProfile: (item.accountProfile as AccountProfile) || 'dev-sandbox',
        label: String(item.label || 'AWS Account').slice(0, 80),
        roleArn: String(item.roleArn || '').trim(),
        externalId: String(item.externalId || '').trim(),
        region: safeRegion(String(item.region || 'us-east-1')),
      }))
      .filter((r) => ROLE_ARN_REGEX.test(r.roleArn) && EXTERNAL_ID_REGEX.test(r.externalId));
  } catch {
    return [];
  }
}

export function saveLocalAwsConnection(
  record: Omit<CloudAwsConnectionRecord, 'ownerId'>
): CloudAwsConnectionRecord[] {
  const roleArn = record.roleArn.trim();
  const externalId = record.externalId.trim();
  const label = record.label.trim().slice(0, 80) || 'AWS Account';
  if (!ROLE_ARN_REGEX.test(roleArn) || !EXTERNAL_ID_REGEX.test(externalId)) {
    throw new Error('Invalid IAM Role ARN or External ID format.');
  }

  const existing = loadLocalAwsConnections().filter(
    (item) => item.accountProfile !== record.accountProfile
  );
  const next: CloudAwsConnectionRecord[] = [
    ...existing,
    {
      ownerId: 'local-builder',
      accountProfile: record.accountProfile,
      label,
      roleArn,
      externalId,
      region: safeRegion(record.region),
    },
  ];

  try {
    localStorage.setItem(AWS_CONNECTIONS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }

  return next;
}
