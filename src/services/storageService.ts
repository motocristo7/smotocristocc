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
  const envCloudName =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_CLOUDINARY_CLOUD_NAME
      ? String(import.meta.env.VITE_CLOUDINARY_CLOUD_NAME).trim()
      : '';
  const envUploadPreset =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_CLOUDINARY_UPLOAD_PRESET
      ? String(import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET).trim()
      : '';

  return {
    cloudName: runtimeCloudinaryConfig.cloudName || envCloudName,
    uploadPreset: runtimeCloudinaryConfig.uploadPreset || envUploadPreset,
  };
}

export function isCloudinaryConfigured(): boolean {
  const { cloudName, uploadPreset } = getCloudinaryConfig();
  return Boolean(cloudName && uploadPreset);
}

export function isBase64ImageUrl(url?: unknown): boolean {
  return typeof url === 'string' && url.trim().toLowerCase().startsWith('data:image/');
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
 * Never produces or stores a base64 Data URL.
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

function buildFriendlyCloudinaryError(rawMessage: string, status?: number): Error {
  const lower = (rawMessage || '').toLowerCase();

  if (lower.includes('whitelisted for unsigned') || lower.includes('must be whitelisted')) {
    return new Error(
      'Tu Upload Preset en Cloudinary está en modo "Signed". Cámbialo a "Unsigned" (Sin firma) en Cloudinary → Settings → Upload → Upload presets.'
    );
  }
  if (lower.includes('upload preset not found') || lower.includes('preset not found')) {
    return new Error(
      'No se encontró ese Upload Preset en Cloudinary. Verifica que el nombre esté escrito exactamente igual en Ajustes.'
    );
  }
  if (lower.includes('invalid cloud_name') || lower.includes('cloud_name') || status === 404) {
    return new Error(
      'El Cloud Name de Cloudinary no es válido. Verifícalo en tu panel de Cloudinary y guárdalo en Ajustes.'
    );
  }
  if (lower.includes('abort') || lower.includes('timeout')) {
    return new Error(
      'La subida a Cloudinary tardó demasiado. Verifica tu conexión a internet e intenta nuevamente.'
    );
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return new Error(
      'Error de red al conectar con Cloudinary. Verifica tu conexión a internet e intenta nuevamente.'
    );
  }

  return new Error(
    rawMessage
      ? `No se pudo subir la imagen a Cloudinary: ${rawMessage}`
      : 'No se pudo subir la imagen a Cloudinary.'
  );
}

async function uploadBlobToCloudinary(
  blob: Blob,
  folder: StorageImageFolder,
  safePrefix: string,
  ext: string
): Promise<string> {
  const { cloudName, uploadPreset } = getCloudinaryConfig();

  if (!cloudName || !uploadPreset) {
    throw new Error(
      'Falta configurar Cloudinary. Ve a Ajustes → Almacenamiento de Imágenes (Cloudinary) e ingresa tu Cloud Name y tu Upload Preset público (Unsigned).'
    );
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  const fileName = `${safePrefix}_${Date.now()}_${randomSuffix}.${ext}`;

  const formData = new FormData();
  formData.append('file', blob, fileName);
  formData.append('upload_preset', uploadPreset);
  formData.append('folder', `servimotos/${folder}`);

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const apiMsg = data?.error?.message || `HTTP ${response.status}`;
      throw buildFriendlyCloudinaryError(apiMsg, response.status);
    }

    const secureUrl = typeof data?.secure_url === 'string' ? data.secure_url.trim() : '';
    if (!secureUrl || isBase64ImageUrl(secureUrl)) {
      throw new Error('Cloudinary no devolvió una URL HTTPS válida para la imagen.');
    }

    return secureUrl;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Tu Upload Preset')) throw err;
    if (err instanceof Error && err.message.startsWith('No se encontró')) throw err;
    if (err instanceof Error && err.message.startsWith('El Cloud Name')) throw err;
    if (err instanceof Error && err.message.startsWith('Falta configurar Cloudinary')) throw err;
    if (err instanceof Error && err.message.startsWith('No se pudo subir la imagen a Cloudinary')) throw err;
    throw buildFriendlyCloudinaryError(err instanceof Error ? err.message : String(err || ''));
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/**
 * Compresses an image File to a JPEG Blob, uploads it directly to Cloudinary
 * using the configured public unsigned upload preset, and returns its permanent HTTPS CDN URL.
 * Never returns base64.
 */
export async function uploadImageToCloudinary(
  file: File,
  folder: StorageImageFolder,
  filenamePrefix?: string,
  maxDimension = 1080,
  quality = 0.82
): Promise<string> {
  const blob = await compressImageFileToBlob(file, maxDimension, quality);
  const safePrefix = sanitizeStoragePrefix(filenamePrefix);
  return uploadBlobToCloudinary(blob, folder, safePrefix, 'jpg');
}

/**
 * Converts a legacy base64 Data URL into a Blob and uploads it to Cloudinary,
 * returning its permanent HTTPS CDN URL.
 */
export async function uploadDataUrlToCloudinary(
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
  const mimeType = match[1];
  const base64Data = match[2];
  const binaryStr = atob(base64Data);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
  const blob = new Blob([bytes], { type: mimeType });

  const safePrefix = sanitizeStoragePrefix(filenamePrefix);
  return uploadBlobToCloudinary(blob, folder, safePrefix, ext);
}

// Backwards-compatible aliases so existing callers seamlessly use Cloudinary
export const uploadImageToFirebaseStorage = uploadImageToCloudinary;
export const uploadDataUrlToFirebaseStorage = uploadDataUrlToCloudinary;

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
