// Utilidades para generar etiquetas térmicas de 50mm x 30mm a 300 DPI,
// incluyendo la codificación del costo en clave de letras y renderizado
// nítido de códigos de barra reales EAN-8 / EAN-13.

import { Product, PurchaseOrder } from '../types';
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
 * Tabla exacta de codificación de dígitos de costo a letras (respeta mayúsculas y minúsculas).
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
 * Convierte un costo numérico a su clave exacta en letras.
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

export interface ThermalLabelData {
  sku: string;
  invoiceDateYmd: string;
  costUSD: number;
  description: string;
  barcode?: string;
  warehouseLocation?: string;
  salePriceRefUSD: number;
}

const isGuardModule = (index: number, isEan8: boolean): boolean =>
  isEan8
    ? index < 3 || (index >= 31 && index < 36) || index >= 64
    : index < 3 || (index >= 45 && index < 50) || index >= 92;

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
      // Una palabra sola más larga que el ancho máximo: truncar con cuidado
      let slice = word;
      while (slice.length > 1 && ctx.measureText(`${slice}…`).width > maxWidth) {
        slice = slice.slice(0, -1);
      }
      lines.push(slice.length < word.length ? `${slice}…` : slice);
      if (lines.length >= maxLines) return lines;
    } else {
      lines.push(current);
      if (lines.length >= maxLines) {
        // Si quedaron palabras, añadir elipsis al final de la última línea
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
 * a 300 DPI (591 x 354 px) con barras ajustadas a píxeles enteros para nitidez total.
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

  ctx.imageSmoothingEnabled = false;

  // Fondo blanco puro de alto contraste
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, LABEL_WIDTH_PX, LABEL_HEIGHT_PX);

  const padX = 18;
  const padTop = 14;
  const innerWidth = LABEL_WIDTH_PX - padX * 2;
  const fontSans = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Arial, sans-serif';
  const fontMono = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'alphabetic';

  // --- FILA SUPERIOR (encabezado en letra pequeña) ---
  const skuText = `SKU: ${(data.sku || 'S/C').trim().toUpperCase()}`;
  const dateText = formatShortDateDDMMYY(data.invoiceDateYmd);
  const costCodeText = `C: ${encodeCostToLetters(data.costUSD)}`;
  const headerBaselineY = padTop + 18;

  ctx.font = `700 20px ${fontMono}`;
  ctx.textAlign = 'left';
  ctx.fillText(fitTextWithEllipsis(ctx, skuText, 195), padX, headerBaselineY);

  ctx.font = `600 19px ${fontMono}`;
  ctx.textAlign = 'center';
  ctx.fillText(dateText, LABEL_WIDTH_PX / 2, headerBaselineY);

  ctx.font = `700 20px ${fontMono}`;
  ctx.textAlign = 'right';
  ctx.fillText(
    fitTextWithEllipsis(ctx, costCodeText, 195),
    LABEL_WIDTH_PX - padX,
    headerBaselineY
  );

  // Línea separadora fina superior
  const topDividerY = headerBaselineY + 10;
  ctx.fillRect(padX, topDividerY, innerWidth, 2);

  // --- CENTRO: Descripción (negrita, máx 2 líneas) ---
  const descTopY = topDividerY + 10;
  let descFontSize = 26;
  ctx.font = `800 ${descFontSize}px ${fontSans}`;
  let descLines = wrapTextIntoLines(ctx, data.description || 'Repuesto', innerWidth, 2);
  if (descLines.length === 2 && (data.description || '').trim().length > 34) {
    descFontSize = 23;
    ctx.font = `800 ${descFontSize}px ${fontSans}`;
    descLines = wrapTextIntoLines(ctx, data.description || 'Repuesto', innerWidth, 2);
  }

  const descLineHeight = descFontSize + 5;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#000000';
  descLines.forEach((line, idx) => {
    ctx.fillText(line, LABEL_WIDTH_PX / 2, descTopY + descFontSize - 2 + idx * descLineHeight);
  });

  const descBottomY =
    descLines.length === 1
      ? descTopY + descLineHeight + 18
      : descTopY + descLines.length * descLineHeight + 6;

  // --- FILA INFERIOR (calculamos su altura primero para dar el máximo alto posible al código de barras) ---
  const bottomBaselineY = LABEL_HEIGHT_PX - 16;
  const bottomDividerY = bottomBaselineY - 40;

  ctx.fillStyle = '#000000';
  ctx.fillRect(padX, bottomDividerY, innerWidth, 2);

  const ubicClean = (data.warehouseLocation || '').trim();
  const ubicText = `Ubic: ${ubicClean || 'S/U'}`;
  const priceNum = Number.isFinite(Number(data.salePriceRefUSD))
    ? Math.max(0, Number(data.salePriceRefUSD))
    : 0;
  const priceText = `Ref: "${encodeCostToLetters(priceNum)}"`;

  // Izquierda: Ubicación
  ctx.font = `700 20px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.fillText(fitTextWithEllipsis(ctx, ubicText, 240), padX, bottomBaselineY - 4);

  // Derecha: Precio de referencia en clave de letras destacado en negrita
  let priceFontSize = 27;
  ctx.font = `900 ${priceFontSize}px ${fontMono}`;
  if (ctx.measureText(priceText).width > 300) {
    priceFontSize = 23;
    ctx.font = `900 ${priceFontSize}px ${fontMono}`;
  }
  ctx.textAlign = 'right';
  ctx.fillText(priceText, LABEL_WIDTH_PX - padX, bottomBaselineY - 2);

  // --- CENTRO: Código de barras real escaneable (EAN-8 / EAN-13) ---
  const barcodeTopY = Math.max(descBottomY, topDividerY + 46);
  const barcodeAreaBottomY = bottomDividerY - 6;
  const availableBarcodeAreaH = Math.max(70, barcodeAreaBottomY - barcodeTopY);

  const cleanBarcode = (data.barcode || '').trim();
  const isEan8 = isValidEan8(cleanBarcode);
  const isEan13 = !isEan8 && isValidEan13(cleanBarcode);
  const bits = isEan8
    ? encodeEan8Bits(cleanBarcode)
    : isEan13
    ? encodeEan13Bits(cleanBarcode)
    : null;

  if (bits && (isEan8 || isEan13)) {
    const digitsHeight = 28;
    const guardExtra = 10;
    const barHeight = Math.max(46, availableBarcodeAreaH - digitsHeight - 4);
    const moduleWidth = isEan8 ? 7 : 5; // Píxeles enteros a 300 DPI: EAN-8 = 469px, EAN-13 = 475px
    const barsTotalWidth = bits.length * moduleWidth;
    const startX = Math.floor((LABEL_WIDTH_PX - barsTotalWidth) / 2);

    ctx.fillStyle = '#000000';
    for (let i = 0; i < bits.length; i += 1) {
      if (bits[i] === '1') {
        const h = isGuardModule(i, isEan8) ? barHeight + guardExtra : barHeight;
        ctx.fillRect(startX + i * moduleWidth, barcodeTopY, moduleWidth, h);
      }
    }

    const digitsBaselineY = barcodeTopY + barHeight + 25;
    ctx.font = `700 24px ${fontMono}`;
    ctx.textAlign = 'center';
    if (isEan8) {
      ctx.fillText(cleanBarcode.slice(0, 4), startX + 17 * moduleWidth, digitsBaselineY);
      ctx.fillText(cleanBarcode.slice(4, 8), startX + 50 * moduleWidth, digitsBaselineY);
    } else {
      ctx.fillText(cleanBarcode[0], Math.max(padX + 10, startX - 18), digitsBaselineY);
      ctx.fillText(cleanBarcode.slice(1, 7), startX + 24 * moduleWidth, digitsBaselineY);
      ctx.fillText(cleanBarcode.slice(7, 13), startX + 71 * moduleWidth, digitsBaselineY);
    }
  } else {
    // Respaldo limpio cuando aún no hay código de barras EAN válido
    const boxY = barcodeTopY + 6;
    const boxH = Math.max(60, availableBarcodeAreaH - 18);
    ctx.save();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(padX + 28, boxY, innerWidth - 56, boxH);
    ctx.restore();

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.font = `700 20px ${fontMono}`;
    const msg = cleanBarcode ? cleanBarcode : 'SIN CÓDIGO DE BARRAS EAN';
    ctx.fillText(
      fitTextWithEllipsis(ctx, msg, innerWidth - 80),
      LABEL_WIDTH_PX / 2,
      boxY + boxH / 2 + 7
    );
  }

  return canvas;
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
