import React from 'react';
import maletaParaMotoImg from '../assets/images/maleta_para_moto_1793720416522.jpg';
import brakeKitImg from '../assets/images/brake_kit_part_1793482050634.jpg';
import exhaustImg from '../assets/images/exhaust_system_part_1793482051770.jpg';
import helmetImg from '../assets/images/helmet_moto_part_1793482052443.jpg';
import upholsterySeatImg from '../assets/images/moto_upholstery_seat_1793482052580.jpg';
import heroWorkshopImg from '../assets/images/hero_moto_workshop_1793482050114.jpg';

/**
 * Bundled ES-imported product & storefront images so Vite always serves valid assets
 * across dev, ais-pre- preview, and production Vercel builds.
 */
export const PRESET_PRODUCT_IMAGES = {
  maletaParaMoto: maletaParaMotoImg,
  brakeKit: brakeKitImg,
  exhaust: exhaustImg,
  helmet: helmetImg,
  upholsterySeat: upholsterySeatImg,
  heroWorkshop: heroWorkshopImg,
};

const LEGACY_ASSET_PATH_MAP: Record<string, string> = {
  '/src/assets/images/maleta_para_moto_1793720416522.jpg': maletaParaMotoImg,
  '/src/assets/images/brake_kit_part_1793482050634.jpg': brakeKitImg,
  '/src/assets/images/exhaust_system_part_1793482051770.jpg': exhaustImg,
  '/src/assets/images/helmet_moto_part_1793482052443.jpg': helmetImg,
  '/src/assets/images/moto_upholstery_seat_1793482052580.jpg': upholsterySeatImg,
  '/src/assets/images/hero_moto_workshop_1793482050114.jpg': heroWorkshopImg,
};

/**
 * Extracts the first http(s) URL from a pasted string (handles accidental text around the link).
 */
export function extractFirstHttpUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0] : trimmed;
}

/**
 * Returns true if the URL points to a Google Drive folder rather than an individual file.
 */
export function isGoogleDriveFolderUrl(url?: string): boolean {
  if (!url) return false;
  return /drive\.google\.com\/(?:drive\/(?:u\/\d+\/)?)?folders\//i.test(url.trim());
}

/**
 * Extracts the optional Google Drive resourcekey parameter from older shared links.
 */
export function extractGoogleDriveResourceKey(url?: string): string | null {
  if (!url) return null;
  const match = url.trim().match(/[?&]resourcekey=([a-zA-Z0-9_-]+)/i);
  return match?.[1] || null;
}

/**
 * Extracts the file ID from any Google Drive sharing or viewing link.
 */
export function extractGoogleDriveId(url: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (isGoogleDriveFolderUrl(trimmed)) return null;

  // Pattern 0: /file/u/0/d/FILE_ID (multi-account Drive URL)
  const matchFileUD = trimmed.match(/\/file\/u\/\d+\/d\/([a-zA-Z0-9_-]{10,})/);
  if (matchFileUD && matchFileUD[1]) return matchFileUD[1];

  // Pattern 1: /file/d/FILE_ID
  const matchFileD = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (matchFileD && matchFileD[1]) return matchFileD[1];

  // Pattern 2: id=FILE_ID or &id=FILE_ID
  const matchIdParam = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (matchIdParam && matchIdParam[1]) return matchIdParam[1];

  // Pattern 3: /d/FILE_ID (googleusercontent or drive direct)
  const matchD = trimmed.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (matchD && matchD[1]) return matchD[1];

  return null;
}

/**
 * Returns true if the URL points to Google Drive
 */
export function isGoogleDriveUrl(url?: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return (
    lower.includes('drive.google.com') ||
    lower.includes('docs.google.com') ||
    lower.includes('drive.usercontent.google.com') ||
    lower.includes('googleusercontent.com')
  );
}

/**
 * Converts any Google Drive view/share link to a clean direct URL (preserving resourcekey if present),
 * and maps legacy /src/assets/images/... string paths to Vite-bundled asset URLs.
 */
