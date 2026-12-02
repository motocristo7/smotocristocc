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

function blobToBase64Payload(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo preparar la imagen para subirla a ImgBB.'));
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
      if (!base64) {
        reject(new Error('No se pudo codificar la imagen para ImgBB.'));
        return;
      }
      resolve(base64);
    };
    reader.readAsDataURL(blob);
  });
}

function buildFriendlyImgBBError(rawMessage: string): Error {
  const lower = (rawMessage || '').toLowerCase();

  if (lower.includes('imgbb_api_key') || lower.includes('secretos')) {
    return new Error(rawMessage);
  }
  if (lower.includes('abort') || lower.includes('timeout') || lower.includes('tardó')) {
    return new Error(
      'La subida a ImgBB tardó demasiado. Verifica tu conexión a internet e intenta nuevamente.'
    );
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return new Error(
      'Error de red al conectar con el servidor de subida de ImgBB. Verifica tu conexión e intenta nuevamente.'
    );
  }

  return new Error(
    rawMessage
      ? rawMessage.startsWith('No se pudo subir')
        ? rawMessage
        : `No se pudo subir la imagen a ImgBB: ${rawMessage}`
      : 'No se pudo subir la imagen a ImgBB.'
  );
}

/**
 * Queries the server-side status endpoint to confirm whether IMGBB_API_KEY is configured.
 */
export async function checkImgBBServerStatus(): Promise<boolean> {
  try {
    const res = await fetch('/api/upload-imgbb/status', { cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    return Boolean(data?.configured);
  } catch {
    return false;
  }
}

async function uploadBase64ToImgBB(
  base64Clean: string,
  folder: StorageImageFolder,
  safePrefix: string
): Promise<string> {
  const randomSuffix = Math.random().toString(36).slice(2, 7);
  const name = `${folder}_${safePrefix}_${Date.now()}_${randomSuffix}`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 32000);

  try {
    const response = await fetch('/api/upload-imgbb', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        imageBase64: base64Clean,
        name,
        folder,
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.success) {
      const apiMsg = data?.error || `HTTP ${response.status}`;
      throw buildFriendlyImgBBError(apiMsg);
    }

    const directUrl = typeof data?.url === 'string' ? data.url.trim() : '';
    if (!directUrl || !directUrl.startsWith('https://') || isBase64ImageUrl(directUrl)) {
      throw new Error('ImgBB no devolvió un enlace directo HTTPS válido para la imagen.');
    }

    return directUrl;
  } catch (err) {
    throw buildFriendlyImgBBError(err instanceof Error ? err.message : String(err || ''));
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/**
 * Compresses an image File to a JPEG Blob, sends it to the server-side ImgBB proxy
 * (/api/upload-imgbb -> https://api.imgbb.com/1/upload), and returns the direct data.url.
 * Never returns base64.
 */
export async function uploadImageToImgBB(
  file: File,
  folder: StorageImageFolder,
  filenamePrefix?: string,
  maxDimension = 1080,
  quality = 0.82
): Promise<string> {
  const blob = await compressImageFileToBlob(file, maxDimension, quality);
  const base64Clean = await blobToBase64Payload(blob);
  const safePrefix = sanitizeStoragePrefix(filenamePrefix);
  return uploadBase64ToImgBB(base64Clean, folder, safePrefix);
}

/**
 * Converts a legacy base64 Data URL and uploads it to ImgBB via /api/upload-imgbb,
 * returning its permanent HTTPS direct URL (data.url).
 */
export async function uploadDataUrlToImgBB(
  dataUrl: string,
  folder: StorageImageFolder,
  filenamePrefix?: string
): Promise<string> {
  if (!isBase64ImageUrl(dataUrl)) {
    return dataUrl;
  }

  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Formato de imagen base64 inválido.');
  }

  const safePrefix = sanitizeStoragePrefix(filenamePrefix);
  return uploadBase64ToImgBB(match[2], folder, safePrefix);
}

// Backwards-compatible aliases so every image uploader in the app seamlessly uses ImgBB
export const uploadImageToCloudinary = uploadImageToImgBB;
export const uploadDataUrlToCloudinary = uploadDataUrlToImgBB;
export const uploadImageToFirebaseStorage = uploadImageToImgBB;
export const uploadDataUrlToFirebaseStorage = uploadDataUrlToImgBB;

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
