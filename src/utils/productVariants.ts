import { Product, ProductVariant, productTracksInventory } from '../types';
import { getProductImages, normalizeImageUrl } from './imageUrl';
import {
  calculateProductPricing,
  ProductPricingAnalysis,
  round2 as round2Pricing,
} from './pricing';

const round2 = round2Pricing;
const round3 = (value: number): number => Math.round((Number(value) || 0) * 1000) / 1000;

export const VARIANT_SIZE_PRESETS: Array<{ group: string; sizes: string[] }> = [
  {
    group: 'Pistones / Anillos / Medidas',
    sizes: ['STD', '0.25', '0.50', '0.75', '1.00', '1.25', '1.50', '2.00'],
  },
  { group: 'Ropa y Cascos', sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Única'] },
  { group: 'Botas / Calzado', sizes: ['38', '39', '40', '41', '42', '43', '44'] },
];

export const VARIANT_COLOR_PRESETS: Array<{ name: string; hex: string }> = [
  { name: 'Negro', hex: '#111827' },
  { name: 'Blanco', hex: '#F8FAFC' },
  { name: 'Rojo', hex: '#DC2626' },
  { name: 'Azul', hex: '#2563EB' },
  { name: 'Azul Marino', hex: '#1E3A8A' },
  { name: 'Amarillo', hex: '#EAB308' },
  { name: 'Gris', hex: '#64748B' },
  { name: 'Verde', hex: '#16A34A' },
  { name: 'Naranja', hex: '#EA580C' },
  { name: 'Vinotinto', hex: '#7F1D1D' },
  { name: 'Dorado', hex: '#CA8A04' },
  { name: 'Plateado', hex: '#CBD5E1' },
  { name: 'Carbono', hex: '#27272A' },
];

export function guessColorHex(colorName?: string, explicitHex?: string): string | undefined {
  const cleanExplicit = (explicitHex || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleanExplicit)) {
    return cleanExplicit.toUpperCase();
  }
  const cleanColor = (colorName || '').trim().toLowerCase();
  if (!cleanColor) return undefined;

  const exact = VARIANT_COLOR_PRESETS.find((p) => p.name.toLowerCase() === cleanColor);
  if (exact) return exact.hex;

  const partial = VARIANT_COLOR_PRESETS.find(
    (p) =>
      cleanColor.includes(p.name.toLowerCase()) || p.name.toLowerCase().includes(cleanColor)
  );
  return partial?.hex;
}

export function createVariantId(
  size?: string,
  color?: string,
  customLabel?: string,
  uniqueSeed?: string
): string {
  const slug = [size, color, customLabel]
    .map((part) =>
      (part || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    )
    .filter(Boolean)
    .join('_');
  const seed = uniqueSeed || Math.random().toString(36).slice(2, 6);
  return `var-${slug || 'item'}-${seed}`;
}

export function normalizeProductVariants(
  variants: ProductVariant[] | undefined | null
): ProductVariant[] {
  if (!Array.isArray(variants)) return [];
  const usedIds = new Set<string>();
  const normalized: ProductVariant[] = [];

  variants.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const size = (raw.size || '').trim();
    const color = (raw.color || '').trim();
    const customLabel = (raw.customLabel || '').trim();
    const sku = (raw.sku || '').trim();
    const barcode = (raw.barcode || '').trim();
    const invoiceDate = (raw.invoiceDate || '').trim();
    const supplierId = (raw.supplierId || '').trim();
    const supplierCode = (raw.supplierCode || '').trim().toUpperCase();
    const imageUrl = normalizeImageUrl((raw.imageUrl || '').trim());
    const rawStock = Number(raw.stock);
    const stock = Number.isFinite(rawStock) && rawStock > 0 ? round3(rawStock) : 0;
    const rawCostPrice = Number(raw.costPrice);
    const costPrice =
      Number.isFinite(rawCostPrice) && rawCostPrice > 0 ? round2(rawCostPrice) : undefined;
    const rawSalePrice = Number(raw.salePrice);
    const salePrice =
      Number.isFinite(rawSalePrice) && rawSalePrice > 0 ? round2(rawSalePrice) : undefined;
    const rawSalePriceRefUSD = Number(raw.salePriceRefUSD);
    const salePriceRefUSD =
      Number.isFinite(rawSalePriceRefUSD) && rawSalePriceRefUSD > 0
        ? round2(rawSalePriceRefUSD)
        : undefined;

    if (!size && !color && !customLabel && !sku && !barcode) {
      return;
    }

    let id = (raw.id || '').trim();
    if (!id || usedIds.has(id)) {
      id = createVariantId(size, color, customLabel, `${idx + 1}-${Date.now().toString(36).slice(-3)}`);
      while (usedIds.has(id)) {
        id = `${id}-${Math.random().toString(36).slice(2, 4)}`;
      }
    }
    usedIds.add(id);

    const colorHex = color ? guessColorHex(color, raw.colorHex) || '#64748B' : undefined;

    normalized.push({
      id,
      ...(size ? { size } : {}),
      ...(color ? { color, colorHex } : {}),
      ...(customLabel ? { customLabel } : {}),
      ...(sku ? { sku } : {}),
      ...(barcode ? { barcode } : {}),
      stock,
      ...(costPrice !== undefined ? { costPrice } : {}),
      ...(salePrice !== undefined ? { salePrice } : {}),
      ...(salePriceRefUSD !== undefined ? { salePriceRefUSD } : {}),
      ...(invoiceDate ? { invoiceDate } : {}),
      ...(supplierId ? { supplierId } : {}),
      ...(supplierCode ? { supplierCode } : {}),
      ...(imageUrl ? { imageUrl } : {}),
    });
  });

  return normalized;
}

