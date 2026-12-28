// Utilidades para generar etiquetas térmicas de 50mm x 30mm a 300 DPI,
// incluyendo codificación de costo/precio en clave de letras, tamaños editables
// por sección y renderizado nítido de códigos de barra reales EAN-8, EAN-13 y Code 128B.

import { Product, PurchaseOrder, Supplier } from '../types';
import {
  encodeEan8Bits,
  encodeEan13Bits,
  isValidEan8,
  isValidEan13,
} from './codeGenerator';

export const LABEL_WIDTH_MM = 50;
export const LABEL_HEIGHT_MM = 30;
export const LABEL_DPI = 300;
export const LABEL_WIDTH_PX = Math.round((LABEL_WIDTH_MM / 25.4) * LABEL_DPI); // 591 px
export const LABEL_HEIGHT_PX = Math.round((LABEL_HEIGHT_MM / 25.4) * LABEL_DPI); // 354 px

/**
 * Configuración editable del tamaño de cada sección de la etiqueta (unidades en px a 300 DPI o %).
 */
export interface ThermalLabelLayoutConfig {
  headerSize: number;      // SKU · Fecha · Costo (14..32)
  descSize: number;        // Descripción del repuesto (16..40)
  barcodeHeight: number;   // Altura deseada de las barras (38..165)
  barcodeWidthPct: number; // Ancho máximo ocupado por el código (45..100%)
  barcodeTextSize: number; // Números/texto debajo del código (12..30)
  footerUbicSize: number;  // Ubicación en el pie izquierdo (14..32)
  footerRefSize: number;   // Precio Ref en el pie derecho (16..40)
}

export const DEFAULT_THERMAL_LABEL_LAYOUT: ThermalLabelLayoutConfig = {
  headerSize: 23,
  descSize: 27,
  barcodeHeight: 92,
  barcodeWidthPct: 86,
  barcodeTextSize: 20,
  footerUbicSize: 22,
  footerRefSize: 30,
};

const LAYOUT_STORAGE_KEY = 'servimotos_thermal_label_layout_v1';

const clampNum = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
};

export const sanitizeThermalLabelLayout = (
  raw?: Partial<ThermalLabelLayoutConfig> | null
): ThermalLabelLayoutConfig => ({
  headerSize: clampNum(raw?.headerSize, 14, 32, DEFAULT_THERMAL_LABEL_LAYOUT.headerSize),
  descSize: clampNum(raw?.descSize, 16, 40, DEFAULT_THERMAL_LABEL_LAYOUT.descSize),
  barcodeHeight: clampNum(raw?.barcodeHeight, 38, 165, DEFAULT_THERMAL_LABEL_LAYOUT.barcodeHeight),
  barcodeWidthPct: clampNum(raw?.barcodeWidthPct, 45, 100, DEFAULT_THERMAL_LABEL_LAYOUT.barcodeWidthPct),
  barcodeTextSize: clampNum(raw?.barcodeTextSize, 12, 30, DEFAULT_THERMAL_LABEL_LAYOUT.barcodeTextSize),
  footerUbicSize: clampNum(raw?.footerUbicSize, 14, 32, DEFAULT_THERMAL_LABEL_LAYOUT.footerUbicSize),
  footerRefSize: clampNum(raw?.footerRefSize, 16, 40, DEFAULT_THERMAL_LABEL_LAYOUT.footerRefSize),
});

export const loadThermalLabelLayout = (): ThermalLabelLayoutConfig => {
  if (typeof window === 'undefined') return { ...DEFAULT_THERMAL_LABEL_LAYOUT };
  try {
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_THERMAL_LABEL_LAYOUT };
    return sanitizeThermalLabelLayout(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_THERMAL_LABEL_LAYOUT };
  }
};

export const saveThermalLabelLayout = (layout: ThermalLabelLayoutConfig): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify(sanitizeThermalLabelLayout(layout))
    );
  } catch {
    // ignore storage quota errors
  }
};

/**
 * Tabla exacta de codificación de dígitos de costo/precio a letras (respeta mayúsculas y minúsculas).
 * 1=C, 2=R, 3=I, 4=S, 5=T, 6=O, 7=c, 8=E, 9=N, 0=t
 */
export const COST_CIPHER_MAP: Record<string, string> = {
  '1': 'C',
  '2': 'R',
  '3': 'I',
  '4': 'S',
  '5': 'T',
  '6': 'O',
  '7': 'c',
  '8': 'E',
  '9': 'N',
  '0': 't',
};

