import {
  BusinessSettings,
  BusinessExpense,
  Sale,
  ServiceOrder,
  TreasuryAccount,
  TreasuryMovement,
  isRealMotorcyclePlate,
  isSeatCoverOrder,
  isSeatUpholsteryOrder,
} from '../types';
import { formatUSD, formatBs } from './whatsapp';
import { getVenezuelaTodayYMD } from './profitability';

export interface TelegramSendResult {
  ok: boolean;
  error?: string;
}

/**
 * Escapes HTML special characters required by Telegram parse_mode: 'HTML'.
 */
export function escapeTelegramHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function isTelegramConfigured(settings?: Partial<BusinessSettings> | null): boolean {
  return Boolean(settings?.telegramBotToken?.trim() && settings?.telegramChatId?.trim());
}

export function isTelegramAlertsActive(settings?: Partial<BusinessSettings> | null): boolean {
  return Boolean(settings?.telegramAlertsEnabled && isTelegramConfigured(settings));
}

function getCaracasTimestamp(): string {
  try {
    return new Date().toLocaleString('es-VE', {
      timeZone: 'America/Caracas',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return new Date().toLocaleString('es-VE');
  }
}

function getRecordDateYMD(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    try {
      const d = new Date(trimmed);
      if (!Number.isNaN(d.getTime())) {
        const parts = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'America/Caracas',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(d);
        const y = parts.find((p) => p.type === 'year')?.value;
        const m = parts.find((p) => p.type === 'month')?.value;
        const day = parts.find((p) => p.type === 'day')?.value;
        if (y && m && day) return `${y}-${m}-${day}`;
      }
    } catch {
      // Fallback below
    }
    return trimmed.slice(0, 10);
  }
  return trimmed.slice(0, 10);
}

/**
 * Truncates long HTML messages cleanly within Telegram's 4096-character limit.
 */
function clampTelegramText(text: string, maxLen = 3900): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen).trimEnd()}\n<i>…(resumen recortado)</i>`;
}

/**
 * Sends an HTML-formatted message via the Telegram Bot API.
 * Never throws: always returns { ok, error } so callers are never blocked.
 */
export async function sendTelegramMessage(params: {
  botToken?: string;
  chatId?: string;
  text: string;
  timeoutMs?: number;
}): Promise<TelegramSendResult> {
  const token = (params.botToken || '').trim();
  const chatId = (params.chatId || '').trim();

  if (!token || !chatId) {
    return { ok: false, error: 'Falta el Bot Token o el Chat ID de Telegram.' };
  }

  const endpoint = `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`;
  const timeoutMs = params.timeoutMs ?? 8000;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), timeoutMs)
      : controller
        ? setTimeout(() => controller.abort(), timeoutMs)
        : undefined;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: clampTelegramText(params.text),
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      ...(controller ? { signal: controller.signal } : {}),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || data?.ok === false) {
      return {
        ok: false,
        error:
          typeof data?.description === 'string' && data.description.trim()
            ? data.description.trim()
            : `Telegram respondió con código ${response.status}`,
      };
    }

    return { ok: true };
  } catch (err: any) {
    const msg =
      err?.name === 'AbortError'
        ? 'Tiempo de espera agotado al conectar con Telegram.'
        : 'No se pudo conectar con Telegram (verifica tu conexión a internet).';
    return { ok: false, error: msg };
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer as any);
    }
  }
}

/**
 * Fire-and-forget background Telegram alert.
 * Guaranteed never to throw, block, or show disruptive errors to cashiers/staff.
 */
export function sendTelegramNotificationInBackground(
  settings: Partial<BusinessSettings> | null | undefined,
  htmlText: string
): void {
  try {
    if (!isTelegramAlertsActive(settings)) return;
    void sendTelegramMessage({
      botToken: settings?.telegramBotToken,
      chatId: settings?.telegramChatId,
      text: htmlText,
    }).catch(() => {});
  } catch {
    // Silent by design so POS/taller workflows are never interrupted
  }
}

function getBusinessLabel(settings?: Partial<BusinessSettings> | null): string {
  return escapeTelegramHtml(
    settings?.commercialName || settings?.name || 'Servimotos Cristo Centro'
  );
}

export function buildTelegramTestMessage(settings?: Partial<BusinessSettings> | null): string {
  const rate = Number(settings?.bcvRate) || 0;
  return [
    `<b>✅ Conexión con Telegram Exitosa</b>`,
    `<b>Negocio:</b> ${getBusinessLabel(settings)}`,
    `<b>Tasa BCV actual:</b> Bs. ${rate.toFixed(2)}`,
    `<b>Fecha:</b> ${escapeTelegramHtml(getCaracasTimestamp())}`,
    '',
    'A partir de ahora recibirás alertas en tiempo real de ventas, órdenes de taller y abonos de deuda.',
  ].join('\n');
}

function formatPaymentTypeLabel(paymentType?: Sale['paymentType']): string {
  switch (paymentType) {
    case 'CREDITO':
      return 'Crédito';
    case 'APARTADO':
      return 'Apartado';
    case 'MIXTO':
      return 'Mixto';
    case 'MERCADOLIBRE':
      return 'MercadoLibre';
    case 'CONTADO':
    default:
      return 'Contado';
  }
}

export function buildTelegramSaleMessage(
  sale: Sale,
  settings: Partial<BusinessSettings> | null | undefined,
  fallbackSellerName?: string
): string {
  const rate = Number(sale.bcvRate) || Number(settings?.bcvRate) || 1;
  const totalUSD = Number(sale.total) || 0;
  const totalBs = Number(sale.totalBs) || totalUSD * rate;
  const items = Array.isArray(sale.items) ? sale.items : [];
  const maxVisible = 8;
  const itemLines = items.slice(0, maxVisible).map((it) => {
    const qty = Number(it.quantity) || 1;
    const price = Number(it.total ?? it.unitPrice * qty) || 0;
    return `  • ${qty}x ${escapeTelegramHtml(it.name)} — ${formatUSD(price)}`;
  });
  if (items.length > maxVisible) {
    itemLines.push(`  • <i>...y ${items.length - maxVisible} ítem(s) más</i>`);
  }

  let methodText = escapeTelegramHtml(sale.paymentMethod || 'N/A');
  if (sale.paymentType === 'MIXTO' && Array.isArray(sale.paymentSplits) && sale.paymentSplits.length > 0) {
    const splitsText = sale.paymentSplits
      .map((sp) => {
        const label = sp.splitType === 'CREDITO' ? 'Crédito' : sp.paymentMethod;
        return `${label} ${formatUSD(Number(sp.amountUSD) || 0)}`;
      })
      .join(' + ');
    methodText = escapeTelegramHtml(splitsText);
  }

  const seller = escapeTelegramHtml(
    sale.soldByUserName || fallbackSellerName || 'Sistema'
  );
  const customer = escapeTelegramHtml(sale.customerName || 'Cliente Mostrador');

  const lines = [
    `<b>🧾 Nueva Venta Registrada</b>`,
    `<b>Factura:</b> #${escapeTelegramHtml(sale.invoiceNumber)} (${formatPaymentTypeLabel(sale.paymentType)})`,
    `<b>Cliente:</b> ${customer}`,
    `<b>Atendido por:</b> ${seller}`,
    `<b>Método de pago:</b> ${methodText}`,
    '',
    `<b>Productos / Servicios:</b>`,
    ...(itemLines.length > 0 ? itemLines : ['  • Sin detalle']),
    '',
    `<b>Total USD:</b> ${formatUSD(totalUSD)}`,
    `<b>Total Bs.:</b> ${formatBs(totalBs)} <i>(BCV ${rate.toFixed(2)})</i>`,
  ];

  if (
    (sale.paymentType === 'CREDITO' || sale.paymentType === 'APARTADO') &&
    totalUSD - (Number(sale.creditPaidAmount) || 0) > 0.01
  ) {
    const pending = Math.max(0, totalUSD - (Number(sale.creditPaidAmount) || 0));
    lines.push(`<b>Pendiente:</b> ${formatUSD(pending)} (Abonado: ${formatUSD(Number(sale.creditPaidAmount) || 0)})`);
  }

  lines.push(`<i>${escapeTelegramHtml(getCaracasTimestamp())}</i>`);
  return lines.join('\n');
}