export function productHasVariants(
  product?: Pick<Product, 'hasVariants' | 'variants'> | null
): boolean {
  return Boolean(
    product?.hasVariants && Array.isArray(product.variants) && product.variants.length > 0
  );
}

export function computeTotalVariantStock(
  variants: ProductVariant[] | undefined | null
): number {
  if (!Array.isArray(variants) || variants.length === 0) return 0;
  return round3(
    variants.reduce((sum, v) => sum + Math.max(0, Number(v?.stock) || 0), 0)
  );
}

export function getVariantById(
  product?: Pick<Product, 'hasVariants' | 'variants'> | null,
  variantId?: string
): ProductVariant | undefined {
  if (!variantId || !productHasVariants(product)) return undefined;
  return product!.variants!.find((v) => v.id === variantId);
}

export function getVariantOrProductStock(product: Product, variantId?: string): number {
  if (!productTracksInventory(product)) return 9999;
  if (productHasVariants(product)) {
    if (variantId) {
      const matched = getVariantById(product, variantId);
      return matched ? Math.max(0, Number(matched.stock) || 0) : 0;
    }
    return computeTotalVariantStock(product.variants);
  }
  return Math.max(0, Number(product.stock) || 0);
}

export function getVariantEffectiveUnitPrice(
  product: Pick<Product, 'salePrice'>,
  variant?: ProductVariant | null
): number {
  if (
    variant &&
    typeof variant.salePrice === 'number' &&
    Number.isFinite(variant.salePrice) &&
    variant.salePrice > 0
  ) {
    return variant.salePrice;
  }
  return Math.max(0, Number(product.salePrice) || 0);
}

export function getVariantEffectiveCostPrice(
  product: Pick<Product, 'costPrice'>,
  variant?: ProductVariant | null
): number {
  if (
    variant &&
    typeof variant.costPrice === 'number' &&
    Number.isFinite(variant.costPrice) &&
    variant.costPrice > 0
  ) {
    return variant.costPrice;
  }
  return Math.max(0, Number(product.costPrice) || 0);
}

export function getVariantEffectiveSalePriceRefUSD(
  product: Pick<Product, 'salePrice' | 'salePriceRefUSD'>,
  variant?: ProductVariant | null
): number {
  if (
    variant &&
    typeof variant.salePriceRefUSD === 'number' &&
    Number.isFinite(variant.salePriceRefUSD) &&
    variant.salePriceRefUSD > 0
  ) {
    return variant.salePriceRefUSD;
  }
  if (
    variant &&
    typeof variant.salePrice === 'number' &&
    Number.isFinite(variant.salePrice) &&
    variant.salePrice > 0
  ) {
    return variant.salePrice;
  }
  return Math.max(0, Number(product.salePriceRefUSD) || Number(product.salePrice) || 0);
}