/**
 * Convierte un costo o precio numérico a su clave exacta en letras.
 * Ej: 12.50 -> "CR.Tt", 10 -> "Ct", 0 -> "t", 7.89 -> "c.EN".
 */
export const encodeCostToLetters = (cost?: number | null): string => {
  const num = Number(cost);
  if (!Number.isFinite(num) || num <= 0) return 't';
  const rounded = Math.round(num * 100) / 100;
  const isInteger = Math.abs(rounded - Math.round(rounded)) < 0.0001;
  const formatted = isInteger ? String(Math.round(rounded)) : rounded.toFixed(2);
  let out = '';
  for (const ch of formatted) {
    if (ch === '.' || ch === ',') {
      out += '.';
    } else if (COST_CIPHER_MAP[ch]) {
      out += COST_CIPHER_MAP[ch];
    }
  }
  return out || 't';
};

/**
 * Extrae únicamente el número final de un código de proveedor, sin ceros a la izquierda.
 * Ej: "PROV-009" -> "9", "PROV-020" -> "20", "PROV-105" -> "105", "PROV-000" -> "0", "" -> "".
 */
export const extractShortSupplierNumber = (rawCode?: string | null): string => {
  const clean = String(rawCode || '').trim();
  if (!clean) return '';
  const trailingMatch = clean.match(/(\d+)\s*$/);
  const digits = trailingMatch
    ? trailingMatch[1]
    : (() => {
        const allGroups = clean.match(/\d+/g);
        return allGroups && allGroups.length > 0 ? allGroups[allGroups.length - 1] : '';
      })();
  if (!digits) return '';
  return digits.replace(/^0+/, '') || '0';
};

export interface ResolvedLabelSupplier {
  supplierId?: string;
  supplierCode?: string;
  supplierName?: string;
  orderNumber?: string;
}

/**
 * Busca el proveedor asociado a la orden de compra más reciente de un repuesto o variante específica.
 */
export const findLatestProductSupplier = (
  product: Pick<Product, 'id' | 'sku' | 'variants'> | null | undefined,
  purchaseOrders?: PurchaseOrder[] | null,
  suppliers?: Supplier[] | null,
  variant?: { id?: string; sku?: string } | null
): ResolvedLabelSupplier | null => {
  if (!product || !Array.isArray(purchaseOrders) || purchaseOrders.length === 0) {
    return null;
  }

  const productId = (product.id || '').trim();
  const variantId = (variant?.id || '').trim();
  const variantSku = (variant?.sku || '').trim().toUpperCase();

  const skuSet = new Set<string>();
  if (product.sku && product.sku.trim()) skuSet.add(product.sku.trim().toUpperCase());
  if (Array.isArray(product.variants)) {
    for (const v of product.variants) {
      if (v?.sku && v.sku.trim()) skuSet.add(v.sku.trim().toUpperCase());
    }
  }

  const supplierById = new Map<string, Supplier>();
  if (Array.isArray(suppliers)) {
    for (const s of suppliers) {
      if (s?.id) supplierById.set(s.id, s);
    }
  }

  let bestMatch: ResolvedLabelSupplier | null = null;
  let bestSortKey = '';
  let bestIsVariantSpecific = false;

  for (const po of purchaseOrders) {
    if (!Array.isArray(po.items)) continue;
    const liveSup = po.supplierId ? supplierById.get(po.supplierId) : undefined;
    const effectiveCode = ((liveSup?.code || po.supplierCode) || '').trim().toUpperCase();
    if (!effectiveCode && !po.supplierId) continue;

    let matchesVariant = false;
    let matchesProduct = false;

    for (const item of po.items) {
      if (variant) {
        if (variantSku && item.sku && item.sku.trim().toUpperCase() === variantSku) {
          matchesVariant = true;
        }
        if (Array.isArray(item.variants)) {
          for (const iv of item.variants) {
            if (
              (variantId && iv?.id && iv.id.trim() === variantId) ||
              (variantSku && iv?.sku && iv.sku.trim().toUpperCase() === variantSku)
            ) {
              matchesVariant = true;
            }
          }
        }
      }
      if (productId && item.productId && item.productId.trim() === productId) {
        matchesProduct = true;
      }
      if (item.sku && skuSet.has(item.sku.trim().toUpperCase())) {
        matchesProduct = true;
      }
    }

    if (!matchesVariant && !matchesProduct) continue;

    const candidateYmd = normalizeToYmd(po.receivedDate) || normalizeToYmd(po.createdAt) || '';
    const sortKey = `${candidateYmd}|${po.createdAt || ''}`;
    const isVariantSpecific = matchesVariant;

    if (
      !bestMatch ||
      (isVariantSpecific && !bestIsVariantSpecific) ||
      (isVariantSpecific === bestIsVariantSpecific && sortKey > bestSortKey)
    ) {
      bestMatch = {
        supplierId: po.supplierId || liveSup?.id,
        supplierCode: effectiveCode || undefined,
        supplierName: liveSup?.name || po.supplierName || undefined,
        orderNumber: po.orderNumber || undefined,
      };
      bestSortKey = sortKey;
      bestIsVariantSpecific = isVariantSpecific;
    }
  }

  return bestMatch;
};