export function normalizeImageUrl(url?: string): string {
  if (!url) return '';
  const trimmed = extractFirstHttpUrl(url);
  if (!trimmed) return '';

  if (LEGACY_ASSET_PATH_MAP[trimmed]) {
    return LEGACY_ASSET_PATH_MAP[trimmed];
  }

  // Map legacy Vite build-hashed preset filenames (e.g. /assets/brake_kit_part_1793482050634-DvKvCFva.jpg)
  // back to the current build's bundled ES asset so old saved records never 404
  if (trimmed.startsWith('/assets/')) {
    const lowerPath = trimmed.toLowerCase();
    if (lowerPath.includes('maleta_para_moto')) return maletaParaMotoImg;
    if (lowerPath.includes('brake_kit_part')) return brakeKitImg;
    if (lowerPath.includes('exhaust_system_part')) return exhaustImg;
    if (lowerPath.includes('helmet_moto_part')) return helmetImg;
    if (lowerPath.includes('moto_upholstery_seat')) return upholsterySeatImg;
    if (lowerPath.includes('hero_moto_workshop')) return heroWorkshopImg;
  }

  if (isGoogleDriveUrl(trimmed)) {
    const fileId = extractGoogleDriveId(trimmed);
    if (fileId) {
      const resourceKey = extractGoogleDriveResourceKey(trimmed);
      if (resourceKey) {
        return `https://drive.google.com/uc?export=view&id=${fileId}&resourcekey=${encodeURIComponent(resourceKey)}`;
      }
      return `https://lh3.googleusercontent.com/d/${fileId}`;
    }
  }

  return trimmed;
}

/**
 * Returns true if the URL represents a PDF document (either a direct .pdf URL, a Drive PDF tagged #pdf, or data:application/pdf).
 */
export function isPdfAttachmentUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:application/pdf')) return true;
  if (trimmed.includes('#pdf') || /[?&](type|format)=pdf(&|#|$)/i.test(trimmed)) return true;
  const withoutHash = trimmed.split('#')[0];
  const withoutQuery = withoutHash.split('?')[0];
  return withoutQuery.endsWith('.pdf');
}

/**
 * Normalizes a shipping guide attachment URL (preserving PDF URLs instead of converting them to lh3 image URLs).
 */
export function normalizeGuideAttachmentUrl(url?: string): string {
  if (!url) return '';
  const trimmed = extractFirstHttpUrl(url);
  if (!trimmed) return '';

  if (isPdfAttachmentUrl(trimmed)) {
    if (isGoogleDriveUrl(trimmed)) {
      const fileId = extractGoogleDriveId(trimmed);
      if (fileId) {
        const resourceKey = extractGoogleDriveResourceKey(trimmed);
        const rk = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : '';
        return `https://drive.google.com/file/d/${fileId}/view?usp=sharing${rk}#pdf`;
      }
    }
    return trimmed;
  }

  return normalizeImageUrl(trimmed);
}

/**
 * Returns an iframe-embeddable preview URL for a PDF attachment.
 */
export function getGuidePdfPreviewUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (isGoogleDriveUrl(trimmed)) {
    const fileId = extractGoogleDriveId(trimmed);
    if (fileId) {
      const resourceKey = extractGoogleDriveResourceKey(trimmed);
      const rk = resourceKey ? `?resourcekey=${encodeURIComponent(resourceKey)}` : '';
      return `https://drive.google.com/file/d/${fileId}/preview${rk}`;
    }
  }
  return trimmed;
}

/**
 * Returns a direct view/download URL suitable for opening a PDF or image guide in a new browser tab.
 */
export function getGuideDownloadOrViewUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (isGoogleDriveUrl(trimmed)) {
    const fileId = extractGoogleDriveId(trimmed);
    if (fileId) {
      const resourceKey = extractGoogleDriveResourceKey(trimmed);
      const rk = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : '';
      return `https://drive.google.com/file/d/${fileId}/view?usp=sharing${rk}`;
    }
  }
  return trimmed;
}

/**
 * Alternative Google Drive thumbnail endpoint in case the primary CDN encounters CORS/cookie issues
 */
