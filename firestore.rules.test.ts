/**
 * ClearCloud Firestore Rules Security Test Matrix (Phase 0 TDD Specification)
 *
 * Verifies all 12 "Dirty Dozen" adversarial payloads against firestore.rules
 * invariants (Identity, Integrity, State, PII Isolation, Bounded Arrays, and ARN Format).
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update';
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated profile read',
    path: '/users/userA',
    operation: 'get',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user PII read',
    path: '/users/userA',
    operation: 'get',
    auth: { uid: 'userB', email: 'b@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email profile create',
    path: '/users/userA',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: false },
    payload: {
      uid: 'userA',
      email: 'a@example.com',
      displayName: 'User A',
      defaultRegion: 'us-east-1',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Owner spoofing on workspace create',
    path: '/users/userA/workspaces/dev-sandbox',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      ownerId: 'userB',
      accountProfile: 'dev-sandbox',
      region: 'us-east-1',
      monthlyBudgetCap: 25,
      autoSleepPolicy: 'off',
      blocks: [],
      wires: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field privilege escalation (isAdmin / planTier)',
    path: '/users/userA',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'userA',
      email: 'a@example.com',
      displayName: 'User A',
      defaultRegion: 'us-east-1',
      isAdmin: true,
      planTier: 'team',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Client-forged createdAt timestamp',
    path: '/users/userA/workspaces/dev-sandbox',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      ownerId: 'userA',
      accountProfile: 'dev-sandbox',
      region: 'us-east-1',
      monthlyBudgetCap: 25,
      autoSleepPolicy: 'off',
      blocks: [],
      wires: [],
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: '2020-01-01T00:00:00.000Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable ownerId mutation on update',
    path: '/users/userA/workspaces/dev-sandbox',
    operation: 'update',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'userB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'ID poisoning with invalid characters',
    path: '/users/userA/workspaces/bad$id!@#',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      ownerId: 'userA',
      accountProfile: 'dev-sandbox',
      region: 'us-east-1',
      monthlyBudgetCap: 25,
      autoSleepPolicy: 'off',
      blocks: [],
      wires: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Denial-of-wallet array flood (>40 blocks)',
    path: '/users/userA/workspaces/dev-sandbox',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      ownerId: 'userA',
      accountProfile: 'dev-sandbox',
      region: 'us-east-1',
      monthlyBudgetCap: 25,
      autoSleepPolicy: 'off',
      blocks: Array.from({ length: 45 }, (_, i) => ({ id: `blk-${i}` })),
      wires: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Invalid IAM Role ARN injection',
    path: '/users/userA/awsConnections/dev-sandbox',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      ownerId: 'userA',
      accountProfile: 'dev-sandbox',
      label: 'Malicious',
      roleArn: 'arn:aws:iam::not-a-number:root',
      externalId: 'cc-ext-1234567890',
      region: 'us-east-1',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Orphaned workspace write without parent user profile',
    path: '/users/userNoProfile/workspaces/dev-sandbox',
    operation: 'create',
    auth: { uid: 'userNoProfile', email: 'n@example.com', email_verified: true },
    payload: {
      ownerId: 'userNoProfile',
      accountProfile: 'dev-sandbox',
      region: 'us-east-1',
      monthlyBudgetCap: 25,
      autoSleepPolicy: 'off',
      blocks: [],
      wires: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-user workspace list scraping',
    path: '/users/userA/workspaces',
    operation: 'list',
    auth: { uid: 'userB', email: 'b@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
