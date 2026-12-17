import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Product,
  ProductVariant,
  Supplier,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchasePaymentRecord,
  PurchasePaymentCurrency,
  PurchaseOrderCurrencyCondition,
  TreasuryAccount,
  getProductCategories,
  formatProductWeight,
  getProductUnitInfo,
  productTracksInventory,
} from '../../types';
import {
  formatUSD,
  formatBs,
  buildPurchaseOrderDebtWhatsAppMessage,
  buildPurchaseOrderPaymentWhatsAppMessage,
} from '../../utils/whatsapp';
import {
  calculateProductPricing,
  calculatePurchaseFreight,
  getPurchaseFreightBaseTotalUSD,
  round2,
  round4,
} from '../../utils/pricing';
import { downloadPurchaseOrderPDF } from '../../utils/pdfInvoice';
import { getDisplayImageUrl, getProductImages } from '../../utils/imageUrl';
import {
  computeTotalVariantStock,
  doesProductVariantMatchQuery,
  formatProductVariantLabel,
  getProductDisplaySkuSummary,
  getProductVariantPriceRange,
  normalizeProductVariants,
  productHasVariants,
} from '../../utils/productVariants';
import {
  downloadPurchaseOrderTemplate,
  ParsedPOExcelItem,
  ParsedPOHeaderMetadata,
} from '../../utils/excelPurchaseOrder';
import { ImportPurchaseOrderExcelModal } from './ImportPurchaseOrderExcelModal';
import { ProductFormModal, ProductFormSaveMeta } from './ProductFormModal';
import {
  Truck,
  Plus,
  Search,
  PackageCheck,
  Clock,
  DollarSign,
  Coins,
  Building2,
  UserCheck,
  Phone,
  MessageSquare,
  FileDown,
  FileSpreadsheet,
  Download,
  UploadCloud,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  CreditCard,
  Banknote,
  Wallet,
  Receipt,
  PackagePlus,
  Eye,
  Check,
  Boxes,
  Layers,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  Lock,
} from 'lucide-react';

type ActiveTab = 'ordenes' | 'proveedores';
type OrderFilterMode =
  | 'TODAS'
  | 'POR_PAGAR'
  | 'PAGADAS'
  | 'POR_RECIBIR'
  | 'RECIBIDAS'
  | 'CREDITO'
  | 'CONTADO'
  | 'DIVISAS'
  | 'BS_BCV';

type ProductModalTarget =
  | { mode: 'new'; prefillName?: string; seq: number }
  | { mode: 'edit'; index: number; seq: number }
  | { mode: 'add_existing_variant'; product: Product; seq: number };

const roundPurchaseQty = (value: number): number =>
  Math.max(0.001, Math.round((Number(value) || 0) * 1000) / 1000);

const PAYMENT_CURRENCY_OPTIONS: Array<{
  currency: PurchasePaymentCurrency;
  label: string;
  sublabel: string;
  defaultMethod: string;
  subMethods?: string[];
}> = [
  {
    currency: 'DIVISAS',
    label: 'Divisas ($)',
    sublabel: 'Efectivo USD',
    defaultMethod: 'Divisas ($ Efectivo)',
  },
  {
    currency: 'USDT',
    label: 'USDT',
    sublabel: 'Binance Pay / Cripto',
    defaultMethod: 'USDT (Binance Pay)',
  },
  {
    currency: 'BS',
    label: 'Bolívares (Bs)',
    sublabel: 'Pago Móvil / Transf.',
    defaultMethod: 'Bolívares (Pago Móvil)',
    subMethods: [
      'Bolívares (Pago Móvil)',
      'Bolívares (Transferencia Bancaria)',
      'Bolívares (Punto de Venta)',
    ],
  },
];

