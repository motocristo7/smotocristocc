import {
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { driveAuth as auth } from '../firebase';
import firebaseConfig from '../firebase-drive-oauth-config.json';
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

export class GoogleDriveAuthError extends Error {
  code: string;
  domain?: string;
  projectId?: string;

  constructor(
    message: string,
    code: string,
    extra?: { domain?: string; projectId?: string }
  ) {
    super(message);
    this.name = 'GoogleDriveAuthError';
    this.code = code;
    this.domain = extra?.domain;
    this.projectId = extra?.projectId;
  }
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
  if (currentGoogleUser?.email) {
    // Reuse the remembered Google account to avoid forcing the account chooser on every reconnect
    provider.setCustomParameters({
      login_hint: currentGoogleUser.email,
    });
  } else {
    provider.setCustomParameters({
      prompt: 'select_account',
    });
  }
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
    throw new GoogleDriveAuthError(
      'Ya hay una ventana de conexión con Google Drive abierta.',
      'auth/in-progress'
    );
  }

  try {
    isSigningIn = true;
    const provider = buildProvider();
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new GoogleDriveAuthError(
        'No se recibió el permiso de acceso a Google Drive. Intenta conectar nuevamente.',
        'auth/missing-token'
      );
    }

    currentGoogleUser = result.user;
    cachedAccessToken = credential.accessToken;
    // Standard Google OAuth access token lasts ~60 minutes; refresh conservatively at 55 minutes
    tokenExpiresAt = Date.now() + 55 * 60 * 1000;
    cachedRootFolderId = null;
    cachedSubfolderIds.clear();
    notifyListeners();

    return { user: result.user, accessToken: credential.accessToken };
  } catch (error: any) {
    if (error instanceof GoogleDriveAuthError) {
      throw error;
    }
    const code = String(error?.code || '');
    const currentDomain =
      typeof window !== 'undefined' ? window.location.hostname : '';
    const projectId = firebaseConfig.projectId || 'gen-lang-client-0304240287';

    if (code === 'auth/unauthorized-domain') {
      throw new GoogleDriveAuthError(
        `El dominio "${currentDomain}" aún no está autorizado en Firebase Authentication (proyecto ${projectId}). Agrégalo en Firebase Console → Authentication → Settings → Authorized domains, o abre la app desde la vista previa de AI Studio / smotocristocc.ai.studio.`,
        'auth/unauthorized-domain',
        { domain: currentDomain, projectId }
      );
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new GoogleDriveAuthError(
        'Cancelaste la conexión con Google Drive.',
        code
      );
    }
    if (code === 'auth/popup-blocked') {
      throw new GoogleDriveAuthError(
        'Tu navegador bloqueó la ventana emergente de Google. Permite ventanas emergentes para este sitio y vuelve a hacer clic en «Iniciar sesión con Google Drive».',
        code
      );
    }
    throw new GoogleDriveAuthError(
      error?.message || 'No se pudo conectar con Google Drive. Intenta nuevamente.',
      code || 'auth/unknown'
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
  // Called synchronously before image compression so browsers preserve the user gesture when selecting a photo
  try {
    const { accessToken } = await signInWithGoogleDrive();
    return accessToken;
  } catch (error: any) {
    if (error instanceof GoogleDriveAuthError && error.code === 'auth/popup-blocked') {
      throw new GoogleDriveAuthError(
        'Tu navegador bloqueó la reconexión automática. Haz clic en el botón «Reconectar con Google Drive» y luego selecciona la foto.',
        'auth/popup-blocked'
      );
    }
    throw error;
  }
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

async function grantPublicReadPermission(fileOrFolderId: string, accessToken: string): Promise<void> {
  await driveFetchJson(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileOrFolderId)}/permissions`,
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
}

async function ensureTargetFolderId(
  accessToken: string,
  folder: StorageImageFolder
): Promise<string> {
  if (!cachedRootFolderId) {
    cachedRootFolderId = await findOrCreateFolder(accessToken, ROOT_DRIVE_FOLDER_NAME);
    // Ensure root folder is publicly readable so all child photos inherit public access automatically
    grantPublicReadPermission(cachedRootFolderId, accessToken).catch(() => {});
  }

  const subLabel = SUBFOLDER_LABELS[folder] || 'General';
  const cacheKey = `${cachedRootFolderId}:${subLabel}`;
  const cachedSub = cachedSubfolderIds.get(cacheKey);
  if (cachedSub) return cachedSub;

  const subId = await findOrCreateFolder(accessToken, subLabel, cachedRootFolderId);
  grantPublicReadPermission(subId, accessToken).catch(() => {});
  cachedSubfolderIds.set(cacheKey, subId);
  return subId;
}

/**
 * Fetches an image Blob directly from Google Drive API v3 using the active OAuth token (CORS-safe),
 * allowing PDF generation to embed Drive photos even when the file has restricted sharing.
 */
export async function fetchGoogleDriveFileBlobAuthenticated(fileId: string): Promise<Blob | null> {
  const token = getGoogleDriveAccessToken();
  if (!token || !fileId) return null;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        }
      );
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob || blob.size === 0) return null;
      return blob;
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

/**
 * Best-effort helper to make an app-accessible Google Drive file publicly viewable so future PDFs and storefront views load it without login.
 */
export async function tryMakeGoogleDriveFilePublic(fileId: string): Promise<boolean> {
  const token = getGoogleDriveAccessToken();
  if (!token || !fileId) return false;
  try {
    await grantPublicReadPermission(fileId, token);
    return true;
  } catch {
    return false;
  }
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

  const isPdf = blob.type === 'application/pdf';
  const mimeType = isPdf ? 'application/pdf' : blob.type || 'image/jpeg';
  const ext = isPdf
    ? 'pdf'
    : mimeType === 'image/webp'
    ? 'webp'
    : mimeType === 'image/png'
    ? 'png'
    : 'jpg';
  const fileName = `${filenameBase}.${ext}`;
  const metadata = {
    name: fileName,
    mimeType,
    parents: [targetFolderId],
  };

  const boundary = `servimotos_drive_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n`;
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
    throw new Error(
      isPdf
        ? 'Google Drive no devolvió el identificador del PDF subido.'
        : 'Google Drive no devolvió el identificador de la imagen subida.'
    );
  }

  // Grant public read-only access (with 1 automatic retry) so it loads on all devices and PDFs
  try {
    await grantPublicReadPermission(fileId, accessToken);
  } catch {
    await new Promise((r) => setTimeout(r, 400));
    await grantPublicReadPermission(fileId, accessToken);
  }

  if (isPdf) {
    return `https://drive.google.com/file/d/${fileId}/view?usp=sharing#pdf`;
  }

  return `https://lh3.googleusercontent.com/d/${fileId}`;
}
