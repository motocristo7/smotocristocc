import {
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { auth } from '../firebase';
import type { StorageImageFolder } from './storageService';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

export interface GoogleDriveAuthState {
  connected: boolean;
  hasToken: boolean;
  userEmail: string | null;
  userName: string | null;
  userPhoto: string | null;
  needsReconnect: boolean;
}

type AuthStateListener = (state: GoogleDriveAuthState) => void;

const ROOT_DRIVE_FOLDER_NAME = 'Servimotos Fotos';

const SUBFOLDER_LABELS: Record<StorageImageFolder, string> = {
  products: 'Productos',
  'service-orders': 'Taller',
  'purchase-orders': 'Compras',
  settings: 'Negocio',
};

// Strictly in-memory token cache (never persisted to localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let tokenExpiresAt = 0;
let isSigningIn = false;
let currentGoogleUser: User | null = auth.currentUser;
let authListenerInitialized = false;

// In-memory folder ID cache per session
let cachedRootFolderId: string | null = null;
const cachedSubfolderIds = new Map<string, string>();
const listeners = new Set<AuthStateListener>();

function buildProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  SCOPES.forEach((scope) => provider.addScope(scope));
  provider.setCustomParameters({
    prompt: 'select_account',
  });
  return provider;
}

function isTokenValid(): boolean {
  return Boolean(cachedAccessToken) && Date.now() < tokenExpiresAt;
}

export function getGoogleDriveAuthState(): GoogleDriveAuthState {
  const hasToken = isTokenValid();
  return {
    connected: hasToken,
    hasToken,
    userEmail: currentGoogleUser?.email || null,
    userName: currentGoogleUser?.displayName || null,
    userPhoto: currentGoogleUser?.photoURL || null,
    needsReconnect: Boolean(currentGoogleUser && !hasToken),
  };
}

function notifyListeners(): void {
  const snapshot = getGoogleDriveAuthState();
  listeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // ignore listener errors
    }
  });
}

function clearTokenCache(): void {
  cachedAccessToken = null;
  tokenExpiresAt = 0;
  cachedRootFolderId = null;
  cachedSubfolderIds.clear();
}

export function initGoogleDriveAuth(): void {
  if (authListenerInitialized) return;
  authListenerInitialized = true;

  onAuthStateChanged(auth, (user: User | null) => {
    currentGoogleUser = user;
    if (!user) {
      clearTokenCache();
    } else if (!isSigningIn && !isTokenValid()) {
      clearTokenCache();
    }
    notifyListeners();
  });
}

export function subscribeGoogleDriveAuth(listener: AuthStateListener): () => void {
  initGoogleDriveAuth();
  listeners.add(listener);
  listener(getGoogleDriveAuthState());
  return () => {
    listeners.delete(listener);
  };
}

export async function signInWithGoogleDrive(): Promise<{
  user: User;
  accessToken: string;
}> {
  initGoogleDriveAuth();
  if (isSigningIn) {
    throw new Error('Ya hay una ventana de conexión con Google Drive abierta.');
  }

  try {
    isSigningIn = true;
    const provider = buildProvider();
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'No se recibió el permiso de acceso a Google Drive. Intenta conectar nuevamente.'
      );
    }

    currentGoogleUser = result.user;
    cachedAccessToken = credential.accessToken;
    // Standard OAuth access token lasts ~60 minutes; refresh conservatively at 50 minutes
    tokenExpiresAt = Date.now() + 50 * 60 * 1000;
    cachedRootFolderId = null;
    cachedSubfolderIds.clear();
    notifyListeners();

    return { user: result.user, accessToken: credential.accessToken };
  } catch (error: any) {
    const code = String(error?.code || '');
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Cancelaste la conexión con Google Drive.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'El navegador bloqueó la ventana de Google. Haz clic en el botón "Conectar con Google Drive" para autorizar.'
      );
    }
    throw new Error(
      error?.message || 'No se pudo conectar con Google Drive. Intenta nuevamente.'
    );
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleDrive(): Promise<void> {
  clearTokenCache();
  await auth.signOut();
  currentGoogleUser = null;
  notifyListeners();
}