export const PurchaseOrdersView: React.FC = () => {
  const {
    settings,
    products,
    addCategory,
    suppliers,
    addSupplier,
    updateSupplier,
    deleteSupplier,
    purchaseOrders,
    createPurchaseOrder,
    updatePurchaseOrder,
    deletePurchaseOrder,
    markPurchaseOrderReceived,
    recordPurchaseOrderPayment,
    updatePurchaseOrderPayment,
    deletePurchaseOrderPayment,
    treasuryAccounts,
    initializeDefaultTreasuryAccounts,
    totalSupplierDebtUSD,
    pendingReceptionOrdersCount,
    setWhatsappModalData,
    exchangeGap,
  } = useApp();

  const bcvRate = settings.bcvRate || 1;
  const usdtRate = exchangeGap.usdtRate;

  const suggestTreasuryAccountId = (currency: PurchasePaymentCurrency): string => {
    if (!treasuryAccounts || treasuryAccounts.length === 0) return '';
    if (currency === 'BS') {
      const bankBs = treasuryAccounts.find(
        (a) => a.currency === 'BS' && a.group === 'BANCO_NACIONAL'
      );
      const anyBs = treasuryAccounts.find((a) => a.currency === 'BS');
      return (bankBs || anyBs || treasuryAccounts[0])?.id || '';
    }
    if (currency === 'USDT') {
      const usdtAcc = treasuryAccounts.find(
        (a) =>
          a.currency === 'USDT' ||
          a.name.toLowerCase().includes('usdt') ||
          a.name.toLowerCase().includes('binance')
      );
      const walletAcc = treasuryAccounts.find((a) => a.group === 'BILLETERA_DIVISAS');
      return (usdtAcc || walletAcc || treasuryAccounts[0])?.id || '';
    }
    const cashUsd = treasuryAccounts.find(
      (a) => a.currency === 'USD' && a.group === 'EFECTIVO'
    );
    const anyUsd = treasuryAccounts.find((a) => a.currency === 'USD');
    return (cashUsd || anyUsd || treasuryAccounts[0])?.id || '';
  };

  const formatTreasuryAccountBalance = (acc: TreasuryAccount): string => {
    if (acc.currency === 'BS') {
      return `${formatBs(acc.nativeBalance || 0)} (~${formatUSD(acc.balanceUSD || 0)})`;
    }
    if (acc.currency === 'USDT') {
      return `${(acc.nativeBalance || 0).toLocaleString('es-VE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} USDT`;
    }
    return formatUSD(acc.nativeBalance || 0);
  };

  const [activeTab, setActiveTab] = useState<ActiveTab>('ordenes');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<OrderFilterMode>('TODAS');
  const [supplierFilterId, setSupplierFilterId] = useState<string>('ALL');
  const [supplierSearchTerm, setSupplierSearchTerm] = useState('');

  // Supplier Modal State
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [supCode, setSupCode] = useState('');
  const [supName, setSupName] = useState('');
  const [supRif, setSupRif] = useState('');
  const [supVendorName, setSupVendorName] = useState('');
  const [supVendorPhone, setSupVendorPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supNotes, setSupNotes] = useState('');
  const [supError, setSupError] = useState<string | null>(null);

  // Order Create / Edit Modal State
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<PurchaseOrder | null>(null);
  const [ordOrderNumber, setOrdOrderNumber] = useState('');
  const [ordCreatedDate, setOrdCreatedDate] = useState(new Date().toISOString().split('T')[0]);
  const [ordBcvRate, setOrdBcvRate] = useState<string>(String(settings.bcvRate || 1));
  const [ordSupplierId, setOrdSupplierId] = useState('');
  const [ordSupplierInvoice, setOrdSupplierInvoice] = useState('');
  const [ordItems, setOrdItems] = useState<PurchaseOrderItem[]>([]);
  const [ordPaymentType, setOrdPaymentType] = useState<'CONTADO' | 'CREDITO'>('CREDITO');
  const [ordCurrencyCondition, setOrdCurrencyCondition] = useState<PurchaseOrderCurrencyCondition>('DIVISAS');
  const [ordCreditDays, setOrdCreditDays] = useState<number>(15);
  const [ordCreditDueDate, setOrdCreditDueDate] = useState<string>('');
  const [ordReceivedStatus, setOrdReceivedStatus] = useState<'PENDIENTE' | 'RECIBIDA'>('PENDIENTE');
  const [ordReceivedDate, setOrdReceivedDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [ordApplyStock, setOrdApplyStock] = useState<boolean>(true);
  const [ordSyncInventoryDelta, setOrdSyncInventoryDelta] = useState<boolean>(true);
  const [ordDeclaredInvoiceTotalUSD, setOrdDeclaredInvoiceTotalUSD] = useState<string>('');
  const [ordHasFreight, setOrdHasFreight] = useState<boolean>(false);
  const [ordFreightAmountUSD, setOrdFreightAmountUSD] = useState<string>('');
  const [ordPaymentOption, setOrdPaymentOption] = useState<'PENDIENTE' | 'ABONO' | 'PAGADO'>('PENDIENTE');
  const [ordInitialPaidUSD, setOrdInitialPaidUSD] = useState<string>('');
  const [ordPayCurrency, setOrdPayCurrency] = useState<PurchasePaymentCurrency>('DIVISAS');
  const [ordPayMethod, setOrdPayMethod] = useState<string>('Divisas ($ Efectivo)');
  const [ordPayReference, setOrdPayReference] = useState<string>('');
  const [ordPayTreasuryAccountId, setOrdPayTreasuryAccountId] = useState<string>('');
  const [ordPayments, setOrdPayments] = useState<PurchasePaymentRecord[]>([]);
  const [ordNotes, setOrdNotes] = useState<string>('');
  const [ordNotifyVendorOnSave, setOrdNotifyVendorOnSave] = useState<boolean>(false);
  const [ordError, setOrdError] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  // Product picker inside Order Modal
  const [partSearch, setPartSearch] = useState('');
  const [productModalTarget, setProductModalTarget] = useState<ProductModalTarget | null>(null);
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [isImportExcelModalOpen, setIsImportExcelModalOpen] = useState(false);

  // Inline quick supplier creation inside Order Modal
  const [showQuickSupplierForm, setShowQuickSupplierForm] = useState(false);
  const [qSupCode, setQSupCode] = useState('');
  const [qSupName, setQSupName] = useState('');
  const [qSupVendorName, setQSupVendorName] = useState('');
  const [qSupVendorPhone, setQSupVendorPhone] = useState('');

  // Abono / Payment Modal State
  const [paymentModalOrder, setPaymentModalOrder] = useState<PurchaseOrder | null>(null);
  const [abonoAmountUSD, setAbonoAmountUSD] = useState<string>('');
  const [abonoCurrency, setAbonoCurrency] = useState<PurchasePaymentCurrency>('DIVISAS');
  const [abonoMethod, setAbonoMethod] = useState<string>('Divisas ($ Efectivo)');
  const [abonoReference, setAbonoReference] = useState<string>('');
  const [abonoNotes, setAbonoNotes] = useState<string>('');
  const [abonoTreasuryAccountId, setAbonoTreasuryAccountId] = useState<string>('');
  const [abonoNotifyVendor, setAbonoNotifyVendor] = useState<boolean>(true);
  const [abonoError, setAbonoError] = useState<string | null>(null);

  // Edit Existing Payment / Abono Modal State
  const [editingPaymentTarget, setEditingPaymentTarget] = useState<{
    order: PurchaseOrder;
    payment: PurchasePaymentRecord;
  } | null>(null);
  const [editPayDate, setEditPayDate] = useState<string>('');
  const [editPayAmountUSD, setEditPayAmountUSD] = useState<string>('');
  const [editPayAmountBs, setEditPayAmountBs] = useState<string>('');
  const [editPayBcvRate, setEditPayBcvRate] = useState<number>(bcvRate);
  const [editPayCurrency, setEditPayCurrency] = useState<PurchasePaymentCurrency>('DIVISAS');
  const [editPayMethod, setEditPayMethod] = useState<string>('Divisas ($ Efectivo)');
  const [editPayReference, setEditPayReference] = useState<string>('');
  const [editPayNotes, setEditPayNotes] = useState<string>('');
  const [editPayTreasuryAccountId, setEditPayTreasuryAccountId] = useState<string>('');
  const [editPayError, setEditPayError] = useState<string | null>(null);
  const [confirmDeleteEditPay, setConfirmDeleteEditPay] = useState<boolean>(false);

  // Mark Received Modal State
  const [receiveModalOrder, setReceiveModalOrder] = useState<PurchaseOrder | null>(null);
  const [receiveModalDate, setReceiveModalDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [receiveModalApplyStock, setReceiveModalApplyStock] = useState<boolean>(true);

  // Detail / Payment History Modal State
  const [detailOrder, setDetailOrder] = useState<PurchaseOrder | null>(null);

  // Confirm Delete Modal
  const [confirmDelete, setConfirmDelete] = useState<
    | { type: 'order'; id: string; label: string }
    | { type: 'supplier'; id: string; label: string }
    | null
  >(null);

  // KPI Metrics
  const kpiStats = useMemo(() => {
    const totalOrderedUSD = purchaseOrders.reduce((s, o) => s + (o.totalUSD || 0), 0);
    const totalPaidUSD = purchaseOrders.reduce((s, o) => s + (o.paidAmountUSD || 0), 0);
    const creditPendingCount = purchaseOrders.filter(
      (o) => Math.max(0, o.totalUSD - (o.paidAmountUSD || 0)) > 0.01
    ).length;

    const todayStr = new Date().toISOString().split('T')[0];
    const overdueCount = purchaseOrders.filter((o) => {
      const rem = Math.max(0, o.totalUSD - (o.paidAmountUSD || 0));
      return rem > 0.01 && o.paymentType === 'CREDITO' && o.creditDueDate && o.creditDueDate < todayStr;
    }).length;

    return {
      totalOrderedUSD,
      totalPaidUSD,
      creditPendingCount,
      overdueCount,
    };
  }, [purchaseOrders]);

  // Alphabetical inventory list for adding parts to purchase order
  const filteredInventoryProducts = useMemo(() => {
    const q = partSearch.trim().toLowerCase();
    const sorted = [...products].sort((a, b) =>
      a.name.localeCompare(b.name, 'es', { sensitivity: 'base', numeric: true })
    );
    if (!q) return sorted.slice(0, 12);
    return sorted
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q) ||
          (p.brand || '').toLowerCase().includes(q) ||
          getProductCategories(p).some((c) => c.toLowerCase().includes(q)) ||
          doesProductVariantMatchQuery(p, q)
      )
      .slice(0, 20);
  }, [products, partSearch]);

  // Filtered purchase orders
  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return purchaseOrders.filter((po) => {
      if (supplierFilterId !== 'ALL' && po.supplierId !== supplierFilterId) return false;

      const remaining = Math.max(0, po.totalUSD - (po.paidAmountUSD || 0));
      if (filterMode === 'POR_PAGAR' && remaining <= 0.01) return false;
      if (filterMode === 'PAGADAS' && remaining > 0.01) return false;
      if (filterMode === 'POR_RECIBIR' && po.receivedStatus !== 'PENDIENTE') return false;
      if (filterMode === 'RECIBIDAS' && po.receivedStatus !== 'RECIBIDA') return false;
      if (filterMode === 'CREDITO' && po.paymentType !== 'CREDITO') return false;
      if (filterMode === 'CONTADO' && po.paymentType !== 'CONTADO') return false;
      if (filterMode === 'DIVISAS' && (po.paymentCurrencyCondition || 'DIVISAS') !== 'DIVISAS') return false;
      if (filterMode === 'BS_BCV' && po.paymentCurrencyCondition !== 'BS_BCV') return false;

      if (!q) return true;
      const inItems = po.items.some(
        (it) =>
          it.name.toLowerCase().includes(q) || (it.sku || '').toLowerCase().includes(q)
      );
      return (
        po.orderNumber.toLowerCase().includes(q) ||
        (po.supplierInvoiceNumber || '').toLowerCase().includes(q) ||
        po.supplierCode.toLowerCase().includes(q) ||
        po.supplierName.toLowerCase().includes(q) ||
        po.vendorName.toLowerCase().includes(q) ||
        po.vendorPhone.toLowerCase().includes(q) ||
        inItems
      );
    });
  }, [purchaseOrders, searchTerm, filterMode, supplierFilterId]);

  // Filtered suppliers
  const toggleOrderExpanded = (poId: string) => {
    setExpandedOrderIds((prev) => ({
      ...prev,
      [poId]: !prev[poId],
    }));
  };

  const allFilteredOrdersExpanded =
    filteredOrders.length > 0 && filteredOrders.every((po) => Boolean(expandedOrderIds[po.id]));

  const handleToggleAllOrdersExpanded = () => {
    if (allFilteredOrdersExpanded) {
      setExpandedOrderIds({});
    } else {
      const next: Record<string, boolean> = {};
      filteredOrders.forEach((po) => {
        next[po.id] = true;
      });
      setExpandedOrderIds(next);
    }
  };

  const filteredSuppliers = useMemo(() => {
    const q = supplierSearchTerm.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.vendorName.toLowerCase().includes(q) ||
        s.vendorPhone.toLowerCase().includes(q) ||
        (s.rif || '').toLowerCase().includes(q)
    );
  }, [suppliers, supplierSearchTerm]);

  const computeSuggestedDueDate = (days: number): string => {
    const d = new Date();
    d.setDate(d.getDate() + Math.max(1, days || 15));
    return d.toISOString().split('T')[0];
  };

  const suggestNextSupplierCode = (): string => {
    let maxNum = suppliers.length;
    suppliers.forEach((s) => {
      const m = (s.code || '').match(/(\d+)$/);
      if (m) {
        const parsed = parseInt(m[1], 10);
        if (!isNaN(parsed) && parsed > maxNum) maxNum = parsed;
      }
    });
    return `PROV-${String(maxNum + 1).padStart(3, '0')}`;
  };

  // --- SUPPLIER MODAL HANDLERS ---
  const openNewSupplierModal = () => {
    setEditingSupplier(null);
    setSupCode(suggestNextSupplierCode());
    setSupName('');
    setSupRif('');
    setSupVendorName('');
    setSupVendorPhone('');
    setSupEmail('');
    setSupAddress('');
    setSupNotes('');
    setSupError(null);
    setIsSupplierModalOpen(true);
  };

  const openEditSupplierModal = (sup: Supplier) => {
    setEditingSupplier(sup);
    setSupCode(sup.code);
    setSupName(sup.name);
    setSupRif(sup.rif || '');
    setSupVendorName(sup.vendorName);
    setSupVendorPhone(sup.vendorPhone);
    setSupEmail(sup.email || '');
    setSupAddress(sup.address || '');
    setSupNotes(sup.notes || '');
    setSupError(null);
    setIsSupplierModalOpen(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    setSupError(null);
    const trimmedCode = supCode.trim().toUpperCase();
    const trimmedName = supName.trim();
    const trimmedVendor = supVendorName.trim();
    const trimmedPhone = supVendorPhone.trim();

    if (!trimmedCode || !trimmedName || !trimmedVendor || !trimmedPhone) {
      setSupError('Código, Nombre del proveedor, Vendedor y Teléfono del vendedor son obligatorios.');
      return;
    }

    const duplicateCode = suppliers.find(
      (s) => s.code.trim().toUpperCase() === trimmedCode && s.id !== editingSupplier?.id
    );
    if (duplicateCode) {
      setSupError(`Ya existe un proveedor con el código ${trimmedCode} (${duplicateCode.name}).`);
      return;
    }

    if (editingSupplier) {
      updateSupplier(editingSupplier.id, {
        code: trimmedCode,
        name: trimmedName,
        rif: supRif.trim() || undefined,
        vendorName: trimmedVendor,
        vendorPhone: trimmedPhone,
        email: supEmail.trim() || undefined,
        address: supAddress.trim() || undefined,
        notes: supNotes.trim() || undefined,
      });
    } else {
      addSupplier({
        code: trimmedCode,
        name: trimmedName,
        rif: supRif.trim() || undefined,
        vendorName: trimmedVendor,
        vendorPhone: trimmedPhone,
        email: supEmail.trim() || undefined,
        address: supAddress.trim() || undefined,
        notes: supNotes.trim() || undefined,
      });
    }
    setIsSupplierModalOpen(false);
  };

  // --- ORDER MODAL HANDLERS ---
  const openNewOrderModal = (preselectedSupplierId?: string) => {
    setEditingOrder(null);
    setOrdOrderNumber('');
    setOrdCreatedDate(new Date().toISOString().split('T')[0]);
    setOrdBcvRate(String(settings.bcvRate || 1));
    setOrdSupplierId(preselectedSupplierId || suppliers[0]?.id || '');
    setOrdSupplierInvoice('');
    setOrdItems([]);
    setOrdPaymentType('CREDITO');
    setOrdCurrencyCondition('DIVISAS');
    setOrdCreditDays(15);
    setOrdCreditDueDate(computeSuggestedDueDate(15));
    setOrdReceivedStatus('PENDIENTE');
    setOrdReceivedDate(new Date().toISOString().split('T')[0]);
    setOrdApplyStock(true);
    setOrdSyncInventoryDelta(true);
    setOrdDeclaredInvoiceTotalUSD('');
    setOrdHasFreight(false);
    setOrdFreightAmountUSD('');
    setOrdPaymentOption('PENDIENTE');
    setOrdInitialPaidUSD('');
    setOrdPayCurrency('DIVISAS');
    setOrdPayMethod('Divisas ($ Efectivo)');
    setOrdPayReference('');
    setOrdPayTreasuryAccountId(suggestTreasuryAccountId('DIVISAS'));
    setOrdPayments([]);
    setOrdNotes('');
    setOrdNotifyVendorOnSave(true);
    setOrdError(null);
    setPartSearch('');
    setProductModalTarget(null);
    setIsImportExcelModalOpen(false);
    setShowQuickSupplierForm(suppliers.length === 0);
    setQSupCode(suggestNextSupplierCode());
    setQSupName('');
    setQSupVendorName('');
    setQSupVendorPhone('');
    setIsOrderModalOpen(true);
  };

  const openEditOrderModal = (po: PurchaseOrder) => {
    setEditingOrder(po);
    setOrdOrderNumber(po.orderNumber || '');
    setOrdCreatedDate(
      po.createdAt ? po.createdAt.split('T')[0] : new Date().toISOString().split('T')[0]
    );
    setOrdBcvRate(String(po.bcvRate || settings.bcvRate || 1));
    setOrdSupplierId(po.supplierId);
    setOrdSupplierInvoice(po.supplierInvoiceNumber || '');
    setOrdItems(
      po.items.map((it) => ({
        ...it,
        categories: Array.isArray(it.categories) ? [...it.categories] : undefined,
        modelCategories: Array.isArray(it.modelCategories) ? [...it.modelCategories] : undefined,
        imageUrls: Array.isArray(it.imageUrls) ? [...it.imageUrls] : undefined,
        wholesaleTiers: Array.isArray(it.wholesaleTiers)
          ? it.wholesaleTiers.map((t) => ({ ...t }))
          : undefined,
        variants: Array.isArray(it.variants) ? it.variants.map((v) => ({ ...v })) : undefined,
      }))
    );
    setOrdPaymentType(po.paymentType);
    setOrdCurrencyCondition(po.paymentCurrencyCondition || 'DIVISAS');
    setOrdCreditDays(po.creditDays || 15);
    setOrdCreditDueDate(po.creditDueDate || computeSuggestedDueDate(po.creditDays || 15));
    setOrdReceivedStatus(po.receivedStatus);
    setOrdReceivedDate(po.receivedDate || new Date().toISOString().split('T')[0]);
    setOrdApplyStock(!po.stockApplied);
    setOrdSyncInventoryDelta(true);
    setOrdDeclaredInvoiceTotalUSD(
      po.declaredInvoiceTotalUSD && Number(po.declaredInvoiceTotalUSD) > 0
        ? String(po.declaredInvoiceTotalUSD)
        : ''
    );
    const hasSavedFreight = Boolean(po.hasFreight && Number(po.freightAmountUSD) > 0);
    setOrdHasFreight(hasSavedFreight);
    setOrdFreightAmountUSD(hasSavedFreight ? String(po.freightAmountUSD) : '');
    setOrdPaymentOption(
      po.paymentStatus === 'PAGADO'
        ? 'PAGADO'
        : po.paymentStatus === 'PARCIAL'
        ? 'ABONO'
        : 'PENDIENTE'
    );
    setOrdInitialPaidUSD(po.paidAmountUSD ? String(po.paidAmountUSD) : '');
    setOrdPayCurrency(po.initialPaymentCurrency || 'DIVISAS');
    setOrdPayMethod(po.initialPaymentMethod || 'Divisas ($ Efectivo)');
    setOrdPayReference('');
    setOrdPayments((po.payments || []).map((p) => ({ ...p })));
    setOrdNotes(po.notes || '');
    setOrdNotifyVendorOnSave(false);
    setOrdError(null);
    setPartSearch('');
    setProductModalTarget(null);
    setIsImportExcelModalOpen(false);
    setShowQuickSupplierForm(false);
    setIsOrderModalOpen(true);
  };

  const handleAddEditPayment = (prefillAmountUSD?: number) => {
    const rateNum = Math.max(0.01, parseFloat(ordBcvRate) || bcvRate || 1);
    const currentPaid = ordPayments.reduce((s, p) => s + (Number(p.amountUSD) || 0), 0);
    const remaining = Math.max(0, Math.round((ordTotalUSD - currentPaid) * 100) / 100);
    const amount =
      prefillAmountUSD !== undefined
        ? Math.round(Math.max(0, prefillAmountUSD) * 100) / 100
        : remaining > 0
        ? remaining
        : 0;
    const defaultIsBs = ordCurrencyCondition === 'BS_BCV';
    const currencyCategory: PurchasePaymentCurrency = defaultIsBs ? 'BS' : 'DIVISAS';
    const paymentMethod = defaultIsBs ? 'Bolívares (Pago Móvil)' : 'Divisas ($ Efectivo)';
    const suggestedAccId = suggestTreasuryAccountId(currencyCategory);
    const suggestedAcc = treasuryAccounts.find((a) => a.id === suggestedAccId);
    setOrdPayments((prev) => [
      ...prev,
      {
        id: `popay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: new Date().toISOString(),
        amountUSD: amount,
        amountBs: Math.round(amount * rateNum * 100) / 100,
        bcvRate: rateNum,
        currencyCategory,
        paymentMethod,
        reference: '',
        notes: amount >= remaining - 0.01 && remaining > 0 ? 'Pago total de orden' : 'Abono editado',
        treasuryAccountId: suggestedAcc?.id,
        treasuryAccountName: suggestedAcc?.name,
      },
    ]);
  };

  const handleUpdateEditPayment = (
    idx: number,
    patch: Partial<PurchasePaymentRecord>
  ) => {
    const fallbackRate = Math.max(0.01, parseFloat(ordBcvRate) || bcvRate || 1);
    setOrdPayments((prev) =>
      prev.map((p, i) => {
        if (i !== idx) return p;
        const next: PurchasePaymentRecord = { ...p, ...patch };
        const nextAmount = Math.max(0, Number(next.amountUSD) || 0);
        const nextRate = Number(next.bcvRate) > 0 ? Number(next.bcvRate) : fallbackRate;
        next.amountUSD = nextAmount;
        next.bcvRate = nextRate;
        if ('amountUSD' in patch || 'bcvRate' in patch) {
          next.amountBs = Math.round(nextAmount * nextRate * 100) / 100;
        }
        return next;
      })
    );
  };

  const handleRemoveEditPayment = (idx: number) => {
    setOrdPayments((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleExcelOrderImported = ({
    items,
    headerMetadata,
    applyHeaderMetadata,
    mode,
  }: {
    items: ParsedPOExcelItem[];
    headerMetadata: ParsedPOHeaderMetadata | null;
    applyHeaderMetadata: boolean;
    mode: 'append' | 'replace';
  }) => {
    // Register any custom categories brought from Excel so dropdowns reflect them immediately
    items.forEach((it) => {
      if (it.category && it.category.trim()) {
        addCategory(it.category.trim());
      }
    });

    const cleanItems: PurchaseOrderItem[] = items.map(
      ({ rowNumber: _rowNumber, matchStatus: _matchStatus, ...item }) => ({
        ...item,
      })
    );

    if (mode === 'replace') {
      setOrdItems(cleanItems);
    } else {
      setOrdItems((prev) => {
        const next = [...prev];
        cleanItems.forEach((incoming) => {
          const matchIdx = next.findIndex(
            (existing) =>
              (incoming.productId && existing.productId === incoming.productId) ||
              (incoming.sku &&
                existing.sku &&
                existing.sku.trim().toUpperCase() === incoming.sku.trim().toUpperCase())
          );
          if (matchIdx >= 0) {
            const existing = next[matchIdx];
            const nextQty = existing.quantity + incoming.quantity;
            const nextCost =
              incoming.unitCostUSD >= 0 ? incoming.unitCostUSD : existing.unitCostUSD;
            next[matchIdx] = {
              ...existing,
              quantity: nextQty,
              unitCostUSD: nextCost,
              salePriceUSD:
                incoming.salePriceUSD && incoming.salePriceUSD > 0
                  ? incoming.salePriceUSD
                  : existing.salePriceUSD,
              totalCostUSD: Math.round(nextQty * nextCost * 100) / 100,
            };
          } else {
            next.push(incoming);
          }
        });
        return next;
      });
    }

    if (applyHeaderMetadata && headerMetadata) {
      if (headerMetadata.supplierId) {
        setOrdSupplierId(headerMetadata.supplierId);
      }
      if (headerMetadata.supplierInvoiceNumber) {
        setOrdSupplierInvoice(headerMetadata.supplierInvoiceNumber);
      }
      if (headerMetadata.paymentType) {
        setOrdPaymentType(headerMetadata.paymentType);
        if (!editingOrder) {
          setOrdPaymentOption(headerMetadata.paymentType === 'CONTADO' ? 'PAGADO' : 'PENDIENTE');
        }
      }
      if (headerMetadata.paymentCurrencyCondition) {
        setOrdCurrencyCondition(headerMetadata.paymentCurrencyCondition);
        if (!editingOrder) {
          if (headerMetadata.paymentCurrencyCondition === 'BS_BCV') {
            setOrdPayCurrency('BS');
            setOrdPayMethod('Bolívares (Pago Móvil)');
          } else {
            setOrdPayCurrency('DIVISAS');
            setOrdPayMethod('Divisas ($ Efectivo)');
          }
        }
      }
      if (headerMetadata.creditDays && headerMetadata.creditDays > 0) {
        setOrdCreditDays(headerMetadata.creditDays);
        setOrdCreditDueDate(computeSuggestedDueDate(headerMetadata.creditDays));
      }
      if (headerMetadata.receivedStatus) {
        setOrdReceivedStatus(headerMetadata.receivedStatus);
      }
      if (headerMetadata.receivedDate) {
        setOrdReceivedDate(headerMetadata.receivedDate);
      }
      if (headerMetadata.notes) {
        setOrdNotes(headerMetadata.notes);
      }
    }

    setOrdError(null);
    setProductModalTarget(null);
  };

  const handleAddInventoryProductToOrder = (prod: Product) => {
    const existingIdx = ordItems.findIndex((it) => it.productId === prod.id);
    const hasVars = productHasVariants(prod);
    if (existingIdx >= 0) {
      const existingItem = ordItems[existingIdx];
      const existingItemHasVars = Boolean(
        existingItem.hasVariants &&
          Array.isArray(existingItem.variants) &&
          existingItem.variants.length > 0
      );
      if (hasVars || existingItemHasVars) {
        setProductModalTarget({ mode: 'edit', index: existingIdx, seq: Date.now() });
        return;
      }
      setOrdItems((prev) =>
        prev.map((it, i) => {
          if (i !== existingIdx) return it;
          const nextQty = roundPurchaseQty((Number(it.quantity) || 0) + 1);
          return {
            ...it,
            quantity: nextQty,
            totalCostUSD: round2(nextQty * it.unitCostUSD),
          };
        })
      );
      return;
    }

    if (hasVars) {
      setProductModalTarget({ mode: 'add_existing_variant', product: prod, seq: Date.now() });
      return;
    }

    const activeBcv = parseFloat(ordBcvRate) > 0 ? parseFloat(ordBcvRate) : bcvRate;
    const pricing = calculateProductPricing(prod, activeBcv, usdtRate);
    const unitCost =
      pricing.referenceCostUSD > 0 ? pricing.referenceCostUSD : Number(prod.costPrice) || 0;
    const prodCats = getProductCategories(prod);
    const prodImages = getProductImages(prod, false);

    setOrdItems((prev) => [
      ...prev,
      {
        id: `poi-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        productId: prod.id,
        sku: prod.sku,
        barcode: prod.barcode || '',
        name: prod.name,
        category: String(prodCats[0] || prod.category),
        categories: prodCats,
        description: prod.description || '',
        brand: prod.brand || '',
        compatibility: prod.compatibility || '',
        modelCategories: Array.isArray(prod.modelCategories) ? [...prod.modelCategories] : [],
        warehouseLocation: prod.warehouseLocation || '',
        weight: typeof prod.weight === 'number' && prod.weight > 0 ? prod.weight : undefined,
        weightUnit:
          typeof prod.weight === 'number' && prod.weight > 0 ? prod.weightUnit || 'kg' : undefined,
        unitOfMeasure: prod.unitOfMeasure || 'UNIDAD',
        tracksInventory: prod.tracksInventory !== false,
        productionTimeLabel: prod.productionTimeLabel,
        productionTimeNote: prod.productionTimeNote,
        imageUrl: prodImages[0] || '',
        imageUrls: prodImages,
        quantity: 1,
        unitCostUSD: unitCost,
        costCurrencyOrigin: 'DIVISAS',
        costPriceBs: round2(unitCost * usdtRate),
        referenceCostUSD: unitCost,
        salePriceUSD: Number(prod.salePrice) || 0,
        salePriceRefUSD: pricing.salePriceRefUSD,
        salePriceBsBcv: pricing.salePriceBsBcv,
        targetProfitPct: prod.targetProfitPct,
        minStock: prod.minStock ?? 2,
        wholesaleTiers: Array.isArray(prod.wholesaleTiers)
          ? prod.wholesaleTiers.map((t) => ({ ...t }))
          : [],
        hasVariants: false,
        variants: [],
        totalCostUSD: round2(unitCost),
        applyFreight: true,
        isNewProduct: false,
      },
    ]);
  };

  const productModalData = useMemo(() => {
    const closed = {
      isOpen: false,
      isEditing: false,
      initialProduct: null as Partial<Product> | null,
      excludeProductId: null as string | null,
      extraReservedSkus: [] as Array<{ sku: string; name: string }>,
      extraReservedBarcodes: [] as Array<{ barcode: string; name: string }>,
      initialPurchaseQuantity: 1,
      initialApplyFreight: true,
      existingWarehouseStockHint: undefined as number | undefined,
      existingVariantStockById: undefined as Record<string, number> | undefined,
      sessionKey: 'closed',
    };
    if (!productModalTarget) return closed;

    const excludeRowIdx =
      productModalTarget.mode === 'edit'
        ? productModalTarget.index
        : productModalTarget.mode === 'add_existing_variant'
        ? ordItems.findIndex((it) => it.productId === productModalTarget.product.id)
        : -1;

    const extraReservedSkus: Array<{ sku: string; name: string }> = [];
    const extraReservedBarcodes: Array<{ barcode: string; name: string }> = [];
    ordItems.forEach((row, idx) => {
      if (idx === excludeRowIdx) return;
      const rowHasVars = Boolean(
        row.hasVariants && Array.isArray(row.variants) && row.variants.length > 0
      );
      if (rowHasVars) {
        row.variants!.forEach((v) => {
          const vLabel = formatProductVariantLabel(v);
          const displayName = vLabel ? `${row.name} (${vLabel})` : row.name;
          if (v.sku && v.sku.trim()) {
            extraReservedSkus.push({ sku: v.sku.trim(), name: displayName });
          }
          if (v.barcode && v.barcode.trim()) {
            extraReservedBarcodes.push({ barcode: v.barcode.trim(), name: displayName });
          }
        });
      } else {
        if (row.sku && row.sku.trim()) {
          extraReservedSkus.push({ sku: row.sku.trim(), name: row.name });
        }
        if (row.barcode && row.barcode.trim()) {
          extraReservedBarcodes.push({ barcode: row.barcode.trim(), name: row.name });
        }
      }
    });

    if (productModalTarget.mode === 'new') {
      const prefill = productModalTarget.prefillName?.trim();
      return {
        ...closed,
        isOpen: true,
        isEditing: false,
        initialProduct: prefill ? { name: prefill, stock: 1 } : null,
        extraReservedSkus,
        extraReservedBarcodes,
        initialPurchaseQuantity: 1,
        sessionKey: `new-${productModalTarget.seq}`,
      };
    }

    if (productModalTarget.mode === 'add_existing_variant') {
      const prod = productModalTarget.product;
      const normVars = normalizeProductVariants(prod.variants);
      const stockMap: Record<string, number> = {};
      normVars.forEach((v) => {
        stockMap[v.id] = Number(v.stock) || 0;
      });
      const draftVars = normVars.map((v) => ({
        ...v,
        stock: normVars.length === 1 ? 1 : 0,
      }));
      return {
        ...closed,
        isOpen: true,
        isEditing: false,
        initialProduct: {
          ...prod,
          hasVariants: true,
          variants: draftVars,
          stock: computeTotalVariantStock(draftVars),
        },
        excludeProductId: prod.id,
        extraReservedSkus,
        extraReservedBarcodes,
        initialPurchaseQuantity: 1,
        initialApplyFreight:
          excludeRowIdx >= 0 ? ordItems[excludeRowIdx]?.applyFreight !== false : true,
        existingVariantStockById: stockMap,
        sessionKey: `addvar-${prod.id}-${productModalTarget.seq}`,
      };
    }

    const it = ordItems[productModalTarget.index];
    if (!it) return closed;

    const existingProd = it.productId ? products.find((p) => p.id === it.productId) : undefined;
    const stockMap: Record<string, number> | undefined =
      existingProd && productHasVariants(existingProd)
        ? Object.fromEntries(
            normalizeProductVariants(existingProd.variants).map((v) => [v.id, Number(v.stock) || 0])
          )
        : undefined;

    const mergedImages = Array.isArray(it.imageUrls)
      ? it.imageUrls
      : it.imageUrl && it.imageUrl.trim()
      ? [it.imageUrl.trim()]
      : existingProd
      ? getProductImages(existingProd, false)
      : [];

    const mergedCats =
      Array.isArray(it.categories) && it.categories.length > 0
        ? it.categories
        : it.category
        ? [it.category]
        : existingProd
        ? getProductCategories(existingProd)
        : undefined;

    const mergedWeight =
      it.weight !== undefined ? (it.weight > 0 ? it.weight : undefined) : existingProd?.weight;
    const mergedWeightUnit =
      mergedWeight !== undefined ? it.weightUnit || existingProd?.weightUnit || 'kg' : undefined;

    const hasExplicitItemVariants = Array.isArray(it.variants) && it.variants.length > 0;
    let mergedHasVariants = false;
    let mergedVariants: ProductVariant[] = [];
    if (hasExplicitItemVariants) {
      mergedHasVariants = true;
      mergedVariants = normalizeProductVariants(it.variants);
    } else if (it.hasVariants === false) {
      mergedHasVariants = false;
    } else if (it.hasVariants === undefined && existingProd && productHasVariants(existingProd)) {
      mergedHasVariants = true;
      const existingVars = normalizeProductVariants(existingProd.variants);
      mergedVariants = existingVars.map((v) => ({
        ...v,
        stock: existingVars.length === 1 ? Math.max(0, Number(it.quantity) || 0) : 0,
      }));
    }

    const tracksInv =
      it.tracksInventory !== undefined
        ? it.tracksInventory
        : existingProd
        ? productTracksInventory(existingProd)
        : true;
    const originalUnitCost = Math.max(0, Number(it.unitCostUSD) || 0);

    return {
      isOpen: true,
      isEditing: true,
      initialProduct: {
        id: existingProd?.id || '',
        sku: it.sku ?? existingProd?.sku ?? '',
        barcode: it.barcode ?? existingProd?.barcode ?? '',
        name: it.name,
        category: mergedCats?.[0] || it.category || existingProd?.category,
        categories: mergedCats,
        description: it.description !== undefined ? it.description : existingProd?.description || '',
        brand: it.brand !== undefined ? it.brand : existingProd?.brand || '',
        compatibility:
          it.compatibility !== undefined ? it.compatibility : existingProd?.compatibility || '',
        modelCategories: Array.isArray(it.modelCategories)
          ? it.modelCategories
          : existingProd?.modelCategories,
        warehouseLocation:
          it.warehouseLocation !== undefined
            ? it.warehouseLocation
            : existingProd?.warehouseLocation || '',
        weight: mergedWeight,
        weightUnit: mergedWeightUnit,
        unitOfMeasure: it.unitOfMeasure || existingProd?.unitOfMeasure || 'UNIDAD',
        tracksInventory: tracksInv,
        productionTimeLabel: it.productionTimeLabel ?? existingProd?.productionTimeLabel,
        productionTimeNote: it.productionTimeNote ?? existingProd?.productionTimeNote,
        costPrice: originalUnitCost,
        costCurrencyOrigin: 'DIVISAS' as const,
        costPriceBs: round2(originalUnitCost * usdtRate),
        referenceCostUSD: originalUnitCost,
        salePrice: it.salePriceUSD !== undefined ? it.salePriceUSD : existingProd?.salePrice ?? 0,
        salePriceRefUSD:
          it.salePriceRefUSD !== undefined ? it.salePriceRefUSD : existingProd?.salePriceRefUSD,
        salePriceBsBcv:
          it.salePriceBsBcv !== undefined ? it.salePriceBsBcv : existingProd?.salePriceBsBcv,
        targetProfitPct: it.targetProfitPct ?? existingProd?.targetProfitPct,
        stock:
          mergedHasVariants && tracksInv
            ? computeTotalVariantStock(mergedVariants)
            : Math.max(0, Number(it.quantity) || 1),
        minStock: it.minStock ?? existingProd?.minStock ?? 2,
        imageUrl: mergedImages[0] || '',
        imageUrls: mergedImages,
        wholesaleTiers: Array.isArray(it.wholesaleTiers)
          ? it.wholesaleTiers
          : existingProd?.wholesaleTiers,
        hasVariants: mergedHasVariants,
        variants: mergedVariants,
      },
      excludeProductId: existingProd?.id || null,
      extraReservedSkus,
      extraReservedBarcodes,
      initialPurchaseQuantity: Math.max(0.001, Number(it.quantity) || 1),
      initialApplyFreight: it.applyFreight !== false,
      existingWarehouseStockHint:
        existingProd && !mergedHasVariants && tracksInv
          ? Number(existingProd.stock) || 0
          : undefined,
      existingVariantStockById: stockMap,
      sessionKey: `edit-${it.id || productModalTarget.index}-${productModalTarget.seq}`,
    };
  }, [productModalTarget, ordItems, products, usdtRate]);

  const handleSaveProductFromModal = (
    payload: Omit<Product, 'id'>,
    meta: ProductFormSaveMeta
  ) => {
    if (!productModalTarget) return;

    let existingItem: PurchaseOrderItem | undefined;
    let existingProd: Product | undefined;
    let productId: string | undefined;
    let isNewProduct = true;

    if (productModalTarget.mode === 'edit') {
      existingItem = ordItems[productModalTarget.index];
      if (!existingItem) {
        setProductModalTarget(null);
        return;
      }
      productId = existingItem.productId;
      isNewProduct = existingItem.isNewProduct ?? !existingItem.productId;
      existingProd = productId ? products.find((p) => p.id === productId) : undefined;
    } else if (productModalTarget.mode === 'add_existing_variant') {
      existingProd = productModalTarget.product;
      productId = existingProd.id;
      isNewProduct = false;
      existingItem = ordItems.find((it) => it.productId === productId);
    }

    const hadExistingWeight = Boolean(
      existingProd && typeof existingProd.weight === 'number' && existingProd.weight > 0
    );
    const hasPayloadWeight = typeof payload.weight === 'number' && payload.weight > 0;
    const nextWeight = hasPayloadWeight ? payload.weight : hadExistingWeight ? 0 : undefined;
    const nextWeightUnit = hasPayloadWeight ? payload.weightUnit || 'kg' : undefined;

    const activeBcv = parseFloat(ordBcvRate) > 0 ? parseFloat(ordBcvRate) : bcvRate;
    const hasVars = Boolean(
      payload.hasVariants && Array.isArray(payload.variants) && payload.variants.length > 0
    );
    const cleanVariants = hasVars ? payload.variants!.map((v) => ({ ...v })) : [];
    const tracksInv = payload.tracksInventory !== false;

    let quantity: number;
    let unitCostUSD: number;
    let totalCostUSD: number;
    if (hasVars && tracksInv) {
      quantity = computeTotalVariantStock(cleanVariants);
      totalCostUSD = round2(
        cleanVariants.reduce(
          (sum, v) =>
            sum + Math.max(0, Number(v.stock) || 0) * Math.max(0, Number(v.costPrice) || 0),
          0
        )
      );
      unitCostUSD = quantity > 0 ? round4(totalCostUSD / quantity) : round2(payload.costPrice || 0);
    } else {
      quantity = roundPurchaseQty(meta.purchaseQuantity || payload.stock || 1);
      unitCostUSD = round2(payload.costPrice || 0);
      totalCostUSD = round2(quantity * unitCostUSD);
    }

    const cleanImages = Array.isArray(payload.imageUrls)
      ? payload.imageUrls
      : payload.imageUrl
      ? [payload.imageUrl]
      : [];
    const cleanCats =
      Array.isArray(payload.categories) && payload.categories.length > 0
        ? payload.categories
        : [payload.category];
    const saleBsBcv =
      payload.salePriceBsBcv !== undefined
        ? payload.salePriceBsBcv
        : round2((Number(payload.salePrice) || 0) * activeBcv);

    const nextItem: PurchaseOrderItem = {
      id: existingItem?.id || `poi-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      productId,
      sku: payload.sku,
      barcode: payload.barcode || '',
      name: payload.name,
      category: String(cleanCats[0] || payload.category),
      categories: cleanCats,
      description: payload.description || '',
      brand: payload.brand || '',
      compatibility: payload.compatibility || '',
      modelCategories: Array.isArray(payload.modelCategories) ? [...payload.modelCategories] : [],
      warehouseLocation: payload.warehouseLocation || '',
      weight: nextWeight,
      weightUnit: nextWeightUnit,
      unitOfMeasure: payload.unitOfMeasure || 'UNIDAD',
      tracksInventory: tracksInv,
      productionTimeLabel: payload.productionTimeLabel,
      productionTimeNote: payload.productionTimeNote,
      imageUrl: cleanImages[0] || '',
      imageUrls: cleanImages,
      quantity,
      unitCostUSD,
      costCurrencyOrigin: 'DIVISAS',
      costPriceBs: round2(unitCostUSD * usdtRate),
      referenceCostUSD: round2(payload.costPrice || unitCostUSD),
      salePriceUSD: Number(payload.salePrice) || 0,
      salePriceRefUSD: payload.salePriceRefUSD,
      salePriceBsBcv: saleBsBcv,
      targetProfitPct: payload.targetProfitPct,
      minStock: payload.minStock ?? 2,
      wholesaleTiers: Array.isArray(payload.wholesaleTiers)
        ? payload.wholesaleTiers.map((t) => ({ ...t }))
        : [],
      hasVariants: hasVars,
      variants: cleanVariants,
      totalCostUSD,
      applyFreight: meta.applyFreight !== undefined ? meta.applyFreight : existingItem?.applyFreight ?? true,
      isNewProduct,
    };

    if (productModalTarget.mode === 'edit') {
      const targetIdx = productModalTarget.index;
      setOrdItems((prev) => prev.map((it, i) => (i === targetIdx ? nextItem : it)));
    } else if (productModalTarget.mode === 'add_existing_variant' && productId) {
      setOrdItems((prev) => {
        const existingIdx = prev.findIndex((it) => it.productId === productId);
        if (existingIdx >= 0) {
          return prev.map((it, i) => (i === existingIdx ? nextItem : it));
        }
        return [...prev, nextItem];
      });
    } else {
      setOrdItems((prev) => [...prev, nextItem]);
      if (productModalTarget.mode === 'new' && productModalTarget.prefillName) {
        setPartSearch('');
      }
    }

    setProductModalTarget(null);
  };

  const handleUpdateOrderItem = (
    idx: number,
    field:
      | 'quantity'
      | 'unitCostUSD'
      | 'salePriceUSD'
      | 'salePriceRefUSD'
      | 'name'
      | 'sku'
      | 'barcode'
      | 'category'
      | 'brand'
      | 'compatibility'
      | 'warehouseLocation'
      | 'minStock'
      | 'description',
    rawValue: string
  ) => {
    const activeBcv = parseFloat(ordBcvRate) > 0 ? parseFloat(ordBcvRate) : bcvRate;
    setOrdItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;

        if (field === 'quantity' || field === 'unitCostUSD') {
          const num = parseFloat(rawValue);
          const qty = field === 'quantity' ? roundPurchaseQty(num || 1) : it.quantity;
          const cost = field === 'unitCostUSD' ? Math.max(0, num || 0) : it.unitCostUSD;
          return {
            ...it,
            quantity: qty,
            unitCostUSD: cost,
            costCurrencyOrigin: 'DIVISAS',
            costPriceBs: round2(cost * usdtRate),
            referenceCostUSD: round2(cost),
            totalCostUSD: round2(qty * cost),
          };
        }

        if (field === 'salePriceRefUSD') {
          const refUsd = Math.max(0, parseFloat(rawValue) || 0);
          const nextBs = round2(refUsd * usdtRate);
          const nextUsdBcv = activeBcv > 0 ? round2(nextBs / activeBcv) : refUsd;
          return {
            ...it,
            salePriceRefUSD: refUsd,
            salePriceBsBcv: nextBs,
            salePriceUSD: nextUsdBcv,
          };
        }

        if (field === 'salePriceUSD') {
          const num = parseFloat(rawValue);
          const usdBcv = isNaN(num) ? 0 : Math.max(0, num);
          const nextBs = round2(usdBcv * activeBcv);
          const nextRefUsd = usdtRate > 0 ? round2(nextBs / usdtRate) : usdBcv;
          return {
            ...it,
            salePriceUSD: usdBcv,
            salePriceBsBcv: nextBs,
            salePriceRefUSD: nextRefUsd,
          };
        }
        if (field === 'minStock') {
          const num = parseInt(rawValue, 10);
          return {
            ...it,
            minStock: isNaN(num) ? 0 : Math.max(0, num),
          };
        }
        return {
          ...it,
          [field]: rawValue,
        };
      })
    );
  };

  const handleQuickCreateSupplier = () => {
    const code = qSupCode.trim().toUpperCase() || suggestNextSupplierCode();
    const name = qSupName.trim();
    const vendorName = qSupVendorName.trim();
    const vendorPhone = qSupVendorPhone.trim();
    if (!name || !vendorName || !vendorPhone) {
      setOrdError('Para guardar el proveedor rápido ingresa Empresa, Vendedor y Teléfono.');
      return;
    }
    const created = addSupplier({ code, name, vendorName, vendorPhone });
    setOrdSupplierId(created.id);
    setShowQuickSupplierForm(false);
    setOrdError(null);
  };

  const ordTotalUSD = useMemo(
    () =>
      Math.round(
        ordItems.reduce((sum, it) => sum + (Number(it.totalCostUSD) || 0), 0) * 100
      ) / 100,
    [ordItems]
  );

  const ordDeclaredInvoiceTotalNum = useMemo(() => {
    const parsed = parseFloat(ordDeclaredInvoiceTotalUSD);
    return Number.isFinite(parsed) && parsed > 0 ? round2(parsed) : 0;
  }, [ordDeclaredInvoiceTotalUSD]);

  const ordFreightAmountNum = useMemo(() => {
    const parsed = parseFloat(ordFreightAmountUSD);
    return Number.isFinite(parsed) && parsed > 0 ? round2(parsed) : 0;
  }, [ordFreightAmountUSD]);

  const ordFreightBaseUSD = useMemo(
    () => getPurchaseFreightBaseTotalUSD(ordDeclaredInvoiceTotalNum, ordTotalUSD),
    [ordDeclaredInvoiceTotalNum, ordTotalUSD]
  );

  const ordFreightInfo = useMemo(
    () => calculatePurchaseFreight(ordHasFreight, ordFreightAmountNum, ordFreightBaseUSD),
    [ordHasFreight, ordFreightAmountNum, ordFreightBaseUSD]
  );

  const handleSaveOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setOrdError(null);

    if (!ordSupplierId) {
      setOrdError('Debes seleccionar o agregar un proveedor.');
      return;
    }
    if (ordItems.length === 0) {
      setOrdError('Agrega al menos un repuesto a la orden de compra.');
      return;
    }
    if (ordHasFreight && ordFreightAmountNum <= 0) {
      setOrdError('Ingresa el monto del flete mayor a $0.00 o desmarca la casilla de flete.');
      return;
    }
    if (ordApplyStock && (!editingOrder || !editingOrder.stockApplied)) {
      const missingSalePrice = ordItems.find((it) => {
        if (it.hasVariants && Array.isArray(it.variants) && it.variants.length > 0) {
          return it.variants.some((v) => !(Number(v.salePrice) > 0));
        }
        return it.salePriceUSD === undefined || Number(it.salePriceUSD) <= 0;
      });
      if (missingSalePrice) {
        setOrdError(
          `Ingresa un Precio de Venta ($ USD) mayor a $0.00 para "${missingSalePrice.name}" antes de ingresarlo al inventario.`
        );
        return;
      }
    }

    const paidAmount =
      ordPaymentOption === 'PAGADO'
        ? ordTotalUSD
        : ordPaymentOption === 'ABONO'
        ? Math.min(ordTotalUSD, Math.max(0, parseFloat(ordInitialPaidUSD) || 0))
        : 0;

    if (editingOrder) {
      const parsedBcv = parseFloat(ordBcvRate);
      const nextBcvRate = !isNaN(parsedBcv) && parsedBcv > 0 ? parsedBcv : editingOrder.bcvRate || bcvRate;
      const originalDatePart = editingOrder.createdAt ? editingOrder.createdAt.split('T')[0] : '';
      const nextCreatedAt =
        ordCreatedDate && ordCreatedDate !== originalDatePart
          ? `${ordCreatedDate}T12:00:00.000Z`
          : editingOrder.createdAt;

      const updated = updatePurchaseOrder(editingOrder.id, {
        orderNumber: ordOrderNumber.trim() || editingOrder.orderNumber,
        createdAt: nextCreatedAt,
        bcvRate: nextBcvRate,
        supplierId: ordSupplierId,
        supplierInvoiceNumber: ordSupplierInvoice.trim() || undefined,
        items: ordItems,
        paymentType: ordPaymentType,
        paymentCurrencyCondition: ordCurrencyCondition,
        creditDays: ordPaymentType === 'CREDITO' ? ordCreditDays : undefined,
        creditDueDate: ordPaymentType === 'CREDITO' ? ordCreditDueDate : undefined,
        receivedStatus: ordReceivedStatus,
        receivedDate: ordReceivedStatus === 'RECIBIDA' ? ordReceivedDate : undefined,
        applyStockToInventory: ordApplyStock,
        syncInventoryDelta: ordSyncInventoryDelta,
        declaredInvoiceTotalUSD: ordDeclaredInvoiceTotalNum > 0 ? ordDeclaredInvoiceTotalNum : 0,
        hasFreight: ordHasFreight,
        freightAmountUSD: ordHasFreight ? ordFreightAmountNum : 0,
        payments: ordPayments,
        initialPaymentCurrency: ordPayCurrency,
        initialPaymentMethod: ordPayMethod,
        notes: ordNotes.trim() || undefined,
      });
      setIsOrderModalOpen(false);
      setProductModalTarget(null);
      if (updated) {
        if (detailOrder?.id === updated.id) {
          setDetailOrder(updated);
        }
        setSaveFeedback(
          `Orden #${updated.orderNumber} actualizada correctamente${
            editingOrder.stockApplied && ordSyncInventoryDelta
              ? ' (inventario sincronizado)'
              : ''
          }.`
        );
        window.setTimeout(() => setSaveFeedback(null), 4500);
        if (ordNotifyVendorOnSave) {
          triggerWhatsAppDebtNotification(updated);
        }
      }
      return;
    }

    const created = createPurchaseOrder({
      supplierId: ordSupplierId,
      supplierInvoiceNumber: ordSupplierInvoice.trim() || undefined,
      items: ordItems,
      paymentType: ordPaymentType,
      paymentCurrencyCondition: ordCurrencyCondition,
      creditDays: ordPaymentType === 'CREDITO' ? ordCreditDays : undefined,
      creditDueDate: ordPaymentType === 'CREDITO' ? ordCreditDueDate : undefined,
      isPaidImmediately: ordPaymentOption === 'PAGADO',
      initialPaidUSD: paidAmount,
      initialPaymentCurrency: ordPayCurrency,
      initialPaymentMethod: ordPayMethod,
      initialPaymentReference: ordPayReference.trim() || undefined,
      initialTreasuryAccountId:
        ordPaymentOption !== 'PENDIENTE' && paidAmount > 0.009
          ? ordPayTreasuryAccountId || undefined
          : undefined,
      receivedStatus: ordReceivedStatus,
      receivedDate: ordReceivedStatus === 'RECIBIDA' ? ordReceivedDate : undefined,
      applyStockToInventory: ordApplyStock,
      declaredInvoiceTotalUSD: ordDeclaredInvoiceTotalNum > 0 ? ordDeclaredInvoiceTotalNum : undefined,
      hasFreight: ordHasFreight,
      freightAmountUSD: ordHasFreight ? ordFreightAmountNum : 0,
      notes: ordNotes.trim() || undefined,
    });

    setIsOrderModalOpen(false);
    setProductModalTarget(null);
    if (created) {
      const firstPay = created.payments?.[0];
      if (firstPay?.deductedFromTreasury && firstPay.treasuryAccountName) {
        setSaveFeedback(
          `Orden #${created.orderNumber} registrada y pago inicial descontado de Tesorería (${firstPay.treasuryAccountName}).`
        );
        window.setTimeout(() => setSaveFeedback(null), 5000);
      }
      if (ordNotifyVendorOnSave) {
        triggerWhatsAppDebtNotification(created);
      }
    }
  };

  // --- WHATSAPP TRIGGERS ---
  const triggerWhatsAppDebtNotification = (order: PurchaseOrder) => {
    const { message, url } = buildPurchaseOrderDebtWhatsAppMessage(order, settings);
    const remaining = Math.max(0, order.totalUSD - (order.paidAmountUSD || 0));
    setWhatsappModalData({
      title:
        remaining > 0.01
          ? `Enviar Factura / Deuda PDF al Vendedor (#${order.orderNumber})`
          : `Enviar Comprobante de Orden PDF al Vendedor (#${order.orderNumber})`,
      message,
      url,
      phone: order.vendorPhone,
      recipientName: `${order.vendorName} (${order.supplierName})`,
      isSupplier: true,
      purchaseOrder: order,
    });
  };

  // --- ABONO MODAL HANDLERS ---
  const openPaymentModal = (order: PurchaseOrder) => {
    const remaining = Math.max(0, Math.round((order.totalUSD - (order.paidAmountUSD || 0)) * 100) / 100);
    const defaultIsBs = order.paymentCurrencyCondition === 'BS_BCV';
    const initialCurrency: PurchasePaymentCurrency = defaultIsBs ? 'BS' : 'DIVISAS';
    setPaymentModalOrder(order);
    setAbonoAmountUSD(remaining > 0 ? remaining.toFixed(2) : '');
    setAbonoCurrency(initialCurrency);
    setAbonoMethod(defaultIsBs ? 'Bolívares (Pago Móvil)' : 'Divisas ($ Efectivo)');
    setAbonoReference('');
    setAbonoNotes('');
    setAbonoTreasuryAccountId(suggestTreasuryAccountId(initialCurrency));
    setAbonoNotifyVendor(true);
    setAbonoError(null);
  };

  const handleConfirmAbono = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalOrder) return;
    setAbonoError(null);

    const amount = parseFloat(abonoAmountUSD);
    if (isNaN(amount) || amount <= 0) {
      setAbonoError('Ingresa un monto de abono válido mayor a $0.00.');
      return;
    }

    const res = recordPurchaseOrderPayment(paymentModalOrder.id, {
      amountUSD: amount,
      currencyCategory: abonoCurrency,
      paymentMethod: abonoMethod,
      reference: abonoReference.trim() || undefined,
      notes: abonoNotes.trim() || undefined,
      treasuryAccountId: abonoTreasuryAccountId || undefined,
    });

    if (!res) {
      setAbonoError('No se pudo registrar el abono.');
      return;
    }

    setPaymentModalOrder(null);
    if (detailOrder?.id === res.updatedOrder.id) {
      setDetailOrder(res.updatedOrder);
    }

    if (res.treasuryAccount) {
      setSaveFeedback(
        `Abono de ${formatUSD(res.paymentRecord.amountUSD)} registrado y descontado de Tesorería (${res.treasuryAccount.name}).`
      );
      window.setTimeout(() => setSaveFeedback(null), 5000);
    } else {
      setSaveFeedback(
        `Abono de ${formatUSD(res.paymentRecord.amountUSD)} registrado en Orden #${res.updatedOrder.orderNumber}.`
      );
      window.setTimeout(() => setSaveFeedback(null), 4000);
    }

    if (abonoNotifyVendor) {
      const { message, url } = buildPurchaseOrderPaymentWhatsAppMessage(
        res.updatedOrder,
        res.paymentRecord,
        settings,
        res.totalSupplierDebtAfterUSD
      );
      setWhatsappModalData({
        title: `Notificar Abono al Vendedor (#${res.updatedOrder.orderNumber})`,
        message,
        url,
        phone: res.updatedOrder.vendorPhone,
        recipientName: `${res.updatedOrder.vendorName} (${res.updatedOrder.supplierName})`,
        isSupplier: true,
        purchaseOrder: res.updatedOrder,
      });
    }
  };

  // --- EDIT EXISTING PAYMENT / ABONO MODAL HANDLERS ---
  const openEditPaymentModal = (order: PurchaseOrder, payment: PurchasePaymentRecord) => {
    const payRate = Number(payment.bcvRate) > 0 ? Number(payment.bcvRate) : bcvRate || 1;
    const payDateStr = payment.date
      ? payment.date.split('T')[0]
      : new Date().toISOString().split('T')[0];
    setEditingPaymentTarget({ order, payment });
    setEditPayDate(payDateStr);
    setEditPayAmountUSD(String(payment.amountUSD));
    setEditPayBcvRate(payRate);
    setEditPayAmountBs(
      (payment.amountBs && payment.amountBs > 0
        ? payment.amountBs
        : Math.round(payment.amountUSD * payRate * 100) / 100
      ).toFixed(2)
    );
    setEditPayCurrency(payment.currencyCategory || 'DIVISAS');
    setEditPayMethod(payment.paymentMethod || 'Divisas ($ Efectivo)');
    setEditPayReference(payment.reference || '');
    setEditPayNotes(payment.notes || '');
    // If already linked to a Treasury account, keep it; if not yet deducted, pre-suggest the matching account so linking takes 1 click
    const currentLinkedId =
      payment.deductedFromTreasury && payment.treasuryAccountId
        ? payment.treasuryAccountId
        : '';
    setEditPayTreasuryAccountId(
      currentLinkedId || suggestTreasuryAccountId(payment.currencyCategory || 'DIVISAS')
    );
    setEditPayError(null);
    setConfirmDeleteEditPay(false);
  };

  const handleSaveEditedPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPaymentTarget) return;
    setEditPayError(null);

    const amountUSD = parseFloat(editPayAmountUSD);
    if (isNaN(amountUSD) || amountUSD <= 0) {
      setEditPayError('Ingresa un monto válido en USD mayor a $0.00.');
      return;
    }

    const parsedBs = parseFloat(editPayAmountBs);
    const amountBs =
      !isNaN(parsedBs) && parsedBs > 0
        ? Math.round(parsedBs * 100) / 100
        : Math.round(amountUSD * (editPayBcvRate || bcvRate || 1) * 100) / 100;

    const { order, payment } = editingPaymentTarget;
    const nextDateIso = editPayDate ? `${editPayDate}T12:00:00.000Z` : payment.date;

    const res = updatePurchaseOrderPayment(order.id, payment.id, {
      date: nextDateIso,
      amountUSD,
      amountBs,
      bcvRate: editPayBcvRate || bcvRate || 1,
      currencyCategory: editPayCurrency,
      paymentMethod: editPayMethod,
      reference: editPayReference.trim() || undefined,
      notes: editPayNotes.trim() || undefined,
      treasuryAccountId: editPayTreasuryAccountId,
    });

    if (!res) {
      setEditPayError('No se pudo actualizar el abono.');
      return;
    }

    setEditingPaymentTarget(null);
    if (detailOrder?.id === res.updatedOrder.id) {
      setDetailOrder(res.updatedOrder);
    }

    if (res.paymentRecord.deductedFromTreasury && res.paymentRecord.treasuryAccountName) {
      setSaveFeedback(
        `Abono actualizado en Orden #${res.updatedOrder.orderNumber} y descontado en Tesorería desde "${res.paymentRecord.treasuryAccountName}".`
      );
    } else {
      setSaveFeedback(
        `Abono actualizado en Orden #${res.updatedOrder.orderNumber} (sin descuento en Tesorería).`
      );
    }
    window.setTimeout(() => setSaveFeedback(null), 5500);
  };

  const handleDeleteEditedPayment = () => {
    if (!editingPaymentTarget) return;
    const { order, payment } = editingPaymentTarget;
    const updatedOrder = deletePurchaseOrderPayment(order.id, payment.id);
    setEditingPaymentTarget(null);
    setConfirmDeleteEditPay(false);
    if (updatedOrder && detailOrder?.id === updatedOrder.id) {
      setDetailOrder(updatedOrder);
    }
    if (updatedOrder) {
      setSaveFeedback(
        `Abono eliminado de la Orden #${updatedOrder.orderNumber}${
          payment.deductedFromTreasury ? ' y saldo devuelto a Tesorería' : ''
        }.`
      );
      window.setTimeout(() => setSaveFeedback(null), 5000);
    }
  };

  // --- RECEIVE MERCHANDISE HANDLER ---
  const openReceiveModal = (order: PurchaseOrder) => {
    setReceiveModalOrder(order);
    setReceiveModalDate(new Date().toISOString().split('T')[0]);
    setReceiveModalApplyStock(!order.stockApplied);
  };

  const handleConfirmReceive = () => {
    if (!receiveModalOrder) return;
    const updated = markPurchaseOrderReceived(
      receiveModalOrder.id,
      receiveModalDate,
      receiveModalApplyStock
    );
    setReceiveModalOrder(null);
    if (updated && detailOrder?.id === updated.id) {
      setDetailOrder(updated);
    }
  };

  const renderCurrencyIcon = (cat: PurchasePaymentCurrency) => {
    if (cat === 'DIVISAS') return <Banknote className="w-3.5 h-3.5 text-emerald-600" />;
    if (cat === 'USDT') return <Coins className="w-3.5 h-3.5 text-amber-500" />;
    return <CreditCard className="w-3.5 h-3.5 text-blue-600" />;
  };

  const getDaysUntilDue = (dueDate?: string): { label: string; tone: 'danger' | 'warn' | 'ok' } | null => {
    if (!dueDate) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(`${dueDate}T00:00:00`);
    const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return { label: `Vencida hace ${Math.abs(diffDays)}d`, tone: 'danger' };
    if (diffDays === 0) return { label: 'Vence HOY', tone: 'danger' };
    if (diffDays <= 5) return { label: `Vence en ${diffDays}d`, tone: 'warn' };
    return { label: `Vence ${dueDate}`, tone: 'ok' };
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center shadow-xs">
              <Truck className="w-5 h-5" />
            </div>
            <span>Órdenes de Compra &amp; Proveedores</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Registra compras a crédito o de contado, recepción de mercancía, abonos en Divisas / USDT / Bolívares y notifica al vendedor por WhatsApp con PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openNewSupplierModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-semibold text-xs rounded-xl shadow-2xs transition-colors cursor-pointer"
          >
            <Building2 className="w-4 h-4 text-amber-600" />
            <span>+ Nuevo Proveedor</span>
          </button>

          <button
            type="button"
            onClick={() => openNewOrderModal()}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 text-amber-400" />
            <span>Nueva Orden de Compra</span>
          </button>
        </div>
      </div>

      {/* Save confirmation toast banner */}
      {saveFeedback && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{saveFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveFeedback(null)}
            className="p-1 text-emerald-700 hover:bg-emerald-100 rounded-lg cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Deuda Total Proveedores</span>
            <DollarSign className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-2">
            {formatUSD(totalSupplierDebtUSD)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Saldo pendiente en órdenes activas
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Órdenes por Pagar</span>
            <Clock className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-2">
            {kpiStats.creditPendingCount}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {kpiStats.overdueCount > 0 ? (
              <span className="text-rose-600 font-semibold">
                {kpiStats.overdueCount} vencida(s) por cobrar
              </span>
            ) : (
              <span>Créditos y pagos pendientes</span>
            )}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Mercancía por Recibir</span>
            <PackageCheck className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-2">
            {pendingReceptionOrdersCount}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Órdenes esperando llegada a taller
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Total Comprado / Pagado</span>
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-2">
            {formatUSD(kpiStats.totalOrderedUSD)}
          </p>
          <p className="text-xs font-mono text-emerald-700 font-semibold mt-0.5">
            Abonado: {formatUSD(kpiStats.totalPaidUSD)}
          </p>
        </div>
      </div>

      {/* Tabs Switcher */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('ordenes')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
            activeTab === 'ordenes'
              ? 'border-amber-500 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Órdenes de Compra</span>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-mono font-bold">
            {purchaseOrders.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('proveedores')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
            activeTab === 'proveedores'
              ? 'border-amber-500 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Proveedores y Vendedores</span>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-mono font-bold">
            {suppliers.length}
          </span>
        </button>
      </div>

      {/* TAB 1: ÓRDENES DE COMPRA */}
      {activeTab === 'ordenes' && (
        <div className="space-y-4">
          {/* Filters Toolbar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            <div className="relative flex-1 min-w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por Nº orden, factura, código proveedor, vendedor o repuesto..."
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={supplierFilterId}
                onChange={(e) => setSupplierFilterId(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="ALL">Todos los proveedores</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{s.code}] {s.name}
                  </option>
                ))}
              </select>

              <select
                value={filterMode}
                onChange={(e) => setFilterMode(e.target.value as OrderFilterMode)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="TODAS">Estado: Todas</option>
                <option value="POR_PAGAR">Por Pagar (Con Deuda)</option>
                <option value="PAGADAS">Pagadas 100%</option>
                <option value="POR_RECIBIR">Mercancía por Recibir</option>
                <option value="RECIBIDAS">Mercancía Recibida</option>
                <option value="CREDITO">Solo A Crédito</option>
                <option value="CONTADO">Solo De Contado</option>
                <option value="DIVISAS">Pago en Divisas ($)</option>
                <option value="BS_BCV">Pago en Bs a BCV</option>
              </select>

              {filteredOrders.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleAllOrdersExpanded}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  title={
                    allFilteredOrdersExpanded
                      ? 'Plegar todas las órdenes de compra'
                      : 'Desplegar todas las órdenes de compra'
                  }
                >
                  {allFilteredOrdersExpanded ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>Plegar todas</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>Desplegar todas</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Orders List */}
          {filteredOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Truck className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                {purchaseOrders.length === 0
                  ? 'Aún no hay órdenes de compra registradas'
                  : 'No hay órdenes que coincidan con el filtro'}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Registra proveedores con su código y vendedor, y luego crea órdenes de compra para controlar crédito, llegada de mercancía y abonos en Divisas, USDT o Bolívares.
              </p>
              {purchaseOrders.length === 0 && (
                <button
                  type="button"
                  onClick={() => openNewOrderModal()}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-amber-400" />
                  <span>Crear primera orden de compra</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredOrders.map((po) => {
                const remainingUSD = Math.max(
                  0,
                  Math.round((po.totalUSD - (po.paidAmountUSD || 0)) * 100) / 100
                );
                const isBsBcv = po.paymentCurrencyCondition === 'BS_BCV';
                const dueInfo =
                  po.paymentType === 'CREDITO' && remainingUSD > 0.01
                    ? getDaysUntilDue(po.creditDueDate)
                    : null;
                const isExpanded = Boolean(expandedOrderIds[po.id]);
                const totalUnits = po.items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);

                return (
                  <div
                    key={po.id}
                    className={`bg-white rounded-2xl border shadow-2xs transition-colors overflow-hidden ${
                      isExpanded
                        ? 'border-amber-300 ring-1 ring-amber-200/60'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {/* Compact Collapsible Summary Row */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleOrderExpanded(po.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleOrderExpanded(po.id);
                        }
                      }}
                      className={`px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 cursor-pointer select-none transition-colors ${
                        isExpanded ? 'bg-slate-50/90 border-b border-slate-200' : 'hover:bg-slate-50/60'
                      }`}
                    >
                      {/* Left: Toggle Icon + Key Order Identifiers */}
                      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                        <span
                          className={`mt-0.5 sm:mt-0 w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                            isExpanded
                              ? 'bg-slate-900 text-amber-400 border-slate-900'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                          aria-hidden="true"
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </span>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-xs sm:text-sm text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                              #{po.orderNumber}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-mono text-[11px] font-bold">
                              {po.supplierCode}
                            </span>
                            <span className="font-bold text-xs sm:text-sm text-slate-900 truncate max-w-[220px] sm:max-w-[320px]">
                              {po.supplierName}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500">
                              · {po.items.length} {po.items.length === 1 ? 'repuesto' : 'repuestos'} ({totalUnits} uds)
                            </span>
                            <span className="text-[11px] text-slate-400">
                              · {new Date(po.createdAt).toLocaleDateString('es-VE')}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                po.paymentType === 'CREDITO'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-900 text-amber-400'
                              }`}
                            >
                              {po.paymentType === 'CREDITO'
                                ? `CRÉDITO (${po.creditDays || 15}d)`
                                : 'CONTADO'}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                isBsBcv
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {isBsBcv ? 'Bs a BCV' : 'Divisas ($)'}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md inline-flex items-center gap-1 ${
                                po.receivedStatus === 'RECIBIDA'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-indigo-100 text-indigo-800'
                              }`}
                            >
                              {po.receivedStatus === 'RECIBIDA' ? (
                                <>
                                  <PackageCheck className="w-3 h-3" />
                                  <span>Recibida</span>
                                </>
                              ) : (
                                <>
                                  <Clock className="w-3 h-3" />
                                  <span>Por llegar</span>
                                </>
                              )}
                            </span>
                            {dueInfo && (
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                  dueInfo.tone === 'danger'
                                    ? 'bg-rose-100 text-rose-700'
                                    : dueInfo.tone === 'warn'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {dueInfo.label}
                              </span>
                            )}
                            {po.supplierInvoiceNumber && (
                              <span className="font-mono text-[10px] font-semibold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                Fact: #{po.supplierInvoiceNumber}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Compact Financial Summary & Quick Actions */}
                      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pl-10 lg:pl-0 shrink-0">
                        <div className="flex items-center gap-3 text-right">
                          <div>
                            <span className="block text-[10px] uppercase font-semibold text-slate-400">
                              Total
                            </span>
                            <span className="font-mono font-bold text-xs sm:text-sm text-slate-900 tabular-nums">
                              {formatUSD(po.totalUSD)}
                            </span>
                          </div>
                          <div className="border-l border-slate-200 pl-3">
                            {remainingUSD > 0.01 ? (
                              <>
                                <span className="block text-[10px] uppercase font-semibold text-amber-700">
                                  Saldo
                                </span>
                                <span className="font-mono font-extrabold text-xs sm:text-sm text-amber-700 tabular-nums">
                                  {formatUSD(remainingUSD)}
                                </span>
                              </>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                PAGADO
                              </span>
                            )}
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {remainingUSD > 0.01 && (
                            <button
                              type="button"
                              onClick={() => openPaymentModal(po)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer shadow-2xs"
                              title="Registrar abono o pago a esta orden"
                            >
                              <DollarSign className="w-3.5 h-3.5" />
                              <span>Abonar</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleOrderExpanded(po.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
                          >
                            <span>{isExpanded ? 'Plegar' : 'Detalles'}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Expanded Full Details */}
                    {isExpanded && (
                      <div className="p-4 sm:p-5 flex flex-col xl:flex-row xl:items-start justify-between gap-4">
                        {/* Left Column: Vendor, Parts & Payments */}
                        <div className="space-y-3 flex-1 min-w-0">
                          {/* Supplier & Vendor Details */}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
                            <div className="flex items-center gap-1 text-slate-600">
                              <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                              <span>
                                Vendedor: <strong>{po.vendorName}</strong>
                              </span>
                            </div>
                            <div className="flex items-center gap-1 font-mono text-slate-600">
                              <Phone className="w-3.5 h-3.5 text-emerald-600" />
                              <span>{po.vendorPhone}</span>
                            </div>
                            {po.receivedStatus === 'RECIBIDA' && po.receivedDate && (
                              <span className="text-emerald-700 font-medium">
                                Llegó: {po.receivedDate}
                              </span>
                            )}
                            {po.stockApplied && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                                ✓ Stock sumado
                              </span>
                            )}
                          </div>

                          {/* Repuestos List (Full names, zero truncation) */}
                          <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                              Repuestos comprados ({po.items.length}):
                            </div>
                            <div className="space-y-1">
                              {po.items.map((item, idx) => {
                                const poFreight = calculatePurchaseFreight(
                                  po.hasFreight,
                                  po.freightAmountUSD,
                                  getPurchaseFreightBaseTotalUSD(po.declaredInvoiceTotalUSD, po.totalUSD)
                                );
                                return (
                                  <div
                                    key={`${po.id}-it-${idx}`}
                                    className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-slate-800 border-b border-slate-200/60 last:border-none pb-1 last:pb-0"
                                  >
                                    <div className="flex-1 min-w-45">
                                      <span className="font-mono font-bold text-slate-900 mr-1.5">
                                        {item.quantity}x
                                      </span>
                                      <span className="font-medium break-words">{item.name}</span>
                                      {item.hasVariants &&
                                      Array.isArray(item.variants) &&
                                      item.variants.length > 0 ? (
                                        <div className="mt-0.5 flex flex-wrap gap-1">
                                          {item.variants
                                            .filter(
                                              (v) =>
                                                Number(v.stock) > 0 ||
                                                item.tracksInventory === false
                                            )
                                            .map((v, vIdx) => (
                                              <span
                                                key={v.id || vIdx}
                                                className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-white border border-slate-200 text-[10px] text-slate-700 font-mono"
                                              >
                                                <span>
                                                  {formatProductVariantLabel(v) ||
                                                    v.sku ||
                                                    `Var ${vIdx + 1}`}
                                                </span>
                                                {item.tracksInventory !== false && (
                                                  <strong className="text-slate-900">
                                                    ×{v.stock}
                                                  </strong>
                                                )}
                                              </span>
                                            ))}
                                        </div>
                                      ) : (
                                        item.sku && (
                                          <span className="ml-1.5 font-mono text-[10px] text-slate-500">
                                            ({item.sku})
                                          </span>
                                        )
                                      )}
                                    </div>
                                    <div className="font-mono text-slate-600 shrink-0 text-right">
                                      <span>
                                        {formatUSD(item.unitCostUSD)} c/u →{' '}
                                        <strong className="text-slate-900">
                                          {formatUSD(item.totalCostUSD)}
                                        </strong>
                                      </span>
                                      {poFreight.costMultiplier > 1 && item.applyFreight !== false && (
                                        <span className="block text-[10px] text-amber-800">
                                          Inv: {formatUSD(round2(item.unitCostUSD * poFreight.costMultiplier))} c/u
                                        </span>
                                      )}
                                      {poFreight.costMultiplier > 1 && item.applyFreight === false && (
                                        <span className="block text-[10px] text-slate-400">
                                          Sin flete
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Payment Methods Used (clickable to edit / link Treasury account) */}
                          {po.payments && po.payments.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="text-slate-500 font-semibold">Pagos aplicados:</span>
                              {po.payments.map((pay) => {
                                const isDeducted = Boolean(
                                  pay.deductedFromTreasury && pay.treasuryAccountName
                                );
                                return (
                                  <button
                                    key={pay.id}
                                    type="button"
                                    onClick={() => openEditPaymentModal(po, pay)}
                                    title={
                                      isDeducted
                                        ? `Descontado de ${pay.treasuryAccountName}. Haz clic para editar abono o cambiar cuenta.`
                                        : 'Este abono no se ha descontado de Tesorería. Haz clic para seleccionar la cuenta y descontarlo.'
                                    }
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-medium transition-colors cursor-pointer ${
                                      isDeducted
                                        ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-900'
                                        : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                                    }`}
                                  >
                                    {renderCurrencyIcon(pay.currencyCategory)}
                                    <span>{pay.paymentMethod}:</span>
                                    <strong className="font-mono">{formatUSD(pay.amountUSD)}</strong>
                                    {isDeducted ? (
                                      <span className="text-[10px] text-emerald-700 font-semibold">
                                        · {pay.treasuryAccountName}
                                      </span>
                                    ) : (
                                      <span className="text-[10px] text-amber-700 font-bold">
                                        · Sin Tesorería
                                      </span>
                                    )}
                                    <Edit3 className="w-3 h-3 opacity-70 ml-0.5" />
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Right Column: Financials & Actions */}
                        <div className="xl:w-80 shrink-0 flex flex-col justify-between gap-3 bg-slate-50/70 rounded-xl border border-slate-200 p-3.5">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs text-slate-600">
                              <span>Total Compra:</span>
                              <span className="font-mono font-bold text-slate-900">
                                {formatUSD(po.totalUSD)}
                              </span>
                            </div>
                            {po.hasFreight && Number(po.freightAmountUSD) > 0 && (() => {
                              const poFreight = calculatePurchaseFreight(
                                po.hasFreight,
                                po.freightAmountUSD,
                                getPurchaseFreightBaseTotalUSD(po.declaredInvoiceTotalUSD, po.totalUSD)
                              );
                              return (
                                <div className="flex items-center justify-between text-[11px] text-amber-800">
                                  <span>Flete (solo inventario):</span>
                                  <span className="font-mono font-semibold">
                                    +{formatUSD(poFreight.freightAmountUSD)} (+{poFreight.freightPercentage.toFixed(2)}%)
                                  </span>
                                </div>
                              );
                            })()}
                            <div className="flex items-center justify-between text-xs text-emerald-700">
                              <span>Abonado / Pagado:</span>
                              <span className="font-mono font-bold">
                                {formatUSD(po.paidAmountUSD || 0)}
                              </span>
                            </div>
                            <div className="pt-1.5 border-t border-slate-200 flex items-baseline justify-between">
                              <span className="text-xs font-bold text-slate-700">
                                {remainingUSD > 0.01 ? 'Saldo que se debe:' : 'Estado de Pago:'}
                              </span>
                              {remainingUSD > 0.01 ? (
                                <div className="text-right">
                                  <span className="font-mono font-extrabold text-base text-amber-700 block">
                                    {formatUSD(remainingUSD)}
                                  </span>
                                  {isBsBcv && (
                                    <span className="text-[10px] font-semibold text-blue-700 block">
                                      Bs a BCV del día de pago
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-xs font-bold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  PAGADO
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-200">
                            {remainingUSD > 0.01 && (
                              <button
                                type="button"
                                onClick={() => openPaymentModal(po)}
                                className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-2xs"
                              >
                                <DollarSign className="w-3.5 h-3.5" />
                                <span>Registrar Abono / Pago</span>
                              </button>
                            )}

                            {po.receivedStatus === 'PENDIENTE' && (
                              <button
                                type="button"
                                onClick={() => openReceiveModal(po)}
                                className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                              >
                                <PackageCheck className="w-3.5 h-3.5" />
                                <span>Marcar Mercancía Recibida</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => triggerWhatsAppDebtNotification(po)}
                              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                              title="Enviar factura / saldo por WhatsApp con PDF al vendedor"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>WhatsApp PDF</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                downloadPurchaseOrderPDF(po, settings, products).catch((err) =>
                                  console.warn('Error descargando PDF de orden de compra:', err)
                                );
                              }}
                              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
                              title="Descargar PDF de la orden de compra"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setDetailOrder(po)}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Ficha completa</span>
                            </button>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditOrderModal(po)}
                                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                                title="Editar orden de compra (repuestos, montos, proveedor, fechas y pagos)"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-amber-700" />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDelete({
                                    type: 'order',
                                    id: po.id,
                                    label: `${po.orderNumber} (${po.supplierName})`,
                                  })
                                }
                                className="p-1.5 bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 rounded-lg transition-colors cursor-pointer"
                                title="Eliminar orden"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PROVEEDORES Y VENDEDORES */}
      {activeTab === 'proveedores' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={supplierSearchTerm}
                onChange={(e) => setSupplierSearchTerm(e.target.value)}
                placeholder="Buscar proveedor por código, nombre, vendedor o teléfono..."
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900"
              />
            </div>

            <button
              type="button"
              onClick={openNewSupplierModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 text-amber-400" />
              <span>Agregar Proveedor</span>
            </button>
          </div>

          {filteredSuppliers.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Building2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                No hay proveedores registrados
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Guarda cada proveedor con su código, nombre del vendedor y teléfono WhatsApp para generar órdenes de compra en segundos.
              </p>
              <button
                type="button"
                onClick={openNewSupplierModal}
                className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 text-amber-400" />
                <span>Registrar Primer Proveedor</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSuppliers.map((sup) => {
                const supOrders = purchaseOrders.filter((po) => po.supplierId === sup.id);
                const supDebtUSD = supOrders.reduce(
                  (sum, po) => sum + Math.max(0, po.totalUSD - (po.paidAmountUSD || 0)),
                  0
                );
                const latestPendingOrder = supOrders.find(
                  (po) => po.totalUSD - (po.paidAmountUSD || 0) > 0.01
                );

                return (
                  <div
                    key={sup.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-block px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-mono font-bold text-xs">
                            {sup.code}
                          </span>
                          <h3 className="text-base font-bold text-slate-900 mt-1.5">
                            {sup.name}
                          </h3>
                          {sup.rif && (
                            <p className="text-xs text-slate-500 font-mono">RIF: {sup.rif}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditSupplierModal(sup)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                            title="Editar proveedor"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                type: 'supplier',
                                id: sup.id,
                                label: `[${sup.code}] ${sup.name}`,
                              })
                            }
                            className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                            title="Eliminar proveedor"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3 space-y-1.5 text-xs">
                        <div className="flex items-center gap-2 text-slate-700">
                          <UserCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>
                            Vendedor: <strong className="text-slate-900">{sup.vendorName}</strong>
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-slate-700">
                          <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="font-mono font-semibold text-slate-900">
                            {sup.vendorPhone}
                          </span>
                        </div>
                        {sup.address && (
                          <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/70">
                            {sup.address}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span className="text-slate-500">
                          Órdenes: <strong className="text-slate-800">{supOrders.length}</strong>
                        </span>
                        <div className="text-right">
                          <span className="text-slate-500 block text-[10px] uppercase font-semibold">
                            Deuda Pendiente
                          </span>
                          <span
                            className={`font-mono font-bold text-sm ${
                              supDebtUSD > 0.01 ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {formatUSD(supDebtUSD)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => openNewOrderModal(sup.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-amber-400" />
                        <span>Nueva Orden</span>
                      </button>

                      {latestPendingOrder && (
                        <button
                          type="button"
                          onClick={() => triggerWhatsAppDebtNotification(latestPendingOrder)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                          title="Enviar deuda pendiente en PDF por WhatsApp al vendedor"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Cobro PDF</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: CREAR / EDITAR PROVEEDOR */}
      {isSupplierModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-base">
                  {editingSupplier ? 'Editar Proveedor' : 'Registrar Nuevo Proveedor'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSupplierModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="p-6 overflow-y-auto space-y-4">
              {supError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{supError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Código Proveedor *
                  </label>
                  <input
                    type="text"
                    required
                    value={supCode}
                    onChange={(e) => setSupCode(e.target.value.toUpperCase())}
                    placeholder="Ej: PROV-001"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombre / Empresa del Proveedor *
                  </label>
                  <input
                    type="text"
                    required
                    value={supName}
                    onChange={(e) => setSupName(e.target.value)}
                    placeholder="Ej: Importadora MotoPartes C.A."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombre del Vendedor *
                  </label>
                  <input
                    type="text"
                    required
                    value={supVendorName}
                    onChange={(e) => setSupVendorName(e.target.value)}
                    placeholder="Ej: Carlos Pérez"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Teléfono / WhatsApp Vendedor *
                  </label>
                  <input
                    type="tel"
                    required
                    value={supVendorPhone}
                    onChange={(e) => setSupVendorPhone(e.target.value)}
                    placeholder="Ej: 0414-1234567"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    RIF / Cédula (Opcional)
                  </label>
                  <input
                    type="text"
                    value={supRif}
                    onChange={(e) => setSupRif(e.target.value.toUpperCase())}
                    placeholder="Ej: J-40123456-7"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Correo (Opcional)
                  </label>
                  <input
                    type="email"
                    value={supEmail}
                    onChange={(e) => setSupEmail(e.target.value)}
                    placeholder="ventas@proveedor.com"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Dirección (Opcional)
                </label>
                <input
                  type="text"
                  value={supAddress}
                  onChange={(e) => setSupAddress(e.target.value)}
                  placeholder="Ciudad, zona o dirección"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Notas / Observaciones
                </label>
                <textarea
                  rows={2}
                  value={supNotes}
                  onChange={(e) => setSupNotes(e.target.value)}
                  placeholder="Condiciones especiales, días de despacho, etc."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsSupplierModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer shadow-sm"
                >
                  {editingSupplier ? 'Guardar Cambios' : 'Guardar Proveedor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: CREAR / EDITAR ORDEN DE COMPRA */}
      {isOrderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden flex flex-col max-h-[94vh]">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <Truck className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-base">
                  {editingOrder
                    ? `Editar Orden de Compra #${editingOrder.orderNumber}`
                    : 'Nueva Orden de Compra a Proveedor'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsOrderModalOpen(false);
                  setProductModalTarget(null);
                }}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOrder} className="p-6 overflow-y-auto space-y-5 flex-1">
              {ordError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{ordError}</span>
                </div>
              )}

              {/* Carga Rápida con Plantilla Excel */}
              <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">
                      Carga Masiva de Orden desde Excel
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      Descarga la plantilla oficial, llénala con los repuestos, costos y precios de venta, e impórtala aquí directamente.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={downloadPurchaseOrderTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-amber-50 text-slate-800 border border-amber-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-amber-600" />
                    <span>Descargar Plantilla</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsImportExcelModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Importar Excel</span>
                  </button>
                </div>
              </div>

              {/* Section 1: Proveedor & Factura Proveedor */}
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-amber-600" />
                    <span>1. Proveedor y Vendedor</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowQuickSupplierForm((prev) => !prev)}
                    className="text-xs font-bold text-amber-700 hover:text-amber-800 bg-amber-100/70 hover:bg-amber-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                  >
                    {showQuickSupplierForm ? 'Ocultar Nuevo Proveedor' : '+ Nuevo Proveedor Rápido'}
                  </button>
                </div>

                {showQuickSupplierForm && (
                  <div className="bg-white rounded-xl border border-amber-300 p-3.5 space-y-3">
                    <p className="text-xs font-bold text-slate-800">
                      Agregar Proveedor y guardarlo con su código:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        value={qSupCode}
                        onChange={(e) => setQSupCode(e.target.value.toUpperCase())}
                        placeholder="Código (PROV-001)"
                        className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold"
                      />
                      <input
                        type="text"
                        value={qSupName}
                        onChange={(e) => setQSupName(e.target.value)}
                        placeholder="Nombre Proveedor *"
                        className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                      <input
                        type="text"
                        value={qSupVendorName}
                        onChange={(e) => setQSupVendorName(e.target.value)}
                        placeholder="Vendedor *"
                        className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                      <input
                        type="tel"
                        value={qSupVendorPhone}
                        onChange={(e) => setQSupVendorPhone(e.target.value)}
                        placeholder="Tel. Vendedor *"
                        className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleQuickCreateSupplier}
                        className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Guardar y Seleccionar Proveedor
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Seleccionar Proveedor *
                    </label>
                    <select
                      required
                      value={ordSupplierId}
                      onChange={(e) => setOrdSupplierId(e.target.value)}
                      className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    >
                      <option value="">-- Selecciona un proveedor --</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          [{s.code}] {s.name} — Vend: {s.vendorName} ({s.vendorPhone})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nº Factura Proveedor (Opcional)
                    </label>
                    <input
                      type="text"
                      value={ordSupplierInvoice}
                      onChange={(e) => setOrdSupplierInvoice(e.target.value)}
                      placeholder="Ej: FAC-00948"
                      className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                {editingOrder && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/80">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nº Orden de Compra
                      </label>
                      <input
                        type="text"
                        value={ordOrderNumber}
                        onChange={(e) => setOrdOrderNumber(e.target.value.toUpperCase())}
                        placeholder="OC-2026-0001"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Fecha de Emisión
                      </label>
                      <input
                        type="date"
                        value={ordCreatedDate}
                        onChange={(e) => setOrdCreatedDate(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Tasa BCV Referencia (Bs/$)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min={0.01}
                        value={ordBcvRate}
                        onChange={(e) => setOrdBcvRate(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Total de Factura y Flete (antes de agregar los artículos para conocer el % desde el primero) */}
              <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                    <Receipt className="w-4 h-4 text-amber-600" />
                    <span>Monto Total de la Factura y Flete</span>
                  </h4>
                  {ordHasFreight && ordFreightInfo.freightPercentage > 0 && (
                    <span className="text-[11px] font-mono font-extrabold bg-amber-200/80 text-amber-950 border border-amber-400 px-2 py-0.5 rounded-lg">
                      Flete: +{ordFreightInfo.freightPercentage.toFixed(2)}%
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                  <div className="bg-white rounded-xl border border-amber-200/90 p-3">
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      Monto total de la factura ($ USD)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min={0}
                      value={ordDeclaredInvoiceTotalUSD}
                      onChange={(e) => setOrdDeclaredInvoiceTotalUSD(e.target.value)}
                      placeholder="Ej: 500.00 (antes de cargar artículos)"
                      className="w-full px-3 py-2 bg-slate-50 focus:bg-white border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    {ordDeclaredInvoiceTotalNum > 0 ? (
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px]">
                        {Math.abs(ordTotalUSD - ordDeclaredInvoiceTotalNum) <= 0.01 ? (
                          <span className="font-bold text-emerald-700">
                            ✓ Cuadra exacto con los artículos cargados ({formatUSD(ordTotalUSD)})
                          </span>
                        ) : ordTotalUSD < ordDeclaredInvoiceTotalNum ? (
                          <span className="font-semibold text-amber-800 font-mono">
                            Cargado: {formatUSD(ordTotalUSD)} · Faltan{' '}
                            {formatUSD(round2(ordDeclaredInvoiceTotalNum - ordTotalUSD))}
                          </span>
                        ) : (
                          <span className="font-semibold text-rose-700 font-mono">
                            Cargado: {formatUSD(ordTotalUSD)} · Excede por{' '}
                            {formatUSD(round2(ordTotalUSD - ordDeclaredInvoiceTotalNum))}
                          </span>
                        )}
                        {ordItems.length > 0 &&
                          Math.abs(ordTotalUSD - ordDeclaredInvoiceTotalNum) > 0.01 && (
                            <button
                              type="button"
                              onClick={() => setOrdDeclaredInvoiceTotalUSD(String(ordTotalUSD))}
                              className="font-sans font-bold text-amber-900 underline hover:text-amber-700 cursor-pointer"
                            >
                              Usar {formatUSD(ordTotalUSD)}
                            </button>
                          )}
                      </div>
                    ) : (
                      <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                        Ingrésalo antes de cargar cada artículo para calcular el % de flete desde el primer producto (sin flete).
                      </p>
                    )}
                  </div>

                  <div className="bg-white rounded-xl border border-amber-200/90 p-3">
                    <label className="flex items-start gap-2.5 text-xs text-slate-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ordHasFreight}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setOrdHasFreight(checked);
                          if (!checked) setOrdFreightAmountUSD('');
                        }}
                        className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                      />
                      <span className="flex-1">
                        <span className="font-bold inline-flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-amber-600" />
                          <span>¿Se pagó flete en este pedido?</span>
                        </span>
                        <span className="block text-[11px] text-slate-600 mt-0.5 leading-snug">
                          El porcentaje se podrá sumar automáticamente a cada artículo al llenar su ficha. La factura y los abonos conservan sus costos y total originales.
                        </span>
                      </span>
                    </label>
                  </div>
                </div>

                {ordHasFreight && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white rounded-xl border border-amber-200/90 p-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Monto del flete ($ USD) *
                      </label>
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={ordFreightAmountUSD}
                        onChange={(e) => setOrdFreightAmountUSD(e.target.value)}
                        placeholder="0.00"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex flex-col justify-center">
                      <span className="text-[10px] font-bold uppercase text-amber-800">
                        % del flete sobre factura
                      </span>
                      <span className="font-mono font-extrabold text-base text-amber-950">
                        {ordFreightInfo.freightPercentage.toFixed(2)}%
                      </span>
                      <span className="text-[10px] text-amber-700">
                        {ordDeclaredInvoiceTotalNum > 0
                          ? `sobre ${formatUSD(ordDeclaredInvoiceTotalNum)} (total factura)`
                          : ordTotalUSD > 0
                          ? `sobre ${formatUSD(ordTotalUSD)} (artículos)`
                          : 'Ingresa el monto total de la factura'}
                      </span>
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex flex-col justify-center">
                      <span className="text-[10px] font-bold uppercase text-slate-600">
                        Total con flete (Ref. Inv.)
                      </span>
                      <span className="font-mono font-bold text-base text-slate-900">
                        {formatUSD(round2(ordFreightBaseUSD + ordFreightAmountNum))}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        Factura a pagar: {formatUSD(ordTotalUSD > 0 ? ordTotalUSD : ordDeclaredInvoiceTotalNum)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Section 2: Repuestos que se están comprando */}
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Boxes className="w-4 h-4 text-amber-600" />
                    <span>2. Repuestos que se están comprando</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => setProductModalTarget({ mode: 'new', seq: Date.now() })}
                    className="text-xs font-bold text-slate-900 bg-amber-400 hover:bg-amber-300 border border-amber-500/40 px-3 py-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1.5 shadow-2xs transition-colors"
                  >
                    <PackagePlus className="w-3.5 h-3.5" />
                    <span>+ Nuevo Repuesto (Ficha Completa)</span>
                  </button>
                </div>

                {/* Search Existing Inventory */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={partSearch}
                      onChange={(e) => setPartSearch(e.target.value)}
                      placeholder="Buscar repuesto en inventario por nombre, SKU, código de barra, variante o marca..."
                      className="w-full pl-9 pr-4 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-white p-2 rounded-xl border border-slate-200">
                    {filteredInventoryProducts.length > 0 ? (
                      filteredInventoryProducts.map((p) => {
                        const hasVars = productHasVariants(p);
                        const tracksInv = productTracksInventory(p);
                        const skuLabel = getProductDisplaySkuSummary(p) || p.sku || 'SIN SKU';
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleAddInventoryProductToOrder(p)}
                            className="text-left px-2.5 py-1.5 rounded-lg hover:bg-amber-50 border border-transparent hover:border-amber-200 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="text-xs font-semibold text-slate-900 break-words">
                                  {p.name}
                                </span>
                                {hasVars && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-bold shrink-0">
                                    <Layers className="w-2.5 h-2.5" />
                                    {p.variants!.length} var.
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-slate-500 font-mono block truncate">
                                SKU: {skuLabel} · {tracksInv ? `Stock: ${p.stock}` : 'Bajo pedido'} · Costo: {formatUSD(p.costPrice)}
                              </span>
                            </div>
                            <Plus className="w-4 h-4 text-amber-600 shrink-0" />
                          </button>
                        );
                      })
                    ) : (
                      <div className="sm:col-span-2 py-3 px-2 text-center space-y-2">
                        <p className="text-xs text-slate-500">
                          No se encontró ningún repuesto con "{partSearch.trim()}".
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setProductModalTarget({
                              mode: 'new',
                              prefillName: partSearch.trim(),
                              seq: Date.now(),
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer"
                        >
                          <PackagePlus className="w-3.5 h-3.5 text-amber-400" />
                          <span>Crear "{partSearch.trim()}" con ficha completa</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Selected Items List */}
                {ordItems.length > 0 && (
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                    <div className="divide-y divide-slate-200">
                      {ordItems.map((it, idx) => {
                        const isVariantItem = Boolean(
                          it.hasVariants && Array.isArray(it.variants) && it.variants.length > 0
                        );
                        const itemImages =
                          Array.isArray(it.imageUrls) && it.imageUrls.length > 0
                            ? it.imageUrls
                            : it.imageUrl
                            ? [it.imageUrl]
                            : [];
                        const thumbUrl = itemImages[0] ? getDisplayImageUrl(itemImages[0]) : '';
                        const itemCats =
                          Array.isArray(it.categories) && it.categories.length > 0
                            ? it.categories
                            : it.category
                            ? [it.category]
                            : [];
                        const unitInfo = getProductUnitInfo(it.unitOfMeasure);
                        const allowsDecimalQty = !unitInfo.isDefaultUnit;
                        const weightText =
                          it.weight && it.weight > 0
                            ? formatProductWeight({ weight: it.weight, weightUnit: it.weightUnit })
                            : null;
                        const variantPriceRange = isVariantItem
                          ? getProductVariantPriceRange({
                              hasVariants: true,
                              variants: it.variants,
                              salePrice: it.salePriceUSD ?? 0,
                              costPrice: it.unitCostUSD,
                              salePriceRefUSD: it.salePriceRefUSD,
                            })
                          : null;
                        const skuDisplay = isVariantItem
                          ? getProductDisplaySkuSummary({
                              sku: it.sku || '',
                              hasVariants: true,
                              variants: it.variants,
                            }) || 'Por variante'
                          : it.sku || 'AUTO';
                        const activeBcv = parseFloat(ordBcvRate) > 0 ? parseFloat(ordBcvRate) : bcvRate;
                        const itemAppliesFreight =
                          ordFreightInfo.costMultiplier > 1 && it.applyFreight !== false;
                        const effectiveInventoryUnitCost = itemAppliesFreight
                          ? round2(it.unitCostUSD * ordFreightInfo.costMultiplier)
                          : it.unitCostUSD;
                        const itemPricing = calculateProductPricing(
                          {
                            costPrice: effectiveInventoryUnitCost,
                            costCurrencyOrigin: 'DIVISAS',
                            costPriceBs: round2(effectiveInventoryUnitCost * usdtRate),
                            referenceCostUSD: effectiveInventoryUnitCost,
                            salePrice: it.salePriceUSD ?? 0,
                            salePriceRefUSD: it.salePriceRefUSD,
                            salePriceBsBcv: it.salePriceBsBcv,
                          },
                          activeBcv,
                          usdtRate
                        );
                        const visibleVariants = isVariantItem
                          ? it.variants!.filter(
                              (v) => Number(v.stock) > 0 || it.tracksInventory === false
                            )
                          : [];
                        return (
                          <div key={it.id || idx} className="p-3 space-y-2 text-xs">
                            <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5">
                              <div className="flex items-start gap-2.5 flex-1 min-w-44">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setProductModalTarget({ mode: 'edit', index: idx, seq: Date.now() })
                                  }
                                  className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0 relative flex items-center justify-center hover:border-amber-400 transition-colors cursor-pointer"
                                  title="Editar ficha completa y fotos"
                                >
                                  {thumbUrl ? (
                                    <img
                                      src={thumbUrl}
                                      alt={it.name}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <ImageIcon className="w-4 h-4 text-slate-400" />
                                  )}
                                  {itemImages.length > 1 && (
                                    <span className="absolute bottom-0 right-0 px-1 bg-slate-900/80 text-white text-[9px] font-bold leading-tight rounded-tl">
                                      +{itemImages.length - 1}
                                    </span>
                                  )}
                                </button>
                                <div className="flex-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="font-semibold text-slate-900 break-words">
                                      {it.name}
                                    </span>
                                    {!it.productId && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                                        Nuevo
                                      </span>
                                    )}
                                    {isVariantItem && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                                        <Layers className="w-2.5 h-2.5" />
                                        {it.variants!.length} variantes
                                      </span>
                                    )}
                                    {itemCats.map((cat) => (
                                      <span
                                        key={cat}
                                        className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium"
                                      >
                                        {cat}
                                      </span>
                                    ))}
                                    {Array.isArray(it.modelCategories) && it.modelCategories.length > 0 && (
                                      <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200/70 text-[10px] font-medium">
                                        {it.modelCategories.length}{' '}
                                        {it.modelCategories.length === 1 ? 'modelo' : 'modelos'}
                                      </span>
                                    )}
                                    {!unitInfo.isDefaultUnit && (
                                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium">
                                        {unitInfo.shortLabel}
                                      </span>
                                    )}
                                    {weightText && (
                                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium">
                                        {weightText}
                                      </span>
                                    )}
                                    {it.tracksInventory === false && (
                                      <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-semibold">
                                        Bajo pedido
                                      </span>
                                    )}
                                    {Array.isArray(it.wholesaleTiers) && it.wholesaleTiers.length > 0 && (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                                        Mayor
                                      </span>
                                    )}
                                    {ordFreightInfo.costMultiplier > 1 && it.applyFreight === false && (
                                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200 text-[10px] font-semibold">
                                        Sin flete
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-500 mt-0.5">
                                    <span className="truncate max-w-60" title={skuDisplay}>
                                      SKU: {skuDisplay}
                                    </span>
                                    {!isVariantItem && itemPricing.realProfitMarginPct !== null && (
                                      <span
                                        className={`px-1.5 py-0.2 rounded font-bold ${
                                          itemPricing.status === 'healthy'
                                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                            : itemPricing.status === 'low'
                                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                                        }`}
                                        title="Utilidad Solo Admin (Margen s/Venta y Markup s/Costo)"
                                      >
                                        Margen {itemPricing.realProfitMarginPct.toFixed(1)}%
                                        {itemPricing.realProfitMarkupPct !== null
                                          ? ` (s/C +${itemPricing.realProfitMarkupPct.toFixed(0)}%)`
                                          : ''}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {isVariantItem ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setProductModalTarget({
                                        mode: 'edit',
                                        index: idx,
                                        seq: Date.now(),
                                      })
                                    }
                                    className="flex flex-wrap items-center gap-3 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-amber-50/70 border border-slate-200 hover:border-amber-300 text-left transition-colors cursor-pointer"
                                    title="Haz clic para ajustar cantidades, costos y precios por variante en la ficha completa"
                                  >
                                    <div>
                                      <span className="text-[10px] text-slate-400 block">Cant.</span>
                                      <span className="font-mono font-bold text-slate-900">
                                        {it.quantity}
                                      </span>
                                    </div>
                                    <div className="text-right">
                                      <span className="text-[10px] text-slate-500 block">
                                        Costo Prom. $
                                      </span>
                                      <span className="font-mono font-semibold text-slate-800">
                                        {formatUSD(it.unitCostUSD)}
                                      </span>
                                      {itemAppliesFreight && (
                                        <span className="text-[9px] font-mono text-amber-800 font-bold block">
                                          Inv: {formatUSD(effectiveInventoryUnitCost)}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-right">
                                      <span className="text-[10px] text-emerald-800 font-bold block">
                                        P. Venta $ BCV
                                      </span>
                                      <span className="font-mono font-extrabold text-emerald-900">
                                        {variantPriceRange?.hasSalePriceRange
                                          ? `${formatUSD(variantPriceRange.minSaleUSD)}–${formatUSD(variantPriceRange.maxSaleUSD)}`
                                          : formatUSD(variantPriceRange?.minSaleUSD ?? it.salePriceUSD ?? 0)}
                                      </span>
                                    </div>
                                  </button>
                                ) : (
                                  <>
                                    <div>
                                      <span className="text-[10px] text-slate-400 block">Cant.</span>
                                      <input
                                        type="number"
                                        step={allowsDecimalQty ? 'any' : 1}
                                        min={allowsDecimalQty ? 0.001 : 1}
                                        value={it.quantity}
                                        onChange={(e) =>
                                          handleUpdateOrderItem(idx, 'quantity', e.target.value)
                                        }
                                        className="w-16 px-2 py-1 bg-slate-50 border border-slate-300 rounded-lg font-mono text-xs text-center"
                                      />
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-slate-600 font-semibold block">
                                        Costo Divisas $
                                      </span>
                                      <input
                                        type="number"
                                        step="any"
                                        min={0}
                                        value={it.unitCostUSD}
                                        onChange={(e) =>
                                          handleUpdateOrderItem(idx, 'unitCostUSD', e.target.value)
                                        }
                                        className="w-22 px-2 py-1 bg-slate-50 border border-slate-300 rounded-lg font-mono text-xs text-right"
                                      />
                                      {itemAppliesFreight && (
                                        <span
                                          className="text-[9px] font-mono text-amber-800 font-bold block text-right mt-0.5"
                                          title="Costo unitario que se guardará en inventario con el porcentaje de flete incluido"
                                        >
                                          Inv: {formatUSD(effectiveInventoryUnitCost)}
                                        </span>
                                      )}
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-emerald-800 font-extrabold block">
                                        P. Venta $ BCV
                                      </span>
                                      <input
                                        type="number"
                                        step="any"
                                        min={0}
                                        value={it.salePriceUSD ?? ''}
                                        onChange={(e) =>
                                          handleUpdateOrderItem(idx, 'salePriceUSD', e.target.value)
                                        }
                                        placeholder="0.00"
                                        className="w-22 px-2 py-1 bg-emerald-50 border-2 border-emerald-400 rounded-lg font-mono font-black text-xs text-right text-emerald-900"
                                      />
                                      <span className="text-[9px] font-mono text-emerald-700 font-semibold block text-right">
                                        {formatBs(itemPricing.salePriceBsBcv)}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-amber-800 font-bold flex items-center gap-0.5">
                                        <Lock className="w-2.5 h-2.5" />
                                        <span>Ref. Div $</span>
                                      </span>
                                      <input
                                        type="number"
                                        step="any"
                                        min={0}
                                        value={it.salePriceRefUSD ?? itemPricing.salePriceRefUSD}
                                        onChange={(e) =>
                                          handleUpdateOrderItem(
                                            idx,
                                            'salePriceRefUSD',
                                            e.target.value
                                          )
                                        }
                                        placeholder="0.00"
                                        className="w-22 px-2 py-1 bg-amber-50 border border-amber-300 rounded-lg font-mono font-bold text-xs text-right text-amber-950"
                                      />
                                    </div>
                                  </>
                                )}
                                <div className="w-20 text-right">
                                  <span className="text-[10px] text-slate-400 block">
                                    Subt. Costo
                                  </span>
                                  <span className="font-mono font-bold text-slate-900">
                                    {formatUSD(it.totalCostUSD)}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setProductModalTarget({ mode: 'edit', index: idx, seq: Date.now() })
                                  }
                                  className="px-2 py-1 mt-2 bg-slate-100 hover:bg-amber-100 hover:text-amber-950 text-slate-700 border border-slate-200 hover:border-amber-300 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  title="Editar ficha completa para inventario (variantes, categorías, fotos y características)"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Ficha completa</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOrdItems((prev) => prev.filter((_, i) => i !== idx));
                                    if (
                                      productModalTarget?.mode === 'edit' &&
                                      productModalTarget.index === idx
                                    ) {
                                      setProductModalTarget(null);
                                    }
                                  }}
                                  className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer mt-2"
                                  title="Quitar de esta orden"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {isVariantItem && visibleVariants.length > 0 && (
                              <div className="pl-12 flex flex-wrap gap-1.5">
                                {visibleVariants.map((v, vIdx) => (
                                  <span
                                    key={v.id || vIdx}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[10px] font-mono text-slate-700"
                                  >
                                    <span className="font-sans font-medium text-slate-800">
                                      {formatProductVariantLabel(v) || v.sku || `Var ${vIdx + 1}`}
                                    </span>
                                    {it.tracksInventory !== false && (
                                      <strong className="text-slate-900">×{v.stock}</strong>
                                    )}
                                    <span className="text-slate-500">
                                      ({formatUSD(Number(v.costPrice) || 0)})
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="px-4 py-2.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-slate-300 block">
                          TOTAL FACTURA DE COMPRA (SOLO COSTOS):
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          El precio de venta solo se aplica al inventario y no altera el total de compra.
                        </span>
                        {ordHasFreight && ordFreightAmountNum > 0 && (
                          <span className="text-[10px] text-amber-300 block mt-0.5">
                            El flete (+{formatUSD(ordFreightAmountNum)} · {ordFreightInfo.freightPercentage.toFixed(2)}%) solo se suma al costo en inventario de los artículos con flete activo; la factura y los abonos mantienen este total original.
                          </span>
                        )}
                      </div>
                      <div className="text-right font-mono">
                        <span className="text-base font-extrabold text-amber-400">
                          {formatUSD(ordTotalUSD)}
                        </span>
                        {ordCurrencyCondition === 'BS_BCV' && (
                          <span className="ml-2 text-[11px] font-sans text-blue-300">
                            (En Bs a tasa BCV del día de pago)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {(!editingOrder || !editingOrder.stockApplied) && (
                  <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                    <input
                      type="checkbox"
                      checked={ordApplyStock}
                      onChange={(e) => setOrdApplyStock(e.target.checked)}
                      className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>
                      <strong>Ingresar directamente al Inventario al guardar:</strong> crea los repuestos nuevos con su precio de venta, categoría y ubicación, suma las cantidades compradas al stock y actualiza costo
                      {ordFreightInfo.freightPercentage > 0
                        ? ` (con +${ordFreightInfo.freightPercentage.toFixed(2)}% de flete incluido)`
                        : ''}{' '}
                      y precio de venta.
                    </span>
                  </label>
                )}
                {editingOrder?.stockApplied && (
                  <label className="flex items-start gap-2.5 text-xs text-emerald-950 cursor-pointer bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                    <input
                      type="checkbox"
                      checked={ordSyncInventoryDelta}
                      onChange={(e) => setOrdSyncInventoryDelta(e.target.checked)}
                      className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>
                      <strong>Sincronizar cambios con el Inventario automáticamente:</strong> esta orden ya sumó stock antes. Al guardar, se ajustarán las diferencias de cantidad (si agregas, quitas o cambias unidades) y se actualizarán costos
                      {ordFreightInfo.freightPercentage > 0
                        ? ` (con +${ordFreightInfo.freightPercentage.toFixed(2)}% de flete incluido)`
                        : ''}
                      , precios de venta y fichas en el inventario.
                    </span>
                  </label>
                )}
              </div>

              {/* Section 3: Condición (Crédito / Contado) & Recepción de Mercancía */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Condición */}
                <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-amber-600" />
                    <span>3. Condición de Compra</span>
                  </h4>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOrdPaymentType('CREDITO');
                        if (!editingOrder) setOrdPaymentOption('PENDIENTE');
                      }}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        ordPaymentType === 'CREDITO'
                          ? 'bg-amber-500 border-amber-600 text-slate-950 shadow-xs'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      A Crédito
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOrdPaymentType('CONTADO');
                        if (!editingOrder) setOrdPaymentOption('PAGADO');
                      }}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        ordPaymentType === 'CONTADO'
                          ? 'bg-slate-900 border-slate-900 text-amber-400 shadow-xs'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      De Contado
                    </button>
                  </div>

                  {/* Condición de Pago: Divisas vs Bs a BCV */}
                  <div className="pt-2 border-t border-slate-200/80 space-y-2">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700">
                      Moneda / Condición de Pago:
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setOrdCurrencyCondition('DIVISAS');
                          if (!editingOrder) {
                            setOrdPayCurrency('DIVISAS');
                            setOrdPayMethod('Divisas ($ Efectivo)');
                          }
                        }}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          ordCurrencyCondition === 'DIVISAS'
                            ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        <span>En Divisas ($)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOrdCurrencyCondition('BS_BCV');
                          if (!editingOrder) {
                            setOrdPayCurrency('BS');
                            setOrdPayMethod('Bolívares (Pago Móvil)');
                          }
                        }}
                        className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          ordCurrencyCondition === 'BS_BCV'
                            ? 'bg-blue-600 border-blue-700 text-white shadow-xs'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>En Bs a BCV</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      {ordCurrencyCondition === 'BS_BCV'
                        ? 'No se fija monto en Bs en la orden; el total en bolívares se calculará a la tasa BCV del día en que se realice el pago.'
                        : 'La orden se liquida en Divisas ($ USD / USDT).'}
                    </p>
                  </div>

                  {ordPaymentType === 'CREDITO' && (
                    <div className="space-y-2.5 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Días de crédito:
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {[7, 15, 30, 45].map((days) => (
                            <button
                              key={days}
                              type="button"
                              onClick={() => {
                                setOrdCreditDays(days);
                                setOrdCreditDueDate(computeSuggestedDueDate(days));
                              }}
                              className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold cursor-pointer border ${
                                ordCreditDays === days
                                  ? 'bg-slate-900 text-amber-400 border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-200'
                              }`}
                            >
                              {days}d
                            </button>
                          ))}
                          <input
                            type="number"
                            min={1}
                            value={ordCreditDays}
                            onChange={(e) => {
                              const d = Math.max(1, parseInt(e.target.value, 10) || 1);
                              setOrdCreditDays(d);
                              setOrdCreditDueDate(computeSuggestedDueDate(d));
                            }}
                            className="w-16 px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-mono text-center"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Fecha límite de vencimiento:
                        </label>
                        <input
                          type="date"
                          value={ordCreditDueDate}
                          onChange={(e) => setOrdCreditDueDate(e.target.value)}
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Recepción */}
                <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <PackageCheck className="w-4 h-4 text-emerald-600" />
                    <span>4. Recepción de Mercancía</span>
                  </h4>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setOrdReceivedStatus('PENDIENTE')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        ordReceivedStatus === 'PENDIENTE'
                          ? 'bg-indigo-600 border-indigo-700 text-white shadow-xs'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      Por Llegar
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrdReceivedStatus('RECIBIDA')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        ordReceivedStatus === 'RECIBIDA'
                          ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      Ya se Recibió
                    </button>
                  </div>

                      {ordReceivedStatus === 'RECIBIDA' && (
                    <div className="space-y-2.5 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          ¿Cuándo llegó la mercancía? *
                        </label>
                        <input
                          type="date"
                          required
                          value={ordReceivedDate}
                          onChange={(e) => setOrdReceivedDate(e.target.value)}
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                        />
                      </div>
                    </div>
                  )}
                  <p className="text-[11px] text-slate-500 leading-snug">
                    {editingOrder?.stockApplied
                      ? '✓ El stock de esta orden ya fue ingresado al inventario.'
                      : ordApplyStock
                      ? '✓ Los repuestos se ingresarán al inventario inmediatamente al guardar.'
                      : 'Si no activas el ingreso directo arriba, el stock se sumará cuando marques la mercancía como recibida.'}
                  </p>
                </div>
              </div>

              {/* Section 5: Pago y Forma de Pago (Divisas / USDT / Bolívares) */}
              {!editingOrder && (
                <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-emerald-600" />
                    <span>5. Estado del Pago y Forma de Pago (Divisas / USDT / Bs)</span>
                  </h4>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setOrdPaymentOption('PENDIENTE')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                        ordPaymentOption === 'PENDIENTE'
                          ? 'bg-amber-100 border-amber-400 text-amber-900'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      Pendiente (Debe 100%)
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrdPaymentOption('ABONO')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                        ordPaymentOption === 'ABONO'
                          ? 'bg-indigo-100 border-indigo-400 text-indigo-900'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      Abono Inicial
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrdPaymentOption('PAGADO')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                        ordPaymentOption === 'PAGADO'
                          ? 'bg-emerald-600 border-emerald-700 text-white'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      Ya se Pagó (100%)
                    </button>
                  </div>

                  {ordPaymentOption !== 'PENDIENTE' && (
                    <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-3">
                      {ordPaymentOption === 'ABONO' && (
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Monto del Abono Inicial ($ USD):
                          </label>
                          <div className="flex items-center gap-3">
                            <input
                              type="number"
                              step="any"
                              min={0}
                              max={ordTotalUSD || undefined}
                              value={ordInitialPaidUSD}
                              onChange={(e) => setOrdInitialPaidUSD(e.target.value)}
                              placeholder="0.00"
                              className="w-40 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono font-bold text-slate-900"
                            />
                            <span className="text-xs text-slate-500">
                              {ordCurrencyCondition === 'BS_BCV'
                                ? 'Referencia USD (pago en Bs según tasa BCV del día)'
                                : 'Monto en USD ($)'}
                            </span>
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          ¿Cómo se pagó?
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {PAYMENT_CURRENCY_OPTIONS.map((opt) => (
                            <button
                              key={opt.currency}
                              type="button"
                              onClick={() => {
                                setOrdPayCurrency(opt.currency);
                                setOrdPayMethod(opt.defaultMethod);
                                setOrdPayTreasuryAccountId(suggestTreasuryAccountId(opt.currency));
                              }}
                              className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                                ordPayCurrency === opt.currency
                                  ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500/30'
                                  : 'bg-slate-50 border-slate-200 hover:bg-white'
                              }`}
                            >
                              {renderCurrencyIcon(opt.currency)}
                              <div>
                                <span className="text-xs font-bold text-slate-900 block">
                                  {opt.label}
                                </span>
                                <span className="text-[10px] text-slate-500">{opt.sublabel}</span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>

                      {ordPayCurrency === 'BS' && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Modalidad en Bolívares:
                          </label>
                          <select
                            value={ordPayMethod}
                            onChange={(e) => setOrdPayMethod(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                          >
                            {PAYMENT_CURRENCY_OPTIONS.find((o) => o.currency === 'BS')?.subMethods?.map(
                              (m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              )
                            )}
                          </select>
                        </div>
                      )}

                      <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] font-bold text-emerald-900 flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Descontar de Cuenta de Tesorería:</span>
                          </label>
                          {treasuryAccounts.length === 0 && (
                            <button
                              type="button"
                              onClick={initializeDefaultTreasuryAccounts}
                              className="text-[10px] font-bold text-emerald-700 underline cursor-pointer"
                            >
                              Crear cuentas base
                            </button>
                          )}
                        </div>
                        <select
                          value={ordPayTreasuryAccountId}
                          onChange={(e) => setOrdPayTreasuryAccountId(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-lg text-xs font-medium text-slate-900"
                        >
                          <option value="">No descontar de Tesorería (solo registrar orden)</option>
                          {treasuryAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} ({acc.currency}) · Saldo: {formatTreasuryAccountBalance(acc)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Número de Referencia / Comprobante (Opcional)
                        </label>
                        <input
                          type="text"
                          value={ordPayReference}
                          onChange={(e) => setOrdPayReference(e.target.value)}
                          placeholder="Ej: Ref 849302 / Hash USDT"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Section 5 (EDIT MODE): Editar, Agregar o Eliminar Pagos y Abonos */}
              {editingOrder && (() => {
                const editedPaidUSD =
                  Math.round(
                    ordPayments.reduce((sum, p) => sum + (Number(p.amountUSD) || 0), 0) * 100
                  ) / 100;
                const editedRemainingUSD = Math.max(
                  0,
                  Math.round((ordTotalUSD - editedPaidUSD) * 100) / 100
                );
                const resultingStatus =
                  editedPaidUSD >= ordTotalUSD - 0.01 && ordTotalUSD > 0
                    ? 'PAGADO'
                    : editedPaidUSD > 0.01
                    ? 'PARCIAL'
                    : 'PENDIENTE';

                return (
                  <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <Wallet className="w-4 h-4 text-emerald-600" />
                        <span>5. Pagos y Abonos Registrados ({ordPayments.length})</span>
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {editedRemainingUSD > 0.01 && (
                          <button
                            type="button"
                            onClick={() => handleAddEditPayment(editedRemainingUSD)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Saldar Restante ({formatUSD(editedRemainingUSD)})</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAddEditPayment()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 text-emerald-600" />
                          <span>+ Agregar Pago / Abono</span>
                        </button>
                      </div>
                    </div>

                    {/* Live payment balance summary */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="bg-white border border-slate-200 rounded-xl px-3 py-2">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Total Orden
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          {formatUSD(ordTotalUSD)}
                        </span>
                      </div>
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                        <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                          Total Abonado
                        </span>
                        <span className="font-mono font-bold text-emerald-800">
                          {formatUSD(editedPaidUSD)}
                        </span>
                      </div>
                      <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                        <span className="text-[10px] font-bold uppercase text-amber-800 block">
                          Saldo Pendiente
                        </span>
                        <span className="font-mono font-bold text-amber-900">
                          {formatUSD(editedRemainingUSD)}
                        </span>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-xl px-3 py-2">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Estado Resultante
                        </span>
                        <span
                          className={`font-bold text-xs ${
                            resultingStatus === 'PAGADO'
                              ? 'text-emerald-700'
                              : resultingStatus === 'PARCIAL'
                              ? 'text-indigo-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {resultingStatus}
                        </span>
                      </div>
                    </div>

                    {ordPayments.length === 0 ? (
                      <div className="bg-white border border-dashed border-slate-300 rounded-xl p-3 text-center text-xs text-slate-500">
                        Sin pagos registrados (la orden quedará como <strong>PENDIENTE</strong>). Usa <strong>+ Agregar Pago / Abono</strong> si deseas registrar un pago.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {ordPayments.map((pay, idx) => {
                          const dateVal = pay.date
                            ? pay.date.split('T')[0]
                            : new Date().toISOString().split('T')[0];
                          const bsSubMethods =
                            PAYMENT_CURRENCY_OPTIONS.find((o) => o.currency === 'BS')
                              ?.subMethods || [];

                          return (
                            <div
                              key={pay.id || idx}
                              className="bg-white rounded-xl border border-slate-200 p-3 space-y-2.5"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                                <div className="sm:col-span-3">
                                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                    Fecha del Pago
                                  </label>
                                  <input
                                    type="date"
                                    value={dateVal}
                                    onChange={(e) =>
                                      handleUpdateEditPayment(idx, {
                                        date: e.target.value
                                          ? `${e.target.value}T12:00:00.000Z`
                                          : pay.date,
                                      })
                                    }
                                    className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="block text-[10px] font-bold text-emerald-700 mb-0.5">
                                    Monto ($ USD)
                                  </label>
                                  <input
                                    type="number"
                                    step="any"
                                    min={0}
                                    value={pay.amountUSD}
                                    onChange={(e) =>
                                      handleUpdateEditPayment(idx, {
                                        amountUSD: parseFloat(e.target.value) || 0,
                                      })
                                    }
                                    className="w-full px-2 py-1.5 bg-emerald-50 border border-emerald-300 rounded-lg text-xs font-mono font-bold text-emerald-950"
                                  />
                                </div>
                                <div className="sm:col-span-3">
                                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                    Moneda
                                  </label>
                                  <select
                                    value={pay.currencyCategory}
                                    onChange={(e) => {
                                      const nextCurr = e.target.value as PurchasePaymentCurrency;
                                      const opt = PAYMENT_CURRENCY_OPTIONS.find(
                                        (o) => o.currency === nextCurr
                                      );
                                      handleUpdateEditPayment(idx, {
                                        currencyCategory: nextCurr,
                                        paymentMethod: opt?.defaultMethod || pay.paymentMethod,
                                      });
                                    }}
                                    className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium"
                                  >
                                    {PAYMENT_CURRENCY_OPTIONS.map((opt) => (
                                      <option key={opt.currency} value={opt.currency}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="sm:col-span-3">
                                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                    Método / Canal
                                  </label>
                                  {pay.currencyCategory === 'BS' ? (
                                    <select
                                      value={pay.paymentMethod}
                                      onChange={(e) =>
                                        handleUpdateEditPayment(idx, {
                                          paymentMethod: e.target.value,
                                        })
                                      }
                                      className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                                    >
                                      {bsSubMethods.map((m) => (
                                        <option key={m} value={m}>
                                          {m}
                                        </option>
                                      ))}
                                      {!bsSubMethods.includes(pay.paymentMethod) && (
                                        <option value={pay.paymentMethod}>
                                          {pay.paymentMethod}
                                        </option>
                                      )}
                                    </select>
                                  ) : (
                                    <input
                                      type="text"
                                      value={pay.paymentMethod}
                                      onChange={(e) =>
                                        handleUpdateEditPayment(idx, {
                                          paymentMethod: e.target.value,
                                        })
                                      }
                                      className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                                    />
                                  )}
                                </div>
                                <div className="sm:col-span-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveEditPayment(idx)}
                                    className="p-1.5 text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-lg cursor-pointer"
                                    title="Eliminar este pago"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={pay.reference || ''}
                                  onChange={(e) =>
                                    handleUpdateEditPayment(idx, { reference: e.target.value })
                                  }
                                  placeholder="Referencia / Comprobante (opcional)"
                                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                                />
                                <input
                                  type="text"
                                  value={pay.notes || ''}
                                  onChange={(e) =>
                                    handleUpdateEditPayment(idx, { notes: e.target.value })
                                  }
                                  placeholder="Nota del pago (opcional)"
                                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                                />
                              </div>

                              {/* Cuenta de Tesorería vinculada al abono */}
                              <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 shrink-0">
                                  <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Cuenta Tesorería:</span>
                                </div>
                                <select
                                  value={pay.treasuryAccountId || ''}
                                  onChange={(e) => {
                                    const nextAccId = e.target.value;
                                    const nextAcc = treasuryAccounts.find(
                                      (a) => a.id === nextAccId
                                    );
                                    handleUpdateEditPayment(idx, {
                                      treasuryAccountId: nextAccId || undefined,
                                      treasuryAccountName: nextAcc?.name || undefined,
                                    });
                                  }}
                                  className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                                    pay.treasuryAccountId
                                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                      : 'bg-amber-50 border-amber-300 text-amber-950'
                                  }`}
                                >
                                  <option value="">
                                    Sin descontar de Tesorería (seleccionar cuenta...)
                                  </option>
                                  {treasuryAccounts.map((acc) => (
                                    <option key={acc.id} value={acc.id}>
                                      {acc.name} ({acc.currency}) · Saldo:{' '}
                                      {formatTreasuryAccountBalance(acc)}
                                    </option>
                                  ))}
                                </select>
                                {pay.deductedFromTreasury && pay.treasuryMovementId ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Descontado
                                  </span>
                                ) : pay.treasuryAccountId ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-100 text-indigo-800 text-[10px] font-bold shrink-0">
                                    Se descontará al guardar
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                                    Sin descontar
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Observaciones de la orden (Opcional)
                </label>
                <textarea
                  rows={2}
                  value={ordNotes}
                  onChange={(e) => setOrdNotes(e.target.value)}
                  placeholder="Notas sobre entrega, garantía o acuerdo con el vendedor..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ordNotifyVendorOnSave}
                  onChange={(e) => setOrdNotifyVendorOnSave(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  Al guardar, abrir WhatsApp para enviar la factura / orden en PDF al vendedor
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsOrderModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer shadow-sm inline-flex items-center gap-2"
                >
                  <Check className="w-4 h-4 text-amber-400" />
                  <span>{editingOrder ? 'Actualizar Orden' : 'Guardar Orden de Compra'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: REGISTRAR ABONO / PAGO A PROVEEDOR */}
      {paymentModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 bg-emerald-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <DollarSign className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-base">
                    Registrar Abono · #{paymentModalOrder.orderNumber}
                  </h3>
                  <p className="text-xs text-emerald-100">
                    {paymentModalOrder.supplierName} ({paymentModalOrder.supplierCode}) · Vendedor:{' '}
                    {paymentModalOrder.vendorName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOrder(null)}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAbono} className="p-6 overflow-y-auto space-y-4">
              {abonoError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{abonoError}</span>
                </div>
              )}

              {(() => {
                const rem = Math.max(
                  0,
                  Math.round((paymentModalOrder.totalUSD - (paymentModalOrder.paidAmountUSD || 0)) * 100) / 100
                );
                return (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-bold uppercase text-amber-800 block">
                        Saldo Pendiente que se debe
                      </span>
                      <span className="text-xs text-amber-900">
                        Total: {formatUSD(paymentModalOrder.totalUSD)} · Abonado:{' '}
                        {formatUSD(paymentModalOrder.paidAmountUSD || 0)}
                      </span>
                      {paymentModalOrder.hasFreight && Number(paymentModalOrder.freightAmountUSD) > 0 && (
                        <span className="text-[10px] text-amber-800 block mt-0.5">
                          Total original de factura (no incluye flete de {formatUSD(paymentModalOrder.freightAmountUSD || 0)}).
                        </span>
                      )}
                    </div>
                    <div className="text-right">
                      <span className="font-mono font-extrabold text-lg text-amber-900 block">
                        {formatUSD(rem)}
                      </span>
                      <span className="text-[11px] font-semibold text-amber-800">
                        {paymentModalOrder.paymentCurrencyCondition === 'BS_BCV'
                          ? 'Condición: Bs a Tasa BCV (día de pago)'
                          : 'Condición: Divisas ($)'}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    Monto del Abono ($ USD) *
                  </label>
                  <div className="flex items-center gap-1">
                    {[0.25, 0.5, 1].map((pct) => {
                      const rem = Math.max(
                        0,
                        paymentModalOrder.totalUSD - (paymentModalOrder.paidAmountUSD || 0)
                      );
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setAbonoAmountUSD((rem * pct).toFixed(2))}
                          className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                        >
                          {pct === 1 ? 'Todo (100%)' : `${pct * 100}%`}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <input
                  type="number"
                  step="any"
                  min={0}
                  required
                  value={abonoAmountUSD}
                  onChange={(e) => setAbonoAmountUSD(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-base font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {abonoCurrency === 'BS' && (
                  <p className="text-xs font-mono text-emerald-700 font-semibold mt-1">
                    Monto a transferir hoy en Bs (BCV {bcvRate.toFixed(2)}):{' '}
                    {formatBs((parseFloat(abonoAmountUSD) || 0) * bcvRate)}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Forma de Pago (Divisas / USDT / Bolívares) *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_CURRENCY_OPTIONS.map((opt) => (
                    <button
                      key={opt.currency}
                      type="button"
                      onClick={() => {
                        setAbonoCurrency(opt.currency);
                        setAbonoMethod(opt.defaultMethod);
                        setAbonoTreasuryAccountId(suggestTreasuryAccountId(opt.currency));
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        abonoCurrency === opt.currency
                          ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500/30'
                          : 'bg-slate-50 border-slate-200 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-0.5">
                        {renderCurrencyIcon(opt.currency)}
                        <span className="text-xs font-bold text-slate-900">{opt.label}</span>
                      </div>
                      <span className="text-[10px] text-slate-500 block">{opt.sublabel}</span>
                    </button>
                  ))}
                </div>
              </div>

              {abonoCurrency === 'BS' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Canal en Bolívares:
                  </label>
                  <select
                    value={abonoMethod}
                    onChange={(e) => setAbonoMethod(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  >
                    {PAYMENT_CURRENCY_OPTIONS.find((o) => o.currency === 'BS')?.subMethods?.map(
                      (m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      )
                    )}
                  </select>
                </div>
              )}

              {/* Cuenta de Tesorería a descontar */}
              <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-emerald-700" />
                    <span>Cuenta de Tesorería (Descontar pago)</span>
                  </label>
                  {treasuryAccounts.length === 0 && (
                    <button
                      type="button"
                      onClick={initializeDefaultTreasuryAccounts}
                      className="text-[11px] font-bold text-emerald-700 underline cursor-pointer"
                    >
                      Cargar cuentas
                    </button>
                  )}
                </div>
                <select
                  value={abonoTreasuryAccountId}
                  onChange={(e) => setAbonoTreasuryAccountId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">No descontar de Tesorería (solo registrar abono)</option>
                  {treasuryAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency}) · Saldo: {formatTreasuryAccountBalance(acc)}
                    </option>
                  ))}
                </select>
                {(() => {
                  const selectedAcc = treasuryAccounts.find((a) => a.id === abonoTreasuryAccountId);
                  const payUsd = Math.max(0, parseFloat(abonoAmountUSD) || 0);
                  if (!selectedAcc) {
                    return (
                      <p className="text-[11px] text-amber-800 font-medium">
                        Si dejas esto sin cuenta, el abono no descontará saldo de Tesorería (podrás editarlo luego para asignarlo).
                      </p>
                    );
                  }
                  const deductNative =
                    selectedAcc.currency === 'BS'
                      ? Math.round(payUsd * bcvRate * 100) / 100
                      : Math.round(payUsd * 100) / 100;
                  const nextNative = Math.round(((selectedAcc.nativeBalance || 0) - deductNative) * 100) / 100;
                  return (
                    <div className="flex items-center justify-between text-[11px] bg-white/80 px-2.5 py-1.5 rounded-lg border border-emerald-200">
                      <span className="text-slate-600 font-medium">
                        Se descontará de <strong>{selectedAcc.name}</strong>:
                      </span>
                      <span
                        className={`font-mono font-bold ${
                          nextNative < 0 ? 'text-amber-700' : 'text-emerald-800'
                        }`}
                      >
                        {selectedAcc.currency === 'BS'
                          ? `-${formatBs(deductNative)} → Saldo: ${formatBs(nextNative)}`
                          : selectedAcc.currency === 'USDT'
                            ? `-${deductNative.toFixed(2)} USDT → Saldo: ${nextNative.toFixed(2)} USDT`
                            : `-${formatUSD(deductNative)} → Saldo: ${formatUSD(nextNative)}`}
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Referencia / Comprobante
                  </label>
                  <input
                    type="text"
                    value={abonoReference}
                    onChange={(e) => setAbonoReference(e.target.value)}
                    placeholder="Ej: Ref 123456 / Hash"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nota del abono
                  </label>
                  <input
                    type="text"
                    value={abonoNotes}
                    onChange={(e) => setAbonoNotes(e.target.value)}
                    placeholder="Opcional"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={abonoNotifyVendor}
                  onChange={(e) => setAbonoNotifyVendor(e.target.checked)}
                  className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  Notificar inmediatamente al vendedor por WhatsApp ({paymentModalOrder.vendorPhone}) con el abono aplicado, el saldo restante y PDF actualizado.
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setPaymentModalOrder(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer shadow-sm"
                >
                  Confirmar Abono y Notificar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: MARCAR MERCANCÍA RECIBIDA */}
      {receiveModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-indigo-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PackageCheck className="w-5 h-5" />
                <h3 className="font-bold text-sm">
                  Recepción de Mercancía · #{receiveModalOrder.orderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReceiveModalOrder(null)}
                className="p-1 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Fecha de llegada de la mercancía:
                </label>
                <input
                  type="date"
                  value={receiveModalDate}
                  onChange={(e) => setReceiveModalDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono"
                />
              </div>

              {!receiveModalOrder.stockApplied && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={receiveModalApplyStock}
                    onChange={(e) => setReceiveModalApplyStock(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-600"
                  />
                  <span>
                    Sumar automáticamente al <strong>Inventario</strong> los repuestos vinculados de esta orden ({receiveModalOrder.items.length} ítems) y actualizar su precio de costo ($)
                    {receiveModalOrder.hasFreight && Number(receiveModalOrder.freightAmountUSD) > 0
                      ? ` (incluyendo +${calculatePurchaseFreight(
                          receiveModalOrder.hasFreight,
                          receiveModalOrder.freightAmountUSD,
                          getPurchaseFreightBaseTotalUSD(
                            receiveModalOrder.declaredInvoiceTotalUSD,
                            receiveModalOrder.totalUSD
                          )
                        ).freightPercentage.toFixed(2)}% de flete en los artículos marcados)`
                      : ''}.
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReceiveModalOrder(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReceive}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Confirmar Recepción
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: DETALLE E HISTORIAL DE ABONOS */}
      {detailOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base">
                  Detalle de Orden #{detailOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-300">
                  [{detailOrder.supplierCode}] {detailOrder.supplierName} · Vendedor:{' '}
                  {detailOrder.vendorName} ({detailOrder.vendorPhone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">
                    Total Orden
                  </span>
                  <span className="font-mono font-bold text-sm text-slate-900">
                    {formatUSD(detailOrder.totalUSD)}
                  </span>
                </div>
                <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                  <span className="text-[10px] text-emerald-700 font-bold uppercase block">
                    Total Pagado
                  </span>
                  <span className="font-mono font-bold text-sm text-emerald-800">
                    {formatUSD(detailOrder.paidAmountUSD || 0)}
                  </span>
                </div>
                <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
                  <span className="text-[10px] text-amber-800 font-bold uppercase block">
                    Saldo Pendiente
                  </span>
                  <span className="font-mono font-bold text-sm text-amber-900">
                    {formatUSD(Math.max(0, detailOrder.totalUSD - (detailOrder.paidAmountUSD || 0)))}
                  </span>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">
                    Recepción
                  </span>
                  <span className="font-bold text-slate-900">
                    {detailOrder.receivedStatus === 'RECIBIDA'
                      ? `Recibida (${detailOrder.receivedDate || 'Sí'})`
                      : 'Pendiente'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200">
                <span className="text-slate-600 font-semibold">
                  Condición: <strong className="text-slate-900">{detailOrder.paymentType === 'CREDITO' ? `A Crédito (${detailOrder.creditDays || 15} días)` : 'De Contado'}</strong>
                </span>
                <span
                  className={`font-bold px-2.5 py-0.5 rounded-md ${
                    detailOrder.paymentCurrencyCondition === 'BS_BCV'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {detailOrder.paymentCurrencyCondition === 'BS_BCV'
                    ? 'Moneda de Pago: Bs a Tasa BCV (según día de pago)'
                    : 'Moneda de Pago: Divisas ($ USD)'}
                </span>
              </div>

              {detailOrder.hasFreight && Number(detailOrder.freightAmountUSD) > 0 && (() => {
                const detailFreight = calculatePurchaseFreight(
                  detailOrder.hasFreight,
                  detailOrder.freightAmountUSD,
                  getPurchaseFreightBaseTotalUSD(
                    detailOrder.declaredInvoiceTotalUSD,
                    detailOrder.totalUSD
                  )
                );
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 px-3.5 py-2.5 rounded-xl border border-amber-200 text-amber-950">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Truck className="w-3.5 h-3.5 text-amber-600" />
                      <span>
                        Flete pagado:{' '}
                        <strong className="font-mono">{formatUSD(detailFreight.freightAmountUSD)}</strong>{' '}
                        ({detailFreight.freightPercentage.toFixed(2)}% sobre la factura)
                      </span>
                    </span>
                    <span className="text-[11px] text-amber-800">
                      Solo aplicado al costo en inventario · No altera total ni abonos
                    </span>
                  </div>
                );
              })()}

              <div>
                <h4 className="font-bold text-slate-800 mb-2">
                  Historial de Pagos y Abonos ({detailOrder.payments?.length || 0})
                </h4>
                {!detailOrder.payments || detailOrder.payments.length === 0 ? (
                  <p className="text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200">
                    No se han registrado abonos todavía en esta orden.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailOrder.payments.map((pay) => {
                      const isDeducted = Boolean(
                        pay.deductedFromTreasury && pay.treasuryAccountName
                      );
                      return (
                        <div
                          key={pay.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900">
                              {renderCurrencyIcon(pay.currencyCategory)}
                              <span>{pay.paymentMethod}</span>
                              {pay.reference && (
                                <span className="font-mono text-[11px] text-slate-500">
                                  · Ref: {pay.reference}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] text-slate-500">
                                {new Date(pay.date).toLocaleString('es-VE')}
                                {pay.notes ? ` · ${pay.notes}` : ''}
                              </span>
                            </div>
                            <div>
                              {isDeducted ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                  <Building2 className="w-3 h-3" />
                                  Descontado en Tesorería: {pay.treasuryAccountName}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  <AlertTriangle className="w-3 h-3" />
                                  Sin descontar de Tesorería
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                            <div className="text-right font-mono">
                              <span className="font-bold text-emerald-700 block">
                                {formatUSD(pay.amountUSD)}
                              </span>
                              {pay.currencyCategory === 'BS' && pay.amountBs > 0 && (
                                <span className="text-[10px] text-slate-500">
                                  {formatBs(pay.amountBs)}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => openEditPaymentModal(detailOrder, pay)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                isDeducted
                                  ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                                  : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                              }`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{isDeducted ? 'Editar' : 'Asignar Cuenta'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    downloadPurchaseOrderPDF(detailOrder, settings, products).catch((err) =>
                      console.warn('Error descargando PDF de orden de compra:', err)
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-semibold text-xs rounded-xl cursor-pointer"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Descargar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = detailOrder;
                    setDetailOrder(null);
                    openEditOrderModal(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-xs rounded-xl cursor-pointer"
                >
                  <Edit3 className="w-4 h-4 text-amber-700" />
                  <span>Editar Orden</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5B: EDITAR ABONO Y ASIGNAR CUENTA DE TESORERÍA */}
      {editingPaymentTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Edit3 className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="font-bold text-base">
                    Editar Abono · Orden #{editingPaymentTarget.order.orderNumber}
                  </h3>
                  <p className="text-xs text-slate-300">
                    {editingPaymentTarget.order.supplierName} · Vincula o cambia la cuenta de Tesorería
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingPaymentTarget(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedPayment} className="p-6 overflow-y-auto space-y-4">
              {editPayError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{editPayError}</span>
                </div>
              )}

              {/* Estado actual en Tesorería */}
              {editingPaymentTarget.payment.deductedFromTreasury &&
              editingPaymentTarget.payment.treasuryAccountName ? (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Actualmente descontado de{' '}
                    <strong>{editingPaymentTarget.payment.treasuryAccountName}</strong>. Si cambias el monto o la cuenta, se revertirá el movimiento anterior y se aplicará el nuevo automáticamente.
                  </span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Este abono <strong>aún no se ha descontado de Tesorería</strong>. Selecciona abajo la cuenta desde la cual realizaste el pago para descontarlo automáticamente.
                  </span>
                </div>
              )}

              {/* Cuenta de Tesorería (Destacado) */}
              <div className="bg-emerald-50/80 border-2 border-emerald-300 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-emerald-700" />
                    <span>Cuenta de Tesorería (De donde salió el pago) *</span>
                  </label>
                  {treasuryAccounts.length === 0 && (
                    <button
                      type="button"
                      onClick={initializeDefaultTreasuryAccounts}
                      className="text-[11px] font-bold text-emerald-700 underline cursor-pointer"
                    >
                      Cargar cuentas
                    </button>
                  )}
                </div>
                <select
                  value={editPayTreasuryAccountId}
                  onChange={(e) => setEditPayTreasuryAccountId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white border border-emerald-400 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">No descontar de Tesorería (sin cuenta asignada)</option>
                  {treasuryAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency}) · Saldo actual:{' '}
                      {formatTreasuryAccountBalance(acc)}
                    </option>
                  ))}
                </select>
                {(() => {
                  const selectedAcc = treasuryAccounts.find(
                    (a) => a.id === editPayTreasuryAccountId
                  );
                  const prevWasDeducted = Boolean(
                    editingPaymentTarget.payment.deductedFromTreasury &&
                      editingPaymentTarget.payment.treasuryMovementId
                  );
                  const prevAccId = editingPaymentTarget.payment.treasuryAccountId || '';
                  const payUsd = Math.max(0, parseFloat(editPayAmountUSD) || 0);
                  const payBs = Math.max(
                    0,
                    parseFloat(editPayAmountBs) || Math.round(payUsd * (editPayBcvRate || bcvRate || 1) * 100) / 100
                  );

                  if (!selectedAcc) {
                    return prevWasDeducted ? (
                      <p className="text-[11px] font-semibold text-amber-800">
                        Al guardar, se revertirá el descuento anterior en{' '}
                        <strong>{editingPaymentTarget.payment.treasuryAccountName}</strong> y este abono quedará sin cuenta de Tesorería.
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-600">
                        Este abono permanecerá sin descontar de Tesorería.
                      </p>
                    );
                  }

                  const deductNative =
                    selectedAcc.currency === 'BS' ? payBs : Math.round(payUsd * 100) / 100;
                  // If editing the same account that already had a deduction, account for the reversal first in preview
                  const prevRevertNative =
                    prevWasDeducted && prevAccId === selectedAcc.id
                      ? selectedAcc.currency === 'BS'
                        ? Number(editingPaymentTarget.payment.amountBs) || 0
                        : Number(editingPaymentTarget.payment.amountUSD) || 0
                      : 0;
                  const projectedNative =
                    Math.round(((selectedAcc.nativeBalance || 0) + prevRevertNative - deductNative) * 100) / 100;

                  return (
                    <div className="bg-white/90 px-3 py-2 rounded-lg border border-emerald-200 text-[11px] space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600 font-medium">
                          {prevWasDeducted && prevAccId !== selectedAcc.id
                            ? `Revertirá en ${editingPaymentTarget.payment.treasuryAccountName} y descontará en ${selectedAcc.name}:`
                            : `Descuento en ${selectedAcc.name}:`}
                        </span>
                        <span className="font-mono font-bold text-rose-700">
                          {selectedAcc.currency === 'BS'
                            ? `-${formatBs(deductNative)}`
                            : selectedAcc.currency === 'USDT'
                              ? `-${deductNative.toFixed(2)} USDT`
                              : `-${formatUSD(deductNative)}`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Saldo proyectado de la cuenta:</span>
                        <span
                          className={`font-mono font-extrabold ${
                            projectedNative < 0 ? 'text-amber-700' : 'text-emerald-800'
                          }`}
                        >
                          {selectedAcc.currency === 'BS'
                            ? formatBs(projectedNative)
                            : selectedAcc.currency === 'USDT'
                              ? `${projectedNative.toFixed(2)} USDT`
                              : formatUSD(projectedNative)}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Fecha del Abono
                  </label>
                  <input
                    type="date"
                    value={editPayDate}
                    onChange={(e) => setEditPayDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Monto ($ USD) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    required
                    value={editPayAmountUSD}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditPayAmountUSD(val);
                      const num = parseFloat(val);
                      if (!isNaN(num) && num >= 0) {
                        setEditPayAmountBs(
                          (Math.round(num * (editPayBcvRate || bcvRate || 1) * 100) / 100).toFixed(2)
                        );
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Equivalente (Bs)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={editPayAmountBs}
                    onChange={(e) => setEditPayAmountBs(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono font-semibold text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Forma de Pago
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_CURRENCY_OPTIONS.map((opt) => (
                    <button
                      key={opt.currency}
                      type="button"
                      onClick={() => {
                        setEditPayCurrency(opt.currency);
                        setEditPayMethod(opt.defaultMethod);
                      }}
                      className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                        editPayCurrency === opt.currency
                          ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500/30'
                          : 'bg-slate-50 border-slate-200 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        {renderCurrencyIcon(opt.currency)}
                        <span className="text-xs font-bold text-slate-900">{opt.label}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {editPayCurrency === 'BS' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Canal en Bolívares:
                  </label>
                  <select
                    value={editPayMethod}
                    onChange={(e) => setEditPayMethod(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  >
                    {PAYMENT_CURRENCY_OPTIONS.find((o) => o.currency === 'BS')?.subMethods?.map(
                      (m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      )
                    )}
                    {!PAYMENT_CURRENCY_OPTIONS.find((o) => o.currency === 'BS')?.subMethods?.includes(
                      editPayMethod
                    ) && <option value={editPayMethod}>{editPayMethod}</option>}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Referencia / Comprobante
                  </label>
                  <input
                    type="text"
                    value={editPayReference}
                    onChange={(e) => setEditPayReference(e.target.value)}
                    placeholder="Ej: Ref 123456 / Hash"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nota del abono
                  </label>
                  <input
                    type="text"
                    value={editPayNotes}
                    onChange={(e) => setEditPayNotes(e.target.value)}
                    placeholder="Opcional"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
                <div>
                  {!confirmDeleteEditPay ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteEditPay(true)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar abono</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleDeleteEditedPayment}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Confirmar eliminar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteEditPay(false)}
                        className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingPaymentTarget(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer shadow-sm"
                  >
                    Guardar y Actualizar Tesorería
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: CONFIRMAR ELIMINACIÓN */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="font-bold text-base text-slate-900">
                ¿Eliminar {confirmDelete.type === 'order' ? 'Orden de Compra' : 'Proveedor'}?
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              Estás por eliminar permanentemente <strong>{confirmDelete.label}</strong>. Esta acción no se puede deshacer.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmDelete.type === 'order') {
                    deletePurchaseOrder(confirmDelete.id);
                  } else {
                    deleteSupplier(confirmDelete.id);
                  }
                  setConfirmDelete(null);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Sí, Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 7: IMPORTAR ORDEN DE COMPRA DESDE EXCEL */}
      <ImportPurchaseOrderExcelModal
        isOpen={isImportExcelModalOpen}
        onClose={() => setIsImportExcelModalOpen(false)}
        existingProducts={products}
        suppliers={suppliers}
        hasExistingOrderItems={ordItems.length > 0}
        onImportConfirmed={handleExcelOrderImported}
      />

      {/* MODAL 8: FICHA COMPLETA DE PRODUCTO (MISMO FORMULARIO DE INVENTARIO) */}
      <ProductFormModal
        isOpen={productModalData.isOpen}
        onClose={() => setProductModalTarget(null)}
        mode="purchase_order"
        isEditing={productModalData.isEditing}
        initialProduct={productModalData.initialProduct}
        excludeProductId={productModalData.excludeProductId}
        extraReservedSkus={productModalData.extraReservedSkus}
        extraReservedBarcodes={productModalData.extraReservedBarcodes}
        bcvRateOverride={parseFloat(ordBcvRate) > 0 ? parseFloat(ordBcvRate) : bcvRate}
        defaultStock={1}
        initialPurchaseQuantity={productModalData.initialPurchaseQuantity}
        existingWarehouseStockHint={productModalData.existingWarehouseStockHint}
        existingVariantStockById={productModalData.existingVariantStockById}
        freightPercentageHint={
          ordHasFreight && ordFreightInfo.freightPercentage > 0
            ? ordFreightInfo.freightPercentage
            : undefined
        }
        freightCostMultiplier={
          ordHasFreight && ordFreightInfo.costMultiplier > 1
            ? ordFreightInfo.costMultiplier
            : undefined
        }
        initialApplyFreight={productModalData.initialApplyFreight}
        zIndexClass="z-[70]"
        sessionKey={productModalData.sessionKey}
        onSave={handleSaveProductFromModal}
        onToast={(msg) => {
          setSaveFeedback(msg);
          window.setTimeout(() => setSaveFeedback(null), 4000);
        }}
      />
    </div>
  );
};