export function getGoogleDriveThumbnailUrl(fileId: string, size = 1200, resourceKey?: string | null): string {
  const rk = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : '';
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w${size}${rk}`;
}

/**
 * Returns the browser-ready URL for rendering an image in <img> tags.
 * Routes Google Drive links through our same-origin /api/image-proxy so they load reliably
 * inside iframes and modern browsers without CORS, Referer 403, or third-party cookie blocks.
 */
export function getDisplayImageUrl(url?: string): string {
  const normalized = normalizeImageUrl(url);
  if (!normalized) return '';
  if (
    normalized.startsWith('data:') ||
    normalized.startsWith('blob:') ||
    normalized.startsWith('/')
  ) {
    return normalized;
  }
  if (isGoogleDriveUrl(normalized) || isGoogleDriveUrl(url)) {
    return `/api/image-proxy?url=${encodeURIComponent(normalized)}`;
  }
  return normalized;
}

/**
 * Ordered direct fallback candidates for Google Drive images if the same-origin proxy fails
 * (e.g. if the user is signed into Google for a non-public file, or on static hosting without Express).
 */
export function getGoogleDriveFallbackCandidates(rawUrl?: string, size = 1200): string[] {
  if (!rawUrl) return [];
  const driveId = extractGoogleDriveId(rawUrl);
  if (!driveId) return [];
  const resourceKey = extractGoogleDriveResourceKey(rawUrl);
  const rk = resourceKey ? `&resourcekey=${encodeURIComponent(resourceKey)}` : '';
  return [
    getGoogleDriveThumbnailUrl(driveId, size, resourceKey),
    `https://lh3.googleusercontent.com/d/${driveId}=w${size}`,
    `https://drive.usercontent.google.com/download?id=${driveId}&export=view${rk}`,
    `https://drive.google.com/uc?export=view&id=${driveId}${rk}`,
  ];
}

/**
 * Returns an always-available bundled category image when an external URL fails or is private.
 */
export function getFallbackProductImage(name?: string, category?: string): string {
  const lowerName = (name || '').toLowerCase();
  const lowerCat = (category || '').toLowerCase();

  if (lowerName.includes('maleta') || lowerName.includes('baul') || lowerName.includes('baúl')) {
    return maletaParaMotoImg;
  }
  if (lowerName.includes('casco') || lowerName.includes('helmet')) {
    return helmetImg;
  }
  if (
    lowerCat.includes('tapicer') ||
    lowerName.includes('forro') ||
    lowerName.includes('asiento') ||
    lowerName.includes('sillin') ||
    lowerName.includes('sillín')
  ) {
    return upholsterySeatImg;
  }
  if (
    lowerCat.includes('motor') ||
    lowerCat.includes('transmisi') ||
    lowerCat.includes('lubricante') ||
    lowerName.includes('escape') ||
    lowerName.includes('biela') ||
    lowerName.includes('bujia') ||
    lowerName.includes('bujía') ||
    lowerName.includes('cadena') ||
    lowerName.includes('aceite')
  ) {
    return exhaustImg;
  }
  return brakeKitImg;
}

/**
 * Resilient multi-step onError handler for product <img> tags:
 * 1) If Google Drive fails, try same-origin proxy + Drive fallback endpoints.
 * 2) Otherwise (or if all fail), switch cleanly to the Vite-bundled category image.
 */
export function handleProductImageError(
  e: React.SyntheticEvent<HTMLImageElement>,
  product?: { name?: string; category?: string; imageUrl?: string }
): void {
  const target = e.currentTarget;
  if (target.dataset.fallbackStep === 'done') return;

  let cursor = parseInt(target.dataset.fallbackStep || '0', 10) || 0;
  const sourceUrl = product?.imageUrl || target.src || '';

  if (isGoogleDriveUrl(sourceUrl) || isGoogleDriveUrl(target.src)) {
    const normalized = normalizeImageUrl(sourceUrl);
    const uniqueCandidates = Array.from(
      new Set([
        `/api/image-proxy?url=${encodeURIComponent(normalized)}`,
        ...getGoogleDriveFallbackCandidates(sourceUrl, 1000),
      ])
    ).filter(Boolean);

    const currentAttr = target.getAttribute('src') || '';
    while (cursor < uniqueCandidates.length) {
      const nextUrl = uniqueCandidates[cursor];
      cursor += 1;
      if (nextUrl !== currentAttr && nextUrl !== target.src) {
        target.dataset.fallbackStep = String(cursor);
        target.src = nextUrl;
        return;
      }
    }
  }

  target.dataset.fallbackStep = 'done';
  target.src = getFallbackProductImage(product?.name, product?.category);
}

export const MAX_PRODUCT_IMAGES = 6;