/**
 * Devuelve la fecha local actual en formato YYYY-MM-DD.
 */
export const getLocalTodayYmd = (): string => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * Normaliza una fecha ISO o YYYY-MM-DD a YYYY-MM-DD local para el input type="date".
 */
export const normalizeToYmd = (raw?: string | Date | null): string | null => {
  if (!raw) return null;
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${raw.getFullYear()}-${pad(raw.getMonth() + 1)}-${pad(raw.getDate())}`;
  }
  const str = String(raw).trim();
  const ymdMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymdMatch) {
    return `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}`;
  }
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
};

/**
 * Formatea una fecha a DD/MM/AA (ej: "2026-12-23" -> "23/12/26").
 */
export const formatShortDateDDMMYY = (raw?: string | Date | null): string => {
  const ymd = normalizeToYmd(raw) || getLocalTodayYmd();
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1].slice(-2)}`;
};

/**
 * Busca la fecha de factura de compra más reciente (YYYY-MM-DD) asociada al repuesto.
 */
export const findLatestProductInvoiceDate = (
  product: Pick<Product, 'id' | 'sku' | 'variants'> | null | undefined,
  purchaseOrders?: PurchaseOrder[] | null
): string | null => {
  if (!product || !Array.isArray(purchaseOrders) || purchaseOrders.length === 0) {
    return null;
  }

  const productId = (product.id || '').trim();
  const skuSet = new Set<string>();
  if (product.sku && product.sku.trim()) skuSet.add(product.sku.trim().toUpperCase());
  if (Array.isArray(product.variants)) {
    for (const v of product.variants) {
      if (v?.sku && v.sku.trim()) skuSet.add(v.sku.trim().toUpperCase());
    }
  }

  let bestYmd: string | null = null;
  let bestSortKey = '';

  for (const po of purchaseOrders) {
    if (!Array.isArray(po.items)) continue;
    const matches = po.items.some((item) => {
      if (productId && item.productId && item.productId.trim() === productId) return true;
      if (item.sku && skuSet.has(item.sku.trim().toUpperCase())) return true;
      return false;
    });
    if (!matches) continue;

    const candidateYmd = normalizeToYmd(po.receivedDate) || normalizeToYmd(po.createdAt);
    if (!candidateYmd) continue;
    const sortKey = `${candidateYmd}|${po.createdAt || ''}`;
    if (!bestYmd || sortKey > bestSortKey) {
      bestYmd = candidateYmd;
      bestSortKey = sortKey;
    }
  }

  return bestYmd;
};

// Tabla estándar ISO/IEC 15417 Code 128 (valores 0..106)
export const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312',
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131',
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321',
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112',
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412',
  '211214', '211232', '2331112',
];

const patternToBits = (pattern: string): string => {
  let out = '';
  for (let i = 0; i < pattern.length; i += 1) {
    const width = Number(pattern[i]);
    const bar = i % 2 === 0 ? '1' : '0';
    out += bar.repeat(width);
  }
  return out;
};

/**
 * Normaliza un texto a caracteres ASCII imprimibles válidos para Code 128B (32..126).
 */
