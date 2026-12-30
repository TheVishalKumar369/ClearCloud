import { FirebaseOptions, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  getAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Firestore,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  AccountProfile,
  AutoSleepPolicy,
  AwsRegion,
  CanvasBlock,
  CanvasStudioState,
  CanvasWire,
} from '../types/canvas';

interface FirebaseAppletConfig extends FirebaseOptions {
  firestoreDatabaseId?: string;
}

// Optional zero-config resolution: loads firebase-applet-config.json when present,
// falls back to VITE_FIREBASE_* env vars, or runs cleanly in Local Open-Source Mode without Firebase.
const localConfigModules = import.meta.glob<{ default?: FirebaseAppletConfig }>(
  '../../firebase-applet-config.json',
  { eager: true }
);

function resolveFirebaseConfig(): FirebaseAppletConfig | null {
  const fromFile = Object.values(localConfigModules)[0]?.default;
  if (fromFile?.apiKey && fromFile?.projectId) {
    return fromFile;
  }

  const env = import.meta.env as Record<string, string | undefined>;
  if (env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID) {
    return {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_FIREBASE_APP_ID,
      firestoreDatabaseId: env.VITE_FIREBASE_DATABASE_ID || '(default)',
    };
  }

  return null;
}

const resolvedConfig = resolveFirebaseConfig();
export const isFirebaseConfigured = Boolean(resolvedConfig);

let appInstance: ReturnType<typeof initializeApp> | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;
let googleProviderInstance: GoogleAuthProvider | null = null;

if (resolvedConfig) {
  appInstance = initializeApp(resolvedConfig);
  dbInstance = resolvedConfig.firestoreDatabaseId
    ? getFirestore(appInstance, resolvedConfig.firestoreDatabaseId)
    : getFirestore(appInstance);
  authInstance = getAuth(appInstance);
  googleProviderInstance = new GoogleAuthProvider();
  googleProviderInstance.setCustomParameters({ prompt: 'select_account' });
}

export const db = dbInstance;
export const auth = authInstance;
export const googleProvider = googleProviderInstance;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  if (!auth || !googleProvider) {
    throw new Error(
      'Optional cloud sign-in is not configured in this local open-source instance. Your workspace is saved locally in your browser.'
    );
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

const VALID_REGIONS: AwsRegion[] = ['us-east-1', 'us-west-2', 'eu-central-1', 'ap-south-1'];
const ROLE_ARN_REGEX = /^arn:aws:iam::[0-9]{12}:role\/[a-zA-Z0-9_+=,.@-]{1,64}$/;
const EXTERNAL_ID_REGEX = /^[a-zA-Z0-9_-]{12,64}$/;

function safeRegion(r: string): AwsRegion {
  return VALID_REGIONS.includes(r as AwsRegion) ? (r as AwsRegion) : 'us-east-1';
}

function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export interface CloudAwsConnectionRecord {
  ownerId: string;
  accountProfile: AccountProfile;
  label: string;
  roleArn: string;
  externalId: string;
  region: AwsRegion;
}

export async function ensureUserProfile(
  user: User,
  defaultRegion: AwsRegion
): Promise<void> {
  if (!db || !user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Builder').slice(0, 120);
  const email = (user.email || 'builder@clearcloud.dev').slice(0, 200);
  const region = safeRegion(defaultRegion);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        defaultRegion: region,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      if (
        existing.displayName !== displayName ||
        existing.email !== email ||
        existing.defaultRegion !== region
      ) {
        await updateDoc(ref, {
          displayName,
          email,
          defaultRegion: region,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export interface CloudWorkspaceSnapshot {
  accountProfile: AccountProfile;
  region: AwsRegion;
  monthlyBudgetCap: number;
  autoSleepPolicy: AutoSleepPolicy;
  blocks: CanvasBlock[];
  wires: CanvasWire[];
}

export async function loadCloudWorkspace(
  uid: string,
  accountProfile: AccountProfile
): Promise<CloudWorkspaceSnapshot | null> {
  if (!db) return null;
  const workspacePath = `users/${uid}/workspaces/${accountProfile}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'workspaces', accountProfile));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      accountProfile,
      region: safeRegion(String(data.region || 'us-east-1')),
      monthlyBudgetCap:
        typeof data.monthlyBudgetCap === 'number' ? data.monthlyBudgetCap : 25,
      autoSleepPolicy:
        data.autoSleepPolicy === '7d' || data.autoSleepPolicy === '14d'
          ? data.autoSleepPolicy
          : 'off',
      blocks: Array.isArray(data.blocks) ? (data.blocks as CanvasBlock[]) : [],
      wires: Array.isArray(data.wires) ? (data.wires as CanvasWire[]) : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, workspacePath);
  }
}

export async function saveCloudWorkspace(
  uid: string,
  studio: CanvasStudioState
): Promise<void> {
  if (!db) return;
  const workspacePath = `users/${uid}/workspaces/${studio.accountProfile}`;
  const ref = doc(db, 'users', uid, 'workspaces', studio.accountProfile);

  // Enforce firebase-blueprint.json array & numeric bounds before write
  const boundedBlocks = stripUndefined(
    studio.blocks.slice(0, 40).map((b) => ({
      ...b,
      logs: (b.logs || []).slice(-12),
      files: b.files ? b.files.slice(0, 20) : undefined,
      envVars: (b.envVars || []).slice(0, 20),
    }))
  );
  const boundedWires = stripUndefined(studio.wires.slice(0, 80));
  const boundedBudget = Math.max(5, Math.min(10000, Number(studio.monthlyBudgetCap) || 25));
  const region = safeRegion(studio.region);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        accountProfile: studio.accountProfile,
        region,
        monthlyBudgetCap: boundedBudget,
        autoSleepPolicy: studio.autoSleepPolicy,
        blocks: boundedBlocks,
        wires: boundedWires,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        region,
        monthlyBudgetCap: boundedBudget,
        autoSleepPolicy: studio.autoSleepPolicy,
        blocks: boundedBlocks,
        wires: boundedWires,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, workspacePath);
  }
}

export async function loadCloudAwsConnections(
  uid: string
): Promise<CloudAwsConnectionRecord[]> {
  if (!db) return [];
  const path = `users/${uid}/awsConnections`;
  try {
    const q = query(
      collection(db, 'users', uid, 'awsConnections'),
      where('ownerId', '==', uid),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ownerId: uid,
        accountProfile: (data.accountProfile as AccountProfile) || 'dev-sandbox',
        label: String(data.label || 'AWS Account'),
        roleArn: String(data.roleArn || ''),
        externalId: String(data.externalId || ''),
        region: safeRegion(String(data.region || 'us-east-1')),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudAwsConnection(
  uid: string,
  record: Omit<CloudAwsConnectionRecord, 'ownerId'>
): Promise<void> {
  if (!db) return;
  const roleArn = record.roleArn.trim();
  const externalId = record.externalId.trim();
  const label = record.label.trim().slice(0, 80) || 'AWS Account';
  if (!ROLE_ARN_REGEX.test(roleArn) || !EXTERNAL_ID_REGEX.test(externalId)) {
    throw new Error('Invalid IAM Role ARN or External ID format.');
  }

  const path = `users/${uid}/awsConnections/${record.accountProfile}`;
  const ref = doc(db, 'users', uid, 'awsConnections', record.accountProfile);
  const region = safeRegion(record.region);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        accountProfile: record.accountProfile,
        label,
        roleArn,
        externalId,
        region,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        label,
        roleArn,
        externalId,
        region,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
