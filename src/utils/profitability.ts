import {
  BusinessExpense,
  BusinessSettings,
  FichaForro,
  MercadoLibreEntry,
  OrdenFabricacion,
  Product,
  PurchaseOrder,
  Sale,
  ServiceCommission,
  ServiceOrder,
  TreasuryAccount,
  TreasuryCommitment,
  TreasuryDebt,
  TreasuryMovement,
  isSeatCoverSaleItem,
  productTracksInventory,
} from '../types';
import {
  calculateExchangeGap,
  calculateProductPricing,
  round2,
  suggestPriceFromTargetProfit,
} from './pricing';
import {
  getVariantById,
  getVariantPricingAnalysis,
  productHasVariants,
} from './productVariants';

export type ProfitabilityPeriodPreset =
  | 'HOY'
  | '7D'
  | 'MES_ACTUAL'
  | 'MES_ANTERIOR'
  | '3M'
  | 'TODO'
  | 'PERSONALIZADO';

export interface ProfitabilityDateRange {
  preset: ProfitabilityPeriodPreset;
  startDate: string; // YYYY-MM-DD (empty if TODO without start)
  endDate: string; // YYYY-MM-DD
  label: string;
  daysCount: number;
}

export type ExpenseBucketId =
  | 'ALQUILER'
  | 'NOMINA'
  | 'MATERIA_PRIMA'
  | 'SERVICIOS_PUBLICOS'
  | 'MANTENIMIENTO_OFICINA'
  | 'TRANSPORTE_PUBLICIDAD'
  | 'COMISIONES_BANCARIAS'
  | 'OTROS_OPERATIVOS';

export interface ExpenseBucketSummary {
  id: ExpenseBucketId;
  label: string;
  amountUSD: number;
  amountBs: number;
  count: number;
  shareOfRevenuePct: number;
  shareOfExpensesPct: number;
  isFixedOverhead: boolean;
}

export type CashFlowBucketId =
  | 'VENTAS_COBRO_DIRECTO'
  | 'ABONOS_CREDITO'
  | 'TALLER_TAPICERIA'
  | 'APORTES_OTROS_INGRESOS'
  | 'COMPRAS_PROVEEDORES'
  | 'GASTOS_ALQUILER_NOMINA'
  | 'PAGOS_DEUDAS'
  | 'COMISIONES_BANCARIAS';

export interface CashFlowLineSummary {
  id: CashFlowBucketId;
  label: string;
  direction: 'INFLOW' | 'OUTFLOW';
  amountUSD: number;
  amountBs: number;
  count: number;
}

export interface ChannelProfitSummary {
  channelId: 'POS' | 'MERCADOLIBRE' | 'TIENDA_ONLINE' | 'TALLER' | 'TAPICERIA';
  label: string;
  ordersCount: number;
  salesUSD: number;
  realDivisasSalesUSD: number;
  cogsUSD: number;
  directFeesUSD: number; // ML fees + shipping + fabrication/tech labor
  grossProfitUSD: number;
  grossMarginPct: number;
  avgTicketUSD: number;
}

export interface ProductProfitabilityItem {
  productId: string;
  sku: string;
  name: string;
  category: string;
  stock: number;
  tracksInventory: boolean;
  unitsSold: number;
  revenueUSD: number;
  realRevenueDivisasUSD: number;
  unitReferenceCostUSD: number;
  totalCogsUSD: number;
  grossProfitUSD: number;
  realProfitUSD: number;
  marginPct: number;
  realMarginPct: number;
  currentSalePriceUSD: number;
  currentSalePriceRefUSD: number;
  isBsLaggingRef: boolean;
  suggestedPriceUSD: number; // Precio sugerido para 30% margen real o cubrir brecha
  suggestedPriceRefUSD: number;
  estimatedMonthlyRecoveryUSD: number;
  capitalTiedUSD: number;
}

export interface DailyProfitTrendPoint {
  date: string; // YYYY-MM-DD
  label: string;
  salesUSD: number;
  cogsAndFeesUSD: number;
  expensesUSD: number;
  netProfitUSD: number;
  cashInUSD: number;
  cashOutUSD: number;
}

export interface OptimizationAction {
  id: string;
  priority: 'ALTA' | 'MEDIA' | 'ESTRATEGICA';
  category:
    | 'BRECHA_CAMBIARIA'
    | 'MARGEN_BAJO'
    | 'GASTOS_ALQUILER'
    | 'COBRANZA'
    | 'INVENTARIO_LENTO'
    | 'MERCADOLIBRE';
  title: string;
  summary: string;
  impactUSD: number; // Impacto mensual o inmediato estimado en USD
  impactLabel: string;
  metricCurrent: string;
  metricTarget: string;
  actionType: 'SYNC_FX_PRICES' | 'NAVIGATE' | 'NONE';
  targetView?:
    | 'admin_inventario'
    | 'admin_mayorista'
    | 'admin_gastos'
    | 'admin_tesoreria'
    | 'admin_cuentas_cobrar'
    | 'admin_ventas';
  affectedCount?: number;
}

export interface ProfitabilityInput {
  sales: Sale[];
  serviceOrders: ServiceOrder[];
  products: Product[];
  expenses: BusinessExpense[];
  treasuryAccounts: TreasuryAccount[];
  treasuryMovements: TreasuryMovement[];
  treasuryCommitments: TreasuryCommitment[];
  treasuryDebts: TreasuryDebt[];
  purchaseOrders: PurchaseOrder[];
  serviceCommissions: ServiceCommission[];
  ordenesFabricacionForros: OrdenFabricacion[];
  fichasForros: FichaForro[];
  mlEntries: MercadoLibreEntry[];
  pendingCreditSales: Sale[];
  settings: BusinessSettings;
}

export interface ProfitabilityReport {
  range: ProfitabilityDateRange;
  bcvRate: number;
  usdtRate: number;
  gapPct: number;
  gapFactor: number;

  // P&L (Estado de Resultados)
  activeSalesCount: number;
  grossSalesUSD: number;
  discountsUSD: number;
  netSalesUSD: number;
  realDivisasSalesUSD: number;
  fxGapImpactOnSalesUSD: number;

  cogsNominalUSD: number; // Costo a USD-BCV
  cogsRealDivisasUSD: number; // Costo de reposición en divisas reales
  mlCommissionsUSD: number;
  shippingCostsUSD: number;
  technicianAndLaborCommissionsUSD: number;
  totalDirectCostsUSD: number; // COGS real + comisiones ML + mano obra/técnicos

  grossProfitUSD: number;
  grossMarginPct: number;
  realGrossProfitUSD: number; // Ventas reales divisas - costos reales divisas - comisiones
  realGrossMarginPct: number;

  // Operating Expenses & Rent
  rentExpensesUSD: number;
  payrollExpensesUSD: number;
  rawMaterialExpensesUSD: number;
  fixedOverheadUSD: number; // Alquiler + Nómina + Servicios + Mant + Otros fijos (excl. materia prima)
  totalOperatingExpensesUSD: number; // Incluye materia prima + fijos + comisiones bancarias
  expenseBuckets: ExpenseBucketSummary[];
  unpaidCommitmentsInMonthUSD: number;
  unpaidRentCommitmentsUSD: number;

  // Net Profit & Break-Even
  netOperatingProfitUSD: number; // Utilidad Bruta - Gastos Operativos totales
  netOperatingMarginPct: number;
  realNetProfitUSD: number; // Utilidad Bruta Real Divisas - Gastos Operativos totales
  realNetMarginPct: number;
  netProfitExclRawMaterialStockingUSD: number; // Excluyendo compra de materia prima para stock
  breakEvenSalesUSD: number;
  breakEvenCoveragePct: number;
  dailyAvgSalesUSD: number;
  dailyAvgNetProfitUSD: number;

  // Treasury & Cash Flow (Entradas y Salidas reales de dinero)
  cashInflowsUSD: number;
  cashInflowsPendingSettlementUSD: number;
  cashOutflowsUSD: number;
  netCashFlowUSD: number;
  internalTransfersAndFxVolumeUSD: number;
  cashFlowLines: CashFlowLineSummary[];
  totalTreasuryLiquidityUSD: number;
  pendingReceivablesUSD: number;
  overdueReceivablesUSD: number;
  activeDebtsUSD: number;
  inventoryValueAtCostUSD: number;
  inventoryValueAtSaleUSD: number;
  purchasesCommittedUSD: number;
  purchasesPaidInPeriodUSD: number;

