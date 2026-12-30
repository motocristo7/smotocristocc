import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Sale,
  SaleItem,
  Product,
  productTracksInventory,
  DEFAULT_PRODUCTION_TIME_LABEL,
  PaymentMethod,
  PagoMovilAccountOption,
  PaymentCurrencyMode,
  CreditPaymentRecord,
  SalePaymentType,
  SalePaymentSplit,
  SaleSplitCondition,
  SaleCreditStatus,
  isSaleWithCredit,
  isUpholsterySale,
  isMechanicWorkshopSale,
  isWorkshopSale,
  MercadoLibreDeliveryType,
  MercadoLibreShippingCourier,
  MercadoLibreDeliveryStatus,
  getMercadoLibreDeliveryStatusMeta,
  TreasuryAccount,
} from '../../types';
import {
  formatUSD,
  formatBs,
  buildInvoiceWhatsAppMessage,
  buildCreditReminderWhatsAppMessage,
  buildCreditPaymentReceiptWhatsAppMessage,
  buildMercadoLibreDeliveryStatusWhatsAppMessage,
} from '../../utils/whatsapp';
import { downloadInvoicePDF } from '../../utils/pdfInvoice';
import { getProductImages } from '../../utils/imageUrl';
import { doesProductVariantMatchQuery } from '../../utils/productVariants';
import {
  formatScheduledSettlementVenezuela,
  isPendingTreasurySettlement,
  shouldDeferPosSettlementToNextDay7am,
} from '../../utils/treasurySettlement';
import { RecordCreditPaymentModal } from '../modals/RecordCreditPaymentModal';
import { SeatCoverLaborSummaryBadge } from './SeatCoverLaborSection';
import { MercadoLibreDeliveryManager } from '../shared/MercadoLibreTrackingCard';
import {
  fetchBcvRateForDate,
  formatYmdToVeDisplay,
  getVenezuelaTodayYmd,
} from '../../services/bcvService';
import {
  FileText,
  Search,
  Filter,
  Calendar,
  Clock,
  Banknote,
  TrendingUp,
  Download,
  MessageSquare,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  Package,
  PackagePlus,
  Trash2,
  Eye,
  User,
  Phone,
  ArrowUpDown,
  CreditCard,
  Plus,
  RefreshCw,
  X,
  ExternalLink,
  Ban,
  RotateCcw,
  Edit2,
  BookmarkCheck,
  Layers,
  Minus,
  ArrowLeftRight,
  Scissors,
  Wrench,
  Store,
  ChevronLeft,
  ChevronRight,
  Truck,
  Building2,
  PieChart,
  Loader2,
} from 'lucide-react';

function getVenezuelaYmd(input?: string | Date): string {
  try {
    const d = input instanceof Date ? input : input ? new Date(input) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Caracas',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    const fallback = input instanceof Date ? input : new Date();
    return Number.isNaN(fallback.getTime()) ? '' : fallback.toISOString().split('T')[0];
  }
}

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function formatMonthLabelEs(ym: string): string {
  const match = ym.match(/^(\d{4})-(\d{2})$/);
  if (!match) return ym;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  return `${MONTH_NAMES_ES[monthIdx] || match[2]} ${year}`;
}

const ALL_PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'Dólares Efectivo (USD)', label: 'Dólares Efectivo (USD)' },
  { value: 'Efectivo Bs', label: 'Efectivo Bs' },
  { value: 'Pago Móvil', label: 'Pago Móvil' },
  { value: 'Transferencia Bancaria Bs', label: 'Transferencia Bancaria Bs' },
  { value: 'Punto de Venta (Bs)', label: 'Punto de Venta (Bs)' },
  { value: 'Binance Pay (USDT)', label: 'Binance Pay (USDT)' },
];

const isBsPaymentMethod = (method: PaymentMethod): boolean =>
  method === 'Pago Móvil' ||
  method === 'Efectivo Bs' ||
  method === 'Transferencia Bancaria Bs' ||
  method === 'Punto de Venta (Bs)';

function saleMatchesPaymentMethod(sale: Sale, method: PaymentMethod): boolean {
  const type = sale.paymentType || 'CONTADO';
  const hasSplits = type === 'MIXTO' && Array.isArray(sale.paymentSplits) && sale.paymentSplits.length > 0;
  const hasCreditPayments = Array.isArray(sale.creditPayments) && sale.creditPayments.length > 0;

  if (hasSplits) {
    const matchesCashSplit = sale.paymentSplits!.some(
      (sp) => sp.splitType !== 'CREDITO' && (Number(sp.amountUSD) || 0) > 0 && sp.paymentMethod === method
    );
    if (matchesCashSplit) return true;
    if (hasCreditPayments) {
      return sale.creditPayments!.some((cp) => cp.paymentMethod === method);
    }
    return false;
  }

  if (type === 'CREDITO' || type === 'APARTADO') {
    if (hasCreditPayments) {
      return sale.creditPayments!.some((cp) => cp.paymentMethod === method);
    }
    if ((sale.creditPaidAmount || 0) > 0) {
      return sale.paymentMethod === method;
    }
    return false;
  }

  return sale.paymentMethod === method;
}

function getSaleCollectedByMethod(
  sale: Sale,
  method: PaymentMethod,
  fallbackRate: number
): { usd: number; bs: number } {
  if (sale.isVoided) return { usd: 0, bs: 0 };

  const type = sale.paymentType || 'CONTADO';
  const saleRate = sale.bcvRate || fallbackRate;
  const hasSplits = type === 'MIXTO' && Array.isArray(sale.paymentSplits) && sale.paymentSplits.length > 0;
  const hasCreditPayments = Array.isArray(sale.creditPayments) && sale.creditPayments.length > 0;

  let usd = 0;
  let bs = 0;

  if (hasSplits) {
    for (const sp of sale.paymentSplits!) {
      if (sp.splitType !== 'CREDITO' && sp.paymentMethod === method) {
        const spUSD = Number(sp.amountUSD) || 0;
        const spBs = Number(sp.amountBs) || spUSD * saleRate;
        usd += spUSD;
        bs += spBs;
      }
    }
    if (hasCreditPayments) {
      for (const cp of sale.creditPayments!) {
        if (cp.paymentMethod === method) {
          const cpUSD = Number(cp.amountUSD) || 0;
          const cpBs = Number(cp.amountBs) || cpUSD * (cp.bcvRate || saleRate);
          usd += cpUSD;
          bs += cpBs;
        }
      }
    }
    return { usd, bs };
  }

  if (type === 'CREDITO' || type === 'APARTADO') {
    if (hasCreditPayments) {
      for (const cp of sale.creditPayments!) {
        if (cp.paymentMethod === method) {
          const cpUSD = Number(cp.amountUSD) || 0;
          const cpBs = Number(cp.amountBs) || cpUSD * (cp.bcvRate || saleRate);
          usd += cpUSD;
          bs += cpBs;
        }
      }
      return { usd, bs };
    }
    if ((sale.creditPaidAmount || 0) > 0 && sale.paymentMethod === method) {
      const paidUSD = Number(sale.creditPaidAmount) || 0;
      return { usd: paidUSD, bs: paidUSD * saleRate };
    }
    return { usd: 0, bs: 0 };
  }

  if (sale.paymentMethod === method) {
    const totalUSD = Number(sale.total) || 0;
    const totalBs = Number(sale.totalBs) || totalUSD * saleRate;
    return { usd: totalUSD, bs: totalBs };
  }

  return { usd: 0, bs: 0 };
}

const ACCOUNT_SUBFILTER_METHODS = new Set<PaymentMethod>([
  'Pago Móvil',
  'Transferencia Bancaria Bs',
  'Punto de Venta (Bs)',
]);

function normalizeAccountFilterKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function resolvePaymentLegAccountBucket(
  leg: {
    paymentMethod?: PaymentMethod;
    pagoMovilAccount?: PagoMovilAccountOption;
    treasuryAccountId?: string;
    treasuryAccountName?: string;
  },
  treasuryAccountsById: Map<string, TreasuryAccount>
): { key: string; label: string } {
  const byId = leg.treasuryAccountId ? treasuryAccountsById.get(leg.treasuryAccountId) : undefined;
  const rawName = (byId?.name || leg.treasuryAccountName || '').trim();
  const norm = normalizeAccountFilterKey(
    `${rawName} ${byId?.institution || ''} ${byId?.accountNumber || ''}`
  );

  if (/provincial/.test(norm)) {
    return { key: 'provincial', label: rawName || 'Provincial (Bs)' };
  }
  if (/mercantil/.test(norm)) {
    return { key: 'mercantil', label: rawName || 'Mercantil (Bs)' };
  }
  if (/4333|banesco\s*smcc|smcc\s*banesco|\bsmcc\b/.test(norm)) {
    return { key: 'banesco_smcc', label: rawName || 'Banesco SMCC (Bs)' };
  }
  if (/banesco\s*personal/.test(norm)) {
    return { key: 'banesco_personal', label: rawName || 'Banesco Personal (Bs)' };
  }
  if (rawName) {
    return {
      key: leg.treasuryAccountId || `name:${normalizeAccountFilterKey(rawName)}`,
      label: rawName,
    };
  }
  if (leg.paymentMethod === 'Pago Móvil') {
    if (leg.pagoMovilAccount === 'PROVINCIAL') {
      return { key: 'provincial', label: 'Provincial (Bs)' };
    }
    if (leg.pagoMovilAccount === 'BANESCO_SMCC') {
      return { key: 'banesco_smcc', label: 'Banesco SMCC (Bs)' };
    }
    return { key: 'banesco_personal', label: 'Banesco Personal (Bs)' };
  }
  if (
    leg.paymentMethod === 'Punto de Venta (Bs)' ||
    leg.paymentMethod === 'Transferencia Bancaria Bs'
  ) {
    return { key: 'banesco_smcc', label: 'Banesco SMCC (Bs)' };
  }
  return { key: 'sin_cuenta', label: 'Sin cuenta especificada' };
}

function getSalePaymentMethodLegs(
  sale: Sale,
  method: PaymentMethod,
  fallbackRate: number,
  treasuryAccountsById: Map<string, TreasuryAccount>
): Array<{ key: string; label: string; usd: number; bs: number }> {
  const type = sale.paymentType || 'CONTADO';
  const saleRate = sale.bcvRate || fallbackRate;
  const hasSplits = type === 'MIXTO' && Array.isArray(sale.paymentSplits) && sale.paymentSplits.length > 0;
  const hasCreditPayments = Array.isArray(sale.creditPayments) && sale.creditPayments.length > 0;
  const legs: Array<{ key: string; label: string; usd: number; bs: number }> = [];

  if (hasSplits) {
    for (const sp of sale.paymentSplits!) {
      if (sp.splitType !== 'CREDITO' && (Number(sp.amountUSD) || 0) > 0 && sp.paymentMethod === method) {
        const spUSD = Number(sp.amountUSD) || 0;
        const spBs = Number(sp.amountBs) || spUSD * saleRate;
        const bucket = resolvePaymentLegAccountBucket(
          {
            paymentMethod: sp.paymentMethod,
            pagoMovilAccount: sp.pagoMovilAccount,
            treasuryAccountId: sp.treasuryAccountId,
            treasuryAccountName: sp.treasuryAccountName,
          },
          treasuryAccountsById
        );
        legs.push({ ...bucket, usd: spUSD, bs: spBs });
      }
    }
    if (hasCreditPayments) {
      for (const cp of sale.creditPayments!) {
        if (cp.paymentMethod === method) {
          const cpUSD = Number(cp.amountUSD) || 0;
          const cpBs = Number(cp.amountBs) || cpUSD * (cp.bcvRate || saleRate);
          const bucket = resolvePaymentLegAccountBucket(
            {
              paymentMethod: cp.paymentMethod,
              pagoMovilAccount: cp.pagoMovilAccount,
              treasuryAccountId: cp.treasuryAccountId,
              treasuryAccountName: cp.treasuryAccountName,
            },
            treasuryAccountsById
          );
          legs.push({ ...bucket, usd: cpUSD, bs: cpBs });
        }
      }
    }
    return legs;
  }

  if (type === 'CREDITO' || type === 'APARTADO') {
    if (hasCreditPayments) {
      for (const cp of sale.creditPayments!) {
        if (cp.paymentMethod === method) {
          const cpUSD = Number(cp.amountUSD) || 0;
          const cpBs = Number(cp.amountBs) || cpUSD * (cp.bcvRate || saleRate);
          const bucket = resolvePaymentLegAccountBucket(
            {
              paymentMethod: cp.paymentMethod,
              pagoMovilAccount: cp.pagoMovilAccount,
              treasuryAccountId: cp.treasuryAccountId,
              treasuryAccountName: cp.treasuryAccountName,
            },
            treasuryAccountsById
          );
          legs.push({ ...bucket, usd: cpUSD, bs: cpBs });
        }
      }
      return legs;
    }
    if ((sale.creditPaidAmount || 0) > 0 && sale.paymentMethod === method) {
      const paidUSD = Number(sale.creditPaidAmount) || 0;
      const bucket = resolvePaymentLegAccountBucket(
        {
          paymentMethod: sale.paymentMethod,
          pagoMovilAccount: sale.pagoMovilAccount,
          treasuryAccountId: sale.treasuryAccountId,
          treasuryAccountName: sale.treasuryAccountName,
        },
        treasuryAccountsById
      );
      legs.push({ ...bucket, usd: paidUSD, bs: paidUSD * saleRate });
    }
    return legs;
  }

  if (sale.paymentMethod === method) {
    const totalUSD = Number(sale.total) || 0;
    const totalBs = Number(sale.totalBs) || totalUSD * saleRate;
    const bucket = resolvePaymentLegAccountBucket(
      {
        paymentMethod: sale.paymentMethod,
        pagoMovilAccount: sale.pagoMovilAccount,
        treasuryAccountId: sale.treasuryAccountId,
        treasuryAccountName: sale.treasuryAccountName,
      },
      treasuryAccountsById
    );
    legs.push({ ...bucket, usd: totalUSD, bs: totalBs });
  }

  return legs;
}

function saleMatchesPaymentMethodAndAccount(
  sale: Sale,
  method: PaymentMethod,
  accountKey: string,
  treasuryAccountsById: Map<string, TreasuryAccount>,
  fallbackRate: number
): boolean {
  if (!saleMatchesPaymentMethod(sale, method)) return false;
  if (accountKey === 'ALL') return true;
  const legs = getSalePaymentMethodLegs(sale, method, fallbackRate, treasuryAccountsById);
  return legs.some((leg) => leg.key === accountKey);
}