/**
 * Returns true if the URL is a legacy inline base64 Data URL.
 */
export function isEmbeddedImageUrl(url?: string): boolean {
  return Boolean(url && url.trim().toLowerCase().startsWith('data:image/'));
}

/**
 * Returns true if the URL is hosted on ImgBB CDN (i.ibb.co / ibb.co).
 */
export function isImgbbImageUrl(url?: string): boolean {
  if (!url) return false;
  const lower = url.trim().toLowerCase();
  return (
    lower.includes('i.ibb.co/') ||
    lower.includes('image.ibb.co/') ||
    lower.includes('ibb.co/')
  );
}

/**
 * Returns true if the URL is hosted on Cloudinary CDN.
 */
export function isCloudinaryImageUrl(url?: string): boolean {
  if (!url) return false;
  const lower = url.trim().toLowerCase();
  return lower.includes('res.cloudinary.com') || lower.includes('cloudinary.com');
}

/**
 * Returns true if the URL is hosted on Google Drive, ImgBB, Cloudinary, Firebase Storage, or the app's /uploads image server.
 */
export function isFirebaseStorageImageUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  const lower = trimmed.toLowerCase();
  return (
    isGoogleDriveUrl(trimmed) ||
    isImgbbImageUrl(trimmed) ||
    isCloudinaryImageUrl(trimmed) ||
    lower.includes('firebasestorage.googleapis.com') ||
    lower.includes('firebasestorage.app') ||
    lower.includes('storage.googleapis.com') ||
    trimmed.startsWith('/uploads/') ||
    lower.includes('/uploads/')
  );
}

/**
 * Returns true if the URL is a stale Vite build-hashed /assets/... path that does not match a current bundled asset.
 */
export function isStaleViteAssetUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith('/assets/')) return false;
  const normalized = normalizeImageUrl(trimmed);
  if (Object.values(PRESET_PRODUCT_IMAGES).includes(normalized)) return true;
  return /\/assets\/.+-[A-Za-z0-9_-]{6,}\.(jpg|jpeg|png|webp|gif)$/i.test(trimmed);
}

/**
 * Returns true if the URL is one of the built-in bundled fallback placeholder assets.
 */
export function isPresetFallbackImageUrl(url?: string): boolean {
  if (!url) return false;
  const norm = normalizeImageUrl(url);
  return Object.values(PRESET_PRODUCT_IMAGES).includes(norm);
}

/**
 * Returns true if the URL is a real uploaded photo hosted on Cloudinary / cloud storage (or legacy embedded photo).
 */
export function isUploadedImageUrl(url?: string): boolean {
  if (!url) return false;
  return isFirebaseStorageImageUrl(url) || isEmbeddedImageUrl(url);
}

/**
 * Collects all normalized unique images of a product.
 * When a product has variants enabled, photos come strictly from its variants ordered
 * top-to-bottom (available variants first, then out-of-stock variants so the next variant
 * takes over automatically when the first one sells out). Legacy general images are only
 * used if no variant has a photo yet.
 */
export function getProductImages(
  product?: {
    imageUrl?: string;
    imageUrls?: string[];
    name?: string;
    category?: string;
    hasVariants?: boolean;
    variants?: Array<{ imageUrl?: string; stock?: number }>;
    tracksInventory?: boolean;
  } | null,
  includeFallback = true,
  onlyInStock = false
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  const pushUrl = (raw?: string) => {
    const norm = normalizeImageUrl(raw);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    result.push(norm);
  };

  if (product) {
    const usesVariants = Boolean(
      product.hasVariants && Array.isArray(product.variants) && product.variants.length > 0
    );
    if (usesVariants) {
      const tracksInv = product.tracksInventory !== false;
      const inStockVariants = product.variants!.filter(
        (v) => !tracksInv || (Number(v?.stock) || 0) > 0
      );
      inStockVariants.forEach((v) => pushUrl(v?.imageUrl));
      if (!onlyInStock) {
        const outOfStockVariants = product.variants!.filter(
          (v) => tracksInv && (Number(v?.stock) || 0) <= 0
        );
        outOfStockVariants.forEach((v) => pushUrl(v?.imageUrl));
      }
    }

    if (result.length === 0) {
      if (Array.isArray(product.imageUrls) && product.imageUrls.length > 0) {
        // Preserve explicit ordering from imageUrls first, then include imageUrl if distinct
        product.imageUrls.forEach(pushUrl);
        pushUrl(product.imageUrl);
      } else {
        pushUrl(product.imageUrl);
      }
    }
  }

  if (result.length === 0 && includeFallback) {
    result.push(getFallbackProductImage(product?.name, product?.category));
  }

  return result;
}