function getOrderStatusLabel(status: ServiceOrder['status']): string {
  switch (status) {
    case 'CREADA':
      return 'Creada / En espera';
    case 'EN_PROCESO':
      return 'En Proceso';
    case 'CULMINADA':
      return 'Culminada';
    case 'ENTREGADA':
      return 'Entregada';
    default:
      return status;
  }
}

function getOrderVehicleLabel(order: ServiceOrder): string {
  const brandModel = [order.motorcycle?.brand, order.motorcycle?.model]
    .map((v) => (v || '').trim())
    .filter(Boolean)
    .join(' ');
  const plate = isRealMotorcyclePlate(order.motorcycle?.plate)
    ? (order.motorcycle?.plate || '').trim().toUpperCase()
    : '';
  if (isSeatCoverOrder(order)) {
    return brandModel ? `Solo forro ${brandModel}` : 'Solo forro';
  }
  if (isSeatUpholsteryOrder(order)) {
    return brandModel ? `Asiento ${brandModel}` : 'Asiento';
  }
  return brandModel ? (plate ? `${brandModel} (${plate})` : brandModel) : plate || 'Sin especificar';
}

export function buildTelegramServiceOrderMessage(
  order: ServiceOrder,
  action: 'CREADA' | 'ACTUALIZADA',
  settings: Partial<BusinessSettings> | null | undefined
): string {
  const rate = Number(order.bcvRate) || Number(settings?.bcvRate) || 1;
  const totalUSD = Number(order.totalCost) || 0;
  const totalBs = Number(order.totalCostBs) || totalUSD * rate;
  const title =
    action === 'CREADA'
      ? '🔧 Nueva Orden de Taller'
      : '🔄 Orden de Taller Actualizada';

  const lines = [
    `<b>${title}</b>`,
    `<b>Orden:</b> #${escapeTelegramHtml(order.orderNumber)}`,
    `<b>Cliente:</b> ${escapeTelegramHtml(order.customerName || 'Cliente')}`,
    `<b>Moto / Asiento:</b> ${escapeTelegramHtml(getOrderVehicleLabel(order))}`,
    `<b>Estado:</b> ${escapeTelegramHtml(getOrderStatusLabel(order.status))}`,
    `<b>Monto:</b> ${formatUSD(totalUSD)} (${formatBs(totalBs)})`,
  ];

  if (order.assignedTechnician) {
    lines.push(`<b>Técnico:</b> ${escapeTelegramHtml(order.assignedTechnician)}`);
  }
  if (order.reportedIssue?.trim()) {
    lines.push(`<b>Trabajo:</b> ${escapeTelegramHtml(order.reportedIssue.trim().slice(0, 180))}`);
  }
  if (order.isWarranty) {
    lines.push(`<b>Nota:</b> Ingreso por garantía`);
  }

  lines.push(`<i>${escapeTelegramHtml(getCaracasTimestamp())}</i>`);
  return lines.join('\n');
}