export function getGoogleDriveAccessToken(): string | null {
  return isTokenValid() ? cachedAccessToken : null;
}

export async function ensureGoogleDriveAccessToken(): Promise<string> {
  initGoogleDriveAuth();
  if (isTokenValid() && cachedAccessToken) {
    return cachedAccessToken;
  }
  const { accessToken } = await signInWithGoogleDrive();
  return accessToken;
}

async function driveFetchJson(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<any> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    clearTokenCache();
    notifyListeners();
    throw new Error(
      'Tu sesión de Google Drive expiró. Haz clic en "Conectar con Google Drive" e intenta subir la foto nuevamente.'
    );
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const apiMsg = data?.error?.message || `HTTP ${res.status}`;
    throw new Error(`Google Drive respondió con error: ${apiMsg}`);
  }
  return data;
}

async function findOrCreateFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<string> {
  const escapedName = folderName.replace(/'/g, "\\'");
  const parentFilter = parentId ? ` and '${parentId}' in parents` : '';
  const query = `mimeType='application/vnd.google-apps.folder' and name='${escapedName}' and trashed=false${parentFilter}`;

  const searchRes = await driveFetchJson(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)&spaces=drive&pageSize=1`,
    accessToken
  );

  const existingId = searchRes?.files?.[0]?.id;
  if (typeof existingId === 'string' && existingId) {
    return existingId;
  }

  const metadata: Record<string, unknown> = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const createRes = await driveFetchJson(
    'https://www.googleapis.com/drive/v3/files?fields=id',
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(metadata),
    }
  );

  if (!createRes?.id) {
    throw new Error('No se pudo crear la carpeta de fotos en Google Drive.');
  }
  return createRes.id as string;
}

async function ensureTargetFolderId(
  accessToken: string,
  folder: StorageImageFolder
): Promise<string> {
  if (!cachedRootFolderId) {
    cachedRootFolderId = await findOrCreateFolder(accessToken, ROOT_DRIVE_FOLDER_NAME);
  }

  const subLabel = SUBFOLDER_LABELS[folder] || 'General';
  const cacheKey = `${cachedRootFolderId}:${subLabel}`;
  const cachedSub = cachedSubfolderIds.get(cacheKey);
  if (cachedSub) return cachedSub;

  const subId = await findOrCreateFolder(accessToken, subLabel, cachedRootFolderId);
  cachedSubfolderIds.set(cacheKey, subId);
  return subId;
}

/**
 * Uploads a compressed image Blob to the user's Google Drive inside "Servimotos Fotos/<folder>",
 * makes the newly created file publicly viewable (anyone with link -> reader), and returns a
 * permanent direct URL compatible with all devices and PDF invoices.
 */
export async function uploadBlobToGoogleDrive(
  blob: Blob,
  folder: StorageImageFolder,
  filenameBase: string
): Promise<string> {
  const accessToken = await ensureGoogleDriveAccessToken();
  const targetFolderId = await ensureTargetFolderId(accessToken, folder);

  const fileName = `${filenameBase}.jpg`;
  const metadata = {
    name: fileName,
    mimeType: blob.type || 'image/jpeg',
    parents: [targetFolderId],
  };

  const boundary = `servimotos_drive_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${blob.type || 'image/jpeg'}\r\n\r\n`;
  const closingPart = `\r\n--${boundary}--`;

  const multipartBody = new Blob([metadataPart, blob, closingPart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const uploaded = await driveFetchJson(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name',
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  const fileId = typeof uploaded?.id === 'string' ? uploaded.id.trim() : '';
  if (!fileId) {
    throw new Error('Google Drive no devolvió el identificador de la imagen subida.');
  }

  // Grant public read-only access to the newly uploaded product/workshop photo so it loads on all devices
  await driveFetchJson(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`,
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }
  );

  return `https://lh3.googleusercontent.com/d/${fileId}`;
}