const sanitizeForCode128B = (raw: string): string =>
  (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();

/**
 * Codifica cualquier texto alfanumérico (códigos de variantes, SKU, fabricante, etc.)
 * en un código de barras estándar Code 128B real y escaneable.
 */
export const encodeCode128BBits = (raw: string): { bits: string; text: string } | null => {
  const clean = sanitizeForCode128B(raw);
  if (!clean) return null;

  const START_B = 104;
  const STOP = 106;
  const values: number[] = [START_B];
  let checksum = START_B;

  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i) - 32;
    if (code < 0 || code > 94) continue;
    values.push(code);
    checksum += code * (values.length - 1);
  }

  if (values.length <= 1) return null;

  values.push(checksum % 103);
  values.push(STOP);

  const bits = values.map((v) => patternToBits(CODE128_PATTERNS[v])).join('');
  return { bits, text: clean };
};

export type ResolvedBarcodeType = 'EAN-8' | 'EAN-13' | 'CODE-128' | null;

export const resolveBarcodeEncoding = (
  rawCode?: string | null
): { type: Exclude<ResolvedBarcodeType, null>; bits: string; displayText: string } | null => {
  const clean = (rawCode || '').trim();
  if (!clean) return null;

  if (isValidEan8(clean)) {
    const bits = encodeEan8Bits(clean);
    if (bits) return { type: 'EAN-8', bits, displayText: clean };
  }

  if (isValidEan13(clean)) {
    const bits = encodeEan13Bits(clean);
    if (bits) return { type: 'EAN-13', bits, displayText: clean };
  }

  const c128 = encodeCode128BBits(clean);
  if (c128) {
    return { type: 'CODE-128', bits: c128.bits, displayText: c128.text };
  }

  return null;
};

export interface ThermalLabelData {
  sku: string;
  invoiceDateYmd: string;
  costUSD: number;
  supplierCode?: string;
  description: string;
  barcode?: string;
  warehouseLocation?: string;
  salePriceRefUSD: number;
  layout?: Partial<ThermalLabelLayoutConfig>;
}

const isGuardModule = (index: number, type: Exclude<ResolvedBarcodeType, null>): boolean => {
  if (type === 'EAN-8') {
    return index < 3 || (index >= 31 && index < 36) || index >= 64;
  }
  if (type === 'EAN-13') {
    return index < 3 || (index >= 45 && index < 50) || index >= 92;
  }
  return false;
};

const wrapTextIntoLines = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] => {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      let slice = word;
      while (slice.length > 1 && ctx.measureText(`${slice}…`).width > maxWidth) {
        slice = slice.slice(0, -1);
      }
      lines.push(slice.length < word.length ? `${slice}…` : slice);
      if (lines.length >= maxLines) return lines;
    } else {
      lines.push(current);
      if (lines.length >= maxLines) {
        let last = lines[maxLines - 1];
        while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
          last = last.slice(0, -1);
        }
        lines[maxLines - 1] = `${last.replace(/[\s.,;:-]+$/, '')}…`;
        return lines;
      }
      current = word;
    }
  }

  if (current) {
    lines.push(current);
  }

  if (lines.length > maxLines) {
    const clipped = lines.slice(0, maxLines);
    let last = clipped[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    clipped[maxLines - 1] = `${last.replace(/[\s.,;:-]+$/, '')}…`;
    return clipped;
  }

  return lines;
};

const fitTextWithEllipsis = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string => {
  const clean = (text || '').trim();
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let cut = clean;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return cut.length < clean.length ? `${cut}…` : cut;
};

/**
 * Renderiza la etiqueta térmica exacta de 50mm x 30mm en un HTMLCanvasElement
 * a 300 DPI (591 x 354 px) con tamaños configurables por sección y barras
 * ajustadas a píxeles enteros (EAN-8, EAN-13 y Code 128B real escaneable).
 */
