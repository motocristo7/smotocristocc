import { fetchGoogleDriveFileBlobAuthenticated } from './googleDriveService';
import { extractGoogleDriveId, isGoogleDriveUrl } from '../utils/imageUrl';

export interface ExtractedShippingGuideInfo {
  guideNumber: string;
  agency: string;
  destination: string;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo para extraer la guía.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Sends a local PDF or image File/Blob to the server endpoint /api/extract-shipping-guide
 * to automatically extract the shipping guide tracking number, agency, and destination.
 */
export async function extractShippingGuideFromFile(
  file: Blob,
  overrideMimeType?: string
): Promise<ExtractedShippingGuideInfo> {
  const mimeType =
    overrideMimeType ||
    file.type ||
    ('name' in file && typeof (file as File).name === 'string' && (file as File).name.toLowerCase().endsWith('.pdf')
      ? 'application/pdf'
      : 'image/jpeg');

  const fileBase64 = await blobToBase64(file);

  const response = await fetch('/api/extract-shipping-guide', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileBase64, mimeType }),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) {
    throw new Error(
      data?.error || 'No se pudo extraer el número de guía del archivo.'
    );
  }

  return {
    guideNumber: typeof data.guideNumber === 'string' ? data.guideNumber.trim() : '',
    agency: typeof data.agency === 'string' ? data.agency.trim() : '',
    destination: typeof data.destination === 'string' ? data.destination.trim() : '',
  };
}

/**
 * Extracts the shipping guide tracking number from an already-uploaded guide URL
 * (e.g. a Google Drive PDF/image URL). Falls back to authenticated Drive download
 * if the Drive file requires OAuth access.
 */
export async function extractShippingGuideFromUrl(
  fileUrl: string
): Promise<ExtractedShippingGuideInfo> {
  const cleanUrl = (fileUrl || '').trim();
  if (!cleanUrl) {
    throw new Error('No hay ningún archivo de guía adjunto en esta orden.');
  }

  const response = await fetch('/api/extract-shipping-guide', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileUrl: cleanUrl }),
  });

  const data = await response.json().catch(() => null);
  if (response.ok && data?.success) {
    return {
      guideNumber: typeof data.guideNumber === 'string' ? data.guideNumber.trim() : '',
      agency: typeof data.agency === 'string' ? data.agency.trim() : '',
      destination: typeof data.destination === 'string' ? data.destination.trim() : '',
    };
  }

  // Fallback for private Google Drive files when the admin has an active Google Drive OAuth session
  if (isGoogleDriveUrl(cleanUrl)) {
    const driveId = extractGoogleDriveId(cleanUrl);
    if (driveId) {
      const authBlob = await fetchGoogleDriveFileBlobAuthenticated(driveId);
      if (authBlob) {
        const mime =
          authBlob.type ||
          (cleanUrl.toLowerCase().includes('#pdf') ? 'application/pdf' : 'image/jpeg');
        return extractShippingGuideFromFile(authBlob, mime);
      }
    }
  }

  throw new Error(
    data?.error || 'No se pudo leer el documento de la guía para extraer el número.'
  );
}
