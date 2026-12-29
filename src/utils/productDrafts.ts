/**
 * Helpers for lightweight localStorage product drafts.
 * Drafts never touch active inventory, Firestore, or the public catalog.
 */

export type ProductDraftNamespace =
  | 'draft_inventory_new_v1'
  | 'draft_pos_quick_new_v1';

export interface ProductDraftSummary {
  name: string;
  sku: string;
  savedAt: string;
  variantCount: number;
  strippedImagesCount: number;
  hasPrice: boolean;
}

const MAX_DRAFT_JSON_BYTES = 240 * 1024;

export function getScopedDraftKey(
  namespace: ProductDraftNamespace,
  userId?: string | null
): string {
  const safeUser = (userId || 'anon')
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .slice(0, 48);
  return `${namespace}_${safeUser || 'anon'}`;
}

export function isBase64DataImage(val: unknown): val is string {
  return typeof val === 'string' && val.trim().toLowerCase().startsWith('data:image/');
}

/**
 * Recursively removes base64 `data:image/*` strings so heavy images are never
 * written to localStorage, while preserving remote/HTTP/Firebase URLs.
 */
export function stripBase64FromDraft<T>(value: T): {
  cleaned: T;
  strippedCount: number;
} {
  let strippedCount = 0;

  const walk = (node: unknown): unknown => {
    if (typeof node === 'string') {
      if (isBase64DataImage(node)) {
        strippedCount += 1;
        return '';
      }
      return node;
    }
    if (Array.isArray(node)) {
      const nextArr = node
        .map((item) => walk(item))
        .filter((item, idx) => {
          // Drop emptied image slots that originally held a base64 image
          if (item === '' && isBase64DataImage(node[idx])) return false;
          return true;
        });
      return nextArr;
    }
    if (node && typeof node === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        out[k] = walk(v);
      }
      return out;
    }
    return node;
  };

  return {
    cleaned: walk(value) as T,
    strippedCount,
  };
}

export function estimateJsonBytes(value: unknown): number {
  try {
    const json = JSON.stringify(value);
    return typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(json).length
      : json.length;
  } catch {
    return 0;
  }
}

export function isDraftPayloadWithinLimit(value: unknown): boolean {
  return estimateJsonBytes(value) <= MAX_DRAFT_JSON_BYTES;
}

export function removeDraftKey(key?: string | null): void {
  if (!key || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function readInventoryDraftSummary(key?: string | null): ProductDraftSummary | null {
  if (!key || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      formData?: {
        name?: string;
        sku?: string;
        barcode?: string;
        description?: string;
        brand?: string;
        compatibility?: string;
        warehouseLocation?: string;
        invoiceDate?: string;
        costPrice?: number;
        salePrice?: number;
        salePriceRefUSD?: number;
        hasVariants?: boolean;
        variants?: unknown[];
        imageUrl?: string;
        imageUrls?: string[];
      };
      purchaseQuantity?: string;
      savedAt?: string;
      strippedImagesCount?: number;
    } | null;

    if (!parsed || typeof parsed !== 'object' || !parsed.formData) return null;
    const fd = parsed.formData;
    const variantCount = Array.isArray(fd.variants) ? fd.variants.length : 0;
    const hasPrice =
      Number(fd.costPrice) > 0 ||
      Number(fd.salePrice) > 0 ||
      Number(fd.salePriceRefUSD) > 0;
    const meaningful =
      Boolean((fd.name || '').trim()) ||
      Boolean((fd.sku || '').trim()) ||
      Boolean((fd.barcode || '').trim()) ||
      Boolean((fd.description || '').trim()) ||
      Boolean((fd.brand || '').trim()) ||
      Boolean((fd.compatibility || '').trim()) ||
      Boolean((fd.warehouseLocation || '').trim()) ||
      Boolean((fd.invoiceDate || '').trim()) ||
      hasPrice ||
      Boolean((fd.imageUrl || '').trim()) ||
      (Array.isArray(fd.imageUrls) && fd.imageUrls.length > 0) ||
      Boolean(fd.hasVariants) ||
      variantCount > 0 ||
      Number(parsed.purchaseQuantity) > 1;

    if (!meaningful) return null;

    return {
      name: (fd.name || '').trim(),
      sku: (fd.sku || '').trim(),
      savedAt: parsed.savedAt || '',
      variantCount,
      strippedImagesCount: Number(parsed.strippedImagesCount) || 0,
      hasPrice,
    };
  } catch {
    return null;
  }
}

export function readPosQuickDraftSummary(key?: string | null): ProductDraftSummary | null {
  if (!key || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      quickName?: string;
      quickSku?: string;
      quickBrand?: string;
      quickCompatibility?: string;
      quickLocation?: string;
      quickPriceUSD?: number | '';
      quickCostUSD?: number | '';
      savedAt?: string;
    } | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const hasPrice = Number(parsed.quickPriceUSD) > 0 || Number(parsed.quickCostUSD) > 0;
    const meaningful =
      Boolean((parsed.quickName || '').trim()) ||
      Boolean((parsed.quickBrand || '').trim()) ||
      Boolean((parsed.quickCompatibility || '').trim()) ||
      Boolean((parsed.quickLocation || '').trim()) ||
      hasPrice;
    if (!meaningful) return null;
    return {
      name: (parsed.quickName || '').trim(),
      sku: (parsed.quickSku || '').trim(),
      savedAt: parsed.savedAt || '',
      variantCount: 0,
      strippedImagesCount: 0,
      hasPrice,
    };
  } catch {
    return null;
  }
}

export function formatDraftSavedAt(iso?: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('es-VE', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '';
  }
}