/**
 * Returns true if the product has at least one real uploaded photo (Firebase Storage URL or legacy uploaded photo).
 */
export function hasAnyEmbeddedImage(
  product?: { imageUrl?: string; imageUrls?: string[] } | null
): boolean {
  if (!product) return false;
  if (isUploadedImageUrl(product.imageUrl)) return true;
  if (Array.isArray(product.imageUrls)) {
    return product.imageUrls.some((u) => isUploadedImageUrl(u));
  }
  return false;
}

/**
 * Returns true if the URL is an absolute http(s) URL that points to an external origin
 * (so <img> tags should include crossOrigin="anonymous").
 */
export function isExternalHttpUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (typeof window === 'undefined' || !window.location?.origin) return true;
  try {
    return new URL(trimmed).origin !== window.location.origin;
  } catch {
    return true;
  }
}

const normalizeLookupTextForImage = (raw?: string): string =>
  (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export interface SaleItemImageLookup {
  productId?: string;
  variantId?: string;
  sku?: string;
  name?: string;
  imageUrl?: string;
}

export interface ProductImageLookup {
  id: string;
  sku?: string;
  name?: string;
  imageUrl?: string;
  imageUrls?: string[];
  hasVariants?: boolean;
  variants?: Array<{ id?: string; sku?: string; imageUrl?: string }>;
}

/**
 * Finds the matching catalog product for a SaleItem, checking productId,
 * top-level SKU, variant SKU, and finally normalized name.
 */
export function findProductForSaleItemImage<T extends ProductImageLookup>(
  item: SaleItemImageLookup,
  catalog: T[] = []
): T | undefined {
  if (!catalog || catalog.length === 0) return undefined;

  if (item.productId) {
    const byId = catalog.find((p) => p.id === item.productId);
    if (byId) return byId;
  }

  const normSku = (item.sku || '').trim().toLowerCase();
  if (normSku && !normSku.startsWith('rep-ext-') && normSku !== 'man-obra') {
    const bySku = catalog.find(
      (p) =>
        (p.sku || '').trim().toLowerCase() === normSku ||
        (Array.isArray(p.variants) &&
          p.variants.some((v) => (v?.sku || '').trim().toLowerCase() === normSku))
    );
    if (bySku) return bySku;
  }

  const normName = normalizeLookupTextForImage(item.name);
  if (normName) {
    const byName = catalog.find((p) => normalizeLookupTextForImage(p.name) === normName);
    if (byName) return byName;
  }

  return undefined;
}

/**
 * Returns true if the URL is a real uploaded/custom photo (not a stale build asset or built-in preset fallback).
 */
export function isRealProductPhotoUrl(rawUrl?: string): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  if (isStaleViteAssetUrl(rawUrl)) return false;
  const norm = normalizeImageUrl(rawUrl);
  if (!norm) return false;
  return !isPresetFallbackImageUrl(norm);
}

/**
 * Resolves an ordered, deduplicated list of candidate photo URLs for a SaleItem/part row.
 * Prioritizes the item's own saved imageUrl and matched variant photo, then falls back to
 * the live catalog product's imageUrl, imageUrls[], and remaining variant photos.
 */
