import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  Customer,
  Sale,
  ServiceOrder,
  BusinessSettings,
  isSaleWithCredit,
} from '../types';
import {
  formatUSD,
  formatBs,
  buildWhatsAppSendUrl,
  getPublicAppOrigin,
} from './whatsapp';

export interface CustomerAbonoEntry {
  id: string;
  date: string;
  timestamp: number;
  sourceType: 'VENTA' | 'TALLER';
  referenceNumber: string; // FACT-... or ORD-...
  concept: string;
  paymentMethod: string;
  currencyMode?: 'BS' | 'USD';
  amountUSD: number;
  amountBs: number;
  bcvRate: number;
  reference?: string;
  notes?: string;
  saleId?: string;
  serviceOrderId?: string;
  remainingAfterUSD?: number;
}

export interface CustomerPurchaseSummary {
  sale: Sale;
  totalUSD: number;
  totalBs: number;
  paidUSD: number;
  pendingUSD: number;
  isDeferred: boolean;
  isVoided: boolean;
  conditionLabel: string;
  abonos: CustomerAbonoEntry[];
}

export interface CustomerHistoryReportData {
  purchases: CustomerPurchaseSummary[];
  abonos: CustomerAbonoEntry[];
  services: ServiceOrder[];
  summary: {
    totalPurchasedUSD: number;
    totalPurchasedBs: number;
    totalPaidUSD: number;
    totalPaidBs: number;
    totalAbonosUSD: number;
    totalAbonosBs: number;
    totalPendingUSD: number;
    totalPendingBs: number;
    purchaseCount: number;
    abonosCount: number;
    serviceCount: number;
    pendingInvoicesCount: number;
  };
}

function safeText(value: unknown, fallback = ''): string {
  if (value === null || value === undefined) return fallback;
  const raw = typeof value === 'string' ? value : String(value);
  const cleaned = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/✓/g, 'OK')
    .trim();
  return cleaned || fallback;
}