export function getVariantPricingAnalysis(
  product: Pick<
    Product,
    | 'costPrice'
    | 'costCurrencyOrigin'
    | 'costPriceBs'
    | 'referenceCostUSD'
    | 'salePrice'
    | 'salePriceRefUSD'
    | 'salePriceBsBcv'
  >,
  variant: ProductVariant | null | undefined,
  bcvRate: number,
  usdtRate?: number
): ProductPricingAnalysis {
  if (!variant) {
    return calculateProductPricing(product, bcvRate, usdtRate);
  }
  const hasOwnCost =
    typeof variant.costPrice === 'number' &&
    Number.isFinite(variant.costPrice) &&
    variant.costPrice > 0;
  const effectiveCost = hasOwnCost ? variant.costPrice! : Math.max(0, Number(product.costPrice) || 0);
  const effectiveSale =
    typeof variant.salePrice === 'number' &&
    Number.isFinite(variant.salePrice) &&
    variant.salePrice > 0
      ? variant.salePrice
      : Math.max(0, Number(product.salePrice) || 0);
  const effectiveRefUSD =
    typeof variant.salePriceRefUSD === 'number' &&
    Number.isFinite(variant.salePriceRefUSD) &&
    variant.salePriceRefUSD > 0
      ? variant.salePriceRefUSD
      : typeof variant.salePrice === 'number' && variant.salePrice > 0
      ? undefined
      : product.salePriceRefUSD;

  return calculateProductPricing(
    {
      costPrice: effectiveCost,
      costCurrencyOrigin: hasOwnCost ? 'DIVISAS' : product.costCurrencyOrigin,
      costPriceBs: hasOwnCost ? undefined : product.costPriceBs,
      referenceCostUSD: hasOwnCost ? effectiveCost : product.referenceCostUSD,
      salePrice: effectiveSale,
      salePriceRefUSD: effectiveRefUSD,
      salePriceBsBcv: round2(effectiveSale * (Number(bcvRate) > 0 ? Number(bcvRate) : 1)),
    },
    bcvRate,
    usdtRate
  );
}

export function getAvailableProductVariants(
  product?: Pick<Product, 'hasVariants' | 'variants' | 'tracksInventory'> | null
): ProductVariant[] {
  if (!productHasVariants(product)) return [];
  const tracksInv = product?.tracksInventory !== false;
  return product!.variants!.filter((v) => !tracksInv || (Number(v.stock) || 0) > 0);
}

export function getProductVariantPriceRange(
  product?: Pick<
    Product,
    'hasVariants' | 'variants' | 'salePrice' | 'costPrice' | 'salePriceRefUSD' | 'tracksInventory'
  > | null,
  onlyInStock = false
): {
  minSaleUSD: number;
  maxSaleUSD: number;
  minCostUSD: number;
  maxCostUSD: number;
  minRefUSD: number;
  maxRefUSD: number;
  hasSalePriceRange: boolean;
  hasCostPriceRange: boolean;
} {
  const baseSale = Math.max(0, Number(product?.salePrice) || 0);
  const baseCost = Math.max(0, Number(product?.costPrice) || 0);
  const baseRef = Math.max(0, Number(product?.salePriceRefUSD) || baseSale);

  const sourceVariants = productHasVariants(product)
    ? onlyInStock
      ? getAvailableProductVariants(product)
      : product!.variants!
    : [];

  if (!product || sourceVariants.length === 0) {
    return {
      minSaleUSD: baseSale,
      maxSaleUSD: baseSale,
      minCostUSD: baseCost,
      maxCostUSD: baseCost,
      minRefUSD: baseRef,
      maxRefUSD: baseRef,
      hasSalePriceRange: false,
      hasCostPriceRange: false,
    };
  }

  const salePrices = sourceVariants.map((v) =>
    typeof v.salePrice === 'number' && Number.isFinite(v.salePrice) && v.salePrice > 0
      ? v.salePrice
      : baseSale
  );
  const costPrices = sourceVariants.map((v) =>
    typeof v.costPrice === 'number' && Number.isFinite(v.costPrice) && v.costPrice > 0
      ? v.costPrice
      : baseCost
  );
  const refPrices = sourceVariants.map((v, idx) =>
    typeof v.salePriceRefUSD === 'number' &&
    Number.isFinite(v.salePriceRefUSD) &&
    v.salePriceRefUSD > 0
      ? v.salePriceRefUSD
      : salePrices[idx]
  );

  const minSaleUSD = round2(Math.min(...salePrices));
  const maxSaleUSD = round2(Math.max(...salePrices));
  const minCostUSD = round2(Math.min(...costPrices));
  const maxCostUSD = round2(Math.max(...costPrices));
  const minRefUSD = round2(Math.min(...refPrices));
  const maxRefUSD = round2(Math.max(...refPrices));

  return {
    minSaleUSD,
    maxSaleUSD,
    minCostUSD,
    maxCostUSD,
    minRefUSD,
    maxRefUSD,
    hasSalePriceRange: maxSaleUSD - minSaleUSD > 0.005,
    hasCostPriceRange: maxCostUSD - minCostUSD > 0.005,
  };
}