export const SalesDatabaseView: React.FC = () => {
  const {
    sales,
    products,
    customers,
    settings,
    treasuryAccounts,
    treasuryMovements,
    setCurrentView,
    updateSale,
    updateSaleCreditStatus,
    updateCreditPayment,
    voidSale,
    restoreVoidedSaleStock,
    reactivateSale,
    setSelectedInvoice,
    setWhatsappModalData,
    staffUsers,
  } = useApp();

  const rate = settings.bcvRate;

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [conditionFilter, setConditionFilter] = useState<'ALL' | SalePaymentType>('ALL');
  const [creditStatusFilter, setCreditStatusFilter] = useState<'ALL' | SaleCreditStatus | 'OVERDUE'>('ALL');
  const [dateFilter, setDateFilter] = useState<'ALL' | 'TODAY' | 'WEEK' | 'MONTH'>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [specificDate, setSpecificDate] = useState<string>('');
  const [sellerFilter, setSellerFilter] = useState<string>('ALL');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<'ALL' | PaymentMethod>('ALL');
  const [accountFilter, setAccountFilter] = useState<string>('ALL');
  const [originFilter, setOriginFilter] = useState<'ALL' | 'POS' | 'TALLER' | 'TAPICERIA'>('ALL');
  const [mlDeliveryFilter, setMlDeliveryFilter] = useState<
    'ALL' | 'PENDING' | 'DELIVERED' | 'MISSING_GUIDE'
  >('ALL');
  const [showPaymentBreakdown, setShowPaymentBreakdown] = useState<boolean>(false);
  const [showTypeAndOriginBreakdown, setShowTypeAndOriginBreakdown] = useState<boolean>(false);
  const [selectedSaleDetail, setSelectedSaleDetail] = useState<Sale | null>(null);
  const [mlLogisticsModalSale, setMlLogisticsModalSale] = useState<Sale | null>(null);

  // Modal para registrar abono (en Bolívares o Divisas)
  const [paymentModalSale, setPaymentModalSale] = useState<Sale | null>(null);

  // Estado para editar abonos individuales dentro de Historial de Abonos
  const [editingCreditPaymentId, setEditingCreditPaymentId] = useState<string | null>(null);
  const [editCpCurrencyMode, setEditCpCurrencyMode] = useState<PaymentCurrencyMode>('USD');
  const [editCpAmount, setEditCpAmount] = useState<string>('');
  const [editCpRate, setEditCpRate] = useState<string>('');
  const [editCpMethod, setEditCpMethod] = useState<PaymentMethod>('Pago Móvil');
  const [editCpPagoMovilAccount, setEditCpPagoMovilAccount] =
    useState<PagoMovilAccountOption>('BANESCO_PERSONAL');
  const [editCpTreasuryAccountId, setEditCpTreasuryAccountId] = useState<string>('');
  const [editCpDate, setEditCpDate] = useState<string>('');
  const [editCpReference, setEditCpReference] = useState<string>('');
  const [editCpNotes, setEditCpNotes] = useState<string>('');
  const [editCpError, setEditCpError] = useState<string | null>(null);

  // Modal para editar cliente / tipo de venta / cuenta destino
  const [editSaleModal, setEditSaleModal] = useState<Sale | null>(null);
  const [editCustomerId, setEditCustomerId] = useState<string>('');
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editCustomerPhone, setEditCustomerPhone] = useState('');
  const [editCustomerDocument, setEditCustomerDocument] = useState('');
  const [editCreditDays, setEditCreditDays] = useState<string>('7');
  const [editCreditDueDate, setEditCreditDueDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPaymentType, setEditPaymentType] = useState<SalePaymentType>('CONTADO');
  const [editInitialPaidUSD, setEditInitialPaidUSD] = useState<string>('0');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod>('Pago Móvil');
  const [editPagoMovilAccount, setEditPagoMovilAccount] =
    useState<PagoMovilAccountOption>('BANESCO_PERSONAL');
  const [editTreasuryAccountId, setEditTreasuryAccountId] = useState<string>('');
  const [editPaidAmountBs, setEditPaidAmountBs] = useState<string>('');
  const [editPaidBsTouched, setEditPaidBsTouched] = useState<boolean>(false);
  const [editPaymentTouched, setEditPaymentTouched] = useState<boolean>(false);
  const [editIsMixto, setEditIsMixto] = useState<boolean>(false);
  interface EditSplitDraft {
    id: string;
    splitType: SaleSplitCondition;
    paymentMethod: PaymentMethod;
    pagoMovilAccount: PagoMovilAccountOption;
    treasuryAccountId: string;
    amountUSD: string;
    amountBs: string;
    reference: string;
  }
  const [editSplits, setEditSplits] = useState<EditSplitDraft[]>([]);

  interface EditSaleItemDraft extends SaleItem {
    _key: string;
  }
  const [editItems, setEditItems] = useState<EditSaleItemDraft[]>([]);
  const [editItemsTouched, setEditItemsTouched] = useState<boolean>(false);
  const [editDiscount, setEditDiscount] = useState<string>('0');
  const [editProductSearch, setEditProductSearch] = useState<string>('');
  const [showManualItemForm, setShowManualItemForm] = useState<boolean>(false);
  const [manualItemName, setManualItemName] = useState<string>('');
  const [manualItemQty, setManualItemQty] = useState<string>('1');
  const [manualItemPrice, setManualItemPrice] = useState<string>('');
  const [editMlDeliveryType, setEditMlDeliveryType] = useState<MercadoLibreDeliveryType>('ENVIO');
  const [editMlShippingCourier, setEditMlShippingCourier] =
    useState<MercadoLibreShippingCourier>('Zoom');
  const [editMlTrackingNumber, setEditMlTrackingNumber] = useState<string>('');
  const [editMlDeliveryStatus, setEditMlDeliveryStatus] =
    useState<MercadoLibreDeliveryStatus>('EN_ESPERA_AGENCIA');
  const [editMlSendWhatsAppAfterSave, setEditMlSendWhatsAppAfterSave] = useState<boolean>(false);
  const [editSaleDate, setEditSaleDate] = useState<string>('');
  const [editSaleRateInput, setEditSaleRateInput] = useState<string>('');
  const [editSaleDateTouched, setEditSaleDateTouched] = useState<boolean>(false);
  const [editSaleRateTouched, setEditSaleRateTouched] = useState<boolean>(false);
  const [isLoadingEditSaleRate, setIsLoadingEditSaleRate] = useState<boolean>(false);
  const [editSaleRateMeta, setEditSaleRateMeta] = useState<{
    effectiveDate: string;
    isExactDate: boolean;
    source: string;
    isManual: boolean;
    autoRate: number;
    error?: string;
  }>({
    effectiveDate: '',
    isExactDate: true,
    source: 'Tasa registrada en la venta',
    isManual: false,
    autoRate: 0,
  });

  // Modales de confirmación (reemplazan window.prompt / window.confirm bloqueados en iframes)
  const [voidModalSale, setVoidModalSale] = useState<Sale | null>(null);
  const [voidReason, setVoidReason] = useState('Venta de prueba / no creada por mí');
  const [voidRestoreStock, setVoidRestoreStock] = useState(true);
  const [isProcessingVoid, setIsProcessingVoid] = useState(false);
  const [restoringStockSaleId, setRestoringStockSaleId] = useState<string | null>(null);

  const [reactivateModalSale, setReactivateModalSale] = useState<Sale | null>(null);
  const [isProcessingReactivate, setIsProcessingReactivate] = useState(false);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const handleDownloadSalePDF = async (sale: Sale) => {
    if (downloadingPdfId) return;
    setDownloadingPdfId(sale.id);
    try {
      await downloadInvoicePDF(sale, settings, products);
      showToast(`PDF de factura #${sale.invoiceNumber} descargado`);
    } catch (err) {
      console.error('Error descargando PDF de factura:', err);
      showToast('No se pudo generar el PDF de esta factura. Intenta de nuevo.');
    } finally {
      setDownloadingPdfId(null);
    }
  };

  // Helper for overdue calculation
  const isSaleOverdue = (sale: Sale): boolean => {
    const isDeferred = isSaleWithCredit(sale);
    if (!isDeferred || sale.creditStatus === 'PAGADO' || !sale.creditDueDate) {
      return false;
    }
    const today = getVenezuelaYmd();
    return sale.creditDueDate < today;
  };

  const getDaysOverdueOrRemaining = (sale: Sale): { text: string; isOverdue: boolean; days: number } => {
    if (!sale.creditDueDate) return { text: 'Sin fecha', isOverdue: false, days: 0 };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(sale.creditDueDate);
    due.setHours(0, 0, 0, 0);
    const diffTime = due.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return { text: `Vencido hace ${Math.abs(diffDays)} d`, isOverdue: true, days: diffDays };
    } else if (diffDays === 0) {
      return { text: '¡Vence hoy!', isOverdue: true, days: 0 };
    } else {
      return { text: `Quedan ${diffDays} d`, isOverdue: false, days: diffDays };
    }
  };

  // Unique seller options (employees + historical sellers on sales)
  const sellerOptions = useMemo(() => {
    const map = new Map<string, string>();
    staffUsers
      .filter((u) => u.role === 'EMPLEADO' || u.role === 'ADMIN')
      .forEach((u) => {
        map.set(u.id, u.name);
      });
    sales.forEach((s) => {
      if (s.soldByUserId && s.soldByUserName) {
        if (!map.has(s.soldByUserId)) map.set(s.soldByUserId, s.soldByUserName);
      } else if (s.soldByUserName) {
        map.set(`name:${s.soldByUserName}`, s.soldByUserName);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [staffUsers, sales]);

  // Available months with sales (plus current month), newest first
  const availableMonthOptions = useMemo(() => {
    const currentYm = getVenezuelaYmd().slice(0, 7);
    const counts = new Map<string, number>();
    if (/^\d{4}-\d{2}$/.test(currentYm)) {
      counts.set(currentYm, 0);
    }
    for (const s of sales) {
      const ym = s.createdAt ? getVenezuelaYmd(s.createdAt).slice(0, 7) : '';
      if (ym && /^\d{4}-\d{2}$/.test(ym)) {
        counts.set(ym, (counts.get(ym) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([ym, count]) => ({
        ym,
        label: formatMonthLabelEs(ym),
        count,
      }));
  }, [sales]);

  // Base filtered sales (all filters except paymentMethodFilter, so payment method counts reflect active filters)
  const baseFilteredSales = useMemo(() => {
    const today = new Date();
    const todayStr = getVenezuelaYmd(today);
    const currentMonthYm = todayStr.slice(0, 7);

    const weekAgo = new Date();
    weekAgo.setDate(today.getDate() - 7);
    const weekAgoStr = weekAgo.toISOString();

    return sales.filter((sale) => {
      // Condition filter
      if (conditionFilter !== 'ALL') {
        const type = sale.paymentType || 'CONTADO';
        if (type !== conditionFilter) return false;
      }

      // Seller filter
      if (sellerFilter !== 'ALL') {
        if (sellerFilter.startsWith('name:')) {
          const targetName = sellerFilter.slice(5);
          if ((sale.soldByUserName || '') !== targetName) return false;
        } else if (sale.soldByUserId !== sellerFilter) {
          return false;
        }
      }

      // Credit / Apartado / Mixto-con-Crédito status filter
      if (
        conditionFilter === 'CREDITO' ||
        conditionFilter === 'APARTADO' ||
        !sale.paymentType ||
        isSaleWithCredit(sale)
      ) {
        if (creditStatusFilter === 'PENDIENTE' && sale.creditStatus === 'PAGADO') return false;
        if (creditStatusFilter === 'PAGADO' && sale.creditStatus !== 'PAGADO') return false;
        if (creditStatusFilter === 'OVERDUE' && !isSaleOverdue(sale)) return false;
      }

      // Date filter priority: specificDate > selectedMonth > preset period (TODAY / WEEK / MONTH)
      if (specificDate) {
        const saleDateStr = sale.createdAt ? getVenezuelaYmd(sale.createdAt) : '';
        if (saleDateStr !== specificDate) return false;
      } else if (selectedMonth) {
        const saleMonthYm = sale.createdAt ? getVenezuelaYmd(sale.createdAt).slice(0, 7) : '';
        if (saleMonthYm !== selectedMonth) return false;
      } else if (dateFilter === 'TODAY') {
        const saleDateStr = sale.createdAt ? getVenezuelaYmd(sale.createdAt) : '';
        if (saleDateStr !== todayStr) return false;
      } else if (dateFilter === 'WEEK') {
        if (!sale.createdAt || sale.createdAt < weekAgoStr) return false;
      } else if (dateFilter === 'MONTH') {
        const saleMonthYm = sale.createdAt ? getVenezuelaYmd(sale.createdAt).slice(0, 7) : '';
        if (saleMonthYm !== currentMonthYm) return false;
      }

      // Origin / Channel filter
      if (originFilter === 'POS' && isWorkshopSale(sale)) return false;
      if (originFilter === 'TALLER' && !isMechanicWorkshopSale(sale)) return false;
      if (originFilter === 'TAPICERIA' && !isUpholsterySale(sale)) return false;

      // MercadoLibre delivery / tracking status sub-filter
      if (conditionFilter === 'MERCADOLIBRE' && mlDeliveryFilter !== 'ALL') {
        const mlMeta = getMercadoLibreDeliveryStatusMeta(sale);
        const missingGuide =
          !sale.mercadolibreDeliveryType ||
          (sale.mercadolibreDeliveryType === 'ENVIO' && !(sale.mercadolibreTrackingNumber || '').trim());
        if (mlDeliveryFilter === 'PENDING' && mlMeta.isDelivered) return false;
        if (mlDeliveryFilter === 'DELIVERED' && !mlMeta.isDelivered) return false;
        if (mlDeliveryFilter === 'MISSING_GUIDE' && !missingGuide) return false;
      }

      // Search term
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const matchesInvoice = sale.invoiceNumber.toLowerCase().includes(q);
        const matchesCustomer = sale.customerName.toLowerCase().includes(q);
        const matchesPhone = sale.customerPhone.toLowerCase().includes(q);
        const matchesDoc = (sale.customerDocument || '').toLowerCase().includes(q);
        const matchesSeller = (sale.soldByUserName || '').toLowerCase().includes(q);
        const matchesOrderRef = (sale.serviceOrderNumber || '').toLowerCase().includes(q);
        const matchesNotes = (sale.notes || '').toLowerCase().includes(q);
        const matchesUpholsteryKeyword =
          isUpholsterySale(sale) &&
          ('tapiceria'.includes(q) ||
            'tapicería'.includes(q) ||
            'asiento'.includes(q) ||
            'forro'.includes(q));
        const matchesMechanicKeyword =
          isMechanicWorkshopSale(sale) &&
          ('taller'.includes(q) ||
            'mecanica'.includes(q) ||
            'mecánica'.includes(q) ||
            'moto'.includes(q));
        const matchesItem = sale.items.some((i) => i.name.toLowerCase().includes(q) || (i.sku || '').toLowerCase().includes(q));
        const matchesPaymentMethod =
          (sale.paymentMethod || '').toLowerCase().includes(q) ||
          (sale.paymentSplits || []).some((sp) => (sp.paymentMethod || '').toLowerCase().includes(q)) ||
          (sale.creditPayments || []).some((cp) => (cp.paymentMethod || '').toLowerCase().includes(q));
        const matchesMlTracking =
          (sale.mercadolibreTrackingNumber || '').toLowerCase().includes(q) ||
          (sale.mercadolibreShippingCourier || '').toLowerCase().includes(q);
        if (
          !matchesInvoice &&
          !matchesCustomer &&
          !matchesPhone &&
          !matchesDoc &&
          !matchesSeller &&
          !matchesOrderRef &&
          !matchesNotes &&
          !matchesUpholsteryKeyword &&
          !matchesMechanicKeyword &&
          !matchesItem &&
          !matchesPaymentMethod &&
          !matchesMlTracking
        ) {
          return false;
        }
      }

      return true;
    });
  }, [sales, conditionFilter, sellerFilter, creditStatusFilter, dateFilter, selectedMonth, specificDate, searchTerm, originFilter, mlDeliveryFilter]);

  // Counts, collected totals, and % of total sales per payment method within the current non-method filters
  const paymentMethodBreakdown = useMemo(() => {
    let baseActiveSalesTotalUSD = 0;
    let baseActiveSalesTotalBs = 0;
    let baseActiveCount = 0;

    for (const sale of baseFilteredSales) {
      if (sale.isVoided || sale.creditStatus === 'ANULADO') continue;
      const sUSD = Number(sale.total) || 0;
      const sBs = Number(sale.totalBs) || sUSD * (sale.bcvRate || rate);
      baseActiveSalesTotalUSD += sUSD;
      baseActiveSalesTotalBs += sBs;
      baseActiveCount += 1;
    }

    let globalActiveSalesTotalUSD = 0;
    for (const sale of sales) {
      if (sale.isVoided || sale.creditStatus === 'ANULADO') continue;
      globalActiveSalesTotalUSD += Number(sale.total) || 0;
    }

    const byMethod = {} as Record<
      PaymentMethod,
      {
        method: PaymentMethod;
        label: string;
        count: number;
        activeCount: number;
        usd: number;
        bs: number;
        pctOfBaseSales: number;
        pctOfGlobalSales: number;
      }
    >;

    for (const m of ALL_PAYMENT_METHODS) {
      let count = 0;
      let activeCount = 0;
      let usd = 0;
      let bs = 0;

      for (const sale of baseFilteredSales) {
        if (saleMatchesPaymentMethod(sale, m.value)) {
          count += 1;
          if (!sale.isVoided && sale.creditStatus !== 'ANULADO') {
            activeCount += 1;
            const collected = getSaleCollectedByMethod(sale, m.value, rate);
            usd += collected.usd;
            bs += collected.bs;
          }
        }
      }

      const pctOfBaseSales =
        baseActiveSalesTotalUSD > 0
          ? Math.round((usd / baseActiveSalesTotalUSD) * 1000) / 10
          : 0;
      const pctOfGlobalSales =
        globalActiveSalesTotalUSD > 0
          ? Math.round((usd / globalActiveSalesTotalUSD) * 1000) / 10
          : 0;

      byMethod[m.value] = {
        method: m.value,
        label: m.label,
        count,
        activeCount,
        usd,
        bs,
        pctOfBaseSales,
        pctOfGlobalSales,
      };
    }

    return {
      baseActiveSalesTotalUSD,
      baseActiveSalesTotalBs,
      baseActiveCount,
      globalActiveSalesTotalUSD,
      byMethod,
      sortedList: ALL_PAYMENT_METHODS.map((m) => byMethod[m.value]).sort((a, b) => b.usd - a.usd),
    };
  }, [baseFilteredSales, sales, rate]);

  const paymentMethodCounts = useMemo(() => {
    const counts: Record<PaymentMethod, number> = {
      'Dólares Efectivo (USD)': 0,
      'Efectivo Bs': 0,
      'Pago Móvil': 0,
      'Transferencia Bancaria Bs': 0,
      'Punto de Venta (Bs)': 0,
      'Binance Pay (USDT)': 0,
    };
    for (const m of ALL_PAYMENT_METHODS) {
      counts[m.value] = paymentMethodBreakdown.byMethod[m.value]?.count || 0;
    }
    return counts;
  }, [paymentMethodBreakdown]);

  const treasuryAccountsById = useMemo(() => {
    const map = new Map<string, TreasuryAccount>();
    for (const acc of treasuryAccounts) {
      map.set(acc.id, acc);
    }
    return map;
  }, [treasuryAccounts]);

  const showAccountSubFilter =
    paymentMethodFilter !== 'ALL' && ACCOUNT_SUBFILTER_METHODS.has(paymentMethodFilter);

  const selectPaymentMethodFilter = (next: 'ALL' | PaymentMethod) => {
    setPaymentMethodFilter(next);
    setAccountFilter('ALL');
  };

  // Account / bank sub-filter options (dynamic from configured national banks + active payment legs)
  const accountFilterOptions = useMemo(() => {
    if (!showAccountSubFilter) {
      return [] as Array<{ key: string; label: string; count: number; usd: number; bs: number }>;
    }
    const map = new Map<
      string,
      { key: string; label: string; count: number; usd: number; bs: number }
    >();

    // Seed configured national bank accounts (includes Provincial, Banesco Personal, Banesco SMCC, Mercantil, etc.)
    for (const acc of treasuryAccounts) {
      if (acc.group === 'BANCO_NACIONAL') {
        const bucket = resolvePaymentLegAccountBucket(
          { treasuryAccountId: acc.id, treasuryAccountName: acc.name },
          treasuryAccountsById
        );
        if (!map.has(bucket.key)) {
          map.set(bucket.key, {
            key: bucket.key,
            label: bucket.label,
            count: 0,
            usd: 0,
            bs: 0,
          });
        }
      }
    }

    // Ensure common banks are always selectable even if not yet created in Treasury
    const seedDefaults: Array<{ key: string; label: string }> = [
      { key: 'banesco_personal', label: 'Banesco Personal (Bs)' },
      { key: 'provincial', label: 'Provincial (Bs)' },
      { key: 'mercantil', label: 'Mercantil (Bs)' },
      { key: 'banesco_smcc', label: 'Banesco SMCC (Bs)' },
    ];
    for (const d of seedDefaults) {
      if (!map.has(d.key)) {
        map.set(d.key, { ...d, count: 0, usd: 0, bs: 0 });
      }
    }

    for (const sale of baseFilteredSales) {
      if (!saleMatchesPaymentMethod(sale, paymentMethodFilter)) continue;
      const legs = getSalePaymentMethodLegs(
        sale,
        paymentMethodFilter,
        rate,
        treasuryAccountsById
      );
      const seenKeys = new Set<string>();
      for (const leg of legs) {
        let entry = map.get(leg.key);
        if (!entry) {
          entry = { key: leg.key, label: leg.label, count: 0, usd: 0, bs: 0 };
          map.set(leg.key, entry);
        }
        if (!seenKeys.has(leg.key)) {
          entry.count += 1;
          seenKeys.add(leg.key);
        }
        if (!sale.isVoided && sale.creditStatus !== 'ANULADO') {
          entry.usd += leg.usd;
          entry.bs += leg.bs;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.label.localeCompare(b.label, 'es');
    });
  }, [
    showAccountSubFilter,
    paymentMethodFilter,
    treasuryAccounts,
    treasuryAccountsById,
    baseFilteredSales,
    rate,
  ]);

  const activeAccountFilterLabel = useMemo(() => {
    if (accountFilter === 'ALL') return '';
    return accountFilterOptions.find((o) => o.key === accountFilter)?.label || accountFilter;
  }, [accountFilter, accountFilterOptions]);

  // Final filtered sales (including payment method + destination account sub-filter, always sorted newest first)
  const filteredSales = useMemo(() => {
    const list =
      paymentMethodFilter === 'ALL'
        ? baseFilteredSales
        : baseFilteredSales.filter((sale) =>
            saleMatchesPaymentMethodAndAccount(
              sale,
              paymentMethodFilter,
              showAccountSubFilter ? accountFilter : 'ALL',
              treasuryAccountsById,
              rate
            )
          );
    return [...list].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [
    baseFilteredSales,
    paymentMethodFilter,
    showAccountSubFilter,
    accountFilter,
    treasuryAccountsById,
    rate,
  ]);

  // Condition (Contado, Mixto, Créditos, Apartado, MercadoLibre) & Origin/Channel (POS, Taller, Tapicería) totals + % of total sales
  const conditionAndOriginStats = useMemo(() => {
    const today = new Date();
    const todayStr = getVenezuelaYmd(today);
    const currentMonthYm = todayStr.slice(0, 7);
    const weekAgo = new Date();
    weekAgo.setDate(today.getDate() - 7);
    const weekAgoStr = weekAgo.toISOString();

    const matchesScope = (
      sale: Sale,
      opts: { skipCondition?: boolean; skipOrigin?: boolean }
    ): boolean => {
      if (!opts.skipCondition && conditionFilter !== 'ALL') {
        const type = sale.paymentType || 'CONTADO';
        if (type !== conditionFilter) return false;
      }

      if (sellerFilter !== 'ALL') {
        if (sellerFilter.startsWith('name:')) {
          if ((sale.soldByUserName || '') !== sellerFilter.slice(5)) return false;
        } else if (sale.soldByUserId !== sellerFilter) {
          return false;
        }
      }

      if (
        !opts.skipCondition &&
        (conditionFilter === 'CREDITO' ||
          conditionFilter === 'APARTADO' ||
          !sale.paymentType ||
          isSaleWithCredit(sale))
      ) {
        if (creditStatusFilter === 'PENDIENTE' && sale.creditStatus === 'PAGADO') return false;
        if (creditStatusFilter === 'PAGADO' && sale.creditStatus !== 'PAGADO') return false;
        if (creditStatusFilter === 'OVERDUE' && !isSaleOverdue(sale)) return false;
      }

      if (specificDate) {
        const saleDateStr = sale.createdAt ? getVenezuelaYmd(sale.createdAt) : '';
        if (saleDateStr !== specificDate) return false;
      } else if (selectedMonth) {
        const saleMonthYm = sale.createdAt ? getVenezuelaYmd(sale.createdAt).slice(0, 7) : '';
        if (saleMonthYm !== selectedMonth) return false;
      } else if (dateFilter === 'TODAY') {
        const saleDateStr = sale.createdAt ? getVenezuelaYmd(sale.createdAt) : '';
        if (saleDateStr !== todayStr) return false;
      } else if (dateFilter === 'WEEK') {
        if (!sale.createdAt || sale.createdAt < weekAgoStr) return false;
      } else if (dateFilter === 'MONTH') {
        const saleMonthYm = sale.createdAt ? getVenezuelaYmd(sale.createdAt).slice(0, 7) : '';
        if (saleMonthYm !== currentMonthYm) return false;
      }

      if (!opts.skipOrigin) {
        if (originFilter === 'POS' && isWorkshopSale(sale)) return false;
        if (originFilter === 'TALLER' && !isMechanicWorkshopSale(sale)) return false;
        if (originFilter === 'TAPICERIA' && !isUpholsterySale(sale)) return false;
      }

      if (!opts.skipCondition && conditionFilter === 'MERCADOLIBRE' && mlDeliveryFilter !== 'ALL') {
        const mlMeta = getMercadoLibreDeliveryStatusMeta(sale);
        const missingGuide =
          !sale.mercadolibreDeliveryType ||
          (sale.mercadolibreDeliveryType === 'ENVIO' && !(sale.mercadolibreTrackingNumber || '').trim());
        if (mlDeliveryFilter === 'PENDING' && mlMeta.isDelivered) return false;
        if (mlDeliveryFilter === 'DELIVERED' && !mlMeta.isDelivered) return false;
        if (mlDeliveryFilter === 'MISSING_GUIDE' && !missingGuide) return false;
      }

      if (
        paymentMethodFilter !== 'ALL' &&
        !saleMatchesPaymentMethodAndAccount(
          sale,
          paymentMethodFilter,
          showAccountSubFilter ? accountFilter : 'ALL',
          treasuryAccountsById,
          rate
        )
      ) {
        return false;
      }

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const matchesInvoice = sale.invoiceNumber.toLowerCase().includes(q);
        const matchesCustomer = sale.customerName.toLowerCase().includes(q);
        const matchesPhone = sale.customerPhone.toLowerCase().includes(q);
        const matchesDoc = (sale.customerDocument || '').toLowerCase().includes(q);
        const matchesSeller = (sale.soldByUserName || '').toLowerCase().includes(q);
        const matchesOrderRef = (sale.serviceOrderNumber || '').toLowerCase().includes(q);
        const matchesNotes = (sale.notes || '').toLowerCase().includes(q);
        const matchesUpholsteryKeyword =
          isUpholsterySale(sale) &&
          ('tapiceria'.includes(q) ||
            'tapicería'.includes(q) ||
            'asiento'.includes(q) ||
            'forro'.includes(q));
        const matchesMechanicKeyword =
          isMechanicWorkshopSale(sale) &&
          ('taller'.includes(q) ||
            'mecanica'.includes(q) ||
            'mecánica'.includes(q) ||
            'moto'.includes(q));
        const matchesItem = sale.items.some(
          (i) => i.name.toLowerCase().includes(q) || (i.sku || '').toLowerCase().includes(q)
        );
        const matchesPaymentMethod =
          (sale.paymentMethod || '').toLowerCase().includes(q) ||
          (sale.paymentSplits || []).some((sp) => (sp.paymentMethod || '').toLowerCase().includes(q)) ||
          (sale.creditPayments || []).some((cp) => (cp.paymentMethod || '').toLowerCase().includes(q));
        const matchesMlTracking =
          (sale.mercadolibreTrackingNumber || '').toLowerCase().includes(q) ||
          (sale.mercadolibreShippingCourier || '').toLowerCase().includes(q);
        if (
          !matchesInvoice &&
          !matchesCustomer &&
          !matchesPhone &&
          !matchesDoc &&
          !matchesSeller &&
          !matchesOrderRef &&
          !matchesNotes &&
          !matchesUpholsteryKeyword &&
          !matchesMechanicKeyword &&
          !matchesItem &&
          !matchesPaymentMethod &&
          !matchesMlTracking
        ) {
          return false;
        }
      }

      return true;
    };

    const globalActiveTotalUSD = paymentMethodBreakdown.globalActiveSalesTotalUSD;

    const CONDITION_DEFS: { key: SalePaymentType; label: string }[] = [
      { key: 'CONTADO', label: 'Contado' },
      { key: 'MIXTO', label: 'Pago Mixto' },
      { key: 'CREDITO', label: 'Créditos' },
      { key: 'APARTADO', label: 'Apartado' },
      { key: 'MERCADOLIBRE', label: 'MercadoLibre' },
    ];

    const condActiveSales = sales.filter(
      (s) => !s.isVoided && s.creditStatus !== 'ANULADO' && matchesScope(s, { skipCondition: true })
    );
    let condBaseTotalUSD = 0;
    let condBaseTotalBs = 0;
    for (const s of condActiveSales) {
      const usd = Number(s.total) || 0;
      condBaseTotalUSD += usd;
      condBaseTotalBs += Number(s.totalBs) || usd * (s.bcvRate || rate);
    }

    const byCondition = {} as Record<
      SalePaymentType,
      {
        key: SalePaymentType;
        label: string;
        activeCount: number;
        usd: number;
        bs: number;
        pctOfBaseSales: number;
        pctOfGlobalSales: number;
      }
    >;

    for (const def of CONDITION_DEFS) {
      let activeCount = 0;
      let usd = 0;
      let bs = 0;
      for (const s of condActiveSales) {
        const t: SalePaymentType = s.paymentType || 'CONTADO';
        if (t === def.key) {
          activeCount += 1;
          const sUsd = Number(s.total) || 0;
          usd += sUsd;
          bs += Number(s.totalBs) || sUsd * (s.bcvRate || rate);
        }
      }
      byCondition[def.key] = {
        key: def.key,
        label: def.label,
        activeCount,
        usd,
        bs,
        pctOfBaseSales:
          condBaseTotalUSD > 0 ? Math.round((usd / condBaseTotalUSD) * 1000) / 10 : 0,
        pctOfGlobalSales:
          globalActiveTotalUSD > 0 ? Math.round((usd / globalActiveTotalUSD) * 1000) / 10 : 0,
      };
    }

    type OriginKey = 'POS' | 'TALLER' | 'TAPICERIA';
    const ORIGIN_DEFS: { key: OriginKey; label: string; shortLabel: string }[] = [
      { key: 'POS', label: 'Punto de Venta / Online', shortLabel: 'POS / Online' },
      { key: 'TALLER', label: 'Taller Mecánica', shortLabel: 'Mecánica' },
      { key: 'TAPICERIA', label: 'Tapicería', shortLabel: 'Tapicería' },
    ];

    const originActiveSales = sales.filter(
      (s) => !s.isVoided && s.creditStatus !== 'ANULADO' && matchesScope(s, { skipOrigin: true })
    );
    let originBaseTotalUSD = 0;
    let originBaseTotalBs = 0;
    for (const s of originActiveSales) {
      const usd = Number(s.total) || 0;
      originBaseTotalUSD += usd;
      originBaseTotalBs += Number(s.totalBs) || usd * (s.bcvRate || rate);
    }

    const byOrigin = {} as Record<
      OriginKey,
      {
        key: OriginKey;
        label: string;
        shortLabel: string;
        activeCount: number;
        usd: number;
        bs: number;
        pctOfBaseSales: number;
        pctOfGlobalSales: number;
      }
    >;

    for (const def of ORIGIN_DEFS) {
      let activeCount = 0;
      let usd = 0;
      let bs = 0;
      for (const s of originActiveSales) {
        const matchesOrigin =
          def.key === 'POS'
            ? !isWorkshopSale(s)
            : def.key === 'TALLER'
              ? isMechanicWorkshopSale(s)
              : isUpholsterySale(s);
        if (matchesOrigin) {
          activeCount += 1;
          const sUsd = Number(s.total) || 0;
          usd += sUsd;
          bs += Number(s.totalBs) || sUsd * (s.bcvRate || rate);
        }
      }
      byOrigin[def.key] = {
        key: def.key,
        label: def.label,
        shortLabel: def.shortLabel,
        activeCount,
        usd,
        bs,
        pctOfBaseSales:
          originBaseTotalUSD > 0 ? Math.round((usd / originBaseTotalUSD) * 1000) / 10 : 0,
        pctOfGlobalSales:
          globalActiveTotalUSD > 0 ? Math.round((usd / globalActiveTotalUSD) * 1000) / 10 : 0,
      };
    }

    return {
      globalActiveTotalUSD,
      condBaseCount: condActiveSales.length,
      condBaseTotalUSD,
      condBaseTotalBs,
      hasCondScopeDiff: Math.abs(globalActiveTotalUSD - condBaseTotalUSD) > 0.01,
      byCondition,
      conditionList: CONDITION_DEFS.map((d) => byCondition[d.key]),
      originBaseCount: originActiveSales.length,
      originBaseTotalUSD,
      originBaseTotalBs,
      hasOriginScopeDiff: Math.abs(globalActiveTotalUSD - originBaseTotalUSD) > 0.01,
      byOrigin,
      originList: ORIGIN_DEFS.map((d) => byOrigin[d.key]),
    };
  }, [
    sales,
    rate,
    conditionFilter,
    sellerFilter,
    creditStatusFilter,
    dateFilter,
    selectedMonth,
    specificDate,
    originFilter,
    mlDeliveryFilter,
    paymentMethodFilter,
    searchTerm,
    paymentMethodBreakdown.globalActiveSalesTotalUSD,
    showAccountSubFilter,
    accountFilter,
    treasuryAccountsById,
    rate,
  ]);

  // Collected total + % of total sales for the active payment method (+ optional account sub-filter)
  const filteredPaymentSummary = useMemo(() => {
    if (paymentMethodFilter === 'ALL') return null;
    const effectiveAccount = showAccountSubFilter ? accountFilter : 'ALL';
    let totalUSD = 0;
    let totalBs = 0;
    let activeCount = 0;
    for (const sale of filteredSales) {
      if (sale.isVoided || sale.creditStatus === 'ANULADO') continue;
      if (effectiveAccount === 'ALL') {
        const { usd, bs } = getSaleCollectedByMethod(sale, paymentMethodFilter, rate);
        totalUSD += usd;
        totalBs += bs;
      } else {
        const legs = getSalePaymentMethodLegs(
          sale,
          paymentMethodFilter,
          rate,
          treasuryAccountsById
        );
        for (const leg of legs) {
          if (leg.key === effectiveAccount) {
            totalUSD += leg.usd;
            totalBs += leg.bs;
          }
        }
      }
      activeCount += 1;
    }
    const baseTotalUSD = paymentMethodBreakdown.baseActiveSalesTotalUSD;
    const globalTotalUSD = paymentMethodBreakdown.globalActiveSalesTotalUSD;
    const pctOfBaseSales =
      baseTotalUSD > 0 ? Math.round((totalUSD / baseTotalUSD) * 1000) / 10 : 0;
    const pctOfGlobalSales =
      globalTotalUSD > 0 ? Math.round((totalUSD / globalTotalUSD) * 1000) / 10 : 0;
    const hasScopeDiff = Math.abs(globalTotalUSD - baseTotalUSD) > 0.01;

    return {
      totalUSD,
      totalBs,
      activeCount,
      pctOfBaseSales,
      pctOfGlobalSales,
      baseTotalUSD,
      globalTotalUSD,
      hasScopeDiff,
    };
  }, [
    filteredSales,
    paymentMethodFilter,
    showAccountSubFilter,
    accountFilter,
    treasuryAccountsById,
    rate,
    paymentMethodBreakdown,
  ]);

  const activeDateSummary = useMemo(() => {
    if (!specificDate && !selectedMonth && dateFilter === 'ALL') return null;
    const todayStr = getVenezuelaYmd();
    let label = '';
    if (specificDate) {
      label = `Ventas del día ${specificDate.split('-').reverse().join('/')}`;
    } else if (selectedMonth) {
      label = `Ventas de ${formatMonthLabelEs(selectedMonth)}`;
    } else if (dateFilter === 'TODAY') {
      label = `Ventas de hoy (${todayStr.split('-').reverse().join('/')})`;
    } else if (dateFilter === 'WEEK') {
      label = 'Ventas de los últimos 7 días';
    } else if (dateFilter === 'MONTH') {
      label = `Ventas de ${formatMonthLabelEs(todayStr.slice(0, 7))} (este mes)`;
    }

    let activeCount = 0;
    let totalUSD = 0;
    let totalBs = 0;
    for (const sale of filteredSales) {
      if (sale.isVoided || sale.creditStatus === 'ANULADO') continue;
      activeCount += 1;
      totalUSD += sale.total;
      totalBs += sale.totalBs || sale.total * (sale.bcvRate || rate);
    }
    return { label, activeCount, totalUSD, totalBs };
  }, [filteredSales, specificDate, selectedMonth, dateFilter, rate]);

  const shiftSpecificDate = (deltaDays: number) => {
    const baseYmd = specificDate || getVenezuelaYmd();
    const [y, m, d] = baseYmd.split('-').map(Number);
    if (!y || !m || !d) return;
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    const nextYmd = dt.toISOString().slice(0, 10);
    setSpecificDate(nextYmd);
    setSelectedMonth('');
    setDateFilter('ALL');
  };

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    conditionFilter !== 'ALL' ||
    creditStatusFilter !== 'ALL' ||
    mlDeliveryFilter !== 'ALL' ||
    dateFilter !== 'ALL' ||
    Boolean(selectedMonth) ||
    Boolean(specificDate) ||
    sellerFilter !== 'ALL' ||
    paymentMethodFilter !== 'ALL' ||
    accountFilter !== 'ALL' ||
    originFilter !== 'ALL';

  const clearAllFilters = () => {
    setSearchTerm('');
    setConditionFilter('ALL');
    setCreditStatusFilter('ALL');
    setMlDeliveryFilter('ALL');
    setDateFilter('ALL');
    setSelectedMonth('');
    setSpecificDate('');
    setSellerFilter('ALL');
    setPaymentMethodFilter('ALL');
    setAccountFilter('ALL');
    setOriginFilter('ALL');
  };

  // Overall statistics
  const stats = useMemo(() => {
    const totalUSD = sales.reduce((sum, s) => sum + s.total, 0);
    const contadoSales = sales.filter((s) => !s.paymentType || s.paymentType === 'CONTADO');
    const contadoTotalUSD = contadoSales.reduce((sum, s) => sum + s.total, 0);

    const creditSales = sales.filter((s) => s.paymentType === 'CREDITO');
    const creditTotalUSD = creditSales.reduce((sum, s) => sum + s.total, 0);
    const creditPaidTotalUSD = creditSales.reduce((sum, s) => sum + (s.creditPaidAmount || 0), 0);
    const creditPendingUSD = Math.max(0, creditTotalUSD - creditPaidTotalUSD);

    const apartadoSales = sales.filter((s) => s.paymentType === 'APARTADO');
    const apartadoTotalUSD = apartadoSales.reduce((sum, s) => sum + s.total, 0);
    const apartadoPaidTotalUSD = apartadoSales.reduce((sum, s) => sum + (s.creditPaidAmount || 0), 0);
    const apartadoPendingUSD = Math.max(0, apartadoTotalUSD - apartadoPaidTotalUSD);

    const mlSales = sales.filter((s) => s.paymentType === 'MERCADOLIBRE');
    const activeMlSales = mlSales.filter((s) => !s.isVoided);
    const mlTotalUSD = mlSales.reduce((sum, s) => sum + s.total, 0);
    const mlCommissionsUSD = mlSales.reduce((sum, s) => sum + (s.mercadolibreCommissionUSD || 0), 0);
    const mlDeliveredCount = activeMlSales.filter(
      (s) => getMercadoLibreDeliveryStatusMeta(s).isDelivered
    ).length;
    const mlPendingCount = activeMlSales.length - mlDeliveredCount;
    const mlMissingGuideCount = activeMlSales.filter(
      (s) =>
        !s.mercadolibreDeliveryType ||
        (s.mercadolibreDeliveryType === 'ENVIO' && !(s.mercadolibreTrackingNumber || '').trim())
    ).length;

    const mixtoSales = sales.filter((s) => s.paymentType === 'MIXTO');
    const mixtoTotalUSD = mixtoSales.reduce((sum, s) => sum + s.total, 0);

    const posSales = sales.filter((s) => !isWorkshopSale(s));
    const posTotalUSD = posSales.reduce((sum, s) => sum + s.total, 0);

    const mechanicSales = sales.filter((s) => isMechanicWorkshopSale(s));
    const mechanicTotalUSD = mechanicSales.reduce((sum, s) => sum + s.total, 0);

    const upholsterySales = sales.filter((s) => isUpholsterySale(s));
    const upholsteryTotalUSD = upholsterySales.reduce((sum, s) => sum + s.total, 0);

    const overdueCount = sales.filter((s) => isSaleWithCredit(s) && isSaleOverdue(s)).length;

    return {
      totalUSD,
      totalBs: totalUSD * rate,
      contadoCount: contadoSales.length,
      contadoTotalUSD,
      mixtoCount: mixtoSales.length,
      mixtoTotalUSD,
      creditCount: creditSales.length,
      creditTotalUSD,
      creditPaidTotalUSD,
      creditPendingUSD,
      creditPendingBs: creditPendingUSD * rate,
      apartadoCount: apartadoSales.length,
      apartadoTotalUSD,
      apartadoPaidTotalUSD,
      apartadoPendingUSD,
      apartadoPendingBs: apartadoPendingUSD * rate,
      mlCount: mlSales.length,
      mlTotalUSD,
      mlCommissionsUSD,
      mlPendingCount,
      mlDeliveredCount,
      mlMissingGuideCount,
      posCount: posSales.length,
      posTotalUSD,
      mechanicCount: mechanicSales.length,
      mechanicTotalUSD,
      upholsteryCount: upholsterySales.length,
      upholsteryTotalUSD,
      overdueCount,
    };
  }, [sales, rate]);

  const handleOpenPaymentModal = (sale: Sale, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setPaymentModalSale(sale);
  };

  const handleQuickToggleMlDeliveryStatus = (sale: Sale, e: React.MouseEvent) => {
    e.stopPropagation();
    const currentMeta = getMercadoLibreDeliveryStatusMeta(sale);
    const now = new Date().toISOString();
    const nextStatus = currentMeta.isDelivered
      ? 'EN_ESPERA_AGENCIA'
      : currentMeta.isPickup
        ? 'ENTREGADO_CLIENTE'
        : 'ENTREGADO_AGENCIA';
    const updated = updateSale(sale.id, {
      mercadolibreDeliveryStatus: nextStatus,
      mercadolibreDeliveryStatusUpdatedAt: now,
      mercadolibreDeliveredAt: nextStatus === 'EN_ESPERA_AGENCIA' ? undefined : now,
    });
    if (updated && selectedSaleDetail?.id === updated.id) {
      setSelectedSaleDetail(updated);
    }
    const nextMeta = getMercadoLibreDeliveryStatusMeta({
      ...sale,
      mercadolibreDeliveryStatus: nextStatus,
    });
    showToast(`MercadoLibre #${sale.invoiceNumber}: ${nextMeta.headline}`);
  };

  const handleNotifyMlDeliveryWhatsApp = (sale: Sale) => {
    const { message, url } = buildMercadoLibreDeliveryStatusWhatsAppMessage(sale, settings);
    setWhatsappModalData({
      title: `Seguimiento MercadoLibre #${sale.invoiceNumber}`,
      message,
      url,
      phone: sale.customerPhone,
      recipientName: sale.customerName,
    });
  };

  const findMatchingTreasuryAccountId = (
    method: PaymentMethod,
    pmAccount?: PagoMovilAccountOption
  ): string => {
    if (method === 'Pago Móvil') {
      if (pmAccount === 'PROVINCIAL') {
        return (
          treasuryAccounts.find((a) => a.id === 'acc-provincial')?.id ||
          treasuryAccounts.find((a) => /provincial/i.test(a.name))?.id ||
          ''
        );
      }
      if (pmAccount === 'BANESCO_SMCC') {
        return (
          treasuryAccounts.find((a) => /4333/.test(`${a.name || ''} ${a.accountNumber || ''}`))?.id ||
          treasuryAccounts.find((a) => a.id === 'acc-banesco-smcc')?.id ||
          treasuryAccounts.find((a) => /banesco\s*smcc|smcc\s*banesco|\bsmcc\b/i.test(a.name))?.id ||
          ''
        );
      }
      return (
        treasuryAccounts.find((a) => a.id === 'acc-banesco-personal')?.id ||
        treasuryAccounts.find((a) => /banesco\s*personal/i.test(a.name))?.id ||
        ''
      );
    }
    if (method === 'Punto de Venta (Bs)') {
      return (
        treasuryAccounts.find((a) => /4333/.test(`${a.name || ''} ${a.accountNumber || ''}`))?.id ||
        treasuryAccounts.find((a) => a.id === 'acc-banesco-smcc')?.id ||
        treasuryAccounts.find((a) => /banesco\s*smcc|smcc\s*banesco|\bsmcc\b/i.test(a.name))?.id ||
        ''
      );
    }
    if (method === 'Dólares Efectivo (USD)') {
      return (
        treasuryAccounts.find((a) => a.id === 'acc-efectivo-usd')?.id ||
        treasuryAccounts.find((a) => a.currency === 'USD' && a.group === 'EFECTIVO')?.id ||
        treasuryAccounts.find((a) => a.currency === 'USD')?.id ||
        ''
      );
    }
    if (method === 'Efectivo Bs') {
      return (
        treasuryAccounts.find((a) => a.id === 'acc-efectivo-bs')?.id ||
        treasuryAccounts.find((a) => /caja\s*efectivo\s*bs/i.test(a.name))?.id ||
        treasuryAccounts.find((a) => a.currency === 'BS' && a.group === 'EFECTIVO')?.id ||
        ''
      );
    }
    if (method === 'Binance Pay (USDT)') {
      return (
        treasuryAccounts.find((a) => a.id === 'acc-billetera-usdt')?.id ||
        treasuryAccounts.find((a) => a.currency === 'USDT')?.id ||
        treasuryAccounts.find((a) => a.group === 'BILLETERA_DIVISAS')?.id ||
        ''
      );
    }
    return (
      treasuryAccounts.find((a) => /4333/.test(`${a.name || ''} ${a.accountNumber || ''}`))?.id ||
      treasuryAccounts.find((a) => a.id === 'acc-banesco-smcc')?.id ||
      treasuryAccounts.find((a) => /banesco\s*smcc|smcc\s*banesco|\bsmcc\b/i.test(a.name))?.id ||
      treasuryAccounts.find((a) => a.group === 'BANCO_NACIONAL' && a.currency === 'BS')?.id ||
      ''
    );
  };

  const getDefaultAccountLabelForMethod = (
    method: PaymentMethod,
    pmAccount?: PagoMovilAccountOption
  ): string => {
    if (method === 'Pago Móvil') {
      return pmAccount === 'PROVINCIAL'
        ? 'Provincial (Bs)'
        : pmAccount === 'BANESCO_SMCC'
          ? 'SMCC Banesco (4333)'
          : 'Banesco Personal (Bs)';
    }
    if (method === 'Efectivo Bs') return 'Caja Efectivo Bs';
    if (method === 'Punto de Venta (Bs)') return 'SMCC Banesco (4333)';
    if (method === 'Dólares Efectivo (USD)') return 'Caja Efectivo USD ($)';
    if (method === 'Binance Pay (USDT)') return 'Billetera USDT (Binance)';
    return 'SMCC Banesco (4333)';
  };

  const handleOpenEditSaleModal = (sale: Sale, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const initialMethod: PaymentMethod = sale.paymentMethod || 'Pago Móvil';
    const inferredPmAccount: PagoMovilAccountOption =
      sale.pagoMovilAccount ||
      (/provincial/i.test(sale.treasuryAccountName || '')
        ? 'PROVINCIAL'
        : /smcc|4333/i.test(sale.treasuryAccountName || '')
          ? 'BANESCO_SMCC'
          : 'BANESCO_PERSONAL');
    const creditPaymentMovIds = new Set(
      (sale.creditPayments || []).map((p) => p.treasuryMovementId).filter(Boolean) as string[]
    );
    const linkedMov =
      (sale.treasuryMovementId && !creditPaymentMovIds.has(sale.treasuryMovementId)
        ? treasuryMovements.find((m) => m.id === sale.treasuryMovementId)
        : undefined) ||
      treasuryMovements.find(
        (m) =>
          m.saleId === sale.id &&
          m.type === 'INGRESO' &&
          m.category !== 'Cobro Cuentas por Cobrar' &&
          !creditPaymentMovIds.has(m.id)
      );
    const existingAccId = linkedMov?.accountId || sale.treasuryAccountId || '';
    const matchedAccId =
      (existingAccId && treasuryAccounts.some((a) => a.id === existingAccId) && existingAccId) ||
      findMatchingTreasuryAccountId(initialMethod, inferredPmAccount);

    const saleRate = sale.bcvRate || rate;
    const saleIsMixto =
      sale.paymentType === 'MIXTO' && Array.isArray(sale.paymentSplits) && sale.paymentSplits.length > 0;
    const halfUSD = Math.round((sale.total / 2) * 100) / 100;
    const remHalfUSD = Math.round((sale.total - halfUSD) * 100) / 100;
    const initialSplits: EditSplitDraft[] = saleIsMixto
      ? (sale.paymentSplits || []).map((sp, i) => {
          const spPm: PagoMovilAccountOption =
            sp.pagoMovilAccount ||
            (/provincial/i.test(sp.treasuryAccountName || '')
              ? 'PROVINCIAL'
              : /smcc|4333/i.test(sp.treasuryAccountName || '')
                ? 'BANESCO_SMCC'
                : 'BANESCO_PERSONAL');
          const spAccId =
            (sp.treasuryAccountId &&
              treasuryAccounts.some((a) => a.id === sp.treasuryAccountId) &&
              sp.treasuryAccountId) ||
            findMatchingTreasuryAccountId(sp.paymentMethod, spPm);
          const spUSD = Math.round((Number(sp.amountUSD) || 0) * 100) / 100;
          const spBs =
            Number(sp.amountBs) > 0
              ? Math.round(Number(sp.amountBs) * 100) / 100
              : Math.round(spUSD * saleRate * 100) / 100;
          return {
            id: sp.id || `edit-sp-${Date.now()}-${i}`,
            splitType: sp.splitType || 'CONTADO',
            paymentMethod: sp.paymentMethod,
            pagoMovilAccount: spPm,
            treasuryAccountId: spAccId,
            amountUSD: spUSD.toFixed(2),
            amountBs: spBs.toFixed(2),
            reference: sp.reference || '',
          };
        })
      : [
          {
            id: `edit-sp-1-${Date.now()}`,
            splitType: 'CONTADO',
            paymentMethod: initialMethod,
            pagoMovilAccount: inferredPmAccount,
            treasuryAccountId: matchedAccId,
            amountUSD: halfUSD.toFixed(2),
            amountBs: (Math.round(halfUSD * saleRate * 100) / 100).toFixed(2),
            reference: '',
          },
          {
            id: `edit-sp-2-${Date.now()}`,
            splitType: 'CONTADO',
            paymentMethod:
              initialMethod === 'Dólares Efectivo (USD)' ? 'Pago Móvil' : 'Dólares Efectivo (USD)',
            pagoMovilAccount: 'BANESCO_PERSONAL',
            treasuryAccountId: findMatchingTreasuryAccountId(
              initialMethod === 'Dólares Efectivo (USD)' ? 'Pago Móvil' : 'Dólares Efectivo (USD)',
              'BANESCO_PERSONAL'
            ),
            amountUSD: remHalfUSD.toFixed(2),
            amountBs: (Math.round(remHalfUSD * saleRate * 100) / 100).toFixed(2),
            reference: '',
          },
        ];

    const initialPaidBsNum =
      linkedMov && Number(linkedMov.amountBs) > 0
        ? Math.round(Number(linkedMov.amountBs) * 100) / 100
        : Number(sale.totalBs) > 0
          ? Math.round(Number(sale.totalBs) * 100) / 100
          : Math.round(sale.total * saleRate * 100) / 100;

    const parseLocalDateSale = (dateStr: string): Date => {
      const ymd = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (ymd) return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
      const p = new Date(dateStr);
      return Number.isNaN(p.getTime())
        ? new Date()
        : new Date(p.getFullYear(), p.getMonth(), p.getDate());
    };
    const inferredCreditDays =
      sale.creditDays && sale.creditDays > 0
        ? sale.creditDays
        : sale.creditDueDate
          ? Math.max(
              1,
              Math.round(
                (parseLocalDateSale(sale.creditDueDate).getTime() -
                  parseLocalDateSale(sale.createdAt).getTime()) /
                  (1000 * 60 * 60 * 24)
              )
            )
          : 7;

    const existingSubsequentSum = (sale.creditPayments || []).reduce(
      (sum, p) => sum + (Number(p.amountUSD) || 0),
      0
    );
    const isSaleCurrentlyDeferred =
      sale.paymentType === 'CREDITO' || sale.paymentType === 'APARTADO';
    const initialDownPaymentNum =
      isSaleCurrentlyDeferred && !sale.serviceOrderId
        ? linkedMov
          ? Math.max(0, Number(linkedMov.amountUSD) || 0)
          : Math.max(0, Math.round(((sale.creditPaidAmount || 0) - existingSubsequentSum) * 100) / 100)
        : 0;

    setEditSaleModal(sale);
    setEditCustomerId('');
    setEditCustomerName(sale.customerName || '');
    setEditCustomerPhone(sale.customerPhone === 'N/A' ? '' : sale.customerPhone || '');
    setEditCustomerDocument(sale.customerDocument || '');
    setEditCreditDays(String(inferredCreditDays));
    setEditCreditDueDate(sale.creditDueDate || '');
    setEditNotes(sale.notes || '');
    setEditPaymentType(sale.paymentType || 'CONTADO');
    setEditInitialPaidUSD(initialDownPaymentNum > 0 ? initialDownPaymentNum.toFixed(2) : '0');
    setEditPaymentMethod(initialMethod);
    setEditPagoMovilAccount(inferredPmAccount);
    setEditTreasuryAccountId(matchedAccId);
    setEditPaidAmountBs(initialPaidBsNum > 0 ? initialPaidBsNum.toFixed(2) : '');
    setEditPaidBsTouched(false);
    setEditIsMixto(saleIsMixto);
    setEditSplits(initialSplits);
    setEditPaymentTouched(false);
    setEditItems(
      (sale.items || []).map((it, idx) => ({
        ...it,
        _key: `edit-it-${Date.now()}-${idx}-${it.productId || it.sku || idx}`,
      }))
    );
    setEditItemsTouched(false);
    setEditDiscount(String(sale.discount || 0));
    setEditProductSearch('');
    setShowManualItemForm(false);
    setManualItemName('');
    setManualItemQty('1');
    setManualItemPrice('');
    setEditMlDeliveryType(sale.mercadolibreDeliveryType || 'ENVIO');
    setEditMlShippingCourier(sale.mercadolibreShippingCourier || 'Zoom');
    setEditMlTrackingNumber(sale.mercadolibreTrackingNumber || '');
    setEditMlDeliveryStatus(sale.mercadolibreDeliveryStatus || 'EN_ESPERA_AGENCIA');
    setEditMlSendWhatsAppAfterSave(false);
    const initialSaleYmd = sale.createdAt ? getVenezuelaYmd(sale.createdAt) : getVenezuelaTodayYmd();
    const initialSaleRate = sale.bcvRate && sale.bcvRate > 0 ? sale.bcvRate : rate;
    setEditSaleDate(initialSaleYmd);
    setEditSaleRateInput(initialSaleRate > 0 ? initialSaleRate.toFixed(2) : '');
    setEditSaleDateTouched(false);
    setEditSaleRateTouched(false);
    setIsLoadingEditSaleRate(false);
    setEditSaleRateMeta({
      effectiveDate: initialSaleYmd,
      isExactDate: true,
      source: 'Tasa registrada en la venta',
      isManual: false,
      autoRate: initialSaleRate,
    });
  };

  const applyEditSaleRateToDrafts = (nextRate: number) => {
    if (!Number.isFinite(nextRate) || nextRate <= 0) return;
    const baseTotalUSD = editItemsTouched ? liveEditTotal : editSaleModal?.total || 0;
    if (baseTotalUSD > 0 && !editIsMixto) {
      setEditPaidAmountBs((Math.round(baseTotalUSD * nextRate * 100) / 100).toFixed(2));
      setEditPaidBsTouched(false);
    }
    if (editIsMixto) {
      setEditSplits((prev) =>
        prev.map((sp) => {
          const usd = parseFloat(sp.amountUSD);
          if (!Number.isNaN(usd) && usd > 0) {
            return { ...sp, amountBs: (Math.round(usd * nextRate * 100) / 100).toFixed(2) };
          }
          const bs = parseFloat(sp.amountBs);
          if (!Number.isNaN(bs) && bs > 0 && nextRate > 0) {
            return { ...sp, amountUSD: (Math.round((bs / nextRate) * 100) / 100).toFixed(2) };
          }
          return sp;
        })
      );
    }
  };

  const handleChangeEditSaleDate = async (nextYmd: string) => {
    if (!nextYmd || !editSaleModal) return;
    setEditSaleDate(nextYmd);
    setEditSaleDateTouched(true);
    setIsLoadingEditSaleRate(true);
    try {
      const res = await fetchBcvRateForDate(nextYmd, {
        currentLiveRate: rate,
        localSales: sales,
      });
      const resolvedRate = res.success && res.rate > 0 ? res.rate : rate;
      setEditSaleRateInput(resolvedRate > 0 ? resolvedRate.toFixed(2) : '');
      setEditSaleRateTouched(true);
      setEditSaleRateMeta({
        effectiveDate: res.effectiveDate || nextYmd,
        isExactDate: Boolean(res.isExactDate),
        source: res.source || 'Histórico Oficial BCV',
        isManual: false,
        autoRate: resolvedRate,
        error: res.error,
      });
      applyEditSaleRateToDrafts(resolvedRate);
    } finally {
      setIsLoadingEditSaleRate(false);
    }
  };

  const handleManualEditSaleRateChange = (rawVal: string) => {
    setEditSaleRateInput(rawVal);
    setEditSaleRateTouched(true);
    setEditSaleRateMeta((prev) => ({ ...prev, isManual: true, error: undefined }));
    const parsed = parseFloat(rawVal);
    if (Number.isFinite(parsed) && parsed > 0) {
      applyEditSaleRateToDrafts(Math.round(parsed * 100) / 100);
    }
  };

  const handleLookupRateForCurrentEditDate = () => {
    if (!editSaleDate) return;
    handleChangeEditSaleDate(editSaleDate);
  };

  // Helpers para edición de repuestos y cálculo de reposición / descuento en inventario
  const resolveInventoryProductForItem = (item: SaleItem): Product | undefined => {
    if (item.isService) return undefined;
    if (item.productId) {
      const byId = products.find((p) => p.id === item.productId);
      if (byId) return byId;
    }
    const normSku = (item.sku || '').trim().toLowerCase();
    if (normSku) {
      return products.find((p) => (p.sku || '').trim().toLowerCase() === normSku);
    }
    return undefined;
  };

  const editOriginalQtyByProductId = useMemo(() => {
    const map = new Map<string, number>();
    if (!editSaleModal) return map;
    (editSaleModal.items || []).forEach((it) => {
      const prod = resolveInventoryProductForItem(it);
      if (!prod) return;
      map.set(prod.id, (map.get(prod.id) || 0) + Math.max(0, Number(it.quantity) || 0));
    });
    return map;
  }, [editSaleModal, products]);

  const editDraftQtyByProductId = useMemo(() => {
    const map = new Map<string, number>();
    editItems.forEach((it) => {
      const prod = resolveInventoryProductForItem(it);
      if (!prod) return;
      map.set(prod.id, (map.get(prod.id) || 0) + Math.max(0, Number(it.quantity) || 0));
    });
    return map;
  }, [editItems, products]);

  const getEditAvailableToAdd = (product: Product): number => {
    if (!productTracksInventory(product)) return Number.POSITIVE_INFINITY;
    const originalQty = editOriginalQtyByProductId.get(product.id) || 0;
    const draftQty = editDraftQtyByProductId.get(product.id) || 0;
    return Math.max(0, product.stock + originalQty - draftQty);
  };

  const editInventoryImpact = useMemo(() => {
    const changes: Array<{
      productId: string;
      name: string;
      sku: string;
      delta: number; // positivo = se repone al inventario, negativo = se descuenta del inventario
    }> = [];
    if (!editSaleModal || editSaleModal.isVoided || editSaleModal.creditStatus === 'ANULADO') {
      return changes;
    }
    const allIds = new Set<string>([
      ...Array.from(editOriginalQtyByProductId.keys()),
      ...Array.from(editDraftQtyByProductId.keys()),
    ]);
    allIds.forEach((pid) => {
      const prod = products.find((p) => p.id === pid);
      if (prod && !productTracksInventory(prod)) return;
      const oldQty = editOriginalQtyByProductId.get(pid) || 0;
      const newQty = editDraftQtyByProductId.get(pid) || 0;
      const delta = oldQty - newQty;
      if (delta !== 0) {
        changes.push({
          productId: pid,
          name: prod?.name || pid,
          sku: prod?.sku || '',
          delta,
        });
      }
    });
    return changes;
  }, [editSaleModal, editOriginalQtyByProductId, editDraftQtyByProductId, products]);

  const liveEditSubtotal = useMemo(
    () =>
      Math.round(
        editItems.reduce(
          (sum, it) => sum + Math.max(1, Number(it.quantity) || 1) * Math.max(0, Number(it.unitPrice) || 0),
          0
        ) * 100
      ) / 100,
    [editItems]
  );

  const liveEditDiscount = Math.max(0, Math.round((parseFloat(editDiscount) || 0) * 100) / 100);
  const liveEditShipping = Number(editSaleModal?.shippingCostUSD) || 0;
  const liveEditTax = Number(editSaleModal?.tax) || 0;
  const liveEditTotal = Math.max(
    0,
    Math.round((liveEditSubtotal - liveEditDiscount + liveEditShipping + liveEditTax) * 100) / 100
  );

  const editSearchResults = useMemo(() => {
    const q = editProductSearch.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => {
        const modelMatch = Array.isArray(p.modelCategories)
          ? p.modelCategories.some((m) => m.toLowerCase().includes(q))
          : false;
        return (
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q)) ||
          (p.brand && p.brand.toLowerCase().includes(q)) ||
          (p.compatibility && p.compatibility.toLowerCase().includes(q)) ||
          modelMatch ||
          doesProductVariantMatchQuery(p, q)
        );
      })
      .slice(0, 8);
  }, [products, editProductSearch]);

  const handleAddInventoryProductToEditSale = (product: Product) => {
    const isVoided = Boolean(editSaleModal?.isVoided || editSaleModal?.creditStatus === 'ANULADO');
    const available = getEditAvailableToAdd(product);
    if (!isVoided && available <= 0) {
      showToast(`Stock insuficiente para "${product.name}" (no quedan unidades disponibles en inventario).`);
      return;
    }

    setEditItems((prev) => {
      const existingIdx = prev.findIndex(
        (it) =>
          !it.isService &&
          (it.productId === product.id ||
            (it.sku && it.sku.trim().toLowerCase() === product.sku.trim().toLowerCase()))
      );
      if (existingIdx >= 0) {
        return prev.map((it, idx) => {
          if (idx !== existingIdx) return it;
          const nextQty = (Number(it.quantity) || 1) + 1;
          return {
            ...it,
            productId: product.id,
            sku: product.sku,
            quantity: nextQty,
            total: Math.round(nextQty * (Number(it.unitPrice) || 0) * 100) / 100,
          };
        });
      }
      const price = Math.max(0, Math.round((Number(product.salePrice) || 0) * 100) / 100);
      return [
        ...prev,
        {
          _key: `edit-it-${Date.now()}-${product.id}`,
          productId: product.id,
          sku: product.sku,
          name: product.name,
          category: product.category,
          quantity: 1,
          unitPrice: price,
          total: price,
          isService: false,
          imageUrl: getProductImages(product, false)[0] || product.imageUrl || undefined,
        },
      ];
    });
    setEditItemsTouched(true);
    setEditProductSearch('');
  };

  const handleUpdateEditItemQty = (itemKey: string, requestedQty: number) => {
    const cleanQty = Math.max(1, Math.round(requestedQty) || 1);
    const targetItem = editItems.find((it) => it._key === itemKey);
    if (!targetItem) return;

    const isVoided = Boolean(editSaleModal?.isVoided || editSaleModal?.creditStatus === 'ANULADO');
    const prod = resolveInventoryProductForItem(targetItem);
    let finalQty = cleanQty;

    if (prod && productTracksInventory(prod) && !isVoided) {
      const originalQty = editOriginalQtyByProductId.get(prod.id) || 0;
      const otherLinesQty = editItems
        .filter((it) => it._key !== itemKey && resolveInventoryProductForItem(it)?.id === prod.id)
        .reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
      const maxForThisLine = Math.max(1, prod.stock + originalQty - otherLinesQty);
      if (cleanQty > maxForThisLine) {
        finalQty = maxForThisLine;
        showToast(`Máximo disponible para "${prod.name}": ${maxForThisLine} u. (incluye lo que ya tenía esta venta).`);
      }
    }

    setEditItems((prev) =>
      prev.map((it) =>
        it._key === itemKey
          ? {
              ...it,
              quantity: finalQty,
              total: Math.round(finalQty * (Number(it.unitPrice) || 0) * 100) / 100,
            }
          : it
      )
    );
    setEditItemsTouched(true);
  };

  const handleUpdateEditItemPrice = (itemKey: string, rawPrice: string) => {
    const parsed = parseFloat(rawPrice);
    const cleanPrice = !Number.isNaN(parsed) && parsed >= 0 ? parsed : 0;
    setEditItems((prev) =>
      prev.map((it) =>
        it._key === itemKey
          ? {
              ...it,
              unitPrice: cleanPrice,
              total: Math.round((Number(it.quantity) || 1) * cleanPrice * 100) / 100,
            }
          : it
      )
    );
    setEditItemsTouched(true);
  };

  const handleRemoveEditItem = (itemKey: string) => {
    setEditItems((prev) => prev.filter((it) => it._key !== itemKey));
    setEditItemsTouched(true);
  };

  const handleAddManualItemToEditSale = () => {
    const name = manualItemName.trim();
    const qty = Math.max(1, Math.round(Number(manualItemQty) || 1));
    const price = Math.max(0, Math.round((parseFloat(manualItemPrice) || 0) * 100) / 100);
    if (!name) {
      showToast('Ingresa el nombre del ítem o servicio manual.');
      return;
    }
    setEditItems((prev) => [
      ...prev,
      {
        _key: `edit-manual-${Date.now()}`,
        name,
        category: 'Servicio / Manual',
        quantity: qty,
        unitPrice: price,
        total: Math.round(qty * price * 100) / 100,
        isService: true,
      },
    ]);
    setEditItemsTouched(true);
    setManualItemName('');
    setManualItemQty('1');
    setManualItemPrice('');
    setShowManualItemForm(false);
  };

  const handleEditPaymentMethodChange = (nextMethod: PaymentMethod) => {
    setEditPaymentMethod(nextMethod);
    const matched = findMatchingTreasuryAccountId(nextMethod, editPagoMovilAccount);
    setEditTreasuryAccountId(matched);
    setEditPaymentTouched(true);
  };

  const handleEditPagoMovilAccountChange = (nextPm: PagoMovilAccountOption) => {
    setEditPagoMovilAccount(nextPm);
    const matched = findMatchingTreasuryAccountId('Pago Móvil', nextPm);
    setEditTreasuryAccountId(matched);
    setEditPaymentTouched(true);
  };

  const handleSaveEditedSale = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editSaleModal) return;
    const cleanName = editCustomerName.trim();
    if (!cleanName) {
      showToast('Ingresa el nombre del cliente para guardar los cambios.');
      return;
    }
    if (editItems.length === 0) {
      showToast('La venta debe conservar al menos un artículo. Para cancelarla por completo usa "Anular Factura".');
      return;
    }

    const parsedEditSaleRate = parseFloat(editSaleRateInput);
    const saleRate =
      (editSaleRateTouched || editSaleDateTouched) &&
      Number.isFinite(parsedEditSaleRate) &&
      parsedEditSaleRate > 0
        ? Math.round(parsedEditSaleRate * 100) / 100
        : editSaleModal.bcvRate || rate;
    const originalSaleYmd = editSaleModal.createdAt ? getVenezuelaYmd(editSaleModal.createdAt) : '';
    const dateActuallyChanged = Boolean(
      editSaleDateTouched && editSaleDate && editSaleDate !== originalSaleYmd
    );
    const rateActuallyChanged = Math.abs(saleRate - (editSaleModal.bcvRate || 0)) > 0.001;
    const resolvedCreatedAtForEdit = dateActuallyChanged
      ? editSaleDate === getVenezuelaTodayYmd()
        ? new Date().toISOString()
        : `${editSaleDate}T16:00:00.000Z`
      : undefined;
    const targetTotalUSD = editItemsTouched ? liveEditTotal : editSaleModal.total;
    const totalActuallyChanged = Math.abs(targetTotalUSD - editSaleModal.total) > 0.005;
    let resolvedSplitsPayload: SalePaymentSplit[] | undefined;
    let resolvedExplicitTotalBs: number | undefined;

    if ((editPaymentTouched || totalActuallyChanged || rateActuallyChanged) && editIsMixto) {
      const parsedEntries = editSplits
        .map((sp, idx) => {
          const rawUSD = parseFloat(sp.amountUSD);
          const rawBs = parseFloat(sp.amountBs);
          const hasExplicitBs = !Number.isNaN(rawBs) && rawBs > 0;
          const usd =
            !Number.isNaN(rawUSD) && rawUSD > 0
              ? Math.round(rawUSD * 100) / 100
              : hasExplicitBs && saleRate > 0
                ? Math.round((rawBs / saleRate) * 100) / 100
                : 0;
          const bs = hasExplicitBs
            ? Math.round(rawBs * 100) / 100
            : Math.round(usd * saleRate * 100) / 100;
          const isCreditLeg = sp.splitType === 'CREDITO';
          const accObj = !isCreditLeg
            ? treasuryAccounts.find((a) => a.id === sp.treasuryAccountId)
            : undefined;
          const leg: SalePaymentSplit = {
            id: sp.id || `split-${Date.now()}-${idx}`,
            splitType: isCreditLeg ? ('CREDITO' as SaleSplitCondition) : ('CONTADO' as SaleSplitCondition),
            paymentMethod: isCreditLeg ? 'Pago Móvil' : sp.paymentMethod,
            amountUSD: usd,
            amountBs: bs,
            pagoMovilAccount: !isCreditLeg && sp.paymentMethod === 'Pago Móvil' ? sp.pagoMovilAccount : undefined,
            treasuryAccountId: !isCreditLeg ? sp.treasuryAccountId || undefined : undefined,
            treasuryAccountName: isCreditLeg ? 'Cuenta por Cobrar (Crédito)' : accObj?.name,
            reference: sp.reference.trim() || undefined,
          };
          return { leg, hasExplicitBs, isBsLeg: isBsPaymentMethod(leg.paymentMethod) };
        })
        .filter((entry) => entry.leg.amountUSD > 0 || entry.leg.amountBs > 0);

      if (parsedEntries.length < 2) {
        showToast('Para Pago Mixto ingresa montos mayores a $0 o Bs. 0 en al menos 2 partes de pago.');
        return;
      }

      const parsed = parsedEntries.map((e) => e.leg);
      const sumUSD = Math.round(parsed.reduce((acc, s) => acc + s.amountUSD, 0) * 100) / 100;
      const targetUSD = Math.round(targetTotalUSD * 100) / 100;
      const diffUSD = Math.round((targetUSD - sumUSD) * 100) / 100;
      if (Math.abs(diffUSD) > 0.02) {
        showToast(
          `El total es ${formatUSD(targetUSD)}. Ajusta los montos del Pago Mixto (suma actual: ${formatUSD(sumUSD)}) antes de guardar.`
        );
        return;
      }
      if (diffUSD !== 0) {
        const last = parsed.length - 1;
        const adj = Math.max(0.01, Math.round((parsed[last].amountUSD + diffUSD) * 100) / 100);
        const keepExactBs = parsedEntries[last].isBsLeg && parsedEntries[last].hasExplicitBs;
        parsed[last] = {
          ...parsed[last],
          amountUSD: adj,
          amountBs: keepExactBs ? parsed[last].amountBs : Math.round(adj * saleRate * 100) / 100,
        };
      }
      resolvedSplitsPayload = parsed;
      resolvedExplicitTotalBs =
        Math.round(parsed.reduce((acc, s) => acc + (Number(s.amountBs) || s.amountUSD * saleRate), 0) * 100) / 100;
    } else if (!editIsMixto && editPaidBsTouched) {
      const parsedSingleBs = parseFloat(editPaidAmountBs);
      if (Number.isNaN(parsedSingleBs) || parsedSingleBs <= 0) {
        showToast('Ingresa un monto válido mayor a 0 en Bolívares (Bs.).');
        return;
      }
      resolvedExplicitTotalBs = Math.round(parsedSingleBs * 100) / 100;
    }

    const conditionChanged = editPaymentType !== (editSaleModal.paymentType || 'CONTADO');
    const isTargetDeferred = editPaymentType === 'CREDITO' || editPaymentType === 'APARTADO';
    const existingSubsequentPaid = (editSaleModal.creditPayments || []).reduce(
      (sum, p) => sum + (Number(p.amountUSD) || 0),
      0
    );
    const parsedInitialPaidUSD = isTargetDeferred
      ? Math.max(0, Math.min(targetTotalUSD, Math.round((parseFloat(editInitialPaidUSD) || 0) * 100) / 100))
      : 0;
    const totalCreditPaidToSave = isTargetDeferred
      ? Math.min(
          targetTotalUSD,
          Math.round((parsedInitialPaidUSD + existingSubsequentPaid) * 100) / 100
        )
      : undefined;

    const nextPaymentTypeForEdit: SalePaymentType | undefined =
      editPaymentTouched || conditionChanged
        ? isTargetDeferred
          ? editPaymentType
          : editIsMixto
            ? 'MIXTO'
            : editPaymentType === 'MERCADOLIBRE'
              ? 'MERCADOLIBRE'
              : 'CONTADO'
        : undefined;

    const firstCashEditSplit =
      resolvedSplitsPayload?.find((sp) => sp.splitType !== 'CREDITO') || resolvedSplitsPayload?.[0];

    const cleanedItems: SaleItem[] = editItems.map(({ _key, ...rest }) => {
      const qty = Math.max(1, Math.round(Number(rest.quantity) || 1));
      const unitPrice = Math.max(0, Math.round((Number(rest.unitPrice) || 0) * 100) / 100);
      return {
        ...rest,
        quantity: qty,
        unitPrice,
        total: Math.round(qty * unitPrice * 100) / 100,
      };
    });

    const restoredUnits = editInventoryImpact
      .filter((c) => c.delta > 0)
      .reduce((s, c) => s + c.delta, 0);
    const deductedUnits = editInventoryImpact
      .filter((c) => c.delta < 0)
      .reduce((s, c) => s + Math.abs(c.delta), 0);

    const hasCreditTerm =
      isTargetDeferred || (editIsMixto && editSplits.some((s) => s.splitType === 'CREDITO'));
    const parsedEditCreditDays = parseInt(editCreditDays, 10);
    const validEditCreditDays =
      hasCreditTerm && !Number.isNaN(parsedEditCreditDays) && parsedEditCreditDays >= 1
        ? parsedEditCreditDays
        : hasCreditTerm
          ? 7
          : undefined;

    const isMlEdit = editSaleModal.paymentType === 'MERCADOLIBRE';
    const nowIso = new Date().toISOString();
    const resolvedEditMlStatus: MercadoLibreDeliveryStatus =
      editMlDeliveryStatus === 'EN_ESPERA_AGENCIA'
        ? 'EN_ESPERA_AGENCIA'
        : editMlDeliveryType === 'RETIRO_TIENDA'
          ? 'ENTREGADO_CLIENTE'
          : 'ENTREGADO_AGENCIA';
    const isMlNowDelivered =
      resolvedEditMlStatus === 'ENTREGADO_AGENCIA' ||
      resolvedEditMlStatus === 'ENTREGADO_CLIENTE';

    const updated = updateSale(editSaleModal.id, {
      customerId: editCustomerId || undefined,
      customerName: cleanName,
      customerPhone: editCustomerPhone.trim() || 'N/A',
      customerDocument: editCustomerDocument.trim() || undefined,
      ...(validEditCreditDays !== undefined ? { creditDays: validEditCreditDays } : {}),
      creditDueDate: editCreditDueDate || undefined,
      notes: editNotes.trim() || undefined,
      ...(isMlEdit
        ? {
            mercadolibreDeliveryType: editMlDeliveryType,
            mercadolibreShippingCourier:
              editMlDeliveryType === 'ENVIO' ? editMlShippingCourier : undefined,
            mercadolibreTrackingNumber:
              editMlDeliveryType === 'ENVIO' && editMlTrackingNumber.trim()
                ? editMlTrackingNumber.trim()
                : undefined,
            mercadolibreDeliveryStatus: resolvedEditMlStatus,
            mercadolibreDeliveryStatusUpdatedAt: nowIso,
            mercadolibreDeliveredAt: isMlNowDelivered
              ? editSaleModal.mercadolibreDeliveredAt || nowIso
              : undefined,
          }
        : {}),
      ...(editItemsTouched
        ? {
            items: cleanedItems,
            discount: liveEditDiscount,
            subtotal: liveEditSubtotal,
            total: liveEditTotal,
            syncInventoryOnItemsChange: true,
          }
        : {}),
      ...(dateActuallyChanged && resolvedCreatedAtForEdit
        ? { createdAt: resolvedCreatedAtForEdit, syncTreasuryPayment: true }
        : {}),
      ...(rateActuallyChanged
        ? { bcvRate: saleRate, syncTreasuryPayment: true }
        : {}),
      ...(resolvedExplicitTotalBs !== undefined && !isTargetDeferred
        ? { totalBs: resolvedExplicitTotalBs }
        : rateActuallyChanged && !editIsMixto && !isTargetDeferred
          ? { totalBs: Math.round(targetTotalUSD * saleRate * 100) / 100 }
          : {}),
      ...(editPaymentTouched || editPaidBsTouched || conditionChanged || (totalActuallyChanged && editIsMixto)
        ? !isTargetDeferred && editIsMixto && resolvedSplitsPayload
          ? {
              paymentType: nextPaymentTypeForEdit || editPaymentType,
              paymentSplits: resolvedSplitsPayload,
              paymentMethod: firstCashEditSplit ? firstCashEditSplit.paymentMethod : editPaymentMethod,
              syncTreasuryPayment: true,
            }
          : {
              paymentType: nextPaymentTypeForEdit || editPaymentType,
              paymentSplits: undefined,
              paymentMethod: editPaymentMethod,
              pagoMovilAccount: editPaymentMethod === 'Pago Móvil' ? editPagoMovilAccount : undefined,
              treasuryAccountId:
                isTargetDeferred && parsedInitialPaidUSD <= 0.005
                  ? undefined
                  : editTreasuryAccountId || undefined,
              ...(isTargetDeferred
                ? {
                    creditPaidAmount: totalCreditPaidToSave,
                    creditStatus:
                      (totalCreditPaidToSave || 0) >= targetTotalUSD - 0.01 && targetTotalUSD > 0
                        ? 'PAGADO'
                        : 'PENDIENTE',
                  }
                : {}),
              syncTreasuryPayment: true,
            }
        : {}),
      reassignCustomer: !editCustomerId,
    });

    if (updated && selectedSaleDetail?.id === updated.id) {
      setSelectedSaleDetail(updated);
    }

    if (isMlEdit && editMlSendWhatsAppAfterSave && updated) {
      handleNotifyMlDeliveryWhatsApp(updated);
    }

    if (restoredUnits > 0 || deductedUnits > 0) {
      const parts: string[] = [];
      if (restoredUnits > 0) parts.push(`+${restoredUnits} repuestos repuestos`);
      if (deductedUnits > 0) parts.push(`-${deductedUnits} descontados`);
      showToast(
        `Factura ${editSaleModal.invoiceNumber} actualizada · Inventario ajustado (${parts.join(', ')}) · Nuevo total: ${formatUSD(targetTotalUSD)}`
      );
    } else if (conditionChanged) {
      if (isTargetDeferred) {
        const pendingAfter = Math.max(
          0,
          Math.round((targetTotalUSD - (totalCreditPaidToSave || 0)) * 100) / 100
        );
        showToast(
          `Factura ${editSaleModal.invoiceNumber} cambiada a ${editPaymentType === 'APARTADO' ? 'APARTADO' : 'CRÉDITO'} · Abono inicial: ${formatUSD(parsedInitialPaidUSD)} · Pendiente CxC: ${formatUSD(pendingAfter)} (Tesorería sincronizada)`
        );
      } else {
        const destAccountLabel =
          updated?.treasuryAccountName ||
          treasuryAccounts.find((a) => a.id === editTreasuryAccountId)?.name ||
          getDefaultAccountLabelForMethod(editPaymentMethod, editPagoMovilAccount);
        showToast(
          `Factura ${editSaleModal.invoiceNumber} cambiada a CONTADO · ${editPaymentMethod} → ${destAccountLabel} (Tesorería y CxC sincronizadas)`
        );
      }
    } else if (editPaymentTouched || editPaidBsTouched) {
      if (editIsMixto && resolvedSplitsPayload) {
        showToast(
          `Factura ${editSaleModal.invoiceNumber} actualizada a Pago Mixto (${resolvedSplitsPayload.length} formas · ${formatBs(resolvedExplicitTotalBs || targetTotalUSD * saleRate)} · Tesorería sincronizada)`
        );
      } else {
        const destAccountLabel =
          updated?.treasuryAccountName ||
          treasuryAccounts.find((a) => a.id === editTreasuryAccountId)?.name ||
          getDefaultAccountLabelForMethod(editPaymentMethod, editPagoMovilAccount);
        showToast(
          `Factura ${editSaleModal.invoiceNumber} actualizada: ${editPaymentMethod}${resolvedExplicitTotalBs ? ` (${formatBs(resolvedExplicitTotalBs)})` : ''} → ${destAccountLabel} (Tesorería sincronizada)`
        );
      }
    } else if (dateActuallyChanged || rateActuallyChanged) {
      const newBsShown = Math.round(targetTotalUSD * saleRate * 100) / 100;
      showToast(
        `Factura ${editSaleModal.invoiceNumber} actualizada · Fecha: ${formatYmdToVeDisplay(editSaleDate)} · Tasa: Bs. ${saleRate.toFixed(2)} · Total: ${formatBs(newBsShown)} (Tesorería sincronizada)`
      );
    } else if (isMlEdit) {
      const mlSummary =
        editMlDeliveryType === 'RETIRO_TIENDA'
          ? 'Retiro en Tienda'
          : `${editMlShippingCourier}${editMlTrackingNumber.trim() ? ` · Guía ${editMlTrackingNumber.trim()}` : ''}`;
      showToast(
        `Venta MercadoLibre ${editSaleModal.invoiceNumber} actualizada (${mlSummary})`
      );
    } else {
      showToast(`Factura ${editSaleModal.invoiceNumber} actualizada y asignada a ${cleanName}`);
    }
    setEditSaleModal(null);
  };

  const handleStartEditCreditPayment = (sale: Sale, p: CreditPaymentRecord) => {
    const pRate = p.bcvRate && p.bcvRate > 0 ? p.bcvRate : sale.bcvRate || rate;
    const isBs =
      p.currencyMode === 'BS' ||
      (!p.currencyMode && isBsPaymentMethod(p.paymentMethod));
    const pBs = Number(p.amountBs) > 0 ? Number(p.amountBs) : Number(p.amountUSD) * pRate;
    const pmAcc: PagoMovilAccountOption =
      p.pagoMovilAccount ||
      (/provincial/i.test(p.treasuryAccountName || '')
        ? 'PROVINCIAL'
        : /smcc|4333/i.test(p.treasuryAccountName || '')
          ? 'BANESCO_SMCC'
          : 'BANESCO_PERSONAL');
    const matchedAccId =
      (p.treasuryAccountId &&
        treasuryAccounts.some((a) => a.id === p.treasuryAccountId) &&
        p.treasuryAccountId) ||
      findMatchingTreasuryAccountId(p.paymentMethod, pmAcc);

    setEditingCreditPaymentId(p.id);
    setEditCpCurrencyMode(isBs ? 'BS' : 'USD');
    setEditCpAmount((isBs ? pBs : Number(p.amountUSD) || 0).toFixed(2));
    setEditCpRate(pRate.toFixed(2));
    setEditCpMethod(p.paymentMethod || 'Pago Móvil');
    setEditCpPagoMovilAccount(pmAcc);
    setEditCpTreasuryAccountId(matchedAccId);
    setEditCpDate(p.date ? getVenezuelaYmd(p.date) : getVenezuelaTodayYmd());
    setEditCpReference(p.reference || '');
    setEditCpNotes(p.notes || '');
    setEditCpError(null);
  };

  const handleCancelEditCreditPayment = () => {
    setEditingCreditPaymentId(null);
    setEditCpError(null);
  };

  const handleSaveEditCreditPayment = (sale: Sale, p: CreditPaymentRecord) => {
    const parsedAmt = parseFloat(editCpAmount);
    const parsedRate = parseFloat(editCpRate);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setEditCpError(
        editCpCurrencyMode === 'BS'
          ? 'Ingresa un monto en Bolívares mayor a 0.'
          : 'Ingresa un monto en USD mayor a 0.'
      );
      return;
    }
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setEditCpError('Ingresa una tasa BCV válida mayor a 0.');
      return;
    }
    if (!editCpDate || !/^\d{4}-\d{2}-\d{2}$/.test(editCpDate)) {
      setEditCpError('Selecciona una fecha válida para el abono.');
      return;
    }
    const cleanRate = Math.round(parsedRate * 100) / 100;
    const amountBs =
      editCpCurrencyMode === 'BS'
        ? Math.round(parsedAmt * 100) / 100
        : Math.round(parsedAmt * cleanRate * 100) / 100;
    const amountUSD =
      editCpCurrencyMode === 'BS'
        ? Math.round((amountBs / cleanRate) * 100) / 100
        : Math.round(parsedAmt * 100) / 100;

    const res = updateCreditPayment(sale.id, p.id, {
      amountUSD,
      amountBs,
      currencyMode: editCpCurrencyMode,
      bcvRate: cleanRate,
      paymentMethod: editCpMethod,
      pagoMovilAccount: editCpMethod === 'Pago Móvil' ? editCpPagoMovilAccount : undefined,
      explicitTreasuryAccountId: editCpTreasuryAccountId || undefined,
      date: editCpDate,
      reference: editCpReference.trim() || undefined,
      notes: editCpNotes.trim() || undefined,
    });

    if (!res) {
      setEditCpError('No se pudo actualizar el abono. Verifica los datos e intenta de nuevo.');
      return;
    }

    setSelectedSaleDetail(res.updatedSale);
    setEditingCreditPaymentId(null);
    setEditCpError(null);
    showToast(
      editCpCurrencyMode === 'BS'
        ? `Abono actualizado: ${formatBs(amountBs)} (Equiv. ${formatUSD(amountUSD)}) · Tesorería sincronizada`
        : `Abono actualizado: ${formatUSD(amountUSD)} (${formatBs(amountBs)}) · Tesorería sincronizada`
    );
  };

  const handleSendReminder = (sale: Sale, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const { message, url } = buildCreditReminderWhatsAppMessage(sale, settings);
    setWhatsappModalData({
      title: `Recordatorio de Saldo - Factura ${sale.invoiceNumber}`,
      message,
      url,
      phone: sale.customerPhone,
      recipientName: sale.customerName,
      sale,
    });
  };

  const handleSendInvoice = (sale: Sale, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const { message, url } = buildInvoiceWhatsAppMessage(sale, settings);
    setWhatsappModalData({
      title: `Factura ${sale.invoiceNumber} - ${sale.customerName}`,
      message,
      url,
      phone: sale.customerPhone,
      recipientName: sale.customerName,
      sale,
    });
  };

  const handleVoidSale = (sale: Sale, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setVoidReason('Venta de prueba / no creada por mí');
    setVoidRestoreStock(true);
    setVoidModalSale(sale);
  };

  const handleConfirmVoidSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidModalSale || isProcessingVoid) return;
    const target = voidModalSale;
    const cleanReason = voidReason.trim() || 'Anulada por administración / no reconocida';
    setIsProcessingVoid(true);
    try {
      await voidSale(target.id, cleanReason, voidRestoreStock);
      const nowIso = new Date().toISOString();
      showToast(
        voidRestoreStock
          ? `Factura ${target.invoiceNumber} anulada y repuestos devueltos al inventario`
          : `Factura ${target.invoiceNumber} anulada con éxito`
      );
      if (selectedSaleDetail?.id === target.id) {
        setSelectedSaleDetail((prev) =>
          prev
            ? {
                ...prev,
                isVoided: true,
                creditStatus: 'ANULADO',
                voidReason: cleanReason,
                voidedAt: nowIso,
                stockRestoredOnVoid: Boolean(prev.stockRestoredOnVoid || voidRestoreStock),
                stockRestoredAt: voidRestoreStock ? nowIso : prev.stockRestoredAt,
              }
            : null
        );
      }
      setVoidModalSale(null);
    } finally {
      setIsProcessingVoid(false);
    }
  };

  const handleRestoreVoidedStock = async (sale: Sale, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (restoringStockSaleId || sale.stockRestoredOnVoid) return;
    setRestoringStockSaleId(sale.id);
    try {
      const result = await restoreVoidedSaleStock(sale.id);
      if (result.success) {
        if (result.alreadyRestored) {
          showToast(`El inventario de la factura ${sale.invoiceNumber} ya había sido repuesto.`);
        } else if (result.restoredUnits > 0) {
          showToast(
            `Stock repuesto: +${result.restoredUnits} unidad(es) devueltas al inventario (${sale.invoiceNumber})`
          );
        } else {
          showToast(`Factura ${sale.invoiceNumber} marcada como verificada (sin repuestos de stock físico).`);
        }
        if (selectedSaleDetail?.id === sale.id) {
          setSelectedSaleDetail((prev) =>
            prev
              ? {
                  ...prev,
                  stockRestoredOnVoid: true,
                  stockRestoredAt: new Date().toISOString(),
                }
              : null
          );
        }
      }
    } finally {
      setRestoringStockSaleId(null);
    }
  };

  const handleReactivateSale = (sale: Sale, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setReactivateModalSale(sale);
  };

  const handleConfirmReactivateSale = async () => {
    if (!reactivateModalSale || isProcessingReactivate) return;
    const target = reactivateModalSale;
    setIsProcessingReactivate(true);
    try {
      await reactivateSale(target.id);
      const isPaid =
        !isSaleWithCredit(target) || (target.creditPaidAmount || 0) >= target.total;
      showToast(
        target.stockRestoredOnVoid
          ? `Factura ${target.invoiceNumber} reactivada y repuestos descontados nuevamente del inventario`
          : `Factura ${target.invoiceNumber} reactivada con éxito`
      );
      if (selectedSaleDetail?.id === target.id) {
        setSelectedSaleDetail((prev) =>
          prev
            ? {
                ...prev,
                isVoided: false,
                creditStatus: isPaid ? 'PAGADO' : 'PENDIENTE',
                voidReason: undefined,
                voidedAt: undefined,
                stockRestoredOnVoid: false,
                stockRestoredAt: undefined,
              }
            : null
        );
      }
      setReactivateModalSale(null);
    } finally {
      setIsProcessingReactivate(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-2.5 text-xs animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold text-amber-600 uppercase tracking-wider">
            Control de Ventas & Facturación
          </span>
          <h1 className="text-2xl font-bold font-display text-slate-900 mt-0.5">
            Base de Datos & Historial de Ventas
          </h1>
          <p className="text-xs text-slate-500">
            Registro unificado de todos los ingresos: Punto de Venta, Tienda Online, Taller de Mecánica y Tapicería de Asientos (USD y Bolívares al BCV).
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            onClick={() => setCurrentView('admin_cuentas_cobrar')}
            className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
          >
            <Clock className="w-4 h-4 text-amber-600" />
            <span>Ver Cuentas por Cobrar ({(stats.creditPendingUSD + stats.apartadoPendingUSD) > 0 ? formatUSD(stats.creditPendingUSD + stats.apartadoPendingUSD) : 'Al día'})</span>
          </button>

          <button
            type="button"
            onClick={() => setCurrentView('admin_pos')}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-amber-400" />
            <span>+ Nueva Venta (POS)</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Facturado */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Facturado</span>
            <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center font-bold">
              {sales.length}
            </span>
          </div>
          <div className="text-xl font-bold font-mono text-slate-900 tabular-nums">
            {formatUSD(stats.totalUSD)}
          </div>
          <div className="text-xs font-semibold text-emerald-700 font-mono">
            {formatBs(stats.totalBs)}
          </div>
          <p className="text-[10px] text-slate-400 pt-1 border-t border-slate-100">
            Ventas acumuladas registradas
          </p>
        </div>

        {/* Ventas de Contado */}
        <div className="bg-white rounded-2xl border border-emerald-200 bg-emerald-50/20 p-4 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
            <span className="flex items-center gap-1">
              <Banknote className="w-3.5 h-3.5 text-emerald-600" />
              <span>De Contado (Cobrado)</span>
            </span>
            <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs">
              {stats.contadoCount}
            </span>
          </div>
          <div className="text-xl font-bold font-mono text-emerald-900 tabular-nums">
            {formatUSD(stats.contadoTotalUSD)}
          </div>
          <div className="text-xs font-semibold text-emerald-700 font-mono">
            {formatBs(stats.contadoTotalUSD * rate)}
          </div>
          <p className="text-[10px] text-emerald-700 pt-1 border-t border-emerald-100">
            Cobrado inmediatamente al entregar
          </p>
        </div>

        {/* Ventas a Crédito & Saldo Pendiente */}
        <div className="bg-white rounded-2xl border border-amber-200 bg-amber-50/20 p-4 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-950">
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>Créditos (Por Cobrar)</span>
            </span>
            <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-900 flex items-center justify-center font-bold text-xs">
              {stats.creditCount}
            </span>
          </div>
          <div className="text-xl font-bold font-mono text-amber-950 tabular-nums">
            {formatUSD(stats.creditPendingUSD)}
          </div>
          <div className="text-xs font-semibold text-amber-800 font-mono">
            {formatBs(stats.creditPendingBs)}
          </div>
          <div className="flex items-center justify-between text-[10px] text-amber-900 pt-1 border-t border-amber-200/60">
            <span>Cobrado: {formatUSD(stats.creditPaidTotalUSD)}</span>
            {stats.overdueCount > 0 && (
              <span className="font-bold text-rose-700 bg-rose-100 px-1.5 py-0.2 rounded">
                {stats.overdueCount} vencida(s)
              </span>
            )}
          </div>
        </div>

        {/* MercadoLibre */}
        <div className="bg-white rounded-2xl border border-yellow-300 bg-yellow-50/30 p-4 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-semibold text-yellow-950">
            <span className="flex items-center gap-1">
              <Package className="w-3.5 h-3.5 text-yellow-700" />
              <span>MercadoLibre</span>
            </span>
            <span className="w-7 h-7 rounded-lg bg-yellow-100 text-yellow-900 flex items-center justify-center font-bold text-xs">
              {stats.mlCount}
            </span>
          </div>
          <div className="text-xl font-bold font-mono text-yellow-950 tabular-nums">
            {formatUSD(stats.mlTotalUSD)}
          </div>
          <div className="text-xs font-semibold text-yellow-800 font-mono">
            Comisiones ML: {formatUSD(stats.mlCommissionsUSD)}
          </div>
          <p className="text-[10px] text-yellow-800 pt-1 border-t border-yellow-200/80">
            Ventas registradas con recargo ML
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por N° factura u orden (FACT-..., ORD-...), cliente, teléfono, cédula, taller o repuesto..."
              className="w-full pl-10 pr-8 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 font-medium"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs p-1 cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {/* Condition Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none text-xs">
            <button
              type="button"
              onClick={() => {
                setConditionFilter('ALL');
                setCreditStatusFilter('ALL');
              }}
              className={`px-3 py-2 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap ${
                conditionFilter === 'ALL'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span>Todas</span>{' '}
              <span className="font-mono tabular-nums opacity-90">
                ({conditionAndOriginStats.condBaseCount} · {formatUSD(conditionAndOriginStats.condBaseTotalUSD)})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setConditionFilter('CONTADO')}
              className={`px-3 py-2 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                conditionFilter === 'CONTADO'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Banknote className="w-3.5 h-3.5 shrink-0" />
              <span>Contado</span>
              <span className="font-mono tabular-nums text-[11px] opacity-90">
                ({conditionAndOriginStats.byCondition.CONTADO.activeCount}
                {conditionAndOriginStats.byCondition.CONTADO.usd > 0
                  ? ` · ${formatUSD(conditionAndOriginStats.byCondition.CONTADO.usd)} · ${conditionAndOriginStats.byCondition.CONTADO.pctOfBaseSales.toFixed(1)}%`
                  : ''})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setConditionFilter('MIXTO')}
              className={`px-3 py-2 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                conditionFilter === 'MIXTO'
                  ? 'bg-teal-600 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Pago Mixto</span>
              <span className="font-mono tabular-nums text-[11px] opacity-90">
                ({conditionAndOriginStats.byCondition.MIXTO.activeCount}
                {conditionAndOriginStats.byCondition.MIXTO.usd > 0
                  ? ` · ${formatUSD(conditionAndOriginStats.byCondition.MIXTO.usd)} · ${conditionAndOriginStats.byCondition.MIXTO.pctOfBaseSales.toFixed(1)}%`
                  : ''})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setConditionFilter('CREDITO')}
              className={`px-3 py-2 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                conditionFilter === 'CREDITO'
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Créditos</span>
              <span className="font-mono tabular-nums text-[11px] opacity-90">
                ({conditionAndOriginStats.byCondition.CREDITO.activeCount}
                {conditionAndOriginStats.byCondition.CREDITO.usd > 0
                  ? ` · ${formatUSD(conditionAndOriginStats.byCondition.CREDITO.usd)} · ${conditionAndOriginStats.byCondition.CREDITO.pctOfBaseSales.toFixed(1)}%`
                  : ''})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setConditionFilter('APARTADO')}
              className={`px-3 py-2 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                conditionFilter === 'APARTADO'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Apartado</span>
              <span className="font-mono tabular-nums text-[11px] opacity-90">
                ({conditionAndOriginStats.byCondition.APARTADO.activeCount}
                {conditionAndOriginStats.byCondition.APARTADO.usd > 0
                  ? ` · ${formatUSD(conditionAndOriginStats.byCondition.APARTADO.usd)} · ${conditionAndOriginStats.byCondition.APARTADO.pctOfBaseSales.toFixed(1)}%`
                  : ''})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setConditionFilter('MERCADOLIBRE')}
              className={`px-3 py-2 rounded-xl font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                conditionFilter === 'MERCADOLIBRE'
                  ? 'bg-yellow-500 text-slate-950 font-extrabold shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Package className="w-3.5 h-3.5 shrink-0" />
              <span>MercadoLibre</span>
              <span className="font-mono tabular-nums text-[11px] opacity-90">
                ({conditionAndOriginStats.byCondition.MERCADOLIBRE.activeCount}
                {conditionAndOriginStats.byCondition.MERCADOLIBRE.usd > 0
                  ? ` · ${formatUSD(conditionAndOriginStats.byCondition.MERCADOLIBRE.usd)} · ${conditionAndOriginStats.byCondition.MERCADOLIBRE.pctOfBaseSales.toFixed(1)}%`
                  : ''})
              </span>
            </button>
          </div>
        </div>

        {/* Origen / Canal de Ingreso Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-slate-500">Origen:</span>
            <button
              type="button"
              onClick={() => setOriginFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                originFilter === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Todos los canales ({conditionAndOriginStats.originBaseCount} · {formatUSD(conditionAndOriginStats.originBaseTotalUSD)})
            </button>
            <button
              type="button"
              onClick={() => setOriginFilter(originFilter === 'POS' ? 'ALL' : 'POS')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                originFilter === 'POS'
                  ? 'bg-amber-600 text-white shadow-2xs'
                  : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
              }`}
              title="Ventas de mostrador (POS) y tienda online"
            >
              <Store className="w-3 h-3 shrink-0" />
              <span>Punto de Venta / Online</span>
              <span className="font-mono tabular-nums opacity-90">
                ({conditionAndOriginStats.byOrigin.POS.activeCount}
                {conditionAndOriginStats.byOrigin.POS.usd > 0
                  ? ` · ${formatUSD(conditionAndOriginStats.byOrigin.POS.usd)} · ${conditionAndOriginStats.byOrigin.POS.pctOfBaseSales.toFixed(1)}%`
                  : ''})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setOriginFilter(originFilter === 'TALLER' ? 'ALL' : 'TALLER')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                originFilter === 'TALLER'
                  ? 'bg-blue-700 text-white shadow-2xs'
                  : 'bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100'
              }`}
              title="Órdenes de servicio del Taller de Mecánica"
            >
              <Wrench className="w-3 h-3 shrink-0" />
              <span>Taller Mecánica</span>
              <span className="font-mono tabular-nums opacity-90">
                ({conditionAndOriginStats.byOrigin.TALLER.activeCount}
                {conditionAndOriginStats.byOrigin.TALLER.usd > 0
                  ? ` · ${formatUSD(conditionAndOriginStats.byOrigin.TALLER.usd)} · ${conditionAndOriginStats.byOrigin.TALLER.pctOfBaseSales.toFixed(1)}%`
                  : ''})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setOriginFilter(originFilter === 'TAPICERIA' ? 'ALL' : 'TAPICERIA')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                originFilter === 'TAPICERIA'
                  ? 'bg-purple-700 text-white shadow-2xs'
                  : 'bg-purple-50 text-purple-800 border border-purple-200 hover:bg-purple-100'
              }`}
              title="Trabajos de Tapicería de Asientos y Solo Forro"
            >
              <Scissors className="w-3 h-3 shrink-0" />
              <span>Tapicería</span>
              <span className="font-mono tabular-nums opacity-90">
                ({conditionAndOriginStats.byOrigin.TAPICERIA.activeCount}
                {conditionAndOriginStats.byOrigin.TAPICERIA.usd > 0
                  ? ` · ${formatUSD(conditionAndOriginStats.byOrigin.TAPICERIA.usd)} · ${conditionAndOriginStats.byOrigin.TAPICERIA.pctOfBaseSales.toFixed(1)}%`
                  : ''})
              </span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-slate-500">
            <span>
              POS:{' '}
              <strong className="text-slate-800">
                {formatUSD(conditionAndOriginStats.byOrigin.POS.usd)}
              </strong>{' '}
              <span className="text-slate-600">
                ({conditionAndOriginStats.byOrigin.POS.pctOfBaseSales.toFixed(1)}%)
              </span>
            </span>
            <span>
              Mecánica:{' '}
              <strong className="text-blue-800">
                {formatUSD(conditionAndOriginStats.byOrigin.TALLER.usd)}
              </strong>{' '}
              <span className="text-blue-700">
                ({conditionAndOriginStats.byOrigin.TALLER.pctOfBaseSales.toFixed(1)}%)
              </span>
            </span>
            <span>
              Tapicería:{' '}
              <strong className="text-purple-800">
                {formatUSD(conditionAndOriginStats.byOrigin.TAPICERIA.usd)}
              </strong>{' '}
              <span className="text-purple-700">
                ({conditionAndOriginStats.byOrigin.TAPICERIA.pctOfBaseSales.toFixed(1)}%)
              </span>
            </span>
          </div>
        </div>

        {/* Sub-filters (Date, Specific Day & Credit Status) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-slate-500">Período:</span>
            {[
              { id: 'ALL', label: 'Todo' },
              { id: 'TODAY', label: 'Hoy' },
              { id: 'WEEK', label: 'Últimos 7 días' },
              { id: 'MONTH', label: 'Este mes' },
            ].map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setDateFilter(d.id as any);
                  setSelectedMonth('');
                  setSpecificDate('');
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  !specificDate && !selectedMonth && dateFilter === d.id
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {d.label}
              </button>
            ))}

            {/* Month Selector */}
            <div className="flex items-center gap-1 ml-1 pl-2 border-l border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500">Por mes:</span>
              <select
                value={selectedMonth}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedMonth(val);
                  if (val) {
                    setSpecificDate('');
                    setDateFilter('ALL');
                  }
                }}
                aria-label="Filtrar ventas por mes"
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-amber-400 ${
                  selectedMonth
                    ? 'bg-amber-50 border-amber-400 text-amber-950'
                    : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <option value="">Todos los meses</option>
                {availableMonthOptions.map((opt) => (
                  <option key={opt.ym} value={opt.ym}>
                    {opt.label} ({opt.count})
                  </option>
                ))}
              </select>
              {selectedMonth && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth('')}
                  className="p-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer transition-colors"
                  title="Quitar filtro de mes"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Specific Day Picker */}
            <div className="flex items-center gap-1 ml-1 pl-2 border-l border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                <span>Fecha exacta:</span>
              </span>
              <button
                type="button"
                onClick={() => shiftSpecificDate(-1)}
                className="p-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition-colors"
                title="Día anterior"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <input
                type="date"
                value={specificDate}
                max={getVenezuelaYmd()}
                onChange={(e) => {
                  const val = e.target.value;
                  setSpecificDate(val);
                  if (val) {
                    setSelectedMonth('');
                    setDateFilter('ALL');
                  }
                }}
                aria-label="Filtrar ventas por fecha específica"
                className={`px-2 py-1 rounded-lg text-[11px] font-mono font-semibold border transition-colors cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-amber-400 ${
                  specificDate
                    ? 'bg-amber-50 border-amber-400 text-amber-950'
                    : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/70'
                }`}
              />
              <button
                type="button"
                onClick={() => shiftSpecificDate(1)}
                disabled={Boolean(specificDate && specificDate >= getVenezuelaYmd())}
                className="p-1 rounded-md bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 cursor-pointer transition-colors"
                title="Día siguiente"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              {specificDate && (
                <button
                  type="button"
                  onClick={() => setSpecificDate('')}
                  className="p-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer transition-colors"
                  title="Quitar filtro de fecha específica"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {sellerOptions.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">Vendedor:</span>
              <select
                value={sellerFilter}
                onChange={(e) => setSellerFilter(e.target.value)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 text-slate-800 border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-amber-400 cursor-pointer"
              >
                <option value="ALL">Todos</option>
                {sellerOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(conditionFilter === 'CREDITO' || conditionFilter === 'APARTADO') && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-[11px] font-semibold ${conditionFilter === 'APARTADO' ? 'text-indigo-900' : 'text-amber-900'}`}>
                {conditionFilter === 'APARTADO' ? 'Estado Apartado:' : 'Estado Crédito:'}
              </span>
              {[
                { id: 'ALL', label: 'Todos' },
                { id: 'PENDIENTE', label: 'Pendientes' },
                { id: 'PAGADO', label: 'Cobrados' },
                { id: 'OVERDUE', label: '⚠️ Vencidos' },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCreditStatusFilter(c.id as any)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    creditStatusFilter === c.id
                      ? 'bg-amber-600 text-white'
                      : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}
          {conditionFilter === 'MERCADOLIBRE' && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold text-yellow-950 flex items-center gap-1">
                <Truck className="w-3.5 h-3.5 text-yellow-700" />
                <span>Envío ML:</span>
              </span>
              {[
                { id: 'ALL', label: `Todas (${stats.mlCount})` },
                { id: 'MISSING_GUIDE', label: `Sin guía (${stats.mlMissingGuideCount})` },
                { id: 'PENDING', label: `En espera de agencia (${stats.mlPendingCount})` },
                { id: 'DELIVERED', label: `Entregadas (${stats.mlDeliveredCount})` },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMlDeliveryFilter(opt.id as any)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    mlDeliveryFilter === opt.id
                      ? 'bg-yellow-500 text-slate-950 shadow-2xs'
                      : 'bg-yellow-50 text-yellow-900 hover:bg-yellow-100 border border-yellow-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Forma de Pago Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
              <CreditCard className="w-3.5 h-3.5 text-slate-400" />
              <span>Forma de pago:</span>
            </span>
            <button
              type="button"
              onClick={() => selectPaymentMethodFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                paymentMethodFilter === 'ALL'
                  ? 'bg-slate-800 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Todas ({baseFilteredSales.length})
            </button>
            {ALL_PAYMENT_METHODS.map((m) => {
              const methodStats = paymentMethodBreakdown.byMethod[m.value];
              const count = methodStats?.count ?? (paymentMethodCounts[m.value] || 0);
              const usd = methodStats?.usd ?? 0;
              const pct = methodStats?.pctOfBaseSales ?? 0;
              const isSelected = paymentMethodFilter === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => selectPaymentMethodFilter(isSelected ? 'ALL' : m.value)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : count > 0
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-slate-50 text-slate-400 hover:bg-slate-100'
                  }`}
                >
                  <span>{m.label}</span>{' '}
                  <span className="font-mono tabular-nums">
                    ({count}
                    {usd > 0 ? ` · ${formatUSD(usd)} · ${pct.toFixed(1)}%` : ''})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setShowTypeAndOriginBreakdown((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                showTypeAndOriginBreakdown
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
              }`}
            >
              <PieChart className="w-3 h-3" />
              <span>
                {showTypeAndOriginBreakdown ? 'Ocultar % tipos y canales' : 'Ver % tipos y canales'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowPaymentBreakdown((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                showPaymentBreakdown
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
              }`}
            >
              <PieChart className="w-3 h-3" />
              <span>{showPaymentBreakdown ? 'Ocultar % formas de pago' : 'Ver % formas de pago'}</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Limpiar filtros</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Breakdown of % by Condition Type & Sales Channel vs Total Sales */}
        {showTypeAndOriginBreakdown && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* By Condition Type (Contado, Mixto, Créditos, Apartado, MercadoLibre) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <PieChart className="w-3.5 h-3.5 text-amber-600" />
                  <span>Tipos de Venta (Contado, Mixto, MercadoLibre...)</span>
                </span>
                <span className="text-[11px] text-slate-600 font-mono tabular-nums">
                  Total ({conditionAndOriginStats.condBaseCount}):{' '}
                  <strong className="text-slate-900">
                    {formatUSD(conditionAndOriginStats.condBaseTotalUSD)}
                  </strong>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {conditionAndOriginStats.conditionList.map((item) => {
                  const isSelected = conditionFilter === item.key;
                  const barWidth = Math.min(100, Math.max(0, item.pctOfBaseSales));
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setConditionFilter(isSelected ? 'ALL' : item.key)}
                      className={`text-left rounded-xl border p-2.5 transition-colors cursor-pointer space-y-1.5 ${
                        isSelected
                          ? 'bg-amber-50 border-amber-400'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-slate-900 truncate">{item.label}</span>
                        <span className="font-mono font-bold text-amber-700 tabular-nums shrink-0">
                          {item.pctOfBaseSales.toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          style={{ width: `${barWidth}%` }}
                          className={`h-full rounded-full ${
                            isSelected ? 'bg-amber-600' : 'bg-slate-800'
                          }`}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono tabular-nums">
                        <span>
                          {item.activeCount} {item.activeCount === 1 ? 'venta' : 'ventas'}
                        </span>
                        <span className="font-semibold text-slate-700">{formatUSD(item.usd)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* By Sales Origin / Site (Punto de Venta, Taller Mecánica, Tapicería) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-blue-600" />
                  <span>Sitios / Canales de Venta (POS, Mecánica, Tapicería)</span>
                </span>
                <span className="text-[11px] text-slate-600 font-mono tabular-nums">
                  Total ({conditionAndOriginStats.originBaseCount}):{' '}
                  <strong className="text-slate-900">
                    {formatUSD(conditionAndOriginStats.originBaseTotalUSD)}
                  </strong>
                </span>
              </div>
              <div className="space-y-2">
                {conditionAndOriginStats.originList.map((item) => {
                  const isSelected = originFilter === item.key;
                  const barWidth = Math.min(100, Math.max(0, item.pctOfBaseSales));
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setOriginFilter(isSelected ? 'ALL' : item.key)}
                      className={`w-full text-left rounded-xl border p-2.5 transition-colors cursor-pointer space-y-1.5 ${
                        isSelected
                          ? 'bg-blue-50 border-blue-400'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-slate-900 truncate">{item.label}</span>
                        <span className="font-mono font-bold text-blue-700 tabular-nums shrink-0">
                          {item.pctOfBaseSales.toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          style={{ width: `${barWidth}%` }}
                          className={`h-full rounded-full ${
                            isSelected ? 'bg-blue-600' : 'bg-slate-800'
                          }`}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono tabular-nums">
                        <span>
                          {item.activeCount} {item.activeCount === 1 ? 'venta' : 'ventas'}
                        </span>
                        <span className="font-semibold text-slate-700">
                          {formatUSD(item.usd)} · {formatBs(item.bs)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Collapsible Breakdown of % by Payment Method vs Total Sales */}
        {showPaymentBreakdown && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <PieChart className="w-3.5 h-3.5 text-emerald-600" />
                <span>Distribución por Forma de Pago sobre Ventas Totales</span>
              </span>
              <span className="text-[11px] text-slate-600 font-mono tabular-nums">
                Base ventas activas ({paymentMethodBreakdown.baseActiveCount}):{' '}
                <strong className="text-slate-900">
                  {formatUSD(paymentMethodBreakdown.baseActiveSalesTotalUSD)}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {paymentMethodBreakdown.sortedList.map((item) => {
                const isSelected = paymentMethodFilter === item.method;
                const barWidth = Math.min(100, Math.max(0, item.pctOfBaseSales));
                return (
                  <button
                    key={item.method}
                    type="button"
                    onClick={() => selectPaymentMethodFilter(isSelected ? 'ALL' : item.method)}
                    className={`text-left rounded-xl border p-2.5 transition-colors cursor-pointer space-y-1.5 ${
                      isSelected
                        ? 'bg-emerald-50 border-emerald-400'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-slate-900 truncate">{item.label}</span>
                      <span className="font-mono font-bold text-emerald-700 tabular-nums shrink-0">
                        {item.pctOfBaseSales.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        style={{ width: `${barWidth}%` }}
                        className={`h-full rounded-full ${
                          isSelected ? 'bg-emerald-600' : 'bg-slate-800'
                        }`}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono tabular-nums">
                      <span>
                        {item.activeCount} {item.activeCount === 1 ? 'venta' : 'ventas'}
                      </span>
                      <span className="font-semibold text-slate-700">{formatUSD(item.usd)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Condition Type Summary Banner */}
        {conditionFilter !== 'ALL' && (() => {
          const condSummary = conditionAndOriginStats.byCondition[conditionFilter];
          if (!condSummary) return null;
          return (
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-900 font-semibold">
                  <Layers className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    Tipo de venta <span className="font-bold">{condSummary.label}</span> (
                    {condSummary.activeCount}{' '}
                    {condSummary.activeCount === 1 ? 'venta activa' : 'ventas activas'}):
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 font-mono font-bold text-slate-900 tabular-nums">
                  <span>{formatUSD(condSummary.usd)}</span>
                  <span className="text-slate-600 text-[11px] font-semibold">
                    ({formatBs(condSummary.bs)})
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-bold">
                    {condSummary.pctOfBaseSales.toFixed(1)}% de ventas totales
                  </span>
                </div>
              </div>
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(0, condSummary.pctOfBaseSales))}%`,
                    }}
                    className="h-full rounded-full bg-amber-600 transition-all"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 font-mono tabular-nums">
                  <span>
                    Participación sobre total del período/filtro (
                    {formatUSD(conditionAndOriginStats.condBaseTotalUSD)}):{' '}
                    <strong>{condSummary.pctOfBaseSales.toFixed(1)}%</strong>
                  </span>
                  {conditionAndOriginStats.hasCondScopeDiff && (
                    <span>
                      Sobre total histórico ({formatUSD(conditionAndOriginStats.globalActiveTotalUSD)}):{' '}
                      <strong>{condSummary.pctOfGlobalSales.toFixed(1)}%</strong>
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Active Sales Origin / Channel Summary Banner */}
        {originFilter !== 'ALL' && (() => {
          const originSummary = conditionAndOriginStats.byOrigin[originFilter];
          if (!originSummary) return null;
          return (
            <div className="px-3.5 py-2.5 rounded-xl bg-blue-50/80 border border-blue-200 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-blue-950 font-semibold">
                  <Store className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>
                    Sitio / Canal <span className="font-bold">{originSummary.label}</span> (
                    {originSummary.activeCount}{' '}
                    {originSummary.activeCount === 1 ? 'venta activa' : 'ventas activas'}):
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 font-mono font-bold text-blue-950 tabular-nums">
                  <span>{formatUSD(originSummary.usd)}</span>
                  <span className="text-blue-800 text-[11px] font-semibold">
                    ({formatBs(originSummary.bs)})
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-blue-700 text-white text-[11px] font-bold">
                    {originSummary.pctOfBaseSales.toFixed(1)}% de ventas totales
                  </span>
                </div>
              </div>
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-blue-200/70 overflow-hidden">
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(0, originSummary.pctOfBaseSales))}%`,
                    }}
                    className="h-full rounded-full bg-blue-700 transition-all"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-blue-900 font-mono tabular-nums">
                  <span>
                    Participación sobre total del período/filtro (
                    {formatUSD(conditionAndOriginStats.originBaseTotalUSD)}):{' '}
                    <strong>{originSummary.pctOfBaseSales.toFixed(1)}%</strong>
                  </span>
                  {conditionAndOriginStats.hasOriginScopeDiff && (
                    <span>
                      Sobre total histórico ({formatUSD(conditionAndOriginStats.globalActiveTotalUSD)}):{' '}
                      <strong>{originSummary.pctOfGlobalSales.toFixed(1)}%</strong>
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Active Date / Period / Month Total Summary */}
        {activeDateSummary && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
            <div className="flex items-center gap-2 text-amber-950 font-semibold">
              <Calendar className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                <span className="font-bold">{activeDateSummary.label}</span>:{' '}
                <strong>{activeDateSummary.activeCount}</strong>{' '}
                {activeDateSummary.activeCount === 1 ? 'venta activa' : 'ventas activas'}
              </span>
            </div>
            <div className="flex items-center gap-3 font-mono font-bold text-amber-950 tabular-nums">
              <span>{formatUSD(activeDateSummary.totalUSD)}</span>
              <span className="text-emerald-800">{formatBs(activeDateSummary.totalBs)}</span>
            </div>
          </div>
        )}

        {/* Destination Bank / Account Sub-Filter (Pago Móvil, Transferencia Bancaria Bs, Punto de Venta Bs) */}
        {showAccountSubFilter && accountFilterOptions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-xs">
            <span className="text-[11px] font-semibold text-sky-700 flex items-center gap-1 mr-0.5">
              <Building2 className="w-3.5 h-3.5 text-sky-600" />
              <span>Cuenta / banco destino:</span>
            </span>
            <button
              type="button"
              onClick={() => setAccountFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                accountFilter === 'ALL'
                  ? 'bg-sky-700 text-white'
                  : 'bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100'
              }`}
            >
              Todas las cuentas
            </button>
            {accountFilterOptions.map((opt) => {
              const isSelected = accountFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setAccountFilter(isSelected ? 'ALL' : opt.key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer border ${
                    isSelected
                      ? 'bg-sky-600 text-white border-sky-600 shadow-2xs'
                      : opt.count > 0
                        ? 'bg-white text-slate-700 border-sky-200 hover:bg-sky-50'
                        : 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>{opt.label}</span>{' '}
                  <span className="font-mono tabular-nums">
                    ({opt.count}
                    {opt.usd > 0 ? ` · ${formatUSD(opt.usd)}` : ''})
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Active Payment Method Summary */}
        {paymentMethodFilter !== 'ALL' && filteredPaymentSummary && (
          <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-950 font-semibold">
                <Banknote className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Cobrado en{' '}
                  <span className="font-bold">
                    {paymentMethodFilter}
                    {showAccountSubFilter && activeAccountFilterLabel
                      ? ` · ${activeAccountFilterLabel}`
                      : ''}
                  </span>{' '}
                  ({filteredPaymentSummary.activeCount}{' '}
                  {filteredPaymentSummary.activeCount === 1 ? 'venta activa' : 'ventas activas'}):
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono font-bold text-emerald-900 tabular-nums">
                <span>{formatUSD(filteredPaymentSummary.totalUSD)}</span>
                <span className="text-emerald-700 text-[11px] font-semibold">
                  ({formatBs(filteredPaymentSummary.totalBs)})
                </span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-bold">
                  {filteredPaymentSummary.pctOfBaseSales.toFixed(1)}% de ventas totales
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="h-1.5 w-full rounded-full bg-emerald-200/70 overflow-hidden">
                <div
                  style={{
                    width: `${Math.min(100, Math.max(0, filteredPaymentSummary.pctOfBaseSales))}%`,
                  }}
                  className="h-full rounded-full bg-emerald-600 transition-all"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-800 font-mono tabular-nums">
                <span>
                  Participación sobre ventas totales del período/filtro (
                  {formatUSD(filteredPaymentSummary.baseTotalUSD)}):{' '}
                  <strong>{filteredPaymentSummary.pctOfBaseSales.toFixed(1)}%</strong>
                </span>
                {filteredPaymentSummary.hasScopeDiff && (
                  <span>
                    Sobre total histórico ({formatUSD(filteredPaymentSummary.globalTotalUSD)}):{' '}
                    <strong>{filteredPaymentSummary.pctOfGlobalSales.toFixed(1)}%</strong>
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sales List Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-700" />
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-900">
              Listado de Ventas Registradas ({filteredSales.length})
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 font-mono">
            Tasa BCV aplicable: Bs. {rate.toFixed(2)}
          </span>
        </div>

        {filteredSales.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <p className="font-bold text-sm text-slate-700">No se encontraron ventas con estos filtros</p>
              <p className="text-xs text-slate-400 mt-0.5">
                {hasActiveFilters
                  ? 'Prueba con otro criterio o limpia los filtros activos.'
                  : 'Comienza registrando una venta en el Punto de Venta.'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span>Limpiar filtros</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setCurrentView('admin_pos')}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Ir al Punto de Venta</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100/70 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-4">Factura & Fecha</th>
                  <th className="py-3 px-4">Cliente (WhatsApp / CI)</th>
                  <th className="py-3 px-4">Condición & Pago</th>
                  <th className="py-3 px-4">Repuestos / Servicios</th>
                  <th className="py-3 px-4 text-right">Monto Total</th>
                  <th className="py-3 px-4 text-center">Estado de Cobro</th>
                  <th className="py-3 px-4 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSales.map((sale) => {
                  const saleType = sale.paymentType || 'CONTADO';
                  const isApartado = saleType === 'APARTADO';
                  const isMixtoWithCredit = saleType === 'MIXTO' && isSaleWithCredit(sale);
                  const isDeferred = isSaleWithCredit(sale);
                  const isFullyPaid = isDeferred ? (sale.creditStatus === 'PAGADO' || (sale.creditPaidAmount || 0) >= sale.total) : true;
                  const pendingBalanceUSD = isDeferred ? Math.max(0, sale.total - (sale.creditPaidAmount || 0)) : 0;
                  const overdueInfo = isDeferred ? getDaysOverdueOrRemaining(sale) : null;
                  const saleRate = sale.bcvRate || rate;

                  return (
                    <tr
                      key={sale.id}
                      onClick={() => setSelectedSaleDetail(sale)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                    >
                      {/* Factura & Fecha */}
                      <td className="py-3.5 px-4 align-top">
                        <span className="font-mono font-bold text-slate-900 block group-hover:text-amber-600 transition-colors">
                          {sale.invoiceNumber}
                        </span>
                        {isUpholsterySale(sale) && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 mt-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200 text-[10px] font-bold">
                            <Scissors className="w-2.5 h-2.5 shrink-0" />
                            <span>
                              {sale.serviceEntryType === 'FORRO'
                                ? 'Tapicería · Solo Forro'
                                : 'Tapicería · Asiento'}
                            </span>
                          </span>
                        )}
                        {isMechanicWorkshopSale(sale) && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 mt-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200 text-[10px] font-bold">
                            <Wrench className="w-2.5 h-2.5 shrink-0" />
                            <span>Taller · Mecánica</span>
                          </span>
                        )}
                        <span className="text-[10px] text-slate-500 block font-mono mt-0.5">
                          {new Date(sale.createdAt).toLocaleDateString('es-VE', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })} · {new Date(sale.createdAt).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {sale.soldByUserName && (
                          <span className="text-[10px] text-slate-600 font-semibold mt-0.5 flex items-center gap-1">
                            <User className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                            <span className="truncate max-w-[130px]">{sale.soldByUserName}</span>
                          </span>
                        )}
                      </td>

                      {/* Cliente */}
                      <td className="py-3.5 px-4 align-top">
                        <span className="font-bold text-slate-900 block">{sale.customerName}</span>
                        <span className="text-[10px] text-slate-500 block font-mono">
                          📱 {sale.customerPhone}
                        </span>
                        {sale.customerDocument && (
                          <span className="text-[10px] text-slate-400 block font-mono">
                            CI: {sale.customerDocument}
                          </span>
                        )}
                      </td>

                      {/* Condición & Pago */}
                      <td className="py-3.5 px-4 align-top space-y-1.5">
                        {saleType === 'CONTADO' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <Banknote className="w-3 h-3 text-emerald-600" />
                            <span>Contado</span>
                          </span>
                        )}
                        {saleType === 'CREDITO' && (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              <Clock className="w-3 h-3 text-amber-600" />
                              <span>A Crédito ({sale.creditDays || 15} d)</span>
                            </span>
                            {overdueInfo && (
                              <span
                                className={`text-[10px] font-semibold block ${
                                  overdueInfo.isOverdue ? 'text-rose-600 font-bold' : 'text-amber-700'
                                }`}
                              >
                                {overdueInfo.text}
                              </span>
                            )}
                          </div>
                        )}
                        {saleType === 'APARTADO' && (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-100 text-indigo-900 border border-indigo-300">
                              <BookmarkCheck className="w-3 h-3 text-indigo-600" />
                              <span>Apartado ({sale.creditDays || 15} d)</span>
                            </span>
                            {overdueInfo && (
                              <span
                                className={`text-[10px] font-semibold block ${
                                  overdueInfo.isOverdue ? 'text-rose-600 font-bold' : 'text-indigo-700'
                                }`}
                              >
                                {overdueInfo.text}
                              </span>
                            )}
                          </div>
                        )}
                        {saleType === 'MERCADOLIBRE' && (() => {
                          const mlMeta = getMercadoLibreDeliveryStatusMeta(sale);
                          const isMissingGuideOrMode =
                            !sale.mercadolibreDeliveryType ||
                            (sale.mercadolibreDeliveryType === 'ENVIO' &&
                              !(sale.mercadolibreTrackingNumber || '').trim());
                          return (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-yellow-200 text-yellow-950 border border-yellow-300">
                                <Package className="w-3 h-3 text-yellow-800" />
                                <span>MercadoLibre</span>
                              </span>
                              {(sale.mercadolibreDeliveryType ||
                                sale.mercadolibreShippingCourier ||
                                sale.mercadolibreTrackingNumber) && (
                                <span className="block text-[10px] font-semibold text-slate-600 leading-tight">
                                  {sale.mercadolibreDeliveryType === 'RETIRO_TIENDA'
                                    ? 'Retiro en tienda'
                                    : `${sale.mercadolibreShippingCourier || 'Envío'}${
                                        sale.mercadolibreTrackingNumber
                                          ? ` · Guía: ${sale.mercadolibreTrackingNumber}`
                                          : ' · Sin guía'
                                      }`}
                                </span>
                              )}
                              {!sale.isVoided && (
                                <div className="flex flex-wrap items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={(e) => handleQuickToggleMlDeliveryStatus(sale, e)}
                                    title="Clic para cambiar entre En espera de agencia y Entregado"
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold border transition-colors cursor-pointer ${
                                      mlMeta.isDelivered
                                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300 hover:bg-emerald-200'
                                        : 'bg-amber-100 text-amber-950 border-amber-300 hover:bg-amber-200'
                                    }`}
                                  >
                                    {mlMeta.isDelivered ? (
                                      <CheckCircle2 className="w-2.5 h-2.5 shrink-0 text-emerald-700" />
                                    ) : (
                                      <Clock className="w-2.5 h-2.5 shrink-0 text-amber-700" />
                                    )}
                                    <span>{mlMeta.shortLabel}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setMlLogisticsModalSale(sale);
                                    }}
                                    title="Colocar o editar agencia (Zoom/MRW/Tealca/Domesa), guía y estado de entrega"
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold border transition-colors cursor-pointer ${
                                      isMissingGuideOrMode
                                        ? 'bg-slate-900 text-amber-300 border-slate-900 hover:bg-slate-800'
                                        : 'bg-white text-slate-700 border-slate-300 hover:bg-yellow-50 hover:border-yellow-400'
                                    }`}
                                  >
                                    <Truck className="w-2.5 h-2.5 shrink-0" />
                                    <span>{isMissingGuideOrMode ? '+ Guía / Envío' : 'Editar envío'}</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        {saleType === 'MIXTO' && (
                          <div className="space-y-1">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                isMixtoWithCredit
                                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                                  : 'bg-teal-100 text-teal-900 border-teal-300'
                              }`}
                            >
                              <Layers
                                className={`w-3 h-3 ${isMixtoWithCredit ? 'text-amber-700' : 'text-teal-700'}`}
                              />
                              <span>
                                {isMixtoWithCredit
                                  ? `Mixto (Contado + Crédito)`
                                  : `Pago Mixto (${sale.paymentSplits?.length || 2})`}
                              </span>
                            </span>
                            {isMixtoWithCredit && overdueInfo && !isFullyPaid && (
                              <span
                                className={`text-[10px] font-semibold block ${
                                  overdueInfo.isOverdue ? 'text-rose-600 font-bold' : 'text-amber-700'
                                }`}
                              >
                                {overdueInfo.text}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Método de pago y cuenta destino */}
                        {saleType === 'MIXTO' && sale.paymentSplits && sale.paymentSplits.length > 0 ? (
                          <div className="space-y-0.5 text-[10px] leading-tight">
                            {sale.paymentSplits.map((sp, idx) => {
                              const isCreditLeg = sp.splitType === 'CREDITO';
                              return (
                                <div key={sp.id || idx} className="text-slate-700">
                                  <span
                                    className={`font-semibold ${
                                      isCreditLeg ? 'text-amber-800' : 'text-slate-700'
                                    }`}
                                  >
                                    {isCreditLeg ? 'A Crédito' : sp.paymentMethod}
                                  </span>
                                  <span
                                    className={`font-mono font-bold ml-1 ${
                                      isCreditLeg ? 'text-amber-800' : 'text-teal-800'
                                    }`}
                                  >
                                    ({formatUSD(sp.amountUSD)})
                                  </span>
                                  {(isCreditLeg || sp.treasuryAccountName) && (
                                    <span className="text-slate-400 block pl-1">
                                      → {isCreditLeg ? 'Cuenta por Cobrar' : sp.treasuryAccountName}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="text-[10px] leading-tight">
                            <span className="font-semibold text-slate-700 block">
                              {sale.paymentMethod || 'Sin método'}
                            </span>
                            {(sale.treasuryAccountName ||
                              (sale.paymentMethod === 'Pago Móvil' && sale.pagoMovilAccount) ||
                              sale.paymentMethod === 'Efectivo Bs' ||
                              sale.paymentMethod === 'Punto de Venta (Bs)') && (
                              <span className="text-slate-500 block">
                                →{' '}
                                {sale.treasuryAccountName ||
                                  (sale.paymentMethod === 'Pago Móvil'
                                    ? sale.pagoMovilAccount === 'PROVINCIAL'
                                      ? 'Provincial (Bs)'
                                      : sale.pagoMovilAccount === 'BANESCO_SMCC'
                                        ? 'SMCC Banesco (4333)'
                                        : 'Banesco Personal (Bs)'
                                    : sale.paymentMethod === 'Efectivo Bs'
                                      ? 'Caja Efectivo Bs'
                                      : 'SMCC Banesco (4333)')}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Repuestos / Servicios */}
                      <td className="py-3.5 px-4 align-top max-w-[240px]">
                        <div className="space-y-0.5">
                          {sale.items.slice(0, 2).map((item, idx) => (
                            <div key={idx} className="text-[11px] truncate text-slate-700 flex items-center gap-1">
                              <span className="font-mono font-bold text-slate-500">{item.quantity}x</span>
                              <span className="truncate">{item.name}</span>
                            </div>
                          ))}
                          {sale.items.length > 2 && (
                            <span className="text-[10px] text-amber-700 font-bold block">
                              +{sale.items.length - 2} ítem(s) más...
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Monto Total */}
                      <td className="py-3.5 px-4 align-top text-right font-mono">
                        <span className="font-bold text-slate-900 block text-sm tabular-nums">
                          {formatUSD(sale.total)}
                        </span>
                        <span className="text-[10px] text-emerald-700 font-semibold block tabular-nums">
                          {formatBs(sale.total * saleRate)}
                        </span>
                      </td>

                      {/* Estado de Cobro */}
                      <td className="py-3.5 px-4 align-top text-center">
                        {sale.isVoided || sale.creditStatus === 'ANULADO' ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                              <Ban className="w-3 h-3 text-rose-700" />
                              <span>ANULADA</span>
                            </span>
                            {sale.stockRestoredOnVoid ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <Package className="w-2.5 h-2.5" />
                                <span>Stock repuesto</span>
                              </span>
                            ) : (sale.items || []).some((it) => !it.isService) ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                <span>Stock sin reponer</span>
                              </span>
                            ) : null}
                            {sale.voidReason && (
                              <span className="text-[10px] text-slate-400 block truncate max-w-[120px]" title={sale.voidReason}>
                                {sale.voidReason}
                              </span>
                            )}
                          </div>
                        ) : isDeferred ? (
                          isFullyPaid ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>{isApartado ? 'Apartado Retirado' : 'Cobrado 100%'}</span>
                            </span>
                          ) : (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                <AlertCircle className="w-3 h-3 text-rose-600" />
                                <span>Resta {formatUSD(pendingBalanceUSD)}</span>
                              </span>
                              {(sale.creditPaidAmount || 0) > 0 && (
                                <span className="text-[10px] text-slate-400 block font-mono">
                                  Abonado: {formatUSD(sale.creditPaidAmount || 0)}
                                </span>
                              )}
                            </div>
                          )
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Pagado</span>
                          </span>
                        )}
                      </td>

                      {/* Acciones */}
                      <td className="py-3.5 px-4 align-top text-center" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1">
                          {/* PDF */}
                          <button
                            type="button"
                            onClick={() => handleDownloadSalePDF(sale)}
                            disabled={downloadingPdfId === sale.id}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-50 rounded-lg cursor-pointer transition-colors"
                            title={downloadingPdfId === sale.id ? 'Generando PDF...' : 'Descargar PDF de la factura'}
                          >
                            {downloadingPdfId === sale.id ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {/* WhatsApp */}
                          <button
                            type="button"
                            onClick={(e) => handleSendInvoice(sale, e)}
                            className="p-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg cursor-pointer transition-colors"
                            title="Enviar Factura a WhatsApp"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>

                          {/* Si es crédito o apartado pendiente no anulado: Registrar Abono & Notificar Cobro */}
                          {isDeferred && !isFullyPaid && !sale.isVoided && sale.creditStatus !== 'ANULADO' && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => handleOpenPaymentModal(sale, e)}
                                className="p-1.5 text-amber-700 hover:text-amber-900 hover:bg-amber-100 rounded-lg cursor-pointer transition-colors font-bold text-[10px] flex items-center gap-0.5"
                                title="Registrar abono o pago"
                              >
                                <DollarSign className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={(e) => handleSendReminder(sale, e)}
                                className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                                title="Enviar recordatorio de cobro por WhatsApp"
                              >
                                🔔
                              </button>
                            </>
                          )}

                          {/* Anular, Reponer Stock o Reactivar */}
                          {sale.isVoided || sale.creditStatus === 'ANULADO' ? (
                            <>
                              {!sale.stockRestoredOnVoid &&
                                (sale.items || []).some((it) => !it.isService) && (
                                  <button
                                    type="button"
                                    disabled={restoringStockSaleId === sale.id}
                                    onClick={(e) => handleRestoreVoidedStock(sale, e)}
                                    className="px-2 py-1 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg cursor-pointer transition-colors font-bold text-[10px] flex items-center gap-1 disabled:opacity-50"
                                    title="Devolver los repuestos de esta venta anulada al inventario físico"
                                  >
                                    <PackagePlus className="w-3.5 h-3.5" />
                                    <span className="hidden xl:inline">
                                      {restoringStockSaleId === sale.id ? '...' : 'Reponer'}
                                    </span>
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={(e) => handleReactivateSale(sale, e)}
                                className="p-1.5 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded-lg cursor-pointer transition-colors"
                                title="Reactivar factura anulada"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => handleVoidSale(sale, e)}
                              className="p-1.5 text-amber-700 hover:text-amber-900 hover:bg-amber-50 rounded-lg cursor-pointer transition-colors"
                              title="Anular factura y devolver repuestos al inventario"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Envío / Guía / Seguimiento MercadoLibre (1 clic) */}
                          {saleType === 'MERCADOLIBRE' && !sale.isVoided && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMlLogisticsModalSale(sale);
                              }}
                              className="p-1.5 text-yellow-800 bg-yellow-100 hover:bg-yellow-200 border border-yellow-300 rounded-lg cursor-pointer transition-colors"
                              title="Editar envío, agencia (Zoom/MRW/Tealca/Domesa), guía y seguimiento MercadoLibre"
                            >
                              <Truck className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Editar Tipo de Pago / Cuenta / Cliente */}
                          <button
                            type="button"
                            onClick={(e) => handleOpenEditSaleModal(sale, e)}
                            className="p-1.5 text-slate-600 hover:text-amber-700 hover:bg-amber-50 rounded-lg cursor-pointer transition-colors"
                            title="Editar tipo de venta, envío, cuenta destino y datos de la factura"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Detalle Completo de Factura */}
      {selectedSaleDetail && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Detalle de Factura {selectedSaleDetail.invoiceNumber}</h3>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {new Date(selectedSaleDetail.createdAt).toLocaleString('es-VE')}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingCreditPaymentId(null);
                  setEditCpError(null);
                  setSelectedSaleDetail(null);
                }}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
              {/* Cliente y Condición */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[10px] text-slate-400 font-semibold block uppercase">Cliente</span>
                  <span className="font-bold text-slate-900 block">{selectedSaleDetail.customerName}</span>
                  <span className="text-slate-600 font-mono block">📱 {selectedSaleDetail.customerPhone}</span>
                  {selectedSaleDetail.customerDocument && (
                    <span className="text-slate-500 font-mono block">CI: {selectedSaleDetail.customerDocument}</span>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-400 font-semibold block uppercase">Condición de Venta</span>
                    {!selectedSaleDetail.isVoided && selectedSaleDetail.paymentType !== 'MERCADOLIBRE' && (
                      <button
                        type="button"
                        onClick={() => handleOpenEditSaleModal(selectedSaleDetail)}
                        className="text-[10px] font-bold text-amber-700 hover:text-amber-900 underline cursor-pointer"
                      >
                        Cambiar
                      </button>
                    )}
                  </div>
                  <span className="font-bold text-slate-900 block">
                    {selectedSaleDetail.paymentType === 'APARTADO'
                      ? `Sistema de Apartado (${selectedSaleDetail.creditDays || 15} días)`
                      : selectedSaleDetail.paymentType === 'CREDITO'
                      ? `A Crédito (${selectedSaleDetail.creditDays || 15} días)`
                      : selectedSaleDetail.paymentType === 'MERCADOLIBRE'
                      ? 'MercadoLibre'
                      : selectedSaleDetail.paymentType === 'MIXTO'
                      ? isSaleWithCredit(selectedSaleDetail)
                        ? `Pago Mixto (Contado + Crédito ${selectedSaleDetail.creditDays || 15}d)`
                        : 'Pago Mixto'
                      : 'De Contado'}
                  </span>
                  {isSaleWithCredit(selectedSaleDetail) && (
                    <span className="text-amber-800 font-mono block">
                      {selectedSaleDetail.paymentType === 'APARTADO' ? 'Límite retiro:' : 'Vence:'}{' '}
                      {selectedSaleDetail.creditDueDate || 'Sin definir'}
                    </span>
                  )}
                  <span className="text-slate-500 block">
                    {selectedSaleDetail.paymentType === 'MIXTO' &&
                    selectedSaleDetail.paymentSplits &&
                    selectedSaleDetail.paymentSplits.length > 0
                      ? `${selectedSaleDetail.paymentSplits.length} partes combinadas`
                      : `Método: ${selectedSaleDetail.paymentMethod}${
                          selectedSaleDetail.treasuryAccountName
                            ? ` · ${selectedSaleDetail.treasuryAccountName}`
                            : ''
                        }`}
                  </span>
                  {selectedSaleDetail.soldByUserName && (
                    <span className="text-slate-700 font-semibold block mt-1">
                      Atendido por: {selectedSaleDetail.soldByUserName}
                    </span>
                  )}
                </div>
              </div>

              {/* Control y Seguimiento de Envío / Entrega MercadoLibre */}
              {selectedSaleDetail.paymentType === 'MERCADOLIBRE' && !selectedSaleDetail.isVoided && (
                <MercadoLibreDeliveryManager
                  sale={selectedSaleDetail}
                  onUpdate={(updates) => {
                    const updated = updateSale(selectedSaleDetail.id, updates);
                    if (updated) {
                      setSelectedSaleDetail(updated);
                      const nextMeta = getMercadoLibreDeliveryStatusMeta(updated);
                      showToast(`Seguimiento #${updated.invoiceNumber}: ${nextMeta.headline}`);
                    }
                    return updated;
                  }}
                  onNotifyWhatsApp={(updatedSale) => handleNotifyMlDeliveryWhatsApp(updatedSale)}
                />
              )}

              {/* Desglose de Pago Mixto en modal de detalle */}
              {selectedSaleDetail.paymentType === 'MIXTO' &&
                selectedSaleDetail.paymentSplits &&
                selectedSaleDetail.paymentSplits.length > 0 && (
                  <div className="p-3 bg-teal-50/90 border border-teal-200 rounded-xl space-y-2">
                    <span className="font-bold text-teal-950 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-teal-700" />
                      Desglose de Pago Mixto ({selectedSaleDetail.paymentSplits.length} partes)
                    </span>
                    <div className="space-y-1.5">
                      {selectedSaleDetail.paymentSplits.map((sp, idx) => {
                        const isCreditLeg = sp.splitType === 'CREDITO';
                        const isBsMethod =
                          !isCreditLeg &&
                          (sp.paymentMethod === 'Pago Móvil' ||
                            sp.paymentMethod === 'Efectivo Bs' ||
                            sp.paymentMethod === 'Punto de Venta (Bs)' ||
                            sp.paymentMethod === 'Transferencia Bancaria Bs');
                        const exactBs = sp.amountBs || sp.amountUSD * (selectedSaleDetail.bcvRate || rate);
                        return (
                          <div
                            key={sp.id || idx}
                            className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${
                              isCreditLeg
                                ? 'bg-amber-50 border-amber-300'
                                : 'bg-white border-teal-200/80'
                            }`}
                          >
                            <div>
                              <span
                                className={`font-bold block ${
                                  isCreditLeg ? 'text-amber-950' : 'text-slate-900'
                                }`}
                              >
                                {idx + 1}. {isCreditLeg ? 'A Crédito' : `De Contado · ${sp.paymentMethod}`}
                              </span>
                              <span className="text-[10px] text-slate-500 block">
                                {isCreditLeg
                                  ? 'Destino: Cuenta por Cobrar (Crédito)'
                                  : `Cuenta Tesorería: ${sp.treasuryAccountName || 'Automática'}`}
                                {sp.reference ? ` · Ref: ${sp.reference}` : ''}
                              </span>
                            </div>
                            <div className="text-right font-mono shrink-0">
                              <span
                                className={`font-bold block ${
                                  isCreditLeg ? 'text-amber-900' : isBsMethod ? 'text-sky-900' : 'text-teal-900'
                                }`}
                              >
                                {isBsMethod ? formatBs(exactBs) : formatUSD(sp.amountUSD)}
                              </span>
                              <span className="text-[10px] text-slate-500 block">
                                {isBsMethod
                                  ? `Equiv. ${formatUSD(sp.amountUSD)} BCV`
                                  : formatBs(exactBs)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* Ítems comprados */}
              <div>
                <span className="font-bold text-slate-900 text-xs block mb-2 uppercase tracking-wider">
                  Repuestos & Servicios ({selectedSaleDetail.items.length})
                </span>
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                  {selectedSaleDetail.items.map((item, idx) => (
                    <div key={idx} className="p-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-slate-900 block">{item.name}</span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {item.quantity} x {formatUSD(item.unitPrice)}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-slate-900">
                        {formatUSD(item.total)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Costo Interno del Forro (Corte y Costura) */}
              {selectedSaleDetail.coverFabricationLabor && (
                <SeatCoverLaborSummaryBadge
                  labor={selectedSaleDetail.coverFabricationLabor}
                  bcvRate={selectedSaleDetail.bcvRate || rate}
                  coverSalePriceUSD={
                    selectedSaleDetail.coverFabricationLabor.coverSalePriceUSD ||
                    selectedSaleDetail.total
                  }
                />
              )}

              {/* Totales */}
              <div className="bg-slate-950 text-white p-4 rounded-xl space-y-1.5 font-mono">
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Subtotal:</span>
                  <span>{formatUSD(selectedSaleDetail.subtotal)}</span>
                </div>
                {selectedSaleDetail.discount > 0 && (
                  <div className="flex justify-between text-xs text-emerald-400">
                    <span>Descuento:</span>
                    <span>-{formatUSD(selectedSaleDetail.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold pt-1 border-t border-slate-800 text-amber-400">
                  <span>TOTAL FACTURA ($):</span>
                  <span>{formatUSD(selectedSaleDetail.total)}</span>
                </div>
                <div className="flex justify-between text-xs text-emerald-400">
                  <span>Total en Bolívares (Tasa BCV):</span>
                  <span>{formatBs(selectedSaleDetail.total * (selectedSaleDetail.bcvRate || rate))}</span>
                </div>

                {isSaleWithCredit(selectedSaleDetail) && (
                  <div className="pt-2 border-t border-slate-800 space-y-1 text-xs">
                    {(selectedSaleDetail.creditPaidAmount || 0) > 0 && (
                      <div className="flex justify-between text-emerald-300">
                        <span>Abonado acumulado:</span>
                        <div className="text-right">
                          <span className="font-bold block">
                            {formatUSD(selectedSaleDetail.creditPaidAmount || 0)}
                          </span>
                          <span className="text-[10px] text-emerald-200/80 block">
                            {formatBs(
                              selectedSaleDetail.creditPayments && selectedSaleDetail.creditPayments.length > 0
                                ? (selectedSaleDetail.creditPaidAmount || 0) * rate
                                : selectedSaleDetail.creditPaidAmountBs ||
                                  (selectedSaleDetail.creditPaidAmount || 0) * (selectedSaleDetail.bcvRate || rate)
                            )}
                          </span>
                        </div>
                      </div>
                    )}
                    <div className="flex justify-between text-amber-300">
                      <span>
                        {selectedSaleDetail.paymentType === 'APARTADO'
                          ? 'Saldo Restante para Retirar:'
                          : 'Saldo Pendiente de Cobro:'}
                      </span>
                      <div className="text-right">
                        <span className="font-bold block">
                          {formatUSD(Math.max(0, selectedSaleDetail.total - (selectedSaleDetail.creditPaidAmount || 0)))}
                        </span>
                        <span className="text-[10px] text-amber-200/80 block">
                          {formatBs(
                            Math.max(0, selectedSaleDetail.total - (selectedSaleDetail.creditPaidAmount || 0)) * rate
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Historial de Abonos Realizados (si aplica) */}
              {selectedSaleDetail.creditPayments && selectedSaleDetail.creditPayments.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Historial de Abonos ({selectedSaleDetail.creditPayments.length})
                  </h4>
                  <div className="space-y-1.5 bg-emerald-50/70 p-3 rounded-xl border border-emerald-200">
                    {selectedSaleDetail.creditPayments.map((p) => {
                      const pBs = p.amountBs || p.amountUSD * (p.bcvRate || selectedSaleDetail.bcvRate || rate);
                      const isBsPaid =
                        p.currencyMode === 'BS' ||
                        (!p.currencyMode &&
                          (p.paymentMethod === 'Pago Móvil' ||
                            p.paymentMethod === 'Efectivo Bs' ||
                            p.paymentMethod === 'Punto de Venta (Bs)' ||
                            p.paymentMethod === 'Transferencia Bancaria Bs'));
                      const isEditingThis = editingCreditPaymentId === p.id;
                      const previewRate = parseFloat(editCpRate) > 0 ? parseFloat(editCpRate) : p.bcvRate || rate;
                      const previewAmt = parseFloat(editCpAmount) || 0;
                      const previewOther =
                        editCpCurrencyMode === 'BS'
                          ? formatUSD(previewRate > 0 ? previewAmt / previewRate : 0)
                          : formatBs(previewAmt * previewRate);

                      return (
                        <div
                          key={p.id}
                          className="border-b border-emerald-200/70 pb-2 last:border-b-0 last:pb-0 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-700">
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-900 block truncate">
                                {new Date(p.date).toLocaleDateString('es-VE')} · {p.paymentMethod}
                                {p.treasuryAccountName ? ` · ${p.treasuryAccountName}` : ''}
                              </span>
                              {(p.reference || p.notes) && (
                                <span className="text-[10px] text-slate-500 block truncate">
                                  {p.reference ? `Ref: ${p.reference}` : ''}
                                  {p.reference && p.notes ? ' · ' : ''}
                                  {p.notes || ''}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="text-right font-mono">
                                <span className="font-bold text-emerald-800 block">
                                  {isBsPaid ? `+${formatBs(pBs)}` : `+${formatUSD(p.amountUSD)}`}
                                </span>
                                <span className="text-[10px] text-slate-500 block">
                                  {isBsPaid ? `Equiv. ${formatUSD(p.amountUSD)}` : formatBs(pBs)}
                                </span>
                              </div>
                              {!selectedSaleDetail.isVoided && selectedSaleDetail.creditStatus !== 'ANULADO' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    isEditingThis
                                      ? handleCancelEditCreditPayment()
                                      : handleStartEditCreditPayment(selectedSaleDetail, p)
                                  }
                                  className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                                    isEditingThis
                                      ? 'bg-slate-900 text-white border-slate-900'
                                      : 'bg-white text-slate-600 border-emerald-200 hover:text-amber-800 hover:border-amber-300 hover:bg-amber-50'
                                  }`}
                                  title={isEditingThis ? 'Cerrar edición' : 'Editar este abono'}
                                >
                                  {isEditingThis ? <X className="w-3.5 h-3.5" /> : <Edit2 className="w-3.5 h-3.5" />}
                                </button>
                              )}
                            </div>
                          </div>

                          {isEditingThis && (
                            <div className="p-3 rounded-xl bg-white border border-amber-300 shadow-xs space-y-2.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900 text-[11px] uppercase tracking-wider">
                                  Editar Abono
                                </span>
                                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (editCpCurrencyMode !== 'USD') {
                                        const curBs = parseFloat(editCpAmount) || 0;
                                        const rVal = parseFloat(editCpRate) > 0 ? parseFloat(editCpRate) : rate;
                                        setEditCpCurrencyMode('USD');
                                        setEditCpAmount((rVal > 0 ? curBs / rVal : 0).toFixed(2));
                                      }
                                    }}
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                                      editCpCurrencyMode === 'USD'
                                        ? 'bg-emerald-600 text-white'
                                        : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                  >
                                    USD ($)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (editCpCurrencyMode !== 'BS') {
                                        const curUsd = parseFloat(editCpAmount) || 0;
                                        const rVal = parseFloat(editCpRate) > 0 ? parseFloat(editCpRate) : rate;
                                        setEditCpCurrencyMode('BS');
                                        setEditCpAmount((curUsd * rVal).toFixed(2));
                                      }
                                    }}
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                                      editCpCurrencyMode === 'BS'
                                        ? 'bg-blue-600 text-white'
                                        : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                  >
                                    Bolívares (Bs.)
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                    Monto ({editCpCurrencyMode === 'BS' ? 'Bs.' : 'USD'}) *
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={editCpAmount}
                                    onChange={(e) => setEditCpAmount(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono font-bold text-slate-900 bg-white"
                                  />
                                  <span className="text-[10px] text-slate-500 font-mono">
                                    Equiv. {previewOther}
                                  </span>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                    Tasa BCV
                                  </label>
                                  <input
                                    type="number"
                                    min={0.01}
                                    step="any"
                                    value={editCpRate}
                                    onChange={(e) => setEditCpRate(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-slate-900 bg-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                    Fecha *
                                  </label>
                                  <input
                                    type="date"
                                    value={editCpDate}
                                    onChange={(e) => setEditCpDate(e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 bg-white"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                    Método de Pago
                                  </label>
                                  <select
                                    value={editCpMethod}
                                    onChange={(e) => {
                                      const nextMethod = e.target.value as PaymentMethod;
                                      setEditCpMethod(nextMethod);
                                      setEditCpTreasuryAccountId(
                                        findMatchingTreasuryAccountId(nextMethod, editCpPagoMovilAccount)
                                      );
                                    }}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 bg-white"
                                  >
                                    <option value="Pago Móvil">Pago Móvil</option>
                                    <option value="Efectivo Bs">Efectivo Bs</option>
                                    <option value="Punto de Venta (Bs)">Punto de Venta (Bs)</option>
                                    <option value="Transferencia Bancaria Bs">Transferencia Bancaria Bs</option>
                                    <option value="Dólares Efectivo (USD)">Dólares Efectivo (USD)</option>
                                    <option value="Binance Pay (USDT)">Binance Pay (USDT)</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                    Cuenta Destino (Tesorería)
                                  </label>
                                  <select
                                    value={editCpTreasuryAccountId}
                                    onChange={(e) => {
                                      const accId = e.target.value;
                                      setEditCpTreasuryAccountId(accId);
                                      const acc = treasuryAccounts.find((a) => a.id === accId);
                                      if (editCpMethod === 'Pago Móvil' && acc) {
                                        if (/provincial/i.test(acc.name)) {
                                          setEditCpPagoMovilAccount('PROVINCIAL');
                                        } else if (/smcc|4333/i.test(`${acc.name} ${acc.accountNumber || ''}`)) {
                                          setEditCpPagoMovilAccount('BANESCO_SMCC');
                                        } else {
                                          setEditCpPagoMovilAccount('BANESCO_PERSONAL');
                                        }
                                      }
                                    }}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 bg-white"
                                  >
                                    <option value="">Automática según método</option>
                                    {treasuryAccounts
                                      .filter((a) => !a.isPersonalAccount)
                                      .map((acc) => (
                                        <option key={acc.id} value={acc.id}>
                                          {acc.name} ({acc.currency})
                                        </option>
                                      ))}
                                  </select>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                    Referencia
                                  </label>
                                  <input
                                    type="text"
                                    value={editCpReference}
                                    onChange={(e) => setEditCpReference(e.target.value)}
                                    placeholder="Nro. de referencia"
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 bg-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                    Nota
                                  </label>
                                  <input
                                    type="text"
                                    value={editCpNotes}
                                    onChange={(e) => setEditCpNotes(e.target.value)}
                                    placeholder="Observación opcional"
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 bg-white"
                                  />
                                </div>
                              </div>

                              {editCpError && (
                                <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                                  {editCpError}
                                </p>
                              )}

                              <div className="flex items-center justify-end gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={handleCancelEditCreditPayment}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-100 cursor-pointer"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditCreditPayment(selectedSaleDetail, p)}
                                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer shadow-xs"
                                >
                                  Guardar Cambios
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Botones de acción modal */}
              <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-200 flex-wrap">
                <div className="flex items-center gap-2">
                  {selectedSaleDetail.isVoided || selectedSaleDetail.creditStatus === 'ANULADO' ? (
                    <>
                      {!selectedSaleDetail.stockRestoredOnVoid &&
                        (selectedSaleDetail.items || []).some((it) => !it.isService) && (
                          <button
                            type="button"
                            disabled={restoringStockSaleId === selectedSaleDetail.id}
                            onClick={() => handleRestoreVoidedStock(selectedSaleDetail)}
                            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-60"
                          >
                            <PackagePlus className="w-4 h-4" />
                            <span>
                              {restoringStockSaleId === selectedSaleDetail.id
                                ? 'Reponiendo...'
                                : 'Reponer Stock al Inventario'}
                            </span>
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => handleReactivateSale(selectedSaleDetail)}
                        className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Reactivar</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleVoidSale(selectedSaleDetail)}
                      className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                    >
                      <Ban className="w-4 h-4" />
                      <span>Anular Factura</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {isSaleWithCredit(selectedSaleDetail) &&
                    !selectedSaleDetail.isVoided &&
                    selectedSaleDetail.creditStatus !== 'PAGADO' &&
                    selectedSaleDetail.creditStatus !== 'ANULADO' &&
                    Math.max(0, selectedSaleDetail.total - (selectedSaleDetail.creditPaidAmount || 0)) > 0.01 && (
                      <button
                        type="button"
                        onClick={() => handleOpenPaymentModal(selectedSaleDetail)}
                        className={`px-3.5 py-2 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer ${
                          selectedSaleDetail.paymentType === 'APARTADO'
                            ? 'bg-indigo-600 hover:bg-indigo-700'
                            : 'bg-amber-600 hover:bg-amber-700'
                        }`}
                      >
                        <DollarSign className="w-4 h-4" />
                        <span>Registrar Abono (Bs / $)</span>
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => handleOpenEditSaleModal(selectedSaleDetail)}
                    className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" />
                    <span>Editar Repuestos / Pago</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSalePDF(selectedSaleDetail)}
                    disabled={downloadingPdfId === selectedSaleDetail.id}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-800 font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    {downloadingPdfId === selectedSaleDetail.id ? (
                      <RefreshCw className="w-4 h-4 animate-spin text-amber-600" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    <span>{downloadingPdfId === selectedSaleDetail.id ? 'Generando PDF...' : 'Descargar PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendInvoice(selectedSaleDetail)}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Enviar por WhatsApp</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Registrar Abono a Crédito / Apartado (Bolívares o Divisas) */}
      {paymentModalSale && (
        <RecordCreditPaymentModal
          sale={paymentModalSale}
          onClose={() => setPaymentModalSale(null)}
          onSuccess={(result, sendWhatsApp) => {
            const p = result.paymentRecord;
            const summary =
              p.currencyMode === 'BS'
                ? `${formatBs(p.amountBs)} (Equiv. ${formatUSD(p.amountUSD)})`
                : `${formatUSD(p.amountUSD)} (${formatBs(p.amountBs)})`;
            showToast(`¡Abono de ${summary} registrado con éxito!`);
            if (selectedSaleDetail && selectedSaleDetail.id === result.updatedSale.id) {
              setSelectedSaleDetail(result.updatedSale);
            }
            if (sendWhatsApp) {
              const { message, url } = buildCreditPaymentReceiptWhatsAppMessage(
                result.updatedSale,
                result.paymentRecord,
                settings,
                result.totalCustomerDebtAfterUSD
              );
              setWhatsappModalData({
                title: `Comprobante de Abono - Factura ${result.updatedSale.invoiceNumber}`,
                message,
                url,
                phone: result.updatedSale.customerPhone,
                recipientName: result.updatedSale.customerName,
                sale: result.updatedSale,
              });
            }
          }}
        />
      )}

      {/* Modal: EDITAR Repuestos (con ajuste automático de inventario), Pago, Tesorería y Cliente */}
      {editSaleModal && (() => {
        const parsedEditSaleRate = parseFloat(editSaleRateInput);
        const editSaleRate =
          (editSaleRateTouched || editSaleDateTouched) &&
          Number.isFinite(parsedEditSaleRate) &&
          parsedEditSaleRate > 0
            ? Math.round(parsedEditSaleRate * 100) / 100
            : editSaleModal.bcvRate || rate;
        const effectiveEditTotal = editItemsTouched ? liveEditTotal : editSaleModal.total;
        const editTotalDiff = Math.round((effectiveEditTotal - editSaleModal.total) * 100) / 100;
        const isEditVoided = Boolean(editSaleModal.isVoided || editSaleModal.creditStatus === 'ANULADO');
        const computedBcvEditTotalBs = Math.round(effectiveEditTotal * editSaleRate * 100) / 100;
        const parsedSinglePaidBs = parseFloat(editPaidAmountBs);
        const effectiveDisplayTotalBs = editIsMixto
          ? Math.round(
              editSplits.reduce(
                (sum, sp) =>
                  sum +
                  (parseFloat(sp.amountBs) > 0
                    ? parseFloat(sp.amountBs)
                    : (parseFloat(sp.amountUSD) || 0) * editSaleRate),
                0
              ) * 100
            ) / 100
          : editPaidBsTouched && !Number.isNaN(parsedSinglePaidBs) && parsedSinglePaidBs > 0
            ? Math.round(parsedSinglePaidBs * 100) / 100
            : editItemsTouched || editSaleRateTouched || editSaleDateTouched
              ? computedBcvEditTotalBs
              : Number(editSaleModal.totalBs) > 0
                ? Math.round(Number(editSaleModal.totalBs) * 100) / 100
                : computedBcvEditTotalBs;

        return (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs z-50 flex items-center justify-center p-0 sm:p-3 overflow-y-auto">
          <div className="bg-white sm:rounded-2xl max-w-6xl w-full h-full sm:h-[94vh] sm:max-h-[94vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-slate-900 px-5 py-3.5 text-white flex items-center justify-between gap-3 shrink-0 border-b border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <Edit2 className="w-5 h-5 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-bold text-sm sm:text-base truncate">
                    Editar Repuestos, Pago y Datos de Venta
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-300 font-mono tabular-nums">
                    <span>{editSaleModal.invoiceNumber}</span>
                    <span>·</span>
                    <span className="text-amber-300 font-bold">
                      Total: {formatUSD(effectiveEditTotal)} ({formatBs(effectiveDisplayTotalBs)})
                    </span>
                    {Math.abs(editTotalDiff) > 0.005 && (
                      <span className={editTotalDiff > 0 ? 'text-emerald-400 font-bold' : 'text-rose-300 font-bold'}>
                        ({editTotalDiff > 0 ? '+' : ''}{formatUSD(editTotalDiff)} vs anterior {formatUSD(editSaleModal.total)})
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditSaleModal(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-white/80 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer text-xs font-semibold shrink-0"
              >
                <X className="w-4 h-4" />
                <span className="hidden sm:inline">Cerrar</span>
              </button>
            </div>

            <form
              onSubmit={handleSaveEditedSale}
              className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs"
            >
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 bg-slate-50/50">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* COLUMNA IZQUIERDA (7 cols): Editor de Repuestos de la Venta + Inventario Automático */}
                  <div className="lg:col-span-7 space-y-3.5">
                    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3.5 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Package className="w-4 h-4 text-amber-600 shrink-0" />
                          <span className="font-bold text-slate-900 text-xs sm:text-sm">
                            Repuestos y Artículos de esta Venta ({editItems.length})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowManualItemForm((prev) => !prev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-[11px] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{showManualItemForm ? 'Ocultar ítem manual' : 'Agregar servicio / manual'}</span>
                        </button>
                      </div>

                      {/* Buscador para agregar repuestos del inventario */}
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={editProductSearch}
                          onChange={(e) => setEditProductSearch(e.target.value)}
                          placeholder="Buscar repuesto en inventario para agregar (nombre, SKU, código o moto)..."
                          className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 text-xs"
                        />
                        {editProductSearch && (
                          <button
                            type="button"
                            onClick={() => setEditProductSearch('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {editProductSearch.trim() && (
                          <div className="mt-1.5 rounded-xl border border-amber-300 bg-white shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
                            {editSearchResults.length === 0 ? (
                              <div className="p-3 text-center text-slate-400 text-xs">
                                No se encontraron repuestos en inventario para "{editProductSearch}".
                              </div>
                            ) : (
                              editSearchResults.map((prod) => {
                                const tracksInv = productTracksInventory(prod);
                                const avail = getEditAvailableToAdd(prod);
                                const canAdd = isEditVoided || !tracksInv || avail > 0;
                                return (
                                  <button
                                    key={prod.id}
                                    type="button"
                                    disabled={!canAdd}
                                    onClick={() => handleAddInventoryProductToEditSale(prod)}
                                    className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-amber-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <p className="font-bold text-slate-900 text-xs truncate">{prod.name}</p>
                                      <p className="text-[10px] text-slate-500 font-mono truncate">
                                        SKU: {prod.sku} · {prod.category}
                                        {prod.brand ? ` · ${prod.brand}` : ''}
                                      </p>
                                    </div>
                                    <div className="text-right shrink-0 flex items-center gap-2.5">
                                      <div className="font-mono tabular-nums">
                                        <span className="font-bold text-emerald-700 block text-xs">
                                          {formatUSD(prod.salePrice)}
                                        </span>
                                        <span
                                          className={`text-[10px] font-semibold block ${
                                            !tracksInv
                                              ? 'text-indigo-700'
                                              : avail > 0
                                              ? 'text-slate-500'
                                              : 'text-rose-600'
                                          }`}
                                        >
                                          {!tracksInv
                                            ? `Bajo pedido (${prod.productionTimeLabel || DEFAULT_PRODUCTION_TIME_LABEL})`
                                            : `Disp: ${avail}`}
                                        </span>
                                      </div>
                                      <span className="px-2 py-1 rounded-md bg-amber-500 text-slate-950 font-bold text-[10px] whitespace-nowrap">
                                        + Agregar
                                      </span>
                                    </div>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>

                      {/* Formulario opcional para ítem/servicio manual (no mueve stock) */}
                      {showManualItemForm && (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                          <span className="text-[11px] font-bold text-slate-700 block">
                            Agregar ítem manual o mano de obra (no descuenta inventario)
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <input
                              type="text"
                              value={manualItemName}
                              onChange={(e) => setManualItemName(e.target.value)}
                              placeholder="Descripción del ítem o servicio"
                              className="sm:col-span-6 p-2 rounded-lg border border-slate-300 bg-white text-xs"
                            />
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={manualItemQty}
                              onChange={(e) => setManualItemQty(e.target.value)}
                              placeholder="Cant."
                              className="sm:col-span-2 p-2 rounded-lg border border-slate-300 bg-white font-mono text-xs text-center"
                            />
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={manualItemPrice}
                              onChange={(e) => setManualItemPrice(e.target.value)}
                              placeholder="Precio $"
                              className="sm:col-span-2 p-2 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                            />
                            <button
                              type="button"
                              onClick={handleAddManualItemToEditSale}
                              className="sm:col-span-2 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
                            >
                              Añadir
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Lista editable de repuestos actuales en la venta */}
                      {editItems.length === 0 ? (
                        <div className="p-6 text-center rounded-xl border border-dashed border-rose-300 bg-rose-50/60 text-rose-700 text-xs font-medium">
                          No quedan artículos en esta venta. Agrega al menos un repuesto arriba para poder guardar los cambios.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                          {editItems.map((item) => {
                            const invProd = resolveInventoryProductForItem(item);
                            const remainingToAdd = invProd ? getEditAvailableToAdd(invProd) : null;
                            const lineTotal =
                              Math.round(
                                Math.max(1, Number(item.quantity) || 1) *
                                  Math.max(0, Number(item.unitPrice) || 0) *
                                  100
                              ) / 100;

                            return (
                              <div
                                key={item._key}
                                className="p-3 bg-white hover:bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="font-bold text-slate-900 text-xs leading-snug break-words">
                                    {item.name}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500 mt-0.5">
                                    {item.sku && <span className="font-mono">SKU: {item.sku}</span>}
                                    {item.isService ? (
                                      <span className="text-indigo-700 font-semibold">
                                        Servicio / Manual (no mueve stock)
                                      </span>
                                    ) : invProd ? (
                                      <span className="text-emerald-700 font-semibold tabular-nums">
                                        Vinculado a inventario · Extra disp: {remainingToAdd}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400">No encontrado en catálogo actual</span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
                                  {/* Stepper Cantidad */}
                                  <div className="inline-flex items-center border border-slate-300 rounded-lg bg-slate-50 overflow-hidden">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateEditItemQty(item._key, (Number(item.quantity) || 1) - 1)
                                      }
                                      disabled={(Number(item.quantity) || 1) <= 1}
                                      className="px-2 py-1.5 hover:bg-slate-200 disabled:opacity-35 text-slate-700 cursor-pointer"
                                      title="Restar 1 unidad"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <input
                                      type="number"
                                      min="1"
                                      value={item.quantity}
                                      onChange={(e) =>
                                        handleUpdateEditItemQty(item._key, parseInt(e.target.value, 10) || 1)
                                      }
                                      className="w-11 py-1 text-center font-mono font-bold text-xs bg-white border-x border-slate-200 focus:outline-hidden tabular-nums"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateEditItemQty(item._key, (Number(item.quantity) || 1) + 1)
                                      }
                                      disabled={!isEditVoided && invProd !== undefined && (remainingToAdd ?? 0) <= 0}
                                      className="px-2 py-1.5 hover:bg-slate-200 disabled:opacity-35 text-slate-700 cursor-pointer"
                                      title="Sumar 1 unidad"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  </div>

                                  {/* Precio Unitario USD */}
                                  <div className="w-24">
                                    <div className="relative">
                                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-400">
                                        $
                                      </span>
                                      <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        value={item.unitPrice}
                                        onChange={(e) => handleUpdateEditItemPrice(item._key, e.target.value)}
                                        className="w-full pl-5 pr-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-semibold text-xs text-right tabular-nums"
                                        title="Precio unitario en USD"
                                      />
                                    </div>
                                  </div>

                                  {/* Subtotal línea */}
                                  <div className="w-20 text-right font-mono tabular-nums">
                                    <span className="font-bold text-slate-900 text-xs block">
                                      {formatUSD(lineTotal)}
                                    </span>
                                    <span className="text-[9px] text-slate-400 block">
                                      {formatBs(lineTotal * editSaleRate)}
                                    </span>
                                  </div>

                                  {/* Quitar ítem */}
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveEditItem(item._key)}
                                    className="p-1.5 rounded-lg text-rose-500 hover:text-white hover:bg-rose-600 border border-rose-200 hover:border-rose-600 transition-colors cursor-pointer"
                                    title="Quitar repuesto de la venta (se repondrá al inventario)"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Resumen en Vivo del Ajuste Automático de Inventario */}
                      {isEditVoided ? (
                        <div className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 text-[11px] text-slate-600">
                          Venta anulada: los cambios en la lista de artículos no modificarán el stock del inventario.
                        </div>
                      ) : editInventoryImpact.length > 0 ? (
                        <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-300 space-y-1.5">
                          <span className="text-[11px] font-bold text-amber-950 flex items-center gap-1.5">
                            <RefreshCw className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            <span>Ajuste automático de inventario al guardar:</span>
                          </span>
                          <div className="space-y-1">
                            {editInventoryImpact.map((chg) => (
                              <div
                                key={chg.productId}
                                className="flex items-center justify-between gap-2 text-[11px]"
                              >
                                <span className="text-slate-800 truncate">
                                  {chg.name}{' '}
                                  {chg.sku && <span className="font-mono text-slate-400">({chg.sku})</span>}
                                </span>
                                <span
                                  className={`font-mono font-bold shrink-0 tabular-nums ${
                                    chg.delta > 0 ? 'text-emerald-700' : 'text-rose-700'
                                  }`}
                                >
                                  {chg.delta > 0
                                    ? `+${chg.delta} se repone al inventario`
                                    : `${chg.delta} se descuenta del inventario`}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-500">
                          Al quitar repuestos o bajar cantidades se repondrán automáticamente en inventario; al agregar o subir cantidades se descontarán.
                        </div>
                      )}

                      {/* Resumen de Totales y Descuento */}
                      <div className="pt-2 border-t border-slate-200 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between text-slate-600">
                          <span>Subtotal Repuestos:</span>
                          <span className="font-mono font-semibold tabular-nums">
                            {formatUSD(liveEditSubtotal)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 text-slate-600">
                          <span>Descuento ($ USD):</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={editDiscount}
                            onChange={(e) => {
                              setEditDiscount(e.target.value);
                              setEditItemsTouched(true);
                            }}
                            className="w-24 px-2 py-1 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white font-mono text-xs text-right tabular-nums"
                          />
                        </div>
                        {liveEditShipping > 0 && (
                          <div className="flex items-center justify-between text-slate-600">
                            <span>Gastos de Envío:</span>
                            <span className="font-mono font-semibold tabular-nums">
                              +{formatUSD(liveEditShipping)}
                            </span>
                          </div>
                        )}
                        <div className="pt-1.5 border-t border-slate-200 flex items-baseline justify-between">
                          <span className="font-bold text-slate-900">Nuevo Total Factura:</span>
                          <div className="text-right font-mono tabular-nums">
                            <span className="text-base font-black text-slate-950">
                              {formatUSD(effectiveEditTotal)}
                            </span>
                            <span className="text-[11px] font-semibold text-emerald-700 block">
                              {formatBs(effectiveEditTotal * editSaleRate)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* COLUMNA DERECHA (5 cols): Fecha/Tasa BCV, Envío ML (si aplica), Tipo de Pago, Tesorería y Datos del Cliente */}
                  <div className="lg:col-span-5 space-y-4">
              {/* Sección Fecha de Venta y Tasa de Cambio BCV */}
              <div
                className={`p-3.5 rounded-xl border space-y-2.5 shadow-2xs ${
                  editSaleDateTouched || editSaleRateTouched
                    ? 'bg-amber-50/90 border-amber-300'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-amber-600" />
                    <span>Fecha de Venta y Tasa BCV</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleLookupRateForCurrentEditDate}
                    disabled={isLoadingEditSaleRate}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-700 hover:text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-2 py-0.5 rounded-md cursor-pointer disabled:opacity-50"
                    title="Consultar automáticamente la tasa oficial BCV de esta fecha"
                  >
                    <RefreshCw className={`w-3 h-3 ${isLoadingEditSaleRate ? 'animate-spin' : ''}`} />
                    <span>Tasa del día</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                      Fecha real de venta
                    </label>
                    <input
                      type="date"
                      value={editSaleDate}
                      max={getVenezuelaTodayYmd()}
                      onChange={(e) => handleChangeEditSaleDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                      Tasa BCV (Bs./$)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={editSaleRateInput}
                        onChange={(e) => handleManualEditSaleRateChange(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900 focus:outline-hidden focus:border-amber-500 pr-7"
                      />
                      {isLoadingEditSaleRate && (
                        <Loader2 className="w-3.5 h-3.5 text-amber-600 animate-spin absolute right-2 top-1/2 -translate-y-1/2" />
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] pt-1 border-t border-slate-200/70">
                  <span className={editSaleRateMeta.error ? 'text-rose-700 font-semibold' : 'text-slate-600'}>
                    {isLoadingEditSaleRate
                      ? `Consultando tasa BCV del ${formatYmdToVeDisplay(editSaleDate)}...`
                      : editSaleRateMeta.error
                        ? editSaleRateMeta.error
                        : editSaleRateMeta.isManual
                          ? 'Tasa ajustada manualmente'
                          : editSaleRateMeta.isExactDate
                            ? `${editSaleRateMeta.source} (${formatYmdToVeDisplay(editSaleRateMeta.effectiveDate || editSaleDate)})`
                            : `Sin tasa exacta el ${formatYmdToVeDisplay(editSaleDate)} · día hábil previo ${formatYmdToVeDisplay(editSaleRateMeta.effectiveDate)}`}
                  </span>
                  <span className="font-mono font-bold text-emerald-700">
                    Nuevo Bs.: {formatBs(computedBcvEditTotalBs)}
                  </span>
                </div>
              </div>

              {/* Sección 0 (MercadoLibre): Envío, Agencia, Guía y Estado de Seguimiento */}
              {editSaleModal.paymentType === 'MERCADOLIBRE' && (
                <div className="p-3.5 rounded-xl bg-yellow-50/90 border border-yellow-300 space-y-3 shadow-2xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-yellow-950 flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-yellow-800" />
                      <span>Envío, Guía y Seguimiento MercadoLibre</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold border ${
                        editMlDeliveryStatus !== 'EN_ESPERA_AGENCIA'
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-amber-200 text-amber-950 border-amber-400'
                      }`}
                    >
                      {editMlDeliveryStatus !== 'EN_ESPERA_AGENCIA'
                        ? editMlDeliveryType === 'RETIRO_TIENDA'
                          ? 'Entregado'
                          : 'Entregado en agencia'
                        : editMlDeliveryType === 'RETIRO_TIENDA'
                          ? 'En espera de retiro'
                          : 'En espera de agencia'}
                    </span>
                  </div>

                  {/* Modalidad: Envío Nacional vs Retiro en Tienda */}
                  <div className="grid grid-cols-2 gap-1.5 bg-white/90 p-1 rounded-lg border border-yellow-200">
                    <button
                      type="button"
                      onClick={() => {
                        setEditMlDeliveryType('ENVIO');
                        if (editMlDeliveryStatus === 'ENTREGADO_CLIENTE') {
                          setEditMlDeliveryStatus('ENTREGADO_AGENCIA');
                        }
                      }}
                      className={`py-1.5 px-2 text-[11px] font-bold rounded-md cursor-pointer flex items-center justify-center gap-1.5 ${
                        editMlDeliveryType === 'ENVIO'
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Envío Nacional</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditMlDeliveryType('RETIRO_TIENDA');
                        if (editMlDeliveryStatus === 'ENTREGADO_AGENCIA') {
                          setEditMlDeliveryStatus('ENTREGADO_CLIENTE');
                        }
                      }}
                      className={`py-1.5 px-2 text-[11px] font-bold rounded-md cursor-pointer flex items-center justify-center gap-1.5 ${
                        editMlDeliveryType === 'RETIRO_TIENDA'
                          ? 'bg-emerald-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>Retiro en Tienda</span>
                    </button>
                  </div>

                  {/* Agencia + Guía (solo cuando es Envío Nacional) */}
                  {editMlDeliveryType === 'ENVIO' && (
                    <div className="space-y-2.5 bg-white/90 p-2.5 rounded-xl border border-yellow-200">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                          Agencia por donde se envió
                        </label>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(['Zoom', 'MRW', 'Tealca', 'Domesa'] as MercadoLibreShippingCourier[]).map(
                            (courierOpt) => (
                              <button
                                key={courierOpt}
                                type="button"
                                onClick={() => setEditMlShippingCourier(courierOpt)}
                                className={`py-1.5 px-1.5 text-[11px] font-extrabold rounded-lg border cursor-pointer transition-colors ${
                                  editMlShippingCourier === courierOpt
                                    ? 'bg-yellow-500 text-slate-950 border-yellow-600 shadow-2xs'
                                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-yellow-50'
                                }`}
                              >
                                {courierOpt}
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                          Número de Guía ({editMlShippingCourier})
                        </label>
                        <input
                          type="text"
                          value={editMlTrackingNumber}
                          onChange={(e) => setEditMlTrackingNumber(e.target.value)}
                          placeholder="Ej: 04829173"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900 focus:outline-hidden focus:border-yellow-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Estado de Seguimiento */}
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-yellow-950 mb-1">
                      Estado del Seguimiento para el Cliente
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditMlDeliveryStatus('EN_ESPERA_AGENCIA')}
                        className={`py-2 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1.5 transition-all ${
                          editMlDeliveryStatus === 'EN_ESPERA_AGENCIA'
                            ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-2xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-amber-50'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {editMlDeliveryType === 'RETIRO_TIENDA'
                            ? 'En espera de retiro'
                            : 'En espera de agencia'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditMlDeliveryStatus(
                            editMlDeliveryType === 'RETIRO_TIENDA'
                              ? 'ENTREGADO_CLIENTE'
                              : 'ENTREGADO_AGENCIA'
                          )
                        }
                        className={`py-2 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1.5 transition-all ${
                          editMlDeliveryStatus !== 'EN_ESPERA_AGENCIA'
                            ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-emerald-50'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {editMlDeliveryType === 'RETIRO_TIENDA'
                            ? 'Ya entregado'
                            : 'Entregado en agencia'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Opción de notificar por WhatsApp al guardar */}
                  <label className="flex items-center gap-2 p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editMlSendWhatsAppAfterSave}
                      onChange={(e) => setEditMlSendWhatsAppAfterSave(e.target.checked)}
                      className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Al guardar, abrir WhatsApp para enviar guía y seguimiento al cliente</span>
                  </label>
                </div>
              )}

              {/* Sección 1: Tipo de Venta / Método de Pago y Cuenta Destino en Tesorería */}
              <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-amber-600" />
                    <span>Tipo de Venta y Cuenta en Tesorería</span>
                  </span>
                  {editSaleModal.treasuryAccountName && (
                    <span className="text-[10px] font-semibold text-slate-500">
                      Actual: {editSaleModal.treasuryAccountName}
                    </span>
                  )}
                </div>

                {/* Condición de Pago: Contado ↔ Crédito */}
                {editSaleModal.paymentType !== 'MERCADOLIBRE' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-[11px] font-bold text-slate-700">
                        Condición de Pago
                      </label>
                      {editPaymentType !== (editSaleModal.paymentType || 'CONTADO') && (
                        <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md">
                          Cambiará de {editSaleModal.paymentType === 'CREDITO' ? 'Crédito' : editSaleModal.paymentType === 'APARTADO' ? 'Apartado' : 'Contado'} a {editPaymentType === 'CREDITO' ? 'Crédito' : 'Contado'}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setEditPaymentType('CONTADO');
                          setEditIsMixto(false);
                          setEditPaymentTouched(true);
                          if (editSaleModal.paymentType === 'CREDITO' || editSaleModal.paymentType === 'APARTADO') {
                            const currentBsNum = parseFloat(editPaidAmountBs) || 0;
                            if (currentBsNum <= 0 && computedBcvEditTotalBs > 0) {
                              setEditPaidAmountBs(computedBcvEditTotalBs.toFixed(2));
                              setEditPaidBsTouched(false);
                            }
                          }
                        }}
                        className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          editPaymentType !== 'CREDITO' && editPaymentType !== 'APARTADO'
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : 'text-slate-700 hover:bg-white/70'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Contado</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditPaymentType('CREDITO');
                          setEditIsMixto(false);
                          setEditPaymentTouched(true);
                          if (editSaleModal.paymentType !== 'CREDITO' && editSaleModal.paymentType !== 'APARTADO') {
                            setEditInitialPaidUSD('0');
                            if (!editCreditDueDate) {
                              const days = Math.max(1, parseInt(editCreditDays, 10) || 7);
                              setEditCreditDays(String(days));
                              const base = new Date(editSaleModal.createdAt);
                              const localBase = Number.isNaN(base.getTime())
                                ? new Date()
                                : new Date(base.getFullYear(), base.getMonth(), base.getDate());
                              localBase.setDate(localBase.getDate() + days);
                              const ymd = `${localBase.getFullYear()}-${String(localBase.getMonth() + 1).padStart(2, '0')}-${String(localBase.getDate()).padStart(2, '0')}`;
                              setEditCreditDueDate(ymd);
                            }
                          }
                        }}
                        className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          editPaymentType === 'CREDITO' || editPaymentType === 'APARTADO'
                            ? 'bg-amber-600 text-white shadow-2xs'
                            : 'text-slate-700 hover:bg-white/70'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Crédito</span>
                      </button>
                    </div>

                    {editPaymentType === 'CREDITO' || editPaymentType === 'APARTADO' ? (() => {
                      const subSum = (editSaleModal.creditPayments || []).reduce(
                        (s, p) => s + (Number(p.amountUSD) || 0),
                        0
                      );
                      const initVal = Math.max(
                        0,
                        Math.min(effectiveEditTotal, parseFloat(editInitialPaidUSD) || 0)
                      );
                      const pendingPreview = Math.max(
                        0,
                        Math.round((effectiveEditTotal - initVal - subSum) * 100) / 100
                      );
                      return (
                        <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="text-[11px] font-bold text-amber-950">
                              Abono inicial recibido ($)
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setEditInitialPaidUSD('0');
                                setEditPaymentTouched(true);
                              }}
                              className="text-[10px] font-bold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 px-2 py-0.5 rounded-md cursor-pointer"
                            >
                              $0 (100% a Crédito)
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                            <input
                              type="number"
                              min={0}
                              max={effectiveEditTotal}
                              step="any"
                              value={editInitialPaidUSD}
                              onChange={(e) => {
                                setEditInitialPaidUSD(e.target.value);
                                setEditPaymentTouched(true);
                              }}
                              placeholder="0.00"
                              className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white font-mono text-sm font-bold text-slate-900"
                            />
                            <div className="text-[11px] text-amber-950 bg-white/90 border border-amber-200 rounded-lg px-2.5 py-1.5 font-mono">
                              <span className="block text-[9px] uppercase font-sans font-bold text-slate-500">
                                Saldo pendiente en CxC
                              </span>
                              <span className="font-extrabold text-amber-900">
                                {formatUSD(pendingPreview)}
                              </span>
                              {subSum > 0 && (
                                <span className="block text-[9px] text-emerald-700 font-sans font-semibold">
                                  Incluye {formatUSD(subSum)} en abonos previos
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="text-[10px] text-amber-900/85">
                            {initVal > 0
                              ? 'Selecciona abajo el método y cuenta de Tesorería donde cayó ese abono inicial.'
                              : 'Al guardar con abono $0, se revertirá cualquier ingreso previo de esta venta en Tesorería y el monto quedará pendiente en Cuentas por Cobrar.'}
                          </p>
                          {(editSaleModal.creditPayments || []).length > 0 && (
                            <div className="pt-1.5 border-t border-amber-200/80 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[10px] font-semibold text-amber-950">
                                {(editSaleModal.creditPayments || []).length} abono(s) registrado(s) en el historial
                                {editSaleModal.serviceOrderId ? ' (sincronizado con Orden de Taller)' : ''}.
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const target = editSaleModal;
                                  const firstPay = (target.creditPayments || [])[0];
                                  setEditSaleModal(null);
                                  setSelectedSaleDetail(target);
                                  if (firstPay) handleStartEditCreditPayment(target, firstPay);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Editar abonos registrados</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })() : editSaleModal.paymentType === 'CREDITO' || editSaleModal.paymentType === 'APARTADO' ? (
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-950 font-medium">
                        Al guardar, esta factura pasará a <strong>Contado</strong>, se quitará de Cuentas por Cobrar pendientes y se registrará en la cuenta de Tesorería seleccionada abajo (sin duplicar abonos ya cobrados).
                      </div>
                    ) : null}
                  </div>
                )}

                {/* Selector Pago Único vs Pago Mixto (para ventas de Contado / Mixto) */}
                {editPaymentType !== 'CREDITO' && editPaymentType !== 'APARTADO' && (
                  <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setEditIsMixto(false);
                        setEditPaymentTouched(true);
                      }}
                      className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        !editIsMixto
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'text-slate-700 hover:bg-white/70'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Pago Único</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditIsMixto(true);
                        setEditPaymentTouched(true);
                      }}
                      className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        editIsMixto
                          ? 'bg-teal-600 text-white shadow-2xs'
                          : 'text-slate-700 hover:bg-white/70'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Pago Mixto (2+ formas)</span>
                    </button>
                  </div>
                )}

                {editIsMixto ? (
                  (() => {
                    const editAssignedUSD =
                      Math.round(
                        editSplits.reduce((sum, s) => sum + (parseFloat(s.amountUSD) || 0), 0) * 100
                      ) / 100;
                    const editAssignedBs =
                      Math.round(
                        editSplits.reduce(
                          (sum, s) =>
                            sum +
                            (parseFloat(s.amountBs) > 0
                              ? parseFloat(s.amountBs)
                              : (parseFloat(s.amountUSD) || 0) * editSaleRate),
                          0
                        ) * 100
                      ) / 100;
                    const editRemainingUSD =
                      Math.round((effectiveEditTotal - editAssignedUSD) * 100) / 100;

                    const updateEditMixtoLegUSD = (legId: string, rawVal: string) => {
                      const numUSD = parseFloat(rawVal);
                      const validNum = !Number.isNaN(numUSD) && numUSD >= 0 ? numUSD : 0;
                      setEditSplits((prev) => {
                        const next = prev.map((x) =>
                          x.id === legId
                            ? {
                                ...x,
                                amountUSD: rawVal,
                                amountBs: rawVal === '' ? '' : (validNum * editSaleRate).toFixed(2),
                              }
                            : x
                        );
                        if (next.length === 2 && next[0].id === legId && effectiveEditTotal > 0) {
                          const rem = Math.max(
                            0,
                            Math.round((effectiveEditTotal - validNum) * 100) / 100
                          );
                          next[1] = {
                            ...next[1],
                            amountUSD: rawVal === '' ? '' : rem.toFixed(2),
                            amountBs: rawVal === '' ? '' : (rem * editSaleRate).toFixed(2),
                          };
                        }
                        return next;
                      });
                      setEditPaymentTouched(true);
                    };

                    const updateEditMixtoLegBs = (legId: string, rawVal: string) => {
                      const numBs = parseFloat(rawVal);
                      const validBs = !Number.isNaN(numBs) && numBs >= 0 ? numBs : 0;
                      const equivUSD =
                        editSaleRate > 0 ? Math.round((validBs / editSaleRate) * 100) / 100 : 0;
                      setEditSplits((prev) => {
                        const next = prev.map((x) =>
                          x.id === legId
                            ? {
                                ...x,
                                amountBs: rawVal,
                                amountUSD: rawVal === '' ? '' : equivUSD.toFixed(2),
                              }
                            : x
                        );
                        if (next.length === 2 && next[0].id === legId && effectiveEditTotal > 0) {
                          const rem = Math.max(
                            0,
                            Math.round((effectiveEditTotal - equivUSD) * 100) / 100
                          );
                          const secondIsBs = isBsPaymentMethod(next[1].paymentMethod);
                          const remBs = secondIsBs
                            ? Math.max(
                                0,
                                Math.round((effectiveEditTotal * editSaleRate - validBs) * 100) / 100
                              )
                            : Math.round(rem * editSaleRate * 100) / 100;
                          next[1] = {
                            ...next[1],
                            amountUSD: rawVal === '' ? '' : rem.toFixed(2),
                            amountBs: rawVal === '' ? '' : remBs.toFixed(2),
                          };
                        }
                        return next;
                      });
                      setEditPaymentTouched(true);
                    };

                    return (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-bold text-teal-900">
                              Desglose de Pago Mixto (Total: {formatUSD(effectiveEditTotal)})
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-[10px] font-mono font-bold text-teal-900">
                              Tasa BCV: {formatBs(editSaleRate)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditSplits((prev) => [
                                ...prev,
                                {
                                  id: `edit-sp-${Date.now()}-${prev.length + 1}`,
                                  splitType: 'CONTADO',
                                  paymentMethod: 'Punto de Venta (Bs)',
                                  pagoMovilAccount: 'BANESCO_PERSONAL',
                                  treasuryAccountId: findMatchingTreasuryAccountId(
                                    'Punto de Venta (Bs)',
                                    'BANESCO_PERSONAL'
                                  ),
                                  amountUSD: '',
                                  amountBs: '',
                                  reference: '',
                                },
                              ]);
                              setEditPaymentTouched(true);
                            }}
                            className="px-2 py-1 text-[10px] font-bold rounded-lg bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Agregar pago</span>
                          </button>
                        </div>

                        {editSplits.map((sp, idx) => {
                          const isCreditLeg = sp.splitType === 'CREDITO';
                          const isBsLeg = !isCreditLeg && isBsPaymentMethod(sp.paymentMethod);
                          const numUSD = parseFloat(sp.amountUSD) || 0;
                          const numBs =
                            parseFloat(sp.amountBs) > 0
                              ? parseFloat(sp.amountBs)
                              : Math.round(numUSD * editSaleRate * 100) / 100;

                          return (
                            <div
                              key={sp.id}
                              className={`p-2.5 rounded-xl border space-y-2 ${
                                isCreditLeg
                                  ? 'bg-amber-50/70 border-amber-300'
                                  : isBsLeg
                                    ? 'bg-sky-50/35 border-sky-200'
                                    : 'bg-white border-teal-200'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`text-[10px] font-extrabold uppercase ${
                                      isCreditLeg ? 'text-amber-900' : 'text-teal-800'
                                    }`}
                                  >
                                    Parte #{idx + 1} · {isCreditLeg ? 'A Crédito' : 'De Contado'}
                                  </span>
                                  {!isCreditLeg && (
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                                        isBsLeg
                                          ? 'bg-sky-100 text-sky-900'
                                          : 'bg-emerald-100 text-emerald-900'
                                      }`}
                                    >
                                      {isBsLeg ? 'Bs. BOLÍVARES' : '$ DIVISAS'}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {Math.abs(editRemainingUSD) > 0.01 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const othersUSD = editSplits
                                          .filter((x) => x.id !== sp.id)
                                          .reduce((sum, x) => sum + (parseFloat(x.amountUSD) || 0), 0);
                                        const rem = Math.max(
                                          0,
                                          Math.round((effectiveEditTotal - othersUSD) * 100) / 100
                                        );
                                        setEditSplits((prev) =>
                                          prev.map((x) =>
                                            x.id === sp.id
                                              ? {
                                                  ...x,
                                                  amountUSD: rem.toFixed(2),
                                                  amountBs: (rem * editSaleRate).toFixed(2),
                                                }
                                              : x
                                          )
                                        );
                                        setEditPaymentTouched(true);
                                      }}
                                      className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 cursor-pointer"
                                    >
                                      Completar restante
                                    </button>
                                  )}
                                  {editSplits.length > 2 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditSplits((prev) => prev.filter((x) => x.id !== sp.id));
                                        setEditPaymentTouched(true);
                                      }}
                                      className="p-0.5 text-rose-500 hover:text-rose-700 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Selector por parte: De Contado vs A Crédito */}
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditSplits((prev) =>
                                      prev.map((x) =>
                                        x.id === sp.id
                                          ? { ...x, splitType: 'CONTADO' as SaleSplitCondition }
                                          : x
                                      )
                                    );
                                    setEditPaymentTouched(true);
                                  }}
                                  className={`py-1 px-2 rounded-md border text-[10px] font-bold cursor-pointer transition-colors ${
                                    !isCreditLeg
                                      ? 'bg-emerald-600 border-emerald-600 text-white'
                                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  De Contado
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditSplits((prev) =>
                                      prev.map((x) =>
                                        x.id === sp.id
                                          ? { ...x, splitType: 'CREDITO' as SaleSplitCondition }
                                          : x
                                      )
                                    );
                                    setEditPaymentTouched(true);
                                  }}
                                  className={`py-1 px-2 rounded-md border text-[10px] font-bold cursor-pointer transition-colors ${
                                    isCreditLeg
                                      ? 'bg-amber-600 border-amber-600 text-white'
                                      : 'bg-white border-slate-200 text-amber-800 hover:bg-amber-50'
                                  }`}
                                >
                                  A Crédito
                                </button>
                              </div>

                              {/* Método de Pago */}
                              {isCreditLeg ? (
                                <div className="flex items-center px-2.5 py-2 rounded-lg bg-amber-100/80 border border-amber-200 text-[10px] font-semibold text-amber-950">
                                  Cuenta por Cobrar (no ingresa hoy a Tesorería)
                                </div>
                              ) : (
                                <div className="space-y-1.5">
                                  <div>
                                    <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                                      Método de Pago
                                    </label>
                                    <select
                                      value={sp.paymentMethod}
                                      onChange={(e) => {
                                        const nextM = e.target.value as PaymentMethod;
                                        const matched = findMatchingTreasuryAccountId(
                                          nextM,
                                          sp.pagoMovilAccount
                                        );
                                        setEditSplits((prev) =>
                                          prev.map((x) =>
                                            x.id === sp.id
                                              ? { ...x, paymentMethod: nextM, treasuryAccountId: matched }
                                              : x
                                          )
                                        );
                                        setEditPaymentTouched(true);
                                      }}
                                      className="w-full p-2 rounded-lg border border-slate-300 bg-white font-semibold text-slate-900"
                                    >
                                      <option value="Pago Móvil">Pago Móvil (Bs.)</option>
                                      <option value="Efectivo Bs">Efectivo Bs (Bs.)</option>
                                      <option value="Punto de Venta (Bs)">Punto de Venta (Bs.)</option>
                                      <option value="Transferencia Bancaria Bs">Transferencia Bs (Bs.)</option>
                                      <option value="Dólares Efectivo (USD)">Dólares Efectivo ($)</option>
                                      <option value="Binance Pay (USDT)">Binance Pay (USDT)</option>
                                    </select>
                                  </div>

                                  {sp.paymentMethod === 'Pago Móvil' && (
                                    <div className="grid grid-cols-3 gap-1">
                                      {(
                                        [
                                          { id: 'BANESCO_PERSONAL', label: 'Banesco Pers.' },
                                          { id: 'PROVINCIAL', label: 'Provincial' },
                                          { id: 'BANESCO_SMCC', label: 'SMCC Banesco (4333)' },
                                        ] as const
                                      ).map((pmOpt) => (
                                        <button
                                          key={pmOpt.id}
                                          type="button"
                                          onClick={() => {
                                            const matched = findMatchingTreasuryAccountId(
                                              'Pago Móvil',
                                              pmOpt.id
                                            );
                                            setEditSplits((prev) =>
                                              prev.map((x) =>
                                                x.id === sp.id
                                                  ? {
                                                      ...x,
                                                      pagoMovilAccount: pmOpt.id,
                                                      treasuryAccountId: matched,
                                                    }
                                                  : x
                                              )
                                            );
                                            setEditPaymentTouched(true);
                                          }}
                                          className={`py-1 px-1.5 rounded-md border text-[10px] font-bold cursor-pointer transition-colors ${
                                            sp.pagoMovilAccount === pmOpt.id
                                              ? 'bg-slate-900 border-slate-900 text-white'
                                              : 'bg-white border-sky-200 text-slate-700 hover:bg-sky-100/60'
                                          }`}
                                        >
                                          {pmOpt.label}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Montos sincronizados en Bolívares (Bs.) y Dólares ($ USD) igual que en POS */}
                              <div className="grid grid-cols-2 gap-2">
                                {isBsLeg ? (
                                  <>
                                    <div>
                                      <label className="block text-[9px] font-extrabold text-sky-800 uppercase mb-0.5">
                                        Paga en Bs.
                                      </label>
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={sp.amountBs}
                                        onChange={(e) => updateEditMixtoLegBs(sp.id, e.target.value)}
                                        placeholder="0.00"
                                        className="w-full p-2 rounded-lg border-2 border-sky-400 bg-sky-50/40 font-mono font-extrabold text-sky-950 focus:outline-hidden focus:ring-2 focus:ring-sky-400/50"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">
                                        Equiv. $ USD (BCV)
                                      </label>
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={sp.amountUSD}
                                        onChange={(e) => updateEditMixtoLegUSD(sp.id, e.target.value)}
                                        placeholder="0.00"
                                        className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white font-mono font-semibold text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-teal-400/40"
                                      />
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <div>
                                      <label className="block text-[9px] font-extrabold text-emerald-800 uppercase mb-0.5">
                                        {isCreditLeg ? 'Crédito en $ USD' : 'Paga en Divisas ($)'}
                                      </label>
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={sp.amountUSD}
                                        onChange={(e) => updateEditMixtoLegUSD(sp.id, e.target.value)}
                                        placeholder="0.00"
                                        className={`w-full p-2 rounded-lg border-2 font-mono font-extrabold text-slate-950 focus:outline-hidden focus:ring-2 ${
                                          isCreditLeg
                                            ? 'border-amber-400 bg-amber-50/40 focus:ring-amber-400/50'
                                            : 'border-emerald-400 bg-emerald-50/40 focus:ring-emerald-400/50'
                                        }`}
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">
                                        Equiv. Bs. (BCV)
                                      </label>
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={sp.amountBs}
                                        onChange={(e) => updateEditMixtoLegBs(sp.id, e.target.value)}
                                        placeholder="0.00"
                                        className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white font-mono font-semibold text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-teal-400/40"
                                      />
                                    </div>
                                  </>
                                )}
                              </div>

                              {/* Franja resumen de equivalencia BCV en vivo por cada parte */}
                              {(numUSD > 0 || numBs > 0) && (
                                <div
                                  className={`px-2 py-1 rounded-md border flex items-center justify-between gap-2 text-[10px] ${
                                    isCreditLeg
                                      ? 'bg-amber-100/70 border-amber-300 text-amber-950'
                                      : isBsLeg
                                        ? 'bg-sky-50 border-sky-200 text-sky-950'
                                        : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                                  }`}
                                >
                                  <span className="font-bold flex items-center gap-1 min-w-0">
                                    <ArrowLeftRight className="w-3 h-3 shrink-0 opacity-75" />
                                    {isBsLeg ? (
                                      <span className="truncate">
                                        Paga: <span className="font-mono font-extrabold">{formatBs(numBs)}</span>
                                      </span>
                                    ) : (
                                      <span className="truncate">
                                        {isCreditLeg ? 'Crédito:' : 'Paga:'}{' '}
                                        <span className="font-mono font-extrabold">{formatUSD(numUSD)}</span>
                                      </span>
                                    )}
                                  </span>
                                  <span className="font-mono font-bold shrink-0">
                                    {isBsLeg
                                      ? `⇄ ${formatUSD(numUSD)} BCV`
                                      : `⇄ ${formatBs(numBs)} BCV`}
                                  </span>
                                </div>
                              )}

                              {!isCreditLeg && (
                                <div>
                                  <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                                    Cuenta de Tesorería destino
                                  </label>
                                  <select
                                    value={sp.treasuryAccountId}
                                    onChange={(e) => {
                                      const accId = e.target.value;
                                      const picked = treasuryAccounts.find((a) => a.id === accId);
                                      let nextPm = sp.pagoMovilAccount;
                                      if (sp.paymentMethod === 'Pago Móvil' && picked) {
                                        if (
                                          picked.id === 'acc-provincial' ||
                                          /provincial/i.test(picked.name)
                                        ) {
                                          nextPm = 'PROVINCIAL';
                                        } else if (
                                          picked.id === 'acc-banesco-smcc' ||
                                          /banesco\s*smcc|smcc\s*banesco|\bsmcc\b|4333/i.test(
                                            `${picked.name || ''} ${picked.accountNumber || ''}`
                                          )
                                        ) {
                                          nextPm = 'BANESCO_SMCC';
                                        } else if (
                                          picked.id === 'acc-banesco-personal' ||
                                          /banesco\s*personal/i.test(picked.name)
                                        ) {
                                          nextPm = 'BANESCO_PERSONAL';
                                        }
                                      }
                                      setEditSplits((prev) =>
                                        prev.map((x) =>
                                          x.id === sp.id
                                            ? { ...x, treasuryAccountId: accId, pagoMovilAccount: nextPm }
                                            : x
                                        )
                                      );
                                      setEditPaymentTouched(true);
                                    }}
                                    className="w-full p-2 rounded-lg border border-slate-300 bg-white font-medium text-slate-900"
                                  >
                                    <option value="">
                                      Automática ({getDefaultAccountLabelForMethod(sp.paymentMethod, sp.pagoMovilAccount)})
                                    </option>
                                    {treasuryAccounts.map((acc) => (
                                      <option key={acc.id} value={acc.id}>
                                        {acc.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        <div
                          className={`px-3 py-2 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-1 font-bold ${
                            Math.abs(editRemainingUSD) <= 0.01
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}
                        >
                          <span>
                            Asignado: {formatUSD(editAssignedUSD)} / {formatUSD(effectiveEditTotal)} ·{' '}
                            <span className="font-mono text-sky-900">{formatBs(editAssignedBs)}</span>
                          </span>
                          <span>
                            {Math.abs(editRemainingUSD) <= 0.01
                              ? '✓ Cuadrado · Tesorería y CxC se sincronizarán'
                              : editRemainingUSD > 0
                                ? `Faltan ${formatUSD(editRemainingUSD)} (${formatBs(editRemainingUSD * editSaleRate)})`
                                : `Excede por ${formatUSD(Math.abs(editRemainingUSD))}`}
                          </span>
                        </div>
                      </div>
                    );
                  })()
                ) : (editPaymentType === 'CREDITO' || editPaymentType === 'APARTADO') &&
                  (parseFloat(editInitialPaidUSD) || 0) <= 0.005 ? null : (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Método / Tipo de Venta *
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'Pago Móvil', label: 'Pago Móvil' },
                            { id: 'Efectivo Bs', label: 'Efectivo Bs' },
                            { id: 'Punto de Venta (Bs)', label: 'Punto de Venta (Bs)' },
                            { id: 'Dólares Efectivo (USD)', label: 'Efectivo USD ($)' },
                            { id: 'Transferencia Bancaria Bs', label: 'Transferencia Bs' },
                            { id: 'Binance Pay (USDT)', label: 'Binance (USDT)' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleEditPaymentMethodChange(opt.id)}
                            className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold transition-all cursor-pointer text-left ${
                              editPaymentMethod === opt.id
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {editPaymentMethod === 'Pago Móvil' && (
                      <div className="p-2.5 rounded-xl bg-blue-50/80 border border-blue-200 space-y-2">
                        <label className="block text-[11px] font-bold text-blue-950">
                          ¿A qué cuenta cayó el Pago Móvil?
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => handleEditPagoMovilAccountChange('BANESCO_PERSONAL')}
                            className={`px-2.5 py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                              editPagoMovilAccount === 'BANESCO_PERSONAL'
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-blue-200 text-slate-700 hover:bg-blue-100/60'
                            }`}
                          >
                            Banesco Personal
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditPagoMovilAccountChange('PROVINCIAL')}
                            className={`px-2.5 py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                              editPagoMovilAccount === 'PROVINCIAL'
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-blue-200 text-slate-700 hover:bg-blue-100/60'
                            }`}
                          >
                            Provincial
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditPagoMovilAccountChange('BANESCO_SMCC')}
                            className={`px-2.5 py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                              editPagoMovilAccount === 'BANESCO_SMCC'
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-blue-200 text-slate-700 hover:bg-blue-100/60'
                            }`}
                          >
                            SMCC Banesco (4333)
                          </button>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Cuenta de Tesorería donde cayó el pago *
                      </label>
                      <select
                        value={editTreasuryAccountId}
                        onChange={(e) => {
                          const accId = e.target.value;
                          setEditTreasuryAccountId(accId);
                          setEditPaymentTouched(true);
                          const picked = treasuryAccounts.find((a) => a.id === accId);
                          if (editPaymentMethod === 'Pago Móvil' && picked) {
                            if (picked.id === 'acc-provincial' || /provincial/i.test(picked.name)) {
                              setEditPagoMovilAccount('PROVINCIAL');
                            } else if (
                              picked.id === 'acc-banesco-smcc' ||
                              /banesco\s*smcc|smcc\s*banesco|\bsmcc\b|4333/i.test(
                                `${picked.name || ''} ${picked.accountNumber || ''}`
                              )
                            ) {
                              setEditPagoMovilAccount('BANESCO_SMCC');
                            } else if (
                              picked.id === 'acc-banesco-personal' ||
                              /banesco\s*personal/i.test(picked.name)
                            ) {
                              setEditPagoMovilAccount('BANESCO_PERSONAL');
                            }
                          }
                        }}
                        className="w-full p-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900"
                      >
                        <option value="">
                          Automática ({getDefaultAccountLabelForMethod(editPaymentMethod, editPagoMovilAccount)})
                        </option>
                        {treasuryAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ·{' '}
                            {acc.currency === 'BS'
                              ? formatBs(acc.nativeBalance)
                              : formatUSD(acc.nativeBalance)}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Monto Pagado en Bolívares (Bs.) — editable igual que en Punto de Venta */}
                    {editPaymentType !== 'CREDITO' &&
                      editPaymentType !== 'APARTADO' && (() => {
                        const displayBsVal = editPaidBsTouched
                          ? editPaidAmountBs
                          : editItemsTouched
                            ? computedBcvEditTotalBs.toFixed(2)
                            : editPaidAmountBs;
                        const numericBsVal = parseFloat(displayBsVal) || 0;
                        const equivUSDFromBs =
                          editSaleRate > 0 ? Math.round((numericBsVal / editSaleRate) * 100) / 100 : 0;
                        const differsFromBcv =
                          numericBsVal > 0 && Math.abs(numericBsVal - computedBcvEditTotalBs) > 0.05;

                        return (
                          <div className="p-3 rounded-xl bg-sky-50/75 border border-sky-200 space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <label className="text-[11px] font-extrabold text-sky-950 uppercase tracking-wide flex items-center gap-1.5">
                                <Banknote className="w-3.5 h-3.5 text-sky-700" />
                                <span>Monto Pagado en Bolívares (Bs.)</span>
                              </label>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditPaidAmountBs(computedBcvEditTotalBs.toFixed(2));
                                  setEditPaidBsTouched(true);
                                  setEditPaymentTouched(true);
                                }}
                                className="px-2 py-0.5 rounded-md bg-white border border-sky-300 hover:bg-sky-100 text-[10px] font-bold text-sky-900 cursor-pointer transition-colors"
                                title="Calcular automáticamente multiplicando el total USD por la tasa BCV de esta factura"
                              >
                                Calcular por BCV ({formatBs(computedBcvEditTotalBs)})
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                              <div>
                                <span className="block text-[9px] font-extrabold text-sky-800 uppercase mb-0.5">
                                  Pagó en Bs.
                                </span>
                                <div className="relative">
                                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-sky-700">
                                    Bs.
                                  </span>
                                  <input
                                    type="number"
                                    step="any"
                                    min="0"
                                    value={displayBsVal}
                                    onChange={(e) => {
                                      setEditPaidAmountBs(e.target.value);
                                      setEditPaidBsTouched(true);
                                      setEditPaymentTouched(true);
                                    }}
                                    placeholder="0.00"
                                    className="w-full pl-9 pr-3 py-2 rounded-lg border-2 border-sky-400 bg-white font-mono font-extrabold text-sm text-sky-950 focus:outline-hidden focus:ring-2 focus:ring-sky-400/50"
                                  />
                                </div>
                              </div>

                              <div className="px-2.5 py-2 rounded-lg bg-white/90 border border-sky-200 flex flex-col justify-center">
                                <span className="text-[9px] font-bold text-slate-500 uppercase">
                                  Equiv. $ USD (BCV Bs. {editSaleRate.toFixed(2)})
                                </span>
                                <span className="font-mono font-extrabold text-sm text-slate-900">
                                  {formatUSD(equivUSDFromBs)}
                                </span>
                              </div>
                            </div>

                            {differsFromBcv && (
                              <p className="text-[10px] font-semibold text-sky-900 flex items-center gap-1">
                                <ArrowLeftRight className="w-3 h-3 shrink-0 text-sky-600" />
                                <span>
                                  Se guardará el monto exacto de{' '}
                                  <strong className="font-mono">{formatBs(numericBsVal)}</strong> en la
                                  factura y en Tesorería.
                                </span>
                              </p>
                            )}
                          </div>
                        );
                      })()}

                    {/* Aviso en tiempo real del ajuste automático en Tesorería y Finanzas */}
                    {(() => {
                      const isVoided = Boolean(
                        editSaleModal.isVoided || editSaleModal.creditStatus === 'ANULADO'
                      );
                      const creditPaymentMovIds = new Set(
                        (editSaleModal.creditPayments || [])
                          .map((p) => p.treasuryMovementId)
                          .filter(Boolean) as string[]
                      );
                      const linkedMov =
                        (editSaleModal.treasuryMovementId &&
                        !creditPaymentMovIds.has(editSaleModal.treasuryMovementId)
                          ? treasuryMovements.find((m) => m.id === editSaleModal.treasuryMovementId)
                          : undefined) ||
                        treasuryMovements.find(
                          (m) =>
                            m.saleId === editSaleModal.id &&
                            m.type === 'INGRESO' &&
                            m.category !== 'Cobro Cuentas por Cobrar' &&
                            !creditPaymentMovIds.has(m.id)
                        );
                      const chosenAcc = treasuryAccounts.find((a) => a.id === editTreasuryAccountId);
                      const newAccName =
                        chosenAcc?.name ||
                        getDefaultAccountLabelForMethod(editPaymentMethod, editPagoMovilAccount);
                      const oldAccName =
                        linkedMov?.accountName || editSaleModal.treasuryAccountName || '';
                      const isDeferred =
                        editPaymentType === 'CREDITO' ||
                        editPaymentType === 'APARTADO';
                      const subsequentSum = (editSaleModal.creditPayments || []).reduce(
                        (s, p) => s + (Number(p.amountUSD) || 0),
                        0
                      );
                      const movUSD = linkedMov
                        ? Number(linkedMov.amountUSD) || 0
                        : isDeferred
                          ? Math.max(0, (editSaleModal.creditPaidAmount || 0) - subsequentSum)
                          : editSaleModal.total;
                      const oldMovBs = linkedMov
                        ? Number(linkedMov.amountBs) || Math.round(movUSD * editSaleRate * 100) / 100
                        : Number(editSaleModal.totalBs) || Math.round(editSaleModal.total * editSaleRate * 100) / 100;
                      const bsPaidChanged =
                        !isDeferred &&
                        editPaidBsTouched &&
                        !Number.isNaN(parsedSinglePaidBs) &&
                        parsedSinglePaidBs > 0 &&
                        Math.abs(parsedSinglePaidBs - oldMovBs) > 0.005;

                      const nextDeferPreview = !isDeferred
                        ? shouldDeferPosSettlementToNextDay7am(
                            editPaymentMethod,
                            chosenAcc || {
                              id:
                                editPaymentMethod === 'Punto de Venta (Bs)'
                                  ? 'acc-banesco-smcc'
                                  : '',
                              name: newAccName,
                            },
                            editSaleModal.createdAt
                          )
                        : { defer: false };

                      if (isVoided) {
                        return (
                          <div className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 text-[11px] text-slate-600">
                            Factura anulada: se actualizarán los datos informativos sin alterar los saldos de Tesorería.
                          </div>
                        );
                      }

                      if (nextDeferPreview.defer) {
                        return (
                          <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950">
                            <strong>Acreditación programada en {newAccName}:</strong> esta venta por Punto de Venta (
                            <strong className="font-mono">
                              {formatBs(effectiveDisplayTotalBs)} / {formatUSD(effectiveEditTotal)}
                            </strong>
                            ) no se suma hoy a Tesorería; se registrará automáticamente el{' '}
                            <strong>{formatScheduledSettlementVenezuela(nextDeferPreview.scheduledAtISO)}</strong>.
                          </div>
                        );
                      }

                      if (editSaleModal.paymentType === 'MIXTO') {
                        return (
                          <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900">
                            <strong>Cambio de Pago Mixto a Pago Único:</strong> se revertirán los ingresos divididos anteriores y se acreditará{' '}
                            <strong className="font-mono">
                              {formatUSD(effectiveEditTotal)} ({formatBs(effectiveDisplayTotalBs)})
                            </strong>{' '}
                            en <strong>{newAccName}</strong>.
                          </div>
                        );
                      }

                      if ((Math.abs(editTotalDiff) > 0.005 || bsPaidChanged) && !isDeferred) {
                        return (
                          <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900">
                            <strong>Ajuste automático en Tesorería:</strong>{' '}
                            {linkedMov && isPendingTreasurySettlement(linkedMov)
                              ? `el ingreso pendiente pasará a acreditarse en `
                              : `el ingreso vinculado en `}
                            <strong>{newAccName}</strong>{' '}
                            {linkedMov && isPendingTreasurySettlement(linkedMov) ? 'por ' : 'se actualizará de '}
                            {!(linkedMov && isPendingTreasurySettlement(linkedMov)) && (
                              <>
                                <strong className="font-mono">
                                  {formatBs(oldMovBs)} ({formatUSD(editSaleModal.total)})
                                </strong>{' '}
                                a{' '}
                              </>
                            )}
                            <strong className="font-mono">
                              {formatBs(effectiveDisplayTotalBs)} ({formatUSD(effectiveEditTotal)})
                            </strong>
                            .
                          </div>
                        );
                      }

                      if (Math.abs(editTotalDiff) > 0.005 && isDeferred) {
                        const paidSoFar = Number(editSaleModal.creditPaidAmount || 0);
                        const newRemaining = Math.max(0, Math.round((effectiveEditTotal - paidSoFar) * 100) / 100);
                        return (
                          <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950">
                            <strong>Actualización de Cuenta por Cobrar:</strong> Abonado {formatUSD(paidSoFar)} · Nuevo saldo pendiente:{' '}
                            <strong className="font-mono">{formatUSD(newRemaining)}</strong>.
                          </div>
                        );
                      }

                      if (linkedMov && oldAccName && oldAccName !== newAccName) {
                        return (
                          <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900">
                            <strong>Ajuste automático en Tesorería:</strong> se descontarán{' '}
                            <strong className="font-mono">{formatUSD(movUSD)}</strong> de{' '}
                            <strong>{oldAccName}</strong> y se acreditarán en{' '}
                            <strong>{newAccName}</strong>, actualizando el movimiento y la liquidez.
                          </div>
                        );
                      }

                      if (linkedMov) {
                        return (
                          <div className="px-3 py-2 rounded-lg bg-blue-50/70 border border-blue-200 text-[11px] text-blue-900">
                            Se actualizará el método de pago en la factura y en el ingreso registrado en{' '}
                            <strong>{newAccName}</strong> en Tesorería.
                          </div>
                        );
                      }

                      if (movUSD > 0) {
                        return (
                          <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900">
                            <strong>Sincronización con Tesorería:</strong> esta venta no tenía ingreso vinculado aún; al cambiar el pago se registrarán{' '}
                            <strong className="font-mono">{formatUSD(movUSD)}</strong> en{' '}
                            <strong>{newAccName}</strong>.
                          </div>
                        );
                      }

                      return (
                        <div className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 text-[11px] text-slate-600">
                          Se guardará el método y cuenta preferida ({newAccName}). Al registrar abonos se acreditarán en Tesorería.
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>

              {/* Sección 2: Datos del Cliente y Factura */}
              <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-3 shadow-2xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                  Datos del Cliente y Factura
                </span>

                {customers.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Seleccionar Cliente Existente (Opcional)
                    </label>
                    <select
                      value={editCustomerId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        setEditCustomerId(cid);
                        if (cid) {
                          const chosen = customers.find((c) => c.id === cid);
                          if (chosen) {
                            setEditCustomerName(chosen.name);
                            setEditCustomerPhone(chosen.phone === 'N/A' ? '' : chosen.phone || '');
                            setEditCustomerDocument(chosen.documentId || '');
                          }
                        }
                      }}
                      className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-medium"
                    >
                      <option value="">-- Usar / Crear cliente con los campos de abajo --</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.phone && c.phone !== 'N/A' ? `(${c.phone})` : ''} {c.documentId ? `- ${c.documentId}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombre Completo del Cliente *
                  </label>
                  <input
                    type="text"
                    required
                    value={editCustomerName}
                    onChange={(e) => {
                      setEditCustomerName(e.target.value);
                      setEditCustomerId('');
                    }}
                    placeholder="Ej. Edithson Ricardo Rondon Mendoza"
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Teléfono / WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={editCustomerPhone}
                      onChange={(e) => {
                        setEditCustomerPhone(e.target.value);
                        setEditCustomerId('');
                      }}
                      placeholder="Ej. 04141234567"
                      className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Cédula / RIF
                    </label>
                    <input
                      type="text"
                      value={editCustomerDocument}
                      onChange={(e) => {
                        setEditCustomerDocument(e.target.value);
                        setEditCustomerId('');
                      }}
                      placeholder="Ej. V-12345678"
                      className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 font-mono"
                    />
                  </div>
                </div>

                {(editPaymentType === 'CREDITO' ||
                  editPaymentType === 'APARTADO' ||
                  (editIsMixto && editSplits.some((s) => s.splitType === 'CREDITO'))) && (
                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold text-amber-950">
                        {editPaymentType === 'APARTADO'
                          ? 'Plazo de Apartado (Días)'
                          : 'Días de Crédito y Vencimiento'}
                      </span>
                      <div className="flex items-center gap-1 flex-wrap">
                        {[7, 15, 30, 45, 60].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => {
                              setEditCreditDays(String(d));
                              const base = new Date(editSaleModal.createdAt);
                              const localBase = new Date(base.getFullYear(), base.getMonth(), base.getDate());
                              localBase.setDate(localBase.getDate() + d);
                              const ymd = `${localBase.getFullYear()}-${String(localBase.getMonth() + 1).padStart(2, '0')}-${String(localBase.getDate()).padStart(2, '0')}`;
                              setEditCreditDueDate(ymd);
                            }}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono border cursor-pointer transition-colors ${
                              parseInt(editCreditDays, 10) === d
                                ? 'bg-amber-600 text-white border-amber-600'
                                : 'bg-white text-amber-950 border-amber-300 hover:bg-amber-100'
                            }`}
                          >
                            {d}d
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Días de Crédito
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={editCreditDays}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditCreditDays(val);
                            const n = parseInt(val, 10);
                            if (!Number.isNaN(n) && n >= 1) {
                              const base = new Date(editSaleModal.createdAt);
                              const localBase = new Date(base.getFullYear(), base.getMonth(), base.getDate());
                              localBase.setDate(localBase.getDate() + n);
                              const ymd = `${localBase.getFullYear()}-${String(localBase.getMonth() + 1).padStart(2, '0')}-${String(localBase.getDate()).padStart(2, '0')}`;
                              setEditCreditDueDate(ymd);
                            }
                          }}
                          className="w-full p-2.5 rounded-xl border border-amber-300 bg-white font-mono font-bold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          {editSaleModal.paymentType === 'APARTADO' ? 'Fecha Límite de Retiro' : 'Fecha de Vencimiento'}
                        </label>
                        <input
                          type="date"
                          value={editCreditDueDate}
                          onChange={(e) => {
                            const nextDate = e.target.value;
                            setEditCreditDueDate(nextDate);
                            const m = nextDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
                            if (m) {
                              const base = new Date(editSaleModal.createdAt);
                              const localBase = new Date(base.getFullYear(), base.getMonth(), base.getDate());
                              const due = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
                              const diff = Math.max(
                                1,
                                Math.round((due.getTime() - localBase.getTime()) / (1000 * 60 * 60 * 24))
                              );
                              setEditCreditDays(String(diff));
                            }
                          }}
                          className="w-full p-2.5 rounded-xl border border-amber-300 bg-white font-mono text-slate-900"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Notas
                  </label>
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Observación opcional..."
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50"
                  />
                </div>
              </div>
                  </div>
                </div>
              </div>

              {/* Barra inferior fija de guardado */}
              <div className="shrink-0 px-4 sm:px-5 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
                  <span className="font-bold text-slate-900">
                    Total: {formatUSD(effectiveEditTotal)}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-emerald-700">
                    {formatBs(effectiveEditTotal * editSaleRate)}
                  </span>
                  {editInventoryImpact.length > 0 && !isEditVoided && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-semibold text-amber-800">
                        {editInventoryImpact.length}{' '}
                        {editInventoryImpact.length === 1
                          ? 'producto ajustará inventario'
                          : 'productos ajustarán inventario'}
                      </span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setEditSaleModal(null)}
                    className="px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={editItems.length === 0}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Guardar Cambios y Sincronizar</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
        );
      })()}

      {/* Modal: Anular Factura */}
      {voidModalSale && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs z-[60] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full border border-amber-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-amber-600 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ban className="w-5 h-5 text-amber-100" />
                <div>
                  <h3 className="font-bold text-sm">Anular Factura</h3>
                  <span className="text-[11px] text-amber-100 font-mono">
                    {voidModalSale.invoiceNumber} · {voidModalSale.customerName}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVoidModalSale(null)}
                className="text-white/80 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmVoidSale} className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-1">
                <p className="font-bold">
                  Monto: {formatUSD(voidModalSale.total)} ({formatBs(voidModalSale.total * (voidModalSale.bcvRate || rate))})
                </p>
                <p className="text-[11px] text-amber-800">
                  La factura quedará marcada como <strong>ANULADA</strong> y no sumará en los ingresos ni cuentas pendientes por cobrar.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Motivo de anulación
                </label>
                <input
                  type="text"
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="Ej. Venta de prueba / no creada por mí"
                  autoFocus
                  className="w-full p-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <label
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                  voidRestoreStock
                    ? 'bg-emerald-50 border-emerald-300 hover:bg-emerald-100/70'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <input
                  type="checkbox"
                  checked={voidRestoreStock}
                  onChange={(e) => setVoidRestoreStock(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <div className="flex-1 min-w-0">
                  <span className="font-bold text-slate-900 block">
                    Devolver repuestos al inventario físico (Activado)
                  </span>
                  <span className="text-[11px] text-slate-600 block">
                    Al confirmar la anulación, estas cantidades volverán automáticamente al stock disponible en tu almacén y tienda.
                  </span>
                  {voidRestoreStock &&
                    (voidModalSale.items || []).filter((it) => !it.isService).length > 0 && (
                      <div className="mt-2 pt-2 border-t border-emerald-200 space-y-1 max-h-28 overflow-y-auto">
                        {(voidModalSale.items || [])
                          .filter((it) => !it.isService)
                          .map((it, idx) => (
                            <div
                              key={`${it.productId || it.sku || it.name}-${idx}`}
                              className="flex items-center justify-between gap-2 text-[11px] text-emerald-950"
                            >
                              <span className="truncate">{it.name}</span>
                              <span className="font-mono font-bold text-emerald-700 shrink-0">
                                +{it.quantity || 1}
                              </span>
                            </div>
                          ))}
                      </div>
                    )}
                </div>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setVoidModalSale(null)}
                  disabled={isProcessingVoid}
                  className="px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isProcessingVoid}
                  className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Ban className="w-4 h-4" />
                  <span>{isProcessingVoid ? 'Anulando...' : 'Confirmar Anulación'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Reactivar Factura Anulada */}
      {reactivateModalSale && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs z-[60] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full border border-emerald-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-emerald-600 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-emerald-100" />
                <div>
                  <h3 className="font-bold text-sm">Reactivar Factura</h3>
                  <span className="text-[11px] text-emerald-100 font-mono">
                    {reactivateModalSale.invoiceNumber} · {reactivateModalSale.customerName}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReactivateModalSale(null)}
                className="text-white/80 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-700">
                ¿Deseas reactivar la factura <strong className="font-mono">{reactivateModalSale.invoiceNumber}</strong> por{' '}
                <strong className="font-mono">{formatUSD(reactivateModalSale.total)}</strong> y restaurar su estado anterior en el sistema?
              </p>
              {reactivateModalSale.stockRestoredOnVoid && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                  Como el stock fue devuelto al anularla, al reactivar esta factura se descontarán nuevamente las unidades del inventario.
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setReactivateModalSale(null)}
                  disabled={isProcessingReactivate}
                  className="px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReactivateSale}
                  disabled={isProcessingReactivate}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{isProcessingReactivate ? 'Reactivando...' : 'Sí, Reactivar'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Rápido: Editar Envío, Agencia, Guía y Seguimiento MercadoLibre */}
      {mlLogisticsModalSale && (
        <div
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-[60] flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setMlLogisticsModalSale(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full border border-yellow-300 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 px-5 py-3.5 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#FFE600] text-slate-950 flex items-center justify-center shrink-0">
                  <Truck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm truncate">
                    Envío y Guía MercadoLibre · {mlLogisticsModalSale.invoiceNumber}
                  </h3>
                  <p className="text-[11px] text-slate-300 truncate">
                    {mlLogisticsModalSale.customerName} · {mlLogisticsModalSale.customerPhone}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMlLogisticsModalSale(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <MercadoLibreDeliveryManager
                sale={mlLogisticsModalSale}
                onUpdate={(updates) => {
                  const updated = updateSale(mlLogisticsModalSale.id, updates);
                  if (updated) {
                    setMlLogisticsModalSale(updated);
                    if (selectedSaleDetail?.id === updated.id) {
                      setSelectedSaleDetail(updated);
                    }
                    const nextMeta = getMercadoLibreDeliveryStatusMeta(updated);
                    showToast(`MercadoLibre #${updated.invoiceNumber}: ${nextMeta.headline}`);
                  }
                  return updated;
                }}
                onNotifyWhatsApp={(updatedSale) => {
                  handleNotifyMlDeliveryWhatsApp(updatedSale);
                }}
              />

              <div className="flex items-center justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setMlLogisticsModalSale(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
