import {
  uploadBlobToGoogleDrive,
  getGoogleDriveAuthState,
  ensureGoogleDriveAccessToken,
} from './googleDriveService';

export type StorageImageFolder =
  | 'products'
  | 'service-orders'
  | 'purchase-orders'
  | 'settings';

export interface CloudinaryConfig {
  cloudName: string;
  uploadPreset: string;
}

let runtimeCloudinaryConfig: CloudinaryConfig = {
  cloudName: '',
  uploadPreset: '',
};

export function setCloudinaryRuntimeConfig(config: {
  cloudName?: string;
  uploadPreset?: string;
}): void {
  runtimeCloudinaryConfig = {
    cloudName: typeof config.cloudName === 'string' ? config.cloudName.trim() : '',
    uploadPreset: typeof config.uploadPreset === 'string' ? config.uploadPreset.trim() : '',
  };
}

export function getCloudinaryConfig(): CloudinaryConfig {
  return runtimeCloudinaryConfig;
}

export function isCloudinaryConfigured(): boolean {
  return true;
}

export function isBase64ImageUrl(url?: unknown): boolean {
  return typeof url === 'string' && url.trim().toLowerCase().startsWith('data:image/');
}

export function isGoogleDriveImageUrl(url?: unknown): boolean {
  if (typeof url !== 'string') return false;
  const lower = url.trim().toLowerCase();
  return (
    lower.includes('drive.google.com') ||
    lower.includes('lh3.googleusercontent.com') ||
    lower.includes('drive.usercontent.google.com')
  );
}

export function isImgbbUrl(url?: unknown): boolean {
  if (typeof url !== 'string') return false;
  const lower = url.trim().toLowerCase();
  return (
    lower.includes('i.ibb.co/') ||
    lower.includes('image.ibb.co/') ||
    lower.includes('ibb.co/')
  );
}

export function isCloudinaryUrl(url?: unknown): boolean {
  if (typeof url !== 'string') return false;
  const lower = url.trim().toLowerCase();
  return lower.includes('res.cloudinary.com') || lower.includes('cloudinary.com');
}

export function isFirebaseStorageUrl(url?: unknown): boolean {
  if (typeof url !== 'string') return false;
  const lower = url.trim().toLowerCase();
  return (
    isGoogleDriveImageUrl(lower) ||
    isImgbbUrl(lower) ||
    isCloudinaryUrl(lower) ||
    lower.includes('firebasestorage.googleapis.com') ||
    lower.includes('firebasestorage.app') ||
    lower.includes('storage.googleapis.com')
  );
}

export function isServerUploadedImageUrl(url?: unknown): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return trimmed.startsWith('/uploads/') || trimmed.toLowerCase().includes('/uploads/');
}

function sanitizeStoragePrefix(raw?: string): string {
  const cleaned = (raw || 'img')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return cleaned || 'img';
}

/**
 * Resizes and compresses an image File directly into a JPEG Blob using an Object URL + Canvas.
 * Never persists base64 Data URLs in the database.
 */
export async function compressImageFileToBlob(
  file: File,
  maxDimension = 1080,
  quality = 0.82
): Promise<Blob> {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido (JPG, PNG o WebP).');
  }

  return new Promise<Blob>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    const cleanup = () => {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
    };

    img.onerror = () => {
      cleanup();
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    };

    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxDimension) / width));
            width = maxDimension;
          } else {
            width = Math.max(1, Math.round((width * maxDimension) / height));
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          reject(new Error('No se pudo procesar la imagen en el navegador.'));
          return;
        }

        // Fill white background so transparent PNG/WebP cutouts render cleanly in JPEG
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            cleanup();
            if (!blob) {
              reject(new Error('No se pudo comprimir la imagen para subirla.'));
              return;
            }
            resolve(blob);
          },
          'image/jpeg',
          quality
        );
      } catch (err) {
        cleanup();
        reject(err instanceof Error ? err : new Error('Error procesando la imagen.'));
      }
    };

    img.src = objectUrl;
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Formato de imagen base64 inválido.');
  }
  const mime = match[1];
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function checkImgBBServerStatus(): Promise<boolean> {
  return getGoogleDriveAuthState().connected;
}

/**
 * Compresses an image File to a JPEG Blob and uploads it directly to the user's Google Drive
 * inside "Servimotos Fotos/<folder>", returning its permanent public direct URL.
 * Works reliably in Venezuela and across all devices without datacenter IP blocks.
 */
export async function uploadImageToGoogleDrive(
  file: File,
  folder: StorageImageFolder,
  filenamePrefix?: string,
  maxDimension = 1080,
  quality = 0.82
): Promise<string> {
  await ensureGoogleDriveAccessToken();
  const blob = await compressImageFileToBlob(file, maxDimension, quality);
  const safePrefix = sanitizeStoragePrefix(filenamePrefix);
  const randomSuffix = Math.random().toString(36).slice(2, 7);
  const filenameBase = `${safePrefix}_${Date.now()}_${randomSuffix}`;
  return uploadBlobToGoogleDrive(blob, folder, filenameBase);
}