const normalizeLabelToken = (str: string): string =>
  str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export function formatProductVariantLabel(
  variant?: Pick<ProductVariant, 'size' | 'color' | 'customLabel'> | null,
  sizeLabel?: string
): string {
  if (!variant) return '';
  const parts: string[] = [];
  const size = (variant.size || '').trim();
  const color = (variant.color || '').trim();
  const custom = (variant.customLabel || '').trim();

  if (size) {
    const cleanSizeLabel = (sizeLabel || '').trim();
    const isDefaultLabel =
      !cleanSizeLabel ||
      normalizeLabelToken(cleanSizeLabel) === 'medida / talla' ||
      normalizeLabelToken(cleanSizeLabel) === 'medida/talla';

    if (isDefaultLabel) {
      parts.push(/^talla\b/i.test(size) ? size : `Talla ${size}`);
    } else {
      const normSize = normalizeLabelToken(size);
      const normLabel = normalizeLabelToken(cleanSizeLabel);
      const alreadyPrefixed =
        normSize === normLabel ||
        normSize.startsWith(`${normLabel} `) ||
        normSize.startsWith(`${normLabel}:`) ||
        normSize.startsWith(`${normLabel}-`);
      parts.push(alreadyPrefixed ? size : `${cleanSizeLabel} ${size}`);
    }
  }
  if (color) {
    parts.push(color);
  }
  if (custom) {
    parts.push(custom);
  }
  return parts.join(' · ');
}

export function formatProductNameWithVariant(
  baseName: string,
  variantOrLabel?: ProductVariant | string | null,
  sizeLabel?: string
): string {
  const cleanName = (baseName || '').trim();
  const label =
    typeof variantOrLabel === 'string'
      ? variantOrLabel.trim()
      : formatProductVariantLabel(variantOrLabel, sizeLabel);
  if (!label) return cleanName;
  if (cleanName.endsWith(`(${label})`)) return cleanName;
  return `${cleanName} (${label})`;
}

export function getCartLineKey(productId: string, variantId?: string): string {
  return `${productId}::${variantId || ''}`;
}