function safeNum(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseDateTimestamp(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? 0 : value.getTime();
  if (typeof value === 'object') {
    const obj = value as { toDate?: () => Date; seconds?: number };
    if (typeof obj.toDate === 'function') {
      const d = obj.toDate();
      return Number.isNaN(d.getTime()) ? 0 : d.getTime();
    }
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  const parsed = new Date(String(value)).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function formatShortDateVE(value: unknown): string {
  const ts = parseDateTimestamp(value);
  if (!ts) return 'Sin fecha';
  return new Date(ts).toLocaleDateString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatShortDateTimeVE(value: unknown): string {
  const ts = parseDateTimestamp(value);
  if (!ts) return 'Sin fecha';
  const d = new Date(ts);
  const dateStr = d.toLocaleDateString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timeStr = d.toLocaleTimeString('es-VE', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${dateStr} · ${timeStr}`;
}

function sanitizePdfFileName(raw: string): string {
  const cleaned = String(raw || 'Reporte_Cliente_MotoCristoc')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  const base = cleaned || 'Reporte_Cliente_MotoCristoc';
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

function triggerPdfDownload(doc: jsPDF, rawFileName: string): void {
  const fileName = sanitizePdfFileName(rawFileName);
  try {
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      const arrayBuffer = doc.output('arraybuffer');
      const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = fileName;
      link.rel = 'noopener noreferrer';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      window.setTimeout(() => {
        try {
          if (link.parentNode) link.parentNode.removeChild(link);
        } catch {}
      }, 300);
      window.setTimeout(() => {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {}
      }, 60000);
      return;
    }
  } catch (err) {
    console.warn('Blob download fallback to doc.save:', err);
  }
  doc.save(fileName);
}

function drawVectorQRCode(doc: jsPDF, text: string, x: number, y: number, size: number) {
  try {
    const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const cellSize = size / count;
    doc.setFillColor(15, 23, 42);
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.modules.get(r, c)) {
          doc.rect(x + c * cellSize, y + r * cellSize, cellSize, cellSize, 'F');
        }
      }
    }
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.rect(x - 0.5, y - 0.5, size + 1, size + 1);
  } catch {
    doc.setDrawColor(203, 213, 225);
    doc.rect(x, y, size, size);
  }
}

function getSaleConditionLabel(sale: Sale): string {
  if (sale.isVoided || sale.creditStatus === 'ANULADO') return 'Anulada';
  switch (sale.paymentType) {
    case 'CREDITO':
      return 'A Crédito';
    case 'APARTADO':
      return 'Apartado';
    case 'MIXTO':
      return isSaleWithCredit(sale) ? 'Mixto (Con Crédito)' : 'Pago Mixto';
    case 'MERCADOLIBRE':
      return 'MercadoLibre';
    default:
      return 'De Contado';
  }
}

/**
 * Builds the complete, deduplicated customer history: purchases, partial payments (abonos),
 * workshop services, and financial summary totals in USD and Bs.
 */
export function buildCustomerHistoryData(
  custSales: Sale[],
  custServices: ServiceOrder[],
  fallbackRate: number
): CustomerHistoryReportData {
  const rate = safeNum(fallbackRate, 1) || 1;
  const sortedSales = [...custSales].sort(
    (a, b) => parseDateTimestamp(b.createdAt) - parseDateTimestamp(a.createdAt)
  );
  const sortedServices = [...custServices].sort(
    (a, b) => parseDateTimestamp(b.createdAt) - parseDateTimestamp(a.createdAt)
  );

  const syncedServiceOrderIds = new Set(
    sortedSales.map((s) => s.serviceOrderId).filter(Boolean) as string[]
  );

  const allAbonos: CustomerAbonoEntry[] = [];
  const purchases: CustomerPurchaseSummary[] = [];

  let totalPurchasedUSD = 0;
  let totalPaidUSD = 0;
  let totalPendingUSD = 0;
  let pendingInvoicesCount = 0;

  for (const sale of sortedSales) {
    const saleRate = safeNum(sale.bcvRate, 0) || rate;
    const totalUSD = safeNum(sale.total, 0);
    const totalBs = safeNum(sale.totalBs, 0) || totalUSD * saleRate;
    const isVoided = Boolean(sale.isVoided || sale.creditStatus === 'ANULADO');
    const isDeferred = isSaleWithCredit(sale);
    const saleAbonos: CustomerAbonoEntry[] = [];

    let paidUSD = totalUSD;
    let pendingUSD = 0;

    if (isVoided) {
      paidUSD = 0;
      pendingUSD = 0;
    } else if (isDeferred) {
      if (sale.creditStatus === 'PAGADO') {
        paidUSD = totalUSD;
        pendingUSD = 0;
      } else {
        paidUSD = Math.min(totalUSD, Math.max(0, safeNum(sale.creditPaidAmount, 0)));
        pendingUSD = Math.max(0, totalUSD - paidUSD);
      }

      // 1) Explicit abono records from sale.creditPayments
      const explicitPayments = Array.isArray(sale.creditPayments)
        ? sale.creditPayments.filter(Boolean)
        : [];
      let explicitSumUSD = 0;

      for (const cp of explicitPayments) {
        const cpUSD = safeNum(cp.amountUSD, 0);
        if (cpUSD <= 0) continue;
        explicitSumUSD += cpUSD;
        const cpRate = safeNum(cp.bcvRate, 0) || saleRate;
        const cpBs = safeNum(cp.amountBs, 0) || cpUSD * cpRate;
        const entry: CustomerAbonoEntry = {
          id: cp.id || `abono-${sale.id}-${cp.date}-${cpUSD}`,
          date: cp.date || sale.createdAt,
          timestamp: parseDateTimestamp(cp.date || sale.createdAt),
          sourceType: 'VENTA',
          referenceNumber: safeText(sale.invoiceNumber, 'S/N'),
          concept:
            sale.paymentType === 'APARTADO'
              ? `Abono a Apartado #${safeText(sale.invoiceNumber, 'S/N')}`
              : `Abono a Factura #${safeText(sale.invoiceNumber, 'S/N')}`,
          paymentMethod: safeText(cp.paymentMethod, 'Pago'),
          currencyMode: cp.currencyMode,
          amountUSD: cpUSD,
          amountBs: cpBs,
          bcvRate: cpRate,
          reference: safeText(cp.reference),
          notes: safeText(cp.notes),
          saleId: sale.id,
          remainingAfterUSD: pendingUSD,
        };
        saleAbonos.push(entry);
        allAbonos.push(entry);
      }

      // 2) Initial payment / cash splits made when the credit/apartado/mixto sale was created
      const unloggedInitialUSD = Math.round((paidUSD - explicitSumUSD) * 100) / 100;
      if (unloggedInitialUSD > 0.01) {
        const cashSplits =
          sale.paymentType === 'MIXTO' && Array.isArray(sale.paymentSplits)
            ? sale.paymentSplits.filter(
                (sp) => sp && sp.splitType !== 'CREDITO' && safeNum(sp.amountUSD, 0) > 0
              )
            : [];

        if (cashSplits.length > 0) {
          cashSplits.forEach((sp, idx) => {
            const spUSD = safeNum(sp.amountUSD, 0);
            const spBs = safeNum(sp.amountBs, 0) || spUSD * saleRate;
            const entry: CustomerAbonoEntry = {
              id: `init-split-${sale.id}-${idx}`,
              date: sale.createdAt,
              timestamp: parseDateTimestamp(sale.createdAt),
              sourceType: 'VENTA',
              referenceNumber: safeText(sale.invoiceNumber, 'S/N'),
              concept: `Abono inicial (Mixto) · #${safeText(sale.invoiceNumber, 'S/N')}`,
              paymentMethod: safeText(sp.paymentMethod, sale.paymentMethod || 'Pago'),
              amountUSD: spUSD,
              amountBs: spBs,
              bcvRate: saleRate,
              reference: safeText(sp.reference),
              saleId: sale.id,
              remainingAfterUSD: pendingUSD,
            };
            saleAbonos.push(entry);
            allAbonos.push(entry);
          });
        } else {
          const initBs =
            explicitPayments.length === 0 && safeNum(sale.creditPaidAmountBs, 0) > 0
              ? safeNum(sale.creditPaidAmountBs, 0)
              : unloggedInitialUSD * saleRate;
          const entry: CustomerAbonoEntry = {
            id: `init-abono-${sale.id}`,
            date: sale.createdAt,
            timestamp: parseDateTimestamp(sale.createdAt),
            sourceType: 'VENTA',
            referenceNumber: safeText(sale.invoiceNumber, 'S/N'),
            concept:
              sale.paymentType === 'APARTADO'
                ? `Abono inicial Apartado · #${safeText(sale.invoiceNumber, 'S/N')}`
                : `Abono inicial Crédito · #${safeText(sale.invoiceNumber, 'S/N')}`,
            paymentMethod: safeText(sale.paymentMethod, 'Pago'),
            currencyMode: sale.creditInitialPaymentCurrency,
            amountUSD: unloggedInitialUSD,
            amountBs: initBs,
            bcvRate: saleRate,
            saleId: sale.id,
            remainingAfterUSD: pendingUSD,
          };
          saleAbonos.push(entry);
          allAbonos.push(entry);
        }
      }
    } else {
      // Cash / full payment sale — also check if explicit creditPayments exist on legacy/converted sales
      const explicitPayments = Array.isArray(sale.creditPayments)
        ? sale.creditPayments.filter(Boolean)
        : [];
      for (const cp of explicitPayments) {
        const cpUSD = safeNum(cp.amountUSD, 0);
        if (cpUSD <= 0) continue;
        const cpRate = safeNum(cp.bcvRate, 0) || saleRate;
        const cpBs = safeNum(cp.amountBs, 0) || cpUSD * cpRate;
        const entry: CustomerAbonoEntry = {
          id: cp.id || `abono-${sale.id}-${cp.date}-${cpUSD}`,
          date: cp.date || sale.createdAt,
          timestamp: parseDateTimestamp(cp.date || sale.createdAt),
          sourceType: 'VENTA',
          referenceNumber: safeText(sale.invoiceNumber, 'S/N'),
          concept: `Abono a Factura #${safeText(sale.invoiceNumber, 'S/N')}`,
          paymentMethod: safeText(cp.paymentMethod, 'Pago'),
          currencyMode: cp.currencyMode,
          amountUSD: cpUSD,
          amountBs: cpBs,
          bcvRate: cpRate,
          reference: safeText(cp.reference),
          notes: safeText(cp.notes),
          saleId: sale.id,
          remainingAfterUSD: 0,
        };
        saleAbonos.push(entry);
        allAbonos.push(entry);
      }
    }

    saleAbonos.sort((a, b) => b.timestamp - a.timestamp);

    if (!isVoided) {
      totalPurchasedUSD += totalUSD;
      totalPaidUSD += paidUSD;
      if (pendingUSD > 0.01) {
        totalPendingUSD += pendingUSD;
        pendingInvoicesCount += 1;
      }
    }

    purchases.push({
      sale,
      totalUSD,
      totalBs,
      paidUSD,
      pendingUSD,
      isDeferred,
      isVoided,
      conditionLabel: getSaleConditionLabel(sale),
      abonos: saleAbonos,
    });
  }

  // Unsynced workshop service orders (avoid double-counting ones already synced into sales)
  for (const order of sortedServices) {
    if (syncedServiceOrderIds.has(order.id)) continue;
    const orderRate = safeNum(order.bcvRate, 0) || rate;
    const orderTotalUSD = safeNum(order.totalCost, 0);
    const orderPayments = Array.isArray(order.payments) ? order.payments.filter(Boolean) : [];

    let orderPaidUSD = 0;
    if (orderPayments.length > 0) {
      orderPaidUSD = orderPayments.reduce((sum, p) => sum + safeNum(p.amountUSD, 0), 0);
    } else if (safeNum(order.paidAmountUSD, 0) > 0) {
      orderPaidUSD = safeNum(order.paidAmountUSD, 0);
    } else if (order.paymentStatus === 'PAGADO') {
      orderPaidUSD = orderTotalUSD;
    }

    const orderPendingUSD = Math.max(0, orderTotalUSD - orderPaidUSD);

    totalPurchasedUSD += orderTotalUSD;
    totalPaidUSD += Math.min(orderTotalUSD, orderPaidUSD);
    if (orderPendingUSD > 0.01) {
      totalPendingUSD += orderPendingUSD;
      pendingInvoicesCount += 1;
    }

    if (orderPayments.length > 0) {
      for (const p of orderPayments) {
        const pUSD = safeNum(p.amountUSD, 0);
        if (pUSD <= 0) continue;
        const pRate = safeNum(p.bcvRate, 0) || orderRate;
        const pBs = safeNum(p.amountBs, 0) || pUSD * pRate;
        allAbonos.push({
          id: p.id || `ord-pay-${order.id}-${p.date}-${pUSD}`,
          date: p.date || order.createdAt,
          timestamp: parseDateTimestamp(p.date || order.createdAt),
          sourceType: 'TALLER',
          referenceNumber: safeText(order.orderNumber, 'ORD'),
          concept: `Abono Taller #${safeText(order.orderNumber, 'ORD')} (${safeText(order.serviceType, 'Servicio')})`,
          paymentMethod: safeText(p.paymentMethod, 'Pago'),
          currencyMode: p.currencyMode,
          amountUSD: pUSD,
          amountBs: pBs,
          bcvRate: pRate,
          reference: safeText(p.reference),
          notes: safeText(p.notes),
          serviceOrderId: order.id,
          remainingAfterUSD: orderPendingUSD,
        });
      }
    } else if (orderPaidUSD > 0.01) {
      allAbonos.push({
        id: `ord-init-${order.id}`,
        date: order.updatedAt || order.createdAt,
        timestamp: parseDateTimestamp(order.updatedAt || order.createdAt),
        sourceType: 'TALLER',
        referenceNumber: safeText(order.orderNumber, 'ORD'),
        concept: `Pago / Abono Taller #${safeText(order.orderNumber, 'ORD')}`,
        paymentMethod: 'Taller',
        amountUSD: orderPaidUSD,
        amountBs: safeNum(order.paidAmountBs, 0) || orderPaidUSD * orderRate,
        bcvRate: orderRate,
        serviceOrderId: order.id,
        remainingAfterUSD: orderPendingUSD,
      });
    }
  }

  allAbonos.sort((a, b) => b.timestamp - a.timestamp);

  const totalAbonosUSD = allAbonos.reduce((sum, a) => sum + a.amountUSD, 0);
  const totalAbonosBs = allAbonos.reduce((sum, a) => sum + a.amountBs, 0);

  return {
    purchases,
    abonos: allAbonos,
    services: sortedServices,
    summary: {
      totalPurchasedUSD,
      totalPurchasedBs: totalPurchasedUSD * rate,
      totalPaidUSD,
      totalPaidBs: totalPaidUSD * rate,
      totalAbonosUSD,
      totalAbonosBs,
      totalPendingUSD,
      totalPendingBs: totalPendingUSD * rate,
      purchaseCount: purchases.filter((p) => !p.isVoided).length,
      abonosCount: allAbonos.length,
      serviceCount: sortedServices.length,
      pendingInvoicesCount,
    },
  };
}

/**
 * Generates a formatted WhatsApp message and direct URL for the Customer Account Statement / History Report.
 */
export function buildCustomerHistoryWhatsAppMessage(
  customer: Customer,
  custSales: Sale[],
  custServices: ServiceOrder[],
  settings: BusinessSettings
): { message: string; url: string } {
  const rate = safeNum(settings?.bcvRate, 1) || 1;
  const data = buildCustomerHistoryData(custSales, custServices, rate);
  const { purchases, abonos, summary } = data;

  const activePurchases = purchases.filter((p) => !p.isVoided);
  const commercialName = safeText(settings?.commercialName || settings?.name, 'MotoCristoc');
  const todayStr = new Date().toLocaleDateString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const purchasesLines =
    activePurchases.length > 0
      ? activePurchases
          .slice(0, 12)
          .map((p) => {
            const itemsSummary = (p.sale.items || [])
              .slice(0, 3)
              .map((i) => `${safeNum(i.quantity, 1)}x ${safeText(i.name, 'Artículo')}`)
              .join(', ');
            const extraItems =
              (p.sale.items || []).length > 3 ? ` (+${(p.sale.items || []).length - 3} más)` : '';
            const statusPart =
              p.pendingUSD > 0.01
                ? `Abonado: ${formatUSD(p.paidUSD)} | *Pendiente: ${formatUSD(p.pendingUSD)}*`
                : 'Pagado';
            return `• *#${safeText(p.sale.invoiceNumber, 'S/N')}* (${formatShortDateVE(p.sale.createdAt)} · ${p.conditionLabel})\n  ${itemsSummary}${extraItems}\n  Total: *${formatUSD(p.totalUSD)}* · ${statusPart}`;
          })
          .join('\n')
      : '• Sin compras registradas.';

  const abonosLines =
    abonos.length > 0
      ? abonos
          .slice(0, 15)
          .map((a) => {
            const refPart = a.reference ? ` · Ref: ${a.reference}` : '';
            const amountText =
              a.currencyMode === 'BS'
                ? `${formatBs(a.amountBs)} (${formatUSD(a.amountUSD)})`
                : `${formatUSD(a.amountUSD)} (${formatBs(a.amountBs)})`;
            return `• ${formatShortDateVE(a.date)} · *${a.referenceNumber}* — *${amountText}*\n  ${a.paymentMethod}${refPart}`;
          })
          .join('\n')
      : '• No hay abonos registrados.';

  const bankDetails = settings?.bankDetails;
  const paymentSection =
    summary.totalPendingUSD > 0.01 && bankDetails
      ? `\n\n💳 *DATOS PARA CANCELAR SALDO PENDIENTE:*\n• Pago Móvil: ${safeText(bankDetails.pagoMovilBank)} · Tel: ${safeText(bankDetails.pagoMovilPhone)} · RIF: ${safeText(bankDetails.pagoMovilId)}\n• Transferencia: ${safeText(bankDetails.bankTransferName)} (Cta: ${safeText(bankDetails.bankTransferAccount)})\n• *Saldo Pendiente:* ${formatUSD(summary.totalPendingUSD)} (${formatBs(summary.totalPendingBs)} a tasa BCV Bs. ${rate.toFixed(2)})`
      : '\n\n✅ *Tu cuenta se encuentra totalmente al día. ¡Gracias por tu preferencia!*';

  const appOrigin = getPublicAppOrigin().replace(/\/+$/, '');

  const message = `📋 *ESTADO DE CUENTA E HISTORIAL DE CLIENTE*
🏪 *${commercialName}* · ${todayStr}
───────────────────────
👤 *Cliente:* ${safeText(customer.name, 'Cliente')}
🪪 *Documento:* ${safeText(customer.documentId, 'No registrado')}
📱 *Teléfono:* ${safeText(customer.phone, 'No registrado')}

📊 *RESUMEN FINANCIERO (Tasa BCV: Bs. ${rate.toFixed(2)})*
• Total Comprado (${summary.purchaseCount}): *${formatUSD(summary.totalPurchasedUSD)}* (${formatBs(summary.totalPurchasedBs)})
• Total Pagado / Abonado: *${formatUSD(summary.totalPaidUSD)}* (${formatBs(summary.totalPaidBs)})
• Abonos Registrados (${summary.abonosCount}): *${formatUSD(summary.totalAbonosUSD)}*
• *Saldo Pendiente:* *${formatUSD(summary.totalPendingUSD)}* (${formatBs(summary.totalPendingBs)})

🛒 *HISTORIAL DE COMPRAS${activePurchases.length > 12 ? ` (Últimas 12 de ${activePurchases.length})` : ''}:*
${purchasesLines}

💵 *HISTORIAL DE ABONOS REALIZADOS${abonos.length > 15 ? ` (Últimos 15 de ${abonos.length})` : ''}:*
${abonosLines}${paymentSection}

───────────────────────
📎 *Nota:* También podemos adjuntarte este reporte en PDF.
🛵 Catálogo en vivo: ${appOrigin}/`;

  return {
    message,
    url: buildWhatsAppSendUrl(customer.phone, message),
  };
}

/**
 * Generates an official A4 PDF Account Statement & History Report for a customer,
 * including purchases, partial payments (abonos), workshop services, and pending balance details.
 */
export function generateCustomerHistoryPDF(
  customer: Customer,
  custSales: Sale[],
  custServices: ServiceOrder[],
  settings: BusinessSettings
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const safeSettings = (settings || {}) as Partial<BusinessSettings>;
  const bankDetails = safeSettings.bankDetails || {
    pagoMovilBank: 'Consultar',
    pagoMovilPhone: '',
    pagoMovilId: '',
    bankTransferName: 'Consultar',
    bankTransferAccount: '',
  };
  const rate = safeNum(safeSettings.bcvRate, 1) || 1;
  const data = buildCustomerHistoryData(custSales, custServices, rate);
  const { purchases, abonos, services, summary } = data;

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2; // 182mm

  const commercialName = safeText(safeSettings.commercialName || safeSettings.name, 'MotoCristoc');
  const cleanPhone = safeText(safeSettings.whatsapp || safeSettings.phone, '+584127860509').replace(/[^\d+]/g, '');
  const qrTargetUrl = `https://wa.me/${cleanPhone.replace('+', '') || '584127860509'}`;

  const drawPageHeader = () => {
    const headerY = 13;

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(commercialName, margin, headerY + 4);

    doc.setFillColor(245, 158, 11);
    doc.circle(margin + doc.getTextWidth(commercialName) + 2.5, headerY + 2.5, 1.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text(`RIF: ${safeText(safeSettings.rif, 'V-19996141-8')}`, margin, headerY + 9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    const addr = safeText(
      safeSettings.address,
      'Calle Kennedy con calle 2 de Campo de Oro casa #1-23, Mérida'
    );
    const addrLines: string[] = doc.splitTextToSize(addr, 115);
    doc.text(addrLines, margin, headerY + 13);

    const contactY = headerY + 13 + addrLines.length * 3.3;
    doc.text(
      `${safeText(safeSettings.phone, '+584127860509')}  ·  ${safeText(safeSettings.email, 'servimotoscristocentro@gmail.com')}`,
      margin,
      contactY
    );

    const qrSize = 20;
    const qrX = pageWidth - margin - qrSize;
    drawVectorQRCode(doc, qrTargetUrl, qrX, headerY, qrSize);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(100, 116, 139);
    doc.text('WhatsApp Oficial', qrX + qrSize / 2, headerY + qrSize + 2.8, { align: 'center' });

    const dividerY = Math.max(headerY + qrSize + 4.5, contactY + 4.5);
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.35);
    doc.line(margin, dividerY, margin + contentWidth, dividerY);
    doc.setDrawColor(245, 158, 11);
    doc.setLineWidth(0.8);
    doc.line(margin, dividerY, margin + 30, dividerY);

    return dividerY + 5;
  };

  let y = drawPageHeader();

  const ensureSpace = (requiredHeight: number) => {
    if (y + requiredHeight > pageHeight - 20) {
      doc.addPage();
      y = drawPageHeader();
      y += 2;
    }
  };

  // --- REPORT TITLE ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('ESTADO DE CUENTA E HISTORIAL DE CLIENTE', pageWidth / 2, y, { align: 'center' });
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Emitido el ${formatShortDateTimeVE(new Date())}  ·  Tasa Oficial BCV: Bs. ${rate.toFixed(2)}`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 6;

  // --- CUSTOMER INFO BOX ---
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentWidth, 16, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(`Cliente: ${safeText(customer.name, 'Cliente')}`, margin + 4, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Cédula / RIF: ${safeText(customer.documentId, 'No registrado')}   ·   Teléfono: ${safeText(customer.phone, 'No registrado')}`,
    margin + 4,
    y + 10.2
  );
  doc.text(
    `Ubicación: ${safeText(customer.city, 'Mérida')}, ${safeText(customer.state, 'Mérida')}`,
    margin + 4,
    y + 14
  );

  y += 20;

  // --- 4 KPI SUMMARY CARDS ---
  const cardGap = 3;
  const cardW = (contentWidth - cardGap * 3) / 4;
  const cardH = 18;
  const kpis = [
    {
      label: 'TOTAL COMPRADO',
      usd: formatUSD(summary.totalPurchasedUSD),
      bs: formatBs(summary.totalPurchasedBs),
      bg: [248, 250, 252] as [number, number, number],
      border: [203, 213, 225] as [number, number, number],
      titleColor: [71, 85, 105] as [number, number, number],
      valColor: [15, 23, 42] as [number, number, number],
    },
    {
      label: 'TOTAL PAGADO',
      usd: formatUSD(summary.totalPaidUSD),
      bs: formatBs(summary.totalPaidBs),
      bg: [236, 253, 245] as [number, number, number],
      border: [167, 243, 208] as [number, number, number],
      titleColor: [6, 95, 70] as [number, number, number],
      valColor: [5, 150, 105] as [number, number, number],
    },
    {
      label: `ABONOS (${summary.abonosCount})`,
      usd: formatUSD(summary.totalAbonosUSD),
      bs: formatBs(summary.totalAbonosBs),
      bg: [239, 246, 255] as [number, number, number],
      border: [191, 219, 254] as [number, number, number],
      titleColor: [30, 64, 175] as [number, number, number],
      valColor: [29, 78, 216] as [number, number, number],
    },
    {
      label: 'SALDO PENDIENTE',
      usd: formatUSD(summary.totalPendingUSD),
      bs: summary.totalPendingUSD > 0.01 ? formatBs(summary.totalPendingBs) : 'Cuenta al día',
      bg: summary.totalPendingUSD > 0.01 ? ([255, 241, 242] as [number, number, number]) : ([236, 253, 245] as [number, number, number]),
      border: summary.totalPendingUSD > 0.01 ? ([254, 205, 211] as [number, number, number]) : ([167, 243, 208] as [number, number, number]),
      titleColor: summary.totalPendingUSD > 0.01 ? ([159, 18, 57] as [number, number, number]) : ([6, 95, 70] as [number, number, number]),
      valColor: summary.totalPendingUSD > 0.01 ? ([190, 18, 60] as [number, number, number]) : ([5, 150, 105] as [number, number, number]),
    },
  ];

  kpis.forEach((k, idx) => {
    const x = margin + idx * (cardW + cardGap);
    doc.setFillColor(...k.bg);
    doc.setDrawColor(...k.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, cardW, cardH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...k.titleColor);
    doc.text(k.label, x + 3, y + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.2);
    doc.setTextColor(...k.valColor);
    doc.text(k.usd, x + 3, y + 10.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(71, 85, 105);
    doc.text(k.bs, x + 3, y + 15.2);
  });

  y += cardH + 7;

  // --- SECTION 1: HISTORIAL DE COMPRAS / FACTURAS ---
  ensureSpace(20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`1. Historial de Compras y Facturas (${purchases.length})`, margin, y);
  y += 3.5;

  if (purchases.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No hay facturas de venta registradas para este cliente.', margin, y + 4);
    y += 10;
  } else {
    const colFechaW = 20;
    const colNumW = 28;
    const colDetalleW = 64;
    const colModalW = 24;
    const colTotalW = 16;
    const colAbonW = 15;
    const colSaldoW = 15;

    const drawPurchasesHeader = () => {
      doc.setFillColor(15, 23, 42);
      doc.rect(margin, y, contentWidth, 6.2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(255, 255, 255);
      let cx = margin;
      doc.text('Fecha', cx + 2, y + 4.1);
      cx += colFechaW;
      doc.text('N° Factura', cx + 1.5, y + 4.1);
      cx += colNumW;
      doc.text('Detalle de Artículos', cx + 1.5, y + 4.1);
      cx += colDetalleW;
      doc.text('Modalidad', cx + 1.5, y + 4.1);
      cx += colModalW;
      doc.text('Total', cx + colTotalW - 1.5, y + 4.1, { align: 'right' });
      cx += colTotalW;
      doc.text('Abonado', cx + colAbonW - 1.5, y + 4.1, { align: 'right' });
      cx += colAbonW;
      doc.text('Saldo', cx + colSaldoW - 1.5, y + 4.1, { align: 'right' });
      y += 6.2;
    };

    drawPurchasesHeader();

    purchases.forEach((p, idx) => {
      const itemsSummary = (p.sale.items || [])
        .map((i) => `${safeNum(i.quantity, 1)}x ${safeText(i.name, 'Repuesto')}`)
        .join(', ');
      const detailLines: string[] = doc.splitTextToSize(itemsSummary || 'Venta general', colDetalleW - 3);
      const shownLines = detailLines.slice(0, 2);
      const rowH = Math.max(7.2, shownLines.length * 3.2 + 3.2);

      if (y + rowH > pageHeight - 20) {
        doc.addPage();
        y = drawPageHeader();
        drawPurchasesHeader();
      }

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, rowH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.rect(margin, y, contentWidth, rowH, 'S');

      let cx = margin;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(71, 85, 105);
      doc.text(formatShortDateVE(p.sale.createdAt), cx + 2, y + 4.3);
      cx += colFechaW;

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(p.isVoided ? 148 : 15, p.isVoided ? 163 : 23, p.isVoided ? 184 : 42);
      doc.text(safeText(p.sale.invoiceNumber, 'S/N').slice(0, 16), cx + 1.5, y + 4.3);
      cx += colNumW;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(51, 65, 85);
      doc.text(shownLines, cx + 1.5, y + 3.8);
      cx += colDetalleW;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.3);
      doc.setTextColor(
        p.isVoided ? 148 : p.pendingUSD > 0.01 ? 180 : 5,
        p.isVoided ? 163 : p.pendingUSD > 0.01 ? 83 : 150,
        p.isVoided ? 184 : p.pendingUSD > 0.01 ? 9 : 105
      );
      doc.text(p.conditionLabel, cx + 1.5, y + 4.3);
      cx += colModalW;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(15, 23, 42);
      doc.text(formatUSD(p.totalUSD), cx + colTotalW - 1.5, y + 4.3, { align: 'right' });
      cx += colTotalW;

      doc.setTextColor(5, 150, 105);
      doc.text(formatUSD(p.paidUSD), cx + colAbonW - 1.5, y + 4.3, { align: 'right' });
      cx += colAbonW;

      doc.setTextColor(p.pendingUSD > 0.01 ? 190 : 100, p.pendingUSD > 0.01 ? 18 : 116, p.pendingUSD > 0.01 ? 60 : 139);
      doc.text(formatUSD(p.pendingUSD), cx + colSaldoW - 1.5, y + 4.3, { align: 'right' });

      y += rowH;
    });

    y += 6;
  }

  // --- SECTION 2: HISTORIAL DE ABONOS REALIZADOS ---
  ensureSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`2. Historial de Abonos y Pagos Registrados (${abonos.length})`, margin, y);
  y += 3.5;

  if (abonos.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No se registran abonos parciales en cuentas a crédito, apartados u órdenes de taller.', margin, y + 4);
    y += 10;
  } else {
    const colFechaW = 22;
    const colRefDocW = 28;
    const colConceptW = 50;
    const colMethodW = 36;
    const colUsdW = 21;
    const colBsW = 25;

    const drawAbonosHeader = () => {
      doc.setFillColor(30, 64, 175); // blue-800
      doc.rect(margin, y, contentWidth, 6.2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(255, 255, 255);
      let cx = margin;
      doc.text('Fecha', cx + 2, y + 4.1);
      cx += colFechaW;
      doc.text('Documento', cx + 1.5, y + 4.1);
      cx += colRefDocW;
      doc.text('Concepto / Notas', cx + 1.5, y + 4.1);
      cx += colConceptW;
      doc.text('Método / Ref.', cx + 1.5, y + 4.1);
      cx += colMethodW;
      doc.text('Monto USD', cx + colUsdW - 1.5, y + 4.1, { align: 'right' });
      cx += colUsdW;
      doc.text('Equiv. Bs.', cx + colBsW - 1.5, y + 4.1, { align: 'right' });
      y += 6.2;
    };

    drawAbonosHeader();

    abonos.forEach((a, idx) => {
      const conceptFull = a.notes ? `${a.concept} · ${a.notes}` : a.concept;
      const conceptLines: string[] = doc.splitTextToSize(conceptFull, colConceptW - 3).slice(0, 2);
      const methodFull = a.reference ? `${a.paymentMethod} (Ref: ${a.reference})` : a.paymentMethod;
      const methodLines: string[] = doc.splitTextToSize(methodFull, colMethodW - 3).slice(0, 2);
      const maxLines = Math.max(conceptLines.length, methodLines.length);
      const rowH = Math.max(7.2, maxLines * 3.2 + 3.2);

      if (y + rowH > pageHeight - 20) {
        doc.addPage();
        y = drawPageHeader();
        drawAbonosHeader();
      }

      if (idx % 2 === 1) {
        doc.setFillColor(239, 246, 255);
        doc.rect(margin, y, contentWidth, rowH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.rect(margin, y, contentWidth, rowH, 'S');

      let cx = margin;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(71, 85, 105);
      doc.text(formatShortDateVE(a.date), cx + 2, y + 4.3);
      cx += colFechaW;

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(a.referenceNumber.slice(0, 16), cx + 1.5, y + 4.3);
      cx += colRefDocW;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(51, 65, 85);
      doc.text(conceptLines, cx + 1.5, y + 3.8);
      cx += colConceptW;

      doc.setTextColor(30, 41, 59);
      doc.text(methodLines, cx + 1.5, y + 3.8);
      cx += colMethodW;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(5, 150, 105);
      doc.text(formatUSD(a.amountUSD), cx + colUsdW - 1.5, y + 4.3, { align: 'right' });
      cx += colUsdW;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(30, 64, 175);
      doc.text(formatBs(a.amountBs), cx + colBsW - 1.5, y + 4.3, { align: 'right' });

      y += rowH;
    });

    // Total Abonos row
    ensureSpace(8);
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 6.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text('TOTAL ABONOS REGISTRADOS:', margin + colFechaW + colRefDocW + colConceptW + colMethodW - 2, y + 4.6, { align: 'right' });
    doc.setTextColor(5, 150, 105);
    doc.text(formatUSD(summary.totalAbonosUSD), margin + colFechaW + colRefDocW + colConceptW + colMethodW + colUsdW - 1.5, y + 4.6, { align: 'right' });
    doc.setTextColor(30, 64, 175);
    doc.text(formatBs(summary.totalAbonosBs), margin + contentWidth - 1.5, y + 4.6, { align: 'right' });
    y += 11;
  }

  // --- SECTION 3: SERVICIOS DE TALLER (IF ANY) ---
  if (services.length > 0) {
    ensureSpace(20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`3. Historial de Servicios de Taller (${services.length})`, margin, y);
    y += 3.5;

    doc.setFillColor(217, 119, 6);
    doc.rect(margin, y, contentWidth, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(255, 255, 255);
    doc.text('Fecha', margin + 2, y + 4);
    doc.text('Orden', margin + 22, y + 4);
    doc.text('Vehículo / Trabajo', margin + 48, y + 4);
    doc.text('Estado', margin + 132, y + 4);
    doc.text('Total', margin + contentWidth - 2, y + 4, { align: 'right' });
    y += 6;

    services.forEach((order, idx) => {
      const motoLabel = `${safeText(order.motorcycle?.brand)} ${safeText(order.motorcycle?.model)} (${safeText(order.motorcycle?.plate, 'S/P')}) · ${safeText(order.serviceType)}`;
      const workLines: string[] = doc.splitTextToSize(motoLabel, 80).slice(0, 2);
      const rowH = Math.max(7, workLines.length * 3.2 + 3);

      ensureSpace(rowH + 2);
      if (idx % 2 === 1) {
        doc.setFillColor(255, 251, 235);
        doc.rect(margin, y, contentWidth, rowH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.rect(margin, y, contentWidth, rowH, 'S');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(71, 85, 105);
      doc.text(formatShortDateVE(order.createdAt), margin + 2, y + 4.2);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(safeText(order.orderNumber, 'ORD'), margin + 22, y + 4.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(51, 65, 85);
      doc.text(workLines, margin + 48, y + 3.8);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(180, 83, 9);
      doc.text(safeText(order.status, 'Pendiente'), margin + 132, y + 4.2);

      doc.setTextColor(15, 23, 42);
      doc.text(formatUSD(safeNum(order.totalCost, 0)), margin + contentWidth - 2, y + 4.2, { align: 'right' });

      y += rowH;
    });

    y += 6;
  }

  // --- PAYMENT INSTRUCTIONS BOX (ONLY IF PENDING BALANCE > 0) ---
  if (summary.totalPendingUSD > 0.01) {
    ensureSpace(30);
    const boxH = 24;
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(245, 158, 11);
    doc.setLineWidth(0.4);
    doc.roundedRect(margin, y, contentWidth, boxH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(146, 64, 14);
    doc.text('DATOS BANCARIOS PARA CANCELAR SALDO PENDIENTE:', margin + 4, y + 5.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(190, 18, 60);
    doc.text(
      `Saldo Pendiente Total: ${formatUSD(summary.totalPendingUSD)} (${formatBs(summary.totalPendingBs)} a tasa BCV)`,
      margin + 4,
      y + 10.5
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(120, 53, 15);
    doc.text(
      `• Pago Móvil: ${safeText(bankDetails.pagoMovilBank)}  |  Tel: ${safeText(bankDetails.pagoMovilPhone)}  |  RIF: ${safeText(bankDetails.pagoMovilId)}`,
      margin + 4,
      y + 15.2
    );
    doc.text(
      `• Transferencia: ${safeText(bankDetails.bankTransferName)} (Cta: ${safeText(bankDetails.bankTransferAccount)})`,
      margin + 4,
      y + 19.2
    );
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.8);
    doc.text(
      `Por favor enviar el comprobante de pago al WhatsApp ${safeText(safeSettings.whatsapp || safeSettings.phone)}`,
      margin + 4,
      y + 22.8
    );
    y += boxH + 6;
  }

  // --- FOOTER NOTE ---
  ensureSpace(12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.3);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Este reporte administrativo resume el historial de compras, abonos registrados y saldo pendiente del cliente.',
    pageWidth / 2,
    y + 3,
    { align: 'center' }
  );

  return doc;
}

export function downloadCustomerHistoryPDF(
  customer: Customer,
  custSales: Sale[],
  custServices: ServiceOrder[],
  settings: BusinessSettings
): void {
  const doc = generateCustomerHistoryPDF(customer, custSales, custServices, settings);
  const safeName = safeText(customer?.name, 'Cliente').slice(0, 28);
  const dateTag = new Date().toISOString().slice(0, 10);
  triggerPdfDownload(doc, `Reporte_Historial_${safeName}_${dateTag}_MotoCristoc.pdf`);
}

export function getCustomerHistoryPDFBlob(
  customer: Customer,
  custSales: Sale[],
  custServices: ServiceOrder[],
  settings: BusinessSettings
): Blob {
  const doc = generateCustomerHistoryPDF(customer, custSales, custServices, settings);
  return new Blob([doc.output('arraybuffer')], { type: 'application/pdf' });
}
