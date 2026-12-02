import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import fallbackFirestoreConfig from './firebase-firestore-config.json';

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

// Primary Firebase app from firebase-applet-config.json (used for Google Sign-In / Google Drive OAuth)
const primaryApp = getApps().some((a) => a.name === '[DEFAULT]')
  ? getApp()
  : initializeApp(firebaseConfig);

const hasPrimaryFirestoreDb = Boolean(
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId
);

// Preserve connection to the provisioned Firestore database even when OAuth uses a separate GCP project
export const activeFirestoreConfig = hasPrimaryFirestoreDb
  ? (firebaseConfig as typeof fallbackFirestoreConfig)
  : fallbackFirestoreConfig;

const firestoreApp = hasPrimaryFirestoreDb
  ? primaryApp
  : getApps().some((a) => a.name === 'servimotos-firestore')
    ? getApp('servimotos-firestore')
    : initializeApp(fallbackFirestoreConfig, 'servimotos-firestore');

// CRITICAL: Always specify firestoreDatabaseId so Firestore connects to the provisioned database
export const db = getFirestore(firestoreApp, activeFirestoreConfig.firestoreDatabaseId);
export const auth = getAuth(primaryApp);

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

// Test initial connection to Firestore
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'settings', 'test-connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline o en espera de conexión.');
    }
    return false;
  }
}

testFirestoreConnection().catch(() => {});