export function resolveSaleItemImageCandidates(
  item: SaleItemImageLookup,
  catalog: ProductImageLookup[] = []
): string[] {
  const realCandidates: string[] = [];
  const fallbackCandidates: string[] = [];
  const seen = new Set<string>();

  const pushCandidate = (raw?: string) => {
    if (!raw || !raw.trim()) return;
    if (isStaleViteAssetUrl(raw)) return;
    const norm = normalizeImageUrl(raw);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    if (isRealProductPhotoUrl(raw)) {
      realCandidates.push(norm);
    } else {
      fallbackCandidates.push(norm);
    }
  };

  // 1) Directly saved URL on the order/invoice item
  pushCandidate(item.imageUrl);

  // 2) Inventory backup lookup by productId / variant / SKU / name
  const matchedProduct = findProductForSaleItemImage(item, catalog);
  if (matchedProduct) {
    if (Array.isArray(matchedProduct.variants) && matchedProduct.variants.length > 0) {
      const normSku = (item.sku || '').trim().toLowerCase();
      const matchedVariant =
        (item.variantId
          ? matchedProduct.variants.find((v) => v?.id === item.variantId)
          : undefined) ||
        (normSku
          ? matchedProduct.variants.find((v) => (v?.sku || '').trim().toLowerCase() === normSku)
          : undefined);
      if (matchedVariant?.imageUrl) {
        pushCandidate(matchedVariant.imageUrl);
      }
    }

    pushCandidate(matchedProduct.imageUrl);
    if (Array.isArray(matchedProduct.imageUrls)) {
      matchedProduct.imageUrls.forEach((u) => pushCandidate(u));
    }
    if (Array.isArray(matchedProduct.variants)) {
      matchedProduct.variants.forEach((v) => pushCandidate(v?.imageUrl));
    }
  }

  return realCandidates.length > 0 ? realCandidates : fallbackCandidates;
}

/**
 * Returns the best single photo URL for a SaleItem/part row (or empty string if none exists).
 */
export function resolveSaleItemImageUrl(
  item: SaleItemImageLookup,
  catalog: ProductImageLookup[] = [],
  includePresetFallback = false
): string {
  const candidates = resolveSaleItemImageCandidates(item, catalog);
  if (candidates.length === 0) return '';
  if (!includePresetFallback && !isRealProductPhotoUrl(candidates[0])) return '';
  return candidates[0];
}

const MAX_PERSISTED_DATA_URL_LENGTH = 12_000;

/**
 * Ensures a SaleItem stores its resolved photo URL directly inside the item before persisting
 * to Sales or ServiceOrders. Skips oversized base64 Data URLs to keep Firestore documents compact.
 */
export function attachPersistedImageToSaleItem<T extends SaleItemImageLookup & { isService?: boolean }>(
  item: T,
  catalog: ProductImageLookup[] = []
): T {
  if (item.isService || (item.sku || '').trim().toUpperCase() === 'MAN-OBRA') {
    return item;
  }

  const currentValid =
    item.imageUrl &&
    item.imageUrl.trim() &&
    !isStaleViteAssetUrl(item.imageUrl) &&
    !isPresetFallbackImageUrl(item.imageUrl) &&
    (!isEmbeddedImageUrl(item.imageUrl) || item.imageUrl.length <= MAX_PERSISTED_DATA_URL_LENGTH)
      ? normalizeImageUrl(item.imageUrl)
      : '';

  if (currentValid) {
    return currentValid === item.imageUrl ? item : { ...item, imageUrl: currentValid };
  }

  const resolved = resolveSaleItemImageUrl(item, catalog, false);
  if (
    resolved &&
    (!isEmbeddedImageUrl(resolved) || resolved.length <= MAX_PERSISTED_DATA_URL_LENGTH)
  ) {
    return { ...item, imageUrl: resolved };
  }

  return item;
}

/**
 * Waits for every <img> element inside the given container (or document) to finish loading
 * (complete / onload / onerror) before printing or exporting, bounded by timeoutMs so a dead
 * remote host never blocks the print dialog indefinitely.
 */
export async function waitForImagesToLoad(
  container?: ParentNode | null,
  timeoutMs = 8000
): Promise<void> {
  if (typeof document === 'undefined') return;
  const root: ParentNode = container || document;
  const imgs = Array.from(root.querySelectorAll('img'));
  if (imgs.length === 0) return;

  const waitPromises = imgs.map(
    (img) =>
      new Promise<void>((resolve) => {
        const rawSrc = img.getAttribute('src') || img.src || '';
        if (!rawSrc) {
          resolve();
          return;
        }
        if (img.complete) {
          resolve();
          return;
        }
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          img.removeEventListener('load', finish);
          img.removeEventListener('error', finish);
          resolve();
        };
        img.addEventListener('load', finish, { once: true });
        img.addEventListener('error', finish, { once: true });
      })
  );

  await Promise.race([
    Promise.all(waitPromises),
    new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
  ]);
}