/**
 * Uploads an already-processed image File/Blob (e.g. standardized 1000×1000 WebP/JPG from
 * the photo studio) directly to Google Drive without resizing or double-recompressing it.
 */
export async function uploadPreprocessedImageToGoogleDrive(
  file: File | Blob,
  folder: StorageImageFolder,
  filenamePrefix?: string
): Promise<string> {
  await ensureGoogleDriveAccessToken();
  const safePrefix = sanitizeStoragePrefix(filenamePrefix);
  const randomSuffix = Math.random().toString(36).slice(2, 7);
  const filenameBase = `${safePrefix}_${Date.now()}_${randomSuffix}`;
  return uploadBlobToGoogleDrive(file, folder, filenameBase);
}

export function isPdfFile(file?: File | null): boolean {
  if (!file) return false;
  return (
    file.type === 'application/pdf' ||
    file.name.toLowerCase().trim().endsWith('.pdf')
  );
}

/**
 * Uploads either an image (compressed to JPEG) or a PDF document (uploaded directly as application/pdf)
 * to Google Drive inside "Servimotos Fotos/<folder>".
 */
export async function uploadImageOrPdfToGoogleDrive(
  file: File,
  folder: StorageImageFolder,
  filenamePrefix?: string,
  maxDimension = 1280,
  quality = 0.84
): Promise<string> {
  if (!file) {
    throw new Error('Selecciona una imagen (JPG, PNG, WebP) o un archivo PDF.');
  }

  if (isPdfFile(file)) {
    const maxPdfBytes = 20 * 1024 * 1024; // 20 MB
    if (file.size > maxPdfBytes) {
      throw new Error('El archivo PDF supera el límite de 20 MB. Comprímelo e intenta de nuevo.');
    }
    await ensureGoogleDriveAccessToken();
    const pdfBlob = new Blob([file], { type: 'application/pdf' });
    const safePrefix = sanitizeStoragePrefix(filenamePrefix);
    const randomSuffix = Math.random().toString(36).slice(2, 7);
    const filenameBase = `${safePrefix}_${Date.now()}_${randomSuffix}`;
    return uploadBlobToGoogleDrive(pdfBlob, folder, filenameBase);
  }

  if (file.type.startsWith('image/')) {
    return uploadImageToGoogleDrive(file, folder, filenamePrefix, maxDimension, quality);
  }

  throw new Error('Formato no soportado. Selecciona una imagen (JPG, PNG, WebP) o un PDF.');
}

/**
 * Converts a legacy base64 Data URL to a Blob and uploads it to Google Drive,
 * returning its permanent HTTPS direct URL.
 */
export async function uploadDataUrlToGoogleDrive(
  dataUrl: string,
  folder: StorageImageFolder,
  filenamePrefix?: string
): Promise<string> {
  if (!isBase64ImageUrl(dataUrl)) {
    return dataUrl;
  }

  await ensureGoogleDriveAccessToken();
  const blob = dataUrlToBlob(dataUrl);
  const safePrefix = sanitizeStoragePrefix(filenamePrefix);
  const randomSuffix = Math.random().toString(36).slice(2, 7);
  const filenameBase = `${safePrefix}_${Date.now()}_${randomSuffix}`;
  return uploadBlobToGoogleDrive(blob, folder, filenameBase);
}

// Backwards-compatible aliases so every image uploader in the app seamlessly uploads to Google Drive
export const uploadImageToImgBB = uploadImageToGoogleDrive;
export const uploadDataUrlToImgBB = uploadDataUrlToGoogleDrive;
export const uploadImageToCloudinary = uploadImageToGoogleDrive;
export const uploadDataUrlToCloudinary = uploadDataUrlToGoogleDrive;
export const uploadImageToFirebaseStorage = uploadImageToGoogleDrive;
export const uploadDataUrlToFirebaseStorage = uploadDataUrlToGoogleDrive;

/**
 * Recursively strips any base64 data:image/* strings from an object/array so base64
 * can never be written into Firestore, IndexedDB, or localStorage.
 */
export function stripBase64ImagesDeep<T>(input: T, depth = 0): T {
  if (depth > 6 || input === null || input === undefined) {
    return input;
  }

  if (typeof input === 'string') {
    return (isBase64ImageUrl(input) ? '' : input) as unknown as T;
  }

  if (Array.isArray(input)) {
    const out: unknown[] = [];
    for (let i = 0; i < input.length; i++) {
      const item = input[i];
      if (isBase64ImageUrl(item)) continue;
      out.push(stripBase64ImagesDeep(item, depth + 1));
    }
    return out as unknown as T;
  }

  if (typeof input === 'object') {
    const source = input as Record<string, unknown>;
    const copy: Record<string, unknown> = {};
    for (const key of Object.keys(source)) {
      const val = source[key];
      if (isBase64ImageUrl(val)) {
        copy[key] = '';
      } else {
        copy[key] = stripBase64ImagesDeep(val, depth + 1);
      }
    }
    return copy as T;
  }

  return input;
}