  // Breakdowns
  channels: ChannelProfitSummary[];
  topProfitableProducts: ProductProfitabilityItem[];
  lowMarginProducts: ProductProfitabilityItem[];
  laggingFxProducts: ProductProfitabilityItem[];
  slowMovingStockProducts: ProductProfitabilityItem[];
  dailyTrend: DailyProfitTrendPoint[];

  // Improvement Recommendations
  actions: OptimizationAction[];
  totalEstimatedMonthlyUpsideUSD: number;
}

export interface SimulationParams {
  priceAdjustmentPct: number; // -10 to +25
  volumeGrowthPct: number; // -10 to +40
  cogsReductionPct: number; // 0 to 20
  fixedExpenseReductionPct: number; // 0 to 30
  receivablesCollectionPct: number; // 0 to 100
}

export interface SimulationResult {
  baselineSalesUSD: number;
  simulatedSalesUSD: number;
  baselineCogsAndDirectUSD: number;
  simulatedCogsAndDirectUSD: number;
  baselineGrossProfitUSD: number;
  simulatedGrossProfitUSD: number;
  baselineExpensesUSD: number;
  simulatedExpensesUSD: number;
  baselineNetProfitUSD: number;
  simulatedNetProfitUSD: number;
  baselineNetMarginPct: number;
  simulatedNetMarginPct: number;
  simulatedBreakEvenUSD: number;
  monthlyExtraProfitUSD: number;
  cashUnlockedReceivablesUSD: number;
}

const INTERNAL_TREASURY_CATEGORIES = new Set([
  'Compra de USDT / Divisas',
  'Ingreso de USDT (Compra)',
  'Compra de Dólares en Efectivo',
  'Ingreso de Dólares en Efectivo (Compra)',
  'Venta de USDT / Divisas',
  'Ingreso por Venta de USDT',
  'Transferencia entre Bancos',
]);

