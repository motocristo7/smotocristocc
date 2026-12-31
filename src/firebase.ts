import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  enableNetwork,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import fallbackFirestoreConfig from './firebase-firestore-config.json';
import driveOAuthConfig from './firebase-drive-oauth-config.json';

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
  };
}

// Primary Firebase app from firebase-applet-config.json
const primaryApp = getApps().some((a) => a.name === '[DEFAULT]')
  ? getApp()
  : initializeApp(firebaseConfig);

const hasPrimaryFirestoreDb = Boolean(
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId
);

// Preserve connection to the provisioned Firestore database even if OAuth uses a separate GCP project
export const activeFirestoreConfig = hasPrimaryFirestoreDb
  ? (firebaseConfig as typeof fallbackFirestoreConfig)
  : fallbackFirestoreConfig;

const firestoreApp = hasPrimaryFirestoreDb
  ? primaryApp
  : getApps().some((a) => a.name === 'servimotos-firestore')
    ? getApp('servimotos-firestore')
    : initializeApp(fallbackFirestoreConfig, 'servimotos-firestore');

// Dedicated Firebase app for Google Drive OAuth (preserves drive.file OAuth consent on gen-lang-client-0304240287)
const driveOAuthApp =
  driveOAuthConfig.projectId === primaryApp.options.projectId
    ? primaryApp
    : getApps().some((a) => a.name === 'servimotos-drive-oauth')
      ? getApp('servimotos-drive-oauth')
      : initializeApp(driveOAuthConfig, 'servimotos-drive-oauth');

// CRITICAL: Force HTTP long-polling so proxied/iframe or high-latency networks never stall 10s
// waiting on WebChannel streaming negotiation, and keep multi-tab IndexedDB cache for offline resilience.
export const db = (() => {
  const transportOptions = {
    experimentalForceLongPolling: true,
    experimentalLongPollingOptions: {
      timeoutSeconds: 15,
    },
    ignoreUndefinedProperties: true,
  };
  try {
    return initializeFirestore(
      firestoreApp,
      {
        ...transportOptions,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      activeFirestoreConfig.firestoreDatabaseId
    );
  } catch {
    try {
      return initializeFirestore(
        firestoreApp,
        {
          ...transportOptions,
          localCache: memoryLocalCache(),
        },
        activeFirestoreConfig.firestoreDatabaseId
      );
    } catch {
      return getFirestore(firestoreApp, activeFirestoreConfig.firestoreDatabaseId);
    }
  }
})();

// Re-enable Firestore network immediately when connectivity returns or tab wakes from background
if (typeof window !== 'undefined') {
  const resumeFirestoreNetwork = () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    enableNetwork(db).catch(() => {});
  };
  window.addEventListener('online', resumeFirestoreNetwork);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      resumeFirestoreNetwork();
    }
  });
}

export const auth = getAuth(primaryApp);
export const driveAuth = getAuth(driveOAuthApp);

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  const errInfo = logFirestoreError(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}

// Test initial connection to Firestore (invoked once from AppContext on boot)
export async function testFirestoreConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  try {
    let timerId: ReturnType<typeof setTimeout> | undefined;
    const probe = getDocFromServer(doc(db, 'settings', 'business')).then(
      () => true,
      (error) => {
        const code = (error as { code?: string } | null)?.code;
        const msg = error instanceof Error ? error.message : String(error);
        if (
          code === 'unavailable' ||
          code === 'deadline-exceeded' ||
          msg.includes('the client is offline') ||
          msg.includes('Could not reach Cloud Firestore')
        ) {
          console.warn('Firestore operando en caché local mientras se restablece la conexión.');
          return false;
        }
        console.warn('Firestore connection check error:', msg);
        return false;
      }
    );
    const timeout = new Promise<boolean>((resolve) => {
      timerId = setTimeout(() => resolve(false), 12000);
    });
    const result = await Promise.race([probe, timeout]);
    if (timerId !== undefined) clearTimeout(timerId);
    return result;
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    const msg = error instanceof Error ? error.message : String(error);
    if (
      code === 'unavailable' ||
      code === 'deadline-exceeded' ||
      msg.includes('the client is offline') ||
      msg.includes('Could not reach Cloud Firestore')
    ) {
      console.warn('Firestore operando en caché local mientras se restablece la conexión.');
      return false;
    }
    console.warn('Firestore connection check error:', msg);
    return false;
  }
}
