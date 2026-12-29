import { Product } from '../types';
import { formatProductVariantLabel, productHasVariants } from './productVariants';

export interface DuplicateSkuOwner {
  productId?: string;
  name: string;
  stock?: number;
  isVariant?: boolean;
  variantLabel?: string;
  matchedSku: string;
  inOrder?: boolean;
}

export interface FindDuplicateSkuOptions {
  excludeProductId?: string | null;
  extraReservedSkus?: Array<{ sku: string; name: string }>;
}

export function normalizeSkuKey(raw?: string | null): string {
  return (raw || '').trim().toLowerCase();
}

/**
 * Checks whether a SKU already exists anywhere in the product catalog
 * (top-level product SKUs AND variant SKUs) or in optional extraReservedSkus
 * (such as items in the current purchase order).
 */
export function findDuplicateSkuOwner(
  products: Product[],
  rawSku?: string | null,
  options: FindDuplicateSkuOptions = {}
): DuplicateSkuOwner | null {
  const clean = normalizeSkuKey(rawSku);
  if (!clean) return null;

  const { excludeProductId, extraReservedSkus = [] } = options;

  for (const p of products) {
    if (excludeProductId && p.id === excludeProductId) continue;

    if (normalizeSkuKey(p.sku) === clean) {
      return {
        productId: p.id,
        name: p.name,
        stock: p.stock,
        isVariant: false,
        matchedSku: (p.sku || '').trim(),
      };
    }

    if (productHasVariants(p) && Array.isArray(p.variants)) {
      const matchedVariant = p.variants.find((v) => normalizeSkuKey(v.sku) === clean);
      if (matchedVariant) {
        const variantLabel = formatProductVariantLabel(matchedVariant) || undefined;
        return {
          productId: p.id,
          name: p.name,
          stock: matchedVariant.stock ?? p.stock,
          isVariant: true,
          variantLabel,
          matchedSku: (matchedVariant.sku || '').trim(),
        };
      }
    }
  }

  const reserved = extraReservedSkus.find((r) => normalizeSkuKey(r.sku) === clean);
  if (reserved) {
    return {
      name: reserved.name,
      inOrder: true,
      matchedSku: (reserved.sku || '').trim(),
    };
  }

  return null;
}

export function isSkuTaken(
  products: Product[],
  rawSku?: string | null,
  options: FindDuplicateSkuOptions = {}
): boolean {
  return Boolean(findDuplicateSkuOwner(products, rawSku, options));
}

export function formatDuplicateSkuMessage(
  rawSku: string,
  owner: DuplicateSkuOwner,
  isVariantInput = false
): string {
  const trimmed = (rawSku || '').trim();
  const label = isVariantInput ? 'SKU de variante' : 'código SKU';

  if (owner.inOrder) {
    return `⚠️ El ${label} "${trimmed}" ya está en otro repuesto de esta misma orden (${owner.name}). No se permiten códigos repetidos.`;
  }

  if (owner.isVariant) {
    const varDesc = owner.variantLabel ? ` (variante ${owner.variantLabel})` : ' (variante)';
    return `⚠️ El ${label} "${trimmed}" ya está registrado en "${owner.name}"${varDesc} • Stock: ${owner.stock ?? 0}. No se permiten códigos repetidos.`;
  }

  return `⚠️ El ${label} "${trimmed}" ya está registrado en el inventario ("${owner.name}" • Stock: ${owner.stock ?? 0}). No se permiten códigos repetidos.`;
}

export function generateUniqueRandomSku(products: Product[], prefix = 'REP'): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    const candidate = `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
    if (!isSkuTaken(products, candidate)) {
      return candidate;
    }
  }
  const fallbackBase = `${prefix}-${Date.now().toString().slice(-6)}`;
  let candidate = fallbackBase;
  let counter = 1;
  while (isSkuTaken(products, candidate)) {
    candidate = `${fallbackBase}-${counter++}`;
  }
  return candidate;
}