export function getVenezuelaTodayYMD(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Caracas',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {}
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function extractYMD(rawDate?: string): string {
  const s = (rawDate || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = new Date(s);
  if (isNaN(parsed.getTime())) {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(s);
    return m ? m[1] : '';
  }
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Caracas',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(parsed);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {}
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(
    parsed.getDate()
  ).padStart(2, '0')}`;
}

function shiftYMD(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays, 12, 0, 0);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function countDaysInclusive(startYmd: string, endYmd: string): number {
  if (!startYmd || !endYmd) return 30;
  const [y1, m1, d1] = startYmd.split('-').map(Number);
  const [y2, m2, d2] = endYmd.split('-').map(Number);
  const t1 = new Date(y1, (m1 || 1) - 1, d1 || 1, 12, 0, 0).getTime();
  const t2 = new Date(y2, (m2 || 1) - 1, d2 || 1, 12, 0, 0).getTime();
  return Math.max(1, Math.round((t2 - t1) / 86400000) + 1);
}

export function resolveProfitabilityDateRange(
  preset: ProfitabilityPeriodPreset,
  customStart?: string,
  customEnd?: string,
  allDatesHint?: string[]
): ProfitabilityDateRange {
  const today = getVenezuelaTodayYMD();
  const [ty, tm] = today.split('-').map(Number);

  if (preset === 'HOY') {
    return { preset, startDate: today, endDate: today, label: 'Hoy', daysCount: 1 };
  }
  if (preset === '7D') {
    const start = shiftYMD(today, -6);
    return { preset, startDate: start, endDate: today, label: 'Últimos 7 días', daysCount: 7 };
  }
  if (preset === 'MES_ACTUAL') {
    const start = `${ty}-${String(tm).padStart(2, '0')}-01`;
    return {
      preset,
      startDate: start,
      endDate: today,
      label: 'Mes actual',
      daysCount: countDaysInclusive(start, today),
    };
  }
  if (preset === 'MES_ANTERIOR') {
    const firstCurrent = new Date(ty, tm - 1, 1, 12, 0, 0);
    const lastPrev = new Date(firstCurrent.getTime() - 86400000);
    const py = lastPrev.getFullYear();
    const pm = lastPrev.getMonth() + 1;
    const start = `${py}-${String(pm).padStart(2, '0')}-01`;
    const end = `${py}-${String(pm).padStart(2, '0')}-${String(lastPrev.getDate()).padStart(2, '0')}`;
    return {
      preset,
      startDate: start,
      endDate: end,
      label: 'Mes anterior',
      daysCount: countDaysInclusive(start, end),
    };
  }
  if (preset === '3M') {
    const startDt = new Date(ty, tm - 3, 1, 12, 0, 0);
    const start = `${startDt.getFullYear()}-${String(startDt.getMonth() + 1).padStart(2, '0')}-01`;
    return {
      preset,
      startDate: start,
      endDate: today,
      label: 'Últimos 3 meses',
      daysCount: countDaysInclusive(start, today),
    };
  }
  if (preset === 'PERSONALIZADO') {
    const start = customStart || `${ty}-${String(tm).padStart(2, '0')}-01`;
    const end = customEnd && customEnd >= start ? customEnd : today;
    return {
      preset,
      startDate: start,
      endDate: end,
      label: `${start} a ${end}`,
      daysCount: countDaysInclusive(start, end),
    };
  }

  // TODO
  const validDates = (allDatesHint || []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  const minDate = validDates[0] || today;
  const maxDate = validDates[validDates.length - 1] || today;
  return {
    preset: 'TODO',
    startDate: '',
    endDate: '',
    label: 'Todo el historial',
    daysCount: countDaysInclusive(minDate, maxDate > today ? maxDate : today),
  };
}

function isYmdInRange(ymd: string, range: ProfitabilityDateRange): boolean {
  if (!ymd) return false;
  if (range.preset === 'TODO') return true;
  if (range.startDate && ymd < range.startDate) return false;
  if (range.endDate && ymd > range.endDate) return false;
  return true;
}

function normalizeStr(s?: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function classifyExpenseBucket(category?: string, description?: string): ExpenseBucketId {
  const text = `${normalizeStr(category)} ${normalizeStr(description)}`;
  if (text.includes('alquiler') || text.includes('condominio') || text.includes('arriendo')) {
    return 'ALQUILER';
  }
  if (
    text.includes('sueldo') ||
    text.includes('nomina') ||
    text.includes('vale') ||
    text.includes('adelanto') ||
    text.includes('salario')
  ) {
    return 'NOMINA';
  }
  if (
    text.includes('materia prima') ||
    text.includes('tapiceria') ||
    text.includes('insumo') ||
    text.includes('semicuero')
  ) {
    return 'MATERIA_PRIMA';
  }
  if (
    text.includes('servicio') ||
    text.includes('luz') ||
    text.includes('agua') ||
    text.includes('internet') ||
    text.includes('cantv') ||
    text.includes('corriente')
  ) {
    return 'SERVICIOS_PUBLICOS';
  }
  if (
    text.includes('mantenimiento') ||
    text.includes('equipo') ||
    text.includes('papeleria') ||
    text.includes('limpieza') ||
    text.includes('aseo') ||
    text.includes('oficina')
  ) {
    return 'MANTENIMIENTO_OFICINA';
  }
  if (
    text.includes('transporte') ||
    text.includes('envio') ||
    text.includes('publicidad') ||
    text.includes('marketing')
  ) {
    return 'TRANSPORTE_PUBLICIDAD';
  }
  if (text.includes('comision bancaria') || text.includes('comision pago movil')) {
    return 'COMISIONES_BANCARIAS';
  }
  return 'OTROS_OPERATIVOS';
}

const EXPENSE_BUCKET_META: Record<
  ExpenseBucketId,
  { label: string; isFixedOverhead: boolean }
> = {
  ALQUILER: { label: 'Alquiler y Condominio', isFixedOverhead: true },
  NOMINA: { label: 'Sueldos, Nómina y Vales', isFixedOverhead: true },
  SERVICIOS_PUBLICOS: { label: 'Servicios Públicos (Luz, Agua, Internet)', isFixedOverhead: true },
  MANTENIMIENTO_OFICINA: { label: 'Mantenimiento, Papelería y Aseo', isFixedOverhead: true },
  TRANSPORTE_PUBLICIDAD: { label: 'Transporte, Envíos y Publicidad', isFixedOverhead: false },
  MATERIA_PRIMA: { label: 'Materia Prima (Tapicería / Insumos)', isFixedOverhead: false },
  COMISIONES_BANCARIAS: { label: 'Comisiones Bancarias / Transferencias', isFixedOverhead: false },
  OTROS_OPERATIVOS: { label: 'Otros Gastos / Impuestos / Deudas', isFixedOverhead: true },
};

function isDivisaPaymentMethod(method?: string): boolean {
  const m = normalizeStr(method);
  return m.includes('dolares') || m.includes('binance') || m.includes('usdt') || m.includes('divisa');
}

function getSaleRealDivisasUSD(sale: Sale, currentBcvRate: number, currentUsdtRate: number): number {
  const saleBcv = Number(sale.bcvRate) > 0 ? Number(sale.bcvRate) : currentBcvRate;
  const safeUsdt = currentUsdtRate > 0 ? currentUsdtRate : saleBcv;
  const total = Math.max(0, Number(sale.total) || 0);
  if (total <= 0) return 0;

  if (sale.paymentType === 'MIXTO' && Array.isArray(sale.paymentSplits) && sale.paymentSplits.length > 0) {
    let splitReal = 0;
    let coveredUSD = 0;
    sale.paymentSplits.forEach((sp) => {
      const amt = Math.max(0, Number(sp.amountUSD) || 0);
      coveredUSD += amt;
      if (sp.splitType !== 'CREDITO' && isDivisaPaymentMethod(sp.paymentMethod)) {
        splitReal += amt;
      } else {
        splitReal += (amt * saleBcv) / safeUsdt;
      }
    });
    if (coveredUSD > 0) {
      const remainder = Math.max(0, total - coveredUSD);
      return round2(splitReal + (remainder * saleBcv) / safeUsdt);
    }
  }

  if (
    sale.paymentType !== 'CREDITO' &&
    sale.paymentType !== 'APARTADO' &&
    isDivisaPaymentMethod(sale.paymentMethod)
  ) {
    return round2(total);
  }

  return round2((total * saleBcv) / safeUsdt);
}

export function buildProfitabilityReport(
  input: ProfitabilityInput,
  preset: ProfitabilityPeriodPreset,
  customStart?: string,
  customEnd?: string
): ProfitabilityReport {
  const bcvRate = Number(input.settings.bcvRate) > 0 ? Number(input.settings.bcvRate) : 1;
  const gap = calculateExchangeGap(bcvRate, input.settings.usdtRate);
  const usdtRate = gap.usdtRate;

  const allDatesHint: string[] = [
    ...input.sales.map((s) => extractYMD(s.createdAt)),
    ...input.expenses.map((e) => extractYMD(e.date || e.createdAt)),
    ...input.treasuryMovements.map((m) => extractYMD(m.date || m.createdAt)),
  ].filter(Boolean);

  const range = resolveProfitabilityDateRange(preset, customStart, customEnd, allDatesHint);

  // Product lookup maps
  const productById = new Map<string, Product>();
  const productBySku = new Map<string, Product>();
  const productPricingMap = new Map<string, ReturnType<typeof calculateProductPricing>>();

  input.products.forEach((p) => {
    productById.set(p.id, p);
    if (p.sku) productBySku.set(p.sku.trim().toLowerCase(), p);
    productPricingMap.set(p.id, calculateProductPricing(p, bcvRate, usdtRate));
  });

  // Match cover cost fallback from FichasForros when seat cover item has no inventory product
  const avgFichaCostUSD = (() => {
    const valid = input.fichasForros.filter((f) => (Number(f.costoTotalCalculadoUSD) || 0) > 0);
    if (valid.length === 0) return 0;
    return valid.reduce((s, f) => s + (Number(f.costoTotalCalculadoUSD) || 0), 0) / valid.length;
  })();

  // Active non-voided sales in range
  const activeSalesInRange = input.sales.filter(
    (s) => !s.isVoided && isYmdInRange(extractYMD(s.createdAt), range)
  );

  let grossSalesUSD = 0;
  let discountsUSD = 0;
  let netSalesUSD = 0;
  let realDivisasSalesUSD = 0;
  let cogsNominalUSD = 0;
  let cogsRealDivisasUSD = 0;
  let mlCommissionsUSD = 0;
  let shippingCostsUSD = 0;
  let fabricationLaborOnSalesUSD = 0;

  const saleIdsWithFabricationLabor = new Set<string>();
  const serviceOrderIdsWithFabricationLabor = new Set<string>();

  const channelMap = new Map<
    ChannelProfitSummary['channelId'],
    {
      label: string;
      ordersCount: number;
      salesUSD: number;
      realDivisasSalesUSD: number;
      cogsUSD: number;
      directFeesUSD: number;
    }
  >([
    ['POS', { label: 'Punto de Venta (Mostrador)', ordersCount: 0, salesUSD: 0, realDivisasSalesUSD: 0, cogsUSD: 0, directFeesUSD: 0 }],
    ['MERCADOLIBRE', { label: 'MercadoLibre', ordersCount: 0, salesUSD: 0, realDivisasSalesUSD: 0, cogsUSD: 0, directFeesUSD: 0 }],
    ['TIENDA_ONLINE', { label: 'Tienda Online (Web)', ordersCount: 0, salesUSD: 0, realDivisasSalesUSD: 0, cogsUSD: 0, directFeesUSD: 0 }],
    ['TALLER', { label: 'Taller de Mecánica', ordersCount: 0, salesUSD: 0, realDivisasSalesUSD: 0, cogsUSD: 0, directFeesUSD: 0 }],
    ['TAPICERIA', { label: 'Tapicería de Asientos', ordersCount: 0, salesUSD: 0, realDivisasSalesUSD: 0, cogsUSD: 0, directFeesUSD: 0 }],
  ]);

  const productPerfMap = new Map<
    string,
    {
      product: Product;
      unitsSold: number;
      revenueUSD: number;
      realRevenueDivisasUSD: number;
      totalCogsUSD: number;
    }
  >();

  const dailyMap = new Map<
    string,
    { salesUSD: number; cogsAndFeesUSD: number; expensesUSD: number; cashInUSD: number; cashOutUSD: number }
  >();

  const ensureDay = (ymd: string) => {
    let entry = dailyMap.get(ymd);
    if (!entry) {
      entry = { salesUSD: 0, cogsAndFeesUSD: 0, expensesUSD: 0, cashInUSD: 0, cashOutUSD: 0 };
      dailyMap.set(ymd, entry);
    }
    return entry;
  };

  activeSalesInRange.forEach((sale) => {
    const ymd = extractYMD(sale.createdAt);
    const saleTotal = Math.max(0, Number(sale.total) || 0);
    const saleSubtotal = Math.max(saleTotal, Number(sale.subtotal) || saleTotal);
    const saleDiscount = Math.max(0, Number(sale.discount) || 0);
    const realRev = getSaleRealDivisasUSD(sale, bcvRate, usdtRate);
    const saleRealRatio = saleTotal > 0 ? realRev / saleTotal : 1;

    grossSalesUSD += saleSubtotal;
    discountsUSD += saleDiscount;
    netSalesUSD += saleTotal;
    realDivisasSalesUSD += realRev;

    const mlFee =
      sale.paymentType === 'MERCADOLIBRE'
        ? Math.max(0, Number(sale.mercadolibreCommissionUSD) || 0)
        : 0;
    const shipCost = sale.hasShipping ? Math.max(0, Number(sale.shippingCostUSD) || 0) : 0;
    mlCommissionsUSD += mlFee;
    shippingCostsUSD += shipCost;

    let saleCogsNominal = 0;
    let saleCogsReal = 0;

    (sale.items || []).forEach((item) => {
      const qty = Math.max(0, Number(item.quantity) || 0);
      if (qty <= 0) return;

      const prod =
        (item.productId ? productById.get(item.productId) : undefined) ||
        (item.sku ? productBySku.get(item.sku.trim().toLowerCase()) : undefined);

      if (prod) {
        const matchedVariant = item.variantId ? getVariantById(prod, item.variantId) : undefined;
        const pricing = matchedVariant
          ? getVariantPricingAnalysis(prod, matchedVariant, bcvRate, usdtRate)
          : productPricingMap.get(prod.id) || calculateProductPricing(prod, bcvRate, usdtRate);
        const itemNomCost = pricing.costUsdAtBcv * qty;
        const itemRealCost = pricing.referenceCostUSD * qty;
        saleCogsNominal += itemNomCost;
        saleCogsReal += itemRealCost;

        const existingPerf = productPerfMap.get(prod.id) || {
          product: prod,
          unitsSold: 0,
          revenueUSD: 0,
          realRevenueDivisasUSD: 0,
          totalCogsUSD: 0,
        };
        const itemRev = Math.max(0, Number(item.total) || (Number(item.unitPrice) || 0) * qty);
        existingPerf.unitsSold += qty;
        existingPerf.revenueUSD += itemRev;
        existingPerf.realRevenueDivisasUSD += itemRev * saleRealRatio;
        existingPerf.totalCogsUSD += itemRealCost;
        productPerfMap.set(prod.id, existingPerf);
      } else if (!item.isService && isSeatCoverSaleItem(item) && !sale.coverFabricationLabor) {
        const fallbackUnitCost = avgFichaCostUSD > 0 ? avgFichaCostUSD : 0;
        saleCogsNominal += fallbackUnitCost * qty;
        saleCogsReal += fallbackUnitCost * qty;
      }
    });

    // Cover fabrication labor (materials + cutter + sewer) attached to Sale
    let saleLaborDirect = 0;
    if (sale.coverFabricationLabor) {
      const labor = sale.coverFabricationLabor;
      const matCost = Math.max(0, Number(labor.materialCostUSD) || 0);
      const cutPay = Math.max(0, Number(labor.cutterPayUSD) || 0);
      const sewPay = Math.max(0, Number(labor.sewerPayUSD) || 0);
      // Avoid adding materialCost twice if product COGS was already counted from catalog
      if (saleCogsReal <= 0.01 && matCost > 0) {
        saleCogsNominal += matCost;
        saleCogsReal += matCost;
      }
      saleLaborDirect += cutPay + sewPay;
      fabricationLaborOnSalesUSD += saleLaborDirect;
      if (sale.id) saleIdsWithFabricationLabor.add(sale.id);
      if (sale.serviceOrderId) serviceOrderIdsWithFabricationLabor.add(sale.serviceOrderId);
    }

    cogsNominalUSD += saleCogsNominal;
    cogsRealDivisasUSD += saleCogsReal;

    const channelId: ChannelProfitSummary['channelId'] =
      sale.paymentType === 'MERCADOLIBRE'
        ? 'MERCADOLIBRE'
        : sale.source === 'TAPICERIA' || sale.serviceEntryType === 'ASIENTO' || sale.serviceEntryType === 'FORRO'
          ? 'TAPICERIA'
          : sale.source === 'TALLER' || sale.serviceOrderId
            ? 'TALLER'
            : sale.source === 'TIENDA_ONLINE'
              ? 'TIENDA_ONLINE'
              : 'POS';

    const ch = channelMap.get(channelId)!;
    ch.ordersCount += 1;
    ch.salesUSD += saleTotal;
    ch.realDivisasSalesUSD += realRev;
    ch.cogsUSD += saleCogsReal;
    ch.directFeesUSD += mlFee + saleLaborDirect;

    if (ymd) {
      const d = ensureDay(ymd);
      d.salesUSD += saleTotal;
      d.cogsAndFeesUSD += saleCogsReal + mlFee + saleLaborDirect;
    }
  });

  // Check manual ML charges in period (CARGO_MANUAL not tied to a sale invoice)
  input.mlEntries.forEach((entry) => {
    if (
      entry.type === 'CARGO_MANUAL' &&
      entry.amountUSD > 0 &&
      isYmdInRange(extractYMD(entry.createdAt), range)
    ) {
      mlCommissionsUSD += entry.amountUSD;
      const mlCh = channelMap.get('MERCADOLIBRE')!;
      mlCh.directFeesUSD += entry.amountUSD;
    }
  });

  // Technician commissions in range not already counted via sale.coverFabricationLabor
  let technicianCommissionsExtraUSD = 0;
  input.serviceCommissions.forEach((comm) => {
    const commYmd = extractYMD(comm.workDate || comm.createdAt);
    if (!isYmdInRange(commYmd, range)) return;
    const isCoverLaborRole = comm.roleTag === 'CORTE_FORRO' || comm.roleTag === 'COSTURA_FORRO';
    if (
      isCoverLaborRole &&
      ((comm.saleId && saleIdsWithFabricationLabor.has(comm.saleId)) ||
        (comm.serviceOrderId && serviceOrderIdsWithFabricationLabor.has(comm.serviceOrderId)))
    ) {
      return;
    }
    const amt = Math.max(0, Number(comm.commissionAmountUSD) || 0);
    technicianCommissionsExtraUSD += amt;

    const targetChannel: ChannelProfitSummary['channelId'] = isCoverLaborRole ? 'TAPICERIA' : 'TALLER';
    const ch = channelMap.get(targetChannel)!;
    ch.directFeesUSD += amt;

    if (commYmd) {
      ensureDay(commYmd).cogsAndFeesUSD += amt;
    }
  });

  const technicianAndLaborCommissionsUSD = round2(
    fabricationLaborOnSalesUSD + technicianCommissionsExtraUSD
  );
  const totalDirectCostsUSD = round2(
    cogsRealDivisasUSD + mlCommissionsUSD + technicianAndLaborCommissionsUSD
  );

  netSalesUSD = round2(netSalesUSD);
  grossSalesUSD = round2(grossSalesUSD);
  discountsUSD = round2(discountsUSD);
  realDivisasSalesUSD = round2(realDivisasSalesUSD);
  const fxGapImpactOnSalesUSD = round2(Math.max(0, netSalesUSD - realDivisasSalesUSD));

  const grossProfitUSD = round2(
    netSalesUSD - cogsNominalUSD - mlCommissionsUSD - technicianAndLaborCommissionsUSD
  );
  const grossMarginPct = netSalesUSD > 0 ? round2((grossProfitUSD / netSalesUSD) * 100) : 0;

  const realGrossProfitUSD = round2(realDivisasSalesUSD - totalDirectCostsUSD);
  const realGrossMarginPct =
    realDivisasSalesUSD > 0 ? round2((realGrossProfitUSD / realDivisasSalesUSD) * 100) : 0;

  // --- Operating Expenses & Rent (BusinessExpenses + unmirrored paid commitments + bank fees) ---
  const expenseBucketTotals = new Map<
    ExpenseBucketId,
    { amountUSD: number; amountBs: number; count: number }
  >(
    (Object.keys(EXPENSE_BUCKET_META) as ExpenseBucketId[]).map((id) => [
      id,
      { amountUSD: 0, amountBs: 0, count: 0 },
    ])
  );

  const mirroredExpenseIds = new Set<string>();
  const mirroredMovementIds = new Set<string>();

  input.expenses.forEach((exp) => {
    const expYmd = extractYMD(exp.date || exp.createdAt);
    if (!isYmdInRange(expYmd, range)) return;
    mirroredExpenseIds.add(exp.id);
    if (exp.treasuryMovementId) mirroredMovementIds.add(exp.treasuryMovementId);

    const bucketId = classifyExpenseBucket(exp.category, exp.description);
    const bucket = expenseBucketTotals.get(bucketId)!;
    const amtUSD = Math.max(0, Number(exp.amountUSD) || 0);
    const amtBs = Math.max(0, Number(exp.amountBs) || amtUSD * (exp.bcvRate || bcvRate));
    bucket.amountUSD += amtUSD;
    bucket.amountBs += amtBs;
    bucket.count += 1;

    if (expYmd) {
      ensureDay(expYmd).expensesUSD += amtUSD;
    }
  });

  // Check paid TreasuryCommitments (non-suppliers) not already mirrored in BusinessExpense
  const commitmentIdsMirroredToExpense = new Set<string>();
  input.treasuryMovements.forEach((mv) => {
    if (mv.commitmentId && mv.expenseId && mirroredExpenseIds.has(mv.expenseId)) {
      commitmentIdsMirroredToExpense.add(mv.commitmentId);
    }
  });
  input.expenses.forEach((exp) => {
    if (exp.linkedCommitmentId) commitmentIdsMirroredToExpense.add(exp.linkedCommitmentId);
  });

  input.treasuryCommitments.forEach((cm) => {
    if (!cm.isPaid || cm.paidByAdvances || cm.category === 'PROVEEDORES') return;
    if (commitmentIdsMirroredToExpense.has(cm.id)) return;
    const cmYmd = extractYMD(cm.paidAt || cm.dueDate);
    if (!isYmdInRange(cmYmd, range)) return;

    const amtUSD = Math.max(0, Number(cm.amountUSD) || 0);
    if (amtUSD <= 0) return;
    const rate = Number(cm.appliedExchangeRate) || Number(cm.bcvRate) || bcvRate;
    const amtBs = Math.max(0, Number(cm.amountBs) || amtUSD * rate);

    const bucketId: ExpenseBucketId =
      cm.category === 'NOMINA_SUELDOS'
        ? 'NOMINA'
        : classifyExpenseBucket(cm.category, cm.title);
    const bucket = expenseBucketTotals.get(bucketId)!;
    bucket.amountUSD += amtUSD;
    bucket.amountBs += amtBs;
    bucket.count += 1;

    if (cmYmd) {
      ensureDay(cmYmd).expensesUSD += amtUSD;
    }
  });

  // Add direct bank fees from TreasuryMovements (e.g. Pago Móvil / transfer commissions)
  input.treasuryMovements.forEach((mv) => {
    if (mv.type !== 'GASTO') return;
    if (mv.expenseId && mirroredExpenseIds.has(mv.expenseId)) return;
    if (mirroredMovementIds.has(mv.id)) return;
    if (normalizeStr(mv.category) !== 'comision bancaria') return;
    const mvYmd = extractYMD(mv.date || mv.createdAt);
    if (!isYmdInRange(mvYmd, range)) return;

    const amtUSD = Math.max(0, Number(mv.amountUSD) || 0);
    const amtBs = Math.max(0, Number(mv.amountBs) || amtUSD * (mv.bcvRate || bcvRate));
    const bucket = expenseBucketTotals.get('COMISIONES_BANCARIAS')!;
    bucket.amountUSD += amtUSD;
    bucket.amountBs += amtBs;
    bucket.count += 1;

    if (mvYmd) {
      ensureDay(mvYmd).expensesUSD += amtUSD;
    }
  });

  let totalOperatingExpensesUSD = 0;
  let fixedOverheadUSD = 0;
  expenseBucketTotals.forEach((val, id) => {
    totalOperatingExpensesUSD += val.amountUSD;
    if (EXPENSE_BUCKET_META[id].isFixedOverhead) {
      fixedOverheadUSD += val.amountUSD;
    }
  });

  totalOperatingExpensesUSD = round2(totalOperatingExpensesUSD);
  fixedOverheadUSD = round2(fixedOverheadUSD);

  const rentExpensesUSD = round2(expenseBucketTotals.get('ALQUILER')!.amountUSD);
  const payrollExpensesUSD = round2(expenseBucketTotals.get('NOMINA')!.amountUSD);
  const rawMaterialExpensesUSD = round2(expenseBucketTotals.get('MATERIA_PRIMA')!.amountUSD);

  const expenseBuckets: ExpenseBucketSummary[] = (
    Object.keys(EXPENSE_BUCKET_META) as ExpenseBucketId[]
  )
    .map((id) => {
      const val = expenseBucketTotals.get(id)!;
      const meta = EXPENSE_BUCKET_META[id];
      return {
        id,
        label: meta.label,
        amountUSD: round2(val.amountUSD),
        amountBs: round2(val.amountBs),
        count: val.count,
        shareOfRevenuePct: netSalesUSD > 0 ? round2((val.amountUSD / netSalesUSD) * 100) : 0,
        shareOfExpensesPct:
          totalOperatingExpensesUSD > 0
            ? round2((val.amountUSD / totalOperatingExpensesUSD) * 100)
            : 0,
        isFixedOverhead: meta.isFixedOverhead,
      };
    })
    .filter((b) => b.amountUSD > 0 || b.id === 'ALQUILER' || b.id === 'NOMINA')
    .sort((a, b) => b.amountUSD - a.amountUSD);

  // Unpaid commitments due in range (or current month if TODO)
  let unpaidCommitmentsInMonthUSD = 0;
  let unpaidRentCommitmentsUSD = 0;
  input.treasuryCommitments.forEach((cm) => {
    if (cm.isPaid || cm.category === 'PROVEEDORES') return;
    const dueYmd = extractYMD(cm.dueDate);
    if (range.preset !== 'TODO' && !isYmdInRange(dueYmd, range)) return;
    const amt = Math.max(0, Number(cm.amountUSD) || 0);
    unpaidCommitmentsInMonthUSD += amt;
    if (normalizeStr(cm.title).includes('alquiler') || normalizeStr(cm.title).includes('condominio')) {
      unpaidRentCommitmentsUSD += amt;
    }
  });
  unpaidCommitmentsInMonthUSD = round2(unpaidCommitmentsInMonthUSD);
  unpaidRentCommitmentsUSD = round2(unpaidRentCommitmentsUSD);

  const netOperatingProfitUSD = round2(grossProfitUSD - totalOperatingExpensesUSD);
  const netOperatingMarginPct =
    netSalesUSD > 0 ? round2((netOperatingProfitUSD / netSalesUSD) * 100) : 0;

  const realNetProfitUSD = round2(realGrossProfitUSD - totalOperatingExpensesUSD);
  const realNetMarginPct =
    realDivisasSalesUSD > 0 ? round2((realNetProfitUSD / realDivisasSalesUSD) * 100) : 0;

  const netProfitExclRawMaterialStockingUSD = round2(
    realNetProfitUSD + rawMaterialExpensesUSD
  );

  const effectiveMarginForBreakEven =
    realGrossMarginPct > 0 ? realGrossMarginPct / 100 : grossMarginPct > 0 ? grossMarginPct / 100 : 0;
  const breakEvenSalesUSD =
    effectiveMarginForBreakEven > 0.01
      ? round2(totalOperatingExpensesUSD / effectiveMarginForBreakEven)
      : 0;
  const breakEvenCoveragePct =
    breakEvenSalesUSD > 0 ? round2((realDivisasSalesUSD / breakEvenSalesUSD) * 100) : 100;

  const dailyAvgSalesUSD = round2(netSalesUSD / Math.max(1, range.daysCount));
  const dailyAvgNetProfitUSD = round2(realNetProfitUSD / Math.max(1, range.daysCount));

  // --- Real Cash Flow (Tesorería Movimientos) ---
  const cashFlowBuckets = new Map<CashFlowBucketId, { amountUSD: number; amountBs: number; count: number }>([
    ['VENTAS_COBRO_DIRECTO', { amountUSD: 0, amountBs: 0, count: 0 }],
    ['ABONOS_CREDITO', { amountUSD: 0, amountBs: 0, count: 0 }],
    ['TALLER_TAPICERIA', { amountUSD: 0, amountBs: 0, count: 0 }],
    ['APORTES_OTROS_INGRESOS', { amountUSD: 0, amountBs: 0, count: 0 }],
    ['COMPRAS_PROVEEDORES', { amountUSD: 0, amountBs: 0, count: 0 }],
    ['GASTOS_ALQUILER_NOMINA', { amountUSD: 0, amountBs: 0, count: 0 }],
    ['PAGOS_DEUDAS', { amountUSD: 0, amountBs: 0, count: 0 }],
    ['COMISIONES_BANCARIAS', { amountUSD: 0, amountBs: 0, count: 0 }],
  ]);

  let cashInflowsUSD = 0;
  let cashInflowsPendingSettlementUSD = 0;
  let cashOutflowsUSD = 0;
  let internalTransfersAndFxVolumeUSD = 0;

  input.treasuryMovements.forEach((mv) => {
    const mvYmd = extractYMD(mv.date || mv.createdAt);
    if (!isYmdInRange(mvYmd, range)) return;

    const amtUSD = Math.max(0, Number(mv.amountUSD) || 0);
    const amtBs = Math.max(0, Number(mv.amountBs) || amtUSD * (mv.bcvRate || bcvRate));

    if (INTERNAL_TREASURY_CATEGORIES.has(mv.category)) {
      if (mv.type === 'INGRESO') {
        internalTransfersAndFxVolumeUSD += amtUSD;
      }
      return;
    }

    const catNorm = normalizeStr(mv.category);
    const descNorm = normalizeStr(mv.description);

    if (mv.type === 'INGRESO') {
      cashInflowsUSD += amtUSD;
      if (mv.settlementStatus === 'PENDIENTE') {
        cashInflowsPendingSettlementUSD += amtUSD;
      }
      let bucketId: CashFlowBucketId = 'APORTES_OTROS_INGRESOS';
      if (catNorm.includes('cobro') || catNorm.includes('abono') || descNorm.includes('abono')) {
        bucketId = 'ABONOS_CREDITO';
      } else if (catNorm.includes('taller') || catNorm.includes('tapiceria')) {
        bucketId = 'TALLER_TAPICERIA';
      } else if (catNorm.includes('venta') || mv.saleId) {
        bucketId = 'VENTAS_COBRO_DIRECTO';
      }
      const b = cashFlowBuckets.get(bucketId)!;
      b.amountUSD += amtUSD;
      b.amountBs += amtBs;
      b.count += 1;

      if (mvYmd) ensureDay(mvYmd).cashInUSD += amtUSD;
    } else {
      cashOutflowsUSD += amtUSD;
      let bucketId: CashFlowBucketId = 'GASTOS_ALQUILER_NOMINA';
      if (catNorm === 'comision bancaria') {
        bucketId = 'COMISIONES_BANCARIAS';
      } else if (mv.debtId || catNorm.startsWith('deuda')) {
        bucketId = 'PAGOS_DEUDAS';
      } else if (mv.purchaseOrderId || catNorm.includes('proveedor')) {
        bucketId = 'COMPRAS_PROVEEDORES';
      }
      const b = cashFlowBuckets.get(bucketId)!;
      b.amountUSD += amtUSD;
      b.amountBs += amtBs;
      b.count += 1;

      if (mvYmd) ensureDay(mvYmd).cashOutUSD += amtUSD;
    }
  });

  cashInflowsUSD = round2(cashInflowsUSD);
  cashInflowsPendingSettlementUSD = round2(cashInflowsPendingSettlementUSD);
  cashOutflowsUSD = round2(cashOutflowsUSD);
  const netCashFlowUSD = round2(cashInflowsUSD - cashOutflowsUSD);
  internalTransfersAndFxVolumeUSD = round2(internalTransfersAndFxVolumeUSD);

  const cashFlowLabels: Record<CashFlowBucketId, { label: string; direction: 'INFLOW' | 'OUTFLOW' }> = {
    VENTAS_COBRO_DIRECTO: { label: 'Cobros de Ventas (POS / Online)', direction: 'INFLOW' },
    ABONOS_CREDITO: { label: 'Cobros de Créditos / Abonos de Clientes', direction: 'INFLOW' },
    TALLER_TAPICERIA: { label: 'Ingresos por Servicios de Taller / Tapicería', direction: 'INFLOW' },
    APORTES_OTROS_INGRESOS: { label: 'Aportes de Capital y Otros Ingresos', direction: 'INFLOW' },
    COMPRAS_PROVEEDORES: { label: 'Pagos a Proveedores / Compras de Mercancía', direction: 'OUTFLOW' },
    GASTOS_ALQUILER_NOMINA: { label: 'Gastos Operativos, Alquileres, Nómina y Materia Prima', direction: 'OUTFLOW' },
    PAGOS_DEUDAS: { label: 'Abonos y Pagos de Deudas Financieras', direction: 'OUTFLOW' },
    COMISIONES_BANCARIAS: { label: 'Comisiones Bancarias / Pago Móvil', direction: 'OUTFLOW' },
  };

  const cashFlowLines: CashFlowLineSummary[] = (Object.keys(cashFlowLabels) as CashFlowBucketId[]).map(
    (id) => {
      const b = cashFlowBuckets.get(id)!;
      return {
        id,
        label: cashFlowLabels[id].label,
        direction: cashFlowLabels[id].direction,
        amountUSD: round2(b.amountUSD),
        amountBs: round2(b.amountBs),
        count: b.count,
      };
    }
  );

  // Treasury Balances, Receivables, Debts, Inventory Valuation
  const totalTreasuryLiquidityUSD = round2(
    input.treasuryAccounts.reduce((sum, acc) => sum + (Number(acc.balanceUSD) || 0), 0)
  );

  const today = getVenezuelaTodayYMD();
  let pendingReceivablesUSD = 0;
  let overdueReceivablesUSD = 0;
  input.pendingCreditSales.forEach((sale) => {
    const pending = Math.max(0, (Number(sale.total) || 0) - (Number(sale.creditPaidAmount) || 0));
    pendingReceivablesUSD += pending;
    if (sale.creditDueDate && sale.creditDueDate < today) {
      overdueReceivablesUSD += pending;
    }
  });
  pendingReceivablesUSD = round2(pendingReceivablesUSD);
  overdueReceivablesUSD = round2(overdueReceivablesUSD);

  const activeDebtsUSD = round2(
    input.treasuryDebts
      .filter((d) => d.status !== 'PAGADA')
      .reduce((sum, d) => sum + Math.max(0, Number(d.remainingAmountUSD) || 0), 0)
  );

  let inventoryValueAtCostUSD = 0;
  let inventoryValueAtSaleUSD = 0;
  input.products.forEach((p) => {
    if (!productTracksInventory(p)) return;
    if (productHasVariants(p)) {
      p.variants!.forEach((v) => {
        const vStock = Math.max(0, Number(v.stock) || 0);
        if (vStock <= 0) return;
        const vPricing = getVariantPricingAnalysis(p, v, bcvRate, usdtRate);
        inventoryValueAtCostUSD += vStock * vPricing.referenceCostUSD;
        inventoryValueAtSaleUSD += vStock * vPricing.realRevenueDivisasUSD;
      });
      return;
    }
    const stock = Math.max(0, Number(p.stock) || 0);
    if (stock <= 0) return;
    const pricing = productPricingMap.get(p.id) || calculateProductPricing(p, bcvRate, usdtRate);
    inventoryValueAtCostUSD += stock * pricing.referenceCostUSD;
    inventoryValueAtSaleUSD += stock * pricing.realRevenueDivisasUSD;
  });
  inventoryValueAtCostUSD = round2(inventoryValueAtCostUSD);
  inventoryValueAtSaleUSD = round2(inventoryValueAtSaleUSD);

  let purchasesCommittedUSD = 0;
  let purchasesPaidInPeriodUSD = 0;
  input.purchaseOrders.forEach((po) => {
    if (isYmdInRange(extractYMD(po.createdAt), range)) {
      purchasesCommittedUSD += Math.max(0, Number(po.totalUSD) || 0);
    }
    (po.payments || []).forEach((pay) => {
      if (isYmdInRange(extractYMD(pay.date), range)) {
        purchasesPaidInPeriodUSD += Math.max(0, Number(pay.amountUSD) || 0);
      }
    });
  });
  purchasesCommittedUSD = round2(purchasesCommittedUSD);
  purchasesPaidInPeriodUSD = round2(purchasesPaidInPeriodUSD);

  // Channels output
  const channels: ChannelProfitSummary[] = Array.from(channelMap.entries()).map(([channelId, ch]) => {
    const grossProfit = round2(ch.realDivisasSalesUSD - ch.cogsUSD - ch.directFeesUSD);
    const marginPct =
      ch.realDivisasSalesUSD > 0 ? round2((grossProfit / ch.realDivisasSalesUSD) * 100) : 0;
    return {
      channelId,
      label: ch.label,
      ordersCount: ch.ordersCount,
      salesUSD: round2(ch.salesUSD),
      realDivisasSalesUSD: round2(ch.realDivisasSalesUSD),
      cogsUSD: round2(ch.cogsUSD),
      directFeesUSD: round2(ch.directFeesUSD),
      grossProfitUSD: grossProfit,
      grossMarginPct: marginPct,
      avgTicketUSD: ch.ordersCount > 0 ? round2(ch.salesUSD / ch.ordersCount) : 0,
    };
  });

  // Product Profitability & Improvement Candidates
  const allProductItems: ProductProfitabilityItem[] = input.products.map((p) => {
    const pricing = productPricingMap.get(p.id) || calculateProductPricing(p, bcvRate, usdtRate);
    const perf = productPerfMap.get(p.id);
    const unitsSold = perf?.unitsSold || 0;
    const revenueUSD = round2(perf?.revenueUSD || 0);
    const realRevenueDivisasUSD = round2(perf?.realRevenueDivisasUSD || 0);
    const totalCogsUSD = round2(perf?.totalCogsUSD || 0);
    const grossProfitUSD = round2(revenueUSD - totalCogsUSD);
    const realProfitUSD = round2(realRevenueDivisasUSD - totalCogsUSD);

    const catalogMarginPct = pricing.profitMarginPct ?? 0;
    const catalogRealMarginPct = pricing.realProfitMarginPct ?? 0;
    const soldRealMarginPct =
      realRevenueDivisasUSD > 0 ? round2((realProfitUSD / realRevenueDivisasUSD) * 100) : catalogRealMarginPct;

    // Target at least 30% margin or cover existing salePriceRefUSD if lagging
    const suggested30 = suggestPriceFromTargetProfit({
      referenceCostUSD: pricing.referenceCostUSD,
      targetPct: Math.max(30, catalogMarginPct),
      mode: 'margin',
      bcvRate,
      usdtRate,
    });

    const targetRefUSD =
      pricing.isBsLaggingRef && pricing.salePriceRefUSD > suggested30.salePriceRefUSD
        ? pricing.salePriceRefUSD
        : suggested30.salePriceRefUSD;

    const targetBcvUSD =
      pricing.isBsLaggingRef && pricing.salePriceRefUSD > suggested30.salePriceRefUSD
        ? round2((pricing.salePriceRefUSD * usdtRate) / bcvRate)
        : suggested30.salePriceUsdBcv;

    const unitRecovery = Math.max(0, targetRefUSD - pricing.realRevenueDivisasUSD);
    const monthlyFactor = range.daysCount > 0 ? 30 / range.daysCount : 1;
    const effectiveUnitsPerMonth = unitsSold > 0 ? unitsSold * monthlyFactor : Math.min(2, Math.max(1, p.stock || 0));
    const estimatedMonthlyRecoveryUSD = round2(unitRecovery * effectiveUnitsPerMonth);

    return {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      stock: Number(p.stock) || 0,
      tracksInventory: productTracksInventory(p),
      unitsSold,
      revenueUSD,
      realRevenueDivisasUSD,
      unitReferenceCostUSD: pricing.referenceCostUSD,
      totalCogsUSD,
      grossProfitUSD,
      realProfitUSD,
      marginPct: revenueUSD > 0 ? round2((grossProfitUSD / revenueUSD) * 100) : catalogMarginPct,
      realMarginPct: soldRealMarginPct,
      currentSalePriceUSD: pricing.salePriceUsdBcv,
      currentSalePriceRefUSD: pricing.salePriceRefUSD,
      isBsLaggingRef: pricing.isBsLaggingRef,
      suggestedPriceUSD: targetBcvUSD,
      suggestedPriceRefUSD: targetRefUSD,
      estimatedMonthlyRecoveryUSD,
      capitalTiedUSD: productTracksInventory(p)
        ? productHasVariants(p)
          ? round2(
              p.variants!.reduce((sum, v) => {
                const vStock = Math.max(0, Number(v.stock) || 0);
                if (vStock <= 0) return sum;
                return sum + vStock * getVariantPricingAnalysis(p, v, bcvRate, usdtRate).referenceCostUSD;
              }, 0)
            )
          : round2(Math.max(0, Number(p.stock) || 0) * pricing.referenceCostUSD)
        : 0,
    };
  });

  const topProfitableProducts = allProductItems
    .filter((i) => i.unitsSold > 0)
    .sort((a, b) => b.realProfitUSD - a.realProfitUSD)
    .slice(0, 12);

  const lowMarginProducts = allProductItems
    .filter(
      (i) =>
        i.unitReferenceCostUSD > 0 &&
        (i.realMarginPct < 18 || i.realProfitUSD < 0) &&
        (i.unitsSold > 0 || i.stock > 0)
    )
    .sort((a, b) => {
      if (a.unitsSold > 0 && b.unitsSold === 0) return -1;
      if (a.unitsSold === 0 && b.unitsSold > 0) return 1;
      return b.estimatedMonthlyRecoveryUSD - a.estimatedMonthlyRecoveryUSD;
    })
    .slice(0, 15);

  const laggingFxProducts = allProductItems
    .filter((i) => i.isBsLaggingRef && (i.stock > 0 || i.unitsSold > 0))
    .sort((a, b) => b.estimatedMonthlyRecoveryUSD - a.estimatedMonthlyRecoveryUSD);

  const slowMovingStockProducts = allProductItems
    .filter((i) => i.tracksInventory && i.stock >= 3 && i.unitsSold === 0 && i.capitalTiedUSD >= 15)
    .sort((a, b) => b.capitalTiedUSD - a.capitalTiedUSD)
    .slice(0, 12);

  // Daily trend points sorted chronologically
  const dailyTrend: DailyProfitTrendPoint[] = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, d]) => ({
      date,
      label: date.slice(5).split('-').reverse().join('/'),
      salesUSD: round2(d.salesUSD),
      cogsAndFeesUSD: round2(d.cogsAndFeesUSD),
      expensesUSD: round2(d.expensesUSD),
      netProfitUSD: round2(d.salesUSD - d.cogsAndFeesUSD - d.expensesUSD),
      cashInUSD: round2(d.cashInUSD),
      cashOutUSD: round2(d.cashOutUSD),
    }));

  // --- Actionable Improvement Engine (Diagnóstico Real) ---
  const actions: OptimizationAction[] = [];
  const monthlyScale = range.daysCount > 0 ? 30 / range.daysCount : 1;

  if (laggingFxProducts.length > 0) {
    const recovery = round2(
      laggingFxProducts.reduce((s, p) => s + p.estimatedMonthlyRecoveryUSD, 0)
    );
    actions.push({
      id: 'act-fx-lag',
      priority: 'ALTA',
      category: 'BRECHA_CAMBIARIA',
      title: `Actualizar ${laggingFxProducts.length} repuesto${laggingFxProducts.length === 1 ? '' : 's'} rezagado${laggingFxProducts.length === 1 ? '' : 's'} frente a la brecha BCV/USDT`,
      summary: `La brecha actual es ${gap.gapPct.toFixed(1)}% (BCV Bs. ${bcvRate.toFixed(2)} vs USDT Bs. ${usdtRate.toFixed(2)}). Estos artículos se venden por debajo de su precio de referencia en divisas reales.`,
      impactUSD: Math.max(recovery, fxGapImpactOnSalesUSD),
      impactLabel: 'Recuperación mensual estimada en margen real',
      metricCurrent: `${laggingFxProducts.length} productos con precio rezagado`,
      metricTarget: '0 productos vendiendo debajo de referencia USDT',
      actionType: 'SYNC_FX_PRICES',
      affectedCount: laggingFxProducts.length,
    });
  }

  if (lowMarginProducts.length > 0) {
    const soldLow = lowMarginProducts.filter((i) => i.unitsSold > 0);
    const potential = round2(
      lowMarginProducts.reduce((s, i) => s + i.estimatedMonthlyRecoveryUSD, 0)
    );
    actions.push({
      id: 'act-low-margin',
      priority: 'ALTA',
      category: 'MARGEN_BAJO',
      title: `Corregir ${lowMarginProducts.length} artículo${lowMarginProducts.length === 1 ? '' : 's'} con margen real inferior al 18%`,
      summary:
        soldLow.length > 0
          ? `${soldLow.length} de ellos tuvieron ventas en el período con utilidad muy ajustada o pérdida al reponer inventario.`
          : 'Ajustar el precio comercial de estos artículos hacia un margen mínimo de 30% protege el capital de reposición.',
      impactUSD: potential,
      impactLabel: 'Ganancia adicional estimada al llevar margen a 30%',
      metricCurrent: `${lowMarginProducts.length} SKU bajo 18% margen real`,
      metricTarget: 'Margen real ≥ 30% sobre venta',
      actionType: 'NAVIGATE',
      targetView: 'admin_inventario',
      affectedCount: lowMarginProducts.length,
    });
  }

  const overheadRatioPct =
    realDivisasSalesUSD > 0 ? round2((fixedOverheadUSD / realDivisasSalesUSD) * 100) : 0;
  if (fixedOverheadUSD > 0 && (overheadRatioPct > 28 || netOperatingProfitUSD < 0)) {
    const targetOverhead = realDivisasSalesUSD * 0.25;
    const excessOverheadMonthly = round2(
      Math.max(fixedOverheadUSD * 0.12, fixedOverheadUSD - targetOverhead) * monthlyScale
    );
    actions.push({
      id: 'act-overhead-rent',
      priority: overheadRatioPct > 40 ? 'ALTA' : 'MEDIA',
      category: 'GASTOS_ALQUILER',
      title: 'Reducir peso de alquileres, nómina y gastos fijos sobre ventas',
      summary: `Los gastos fijos (${'$'}${fixedOverheadUSD.toFixed(2)}, incluyendo alquileres por ${'$'}${rentExpensesUSD.toFixed(2)}) consumen el ${overheadRatioPct.toFixed(1)}% de tus ventas reales. El objetivo saludable es ≤ 25%.`,
      impactUSD: round2(excessOverheadMonthly),
      impactLabel: 'Ahorro o meta de eficiencia mensual',
      metricCurrent: `${overheadRatioPct.toFixed(1)}% de ingresos en gastos fijos`,
      metricTarget: '≤ 25.0% sobre ventas reales',
      actionType: 'NAVIGATE',
      targetView: 'admin_gastos',
    });
  }

  if (pendingReceivablesUSD > 10) {
    actions.push({
      id: 'act-receivables',
      priority: overdueReceivablesUSD > 0 ? 'ALTA' : 'MEDIA',
      category: 'COBRANZA',
      title: `Acelerar cobranza de ${'$'}${pendingReceivablesUSD.toFixed(2)} en cuentas por cobrar`,
      summary:
        overdueReceivablesUSD > 0
          ? `Tienes ${'$'}${overdueReceivablesUSD.toFixed(2)} vencidos que frenan tu liquidez para reponer inventario y pagar alquileres sin descapitalizarte.`
          : 'Convertir estas ventas a crédito en efectivo disponible mejora tu flujo neto de caja sin necesidad de vender más.',
      impactUSD: round2(pendingReceivablesUSD),
      impactLabel: 'Liquidez inmediata recuperable en Tesorería',
      metricCurrent: `$${pendingReceivablesUSD.toFixed(2)} por cobrar`,
      metricTarget: 'Cobrar 100% saldos vencidos esta semana',
      actionType: 'NAVIGATE',
      targetView: 'admin_cuentas_cobrar',
    });
  }

  if (slowMovingStockProducts.length > 0) {
    const totalSlowCapital = round2(
      slowMovingStockProducts.reduce((s, i) => s + i.capitalTiedUSD, 0)
    );
    const estRelease = round2(totalSlowCapital * 0.35);
    actions.push({
      id: 'act-slow-stock',
      priority: 'ESTRATEGICA',
      category: 'INVENTARIO_LENTO',
      title: `Activar rotación de ${'$'}${totalSlowCapital.toFixed(2)} en inventario sin salida`,
      summary: `${slowMovingStockProducts.length} repuestos con existencias altas no registraron ventas en el período. Crear combos con taller o descuentos al mayor libera capital estancado.`,
      impactUSD: estRelease,
      impactLabel: 'Capital de trabajo recuperable con rotación 35%',
      metricCurrent: `$${totalSlowCapital.toFixed(2)} sin rotación`,
      metricTarget: 'Rotar al menos 35% vía Precios al Mayor / Combos',
      actionType: 'NAVIGATE',
      targetView: 'admin_mayorista',
      affectedCount: slowMovingStockProducts.length,
    });
  }

  const mlChannel = channels.find((c) => c.channelId === 'MERCADOLIBRE');
  if (mlChannel && mlChannel.salesUSD > 0 && mlCommissionsUSD > 0) {
    const mlFeePct = round2((mlCommissionsUSD / mlChannel.salesUSD) * 100);
    if (mlFeePct >= 10) {
      actions.push({
        id: 'act-ml-fee',
        priority: 'ESTRATEGICA',
        category: 'MERCADOLIBRE',
        title: 'Proteger margen en ventas por MercadoLibre ante comisiones',
        summary: `Las comisiones de MercadoLibre absorbieron ${'$'}${mlCommissionsUSD.toFixed(2)} (${mlFeePct.toFixed(1)}% del canal). Prioriza dirigir clientes recurrentes hacia tu Tienda Online directa (0% comisión).`,
        impactUSD: round2(mlCommissionsUSD * 0.4 * monthlyScale),
        impactLabel: 'Ahorro mensual migrando 40% de recompra a Tienda Web',
        metricCurrent: `${mlFeePct.toFixed(1)}% costo de comisión ML`,
        metricTarget: 'Recompra directa sin comisión en Mercado Moto CC',
        actionType: 'NAVIGATE',
        targetView: 'admin_ventas',
      });
    }
  }

  actions.sort((a, b) => b.impactUSD - a.impactUSD);
  const totalEstimatedMonthlyUpsideUSD = round2(
    actions.reduce((s, a) => s + a.impactUSD, 0)
  );

  return {
    range,
    bcvRate,
    usdtRate,
    gapPct: gap.gapPct,
    gapFactor: gap.gapFactor,
    activeSalesCount: activeSalesInRange.length,
    grossSalesUSD,
    discountsUSD,
    netSalesUSD,
    realDivisasSalesUSD,
    fxGapImpactOnSalesUSD,
    cogsNominalUSD: round2(cogsNominalUSD),
    cogsRealDivisasUSD: round2(cogsRealDivisasUSD),
    mlCommissionsUSD: round2(mlCommissionsUSD),
    shippingCostsUSD: round2(shippingCostsUSD),
    technicianAndLaborCommissionsUSD,
    totalDirectCostsUSD,
    grossProfitUSD,
    grossMarginPct,
    realGrossProfitUSD,
    realGrossMarginPct,
    rentExpensesUSD,
    payrollExpensesUSD,
    rawMaterialExpensesUSD,
    fixedOverheadUSD,
    totalOperatingExpensesUSD,
    expenseBuckets,
    unpaidCommitmentsInMonthUSD,
    unpaidRentCommitmentsUSD,
    netOperatingProfitUSD,
    netOperatingMarginPct,
    realNetProfitUSD,
    realNetMarginPct,
    netProfitExclRawMaterialStockingUSD,
    breakEvenSalesUSD,
    breakEvenCoveragePct,
    dailyAvgSalesUSD,
    dailyAvgNetProfitUSD,
    cashInflowsUSD,
    cashInflowsPendingSettlementUSD,
    cashOutflowsUSD,
    netCashFlowUSD,
    internalTransfersAndFxVolumeUSD,
    cashFlowLines,
    totalTreasuryLiquidityUSD,
    pendingReceivablesUSD,
    overdueReceivablesUSD,
    activeDebtsUSD,
    inventoryValueAtCostUSD,
    inventoryValueAtSaleUSD,
    purchasesCommittedUSD,
    purchasesPaidInPeriodUSD,
    channels,
    topProfitableProducts,
    lowMarginProducts,
    laggingFxProducts,
    slowMovingStockProducts,
    dailyTrend,
    actions,
    totalEstimatedMonthlyUpsideUSD,
  };
}

export function simulateProfitabilityScenario(
  report: ProfitabilityReport,
  params: SimulationParams
): SimulationResult {
  // Normalize to the selected period (and compute monthly upside)
  const baseSales = report.realDivisasSalesUSD > 0 ? report.realDivisasSalesUSD : report.netSalesUSD;
  const baseDirect = report.totalDirectCostsUSD;
  const baseExpenses = report.totalOperatingExpensesUSD;

  const priceFactor = 1 + (Number(params.priceAdjustmentPct) || 0) / 100;
  const volumeFactor = 1 + (Number(params.volumeGrowthPct) || 0) / 100;
  const cogsFactor = 1 - Math.max(0, Math.min(80, Number(params.cogsReductionPct) || 0)) / 100;
  const expenseFactor =
    1 - Math.max(0, Math.min(80, Number(params.fixedExpenseReductionPct) || 0)) / 100;

  const simulatedSalesUSD = round2(baseSales * priceFactor * volumeFactor);
  // Direct costs scale with volume & supplier cost savings (not with price hikes)
  const simulatedCogsAndDirectUSD = round2(baseDirect * volumeFactor * cogsFactor);
  const simulatedGrossProfitUSD = round2(simulatedSalesUSD - simulatedCogsAndDirectUSD);
  const simulatedExpensesUSD = round2(baseExpenses * expenseFactor);

  const baselineGrossProfitUSD = round2(baseSales - baseDirect);
  const baselineNetProfitUSD = round2(baselineGrossProfitUSD - baseExpenses);
  const simulatedNetProfitUSD = round2(simulatedGrossProfitUSD - simulatedExpensesUSD);

  const baselineNetMarginPct =
    baseSales > 0 ? round2((baselineNetProfitUSD / baseSales) * 100) : 0;
  const simulatedNetMarginPct =
    simulatedSalesUSD > 0 ? round2((simulatedNetProfitUSD / simulatedSalesUSD) * 100) : 0;

  const simulatedGrossMarginRatio =
    simulatedSalesUSD > 0 ? simulatedGrossProfitUSD / simulatedSalesUSD : 0;
  const simulatedBreakEvenUSD =
    simulatedGrossMarginRatio > 0.01
      ? round2(simulatedExpensesUSD / simulatedGrossMarginRatio)
      : 0;

  const periodExtra = simulatedNetProfitUSD - baselineNetProfitUSD;
  const monthlyScale = report.range.daysCount > 0 ? 30 / report.range.daysCount : 1;
  const monthlyExtraProfitUSD = round2(
    report.range.daysCount > 35 ? periodExtra / (report.range.daysCount / 30) : periodExtra * monthlyScale
  );

  const cashUnlockedReceivablesUSD = round2(
    report.pendingReceivablesUSD *
      (Math.max(0, Math.min(100, Number(params.receivablesCollectionPct) || 0)) / 100)
  );

  return {
    baselineSalesUSD: round2(baseSales),
    simulatedSalesUSD,
    baselineCogsAndDirectUSD: round2(baseDirect),
    simulatedCogsAndDirectUSD,
    baselineGrossProfitUSD,
    simulatedGrossProfitUSD,
    baselineExpensesUSD: round2(baseExpenses),
    simulatedExpensesUSD,
    baselineNetProfitUSD,
    simulatedNetProfitUSD,
    baselineNetMarginPct,
    simulatedNetMarginPct,
    simulatedBreakEvenUSD,
    monthlyExtraProfitUSD,
    cashUnlockedReceivablesUSD,
  };
}