export function buildTelegramDebtPaymentMessage(
  params: {
    title?: string;
    payerName: string;
    documentRef?: string;
    amountUSD: number;
    amountBs?: number;
    bcvRate?: number;
    paymentMethod?: string;
    reference?: string;
    remainingUSD?: number;
    registeredBy?: string;
    note?: string;
  },
  settings: Partial<BusinessSettings> | null | undefined
): string {
  const rate = Number(params.bcvRate) || Number(settings?.bcvRate) || 1;
  const usd = Number(params.amountUSD) || 0;
  const bs = Number(params.amountBs) || usd * rate;

  const lines = [
    `<b>💵 ${escapeTelegramHtml(params.title || 'Abono / Pago de Deuda Registrado')}</b>`,
    `<b>Cliente / Ref.:</b> ${escapeTelegramHtml(params.payerName || 'N/A')}`,
  ];
  if (params.documentRef) {
    lines.push(`<b>Documento:</b> ${escapeTelegramHtml(params.documentRef)}`);
  }
  lines.push(`<b>Monto:</b> ${formatUSD(usd)} (${formatBs(bs)})`);
  if (params.paymentMethod) {
    lines.push(`<b>Método:</b> ${escapeTelegramHtml(params.paymentMethod)}`);
  }
  if (params.reference) {
    lines.push(`<b>Referencia:</b> ${escapeTelegramHtml(params.reference)}`);
  }
  if (typeof params.remainingUSD === 'number' && Number.isFinite(params.remainingUSD)) {
    lines.push(`<b>Saldo restante:</b> ${formatUSD(Math.max(0, params.remainingUSD))}`);
  }
  if (params.registeredBy) {
    lines.push(`<b>Registrado por:</b> ${escapeTelegramHtml(params.registeredBy)}`);
  }
  if (params.note?.trim()) {
    lines.push(`<b>Nota:</b> ${escapeTelegramHtml(params.note.trim().slice(0, 140))}`);
  }
  lines.push(`<i>${escapeTelegramHtml(getCaracasTimestamp())}</i>`);
  return lines.join('\n');
}