export function getProductVariantDimensions(
  product?: Pick<Product, 'hasVariants' | 'variants' | 'tracksInventory'> | null,
  onlyInStock = false
): {
  sizes: string[];
  colors: Array<{ name: string; hex?: string }>;
  customLabels: string[];
  inStockCount: number;
  totalCount: number;
  summaryText: string;
} {
  if (!productHasVariants(product)) {
    return {
      sizes: [],
      colors: [],
      customLabels: [],
      inStockCount: 0,
      totalCount: 0,
      summaryText: '',
    };
  }
  const allVariants = product!.variants!;
  const tracksInv = product?.tracksInventory !== false;
  const variants = onlyInStock
    ? allVariants.filter((v) => !tracksInv || (Number(v.stock) || 0) > 0)
    : allVariants;

  const sizes: string[] = [];
  const sizeSeen = new Set<string>();
  const colors: Array<{ name: string; hex?: string }> = [];
  const colorSeen = new Set<string>();
  const customLabels: string[] = [];
  const customSeen = new Set<string>();
  let inStockCount = 0;

  allVariants.forEach((v) => {
    if (!tracksInv || (Number(v.stock) || 0) > 0) {
      inStockCount += 1;
    }
  });

  variants.forEach((v) => {
    const s = (v.size || '').trim();
    if (s && !sizeSeen.has(s.toLowerCase())) {
      sizeSeen.add(s.toLowerCase());
      sizes.push(s);
    }
    const c = (v.color || '').trim();
    if (c && !colorSeen.has(c.toLowerCase())) {
      colorSeen.add(c.toLowerCase());
      colors.push({ name: c, hex: v.colorHex || guessColorHex(c) });
    }
    const cl = (v.customLabel || '').trim();
    if (cl && !customSeen.has(cl.toLowerCase())) {
      customSeen.add(cl.toLowerCase());
      customLabels.push(cl);
    }
  });

  const summaryParts: string[] = [];
  if (sizes.length > 0) {
    summaryParts.push(
      sizes.length <= 4 ? `Tallas: ${sizes.join(', ')}` : `${sizes.length} tallas`
    );
  }
  if (colors.length > 0) {
    summaryParts.push(
      colors.length <= 3
        ? `Colores: ${colors.map((c) => c.name).join(', ')}`
        : `${colors.length} colores`
    );
  }
  if (customLabels.length > 0 && summaryParts.length === 0) {
    summaryParts.push(
      variants.length === 1 ? `1 opción` : `${variants.length} opciones`
    );
  }

  return {
    sizes,
    colors,
    customLabels,
    inStockCount,
    totalCount: variants.length,
    summaryText: summaryParts.join(' · '),
  };
}

export function doesProductVariantMatchQuery(
  product: Product,
  queryLower: string,
  onlyInStock = false
): boolean {
  if (!queryLower || !productHasVariants(product)) return false;
  const variants = onlyInStock ? getAvailableProductVariants(product) : product.variants!;
  return variants.some(
    (v) =>
      (v.size && v.size.toLowerCase().includes(queryLower)) ||
      (v.color && v.color.toLowerCase().includes(queryLower)) ||
      (v.customLabel && v.customLabel.toLowerCase().includes(queryLower)) ||
      (v.sku && v.sku.toLowerCase().includes(queryLower)) ||
      (v.barcode && v.barcode.toLowerCase().includes(queryLower))
  );
}