export const renderThermalLabelToCanvas = (
  data: ThermalLabelData
): HTMLCanvasElement | null => {
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = LABEL_WIDTH_PX;
  canvas.height = LABEL_HEIGHT_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const layout = sanitizeThermalLabelLayout(data.layout);
  ctx.imageSmoothingEnabled = false;

  // Fondo blanco puro de alto contraste
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, LABEL_WIDTH_PX, LABEL_HEIGHT_PX);

  const padX = 16;
  const padTop = 10;
  const padBottom = 10;
  const innerWidth = LABEL_WIDTH_PX - padX * 2;
  const fontSans = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
  const fontMono = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'alphabetic';

  // --- FILA SUPERIOR (encabezado: SKU | Fecha DD/MM/AA | Costo en clave) ---
  const skuText = `SKU:${(data.sku || 'S/C').trim().toUpperCase()}`;
  const dateText = formatShortDateDDMMYY(data.invoiceDateYmd);
  const shortSupplierNum = extractShortSupplierNumber(data.supplierCode);
  const costCodeText = shortSupplierNum
    ? `C:${encodeCostToLetters(data.costUSD)}-${shortSupplierNum}`
    : `C:${encodeCostToLetters(data.costUSD)}`;
  const headerSize = layout.headerSize;
  const headerBaselineY = padTop + Math.round(headerSize * 0.88);

  const maxHeaderCol = Math.floor(innerWidth * 0.37);
  ctx.font = `700 ${headerSize}px ${fontMono}`;
  ctx.textAlign = 'left';
  ctx.fillText(fitTextWithEllipsis(ctx, skuText, maxHeaderCol), padX, headerBaselineY);

  ctx.font = `600 ${Math.max(12, headerSize - 1)}px ${fontMono}`;
  ctx.textAlign = 'center';
  ctx.fillText(dateText, LABEL_WIDTH_PX / 2, headerBaselineY);

  ctx.font = `700 ${headerSize}px ${fontMono}`;
  ctx.textAlign = 'right';
  ctx.fillText(
    fitTextWithEllipsis(ctx, costCodeText, maxHeaderCol),
    LABEL_WIDTH_PX - padX,
    headerBaselineY
  );

  // Línea separadora fina superior
  const topDividerY = headerBaselineY + 8;
  ctx.fillRect(padX, topDividerY, innerWidth, 2);

  // --- FILA INFERIOR (pie: Ubicación | Ref: "clave") ---
  const maxFooterFont = Math.max(layout.footerUbicSize, layout.footerRefSize);
  const bottomBaselineY = LABEL_HEIGHT_PX - padBottom - Math.round(maxFooterFont * 0.12);
  const bottomDividerY = bottomBaselineY - Math.round(maxFooterFont * 0.96) - 8;

  ctx.fillStyle = '#000000';
  ctx.fillRect(padX, bottomDividerY, innerWidth, 2);

  const ubicClean = (data.warehouseLocation || '').trim();
  const ubicText = `Ubic: ${ubicClean || 'S/U'}`;
  const priceNum = Number.isFinite(Number(data.salePriceRefUSD))
    ? Math.max(0, Number(data.salePriceRefUSD))
    : 0;
  const priceText = `Ref:"${encodeCostToLetters(priceNum)}"`;

  // Medir primero el ancho del precio para dar el espacio justo a cada lado
  let activeRefSize = layout.footerRefSize;
  ctx.font = `900 ${activeRefSize}px ${fontMono}`;
  const maxRefWidth = Math.floor(innerWidth * 0.62);
  while (activeRefSize > 14 && ctx.measureText(priceText).width > maxRefWidth) {
    activeRefSize -= 1;
    ctx.font = `900 ${activeRefSize}px ${fontMono}`;
  }
  const actualRefWidth = ctx.measureText(priceText).width;
  const maxUbicWidth = Math.max(90, innerWidth - actualRefWidth - 16);

  ctx.font = `700 ${layout.footerUbicSize}px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.fillText(fitTextWithEllipsis(ctx, ubicText, maxUbicWidth), padX, bottomBaselineY);

  ctx.font = `900 ${activeRefSize}px ${fontMono}`;
  ctx.textAlign = 'right';
  ctx.fillText(priceText, LABEL_WIDTH_PX - padX, bottomBaselineY);

  // --- CENTRO: Descripción (negrita, máx. 2 líneas) ---
  const descTopY = topDividerY + 8;
  const descText = (data.description || 'Repuesto').trim();
  const descFontSize = layout.descSize;
  const descLineHeight = Math.round(descFontSize * 1.12);
  ctx.font = `800 ${descFontSize}px ${fontSans}`;
  const descLines = wrapTextIntoLines(ctx, descText, innerWidth, 2);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#000000';
  descLines.forEach((line, idx) => {
    ctx.fillText(
      line,
      LABEL_WIDTH_PX / 2,
      descTopY + Math.round(descFontSize * 0.88) + idx * descLineHeight
    );
  });

  const descBottomY = descTopY + descLines.length * descLineHeight + 6;

  // --- CENTRO: Código de barras real escaneable (EAN-8 / EAN-13 / Code 128B) ---
  const slotTopY = descBottomY + 4;
  const slotBottomY = bottomDividerY - 6;
  const slotHeight = Math.max(46, slotBottomY - slotTopY);

  const encoding = resolveBarcodeEncoding(data.barcode);

  if (encoding) {
    const { type, bits, displayText } = encoding;
    const isEan = type === 'EAN-8' || type === 'EAN-13';
    const textHeight = layout.barcodeTextSize + 4;
    const guardExtra = isEan ? 6 : 0;

    // Respetar la altura elegida por el usuario sin invadir descripción ni pie
    const maxBarHeight = Math.max(26, slotHeight - textHeight - (isEan ? 4 : 2));
    const barHeight = Math.min(layout.barcodeHeight, maxBarHeight);
    const totalBarcodeBlockHeight = barHeight + textHeight;
    const blockStartY = slotTopY + Math.max(0, Math.floor((slotHeight - totalBarcodeBlockHeight) / 2));

    // Calcular ancho de módulo entero para nitidez absoluta a 300 DPI
    const targetMaxWidth = Math.floor(innerWidth * (layout.barcodeWidthPct / 100));
    const quietFactor = type === 'EAN-13' ? 28 : type === 'EAN-8' ? 20 : 12;
    const rawModuleW = targetMaxWidth / (bits.length + quietFactor);
    const maxFitModuleW = Math.floor(innerWidth / (bits.length + 4));
    const moduleWidth = Math.max(
      1,
      Math.min(Math.max(1, maxFitModuleW), Math.floor(rawModuleW) || 1)
    );

    const barsTotalWidth = bits.length * moduleWidth;
    const startX = Math.floor((LABEL_WIDTH_PX - barsTotalWidth) / 2);

    ctx.fillStyle = '#000000';
    for (let i = 0; i < bits.length; i += 1) {
      if (bits[i] === '1') {
        const h = isGuardModule(i, type) ? barHeight + guardExtra : barHeight;
        ctx.fillRect(startX + i * moduleWidth, blockStartY, moduleWidth, h);
      }
    }

    const digitsBaselineY = blockStartY + barHeight + layout.barcodeTextSize + 1;
    ctx.font = `700 ${layout.barcodeTextSize}px ${fontMono}`;
    ctx.textAlign = 'center';

    if (type === 'EAN-8') {
      ctx.fillText(displayText.slice(0, 4), startX + 17 * moduleWidth, digitsBaselineY);
      ctx.fillText(displayText.slice(4, 8), startX + 50 * moduleWidth, digitsBaselineY);
    } else if (type === 'EAN-13') {
      ctx.fillText(
        displayText[0],
        Math.max(padX + Math.ceil(layout.barcodeTextSize * 0.45), startX - Math.round(layout.barcodeTextSize * 0.6)),
        digitsBaselineY
      );
      ctx.fillText(displayText.slice(1, 7), startX + 24 * moduleWidth, digitsBaselineY);
      ctx.fillText(displayText.slice(7, 13), startX + 71 * moduleWidth, digitsBaselineY);
    } else {
      ctx.fillText(
        fitTextWithEllipsis(ctx, displayText, innerWidth),
        LABEL_WIDTH_PX / 2,
        digitsBaselineY
      );
    }
  } else {
    // Respaldo únicamente cuando no existe ningún código ni SKU
    const boxH = Math.min(slotHeight - 6, Math.max(46, layout.barcodeHeight));
    const boxY = slotTopY + Math.floor((slotHeight - boxH) / 2);
    ctx.save();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(padX + 28, boxY, innerWidth - 56, boxH);
    ctx.restore();

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.min(20, layout.barcodeTextSize)}px ${fontMono}`;
    ctx.fillText('SIN CÓDIGO DE BARRAS', LABEL_WIDTH_PX / 2, boxY + boxH / 2 + 7);
  }

  return canvas;
};