export interface TelegramDailySummaryInput {
  dateYMD?: string;
  sales: Sale[];
  serviceOrders: ServiceOrder[];
  expenses: BusinessExpense[];
  treasuryAccounts: TreasuryAccount[];
  treasuryMovements: TreasuryMovement[];
  settings: Partial<BusinessSettings> | null | undefined;
}

export function buildTelegramDailySummaryMessage(input: TelegramDailySummaryInput): string {
  const dateYMD = input.dateYMD || getVenezuelaTodayYMD();
  const rate = Number(input.settings?.bcvRate) || 1;

  // Sales of the day (exclude voided)
  const todaySales = input.sales.filter(
    (s) => !s.isVoided && s.creditStatus !== 'ANULADO' && getRecordDateYMD(s.createdAt) === dateYMD
  );
  const totalSalesUSD = todaySales.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalSalesBs = todaySales.reduce(
    (sum, s) => sum + (Number(s.totalBs) || (Number(s.total) || 0) * (Number(s.bcvRate) || rate)),
    0
  );

  const byType: Record<string, { count: number; usd: number }> = {};
  const byMethod: Record<string, number> = {};
  todaySales.forEach((s) => {
    const tLabel = formatPaymentTypeLabel(s.paymentType);
    byType[tLabel] = byType[tLabel] || { count: 0, usd: 0 };
    byType[tLabel].count += 1;
    byType[tLabel].usd += Number(s.total) || 0;

    if (s.paymentType === 'MIXTO' && Array.isArray(s.paymentSplits) && s.paymentSplits.length > 0) {
      s.paymentSplits.forEach((sp) => {
        const key = sp.splitType === 'CREDITO' ? 'Crédito' : sp.paymentMethod || 'Otro';
        byMethod[key] = (byMethod[key] || 0) + (Number(sp.amountUSD) || 0);
      });
    } else {
      const key = s.paymentMethod || 'Otro';
      byMethod[key] = (byMethod[key] || 0) + (Number(s.total) || 0);
    }
  });

  // Abonos de crédito recibidos hoy
  let creditPaymentsTodayCount = 0;
  let creditPaymentsTodayUSD = 0;
  input.sales.forEach((s) => {
    if (!Array.isArray(s.creditPayments)) return;
    s.creditPayments.forEach((p) => {
      if (getRecordDateYMD(p.date) === dateYMD) {
        creditPaymentsTodayCount += 1;
        creditPaymentsTodayUSD += Number(p.amountUSD) || 0;
      }
    });
  });

  // Service orders created or updated today
  const ordersCreatedToday = input.serviceOrders.filter(
    (o) => getRecordDateYMD(o.createdAt) === dateYMD
  );
  const ordersCompletedToday = input.serviceOrders.filter(
    (o) =>
      (o.status === 'CULMINADA' || o.status === 'ENTREGADA') &&
      getRecordDateYMD(o.updatedAt) === dateYMD
  );
  const workshopValueTodayUSD = ordersCreatedToday.reduce(
    (sum, o) => sum + (Number(o.totalCost) || 0),
    0
  );

  // Treasury movements (exclude personal accounts and internal transfers for clean business daily cashflow)
  const businessTodayMovs = input.treasuryMovements.filter(
    (m) =>
      !m.isPersonalMovement &&
      !m.transferGroupId &&
      getRecordDateYMD(m.date || m.createdAt) === dateYMD
  );
  const cashInTodayUSD = businessTodayMovs
    .filter((m) => m.type === 'INGRESO')
    .reduce((sum, m) => sum + (Number(m.amountUSD) || 0), 0);
  const cashOutTodayUSD = businessTodayMovs
    .filter((m) => m.type === 'GASTO' || m.type === 'PAGO_PLANIFICADO')
    .reduce((sum, m) => sum + (Number(m.amountUSD) || 0), 0);

  // Expenses recorded today
  const expensesToday = input.expenses.filter(
    (e) => getRecordDateYMD(e.date || e.createdAt) === dateYMD
  );
  const expensesTodayUSD = expensesToday.reduce((sum, e) => sum + (Number(e.amountUSD) || 0), 0);

  // Current business liquidity (non-personal accounts)
  const businessAccounts = input.treasuryAccounts.filter((a) => !a.isPersonalAccount);
  const liquidityByGroup: Record<string, number> = {
    EFECTIVO: 0,
    BANCO_NACIONAL: 0,
    BILLETERA_DIVISAS: 0,
  };
  let totalLiquidityUSD = 0;
  businessAccounts.forEach((acc) => {
    const usdBal = Number(acc.balanceUSD) || 0;
    totalLiquidityUSD += usdBal;
    if (acc.group in liquidityByGroup) {
      liquidityByGroup[acc.group] += usdBal;
    }
  });

  const typeLines = Object.entries(byType).map(
    ([label, info]) => `  • ${escapeTelegramHtml(label)}: ${info.count} (${formatUSD(info.usd)})`
  );
  const methodLines = Object.entries(byMethod)
    .sort((a, b) => b[1] - a[1])
    .map(([label, usd]) => `  • ${escapeTelegramHtml(label)}: ${formatUSD(usd)}`);

  const lines = [
    `<b>📊 Resumen del Día — ${getBusinessLabel(input.settings)}</b>`,
    `<b>Fecha:</b> ${escapeTelegramHtml(dateYMD)} · <b>BCV:</b> Bs. ${rate.toFixed(2)}`,
    '',
    `<b>🧾 Ventas del Día (${todaySales.length})</b>`,
    `  Total facturado: <b>${formatUSD(totalSalesUSD)}</b> (${formatBs(totalSalesBs)})`,
    ...(typeLines.length > 0 ? typeLines : ['  • Sin ventas registradas hoy']),
  ];

  if (methodLines.length > 0) {
    lines.push('', '<b>💳 Desglose por Método:</b>', ...methodLines);
  }

  lines.push(
    '',
    `<b>💵 Cobros y Flujo de Caja Hoy:</b>`,
    `  • Abonos a crédito: ${creditPaymentsTodayCount} (${formatUSD(creditPaymentsTodayUSD)})`,
    `  • Ingresos en Tesorería: ${formatUSD(cashInTodayUSD)}`,
    `  • Egresos en Tesorería: ${formatUSD(cashOutTodayUSD)}`,
    `  • Gastos registrados: ${expensesToday.length} (${formatUSD(expensesTodayUSD)})`,
    `  • Balance neto del día: <b>${formatUSD(cashInTodayUSD - cashOutTodayUSD)}</b>`,
    '',
    `<b>🔧 Taller Hoy:</b>`,
    `  • Órdenes creadas: ${ordersCreatedToday.length} (${formatUSD(workshopValueTodayUSD)})`,
    `  • Culminadas / Entregadas: ${ordersCompletedToday.length}`
  );

  if (businessAccounts.length > 0) {
    lines.push(
      '',
      `<b>🏦 Liquidez Actual del Negocio:</b>`,
      `  • Efectivo: ${formatUSD(liquidityByGroup.EFECTIVO)}`,
      `  • Bancos Nacionales: ${formatUSD(liquidityByGroup.BANCO_NACIONAL)}`,
      `  • Billeteras / USDT: ${formatUSD(liquidityByGroup.BILLETERA_DIVISAS)}`,
      `  • Total Disponible: <b>${formatUSD(totalLiquidityUSD)}</b> (${formatBs(totalLiquidityUSD * rate)})`
    );
  }

  lines.push('', `<i>Generado: ${escapeTelegramHtml(getCaracasTimestamp())}</i>`);
  return lines.join('\n');
}