export function getProductVariantSkus(
  product?: Pick<Product, 'hasVariants' | 'variants'> | null
): string[] {
  if (!productHasVariants(product)) return [];
  const skus: string[] = [];
  const seen = new Set<string>();
  product!.variants!.forEach((v) => {
    const clean = (v.sku || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    skus.push(clean);
  });
  return skus;
}

export function getProductDisplaySkuSummary(
  product?: Pick<Product, 'sku' | 'hasVariants' | 'variants'> | null
): string {
  if (!product) return '';
  if (!productHasVariants(product)) return (product.sku || '').trim();
  const skus = getProductVariantSkus(product);
  if (skus.length === 0) return 'Por variante';
  if (skus.length <= 3) return skus.join(', ');
  return `${skus.slice(0, 2).join(', ')} (+${skus.length - 2})`;
}

export function getProductVariantBarcodes(
  product?: Pick<Product, 'hasVariants' | 'variants'> | null
): string[] {
  if (!productHasVariants(product)) return [];
  const barcodes: string[] = [];
  const seen = new Set<string>();
  product!.variants!.forEach((v) => {
    const clean = (v.barcode || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    barcodes.push(clean);
  });
  return barcodes;
}

export function getProductDisplayBarcodeSummary(
  product?: Pick<Product, 'barcode' | 'hasVariants' | 'variants'> | null
): string {
  if (!product) return '';
  if (!productHasVariants(product)) return (product.barcode || '').trim();
  const barcodes = getProductVariantBarcodes(product);
  if (barcodes.length === 0) return '';
  if (barcodes.length <= 2) return barcodes.join(', ');
  return `${barcodes.slice(0, 2).join(', ')} (+${barcodes.length - 2})`;
}

export function getPrimaryVariantForImage(
  product?: Pick<Product, 'hasVariants' | 'variants' | 'tracksInventory'> | null
): { variant: ProductVariant; index: number; isFallbackOutOfStock: boolean } | null {
  if (!product || !productHasVariants(product)) return null;
  const variants = product.variants!;
  const tracksInv = product.tracksInventory !== false;

  const firstInStockWithPhotoIdx = variants.findIndex(
    (v) => (!tracksInv || (Number(v.stock) || 0) > 0) && Boolean(normalizeImageUrl((v.imageUrl || '').trim()))
  );
  if (firstInStockWithPhotoIdx >= 0) {
    return {
      variant: variants[firstInStockWithPhotoIdx],
      index: firstInStockWithPhotoIdx,
      isFallbackOutOfStock: false,
    };
  }

  const firstAnyWithPhotoIdx = variants.findIndex((v) =>
    Boolean(normalizeImageUrl((v.imageUrl || '').trim()))
  );
  if (firstAnyWithPhotoIdx >= 0) {
    return {
      variant: variants[firstAnyWithPhotoIdx],
      index: firstAnyWithPhotoIdx,
      isFallbackOutOfStock: tracksInv && (Number(variants[firstAnyWithPhotoIdx].stock) || 0) <= 0,
    };
  }

  return null;
}

export function getVariantOrderedImages(
  product?: Pick<
    Product,
    'imageUrl' | 'imageUrls' | 'name' | 'category' | 'hasVariants' | 'variants' | 'tracksInventory'
  > | null,
  includeFallback = true,
  onlyInStock = false
): string[] {
  if (!product || !productHasVariants(product)) {
    return getProductImages(product, includeFallback, onlyInStock);
  }
  const result: string[] = [];
  const seen = new Set<string>();
  const tracksInv = product.tracksInventory !== false;
  const pushUrl = (raw?: string) => {
    const norm = normalizeImageUrl(raw);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    result.push(norm);
  };

  product.variants!.forEach((v) => {
    if (!tracksInv || (Number(v.stock) || 0) > 0) {
      pushUrl(v.imageUrl);
    }
  });
  if (!onlyInStock) {
    product.variants!.forEach((v) => {
      if (tracksInv && (Number(v.stock) || 0) <= 0) {
        pushUrl(v.imageUrl);
      }
    });
  }

  if (result.length === 0) {
    return getProductImages(
      {
        imageUrl: product.imageUrl,
        imageUrls: product.imageUrls,
        name: product.name,
        category: product.category,
      },
      includeFallback,
      onlyInStock
    );
  }

  return result;
}

export function syncProductPrimaryImagesFromVariants<T extends Product>(product: T): T {
  if (!productHasVariants(product)) return product;
  const tracksInv = product.tracksInventory !== false;
  const ordered: string[] = [];
  const seen = new Set<string>();
  const pushUrl = (raw?: string) => {
    const norm = normalizeImageUrl(raw);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    ordered.push(norm);
  };

  product.variants!.forEach((v) => {
    if (!tracksInv || (Number(v.stock) || 0) > 0) pushUrl(v.imageUrl);
  });
  product.variants!.forEach((v) => {
    if (tracksInv && (Number(v.stock) || 0) <= 0) pushUrl(v.imageUrl);
  });

  if (ordered.length === 0) return product;
  const prevUrls = Array.isArray(product.imageUrls) ? product.imageUrls : [];
  const sameUrls =
    product.imageUrl === ordered[0] &&
    prevUrls.length === ordered.length &&
    prevUrls.every((u, i) => u === ordered[i]);
  if (sameUrls) return product;

  return {
    ...product,
    imageUrl: ordered[0],
    imageUrls: ordered,
  };
}

export function getProductAllImages(
  product?: Pick<
    Product,
    'imageUrl' | 'imageUrls' | 'name' | 'category' | 'hasVariants' | 'variants' | 'tracksInventory'
  > | null,
  includeFallback = true,
  onlyInStock = false
): string[] {
  if (product && productHasVariants(product)) {
    return getVariantOrderedImages(product, includeFallback, onlyInStock);
  }
  return getProductImages(product, includeFallback, onlyInStock);
}

/**
 * Finds the variant whose normalized imageUrl matches the given gallery photo URL.
 * If multiple variants share the exact same image, preserves preferredVariantId when it also matches.
 */
export function findVariantForImageUrl(
  product?: Pick<Product, 'hasVariants' | 'variants' | 'tracksInventory'> | null,
  imageUrl?: string,
  onlyInStock = true,
  preferredVariantId?: string | null
): ProductVariant | undefined {
  if (!product || !productHasVariants(product) || !imageUrl) return undefined;
  const targetNorm = normalizeImageUrl(imageUrl);
  if (!targetNorm) return undefined;

  const tracksInv = product.tracksInventory !== false;
  const candidates = onlyInStock
    ? product.variants!.filter((v) => !tracksInv || (Number(v.stock) || 0) > 0)
    : product.variants!;

  const matches = candidates.filter((v) => normalizeImageUrl(v.imageUrl) === targetNorm);
  if (matches.length === 0) return undefined;

  if (preferredVariantId) {
    const kept = matches.find((v) => v.id === preferredVariantId);
    if (kept) return kept;
  }
  return matches[0];
}

export function applyVariantItemsStockDelta(
  product: Product,
  itemChanges: Array<{ variantId?: string; delta: number }>
): { updatedProduct: Product; changed: boolean } {
  if (!productTracksInventory(product) || itemChanges.length === 0) {
    return { updatedProduct: product, changed: false };
  }

  if (productHasVariants(product)) {
    const variants = product.variants!;
    const deltaByVariantId = new Map<string, number>();
    let fallbackUnscopedDelta = 0;

    itemChanges.forEach((ch) => {
      if (!ch || !Number.isFinite(ch.delta) || ch.delta === 0) return;
      if (ch.variantId && variants.some((v) => v.id === ch.variantId)) {
        deltaByVariantId.set(
          ch.variantId,
          round3((deltaByVariantId.get(ch.variantId) || 0) + ch.delta)
        );
      } else {
        fallbackUnscopedDelta = round3(fallbackUnscopedDelta + ch.delta);
      }
    });

    if (deltaByVariantId.size === 0 && fallbackUnscopedDelta === 0) {
      return { updatedProduct: product, changed: false };
    }

    let anyVariantModified = false;
    const nextVariants = variants.map((v, idx) => {
      const explicitDelta = deltaByVariantId.get(v.id) || 0;
      const legacyDelta = idx === 0 && deltaByVariantId.size === 0 ? fallbackUnscopedDelta : 0;
      const totalVDelta = round3(explicitDelta + legacyDelta);
      if (totalVDelta === 0) return v;
      const nextVarStock = Math.max(0, round3((Number(v.stock) || 0) + totalVDelta));
      if (nextVarStock !== v.stock) {
        anyVariantModified = true;
      }
      return { ...v, stock: nextVarStock };
    });

    const syncedTotalStock =
      deltaByVariantId.size > 0 || anyVariantModified
        ? computeTotalVariantStock(nextVariants)
        : Math.max(0, round3((Number(product.stock) || 0) + fallbackUnscopedDelta));

    if (!anyVariantModified && syncedTotalStock === product.stock) {
      return { updatedProduct: product, changed: false };
    }

    const nextProduct = syncProductPrimaryImagesFromVariants({
      ...product,
      variants: nextVariants,
      stock: syncedTotalStock,
    });

    return {
      updatedProduct: nextProduct,
      changed: true,
    };
  }

  const totalDelta = round3(
    itemChanges.reduce((sum, ch) => sum + (Number.isFinite(ch.delta) ? ch.delta : 0), 0)
  );
  if (totalDelta === 0) {
    return { updatedProduct: product, changed: false };
  }
  const nextStock = Math.max(0, round3((Number(product.stock) || 0) + totalDelta));
  if (nextStock === product.stock) {
    return { updatedProduct: product, changed: false };
  }
  return {
    updatedProduct: { ...product, stock: nextStock },
    changed: true,
  };
}