export const COMPANY_WHATSAPP_DISPLAY = '04127860509';
export const COMPANY_WHATSAPP_E164 = '584127860509';

const canvasToPngBlob = (canvas: HTMLCanvasElement): Promise<Blob | null> =>
  new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      resolve(null);
    }
  });

/**
 * Envía la imagen PNG de la etiqueta (300 DPI, sin texto):
 * - En móviles con soporte Web Share de archivos: abre el selector nativo con la imagen ya adjunta.
 * - En PC: copia la imagen al portapapeles y abre el chat limpio de WhatsApp (04127860509) sin texto
 *   para solo presionar Ctrl+V y Enter (los navegadores no permiten pegar/enviar automáticamente en otra app).
 */
export const sendThermalLabelToWhatsApp = async (
  data: ThermalLabelData
): Promise<{ ok: boolean; imageCopied: boolean; sharedFile: boolean }> => {
  const canvas = renderThermalLabelToCanvas(data);
  if (!canvas) return { ok: false, imageCopied: false, sharedFile: false };

  const blob = await canvasToPngBlob(canvas);
  const safeSku = (data.sku || 'repuesto').trim().replace(/[^A-Za-z0-9_-]+/g, '_');

  // En móviles, compartir el archivo PNG directamente (sin texto)
  const isMobile =
    typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  if (
    isMobile &&
    blob &&
    typeof File !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    try {
      const file = new File([blob], `etiqueta-50x30-${safeSku}.png`, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        return { ok: true, imageCopied: false, sharedFile: true };
      }
    } catch (err) {
      // Si el usuario cancela el panel nativo, no abrir otro enlace por encima
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: true, imageCopied: false, sharedFile: false };
      }
    }
  }

  // En PC / respaldo: copiar la imagen al portapapeles
  let imageCopied = false;
  try {
    if (
      blob &&
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    ) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      imageCopied = true;
    }
  } catch {
    imageCopied = false;
  }

  // Abrir chat de WhatsApp de la empresa SIN texto ni emojis
  const waUrl = `https://wa.me/${COMPANY_WHATSAPP_E164}`;

  const anchor = document.createElement('a');
  anchor.href = waUrl;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  return { ok: true, imageCopied, sharedFile: false };
};

/**
 * Descarga la etiqueta en PNG de alta resolución (300 DPI, 591x354 px).
 */
export const downloadThermalLabelPng = (data: ThermalLabelData): boolean => {
  const canvas = renderThermalLabelToCanvas(data);
  if (!canvas) return false;

  const safeSku = (data.sku || 'repuesto').trim().replace(/[^A-Za-z0-9_-]+/g, '_');
  const pngUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = pngUrl;
  a.download = `etiqueta-50x30-${safeSku}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
};

/**
 * Imprime directamente la etiqueta con tamaño de página exacto 50mm x 30mm
 * usando un iframe oculto (sin abrir ventanas emergentes).
 */
export const printThermalLabel = (data: ThermalLabelData, copies = 1): boolean => {
  const canvas = renderThermalLabelToCanvas(data);
  if (!canvas) return false;

  const safeCopies = Math.max(1, Math.min(50, Math.floor(Number(copies) || 1)));
  const pngUrl = canvas.toDataURL('image/png');

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return false;
  }

  const labelPagesHtml = Array.from({ length: safeCopies })
    .map(
      (_, idx) => `
      <div class="label-page"${idx < safeCopies - 1 ? ' style="page-break-after: always; break-after: page;"' : ''}>
        <img src="${pngUrl}" alt="Etiqueta 50x30mm" />
      </div>`
    )
    .join('');

  doc.open();
  doc.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Etiqueta 50x30mm - ${(data.sku || '').replace(/[<>&"']/g, '')}</title>
  <style>
    @page { size: 50mm 30mm; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 50mm;
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .label-page {
      width: 50mm;
      height: 30mm;
      overflow: hidden;
      background: #FFFFFF;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .label-page img {
      width: 50mm;
      height: 30mm;
      display: block;
      image-rendering: crisp-edges;
      image-rendering: pixelated;
    }
  </style>
</head>
<body>${labelPagesHtml}</body>
</html>`);
  doc.close();

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1000);
  };

  const triggerPrint = () => {
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    try {
      win.focus();
      win.print();
    } finally {
      cleanup();
    }
  };

  const imgs = doc.querySelectorAll('img');
  if (imgs.length === 0) {
    window.setTimeout(triggerPrint, 80);
  } else {
    let loaded = 0;
    const onDone = () => {
      loaded += 1;
      if (loaded >= imgs.length) {
        window.setTimeout(triggerPrint, 60);
      }
    };
    imgs.forEach((img) => {
      if (img.complete) {
        onDone();
      } else {
        img.addEventListener('load', onDone, { once: true });
        img.addEventListener('error', onDone, { once: true });
      }
    });
  }

  return true;
};
