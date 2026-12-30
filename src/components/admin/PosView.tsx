import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Product,
  ProductVariant,
  productTracksInventory,
  DEFAULT_PRODUCTION_TIME_LABEL,
  getProductUnitInfo,
  formatProductWeight,
  PaymentMethod,
  PagoMovilAccountOption,
  SaleItem,
  SalePaymentType,
  MercadoLibreDeliveryType,
  MercadoLibreShippingCourier,
  MercadoLibreDeliveryStatus,
  SalePaymentSplit,
  SaleSplitCondition,
  PaymentCurrencyMode,
  ProductCategory,
  getProductCategories,
  doesProductMatchCategory,
  normalizeProductCategories,
  OpenAccount,
  Sale,
  isSeatCoverSaleItem,
  buildSeatCoverFabricationLabor,
  SeatCoverDeliveryMode,
  SEAT_COVER_CHANNEL_LABELS,
  deriveSeatCoverStage,
  mapSeatCoverStageToOrderStatus,
  SeatCoverProductionData,
  ServiceOrderPaymentStatus,
} from '../../types';
import {
  productHasVariants,
  getVariantById,
  getVariantOrProductStock,
  getVariantEffectiveUnitPrice,
  formatProductVariantLabel,
  formatProductNameWithVariant,
  getCartLineKey,
  getProductVariantDimensions,
  doesProductVariantMatchQuery,
  getProductDisplaySkuSummary,
  getProductDisplayBarcodeSummary,
  getVariantEffectiveCostPrice,
  getProductVariantPriceRange,
} from '../../utils/productVariants';
import {
  findDuplicateSkuOwner,
  formatDuplicateSkuMessage,
  generateUniqueRandomSku,
  normalizeSkuKey,
} from '../../utils/skuValidation';
import { safeSetStorageJson } from '../../utils/safeStorage';
import {
  getScopedDraftKey,
  readPosQuickDraftSummary,
  removeDraftKey,
  formatDraftSavedAt,
} from '../../utils/productDrafts';
import {
  SeatCoverLaborSection,
  SeatCoverLaborDraft,
  EMPTY_SEAT_COVER_LABOR_DRAFT,
} from './SeatCoverLaborSection';
import { formatUSD, formatBs, buildInvoiceWhatsAppMessage, buildMercadoLibreDebtWhatsAppMessage } from '../../utils/whatsapp';
import { getProductImages } from '../../utils/imageUrl';
import {
  fetchBcvRateForDate,
  formatYmdToVeDisplay,
  getVenezuelaTodayYmd,
} from '../../services/bcvService';
import {
  OpenAccountsPanel,
  OpenAccountDetailModal,
  SettleOpenAccountModal,
  buildOpenAccountWhatsAppMessage,
} from './OpenAccountsModals';
import {
  Search,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  CheckCircle2,
  Printer,
  MessageSquare,
  User,
  Phone,
  CreditCard,
  Percent,
  FileText,
  Boxes,
  TrendingUp,
  Barcode,
  Banknote,
  Building2,
  Calendar,
  Clock,
  Package,
  PackagePlus,
  ExternalLink,
  Bell,
  DollarSign,
  Edit3,
  RotateCcw,
  X,
  Save,
  Tag,
  AlertCircle,
  MapPin,
  BookmarkCheck,
  Layers,
  ArrowLeftRight,
  Truck,
  ClipboardList,
  Wrench,
  Bike,
  Scale,
  History,
  RefreshCw,
  Loader2,
  Scissors,
  Store,
  Calculator,
  Copy,
  Check,
} from 'lucide-react';

const OTHER_VENEZUELAN_STATES = [
  'Distrito Capital',
  'Miranda',
  'Carabobo',
  'Zulia',
  'Lara',
  'Aragua',
  'Táchira',
  'Trujillo',
  'Barinas',
  'Anzoátegui',
  'Bolívar',
  'Falcón',
  'Portuguesa',
  'Yaracuy',
  'Sucre',
  'Monagas',
  'Nueva Esparta',
  'Guárico',
  'Cojedes',
  'Apure',
  'La Guaira',
  'Amazonas',
  'Delta Amacuro',
  'Otro Estado (Fuera de Mérida)',
];

const SHIPPING_AGENCY_OPTIONS = ['MRW', 'ZOOM', 'TEALCA', 'DOMESA', 'Liberty Express', 'Otro'];

export interface PosCartItem {
  product: Product;
  quantity: number;
  customPrice?: number | string;
  variantId?: string;
  variantLabel?: string;
}

export const PosView: React.FC = () => {
  const {
    products,
    categories: productCategories,
    addCategory,
    customers,
    sales,
    technicians,
    createSale,
    createServiceOrder,
    addProduct,
    updateProduct,
    settings,
    setWhatsappModalData,
    setSelectedInvoice,
    pendingMercadoLibreSales,
    mercadolibreDebtUSD,
    openAccounts,
    openCustomerAccount,
    addItemsToOpenAccount,
    updateOpenAccountItem,
    removeOpenAccountItem,
    updateOpenAccountMeta,
    cancelOpenAccount,
    settleOpenAccount,
    fetchRecentSalesOnDemand,
    currentUser,
  } = useApp();

  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [posCart, setPosCart] = useState<PosCartItem[]>([]);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [variantPickerProduct, setVariantPickerProduct] = useState<Product | null>(null);
  const [posCoverLabor, setPosCoverLabor] = useState<SeatCoverLaborDraft>(
    EMPTY_SEAT_COVER_LABOR_DRAFT
  );
  const [sendCoverToUpholstery, setSendCoverToUpholstery] = useState(false);
  const [posCoverDeliveryMode, setPosCoverDeliveryMode] = useState<'AUTO' | SeatCoverDeliveryMode>('AUTO');
  const [posCoverModel, setPosCoverModel] = useState('');
  const [posCoverColorMaterial, setPosCoverColorMaterial] = useState('');

  // On-demand recent invoices modal state (never preloaded when opening POS)
  const [isRecentInvoicesOpen, setIsRecentInvoicesOpen] = useState(false);
  const [recentInvoices, setRecentInvoices] = useState<Sale[]>([]);
  const [recentInvoicesTotal, setRecentInvoicesTotal] = useState(0);
  const [recentInvoicesHasMore, setRecentInvoicesHasMore] = useState(false);
  const [recentInvoicesLimit, setRecentInvoicesLimit] = useState(15);
  const [recentInvoicesSearch, setRecentInvoicesSearch] = useState('');
  const [isLoadingRecentInvoices, setIsLoadingRecentInvoices] = useState(false);
  const [recentInvoicesError, setRecentInvoicesError] = useState<string | null>(null);

  // Customer form (Venezuela)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerDocument, setCustomerDocument] = useState('');

  // Customer autocomplete search state
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [activeSuggestionSource, setActiveSuggestionSource] = useState<'search' | 'name' | 'document' | null>(null);
  const [highlightedCustomerIdx, setHighlightedCustomerIdx] = useState<number>(0);
  const customerBoxRef = useRef<HTMLDivElement | null>(null);
  const customerSearchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (customerBoxRef.current && !customerBoxRef.current.contains(e.target as Node)) {
        setActiveSuggestionSource(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Helper for effective unit price in cart (permite modificar el precio de venta)
  const getItemEffectivePrice = (item: PosCartItem): number => {
    if (item.customPrice !== undefined && item.customPrice !== '') {
      const val = Number(item.customPrice);
      return isNaN(val) || val < 0 ? 0 : val;
    }
    const variant = getVariantById(item.product, item.variantId);
    return getVariantEffectiveUnitPrice(item.product, variant);
  };

  const handleUpdateUnitPrice = (lineKey: string, val: string) => {
    setPosCart((prev) =>
      prev.map((item) => {
        if (getCartLineKey(item.product.id, item.variantId) === lineKey) {
          return { ...item, customPrice: val };
        }
        return item;
      })
    );
  };

  const handleResetUnitPrice = (lineKey: string) => {
    setPosCart((prev) =>
      prev.map((item) => {
        if (getCartLineKey(item.product.id, item.variantId) === lineKey) {
          return { ...item, customPrice: undefined };
        }
        return item;
      })
    );
  };

  // Helper for credit due date (local YYYY-MM-DD, optionally relative to sale date)
  const getDefaultDueDate = (days: number = 7, baseYmd?: string) => {
    const safeDays = Math.max(1, Math.floor(days) || 7);
    const pad = (n: number) => String(n).padStart(2, '0');
    let d: Date;
    if (baseYmd) {
      const m = baseYmd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (m) {
        d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
      } else {
        d = new Date();
      }
    } else {
      d = new Date();
    }
    d.setDate(d.getDate() + safeDays);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  // Sale metadata
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Pago Móvil');
  const [pagoMovilAccount, setPagoMovilAccount] =
    useState<PagoMovilAccountOption>('BANESCO_PERSONAL');
  const [discountUSD, setDiscountUSD] = useState<number>(0);
  const [saleNotes, setSaleNotes] = useState('');

  // Gastos de Envío Nacional (Ventas a otros estados distintos a Mérida)
  const [hasShipping, setHasShipping] = useState<boolean>(false);
  const [shippingCurrencyMode, setShippingCurrencyMode] = useState<PaymentCurrencyMode>('USD');
  const [shippingCostUSDInput, setShippingCostUSDInput] = useState<string>('');
  const [shippingCostBsInput, setShippingCostBsInput] = useState<string>('');
  const [shippingState, setShippingState] = useState<string>('Distrito Capital');
  const [shippingAgency, setShippingAgency] = useState<string>('MRW');
  const [shippingNotes, setShippingNotes] = useState<string>('');

  // Condición de Venta: De Contado, Pago Mixto, A Crédito, Apartado, MercadoLibre o Abrir Cuenta del Día
  const [paymentType, setPaymentType] = useState<SalePaymentType>('CONTADO');
  const [isOpenAccountMode, setIsOpenAccountMode] = useState<boolean>(false);
  const [openAccountSubMode, setOpenAccountSubMode] = useState<'NUEVA' | 'SUMAR'>('NUEVA');
  const [targetOpenAccountId, setTargetOpenAccountId] = useState<string | null>(null);
  const [openAccountWorkshop, setOpenAccountWorkshop] = useState<string>('');
  const [openAccountMoto, setOpenAccountMoto] = useState<string>('');
  const [openAccountPickupNote, setOpenAccountPickupNote] = useState<string>('');
  const [inspectingAccountId, setInspectingAccountId] = useState<string | null>(null);
  const [settlingAccountId, setSettlingAccountId] = useState<string | null>(null);

  const activeOpenAccounts = useMemo(
    () => openAccounts.filter((a) => a.status === 'ABIERTA'),
    [openAccounts]
  );
  const targetOpenAccount = useMemo(
    () => activeOpenAccounts.find((a) => a.id === targetOpenAccountId) || null,
    [activeOpenAccounts, targetOpenAccountId]
  );
  const inspectingAccount = useMemo(
    () => openAccounts.find((a) => a.id === inspectingAccountId) || null,
    [openAccounts, inspectingAccountId]
  );
  const settlingAccount = useMemo(
    () => activeOpenAccounts.find((a) => a.id === settlingAccountId) || null,
    [activeOpenAccounts, settlingAccountId]
  );
  const [creditDays, setCreditDays] = useState<number>(7);
  const [creditDaysInput, setCreditDaysInput] = useState<string>('7');
  const [creditDueDate, setCreditDueDate] = useState<string>(() => getDefaultDueDate(7));
  const [creditPaidAmount, setCreditPaidAmount] = useState<string>('');
  const [creditPaidAmountBs, setCreditPaidAmountBs] = useState<string>('');
  const [creditPaidCurrencyMode, setCreditPaidCurrencyMode] = useState<PaymentCurrencyMode>('BS');

  // Estado de Desglose para Pago Mixto (2 o más formas de pago simultáneas, Contado y/o Crédito)
  type MixtoCurrencyMode = 'BS' | 'USD';
  const isBsPaymentMethod = (method: PaymentMethod): boolean =>
    method === 'Pago Móvil' ||
    method === 'Efectivo Bs' ||
    method === 'Punto de Venta (Bs)' ||
    method === 'Transferencia Bancaria Bs';

  interface MixtoSplitDraft {
    id: string;
    splitType: SaleSplitCondition;
    currencyMode: MixtoCurrencyMode;
    paymentMethod: PaymentMethod;
    pagoMovilAccount: PagoMovilAccountOption;
    amountUSD: string;
    amountBs: string;
    reference: string;
  }
  const createDefaultMixtoSplits = (): MixtoSplitDraft[] => [
    {
      id: `mix-1-${Date.now()}`,
      splitType: 'CONTADO',
      currencyMode: 'BS',
      paymentMethod: 'Pago Móvil',
      pagoMovilAccount: 'BANESCO_PERSONAL',
      amountUSD: '',
      amountBs: '',
      reference: '',
    },
    {
      id: `mix-2-${Date.now()}`,
      splitType: 'CONTADO',
      currencyMode: 'USD',
      paymentMethod: 'Dólares Efectivo (USD)',
      pagoMovilAccount: 'BANESCO_PERSONAL',
      amountUSD: '',
      amountBs: '',
      reference: '',
    },
  ];
  const [mixtoSplits, setMixtoSplits] = useState<MixtoSplitDraft[]>(() => createDefaultMixtoSplits());

  // MercadoLibre Commission & Delivery/Tracking State
  const [mlCommissionMode, setMlCommissionMode] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [mlCommissionRate, setMlCommissionRate] = useState<number | ''>(11);
  const [mlCommissionUSD, setMlCommissionUSD] = useState<number | ''>('');
  const [mlDeliveryType, setMlDeliveryType] = useState<MercadoLibreDeliveryType>('ENVIO');
  const [mlShippingCourier, setMlShippingCourier] = useState<MercadoLibreShippingCourier>('Zoom');
  const [mlTrackingNumber, setMlTrackingNumber] = useState('');
  const [mlDeliveryStatus, setMlDeliveryStatus] =
    useState<MercadoLibreDeliveryStatus>('EN_ESPERA_AGENCIA');
  const [lastMlNotification, setLastMlNotification] = useState<{ message: string; url: string; debtUSD: number } | null>(null);

  // Manual service/labor entry (in USD)
  const [customServiceName, setCustomServiceName] = useState('');
  const [customServicePriceUSD, setCustomServicePriceUSD] = useState<number | ''>('');
  const [showCustomService, setShowCustomService] = useState(false);

  // Estado para registro de repuesto NO registrado sobre la marcha
  const [showQuickRegisterModal, setShowQuickRegisterModal] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickCategory, setQuickCategory] = useState<ProductCategory>('Motor');
  const [quickCategories, setQuickCategories] = useState<ProductCategory[]>(['Motor']);
  const [isAddingQuickCategory, setIsAddingQuickCategory] = useState(false);
  const [newQuickCategoryName, setNewQuickCategoryName] = useState('');
  const [quickPriceUSD, setQuickPriceUSD] = useState<number | ''>('');
  const [quickCostUSD, setQuickCostUSD] = useState<number | ''>('');
  const [quickQuantityToSell, setQuickQuantityToSell] = useState<number>(1);
  const [quickStock, setQuickStock] = useState<number | ''>(1);
  const [quickBrand, setQuickBrand] = useState('');
  const [quickCompatibility, setQuickCompatibility] = useState('');
  const [quickLocation, setQuickLocation] = useState('');
  const [quickSku, setQuickSku] = useState('');
  const [quickBarcode, setQuickBarcode] = useState('');
  const [quickSaveToCatalog, setQuickSaveToCatalog] = useState(true);
  const [quickFormError, setQuickFormError] = useState<string | null>(null);
  const [quickDraftSavedAt, setQuickDraftSavedAt] = useState<string>('');
  const [pendingQuickDraft, setPendingQuickDraft] = useState<{
    quickName: string;
    quickCategory: ProductCategory;
    quickCategories: ProductCategory[];
    quickPriceUSD: number | '';
    quickCostUSD: number | '';
    quickQuantityToSell: number;
    quickStock: number | '';
    quickBrand: string;
    quickCompatibility: string;
    quickLocation: string;
    quickSku: string;
    quickBarcode: string;
    quickSaveToCatalog: boolean;
    savedAt: string;
  } | null>(null);
  const [showQuickCloseConfirm, setShowQuickCloseConfirm] = useState(false);
  const quickDraftSkipNextRef = useRef(false);
  const quickDraftOwnedRef = useRef(false);
  const posQuickDraftKey = useMemo(
    () => getScopedDraftKey('draft_pos_quick_new_v1', currentUser?.id),
    [currentUser?.id]
  );
  const posQuickDraftRef = useRef<{
    isOpen: boolean;
    key: string;
    hasPending: boolean;
    data: {
      quickName: string;
      quickCategory: ProductCategory;
      quickCategories: ProductCategory[];
      quickPriceUSD: number | '';
      quickCostUSD: number | '';
      quickQuantityToSell: number;
      quickStock: number | '';
      quickBrand: string;
      quickCompatibility: string;
      quickLocation: string;
      quickSku: string;
      quickBarcode: string;
      quickSaveToCatalog: boolean;
    };
  }>({
    isOpen: false,
    key: posQuickDraftKey,
    hasPending: false,
    data: {
      quickName: '',
      quickCategory: 'Motor',
      quickCategories: ['Motor'],
      quickPriceUSD: '',
      quickCostUSD: '',
      quickQuantityToSell: 1,
      quickStock: 1,
      quickBrand: '',
      quickCompatibility: '',
      quickLocation: '',
      quickSku: '',
      quickBarcode: '',
      quickSaveToCatalog: true,
    },
  });

  // Estado para edición rápida de repuesto (desde el carrito o catálogo en POS)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<ProductCategory>('Motor');
  const [editCategories, setEditCategories] = useState<ProductCategory[]>(['Motor']);
  const [isAddingEditCategory, setIsAddingEditCategory] = useState(false);
  const [newEditCategoryName, setNewEditCategoryName] = useState('');
  const [editPriceUSD, setEditPriceUSD] = useState<number | ''>('');
  const [editCostUSD, setEditCostUSD] = useState<number | ''>('');
  const [editStock, setEditStock] = useState<number | ''>(1);
  const [editBrand, setEditBrand] = useState('');
  const [editCompatibility, setEditCompatibility] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editSku, setEditSku] = useState('');
  const [editBarcode, setEditBarcode] = useState('');
  const [editFormError, setEditFormError] = useState<string | null>(null);

  const duplicateQuickSkuProduct = useMemo(() => {
    return findDuplicateSkuOwner(products, quickSku);
  }, [products, quickSku]);

  const duplicateEditSkuProduct = useMemo(() => {
    if (!editingProduct || productHasVariants(editingProduct)) return null;
    return findDuplicateSkuOwner(products, editSku, { excludeProductId: editingProduct.id });
  }, [products, editSku, editingProduct]);

  // Toast de notificación y error de validación en POS
  const [posToast, setPosToast] = useState<{ message: string; type: 'success' | 'info' | 'error' } | null>(null);
  const [posFormError, setPosFormError] = useState<string | null>(null);
  const [isSubmittingSale, setIsSubmittingSale] = useState(false);
  const isSubmittingSaleRef = useRef(false);

  const showToast = (message: string, type: 'success' | 'info' | 'error' = 'success') => {
    setPosToast({ message, type });
    setTimeout(() => setPosToast(null), 4500);
  };

  const lastAlertedQuickSkuRef = useRef<string>('');
  useEffect(() => {
    if (!showQuickRegisterModal || !duplicateQuickSkuProduct) {
      lastAlertedQuickSkuRef.current = '';
      return;
    }
    const key = normalizeSkuKey(quickSku);
    if (key && lastAlertedQuickSkuRef.current !== key) {
      lastAlertedQuickSkuRef.current = key;
      showToast(formatDuplicateSkuMessage(quickSku, duplicateQuickSkuProduct), 'error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showQuickRegisterModal, quickSku, duplicateQuickSkuProduct]);

  const lastAlertedEditSkuRef = useRef<string>('');
  useEffect(() => {
    if (!editingProduct || !duplicateEditSkuProduct) {
      lastAlertedEditSkuRef.current = '';
      return;
    }
    const key = `${editingProduct.id}:${normalizeSkuKey(editSku)}`;
    if (lastAlertedEditSkuRef.current !== key) {
      lastAlertedEditSkuRef.current = key;
      showToast(formatDuplicateSkuMessage(editSku, duplicateEditSkuProduct), 'error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingProduct, editSku, duplicateEditSkuProduct]);

  const hasMeaningfulQuickDraft = (d: {
    quickName: string;
    quickPriceUSD: number | '';
    quickCostUSD: number | '';
    quickBrand: string;
    quickCompatibility: string;
    quickLocation: string;
  }): boolean =>
    Boolean(
      d.quickName.trim() ||
        d.quickBrand.trim() ||
        d.quickCompatibility.trim() ||
        d.quickLocation.trim() ||
        Number(d.quickPriceUSD) > 0 ||
        Number(d.quickCostUSD) > 0
    );

  posQuickDraftRef.current = {
    isOpen: showQuickRegisterModal,
    key: posQuickDraftKey,
    hasPending: Boolean(pendingQuickDraft),
    data: {
      quickName,
      quickCategory,
      quickCategories,
      quickPriceUSD,
      quickCostUSD,
      quickQuantityToSell,
      quickStock,
      quickBrand,
      quickCompatibility,
      quickLocation,
      quickSku,
      quickBarcode,
      quickSaveToCatalog,
    },
  };

  const flushQuickDraft = (updateNotice = false, forceSave = false): boolean => {
    const snap = posQuickDraftRef.current;
    if (!snap.isOpen) return false;
    if (!forceSave && (quickDraftSkipNextRef.current || snap.hasPending)) return false;
    if (!hasMeaningfulQuickDraft(snap.data)) {
      if (quickDraftOwnedRef.current && !forceSave) {
        removeDraftKey(snap.key);
        if (updateNotice) setQuickDraftSavedAt('');
      }
      return false;
    }
    const savedAt = new Date().toISOString();
    const ok = safeSetStorageJson(snap.key, { ...snap.data, savedAt });
    if (ok) {
      quickDraftOwnedRef.current = true;
      if (updateNotice) setQuickDraftSavedAt(savedAt);
    }
    return ok;
  };

  useEffect(() => {
    if (!showQuickRegisterModal) return;
    if (quickDraftSkipNextRef.current) {
      quickDraftSkipNextRef.current = false;
      return;
    }
    if (pendingQuickDraft) return;
    const timer = window.setTimeout(() => {
      flushQuickDraft(true);
    }, 500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    showQuickRegisterModal,
    pendingQuickDraft,
    quickName,
    quickCategory,
    quickCategories,
    quickPriceUSD,
    quickCostUSD,
    quickQuantityToSell,
    quickStock,
    quickBrand,
    quickCompatibility,
    quickLocation,
    quickSku,
    quickBarcode,
    quickSaveToCatalog,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const snap = posQuickDraftRef.current;
      flushQuickDraft(false);
      if (snap.isOpen && !snap.hasPending && hasMeaningfulQuickDraft(snap.data)) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushQuickDraft(false);
    };
    const onPageHide = () => flushQuickDraft(false);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const readStoredQuickDraft = () => {
    if (typeof window === 'undefined') return null;
    try {
      if (!readPosQuickDraftSummary(posQuickDraftKey)) return null;
      const raw = window.localStorage.getItem(posQuickDraftKey);
      if (!raw) return null;
      return JSON.parse(raw) as NonNullable<typeof pendingQuickDraft>;
    } catch {
      return null;
    }
  };

  const handleOpenQuickRegister = (initialName: string = '') => {
    const generatedSku = generateUniqueRandomSku(products, 'REP');
    const defaultCat = productCategories[0] || 'Accesorios';
    quickDraftSkipNextRef.current = true;
    quickDraftOwnedRef.current = false;
    setQuickDraftSavedAt('');
    setShowQuickCloseConfirm(false);
    setPendingQuickDraft(readStoredQuickDraft());
    setQuickName(initialName || productSearch || '');
    setQuickCategory(defaultCat);
    setQuickCategories([defaultCat]);
    setIsAddingQuickCategory(false);
    setNewQuickCategoryName('');
    setQuickPriceUSD('');
    setQuickCostUSD('');
    setQuickQuantityToSell(1);
    setQuickStock(1);
    setQuickBrand('');
    setQuickCompatibility('');
    setQuickLocation('');
    setQuickSku(generatedSku);
    setQuickBarcode('');
    setQuickSaveToCatalog(true);
    setQuickFormError(null);
    setShowQuickRegisterModal(true);
  };

  const handleManualSaveQuickDraft = () => {
    if (!hasMeaningfulQuickDraft(posQuickDraftRef.current.data)) {
      showToast('Escribe al menos un campo antes de guardar borrador.', 'info');
      return;
    }
    quickDraftSkipNextRef.current = false;
    if (flushQuickDraft(true, true)) {
      setPendingQuickDraft(null);
      showToast('✓ Borrador guardado localmente (no se agregó al inventario ni al ticket).');
    } else {
      showToast('⚠️ No se pudo guardar el borrador en este navegador.', 'error');
    }
  };

  const handleAttemptCloseQuickModal = () => {
    if (!pendingQuickDraft && hasMeaningfulQuickDraft(posQuickDraftRef.current.data)) {
      flushQuickDraft(true, true);
      setShowQuickCloseConfirm(true);
      return;
    }
    setShowQuickCloseConfirm(false);
    setShowQuickRegisterModal(false);
  };

  const handleCreateQuickCategory = () => {
    const trimmed = newQuickCategoryName.trim();
    if (!trimmed) return;
    const res = addCategory(trimmed);
    setQuickCategories((prev) => {
      const next = normalizeProductCategories([...prev, res.category]);
      setQuickCategory(next[0] || res.category);
      return next;
    });
    setIsAddingQuickCategory(false);
    setNewQuickCategoryName('');
    showToast(`Categoría "${res.category}" seleccionada.`);
  };

  const handleToggleQuickCategory = (catName: string) => {
    setQuickCategories((prev) => {
      const targetLower = catName.trim().toLowerCase();
      const exists = prev.some((c) => c.trim().toLowerCase() === targetLower);
      const next = exists
        ? prev.filter((c) => c.trim().toLowerCase() !== targetLower)
        : normalizeProductCategories([...prev, catName]);
      if (next[0]) setQuickCategory(next[0]);
      return next;
    });
    if (quickFormError) setQuickFormError(null);
  };

  const handleCreateEditCategory = () => {
    const trimmed = newEditCategoryName.trim();
    if (!trimmed) return;
    const res = addCategory(trimmed);
    setEditCategories((prev) => {
      const next = normalizeProductCategories([...prev, res.category]);
      setEditCategory(next[0] || res.category);
      return next;
    });
    setIsAddingEditCategory(false);
    setNewEditCategoryName('');
    showToast(`Categoría "${res.category}" seleccionada.`);
  };

  const handleToggleEditCategory = (catName: string) => {
    setEditCategories((prev) => {
      const targetLower = catName.trim().toLowerCase();
      const exists = prev.some((c) => c.trim().toLowerCase() === targetLower);
      const next = exists
        ? prev.filter((c) => c.trim().toLowerCase() !== targetLower)
        : normalizeProductCategories([...prev, catName]);
      if (next[0]) setEditCategory(next[0]);
      return next;
    });
    if (editFormError) setEditFormError(null);
  };

  const handleSaveQuickProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickName.trim()) {
      setQuickFormError('Ingresa el nombre del repuesto.');
      return;
    }
    const priceNum = Number(quickPriceUSD);
    if (isNaN(priceNum) || priceNum <= 0) {
      setQuickFormError('Ingresa un precio de venta válido en dólares ($ USD).');
      return;
    }

    const qtyToSell = Math.max(1, Number(quickQuantityToSell) || 1);
    const initialStock = Math.max(qtyToSell, Number(quickStock || qtyToSell));
    const finalSku = quickSku.trim() || generateUniqueRandomSku(products, 'REP');

    const existingDup = findDuplicateSkuOwner(products, finalSku);
    if (existingDup) {
      const msg = formatDuplicateSkuMessage(finalSku, existingDup);
      setQuickFormError(msg);
      showToast(msg, 'error');
      return;
    }

    let finalQuickCategories = normalizeProductCategories(quickCategories);
    if (isAddingQuickCategory && newQuickCategoryName.trim()) {
      const addedCat = addCategory(newQuickCategoryName).category;
      finalQuickCategories = normalizeProductCategories([...finalQuickCategories, addedCat]);
    }
    if (finalQuickCategories.length === 0) {
      setQuickFormError('Selecciona al menos una categoría para el repuesto.');
      return;
    }
    setQuickFormError(null);
    const finalQuickCategory = finalQuickCategories[0];

    let targetProduct: Product;

    if (quickSaveToCatalog) {
      targetProduct = addProduct({
        sku: finalSku,
        name: quickName.trim(),
        category: finalQuickCategory,
        categories: finalQuickCategories,
        description: quickCompatibility.trim() ? `Compatibilidad: ${quickCompatibility.trim()}` : '',
        costPrice: quickCostUSD !== '' ? Number(quickCostUSD) : 0,
        salePrice: priceNum,
        stock: initialStock,
        minStock: 2,
        brand: quickBrand.trim() || 'Genérico',
        compatibility: quickCompatibility.trim() || 'Universal',
        warehouseLocation: quickLocation.trim() || undefined,
        imageUrl: '',
        barcode: quickBarcode.trim() || undefined,
      });
      showToast(`¡Repuesto "${targetProduct.name}" registrado en inventario y agregado al ticket!`);
    } else {
      targetProduct = {
        id: `temp-prod-${Date.now()}`,
        sku: finalSku,
        name: quickName.trim(),
        category: finalQuickCategory,
        categories: finalQuickCategories,
        description: quickCompatibility.trim() ? `Compatibilidad: ${quickCompatibility.trim()}` : '',
        costPrice: quickCostUSD !== '' ? Number(quickCostUSD) : 0,
        salePrice: priceNum,
        stock: qtyToSell,
        minStock: 0,
        brand: quickBrand.trim() || 'Genérico',
        compatibility: quickCompatibility.trim() || 'Universal',
        warehouseLocation: quickLocation.trim() || undefined,
        imageUrl: '',
        barcode: quickBarcode.trim() || undefined,
      };
      showToast(`¡Repuesto puntual "${targetProduct.name}" agregado al ticket de venta!`);
    }

    // Agregar directamente al carrito del POS
    setPosCart((prev) => {
      const existing = prev.find((item) => item.product.id === targetProduct.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === targetProduct.id
            ? { ...item, quantity: item.quantity + qtyToSell, customPrice: priceNum }
            : item
        );
      }
      return [...prev, { product: targetProduct, quantity: qtyToSell, customPrice: priceNum }];
    });

    removeDraftKey(posQuickDraftKey);
    quickDraftOwnedRef.current = false;
    quickDraftSkipNextRef.current = true;
    setQuickDraftSavedAt('');
    setPendingQuickDraft(null);
    setShowQuickCloseConfirm(false);
    setShowQuickRegisterModal(false);
  };

  const handleOpenEditProduct = (product: Product, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const currentCats = getProductCategories(product);
    setEditingProduct(product);
    setEditFormError(null);
    setEditName(product.name);
    setEditCategory(currentCats[0] || product.category);
    setEditCategories(currentCats);
    setIsAddingEditCategory(false);
    setNewEditCategoryName('');
    // Verificar si el carrito tiene un precio unitario modificado
    const cartItem = posCart.find((i) => i.product.id === product.id);
    const effectivePrice =
      cartItem?.customPrice !== undefined && cartItem?.customPrice !== ''
        ? Number(cartItem.customPrice)
        : product.salePrice;
    setEditPriceUSD(effectivePrice);
    setEditCostUSD(product.costPrice || '');
    setEditStock(product.stock ?? 1);
    setEditBrand(product.brand || '');
    setEditCompatibility(product.compatibility || '');
    setEditLocation(product.warehouseLocation || '');
    setEditSku(product.sku || '');
    setEditBarcode(product.barcode || '');
  };

  const handleSaveEditProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    if (!editName.trim()) {
      setEditFormError('Ingresa el nombre del repuesto.');
      return;
    }
    const hasVars = productHasVariants(editingProduct);
    const newPrice = hasVars ? editingProduct.salePrice : Number(editPriceUSD);
    if (!hasVars && (isNaN(newPrice) || newPrice < 0)) {
      setEditFormError('Ingresa un precio de venta válido.');
      return;
    }
    const finalSku = hasVars ? editingProduct.sku : editSku.trim() || editingProduct.sku;
    if (!hasVars) {
      const existingDup = findDuplicateSkuOwner(products, finalSku, {
        excludeProductId: editingProduct.id,
      });
      if (existingDup) {
        const msg = formatDuplicateSkuMessage(finalSku, existingDup);
        setEditFormError(msg);
        showToast(msg, 'error');
        return;
      }
    }
    let finalEditCategories = normalizeProductCategories(editCategories);
    if (isAddingEditCategory && newEditCategoryName.trim()) {
      const addedCat = addCategory(newEditCategoryName).category;
      finalEditCategories = normalizeProductCategories([...finalEditCategories, addedCat]);
    }
    if (finalEditCategories.length === 0) {
      setEditFormError('Selecciona al menos una categoría para el repuesto.');
      return;
    }
    setEditFormError(null);
    const finalEditCategory = finalEditCategories[0];

    const updates: Partial<Product> = {
      name: editName.trim(),
      category: finalEditCategory,
      categories: finalEditCategories,
      ...(hasVars
        ? {}
        : {
            salePrice: newPrice,
            costPrice: editCostUSD !== '' ? Number(editCostUSD) : 0,
            stock: editStock !== '' ? Number(editStock) : editingProduct.stock,
            sku: finalSku,
            barcode: editBarcode.trim() || undefined,
          }),
      brand: editBrand.trim() || 'Genérico',
      compatibility: editCompatibility.trim() || 'Universal',
      warehouseLocation: editLocation.trim() || undefined,
    };

    // Si el repuesto está registrado en el catálogo permanente de inventario, actualizarlo
    const isInCatalog = products.some((p) => p.id === editingProduct.id);
    if (isInCatalog) {
      updateProduct(editingProduct.id, updates);
    }

    // Actualizar también en el carrito del POS
    setPosCart((prev) =>
      prev.map((item) => {
        if (item.product.id === editingProduct.id) {
          return {
            ...item,
            product: {
              ...item.product,
              ...updates,
            },
            customPrice: productHasVariants(item.product) ? item.customPrice : newPrice,
          };
        }
        return item;
      })
    );

    showToast(`¡Repuesto "${editName}" actualizado con éxito!`);
    setEditingProduct(null);
  };

  const liveRate = settings.bcvRate;
  const [quickCalcUsd, setQuickCalcUsd] = useState<string>('');
  const [quickCalcCopied, setQuickCalcCopied] = useState<boolean>(false);
  const quickCalcUsdValue = useMemo(() => {
    const cleaned = quickCalcUsd.trim().replace(',', '.');
    if (!cleaned) return 0;
    const n = parseFloat(cleaned);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [quickCalcUsd]);
  const quickCalcBsValue = useMemo(
    () => (quickCalcUsdValue > 0 && liveRate > 0 ? Math.round(quickCalcUsdValue * liveRate * 100) / 100 : 0),
    [quickCalcUsdValue, liveRate]
  );
  const handleCopyQuickCalcBs = async () => {
    if (quickCalcBsValue <= 0) return;
    const text = formatBs(quickCalcBsValue);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {}
      document.body.removeChild(ta);
    }
    setQuickCalcCopied(true);
    window.setTimeout(() => setQuickCalcCopied(false), 1800);
  };
  const todayVeYmd = getVenezuelaTodayYmd();
  const [saleDate, setSaleDate] = useState<string>(() => getVenezuelaTodayYmd());
  const [saleRateInput, setSaleRateInput] = useState<string>(() =>
    settings.bcvRate > 0 ? settings.bcvRate.toFixed(2) : ''
  );
  const [isLoadingSaleRate, setIsLoadingSaleRate] = useState<boolean>(false);
  const [saleRateMeta, setSaleRateMeta] = useState<{
    effectiveDate: string;
    isExactDate: boolean;
    source: string;
    isManual: boolean;
    autoRate: number;
    error?: string;
  }>({
    effectiveDate: todayVeYmd,
    isExactDate: true,
    source: 'Tasa BCV oficial vigente hoy',
    isManual: false,
    autoRate: settings.bcvRate,
  });

  const parsedSaleRate = parseFloat(saleRateInput);
  const rate =
    Number.isFinite(parsedSaleRate) && parsedSaleRate > 0
      ? Math.round(parsedSaleRate * 100) / 100
      : liveRate;

  const isHistoricalSaleDate = saleDate !== todayVeYmd;

  const syncPosBsDraftsForRate = (nextRate: number) => {
    if (!Number.isFinite(nextRate) || nextRate <= 0) return;
    setMixtoSplits((prev) =>
      prev.map((sp) => {
        if (sp.splitType === 'CREDITO') {
          const usd = parseFloat(sp.amountUSD);
          if (!Number.isNaN(usd) && usd > 0) {
            return { ...sp, amountBs: (Math.round(usd * nextRate * 100) / 100).toFixed(2) };
          }
          return sp;
        }
        if (sp.currencyMode === 'BS') {
          const bs = parseFloat(sp.amountBs);
          if (!Number.isNaN(bs) && bs > 0) {
            return { ...sp, amountUSD: (Math.round((bs / nextRate) * 100) / 100).toFixed(2) };
          }
        } else {
          const usd = parseFloat(sp.amountUSD);
          if (!Number.isNaN(usd) && usd > 0) {
            return { ...sp, amountBs: (Math.round(usd * nextRate * 100) / 100).toFixed(2) };
          }
        }
        return sp;
      })
    );
    if (creditPaidCurrencyMode === 'BS') {
      const bs = parseFloat(creditPaidAmountBs);
      if (!Number.isNaN(bs) && bs > 0) {
        setCreditPaidAmount((Math.round((bs / nextRate) * 100) / 100).toFixed(2));
      }
    } else {
      const usd = parseFloat(creditPaidAmount);
      if (!Number.isNaN(usd) && usd > 0) {
        setCreditPaidAmountBs((Math.round(usd * nextRate * 100) / 100).toFixed(2));
      }
    }
    if (shippingCurrencyMode === 'BS') {
      const bs = parseFloat(shippingCostBsInput);
      if (!Number.isNaN(bs) && bs > 0) {
        setShippingCostUSDInput((Math.round((bs / nextRate) * 100) / 100).toFixed(2));
      }
    } else {
      const usd = parseFloat(shippingCostUSDInput);
      if (!Number.isNaN(usd) && usd > 0) {
        setShippingCostBsInput((Math.round(usd * nextRate * 100) / 100).toFixed(2));
      }
    }
  };

  useEffect(() => {
    let cancelled = false;
    setIsLoadingSaleRate(true);
    fetchBcvRateForDate(saleDate, {
      currentLiveRate: liveRate,
      localSales: sales,
    })
      .then((res) => {
        if (cancelled) return;
        const resolved = res.success && res.rate > 0 ? res.rate : liveRate;
        setSaleRateInput(resolved > 0 ? resolved.toFixed(2) : '');
        setSaleRateMeta({
          effectiveDate: res.effectiveDate || saleDate,
          isExactDate: Boolean(res.isExactDate),
          source: res.source || 'Tasa BCV oficial',
          isManual: false,
          autoRate: resolved,
          error: res.error,
        });
        syncPosBsDraftsForRate(resolved);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSaleRate(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saleDate, liveRate]);

  const handleChangeSaleDate = (nextYmd: string) => {
    if (!nextYmd) return;
    setSaleDate(nextYmd);
    // Actualizar fecha de vencimiento de crédito relativa a la nueva fecha real de compra
    setCreditDueDate(getDefaultDueDate(creditDays || 7, nextYmd));
  };

  const handleManualSaleRateChange = (rawVal: string) => {
    setSaleRateInput(rawVal);
    setSaleRateMeta((prev) => ({ ...prev, isManual: true, error: undefined }));
    const parsed = parseFloat(rawVal);
    if (Number.isFinite(parsed) && parsed > 0) {
      syncPosBsDraftsForRate(Math.round(parsed * 100) / 100);
    }
  };

  const handleResetSaleRateToAuto = () => {
    const target = saleRateMeta.autoRate > 0 ? saleRateMeta.autoRate : liveRate;
    setSaleRateInput(target > 0 ? target.toFixed(2) : '');
    setSaleRateMeta((prev) => ({ ...prev, isManual: false }));
    syncPosBsDraftsForRate(target);
  };

  // Filter products for POS (sorted alphabetically A-Z)
  const filteredProducts = useMemo(() => {
    const filtered = products.filter((prod) => {
      if (selectedCategory !== 'all' && !doesProductMatchCategory(prod, selectedCategory)) return false;
      if (!productSearch.trim()) return true;
      const q = productSearch.toLowerCase();
      return (
        prod.name.toLowerCase().includes(q) ||
        (prod.description && prod.description.toLowerCase().includes(q)) ||
        prod.sku.toLowerCase().includes(q) ||
        (prod.barcode && prod.barcode.toLowerCase().includes(q)) ||
        (prod.warehouseLocation && prod.warehouseLocation.toLowerCase().includes(q)) ||
        prod.brand.toLowerCase().includes(q) ||
        prod.compatibility.toLowerCase().includes(q) ||
        getProductCategories(prod).some((c) => c.toLowerCase().includes(q)) ||
        doesProductVariantMatchQuery(prod, q)
      );
    });

    return [...filtered].sort((a, b) =>
      a.name.trim().localeCompare(b.name.trim(), 'es', { sensitivity: 'base', numeric: true })
    );
  }, [products, selectedCategory, productSearch]);

  const normalizeText = (val?: string) =>
    (val || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  const normalizeDocDigits = (val?: string) => (val || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

  const filterCustomerSuggestions = (query: string) => {
    const qText = normalizeText(query);
    const qDigits = normalizeDocDigits(query);
    if (!qText && !qDigits) {
      return [...customers].sort((a, b) => a.name.localeCompare(b.name, 'es')).slice(0, 8);
    }

    const scored = customers
      .map((c) => {
        const nameNorm = normalizeText(c.name);
        const docNorm = normalizeText(c.documentId);
        const docDigits = normalizeDocDigits(c.documentId);
        const phoneDigits = normalizeDocDigits(c.phone);

        let score = 0;
        if (qDigits && docDigits) {
          if (docDigits === qDigits) score = 100;
          else if (docDigits.startsWith(qDigits)) score = 90;
          else if (docDigits.includes(qDigits)) score = 70;
        }
        if (score === 0 && qText && docNorm.includes(qText)) {
          score = 65;
        }
        if (qText && nameNorm) {
          if (nameNorm === qText) score = Math.max(score, 100);
          else if (nameNorm.startsWith(qText)) score = Math.max(score, 85);
          else if (nameNorm.split(/\s+/).some((w) => w.startsWith(qText))) score = Math.max(score, 75);
          else if (nameNorm.includes(qText)) score = Math.max(score, 60);
        }
        if (score === 0 && qDigits && phoneDigits.includes(qDigits)) {
          score = 50;
        }
        return { customer: c, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.customer.name.localeCompare(b.customer.name, 'es'));

    return scored.slice(0, 8).map((entry) => entry.customer);
  };

  const activeCustomerQuery =
    activeSuggestionSource === 'search'
      ? customerSearchQuery
      : activeSuggestionSource === 'name'
      ? customerName
      : activeSuggestionSource === 'document'
      ? customerDocument
      : '';

  const customerSuggestions = useMemo(
    () => filterCustomerSuggestions(activeCustomerQuery),
    [customers, activeCustomerQuery]
  );

  useEffect(() => {
    setHighlightedCustomerIdx(0);
  }, [activeCustomerQuery, activeSuggestionSource]);

  const handleSelectCustomer = (id: string) => {
    setSelectedCustomerId(id);
    if (!id) {
      setCustomerName('');
      setCustomerPhone('');
      setCustomerDocument('');
      setCustomerSearchQuery('');
      setActiveSuggestionSource(null);
      return;
    }
    const found = customers.find((c) => c.id === id);
    if (found) {
      setCustomerName(found.name);
      setCustomerPhone(found.phone || '');
      setCustomerDocument(found.documentId || '');
      setCustomerSearchQuery('');
      setActiveSuggestionSource(null);
      if (found.state) {
        const normalizedCustomerState = found.state
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        if (normalizedCustomerState && normalizedCustomerState !== 'merida') {
          const matchedState = OTHER_VENEZUELAN_STATES.find(
            (st) =>
              st
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '') === normalizedCustomerState
          );
          if (matchedState) {
            setShippingState(matchedState);
          }
        }
      }
    }
  };

  const handleCustomerInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!activeSuggestionSource || customerSuggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedCustomerIdx((prev) => (prev + 1) % customerSuggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedCustomerIdx((prev) => (prev - 1 + customerSuggestions.length) % customerSuggestions.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = customerSuggestions[highlightedCustomerIdx] || customerSuggestions[0];
      if (target) {
        handleSelectCustomer(target.id);
      }
    } else if (e.key === 'Escape') {
      setActiveSuggestionSource(null);
    }
  };

  const handleSetQuickWalkInCustomer = () => {
    setSelectedCustomerId('');
    setCustomerName('Cliente Mostrador');
    setCustomerPhone('');
    setCustomerDocument('V-00000000');
    setCustomerSearchQuery('');
    setActiveSuggestionSource(null);
  };

  const handleClearCustomer = () => {
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerDocument('');
    setCustomerSearchQuery('');
    setActiveSuggestionSource(null);
  };

  const clearQtyDraft = (lineKey: string) => {
    setQtyDrafts((prev) => {
      if (!(lineKey in prev)) return prev;
      const next = { ...prev };
      delete next[lineKey];
      return next;
    });
  };

  const handleAddToCart = (product: Product, chosenVariantId?: string) => {
    setPosFormError(null);
    const hasVariants = productHasVariants(product);

    if (hasVariants && !chosenVariantId) {
      if ((product.variants?.length || 0) > 1) {
        setVariantPickerProduct(product);
        return;
      }
      chosenVariantId = product.variants?.[0]?.id;
    }

    const selectedVariant: ProductVariant | undefined = chosenVariantId
      ? getVariantById(product, chosenVariantId)
      : undefined;
    const variantLabel = selectedVariant ? formatProductVariantLabel(selectedVariant) : undefined;
    const tracksInv = productTracksInventory(product);
    const maxStock = getVariantOrProductStock(product, selectedVariant?.id);

    if (tracksInv && maxStock <= 0) {
      const displayLabel = variantLabel ? `${product.name} (${variantLabel})` : product.name;
      showToast(`El artículo ${displayLabel} no cuenta con stock disponible.`, 'error');
      return;
    }

    const lineKey = getCartLineKey(product.id, selectedVariant?.id);
    clearQtyDraft(lineKey);
    setPosCart((prev) => {
      const existing = prev.find(
        (item) => getCartLineKey(item.product.id, item.variantId) === lineKey
      );
      if (existing) {
        if (tracksInv && existing.quantity >= maxStock) {
          showToast(`Stock máximo disponible alcanzado: ${maxStock}`, 'error');
          return prev;
        }
        return prev.map((item) =>
          getCartLineKey(item.product.id, item.variantId) === lineKey
            ? { ...item, quantity: Math.round((item.quantity + 1) * 1000) / 1000 }
            : item
        );
      }
      return [
        ...prev,
        {
          product,
          quantity: 1,
          ...(selectedVariant ? { variantId: selectedVariant.id, variantLabel } : {}),
        },
      ];
    });
  };

  const handleUpdateQty = (lineKey: string, delta: number) => {
    clearQtyDraft(lineKey);
    setPosCart((prev) => {
      return prev
        .map((item) => {
          if (getCartLineKey(item.product.id, item.variantId) === lineKey) {
            const newQty = Math.round((item.quantity + delta) * 1000) / 1000;
            if (newQty <= 0) return null;
            const maxStock = getVariantOrProductStock(item.product, item.variantId);
            if (productTracksInventory(item.product) && newQty > maxStock) {
              showToast(`Stock máximo disponible alcanzado: ${maxStock}`, 'error');
              return item;
            }
            return { ...item, quantity: newQty };
          }
          return item;
        })
        .filter(Boolean) as PosCartItem[];
    });
  };

  const handleQtyInputChange = (lineKey: string, rawValue: string) => {
    setQtyDrafts((prev) => ({ ...prev, [lineKey]: rawValue }));

    const normalized = rawValue.trim().replace(',', '.');
    if (normalized === '') return;

    const parsed = parseFloat(normalized);
    if (Number.isNaN(parsed) || parsed <= 0) return;

    const cleanQty = Math.round(parsed * 1000) / 1000;
    const targetItem = posCart.find(
      (item) => getCartLineKey(item.product.id, item.variantId) === lineKey
    );
    if (!targetItem) return;

    const maxStock = getVariantOrProductStock(targetItem.product, targetItem.variantId);
    if (productTracksInventory(targetItem.product) && cleanQty > maxStock) {
      showToast(`Stock máximo disponible alcanzado: ${maxStock}`, 'error');
      setQtyDrafts((prev) => ({ ...prev, [lineKey]: String(maxStock) }));
      setPosCart((prev) =>
        prev.map((item) =>
          getCartLineKey(item.product.id, item.variantId) === lineKey
            ? { ...item, quantity: maxStock }
            : item
        )
      );
      return;
    }

    setPosCart((prev) =>
      prev.map((item) =>
        getCartLineKey(item.product.id, item.variantId) === lineKey
          ? { ...item, quantity: cleanQty }
          : item
      )
    );
  };

  const handleQtyInputCommit = (lineKey: string) => {
    clearQtyDraft(lineKey);
  };

  const handleRemoveFromCart = (lineKey: string) => {
    clearQtyDraft(lineKey);
    setPosCart((prev) =>
      prev.filter((item) => getCartLineKey(item.product.id, item.variantId) !== lineKey)
    );
  };

  const handleAddCustomService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customServiceName || !customServicePriceUSD || Number(customServicePriceUSD) <= 0) return;

    const pseudoProduct: Product = {
      id: `custom-srv-${Date.now()}`,
      sku: 'MAN-OBRA',
      name: customServiceName,
      category: 'Motor',
      description: 'Mano de obra o servicio de taller en Venezuela',
      costPrice: 0,
      salePrice: Number(customServicePriceUSD),
      stock: 9999,
      minStock: 0,
      brand: 'Servimotos Taller',
      compatibility: 'Mano de obra',
      imageUrl: '',
    };

    setPosCart((prev) => [...prev, { product: pseudoProduct, quantity: 1, customPrice: Number(customServicePriceUSD) }]);
    setCustomServiceName('');
    setCustomServicePriceUSD('');
    setShowCustomService(false);
  };

  // Cálculos de Gastos de Envío Nacional (USD o Bs exacto a tasa BCV)
  const handleChangeShippingUSD = (rawVal: string) => {
    setShippingCostUSDInput(rawVal);
    const parsed = parseFloat(rawVal);
    if (rawVal === '' || Number.isNaN(parsed) || parsed < 0) {
      setShippingCostBsInput('');
      return;
    }
    const equivBs = Math.round(parsed * rate * 100) / 100;
    setShippingCostBsInput(equivBs > 0 ? equivBs.toFixed(2) : '');
  };

  const handleChangeShippingBs = (rawVal: string) => {
    setShippingCostBsInput(rawVal);
    const parsed = parseFloat(rawVal);
    if (rawVal === '' || Number.isNaN(parsed) || parsed < 0) {
      setShippingCostUSDInput('');
      return;
    }
    const equivUSD = rate > 0 ? Math.round((parsed / rate) * 100) / 100 : 0;
    setShippingCostUSDInput(equivUSD > 0 ? equivUSD.toFixed(2) : '');
  };

  const handleSelectShippingCurrencyMode = (nextMode: PaymentCurrencyMode) => {
    setShippingCurrencyMode(nextMode);
    if (nextMode === 'BS') {
      const curUSD = parseFloat(shippingCostUSDInput);
      const curBs = parseFloat(shippingCostBsInput);
      if ((Number.isNaN(curBs) || curBs <= 0) && !Number.isNaN(curUSD) && curUSD > 0) {
        setShippingCostBsInput((Math.round(curUSD * rate * 100) / 100).toFixed(2));
      }
    } else {
      const curBs = parseFloat(shippingCostBsInput);
      const curUSD = parseFloat(shippingCostUSDInput);
      if ((Number.isNaN(curUSD) || curUSD <= 0) && !Number.isNaN(curBs) && curBs > 0 && rate > 0) {
        setShippingCostUSDInput((Math.round((curBs / rate) * 100) / 100).toFixed(2));
      }
    }
  };

  const shippingCostUSD = useMemo(() => {
    if (!hasShipping) return 0;
    const parsedUSD = parseFloat(shippingCostUSDInput);
    if (!Number.isNaN(parsedUSD) && parsedUSD > 0) {
      return Math.round(parsedUSD * 100) / 100;
    }
    const parsedBs = parseFloat(shippingCostBsInput);
    if (!Number.isNaN(parsedBs) && parsedBs > 0 && rate > 0) {
      return Math.round((parsedBs / rate) * 100) / 100;
    }
    return 0;
  }, [hasShipping, shippingCostUSDInput, shippingCostBsInput, rate]);

  const shippingCostBs = useMemo(() => {
    if (!hasShipping) return 0;
    const parsedBs = parseFloat(shippingCostBsInput);
    if (shippingCurrencyMode === 'BS' && !Number.isNaN(parsedBs) && parsedBs > 0) {
      return Math.round(parsedBs * 100) / 100;
    }
    return Math.round(shippingCostUSD * rate * 100) / 100;
  }, [hasShipping, shippingCurrencyMode, shippingCostBsInput, shippingCostUSD, rate]);

  // Totals calculations (El precio de los repuestos en el carrito, considerando precio modificado si aplica)
  const subtotalUSD = posCart.reduce((sum, item) => sum + getItemEffectivePrice(item) * item.quantity, 0);
  const baseTotalUSD = Math.max(0, subtotalUSD - discountUSD);

  const computedMlCommissionUSD = useMemo(() => {
    if (paymentType !== 'MERCADOLIBRE') return 0;
    if (mlCommissionMode === 'PERCENT') {
      const rateVal = Number(mlCommissionRate || 0);
      return Math.round(((baseTotalUSD * rateVal) / 100) * 100) / 100;
    }
    return Math.round(Number(mlCommissionUSD || 0) * 100) / 100;
  }, [paymentType, mlCommissionMode, mlCommissionRate, mlCommissionUSD, baseTotalUSD]);

  // Si la condición es MercadoLibre, el monto que cobra MercadoLibre se agrega ADICIONAL al precio registrado.
  // Si se activan Gastos de Envío a otro estado, también se suman al total de la venta.
  const preShippingTotalUSD =
    paymentType === 'MERCADOLIBRE' ? baseTotalUSD + computedMlCommissionUSD : baseTotalUSD;
  const totalUSD = Math.round((preShippingTotalUSD + shippingCostUSD) * 100) / 100;

  const subtotalBs = subtotalUSD * rate;
  const totalBs = Math.round((preShippingTotalUSD * rate + shippingCostBs) * 100) / 100;
  const totalCartUnits = Math.round(posCart.reduce((sum, item) => sum + item.quantity, 0) * 1000) / 1000;

  const hasMixtoCreditSplit =
    paymentType === 'MIXTO' && mixtoSplits.some((sp) => sp.splitType === 'CREDITO');
  const mixtoCashTotalUSD = useMemo(() => {
    if (paymentType !== 'MIXTO') return 0;
    return (
      Math.round(
        mixtoSplits
          .filter((sp) => sp.splitType !== 'CREDITO')
          .reduce((sum, sp) => sum + (parseFloat(sp.amountUSD) || 0), 0) * 100
      ) / 100
    );
  }, [paymentType, mixtoSplits]);
  const mixtoCreditTotalUSD = useMemo(() => {
    if (paymentType !== 'MIXTO') return 0;
    return (
      Math.round(
        mixtoSplits
          .filter((sp) => sp.splitType === 'CREDITO')
          .reduce((sum, sp) => sum + (parseFloat(sp.amountUSD) || 0), 0) * 100
      ) / 100
    );
  }, [paymentType, mixtoSplits]);
  const mixtoCashBsUSD = useMemo(() => {
    if (paymentType !== 'MIXTO') return 0;
    return (
      Math.round(
        mixtoSplits
          .filter(
            (sp) =>
              sp.splitType !== 'CREDITO' &&
              (sp.currencyMode ? sp.currencyMode === 'BS' : isBsPaymentMethod(sp.paymentMethod))
          )
          .reduce((sum, sp) => sum + (parseFloat(sp.amountUSD) || 0), 0) * 100
      ) / 100
    );
  }, [paymentType, mixtoSplits]);
  const mixtoCashBsTotalBs = useMemo(() => {
    if (paymentType !== 'MIXTO') return 0;
    return (
      Math.round(
        mixtoSplits
          .filter(
            (sp) =>
              sp.splitType !== 'CREDITO' &&
              (sp.currencyMode ? sp.currencyMode === 'BS' : isBsPaymentMethod(sp.paymentMethod))
          )
          .reduce((sum, sp) => {
            const bsVal = parseFloat(sp.amountBs);
            if (!Number.isNaN(bsVal) && bsVal > 0) return sum + bsVal;
            return sum + (parseFloat(sp.amountUSD) || 0) * rate;
          }, 0) * 100
      ) / 100
    );
  }, [paymentType, mixtoSplits, rate]);
  const mixtoCashDivisasUSD = useMemo(() => {
    if (paymentType !== 'MIXTO') return 0;
    return (
      Math.round(
        mixtoSplits
          .filter(
            (sp) =>
              sp.splitType !== 'CREDITO' &&
              !(sp.currencyMode ? sp.currencyMode === 'BS' : isBsPaymentMethod(sp.paymentMethod))
          )
          .reduce((sum, sp) => sum + (parseFloat(sp.amountUSD) || 0), 0) * 100
      ) / 100
    );
  }, [paymentType, mixtoSplits]);

  const handleSelectCreditDays = (days: number) => {
    const safeDays = Math.max(1, Math.min(365, Math.floor(days) || 7));
    setCreditDays(safeDays);
    setCreditDaysInput(String(safeDays));
    setCreditDueDate(getDefaultDueDate(safeDays, saleDate));
  };

  const handleCustomCreditDaysChange = (rawVal: string) => {
    setCreditDaysInput(rawVal);
    const parsed = parseInt(rawVal, 10);
    if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 365) {
      setCreditDays(parsed);
      setCreditDueDate(getDefaultDueDate(parsed, saleDate));
    }
  };

  const handleCreditDueDateChange = (nextDate: string) => {
    setCreditDueDate(nextDate);
    const dueMatch = nextDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const baseMatch = saleDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dueMatch) {
      const base = baseMatch
        ? new Date(Number(baseMatch[1]), Number(baseMatch[2]) - 1, Number(baseMatch[3]), 12, 0, 0)
        : new Date();
      const due = new Date(Number(dueMatch[1]), Number(dueMatch[2]) - 1, Number(dueMatch[3]), 12, 0, 0);
      const diff = Math.max(1, Math.min(365, Math.round((due.getTime() - base.getTime()) / (1000 * 60 * 60 * 24))));
      setCreditDays(diff);
      setCreditDaysInput(String(diff));
    }
  };

  const handleSelectDeferredCurrencyMode = (nextMode: PaymentCurrencyMode) => {
    setCreditPaidCurrencyMode(nextMode);
    if (nextMode === 'BS' && !isBsPaymentMethod(paymentMethod)) {
      setPaymentMethod('Pago Móvil');
    } else if (nextMode === 'USD' && isBsPaymentMethod(paymentMethod)) {
      setPaymentMethod('Dólares Efectivo (USD)');
    }
  };

  const handleChangeCreditPaidBs = (rawVal: string) => {
    setCreditPaidAmountBs(rawVal);
    const parsed = parseFloat(rawVal);
    if (rawVal === '' || Number.isNaN(parsed) || parsed < 0) {
      setCreditPaidAmount('');
      return;
    }
    const equivUSD = rate > 0 ? Math.round((parsed / rate) * 100) / 100 : 0;
    setCreditPaidAmount(equivUSD > 0 ? equivUSD.toFixed(2) : '');
  };

  const handleChangeCreditPaidUSD = (rawVal: string) => {
    setCreditPaidAmount(rawVal);
    const parsed = parseFloat(rawVal);
    if (rawVal === '' || Number.isNaN(parsed) || parsed < 0) {
      setCreditPaidAmountBs('');
      return;
    }
    const equivBs = Math.round(parsed * rate * 100) / 100;
    setCreditPaidAmountBs(equivBs > 0 ? equivBs.toFixed(2) : '');
  };

  const handleSetDeferredFraction = (fraction: number) => {
    if (fraction <= 0 || totalUSD <= 0) {
      setCreditPaidAmount('');
      setCreditPaidAmountBs('');
      return;
    }
    const targetUSD = Math.round(totalUSD * fraction * 100) / 100;
    const targetBs = Math.round(targetUSD * rate * 100) / 100;
    setCreditPaidAmount(targetUSD.toFixed(2));
    setCreditPaidAmountBs(targetBs.toFixed(2));
  };

  const deferredPaidUSD = useMemo(() => {
    const parsedUSD = parseFloat(creditPaidAmount);
    if (!Number.isNaN(parsedUSD) && parsedUSD > 0) {
      return Math.round(parsedUSD * 100) / 100;
    }
    const parsedBs = parseFloat(creditPaidAmountBs);
    if (!Number.isNaN(parsedBs) && parsedBs > 0 && rate > 0) {
      return Math.round((parsedBs / rate) * 100) / 100;
    }
    return 0;
  }, [creditPaidAmount, creditPaidAmountBs, rate]);

  const deferredPaidBs = useMemo(() => {
    const parsedBs = parseFloat(creditPaidAmountBs);
    if (creditPaidCurrencyMode === 'BS' && !Number.isNaN(parsedBs) && parsedBs > 0) {
      return Math.round(parsedBs * 100) / 100;
    }
    return Math.round(deferredPaidUSD * rate * 100) / 100;
  }, [creditPaidCurrencyMode, creditPaidAmountBs, deferredPaidUSD, rate]);

  const handleFinalizeSale = () => {
    if (isSubmittingSaleRef.current) return;
    setPosFormError(null);

    if (posCart.length === 0) {
      const msg = 'Agrega al menos un repuesto o servicio para generar la factura.';
      setPosFormError(msg);
      showToast(msg, 'error');
      return;
    }

    if (hasShipping && shippingCostUSD <= 0) {
      const msg = 'Ingresa el monto de los gastos de envío (en $ o Bs.) o desactiva la opción de envío.';
      setPosFormError(msg);
      showToast(msg, 'error');
      return;
    }

    // Permitir ventas sin registrar el cliente (excepto Crédito, Apartado o Pago Mixto con parte a Crédito)
    const isCredit = paymentType === 'CREDITO';
    const isApartado = paymentType === 'APARTADO';
    const isDeferred = isCredit || isApartado;
    const isMixto = paymentType === 'MIXTO';
    let finalCustomerName = customerName.trim();
    let finalCustomerPhone = customerPhone.trim();
    const finalCustomerDoc = customerDocument.trim();

    // Validación específica para Pago Mixto (soporta partes De Contado y/o A Crédito)
    let finalizedPaymentSplits: SalePaymentSplit[] | undefined;
    let mixtoHasCredit = false;
    let mixtoCashUSD = 0;

    if (isMixto) {
      const parsedDrafts = mixtoSplits
        .map((sp, idx) => {
          const isCreditLeg = sp.splitType === 'CREDITO';
          const isBsLeg = sp.currencyMode
            ? sp.currencyMode === 'BS'
            : isBsPaymentMethod(sp.paymentMethod);
          const rawBs = parseFloat(sp.amountBs);
          const rawUsd = parseFloat(sp.amountUSD);
          const hasExplicitBs = !Number.isNaN(rawBs) && rawBs > 0;
          const hasExplicitUsd = !Number.isNaN(rawUsd) && rawUsd > 0;

          // Preservar el monto EXACTO en Bs cuando se ingresó en Bs (sin recalcular desde el USD redondeado)
          const bs = hasExplicitBs
            ? Math.round(rawBs * 100) / 100
            : Math.round((hasExplicitUsd ? rawUsd : 0) * rate * 100) / 100;
          const usd = hasExplicitUsd
            ? Math.round(rawUsd * 100) / 100
            : rate > 0
              ? Math.round((bs / rate) * 100) / 100
              : 0;

          const leg: SalePaymentSplit = {
            id: sp.id || `split-${Date.now()}-${idx}`,
            splitType: isCreditLeg ? ('CREDITO' as SaleSplitCondition) : ('CONTADO' as SaleSplitCondition),
            paymentMethod: isCreditLeg ? 'Pago Móvil' : sp.paymentMethod,
            amountUSD: usd,
            amountBs: bs,
            pagoMovilAccount: !isCreditLeg && sp.paymentMethod === 'Pago Móvil' ? sp.pagoMovilAccount : undefined,
            reference: sp.reference.trim() || undefined,
          };
          return { leg, isBsLeg, hasExplicitBs };
        })
        .filter((entry) => entry.leg.amountUSD > 0 || entry.leg.amountBs > 0);

      const parsedLegs: SalePaymentSplit[] = parsedDrafts.map((entry) => entry.leg);

      if (parsedLegs.length < 2) {
        const msg = 'Para Pago Mixto debes ingresar montos mayores a $0 en al menos 2 partes de pago.';
        setPosFormError(msg);
        showToast(msg, 'error');
        return;
      }

      const assignedSumUSD = Math.round(parsedLegs.reduce((sum, leg) => sum + leg.amountUSD, 0) * 100) / 100;
      const targetTotalUSD = Math.round(totalUSD * 100) / 100;
      const diffUSD = Math.round((targetTotalUSD - assignedSumUSD) * 100) / 100;

      if (Math.abs(diffUSD) > 0.02) {
        const msg =
          diffUSD > 0
            ? `Faltan ${formatUSD(diffUSD)} (${formatBs(diffUSD * rate)}) por asignar en el Pago Mixto para cubrir el total de ${formatUSD(targetTotalUSD)}.`
            : `El Pago Mixto excede el total de la venta por ${formatUSD(Math.abs(diffUSD))}. Ajusta los montos para que sumen ${formatUSD(targetTotalUSD)}.`;
        setPosFormError(msg);
        showToast(msg, 'error');
        return;
      }

      // Ajuste fino de 1-2 centavos por redondeo en USD sin alterar un monto exacto ingresado en Bs
      if (diffUSD !== 0 && parsedLegs.length > 0) {
        let adjustIdx = parsedLegs.length - 1;
        for (let i = parsedDrafts.length - 1; i >= 0; i -= 1) {
          if (!parsedDrafts[i].isBsLeg) {
            adjustIdx = i;
            break;
          }
        }
        const adjustedUSD = Math.max(0.01, Math.round((parsedLegs[adjustIdx].amountUSD + diffUSD) * 100) / 100);
        const keepExactBs = parsedDrafts[adjustIdx].isBsLeg && parsedDrafts[adjustIdx].hasExplicitBs;
        parsedLegs[adjustIdx] = {
          ...parsedLegs[adjustIdx],
          amountUSD: adjustedUSD,
          amountBs: keepExactBs
            ? parsedLegs[adjustIdx].amountBs
            : Math.round(adjustedUSD * rate * 100) / 100,
        };
      }

      finalizedPaymentSplits = parsedLegs;
      mixtoHasCredit = parsedLegs.some((leg) => leg.splitType === 'CREDITO');
      mixtoCashUSD =
        Math.round(
          parsedLegs
            .filter((leg) => leg.splitType !== 'CREDITO')
            .reduce((sum, leg) => sum + leg.amountUSD, 0) * 100
        ) / 100;
    }

    if (!finalCustomerName) {
      if (isDeferred || mixtoHasCredit) {
        const msg = isApartado
          ? 'Para el Sistema de Apartado, ingresa el nombre del cliente para registrar su reserva y saldo.'
          : mixtoHasCredit
            ? 'Para Pago Mixto con parte a Crédito, ingresa el nombre del cliente para registrar su cuenta por cobrar.'
            : 'Para ventas a crédito, ingresa el nombre del cliente para registrar su cuenta por cobrar.';
        setPosFormError(msg);
        showToast(msg, 'error');
        return;
      }
      finalCustomerName = 'Cliente Mostrador';
    }

    if (!finalCustomerPhone) {
      finalCustomerPhone = 'N/A';
    }

    isSubmittingSaleRef.current = true;
    setIsSubmittingSale(true);

    try {
      const saleItems: SaleItem[] = posCart.map((item) => {
        const price = getItemEffectivePrice(item);
        const variant = getVariantById(item.product, item.variantId);
        const variantLabel = item.variantLabel || formatProductVariantLabel(variant) || undefined;
        return {
          productId: item.product.id,
          ...(item.variantId ? { variantId: item.variantId } : {}),
          ...(variantLabel ? { variantLabel } : {}),
          sku: variant?.sku || item.product.sku,
          name: formatProductNameWithVariant(item.product.name, variantLabel),
          category: item.product.category,
          quantity: item.quantity,
          unitPrice: price,
          total: price * item.quantity,
          isService: item.product.sku === 'MAN-OBRA',
          imageUrl:
            variant?.imageUrl ||
            getProductImages(item.product, false)[0] ||
            item.product.imageUrl ||
            undefined,
        };
      });

      if (isDeferred && deferredPaidUSD > totalUSD + 0.05) {
        const msg = `El abono inicial (${formatUSD(deferredPaidUSD)}) excede el total de la venta (${formatUSD(totalUSD)}).`;
        setPosFormError(msg);
        showToast(msg, 'error');
        return;
      }

      const rawPaidNum = isDeferred ? deferredPaidUSD : mixtoHasCredit ? mixtoCashUSD : totalUSD;
      const paidNum =
        isDeferred && Math.abs(totalUSD - rawPaidNum) <= 0.02
          ? Math.round(totalUSD * 100) / 100
          : rawPaidNum;
      const paidBsNum = isDeferred && paidNum > 0 ? deferredPaidBs : undefined;
      const isFullyPaid = paidNum >= totalUSD - 0.02;
      const isMercadoLibre = paymentType === 'MERCADOLIBRE';
      const mlCommissionToRecord = isMercadoLibre ? computedMlCommissionUSD : undefined;

      const mixtoCashLegs =
        isMixto && finalizedPaymentSplits
          ? finalizedPaymentSplits.filter((leg) => leg.splitType !== 'CREDITO')
          : [];
      const primaryMixtoCandidates =
        mixtoCashLegs.length > 0 ? mixtoCashLegs : finalizedPaymentSplits || [];
      const primaryMixtoLeg =
        isMixto && primaryMixtoCandidates.length > 0
          ? primaryMixtoCandidates.reduce(
              (best, cur) => (cur.amountUSD > best.amountUSD ? cur : best),
              primaryMixtoCandidates[0]
            )
          : undefined;

      const hasCreditComponent = isDeferred || mixtoHasCredit;

      const coverCartItems = posCart.filter((item) => isSeatCoverSaleItem(item.product));
      const hasSeatCoverInCart = coverCartItems.length > 0;
      const coverSaleTotalUSD = Math.round(
        coverCartItems.reduce(
          (sum, item) => sum + getItemEffectivePrice(item) * item.quantity,
          0
        ) * 100
      ) / 100;
      const builtPosCoverLabor = hasSeatCoverInCart
        ? buildSeatCoverFabricationLabor({
            ...posCoverLabor,
            coverSalePriceUSD: coverSaleTotalUSD,
          })
        : undefined;

      const newSale = createSale({
        customerId: selectedCustomerId || undefined,
        customerName: finalCustomerName,
        customerPhone: finalCustomerPhone,
        customerDocument: finalCustomerDoc || undefined,
        items: saleItems,
        subtotal: subtotalUSD,
        discount: discountUSD,
        tax: 0,
        total: totalUSD,
        paymentMethod: primaryMixtoLeg ? primaryMixtoLeg.paymentMethod : paymentMethod,
        pagoMovilAccount: primaryMixtoLeg
          ? primaryMixtoLeg.paymentMethod === 'Pago Móvil'
            ? primaryMixtoLeg.pagoMovilAccount
            : undefined
          : paymentMethod === 'Pago Móvil'
            ? pagoMovilAccount
            : undefined,
        paymentSplits: finalizedPaymentSplits,
        notes: saleNotes.trim() || undefined,
        source: 'POS',
        paymentType,
        creditDays: hasCreditComponent ? creditDays : undefined,
        creditDueDate: hasCreditComponent ? creditDueDate : undefined,
        creditPaidAmount: hasCreditComponent ? paidNum : undefined,
        creditPaidAmountBs: isDeferred && paidNum > 0 ? paidBsNum : undefined,
        creditInitialPaymentCurrency: isDeferred && paidNum > 0 ? creditPaidCurrencyMode : undefined,
        creditStatus: hasCreditComponent ? (isFullyPaid ? 'PAGADO' : 'PENDIENTE') : undefined,
        mercadolibreCommissionUSD: mlCommissionToRecord,
        mercadolibreCommissionRate: isMercadoLibre && mlCommissionMode === 'PERCENT' ? Number(mlCommissionRate || 0) : undefined,
        mercadolibreFeeStatus: isMercadoLibre ? 'PENDIENTE' : undefined,
        mercadolibreDeliveryType: isMercadoLibre ? mlDeliveryType : undefined,
        mercadolibreShippingCourier:
          isMercadoLibre && mlDeliveryType === 'ENVIO' ? mlShippingCourier : undefined,
        mercadolibreTrackingNumber:
          isMercadoLibre && mlDeliveryType === 'ENVIO' && mlTrackingNumber.trim()
            ? mlTrackingNumber.trim()
            : undefined,
        mercadolibreDeliveryStatus: isMercadoLibre ? mlDeliveryStatus : undefined,
        hasShipping: hasShipping && shippingCostUSD > 0 ? true : undefined,
        shippingCostUSD: hasShipping && shippingCostUSD > 0 ? shippingCostUSD : undefined,
        shippingCostBs: hasShipping && shippingCostUSD > 0 ? shippingCostBs : undefined,
        shippingCurrencyMode: hasShipping && shippingCostUSD > 0 ? shippingCurrencyMode : undefined,
        shippingState: hasShipping && shippingCostUSD > 0 ? shippingState : undefined,
        shippingAgency: hasShipping && shippingCostUSD > 0 ? shippingAgency : undefined,
        shippingNotes: hasShipping && shippingCostUSD > 0 && shippingNotes.trim() ? shippingNotes.trim() : undefined,
        coverFabricationLabor: builtPosCoverLabor,
        bcvRate: rate,
        createdAt:
          saleDate === getVenezuelaTodayYmd()
            ? new Date().toISOString()
            : `${saleDate}T16:00:00.000Z`,
      });

      // Enviar a Tapicería de Asientos → Fabricación Solo Forro
      // Automático si la venta es por MercadoLibre; opcional en el resto de canales POS
      let createdCoverOrder = null;
      const shouldSendToUpholstery =
        hasSeatCoverInCart && (isMercadoLibre || sendCoverToUpholstery);

      if (shouldSendToUpholstery) {
        const purchaseChannel = isMercadoLibre ? 'MERCADOLIBRE' : 'TIENDA_FISICA';
        const autoDeliveryMode: SeatCoverDeliveryMode = isMercadoLibre
          ? mlDeliveryType === 'RETIRO_TIENDA'
            ? 'RETIRO_TIENDA'
            : 'ENVIO'
          : hasShipping
          ? 'ENVIO'
          : 'RETIRO_TIENDA';
        const resolvedDeliveryMode: SeatCoverDeliveryMode =
          posCoverDeliveryMode === 'AUTO' ? autoDeliveryMode : posCoverDeliveryMode;

        const defaultModelText = coverCartItems
          .map((item) =>
            item.variantLabel
              ? `${item.product.name} (${item.variantLabel})`
              : item.product.name
          )
          .join(', ')
          .trim();
        const defaultColorText = Array.from(
          new Set(
            coverCartItems
              .map((item) => {
                const matchedVar = item.variantId
                  ? getVariantById(item.product, item.variantId)
                  : undefined;
                return (matchedVar?.color || '').trim();
              })
              .filter(Boolean)
          )
        ).join(', ');
        const cleanCoverModel = posCoverModel.trim() || defaultModelText || 'Forro de Asiento';
        const cleanColorMaterial = posCoverColorMaterial.trim() || defaultColorText || undefined;
        const totalCoverQty = Math.max(
          1,
          Math.round(coverCartItems.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0))
        );
        const resolvedAgency =
          resolvedDeliveryMode === 'ENVIO'
            ? (isMercadoLibre
                ? mlShippingCourier
                : hasShipping
                ? shippingAgency
                : 'ZOOM'
              )
                .trim()
                .toUpperCase()
            : undefined;
        const resolvedGuide =
          resolvedDeliveryMode === 'ENVIO' && isMercadoLibre && mlTrackingNumber.trim()
            ? mlTrackingNumber.trim()
            : undefined;
        const resolvedCityState =
          resolvedDeliveryMode === 'ENVIO' && hasShipping && shippingState
            ? shippingState
            : undefined;
        const nowIso = new Date().toISOString();

        const coverData: SeatCoverProductionData = {
          purchaseChannel,
          deliveryMode: resolvedDeliveryMode,
          stage: 'RECIBIDO',
          isCut: false,
          isSewn: false,
          isDeliveredToAgency: false,
          isDeliveredToCustomer: false,
          coverModel: cleanCoverModel,
          coverColorMaterial: cleanColorMaterial,
          quantity: totalCoverQty,
          shippingAgency: resolvedAgency,
          shippingCityState: resolvedCityState,
          shippingGuideNumber: resolvedGuide,
          shipmentTracking:
            resolvedDeliveryMode === 'ENVIO'
              ? {
                  agency: resolvedAgency || 'ZOOM',
                  guideNumber: resolvedGuide || '',
                  status: 'RECIBIDO_TALLER',
                  updatedAt: nowIso,
                }
              : undefined,
        };
        coverData.stage = deriveSeatCoverStage(coverData);
        const mappedStatus = mapSeatCoverStageToOrderStatus(coverData.stage);

        const ratioPaid =
          hasCreditComponent && totalUSD > 0
            ? Math.min(1, Math.max(0, paidNum / totalUSD))
            : 1;
        const coverPaidUSD = Math.round(coverSaleTotalUSD * ratioPaid * 100) / 100;
        const coverPaidBs = Math.round(coverPaidUSD * rate * 100) / 100;
        const coverPayStatus: ServiceOrderPaymentStatus =
          ratioPaid >= 0.99 || !hasCreditComponent
            ? 'PAGADO'
            : coverPaidUSD > 0.009
            ? 'ABONO'
            : 'PENDIENTE';

        const reportedIssueSummary = `Fabricación de Solo Forro (${
          totalCoverQty > 1 ? `${totalCoverQty} uds · ` : ''
        }${cleanCoverModel}${
          cleanColorMaterial ? ` · ${cleanColorMaterial}` : ''
        }) · Compra: ${SEAT_COVER_CHANNEL_LABELS[purchaseChannel]} · Factura ${newSale.invoiceNumber}`;

        createdCoverOrder = createServiceOrder({
          entryType: 'FORRO',
          sourceSaleId: newSale.id,
          sourceInvoiceNumber: newSale.invoiceNumber,
          customerId: newSale.customerId || selectedCustomerId || '',
          customerName: newSale.customerName,
          customerPhone: newSale.customerPhone,
          customerDocument: newSale.customerDocument,
          motorcycle: {
            plate: 'FORRO',
            brand: SEAT_COVER_CHANNEL_LABELS[purchaseChannel],
            model: cleanCoverModel,
            color: cleanColorMaterial || 'Estándar',
            mileage: 0,
          },
          serviceType: 'Tapicería y Asientos',
          fuelLevel: 'Vacío',
          reportedIssue: reportedIssueSummary,
          coverProduction: coverData,
          coverFabricationLabor: builtPosCoverLabor,
          partsUsed: [], // El stock ya fue descontado por la venta POS
          laborCost: coverSaleTotalUSD,
          servicesList: [
            {
              id: `srv-forro-${Date.now()}`,
              name: `Fabricación Solo Forro (${cleanCoverModel})`,
              cost: coverSaleTotalUSD,
            },
          ],
          totalCost: coverSaleTotalUSD,
          paymentStatus: coverPayStatus,
          paidAmountUSD: coverPaidUSD,
          paidAmountBs: coverPaidBs,
          payments: [], // El ingreso en caja ya fue registrado por la venta POS
          status: mappedStatus,
          notes: `Enviada desde Punto de Venta · Factura ${newSale.invoiceNumber}${
            saleNotes.trim() ? ` · ${saleNotes.trim()}` : ''
          }`,
        });
      }

      // If MercadoLibre, prepare notification of accumulated debt for the owner
      if (isMercadoLibre && mlCommissionToRecord && mlCommissionToRecord > 0) {
        const updatedTotalDebt = mercadolibreDebtUSD + mlCommissionToRecord;
        const updatedPending = [newSale, ...pendingMercadoLibreSales];
        const mlNotify = buildMercadoLibreDebtWhatsAppMessage(updatedPending, updatedTotalDebt, settings, newSale);
        setLastMlNotification({
          message: mlNotify.message,
          url: mlNotify.url,
          debtUSD: updatedTotalDebt,
        });
      }

      // Reset POS form
      setPosCart([]);
      setPosCoverLabor(EMPTY_SEAT_COVER_LABOR_DRAFT);
      setSendCoverToUpholstery(false);
      setPosCoverDeliveryMode('AUTO');
      setPosCoverModel('');
      setPosCoverColorMaterial('');
      setSelectedCustomerId('');
      setCustomerName('');
      setCustomerPhone('');
      setCustomerDocument('');
      setCustomerSearchQuery('');
      setActiveSuggestionSource(null);
      setDiscountUSD(0);
      setSaleNotes('');
      setHasShipping(false);
      setShippingCurrencyMode('USD');
      setShippingCostUSDInput('');
      setShippingCostBsInput('');
      setShippingState('Distrito Capital');
      setShippingAgency('MRW');
      setShippingNotes('');
      setPaymentType('CONTADO');
      setMlDeliveryType('ENVIO');
      setMlShippingCourier('Zoom');
      setMlTrackingNumber('');
      setMlDeliveryStatus('EN_ESPERA_AGENCIA');
      setMixtoSplits(createDefaultMixtoSplits());
      setCreditDays(7);
      setCreditDaysInput('7');
      setCreditDueDate(getDefaultDueDate(7));
      setCreditPaidAmount('');
      setCreditPaidAmountBs('');
      setCreditPaidCurrencyMode('BS');
      setSaleDate(getVenezuelaTodayYmd());
      setSaleRateMeta((prev) => ({ ...prev, isManual: false, error: undefined }));
      setPosFormError(null);

      // Open Invoice Preview Modal (PDF downloads only when user clicks Descargar PDF / Enviar a WhatsApp)
      setSelectedInvoice(newSale);

      const conditionTitle = isMercadoLibre
        ? 'MercadoLibre'
        : isMixto
        ? mixtoHasCredit
          ? 'Pago Mixto (Contado + Crédito)'
          : 'Pago Mixto'
        : isApartado
        ? 'Sistema de Apartado'
        : isCredit
        ? 'A Crédito'
        : 'De Contado';

      const hasValidPhone = Boolean(
        newSale.customerPhone &&
        newSale.customerPhone !== 'N/A' &&
        newSale.customerPhone.replace(/\D/g, '').length >= 7
      );

      if (hasValidPhone) {
        const { message, url } = buildInvoiceWhatsAppMessage(newSale, settings);
        setWhatsappModalData({
          title: `Factura ${newSale.invoiceNumber} Emitida (${conditionTitle})`,
          message,
          url,
          phone: newSale.customerPhone,
          recipientName: newSale.customerName,
          sale: newSale,
        });
        if (createdCoverOrder) {
          showToast(
            `✓ Orden Solo Forro #${createdCoverOrder.orderNumber} enviada a Tapicería de Asientos.`,
            'success'
          );
        }
      } else {
        showToast(
          createdCoverOrder
            ? `¡Factura ${newSale.invoiceNumber} registrada y enviada a Tapicería de Asientos (#${createdCoverOrder.orderNumber})!`
            : `¡Factura ${newSale.invoiceNumber} registrada con éxito (${newSale.customerName})!`,
          'success'
        );
      }
    } catch (err) {
      console.error('Error inesperado al finalizar la venta en POS:', err);
      const msg = 'Ocurrió un error al registrar la venta. Verifica los datos e intenta nuevamente.';
      setPosFormError(msg);
      showToast(msg, 'error');
    } finally {
      isSubmittingSaleRef.current = false;
      setIsSubmittingSale(false);
    }
  };

  // =========================================================================
  // Handlers para Modalidad "Abrir Cuenta" (Talleres Vecinos · Pago al Final del Día)
  // =========================================================================
  const handleStartNewOpenAccount = () => {
    setIsOpenAccountMode(true);
    setOpenAccountSubMode('NUEVA');
    setTargetOpenAccountId(null);
    setPosFormError(null);
    setTimeout(() => {
      customerSearchInputRef.current?.focus();
      customerSearchInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const handleStartAddItemsToOpenAccount = (acc: OpenAccount) => {
    setIsOpenAccountMode(true);
    setOpenAccountSubMode('SUMAR');
    setTargetOpenAccountId(acc.id);
    setSelectedCustomerId(acc.customerId || '');
    setCustomerName(acc.customerName);
    setCustomerPhone(acc.customerPhone === 'N/A' ? '' : acc.customerPhone);
    setCustomerDocument(acc.customerDocument || '');
    setPosFormError(null);
    showToast(
      `Modo activo: agrega repuestos del catálogo y pulsa "Sumar a Cuenta de ${acc.customerName}".`,
      'info'
    );
  };

  const handleExitOpenAccountMode = () => {
    setIsOpenAccountMode(false);
    setTargetOpenAccountId(null);
    setOpenAccountPickupNote('');
    setPosFormError(null);
  };

  const handleSendOpenAccountWhatsApp = (acc: OpenAccount) => {
    const { message, url } = buildOpenAccountWhatsAppMessage(acc, settings);
    setWhatsappModalData({
      title: `Estado de Cuenta Abierta ${acc.accountNumber}`,
      message,
      url,
      phone: acc.customerPhone,
      recipientName: acc.customerName,
    });
  };

  const handleSubmitOpenAccount = () => {
    setPosFormError(null);

    const cartSaleItems: SaleItem[] = posCart.map((item) => {
      const price = getItemEffectivePrice(item);
      const variant = getVariantById(item.product, item.variantId);
      const variantLabel = item.variantLabel || formatProductVariantLabel(variant) || undefined;
      return {
        productId: item.product.id,
        ...(item.variantId ? { variantId: item.variantId } : {}),
        ...(variantLabel ? { variantLabel } : {}),
        sku: variant?.sku || item.product.sku,
        name: formatProductNameWithVariant(item.product.name, variantLabel),
        category: item.product.category,
        quantity: item.quantity,
        unitPrice: price,
        total: Math.round(price * item.quantity * 100) / 100,
        isService: item.product.sku === 'MAN-OBRA',
        imageUrl:
          variant?.imageUrl ||
          getProductImages(item.product, false)[0] ||
          item.product.imageUrl ||
          undefined,
      };
    });

    if (openAccountSubMode === 'SUMAR') {
      if (!targetOpenAccount) {
        const msg = 'Selecciona la cuenta abierta a la cual deseas sumar los repuestos.';
        setPosFormError(msg);
        showToast(msg, 'error');
        return;
      }
      if (cartSaleItems.length === 0) {
        const msg = 'Agrega al menos un repuesto del catálogo para sumarlo a la cuenta abierta.';
        setPosFormError(msg);
        showToast(msg, 'error');
        return;
      }

      const updated = addItemsToOpenAccount(
        targetOpenAccount.id,
        cartSaleItems,
        openAccountPickupNote
      );
      if (updated) {
        setPosCart([]);
        setOpenAccountPickupNote('');
        setPosFormError(null);
        showToast(
          `¡Se sumaron ${cartSaleItems.length} ítem(s) a ${updated.accountNumber} (${updated.customerName})! Nuevo acumulado: ${formatUSD(updated.subtotal)}.`,
          'success'
        );
      }
      return;
    }

    // Sub-modo NUEVA CUENTA: exigir datos personales del cliente
    const cleanName = customerName.trim();
    const cleanDoc = customerDocument.trim();
    const cleanPhone = customerPhone.trim();

    if (!cleanName || cleanName.toLowerCase() === 'cliente mostrador') {
      const msg =
        'Para abrir una cuenta diaria debes ingresar el nombre completo real del cliente (no Cliente Mostrador).';
      setPosFormError(msg);
      showToast(msg, 'error');
      return;
    }

    if (!cleanDoc && !cleanPhone) {
      const msg =
        'Para abrir una cuenta ingresa al menos la Cédula/RIF o el Teléfono/WhatsApp del cliente.';
      setPosFormError(msg);
      showToast(msg, 'error');
      return;
    }

    const created = openCustomerAccount({
      customerId: selectedCustomerId || undefined,
      customerName: cleanName,
      customerPhone: cleanPhone || 'N/A',
      customerDocument: cleanDoc || undefined,
      workshopName: openAccountWorkshop.trim() || undefined,
      motorcycleInfo: openAccountMoto.trim() || undefined,
      notes: saleNotes.trim() || undefined,
      items: cartSaleItems,
    });

    setPosCart([]);
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerDocument('');
    setCustomerSearchQuery('');
    setActiveSuggestionSource(null);
    setOpenAccountWorkshop('');
    setOpenAccountMoto('');
    setOpenAccountPickupNote('');
    setSaleNotes('');
    setIsOpenAccountMode(false);
    setTargetOpenAccountId(null);
    setPosFormError(null);

    showToast(
      `¡Cuenta Abierta ${created.accountNumber} creada para ${created.customerName}${
        created.items.length > 0 ? ` con ${formatUSD(created.subtotal)} acumulados` : ''
      }!`,
      'success'
    );
  };

  const handleConfirmSettleOpenAccount = (
    accountId: string,
    settlement: Parameters<typeof settleOpenAccount>[1]
  ) => {
    const newSale = settleOpenAccount(accountId, settlement);
    if (!newSale) return null;

    if (targetOpenAccountId === accountId) {
      setTargetOpenAccountId(null);
      setIsOpenAccountMode(false);
    }

    setSelectedInvoice(newSale);

    const hasValidPhone = Boolean(
      newSale.customerPhone &&
        newSale.customerPhone !== 'N/A' &&
        newSale.customerPhone.replace(/\D/g, '').length >= 7
    );

    if (hasValidPhone) {
      const { message, url } = buildInvoiceWhatsAppMessage(newSale, settings);
      setWhatsappModalData({
        title: `Cuenta Cerrada · Factura ${newSale.invoiceNumber}`,
        message,
        url,
        phone: newSale.customerPhone,
        recipientName: newSale.customerName,
        sale: newSale,
      });
    } else {
      showToast(
        `¡Cuenta cerrada y Factura ${newSale.invoiceNumber} emitida (${newSale.customerName})!`,
        'success'
      );
    }

    return newSale;
  };

  const loadRecentInvoices = async (limitOverride?: number, searchOverride?: string) => {
    const targetLimit = limitOverride ?? recentInvoicesLimit;
    const targetSearch = searchOverride !== undefined ? searchOverride : recentInvoicesSearch;
    setIsLoadingRecentInvoices(true);
    setRecentInvoicesError(null);
    try {
      const result = await fetchRecentSalesOnDemand({
        limit: targetLimit,
        search: targetSearch,
      });
      setRecentInvoices(result.sales);
      setRecentInvoicesTotal(result.totalCount);
      setRecentInvoicesHasMore(result.hasMore);
    } catch (err) {
      console.error('Error consultando últimas facturas bajo demanda:', err);
      setRecentInvoicesError('No se pudieron consultar las últimas facturas. Intenta nuevamente.');
    } finally {
      setIsLoadingRecentInvoices(false);
    }
  };

  const handleOpenRecentInvoicesModal = () => {
    setIsRecentInvoicesOpen(true);
    setRecentInvoicesLimit(15);
    setRecentInvoicesSearch('');
    void loadRecentInvoices(15, '');
  };

  const handleCloseRecentInvoicesModal = () => {
    setIsRecentInvoicesOpen(false);
    setRecentInvoices([]);
    setRecentInvoicesError(null);
  };

  const handleSearchRecentInvoices = (e: React.FormEvent) => {
    e.preventDefault();
    void loadRecentInvoices(recentInvoicesLimit, recentInvoicesSearch);
  };

  const handleLoadMoreRecentInvoices = () => {
    const nextLimit = Math.min(recentInvoicesLimit + 15, 100);
    setRecentInvoicesLimit(nextLimit);
    void loadRecentInvoices(nextLimit, recentInvoicesSearch);
  };

  const handleResendRecentInvoiceWhatsApp = (sale: Sale) => {
    const { message, url } = buildInvoiceWhatsAppMessage(sale, settings);
    setWhatsappModalData({
      title: `Factura ${sale.invoiceNumber}`,
      message,
      url,
      phone: sale.customerPhone,
      recipientName: sale.customerName,
      sale,
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
            Punto de Venta Mostrador & Taller
          </span>
          <h1 className="text-xl sm:text-2xl font-bold font-display text-slate-900">
            Registro de Ventas y Facturación (Venezuela)
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={handleOpenRecentInvoicesModal}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold border border-slate-700 shadow-sm transition-colors cursor-pointer"
            title="Consultar últimas facturas emitidas bajo demanda"
          >
            <History className="w-3.5 h-3.5 text-amber-400" />
            <span>Últimas Facturas</span>
          </button>

          <div className="flex items-center gap-2 bg-emerald-50 text-emerald-900 px-3 py-1.5 rounded-xl border border-emerald-200 text-xs font-bold tabular-nums">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <span>Tasa Oficial BCV: Bs. {rate.toFixed(2)} / USD</span>
          </div>
        </div>
      </div>

      {/* Calculadora Rápida Visible ($ USD → Bs. a tasa BCV del momento) */}
      <section
        aria-label="Calculadora rápida de dólares a bolívares BCV"
        className="bg-emerald-50/90 border border-emerald-200 rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-xs"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Calculator className="w-4 h-4" />
            </div>
            <div className="leading-tight">
              <span className="block text-xs font-extrabold text-emerald-950">
                Calculadora Rápida ($ → Bs.)
              </span>
              <span className="block text-[10px] font-semibold text-emerald-700 tabular-nums">
                Tasa BCV actual: Bs. {liveRate.toFixed(2)} / USD
              </span>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-1 md:justify-end">
            <div className="relative flex items-center w-full sm:w-44">
              <span className="absolute left-3 text-xs font-extrabold text-slate-500 select-none">
                $
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={quickCalcUsd}
                onChange={(e) => setQuickCalcUsd(e.target.value.replace(/[^0-9.,]/g, ''))}
                placeholder="Precio en USD"
                aria-label="Precio en dólares para convertir a bolívares BCV"
                className="w-full pl-7 pr-7 py-2 rounded-xl border border-emerald-300 bg-white text-sm font-mono font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-hidden focus:border-emerald-600 tabular-nums"
              />
              {quickCalcUsd && (
                <button
                  type="button"
                  onClick={() => setQuickCalcUsd('')}
                  className="absolute right-2 p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                  title="Limpiar monto"
                  aria-label="Limpiar calculadora"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <span className="hidden sm:inline text-sm font-black text-emerald-700 select-none">
              =
            </span>

            <div className="flex items-center justify-between gap-2 flex-1 sm:flex-initial sm:min-w-[205px] px-3 py-1.5 rounded-xl bg-white border border-emerald-300">
              <div className="leading-tight min-w-0">
                <span className="block text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                  Precio en Bs. (BCV)
                </span>
                <span className="block text-base sm:text-lg font-black font-mono text-emerald-800 tabular-nums truncate">
                  {formatBs(quickCalcBsValue)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyQuickCalcBs()}
                disabled={quickCalcBsValue <= 0}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-emerald-900 text-[10px] font-bold cursor-pointer shrink-0 transition-colors"
                title="Copiar monto en bolívares"
              >
                {quickCalcCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Primer Plano: Cliente, Repuestos Agregados y Monto Total en Grande ($ USD y Bs.) */}
      <section
        aria-label="Resumen en primer plano de la venta actual"
        className="bg-slate-950 text-white rounded-2xl border border-slate-800 shadow-md overflow-hidden"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
          {/* 1. Cliente Seleccionado en Primer Plano */}
          <div className="lg:col-span-3 p-3.5 sm:p-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-amber-400" />
                <span>Cliente</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSetQuickWalkInCustomer}
                  className="px-2 py-0.5 text-[10px] font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  title="Usar Cliente Mostrador"
                >
                  ⚡ Mostrador
                </button>
                <button
                  type="button"
                  onClick={() => {
                    customerSearchInputRef.current?.focus();
                    customerSearchInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="px-2 py-0.5 text-[10px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  title="Buscar o cambiar cliente"
                >
                  Cambiar
                </button>
              </div>
            </div>

            <div className="min-w-0">
              <p className="text-base sm:text-lg font-extrabold text-white leading-snug whitespace-normal break-words">
                {customerName.trim() || 'Cliente Mostrador'}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-300 font-mono">
                {customerDocument.trim() ? (
                  <span>C.I./RIF: {customerDocument}</span>
                ) : (
                  <span className="text-slate-400 font-sans text-[11px]">
                    {!customerName.trim() || customerName === 'Cliente Mostrador'
                      ? 'Venta rápida de mostrador'
                      : 'Sin cédula registrada'}
                  </span>
                )}
                {customerPhone.trim() && <span>Tel: {customerPhone}</span>}
              </div>
            </div>
          </div>

          {/* 2. Repuestos Agregados a la Compra en Primer Plano */}
          <div className="lg:col-span-5 p-3.5 sm:p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <ShoppingCart className="w-3.5 h-3.5 text-amber-400" />
                <span>Repuestos en la Compra</span>
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-amber-300 font-mono tabular-nums">
                  {posCart.length} {posCart.length === 1 ? 'ítem' : 'ítems'} · {totalCartUnits} unds
                </span>
                {posCart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPosCart([])}
                    className="text-[10px] font-semibold text-rose-400 hover:text-rose-300 cursor-pointer"
                  >
                    Vaciar
                  </button>
                )}
              </div>
            </div>

            {posCart.length === 0 ? (
              <div className="py-2 text-xs text-slate-400">
                No hay repuestos agregados todavía. Haz clic en un artículo del catálogo para sumarlo.
              </div>
            ) : (
              <div className="max-h-32 overflow-y-auto divide-y divide-slate-800/80 pr-1">
                {posCart.map((item) => {
                  const lineKey = getCartLineKey(item.product.id, item.variantId);
                  const variant = getVariantById(item.product, item.variantId);
                  const variantLabel = item.variantLabel || formatProductVariantLabel(variant);
                  const maxStock = getVariantOrProductStock(item.product, item.variantId);
                  const effectivePrice = getItemEffectivePrice(item);
                  return (
                    <div
                      key={lineKey}
                      className="py-1.5 flex items-start justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1 flex items-start gap-1.5">
                        <span className="font-mono font-extrabold text-amber-400 shrink-0 tabular-nums">
                          {item.quantity}x
                        </span>
                        <div className="min-w-0">
                          <span className="font-semibold text-white whitespace-normal break-words leading-snug block">
                            {item.product.name}
                          </span>
                          {variantLabel && (
                            <span className="inline-flex items-center gap-1.5 text-[10px] text-amber-300/90 mt-0.5">
                              {variant?.colorHex && (
                                <span
                                  className="w-2 h-2 rounded-full border border-white/40 shrink-0"
                                  style={{ backgroundColor: variant.colorHex }}
                                />
                              )}
                              <span>{variantLabel}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="flex items-center border border-slate-700 rounded bg-slate-900 focus-within:border-amber-400">
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(lineKey, -1)}
                            className="px-1.5 py-0.5 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                            title="Restar 1"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="1"
                            max={productTracksInventory(item.product) ? maxStock : undefined}
                            step="1"
                            value={qtyDrafts[lineKey] ?? String(item.quantity)}
                            onChange={(e) => handleQtyInputChange(lineKey, e.target.value)}
                            onBlur={() => handleQtyInputCommit(lineKey)}
                            onFocus={(e) => e.currentTarget.select()}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.currentTarget.blur();
                              } else if (e.key === 'Escape') {
                                clearQtyDraft(lineKey);
                                e.currentTarget.blur();
                              }
                            }}
                            aria-label={`Cantidad rápida de ${formatProductNameWithVariant(item.product.name, variantLabel)}`}
                            title="Usa las flechas o escribe la cantidad con el teclado"
                            className="w-12 px-1 py-0.5 font-mono font-bold text-xs text-center text-amber-300 bg-slate-950/70 border-x border-slate-700 outline-none tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(lineKey, 1)}
                            className="px-1.5 py-0.5 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                            title="Sumar 1"
                          >
                            +
                          </button>
                        </div>
                        <span className="font-mono font-bold text-slate-100 tabular-nums min-w-[60px] text-right">
                          {formatUSD(effectivePrice * item.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveFromCart(lineKey)}
                          className="text-slate-500 hover:text-rose-400 p-0.5 cursor-pointer"
                          title="Quitar repuesto"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Monto Total a Cobrar en Letra Grande y Legible ($ USD y Bs.) */}
          <div className="lg:col-span-4 p-3.5 sm:p-4 bg-slate-900/90 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                Total a Cobrar
              </span>
              <span
                className={`font-bold px-2 py-0.5 rounded text-[10px] tracking-wide ${
                  isOpenAccountMode
                    ? 'bg-violet-500/25 text-violet-200 border border-violet-400/50'
                    : paymentType === 'APARTADO'
                    ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/40'
                    : paymentType === 'CREDITO'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                    : paymentType === 'MERCADOLIBRE'
                    ? 'bg-yellow-500/20 text-yellow-300 border border-yellow-400/40'
                    : paymentType === 'MIXTO'
                    ? 'bg-teal-500/20 text-teal-300 border border-teal-400/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                }`}
              >
                {isOpenAccountMode
                  ? openAccountSubMode === 'SUMAR' && targetOpenAccount
                    ? `SUMAR A ${targetOpenAccount.accountNumber}`
                    : 'ABRIR CUENTA (HOY)'
                  : paymentType === 'APARTADO'
                  ? `APARTADO (${creditDays}D)`
                  : paymentType === 'CREDITO'
                  ? `CRÉDITO (${creditDays}D)`
                  : paymentType === 'MERCADOLIBRE'
                  ? 'MERCADOLIBRE'
                  : paymentType === 'MIXTO'
                  ? hasMixtoCreditSplit
                    ? `MIXTO (CONTADO + CRÉDITO)`
                    : 'PAGO MIXTO'
                  : 'CONTADO'}
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-xs font-bold text-amber-300 uppercase shrink-0">
                  Dólares ($ USD)
                </span>
                <span className="text-3xl sm:text-4xl font-extrabold font-mono text-amber-400 tabular-nums tracking-tight leading-none">
                  {formatUSD(totalUSD)}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-3 pt-2 border-t border-slate-800">
                <span className="text-xs font-bold text-emerald-300 uppercase shrink-0">
                  Bolívares (Bs.)
                </span>
                <span className="text-2xl sm:text-3xl font-extrabold font-mono text-emerald-400 tabular-nums tracking-tight leading-none">
                  {formatBs(totalBs)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 tabular-nums">
              <span>Tasa BCV: Bs. {rate.toFixed(2)}</span>
              {discountUSD > 0 && (
                <span className="text-emerald-400 font-semibold">Desc: -{formatUSD(discountUSD)}</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* MercadoLibre Debt Notification Alert (Direct to Owner WhatsApp) */}
      {lastMlNotification && (
        <div className="p-3.5 bg-yellow-50 border border-yellow-300 text-yellow-950 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-yellow-400 text-yellow-950 flex items-center justify-center shrink-0 font-bold">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-yellow-950 flex items-center gap-1.5">
                <span>¡Venta de MercadoLibre Registrada!</span>
                <span className="bg-yellow-200/80 text-yellow-900 text-[10px] px-1.5 py-0.5 rounded font-mono">
                  +Comisión acumulada
                </span>
              </p>
              <p className="text-[11px] text-yellow-800">
                Tu deuda acumulada con MercadoLibre es de <strong>{formatUSD(lastMlNotification.debtUSD)}</strong> ({formatBs(lastMlNotification.debtUSD * rate)} BCV).
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            <a
              href={lastMlNotification.url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg flex items-center gap-1.5 text-xs shadow-xs transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Notificar Deuda a mi WhatsApp</span>
            </a>
            <button
              onClick={() => setLastMlNotification(null)}
              className="p-1.5 text-yellow-700 hover:text-yellow-900 text-xs rounded hover:bg-yellow-200/60"
              title="Cerrar aviso"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Banner Activo: Sumando Repuestos a Cuenta Abierta */}
      {isOpenAccountMode && openAccountSubMode === 'SUMAR' && targetOpenAccount && (
        <div className="p-3.5 bg-violet-700 text-white rounded-2xl border border-violet-500 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold leading-snug whitespace-normal break-words">
                Sumando repuestos a Cuenta Abierta {targetOpenAccount.accountNumber} ·{' '}
                {targetOpenAccount.customerName}
              </p>
              <p className="text-[11px] text-violet-100">
                Acumulado actual: <strong className="font-mono">{formatUSD(targetOpenAccount.subtotal)}</strong> (
                {formatBs(targetOpenAccount.subtotal * rate)})
                {targetOpenAccount.workshopName ? ` · Taller: ${targetOpenAccount.workshopName}` : ''}
                {' · '}Selecciona repuestos del catálogo y pulsa <strong>"Sumar a Cuenta Abierta"</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleExitOpenAccountMode}
            className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold shrink-0 self-end sm:self-auto cursor-pointer"
          >
            Salir de Cuenta Abierta
          </button>
        </div>
      )}

      {/* Panel de Cuentas Abiertas del Día (Talleres Vecinos) */}
      <OpenAccountsPanel
        openAccounts={openAccounts}
        rate={rate}
        activeTargetAccountId={
          isOpenAccountMode && openAccountSubMode === 'SUMAR' ? targetOpenAccountId : null
        }
        onStartAddItems={handleStartAddItemsToOpenAccount}
        onStartNewAccount={handleStartNewOpenAccount}
        onInspectAccount={(acc) => setInspectingAccountId(acc.id)}
        onSettleAccount={(acc) => setSettlingAccountId(acc.id)}
        onSendWhatsAppStatement={handleSendOpenAccountWhatsApp}
      />

      {/* 2-Column POS Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Product Catalog & Search (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
            {/* Search Input and Action Buttons */}
            <div className="flex flex-wrap sm:flex-nowrap gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    const q = productSearch.trim().toLowerCase();
                    if (!q) return;
                    for (const prod of products) {
                      if (productHasVariants(prod)) {
                        const matchedVar = prod.variants!.find(
                          (v) => (v.barcode || '').trim().toLowerCase() === q
                        );
                        if (matchedVar) {
                          e.preventDefault();
                          handleAddToCart(prod, matchedVar.id);
                          setProductSearch('');
                          return;
                        }
                      } else if ((prod.barcode || '').trim().toLowerCase() === q) {
                        e.preventDefault();
                        handleAddToCart(prod);
                        setProductSearch('');
                        return;
                      }
                    }
                  }}
                  placeholder="Buscar repuesto por nombre, SKU, código de barra o moto (o escanear lector)..."
                  className="w-full pl-10 pr-8 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500"
                />
                {productSearch && (
                  <button
                    type="button"
                    onClick={() => setProductSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs p-1 cursor-pointer"
                    title="Limpiar búsqueda"
                  >
                    ✕
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleOpenQuickRegister()}
                className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition-all shadow-xs cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                title="Registrar un repuesto nuevo sobre la marcha para agregarlo a esta venta"
              >
                <PackagePlus className="w-4 h-4" />
                <span>+ Repuesto no registrado</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCustomService(!showCustomService)}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1"
                title="Agregar mano de obra o servicio de taller"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Mano de Obra ($)</span>
              </button>
            </div>

            {/* Custom service collapsible input */}
            {showCustomService && (
              <form onSubmit={handleAddCustomService} className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg flex flex-wrap gap-2 items-center">
                <input
                  type="text"
                  required
                  value={customServiceName}
                  onChange={(e) => setCustomServiceName(e.target.value)}
                  placeholder="Concepto (ej. Mano de obra cambio de rodamientos)"
                  className="text-xs p-2 rounded border border-amber-300 bg-white flex-1 min-w-[200px]"
                />
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={customServicePriceUSD}
                  onChange={(e) => setCustomServicePriceUSD(Number(e.target.value))}
                  placeholder="Precio ($ USD)"
                  className="text-xs p-2 rounded border border-amber-300 bg-white w-28 font-mono"
                />
                <button
                  type="submit"
                  className="px-3 py-2 bg-amber-600 text-white rounded text-xs font-bold hover:bg-amber-700"
                >
                  Agregar Ítem
                </button>
              </form>
            )}

            {/* Categories filter */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none text-[11px]">
              <button
                onClick={() => setSelectedCategory('all')}
                className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-slate-900 text-white font-bold'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Todos ({products.length})
              </button>
              {productCategories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-slate-900 text-white font-bold'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Items List */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[620px] overflow-y-auto pr-1">
            {filteredProducts.map((product) => {
              const tracksInv = productTracksInventory(product);
              const hasVariants = productHasVariants(product);
              const variantDims = getProductVariantDimensions(product);
              const variantPriceRange = hasVariants ? getProductVariantPriceRange(product) : null;
              const inStock = !tracksInv || (hasVariants ? variantDims.inStockCount > 0 : product.stock > 0);
              const cartQtySum = Math.round(
                posCart
                  .filter((i) => i.product.id === product.id)
                  .reduce((sum, i) => sum + i.quantity, 0) * 1000
              ) / 1000;
              const priceBs = (variantPriceRange ? variantPriceRange.minSaleUSD : product.salePrice) * rate;

              return (
                <div
                  key={product.id}
                  onClick={() => inStock && handleAddToCart(product)}
                  className={`bg-white rounded-xl border p-3 flex flex-col justify-between transition-all cursor-pointer ${
                    inStock
                      ? 'border-slate-200 hover:border-amber-400 hover:shadow-xs'
                      : 'border-slate-100 opacity-60 bg-slate-50 cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono mb-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{getProductDisplaySkuSummary(product)}</span>
                        {(() => {
                          const barcodeSummary = getProductDisplayBarcodeSummary(product);
                          if (!barcodeSummary) return null;
                          return (
                            <span
                              className="text-indigo-700 bg-indigo-50 border border-indigo-200/50 px-1 py-0.2 rounded flex items-center gap-0.5"
                              title={hasVariants ? 'Códigos de barra de las variantes' : 'Código de barra'}
                            >
                              <Barcode className="w-2.5 h-2.5 text-indigo-500" />
                              <span>{barcodeSummary}</span>
                            </span>
                          );
                        })()}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => handleOpenEditProduct(product, e)}
                          className="p-1 text-slate-400 hover:text-amber-800 hover:bg-amber-100/70 rounded transition-colors cursor-pointer"
                          title="Editar datos de este repuesto (nombre, precio, stock, etc.)"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <span
                          className={`font-semibold ${
                            !tracksInv
                              ? 'text-indigo-700'
                              : inStock
                              ? 'text-emerald-700'
                              : 'text-rose-600'
                          }`}
                        >
                          {!tracksInv
                            ? `Bajo pedido · ${product.productionTimeLabel || DEFAULT_PRODUCTION_TIME_LABEL}`
                            : inStock
                            ? `${product.stock} en stock`
                            : 'Agotado'}
                        </span>
                      </div>
                    </div>

                    <h4 className="text-xs font-bold text-slate-900 whitespace-normal break-words leading-snug">{product.name}</h4>
                    {product.description && (
                      <p className="text-[10px] text-slate-500 whitespace-normal break-words leading-snug mt-0.5">
                        {product.description}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 whitespace-normal break-words leading-snug mt-0.5">{product.compatibility}</p>
                    {hasVariants && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-700">
                        <span className="font-semibold text-amber-800">
                          {variantDims.totalCount} {variantDims.totalCount === 1 ? 'variante' : 'variantes'}
                        </span>
                        {variantDims.summaryText && (
                          <span className="text-slate-500">· {variantDims.summaryText}</span>
                        )}
                        {variantDims.colors.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            {variantDims.colors.slice(0, 5).map((c) => (
                              <span
                                key={c.name}
                                className="w-2.5 h-2.5 rounded-full border border-slate-300 shrink-0"
                                style={{ backgroundColor: c.hex || '#64748B' }}
                                title={c.name}
                              />
                            ))}
                          </span>
                        )}
                      </div>
                    )}
                    {(product.warehouseLocation || formatProductWeight(product)) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {product.warehouseLocation && (
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded"
                            title={`Ubicación en almacén: ${product.warehouseLocation}`}
                          >
                            <MapPin className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                            <span>{product.warehouseLocation}</span>
                          </span>
                        )}
                        {formatProductWeight(product) && (
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-sky-900 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded"
                            title={`Peso del artículo: ${formatProductWeight(product)}`}
                          >
                            <Scale className="w-2.5 h-2.5 text-sky-600 shrink-0" />
                            <span>{formatProductWeight(product)}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-1 flex-wrap">
                        <span className="text-sm font-bold font-mono text-slate-950 tabular-nums">
                          {hasVariants && variantPriceRange?.hasSalePriceRange
                            ? `Desde ${formatUSD(variantPriceRange.minSaleUSD)} – ${formatUSD(variantPriceRange.maxSaleUSD)}`
                            : formatUSD(variantPriceRange ? variantPriceRange.minSaleUSD : product.salePrice)}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {getProductUnitInfo(product).priceSuffix}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold text-emerald-700 font-mono tabular-nums block truncate">
                        {hasVariants && variantPriceRange?.hasSalePriceRange
                          ? `${formatBs(variantPriceRange.minSaleUSD * rate)} – ${formatBs(variantPriceRange.maxSaleUSD * rate)}`
                          : formatBs(priceBs)}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={!inStock}
                      className="px-2.5 py-1 bg-slate-900 hover:bg-amber-600 hover:text-slate-950 text-white rounded text-[11px] font-semibold transition-colors disabled:opacity-40 cursor-pointer"
                    >
                      {cartQtySum > 0
                        ? `En lista (${cartQtySum})`
                        : hasVariants
                        ? 'Elegir variante'
                        : '+ Agregar'}
                    </button>
                  </div>
                </div>
              );
            })}

            {filteredProducts.length === 0 && (
              <div className="col-span-full p-6 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/70 space-y-3">
                <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                  <PackagePlus className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    {productSearch ? `No se encontró "${productSearch}" en el catálogo` : 'No hay repuestos registrados en esta categoría'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    ¿Es un repuesto que no está registrado? Puedes registrarlo en este instante para cobrarlo en esta venta y editarlo cuando quieras.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenQuickRegister(productSearch)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-xs shadow-xs transition-colors cursor-pointer"
                >
                  <PackagePlus className="w-4 h-4" />
                  <span>Registrar "{productSearch || 'Repuesto nuevo'}" para esta venta</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Customer Search (aligned with Parts Search) + Sale Ticket (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* 1. Buscador de Clientes (A la misma altura que el Buscador de Repuestos) */}
          <div ref={customerBoxRef} className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-2.5">
            {/* Search row aligned horizontally with Left Catalog Search */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-4 h-4 text-amber-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={customerSearchInputRef}
                  type="text"
                  value={customerSearchQuery}
                  onFocus={() => setActiveSuggestionSource('search')}
                  onChange={(e) => {
                    setCustomerSearchQuery(e.target.value);
                    setActiveSuggestionSource('search');
                  }}
                  onKeyDown={handleCustomerInputKeyDown}
                  placeholder={`Buscar cliente por cédula o nombre (${customers.length})...`}
                  className="w-full pl-9 pr-7 py-2 text-xs rounded-lg border border-amber-300/90 bg-amber-50/40 focus:bg-white focus:outline-hidden focus:border-amber-500 text-slate-900 placeholder:text-slate-500"
                />
                {customerSearchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerSearchQuery('');
                      setActiveSuggestionSource('search');
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                    title="Limpiar búsqueda de cliente"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {activeSuggestionSource && (activeSuggestionSource === 'search' || customerSuggestions.length > 0) && (
                  <div className="absolute left-0 right-0 z-30 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100">
                    {customerSuggestions.length > 0 ? (
                      <>
                        <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-semibold text-slate-500 flex items-center justify-between">
                          <span>
                            {activeCustomerQuery.trim()
                              ? `Sugerencias (${customerSuggestions.length})`
                              : `Clientes registrados (${customers.length})`}
                          </span>
                          <span>Clic o Enter para seleccionar</span>
                        </div>
                        {customerSuggestions.map((c, idx) => {
                          const isHighlighted = idx === highlightedCustomerIdx;
                          const isSelected = selectedCustomerId === c.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handleSelectCustomer(c.id);
                              }}
                              onMouseEnter={() => setHighlightedCustomerIdx(idx)}
                              className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                isHighlighted
                                  ? 'bg-amber-50 text-slate-950'
                                  : isSelected
                                  ? 'bg-emerald-50/60 text-slate-900'
                                  : 'hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start gap-1.5">
                                  <span className="text-xs font-bold whitespace-normal break-words leading-snug">
                                    {c.name}
                                  </span>
                                  {isSelected && (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                  )}
                                </div>
                                <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono mt-0.5 flex-wrap">
                                  {c.documentId ? (
                                    <span className="bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-semibold">
                                      C.I./RIF: {c.documentId}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">Sin cédula</span>
                                  )}
                                  {c.phone && (
                                    <span className="flex items-center gap-0.5">
                                      <Phone className="w-2.5 h-2.5 text-slate-400" />
                                      {c.phone}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span className="text-[10px] font-bold text-amber-700 shrink-0">
                                Elegir
                              </span>
                            </button>
                          );
                        })}
                      </>
                    ) : (
                      <div className="px-3 py-3 text-center text-[11px] text-slate-500">
                        No hay clientes registrados que coincidan con{' '}
                        <strong className="text-slate-700">"{activeCustomerQuery}"</strong>.
                        <span className="block text-[10px] text-slate-400 mt-0.5">
                          Puedes llenar los campos de abajo para facturar y registrarlo automáticamente.
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleSetQuickWalkInCustomer}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-bold bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
                title="Venta rápida: no requiere registrar cliente"
              >
                <span>⚡ Mostrador</span>
              </button>

              {(customerName || customerPhone || customerDocument || selectedCustomerId || customerSearchQuery) && (
                <button
                  type="button"
                  onClick={handleClearCustomer}
                  className="text-xs text-slate-500 hover:text-slate-800 px-2 py-2 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                  title="Limpiar datos de cliente"
                >
                  Limpiar
                </button>
              )}
            </div>

            {selectedCustomerId && (
              <div className="flex items-start justify-between gap-2.5 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950">
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-extrabold text-emerald-950 whitespace-normal break-words leading-snug">
                      {customerName}
                    </div>
                    {(customerDocument || customerPhone) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {customerDocument && (
                          <span className="font-mono text-[11px] font-semibold bg-white px-1.5 py-0.5 rounded border border-emerald-200 text-emerald-800">
                            C.I. {customerDocument}
                          </span>
                        )}
                        {customerPhone && (
                          <span className="font-mono text-[11px] bg-white px-1.5 py-0.5 rounded border border-emerald-200 text-emerald-800">
                            Tel: {customerPhone}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClearCustomer}
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-950 underline shrink-0 cursor-pointer mt-0.5"
                >
                  Cambiar
                </button>
              </div>
            )}

            {/* Full-width Name input + 2-column Document / Phone inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Nombre Completo del Cliente
                </label>
                <input
                  type="text"
                  value={customerName}
                  title={customerName}
                  onFocus={() => {
                    if (!selectedCustomerId && customerName.trim() && customerName !== 'Cliente Mostrador') {
                      setActiveSuggestionSource('name');
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomerName(val);
                    if (selectedCustomerId) setSelectedCustomerId('');
                    if (val.trim() && val !== 'Cliente Mostrador') {
                      setActiveSuggestionSource('name');
                    } else if (activeSuggestionSource === 'name') {
                      setActiveSuggestionSource(null);
                    }
                  }}
                  onKeyDown={handleCustomerInputKeyDown}
                  placeholder="Cliente Mostrador"
                  className="w-full text-sm font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Cédula / RIF
                </label>
                <input
                  type="text"
                  value={customerDocument}
                  onFocus={() => {
                    if (!selectedCustomerId && customerDocument.trim() && customerDocument !== 'V-00000000') {
                      setActiveSuggestionSource('document');
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomerDocument(val);
                    if (selectedCustomerId) setSelectedCustomerId('');
                    if (val.trim() && val !== 'V-00000000') {
                      setActiveSuggestionSource('document');
                    } else if (activeSuggestionSource === 'document') {
                      setActiveSuggestionSource(null);
                    }
                  }}
                  onKeyDown={handleCustomerInputKeyDown}
                  placeholder="V-00000000 (opc.)"
                  className="w-full text-xs px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Celular / WhatsApp
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => {
                    setCustomerPhone(e.target.value);
                    if (selectedCustomerId) setSelectedCustomerId('');
                  }}
                  placeholder="0414... (opc.)"
                  className="w-full text-xs px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* 2. Sale Items & Payment Card */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
            {/* Sale Items Table */}
            <div className="pb-3 border-b border-slate-200">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                    Ítems a Facturar ({posCart.length})
                  </span>
                  <span className="text-[10px] text-slate-500 font-normal">
                    Puedes editar la cantidad o el precio de venta unitario directamente aquí.
                  </span>
                </div>
                {posCart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPosCart([])}
                    className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                  >
                    Limpiar lista
                  </button>
                )}
              </div>

              {posCart.length === 0 ? (
                <div className="p-5 text-center border border-dashed border-slate-200 rounded-lg text-slate-400 text-xs space-y-2.5">
                  <p>Haz clic en un repuesto del catálogo o agrega mano de obra para iniciar la venta.</p>
                  <button
                    type="button"
                    onClick={() => handleOpenQuickRegister()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                  >
                    <PackagePlus className="w-3.5 h-3.5 text-amber-600" />
                    <span>+ Registrar repuesto no registrado</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {posCart.map((item) => {
                    const lineKey = getCartLineKey(item.product.id, item.variantId);
                    const variant = getVariantById(item.product, item.variantId);
                    const variantLabel = item.variantLabel || formatProductVariantLabel(variant);
                    const baseCatalogPrice = getVariantEffectiveUnitPrice(item.product, variant);
                    const maxStock = getVariantOrProductStock(item.product, item.variantId);
                    const effectivePrice = getItemEffectivePrice(item);
                    const isPriceModified =
                      item.customPrice !== undefined &&
                      item.customPrice !== '' &&
                      Number(item.customPrice) !== baseCatalogPrice;

                    return (
                      <div
                        key={lineKey}
                        className={`p-2.5 rounded-xl border text-xs space-y-2 transition-colors ${
                          isPriceModified ? 'bg-amber-50/40 border-amber-300' : 'bg-slate-50/60 border-slate-200'
                        }`}
                      >
                        {/* Top: Product Name, SKU, Edit, and Delete */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-bold text-slate-900 whitespace-normal break-words">{item.product.name}</p>
                              {isPriceModified && (
                                <span className="text-[9px] font-bold bg-amber-200 text-amber-950 px-1.5 py-0.2 rounded border border-amber-300 flex items-center gap-0.5">
                                  <Edit3 className="w-2.5 h-2.5 text-amber-800" />
                                  <span>Precio editado</span>
                                </span>
                              )}
                            </div>
                            {variantLabel && (
                              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 mt-0.5">
                                {variant?.colorHex && (
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-slate-300 shrink-0"
                                    style={{ backgroundColor: variant.colorHex }}
                                  />
                                )}
                                <span>{variantLabel}</span>
                              </div>
                            )}
                            <span className="text-[10px] text-slate-400 font-mono">
                              SKU: {variant?.sku || item.product.sku}
                              {variant && productTracksInventory(item.product)
                                ? ` · Stock var: ${maxStock}`
                                : ''}
                            </span>
                          </div>

                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditProduct(item.product)}
                              className="text-slate-400 hover:text-amber-800 p-1 rounded hover:bg-white cursor-pointer"
                              title="Editar datos de este repuesto (nombre, categoría, precio, stock)"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveFromCart(lineKey)}
                              className="text-slate-400 hover:text-rose-600 p-1 rounded hover:bg-white cursor-pointer"
                              title="Eliminar este repuesto del ticket"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Bottom: Quantity, Editable Price, and Subtotal */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80">
                          {/* Qty +/- & Direct Keyboard Input */}
                          <div className="flex items-center border border-slate-200 rounded-lg bg-white shrink-0 focus-within:border-amber-500 focus-within:ring-1 focus-within:ring-amber-400/40">
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(lineKey, -1)}
                              className="p-1.5 hover:bg-slate-100 text-slate-700 cursor-pointer rounded-l-lg"
                              title="Restar cantidad"
                            >
                              <Minus className="w-2.5 h-2.5" />
                            </button>
                            <input
                              type="number"
                              inputMode="decimal"
                              min="1"
                              max={productTracksInventory(item.product) ? maxStock : undefined}
                              step="1"
                              value={qtyDrafts[lineKey] ?? String(item.quantity)}
                              onChange={(e) => handleQtyInputChange(lineKey, e.target.value)}
                              onBlur={() => handleQtyInputCommit(lineKey)}
                              onFocus={(e) => e.currentTarget.select()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.currentTarget.blur();
                                } else if (e.key === 'Escape') {
                                  clearQtyDraft(lineKey);
                                  e.currentTarget.blur();
                                }
                              }}
                              aria-label={`Cantidad de ${formatProductNameWithVariant(item.product.name, variantLabel)}`}
                              title="Usa las flechas o escribe la cantidad con el teclado"
                              className="w-16 px-1 py-0.5 font-mono font-bold text-xs text-center text-slate-900 bg-transparent border-x border-slate-100 outline-none tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(lineKey, 1)}
                              className="p-1.5 hover:bg-slate-100 text-slate-700 cursor-pointer rounded-r-lg"
                              title="Sumar cantidad"
                            >
                              <Plus className="w-2.5 h-2.5" />
                            </button>
                          </div>

                          {/* Editable Price Input */}
                          <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-lg border border-slate-200 shadow-2xs">
                            <span className="text-[10px] font-semibold text-slate-500 flex items-center gap-0.5">
                              <Edit3 className="w-2.5 h-2.5 text-amber-600" />
                              <span>Precio:</span>
                            </span>
                            <div className="flex items-center">
                              <span className="text-[11px] font-bold text-slate-400 mr-0.5">$</span>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={item.customPrice !== undefined ? item.customPrice : baseCatalogPrice}
                                onChange={(e) => handleUpdateUnitPrice(lineKey, e.target.value)}
                                className={`w-16 font-mono font-bold text-xs outline-none text-right ${
                                  isPriceModified ? 'text-amber-950 bg-amber-100/60 rounded px-1' : 'text-slate-900'
                                }`}
                                title="Modifica aquí el precio de venta unitario para este ticket"
                              />
                            </div>
                            {isPriceModified && (
                              <button
                                type="button"
                                onClick={() => handleResetUnitPrice(lineKey)}
                                className="text-slate-400 hover:text-amber-800 p-0.5 rounded cursor-pointer"
                                title={`Restaurar precio original de catálogo: ${formatUSD(baseCatalogPrice)}`}
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                          </div>

                          {/* Subtotal */}
                          <div className="text-right ml-auto shrink-0">
                            <span className="font-mono font-bold text-slate-900 block tabular-nums text-xs">
                              {formatUSD(effectivePrice * item.quantity)}
                            </span>
                            <span className="font-mono text-[10px] text-emerald-700 block tabular-nums">
                              {formatBs(effectivePrice * item.quantity * rate)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Payment Method & Dual Totals */}
            <div className="space-y-3">
              {/* Opción de Gastos de Envío Nacional (Ventas a Otros Estados distintos a Mérida) */}
              <div
                className={`rounded-xl border transition-all ${
                  hasShipping
                    ? 'bg-sky-50/70 border-sky-300 shadow-2xs'
                    : 'bg-slate-50/80 border-slate-200 hover:border-sky-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setHasShipping((prev) => !prev);
                    setPosFormError(null);
                  }}
                  className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        hasShipping
                          ? 'bg-sky-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-600'
                      }`}
                    >
                      <Truck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-slate-900 block leading-tight">
                        Agregar Gastos de Envío (Otros Estados)
                      </span>
                      <span className="text-[10px] text-slate-500 block leading-snug">
                        {hasShipping
                          ? `${shippingAgency} · Destino: ${shippingState}`
                          : 'Para envíos fuera de Mérida (MRW, Zoom, Tealca, Domesa...)'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {hasShipping && shippingCostUSD > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-sky-600 text-white font-mono text-[11px] font-bold">
                        +{formatUSD(shippingCostUSD)}
                      </span>
                    )}
                    <div
                      className={`w-9 h-5 rounded-full transition-colors p-0.5 flex items-center ${
                        hasShipping ? 'bg-sky-600 justify-end' : 'bg-slate-300 justify-start'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full bg-white shadow-xs block" />
                    </div>
                  </div>
                </button>

                {hasShipping && (
                  <div className="px-3 pb-3 pt-1.5 border-t border-sky-200/80 space-y-2.5">
                    {/* Estado de destino (fuera de Mérida) */}
                    <div>
                      <label className="block text-[10px] font-bold text-sky-950 uppercase tracking-wider mb-1">
                        Estado de Destino (Distinto a Mérida):
                      </label>
                      <select
                        value={shippingState}
                        onChange={(e) => setShippingState(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-sky-300 bg-white text-slate-900 focus:outline-hidden focus:border-sky-500"
                      >
                        {OTHER_VENEZUELAN_STATES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Agencia de Encomienda */}
                    <div>
                      <label className="block text-[10px] font-bold text-sky-950 uppercase tracking-wider mb-1">
                        Agencia de Envío:
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {SHIPPING_AGENCY_OPTIONS.map((agency) => (
                          <button
                            key={agency}
                            type="button"
                            onClick={() => setShippingAgency(agency)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              shippingAgency === agency
                                ? 'bg-sky-600 border-sky-600 text-white shadow-2xs'
                                : 'bg-white border-sky-200 text-sky-900 hover:bg-sky-100'
                            }`}
                          >
                            {agency}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Monto del Envío en USD ($) o Bolívares (Bs.) */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="text-[10px] font-bold text-sky-950 uppercase tracking-wider">
                          Costo de Envío:
                        </label>
                        <div className="inline-flex rounded-lg border border-sky-300 bg-white p-0.5">
                          <button
                            type="button"
                            onClick={() => handleSelectShippingCurrencyMode('USD')}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                              shippingCurrencyMode === 'USD'
                                ? 'bg-sky-600 text-white'
                                : 'text-sky-900 hover:bg-sky-50'
                            }`}
                          >
                            $ Divisas
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectShippingCurrencyMode('BS')}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                              shippingCurrencyMode === 'BS'
                                ? 'bg-sky-600 text-white'
                                : 'text-sky-900 hover:bg-sky-50'
                            }`}
                          >
                            Bs. BCV
                          </button>
                        </div>
                      </div>

                      {shippingCurrencyMode === 'USD' ? (
                        <div className="space-y-1.5">
                          <div className="relative">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-sky-700">
                              $
                            </span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={shippingCostUSDInput}
                              onChange={(e) => handleChangeShippingUSD(e.target.value)}
                              placeholder="0.00"
                              className="w-full pl-6 pr-3 py-1.5 text-sm font-mono font-bold rounded-lg border border-sky-300 bg-white text-slate-900 focus:outline-hidden focus:border-sky-500"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <div className="flex items-center gap-1">
                              {[3, 5, 8, 10].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => handleChangeShippingUSD(String(preset))}
                                  className="px-2 py-0.5 rounded bg-white hover:bg-sky-100 border border-sky-200 text-[10px] font-mono font-bold text-sky-900 cursor-pointer"
                                >
                                  +${preset}
                                </button>
                              ))}
                            </div>
                            {shippingCostUSD > 0 && (
                              <span className="text-[11px] font-mono font-semibold text-emerald-800">
                                ≈ {formatBs(shippingCostBs)} (BCV)
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="relative">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-sky-700">
                              Bs.
                            </span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={shippingCostBsInput}
                              onChange={(e) => handleChangeShippingBs(e.target.value)}
                              placeholder="0.00"
                              className="w-full pl-9 pr-3 py-1.5 text-sm font-mono font-bold rounded-lg border border-sky-300 bg-white text-slate-900 focus:outline-hidden focus:border-sky-500"
                            />
                          </div>
                          {shippingCostBs > 0 && (
                            <div className="text-right text-[11px] font-mono font-semibold text-sky-900">
                              Equiv. {formatUSD(shippingCostUSD)} (Tasa BCV: Bs. {rate.toFixed(2)})
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Ciudad / Oficina destino opcional */}
                    <div>
                      <input
                        type="text"
                        value={shippingNotes}
                        onChange={(e) => setShippingNotes(e.target.value)}
                        placeholder={`Ciudad o agencia ${shippingAgency} de destino (opcional)...`}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-sky-200 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-hidden focus:border-sky-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Condición de Venta: De Contado, A Crédito, Sistema de Apartado, MercadoLibre, Pago Mixto o Abrir Cuenta */}
              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Condición de la Venta:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpenAccountMode(false);
                      setTargetOpenAccountId(null);
                      setPaymentType('CONTADO');
                    }}
                    className={`p-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      !isOpenAccountMode && paymentType === 'CONTADO'
                        ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Banknote className="w-3.5 h-3.5" />
                    <span>Contado</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsOpenAccountMode(false);
                      setTargetOpenAccountId(null);
                      setPaymentType('CREDITO');
                    }}
                    className={`p-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      !isOpenAccountMode && paymentType === 'CREDITO'
                        ? 'bg-amber-600 border-amber-600 text-white shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Crédito</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsOpenAccountMode(false);
                      setTargetOpenAccountId(null);
                      setPaymentType('APARTADO');
                    }}
                    className={`p-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      !isOpenAccountMode && paymentType === 'APARTADO'
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>Sistema de Apartado</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsOpenAccountMode(false);
                      setTargetOpenAccountId(null);
                      setPaymentType('MERCADOLIBRE');
                    }}
                    className={`p-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      !isOpenAccountMode && paymentType === 'MERCADOLIBRE'
                        ? 'bg-yellow-500 border-yellow-500 text-slate-950 font-extrabold shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5 text-yellow-700" />
                    <span>MercadoLibre</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsOpenAccountMode(false);
                      setTargetOpenAccountId(null);
                      setPaymentType('MIXTO');
                      setPosFormError(null);
                      if (mixtoSplits.length < 2) {
                        setMixtoSplits(createDefaultMixtoSplits());
                      }
                    }}
                    className={`col-span-2 p-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      !isOpenAccountMode && paymentType === 'MIXTO'
                        ? 'bg-teal-600 border-teal-600 text-white shadow-xs'
                        : 'bg-teal-50/60 border-teal-200 text-teal-900 hover:bg-teal-100/70'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Pago Mixto (Combinar 2 o más formas de pago)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsOpenAccountMode(true);
                      setPosFormError(null);
                      if (activeOpenAccounts.length === 0) {
                        setOpenAccountSubMode('NUEVA');
                        setTargetOpenAccountId(null);
                      }
                    }}
                    className={`col-span-2 p-2.5 rounded-lg border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      isOpenAccountMode
                        ? 'bg-violet-600 border-violet-600 text-white shadow-sm'
                        : 'bg-violet-50/80 border-violet-300 text-violet-950 hover:bg-violet-100'
                    }`}
                  >
                    <ClipboardList className="w-4 h-4 shrink-0" />
                    <span>Abrir Cuenta (Talleres Vecinos · Pago al Final del Día)</span>
                  </button>
                </div>
              </div>

              {/* Panel de Configuración para Modalidad Abrir Cuenta */}
              {isOpenAccountMode && (
                <div className="p-3 bg-violet-50/90 border-2 border-violet-300 rounded-xl space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-violet-950 flex items-center gap-1.5">
                      <ClipboardList className="w-4 h-4 text-violet-700" />
                      Modalidad Cuenta Abierta del Día
                    </span>
                    <button
                      type="button"
                      onClick={handleExitOpenAccountMode}
                      className="text-[11px] font-bold text-violet-700 hover:text-violet-950 cursor-pointer"
                    >
                      Cambiar
                    </button>
                  </div>

                  {/* Toggle Nueva Cuenta vs Sumar a Existente */}
                  <div className="grid grid-cols-2 gap-1.5 bg-violet-100/80 p-1 rounded-lg border border-violet-200">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenAccountSubMode('NUEVA');
                        setTargetOpenAccountId(null);
                        setPosFormError(null);
                      }}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                        openAccountSubMode === 'NUEVA'
                          ? 'bg-violet-700 text-white shadow-2xs'
                          : 'text-violet-900 hover:bg-white/70'
                      }`}
                    >
                      + Nueva Cuenta
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenAccountSubMode('SUMAR');
                        setPosFormError(null);
                        if (!targetOpenAccountId && activeOpenAccounts.length > 0) {
                          setTargetOpenAccountId(activeOpenAccounts[0].id);
                        }
                      }}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                        openAccountSubMode === 'SUMAR'
                          ? 'bg-violet-700 text-white shadow-2xs'
                          : 'text-violet-900 hover:bg-white/70'
                      }`}
                    >
                      + Sumar a Existente ({activeOpenAccounts.length})
                    </button>
                  </div>

                  {openAccountSubMode === 'NUEVA' ? (
                    <div className="space-y-2.5">
                      <div className="p-2 rounded-lg bg-white border border-violet-200 text-[11px] text-violet-950 leading-snug">
                        <strong>Datos personales requeridos arriba:</strong> Nombre completo del cliente + Cédula/RIF o Teléfono/WhatsApp. Puedes abrir la cuenta con repuestos ya cargados o en $0 para ir sumando durante el día.
                      </div>

                      <div className="grid grid-cols-1 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-violet-950 uppercase mb-1 flex items-center gap-1">
                            <Wrench className="w-3 h-3 text-violet-600" />
                            <span>Taller Vecino / Mecánico (Opcional):</span>
                          </label>
                          <input
                            type="text"
                            value={openAccountWorkshop}
                            onChange={(e) => setOpenAccountWorkshop(e.target.value)}
                            placeholder="Ej. Taller El Chino, Mecánico Luis..."
                            className="w-full px-2.5 py-1.5 text-xs font-medium rounded-lg border border-violet-300 bg-white text-slate-900 focus:outline-hidden focus:border-violet-600"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-violet-950 uppercase mb-1 flex items-center gap-1">
                            <Bike className="w-3 h-3 text-violet-600" />
                            <span>Moto / Placa (Opcional):</span>
                          </label>
                          <input
                            type="text"
                            value={openAccountMoto}
                            onChange={(e) => setOpenAccountMoto(e.target.value)}
                            placeholder="Ej. Bera SBR Negra · Placa AB1C23D"
                            className="w-full px-2.5 py-1.5 text-xs font-medium rounded-lg border border-violet-300 bg-white text-slate-900 focus:outline-hidden focus:border-violet-600"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {activeOpenAccounts.length === 0 ? (
                        <div className="p-3 rounded-lg bg-white border border-violet-200 text-xs text-slate-600 text-center">
                          No hay cuentas abiertas todavía. Cambia a <strong>"+ Nueva Cuenta"</strong> para crear una.
                        </div>
                      ) : (
                        <>
                          <div>
                            <label className="block text-[10px] font-bold text-violet-950 uppercase mb-1">
                              Selecciona la Cuenta Abierta:
                            </label>
                            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                              {activeOpenAccounts.map((acc) => {
                                const isSelected = targetOpenAccountId === acc.id;
                                return (
                                  <button
                                    key={acc.id}
                                    type="button"
                                    onClick={() => handleStartAddItemsToOpenAccount(acc)}
                                    className={`w-full text-left p-2 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                      isSelected
                                        ? 'bg-violet-700 border-violet-700 text-white shadow-xs'
                                        : 'bg-white border-violet-200 text-slate-900 hover:bg-violet-100/70'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <p className="text-xs font-extrabold whitespace-normal break-words leading-snug">
                                        {acc.customerName}
                                      </p>
                                      <p
                                        className={`text-[10px] ${
                                          isSelected ? 'text-violet-200' : 'text-slate-500'
                                        }`}
                                      >
                                        {acc.accountNumber}
                                        {acc.workshopName ? ` · ${acc.workshopName}` : ''}
                                      </p>
                                    </div>
                                    <div className="text-right font-mono shrink-0 tabular-nums">
                                      <span className="text-xs font-extrabold block">
                                        {formatUSD(acc.subtotal)}
                                      </span>
                                      <span
                                        className={`text-[10px] block ${
                                          isSelected ? 'text-emerald-300' : 'text-emerald-700'
                                        }`}
                                      >
                                        {acc.items.length} ítems
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-violet-950 uppercase mb-1">
                              Quién retira / Nota de este pedido (Opcional):
                            </label>
                            <input
                              type="text"
                              value={openAccountPickupNote}
                              onChange={(e) => setOpenAccountPickupNote(e.target.value)}
                              placeholder="Ej. Retiró el mecánico, 2da vuelta..."
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-violet-300 bg-white text-slate-900"
                            />
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Si es Pago Mixto: Panel de Desglose por Formas de Pago */}
              {!isOpenAccountMode && paymentType === 'MIXTO' && (() => {
                const assignedUSD = Math.round(
                  mixtoSplits.reduce((sum, sp) => sum + (parseFloat(sp.amountUSD) || 0), 0) * 100
                ) / 100;
                const remainingUSD = Math.round((totalUSD - assignedUSD) * 100) / 100;
                const isExact = totalUSD > 0 && Math.abs(remainingUSD) <= 0.01;

                const updateMixtoLegUSD = (legId: string, rawVal: string) => {
                  const cleanVal = rawVal;
                  const numUSD = parseFloat(cleanVal);
                  const validNum = !Number.isNaN(numUSD) && numUSD >= 0 ? numUSD : 0;
                  setMixtoSplits((prev) => {
                    const updated = prev.map((leg) =>
                      leg.id === legId
                        ? {
                            ...leg,
                            amountUSD: cleanVal,
                            amountBs: cleanVal === '' ? '' : (validNum * rate).toFixed(2),
                          }
                        : leg
                    );
                    // Si hay exactamente 2 formas de pago y el usuario editó la primera, autocompletar el restante en la segunda
                    if (updated.length === 2 && updated[0].id === legId && totalUSD > 0) {
                      const rem = Math.max(0, Math.round((totalUSD - validNum) * 100) / 100);
                      updated[1] = {
                        ...updated[1],
                        amountUSD: cleanVal === '' ? '' : rem.toFixed(2),
                        amountBs: cleanVal === '' ? '' : (rem * rate).toFixed(2),
                      };
                    }
                    return updated;
                  });
                };

                const updateMixtoLegBs = (legId: string, rawVal: string) => {
                  const cleanVal = rawVal;
                  const numBs = parseFloat(cleanVal);
                  const validBs = !Number.isNaN(numBs) && numBs >= 0 ? numBs : 0;
                  const equivUSD = rate > 0 ? Math.round((validBs / rate) * 100) / 100 : 0;
                  setMixtoSplits((prev) => {
                    const updated = prev.map((leg) =>
                      leg.id === legId
                        ? {
                            ...leg,
                            amountBs: cleanVal,
                            amountUSD: cleanVal === '' ? '' : equivUSD.toFixed(2),
                          }
                        : leg
                    );
                    if (updated.length === 2 && updated[0].id === legId && totalUSD > 0) {
                      const rem = Math.max(0, Math.round((totalUSD - equivUSD) * 100) / 100);
                      const secondIsBs = updated[1].currencyMode
                        ? updated[1].currencyMode === 'BS'
                        : isBsPaymentMethod(updated[1].paymentMethod);
                      const remBs = secondIsBs
                        ? Math.max(0, Math.round((totalUSD * rate - validBs) * 100) / 100)
                        : Math.round(rem * rate * 100) / 100;
                      updated[1] = {
                        ...updated[1],
                        amountUSD: cleanVal === '' ? '' : rem.toFixed(2),
                        amountBs: cleanVal === '' ? '' : remBs.toFixed(2),
                      };
                    }
                    return updated;
                  });
                };

                const fillRemainingOnLeg = (legId: string) => {
                  const othersSum = mixtoSplits
                    .filter((sp) => sp.id !== legId)
                    .reduce((sum, sp) => sum + (parseFloat(sp.amountUSD) || 0), 0);
                  const rem = Math.max(0, Math.round((totalUSD - othersSum) * 100) / 100);
                  setMixtoSplits((prev) =>
                    prev.map((leg) =>
                      leg.id === legId
                        ? {
                            ...leg,
                            amountUSD: rem.toFixed(2),
                            amountBs: (rem * rate).toFixed(2),
                          }
                        : leg
                    )
                  );
                };

                const splitEqually = () => {
                  if (totalUSD <= 0 || mixtoSplits.length === 0) return;
                  const n = mixtoSplits.length;
                  const basePart = Math.floor((totalUSD / n) * 100) / 100;
                  let acc = 0;
                  setMixtoSplits((prev) =>
                    prev.map((leg, idx) => {
                      const part =
                        idx === n - 1
                          ? Math.round((totalUSD - acc) * 100) / 100
                          : basePart;
                      acc += part;
                      return {
                        ...leg,
                        amountUSD: part.toFixed(2),
                        amountBs: (part * rate).toFixed(2),
                      };
                    })
                  );
                };

                return (
                  <div className="p-3 bg-teal-50/90 border border-teal-300 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-teal-950 flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-teal-700" />
                          Desglose de Pago Mixto
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-white border border-teal-300 text-[10px] font-mono font-bold text-teal-900">
                          Tasa BCV: {formatBs(rate)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={splitEqually}
                          disabled={totalUSD <= 0}
                          className="px-2 py-0.5 text-[10px] font-bold rounded bg-white border border-teal-300 text-teal-900 hover:bg-teal-100 cursor-pointer disabled:opacity-40"
                          title="Dividir el total en partes iguales"
                        >
                          Dividir 50/50
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMixtoSplits((prev) => [
                              ...prev,
                              {
                                id: `mix-${Date.now()}-${prev.length + 1}`,
                                splitType: 'CONTADO',
                                currencyMode: 'BS',
                                paymentMethod: 'Punto de Venta (Bs)',
                                pagoMovilAccount: 'BANESCO_PERSONAL',
                                amountUSD: '',
                                amountBs: '',
                                reference: '',
                              },
                            ])
                          }
                          className="px-2 py-0.5 text-[10px] font-bold rounded bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-0.5 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Agregar pago</span>
                        </button>
                      </div>
                    </div>

                    {/* Acceso rápido: Todo de Contado vs Parte Contado + Parte Crédito */}
                    <div className="grid grid-cols-2 gap-1.5 bg-teal-100/70 p-1 rounded-lg border border-teal-200/80">
                      <button
                        type="button"
                        onClick={() =>
                          setMixtoSplits((prev) =>
                            prev.map((leg) => ({ ...leg, splitType: 'CONTADO' as SaleSplitCondition }))
                          )
                        }
                        className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                          !hasMixtoCreditSplit
                            ? 'bg-emerald-700 text-white shadow-2xs'
                            : 'text-teal-900 hover:bg-white/70'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Todo de Contado</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMixtoSplits((prev) => {
                            if (prev.length < 2) return prev;
                            return prev.map((leg, i) => ({
                              ...leg,
                              splitType:
                                i === prev.length - 1
                                  ? ('CREDITO' as SaleSplitCondition)
                                  : ('CONTADO' as SaleSplitCondition),
                            }));
                          })
                        }
                        className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                          hasMixtoCreditSplit
                            ? 'bg-amber-600 text-white shadow-2xs'
                            : 'text-amber-900 hover:bg-amber-100/80'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Contado + Crédito</span>
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {mixtoSplits.map((leg, idx) => {
                        const isCreditLeg = leg.splitType === 'CREDITO';
                        const isBsLeg = leg.currencyMode
                          ? leg.currencyMode === 'BS'
                          : isBsPaymentMethod(leg.paymentMethod);
                        const numUSD = parseFloat(leg.amountUSD) || 0;
                        const parsedBs = parseFloat(leg.amountBs);
                        const numBs = !Number.isNaN(parsedBs) && parsedBs > 0 ? parsedBs : numUSD * rate;
                        const destLabel = isCreditLeg
                          ? 'Cuenta por Cobrar (A Crédito)'
                          : leg.paymentMethod === 'Pago Móvil'
                            ? leg.pagoMovilAccount === 'PROVINCIAL'
                              ? 'Provincial (Bs.)'
                              : leg.pagoMovilAccount === 'BANESCO_SMCC'
                                ? 'SMCC Banesco (4333)'
                                : 'Banesco Personal (Bs.)'
                            : leg.paymentMethod === 'Efectivo Bs'
                              ? 'Caja Efectivo Bs'
                              : leg.paymentMethod === 'Dólares Efectivo (USD)'
                                ? 'Caja Efectivo USD ($)'
                                : leg.paymentMethod === 'Binance Pay (USDT)'
                                  ? 'Billetera USDT (Binance)'
                                  : 'SMCC Banesco (4333)';

                        const handleSelectCurrencyMode = (nextMode: MixtoCurrencyMode) => {
                          setMixtoSplits((prev) =>
                            prev.map((item) => {
                              if (item.id !== leg.id) return item;
                              let nextMethod = item.paymentMethod;
                              if (nextMode === 'BS' && !isBsPaymentMethod(item.paymentMethod)) {
                                nextMethod = 'Pago Móvil';
                              } else if (nextMode === 'USD' && isBsPaymentMethod(item.paymentMethod)) {
                                nextMethod = 'Dólares Efectivo (USD)';
                              }
                              return {
                                ...item,
                                currencyMode: nextMode,
                                paymentMethod: nextMethod,
                              };
                            })
                          );
                        };

                        return (
                          <div
                            key={leg.id}
                            className={`p-2.5 rounded-lg border border-l-4 space-y-2 shadow-2xs transition-colors ${
                              isCreditLeg
                                ? 'bg-amber-50/80 border-amber-300 border-l-amber-500'
                                : 'bg-white border-teal-200 border-l-emerald-500'
                            }`}
                          >
                            {/* Encabezado visual con badges claros: #Parte + Condición + Moneda */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[10px] font-black text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                                    Parte #{idx + 1}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wide ${
                                      isCreditLeg
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-emerald-600 text-white'
                                    }`}
                                  >
                                    {isCreditLeg ? (
                                      <>
                                        <Clock className="w-2.5 h-2.5" />
                                        A CRÉDITO
                                      </>
                                    ) : (
                                      <>
                                        <CheckCircle2 className="w-2.5 h-2.5" />
                                        DE CONTADO
                                      </>
                                    )}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-extrabold border ${
                                      isBsLeg
                                        ? 'bg-sky-100 text-sky-900 border-sky-300'
                                        : 'bg-emerald-50 text-emerald-900 border-emerald-300'
                                    }`}
                                  >
                                    {isBsLeg ? 'Bs. BOLÍVARES' : '$ DIVISAS'}
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-600 font-medium truncate">
                                  Destino: <strong className="text-slate-800">{destLabel}</strong>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {totalUSD > 0 && !isExact && (
                                  <button
                                    type="button"
                                    onClick={() => fillRemainingOnLeg(leg.id)}
                                    className={`px-1.5 py-0.5 text-[10px] font-bold rounded border cursor-pointer ${
                                      isCreditLeg
                                        ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
                                        : 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100'
                                    }`}
                                  >
                                    Completar restante
                                  </button>
                                )}
                                {mixtoSplits.length > 2 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMixtoSplits((prev) => prev.filter((item) => item.id !== leg.id))
                                    }
                                    className="p-0.5 text-rose-500 hover:text-rose-700 cursor-pointer"
                                    title="Quitar esta parte del pago"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Controles claros: 1) Condición (Contado vs Crédito) y 2) Moneda (Bolívares vs Divisas) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              <div>
                                <span className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">
                                  1. Condición del pago
                                </span>
                                <div className="grid grid-cols-2 gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMixtoSplits((prev) =>
                                        prev.map((item) =>
                                          item.id === leg.id
                                            ? { ...item, splitType: 'CONTADO' as SaleSplitCondition }
                                            : item
                                        )
                                      )
                                    }
                                    className={`py-1 px-1.5 rounded-md border text-[10px] font-bold cursor-pointer transition-colors flex items-center justify-center gap-1 ${
                                      !isCreditLeg
                                        ? 'bg-emerald-600 border-emerald-600 text-white shadow-2xs'
                                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                                    <span>Contado</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMixtoSplits((prev) =>
                                        prev.map((item) =>
                                          item.id === leg.id
                                            ? { ...item, splitType: 'CREDITO' as SaleSplitCondition }
                                            : item
                                        )
                                      )
                                    }
                                    className={`py-1 px-1.5 rounded-md border text-[10px] font-bold cursor-pointer transition-colors flex items-center justify-center gap-1 ${
                                      isCreditLeg
                                        ? 'bg-amber-600 border-amber-600 text-white shadow-2xs'
                                        : 'bg-white border-slate-200 text-amber-800 hover:bg-amber-50'
                                    }`}
                                  >
                                    <Clock className="w-3 h-3 shrink-0" />
                                    <span>Crédito</span>
                                  </button>
                                </div>
                              </div>

                              <div>
                                <span className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">
                                  2. {isCreditLeg ? 'Moneda de referencia' : 'Se paga en'}
                                </span>
                                <div className="grid grid-cols-2 gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleSelectCurrencyMode('BS')}
                                    className={`py-1 px-1.5 rounded-md border text-[10px] font-bold cursor-pointer transition-colors flex items-center justify-center gap-1 ${
                                      isBsLeg
                                        ? 'bg-sky-600 border-sky-600 text-white shadow-2xs'
                                        : 'bg-white border-slate-200 text-sky-900 hover:bg-sky-50'
                                    }`}
                                  >
                                    <Banknote className="w-3 h-3 shrink-0" />
                                    <span>Bs.</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSelectCurrencyMode('USD')}
                                    className={`py-1 px-1.5 rounded-md border text-[10px] font-bold cursor-pointer transition-colors flex items-center justify-center gap-1 ${
                                      !isBsLeg
                                        ? 'bg-emerald-700 border-emerald-700 text-white shadow-2xs'
                                        : 'bg-white border-slate-200 text-emerald-900 hover:bg-emerald-50'
                                    }`}
                                  >
                                    <DollarSign className="w-3 h-3 shrink-0" />
                                    <span>Divisas</span>
                                  </button>
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 gap-1.5">
                              {isCreditLeg ? (
                                <div className="px-2 py-1.5 rounded-md bg-amber-100/80 border border-amber-200 text-[10px] text-amber-950 font-medium">
                                  Quedará registrado como <strong>saldo pendiente a crédito</strong> del cliente (no ingresa hoy a caja/bancos).
                                </div>
                              ) : (
                                <>
                                  <select
                                    value={leg.paymentMethod}
                                    onChange={(e) => {
                                      const nextM = e.target.value as PaymentMethod;
                                      const nextCurrency: MixtoCurrencyMode = isBsPaymentMethod(nextM)
                                        ? 'BS'
                                        : 'USD';
                                      setMixtoSplits((prev) =>
                                        prev.map((item) =>
                                          item.id === leg.id
                                            ? { ...item, paymentMethod: nextM, currencyMode: nextCurrency }
                                            : item
                                        )
                                      );
                                    }}
                                    className={`w-full p-1.5 border rounded-lg text-xs font-semibold text-slate-800 ${
                                      isBsLeg
                                        ? 'border-sky-200 bg-sky-50/60'
                                        : 'border-emerald-200 bg-emerald-50/60'
                                    }`}
                                  >
                                    {isBsLeg ? (
                                      <>
                                        <option value="Pago Móvil">Pago Móvil (Bs.)</option>
                                        <option value="Efectivo Bs">Efectivo en Bolívares (Bs.)</option>
                                        <option value="Punto de Venta (Bs)">Punto de Venta (Bs.)</option>
                                        <option value="Transferencia Bancaria Bs">Transferencia Bancaria (Bs.)</option>
                                      </>
                                    ) : (
                                      <>
                                        <option value="Dólares Efectivo (USD)">Dólares Efectivo ($ USD)</option>
                                        <option value="Binance Pay (USDT)">Binance Pay (USDT)</option>
                                      </>
                                    )}
                                  </select>

                                  {isBsLeg && leg.paymentMethod === 'Pago Móvil' && (
                                    <div className="grid grid-cols-3 gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setMixtoSplits((prev) =>
                                            prev.map((item) =>
                                              item.id === leg.id
                                                ? { ...item, pagoMovilAccount: 'BANESCO_PERSONAL' }
                                                : item
                                            )
                                          )
                                        }
                                        className={`py-1 px-1.5 rounded-md border text-[10px] font-bold cursor-pointer transition-colors ${
                                          leg.pagoMovilAccount === 'BANESCO_PERSONAL'
                                            ? 'bg-slate-900 border-slate-900 text-white'
                                            : 'bg-sky-50/70 border-sky-200 text-slate-700 hover:bg-sky-100'
                                        }`}
                                      >
                                        Banesco Personal
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setMixtoSplits((prev) =>
                                            prev.map((item) =>
                                              item.id === leg.id
                                                ? { ...item, pagoMovilAccount: 'PROVINCIAL' }
                                                : item
                                            )
                                          )
                                        }
                                        className={`py-1 px-1.5 rounded-md border text-[10px] font-bold cursor-pointer transition-colors ${
                                          leg.pagoMovilAccount === 'PROVINCIAL'
                                            ? 'bg-slate-900 border-slate-900 text-white'
                                            : 'bg-sky-50/70 border-sky-200 text-slate-700 hover:bg-sky-100'
                                        }`}
                                      >
                                        Provincial
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setMixtoSplits((prev) =>
                                            prev.map((item) =>
                                              item.id === leg.id
                                                ? { ...item, pagoMovilAccount: 'BANESCO_SMCC' }
                                                : item
                                            )
                                          )
                                        }
                                        className={`py-1 px-1.5 rounded-md border text-[10px] font-bold cursor-pointer transition-colors ${
                                          leg.pagoMovilAccount === 'BANESCO_SMCC'
                                            ? 'bg-slate-900 border-slate-900 text-white'
                                            : 'bg-sky-50/70 border-sky-200 text-slate-700 hover:bg-sky-100'
                                        }`}
                                      >
                                        SMCC Banesco (4333)
                                      </button>
                                    </div>
                                  )}
                                  {leg.paymentMethod === 'Punto de Venta (Bs)' && (
                                    <p className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">
                                      SMCC Banesco (4333) · Se registrará en Tesorería al día siguiente después de las 7:00 a. m.
                                    </p>
                                  )}
                                </>
                              )}

                              {/* Monto Principal en la moneda seleccionada + Equivalente BCV en vivo */}
                              <div className="grid grid-cols-2 gap-1.5">
                                {isBsLeg ? (
                                  <>
                                    <div>
                                      <label className="block text-[9px] font-extrabold text-sky-800 uppercase mb-0.5">
                                        {isCreditLeg ? 'Crédito en Bs.' : 'Paga en Bs.'}
                                      </label>
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={leg.amountBs}
                                        onChange={(e) => updateMixtoLegBs(leg.id, e.target.value)}
                                        placeholder="0.00"
                                        className={`w-full p-1.5 border-2 rounded-lg text-xs font-mono font-extrabold text-sky-950 bg-sky-50/40 focus:outline-none focus:ring-2 focus:ring-sky-400/50 ${
                                          isCreditLeg ? 'border-amber-400' : 'border-sky-400'
                                        }`}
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
                                        value={leg.amountUSD}
                                        onChange={(e) => updateMixtoLegUSD(leg.id, e.target.value)}
                                        placeholder="0.00"
                                        className="w-full p-1.5 border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-700 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-400/40"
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
                                        value={leg.amountUSD}
                                        onChange={(e) => updateMixtoLegUSD(leg.id, e.target.value)}
                                        placeholder="0.00"
                                        className={`w-full p-1.5 border-2 rounded-lg text-xs font-mono font-extrabold text-slate-950 focus:outline-none focus:ring-2 ${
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
                                        value={leg.amountBs}
                                        onChange={(e) => updateMixtoLegBs(leg.id, e.target.value)}
                                        placeholder="0.00"
                                        className="w-full p-1.5 border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-700 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-400/40"
                                      />
                                    </div>
                                  </>
                                )}
                              </div>

                              {/* Franja resumen de equivalencia BCV en vivo por cada parte */}
                              {(numUSD > 0 || numBs > 0) && (
                                <div
                                  className={`px-2 py-1.5 rounded-md border flex items-center justify-between gap-2 text-[10px] ${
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
                                        {isCreditLeg ? 'Crédito:' : 'Paga:'}{' '}
                                        <span className="font-mono font-extrabold">{formatBs(numBs)}</span>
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

                              <input
                                type="text"
                                value={leg.reference}
                                onChange={(e) => {
                                  const refVal = e.target.value;
                                  setMixtoSplits((prev) =>
                                    prev.map((item) =>
                                      item.id === leg.id ? { ...item, reference: refVal } : item
                                    )
                                  );
                                }}
                                placeholder={
                                  isCreditLeg
                                    ? 'Nota del crédito (ej. paga el viernes, acuerdo)...'
                                    : 'Ref. / Últimos 4 dígitos (opcional)...'
                                }
                                className="w-full px-2 py-1 border border-slate-200 rounded-md text-[11px] bg-slate-50 text-slate-700"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Condiciones de la parte a Crédito cuando existe al menos una parte a Crédito */}
                    {hasMixtoCreditSplit && (
                      <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-amber-950">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-amber-600" />
                            Plazo de la parte a Crédito:
                          </span>
                          <span className="text-[10px] bg-amber-200/80 text-amber-950 px-1.5 py-0.5 rounded">
                            {creditDays} días
                          </span>
                        </div>
                        <div className="flex items-center gap-1 flex-wrap">
                          {[7, 15, 30, 45, 60].map((days) => (
                            <button
                              key={days}
                              type="button"
                              onClick={() => handleSelectCreditDays(days)}
                              className={`flex-1 min-w-[44px] py-1 px-1.5 text-[10px] font-bold rounded-md border transition-colors cursor-pointer ${
                                creditDays === days
                                  ? 'bg-amber-600 border-amber-600 text-white'
                                  : 'bg-white border-amber-200 text-amber-800 hover:bg-amber-100/60'
                              }`}
                            >
                              {days}d
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div>
                            <label className="block text-[10px] font-semibold text-amber-900 mb-0.5">
                              Otro plazo (días):
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={365}
                              value={creditDaysInput}
                              onChange={(e) => handleCustomCreditDaysChange(e.target.value)}
                              onBlur={() => setCreditDaysInput(String(creditDays || 7))}
                              placeholder="Ej. 21"
                              className="w-full p-1 border border-amber-300 rounded-md text-xs bg-white text-slate-800 font-mono font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-amber-900 mb-0.5">
                              Fecha Vencimiento:
                            </label>
                            <input
                              type="date"
                              value={creditDueDate}
                              onChange={(e) => handleCreditDueDateChange(e.target.value)}
                              className="w-full p-1 border border-amber-300 rounded-md text-xs bg-white text-slate-800 font-mono"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Resumen desglosado por Condición (Contado vs Crédito) y Moneda (Bs. vs Divisas) */}
                    <div className="p-2.5 bg-white/90 border border-teal-200 rounded-lg text-[11px] space-y-1.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-emerald-900 font-bold">
                          <span className="flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            De Contado (Hoy):
                          </span>
                          <span className="font-mono text-right">
                            {formatUSD(mixtoCashTotalUSD)}{' '}
                            <span className="text-[10px] font-semibold text-slate-500">
                              ({formatBs(mixtoCashTotalUSD * rate)})
                            </span>
                          </span>
                        </div>

                        {(mixtoCashBsUSD > 0 || mixtoCashDivisasUSD > 0) && (
                          <div className="pl-4 space-y-0.5 text-[10px]">
                            {mixtoCashBsUSD > 0 && (
                              <div className="flex items-center justify-between text-sky-900">
                                <span className="font-semibold">• En Bolívares (Bs.):</span>
                                <span className="font-mono font-bold">
                                  {formatBs(mixtoCashBsTotalBs)}{' '}
                                  <span className="text-slate-500 font-normal">
                                    (Equiv. {formatUSD(mixtoCashBsUSD)} BCV)
                                  </span>
                                </span>
                              </div>
                            )}
                            {mixtoCashDivisasUSD > 0 && (
                              <div className="flex items-center justify-between text-emerald-900">
                                <span className="font-semibold">• En Divisas ($ USD):</span>
                                <span className="font-mono font-bold">
                                  {formatUSD(mixtoCashDivisasUSD)}{' '}
                                  <span className="text-slate-500 font-normal">
                                    (Equiv. {formatBs(mixtoCashDivisasUSD * rate)} BCV)
                                  </span>
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        {hasMixtoCreditSplit && (
                          <div className="flex items-center justify-between text-amber-900 font-bold pt-1 border-t border-amber-100">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                              A Crédito ({creditDays}D):
                            </span>
                            <span className="font-mono text-right">
                              {formatUSD(mixtoCreditTotalUSD)}{' '}
                              <span className="text-[10px] font-semibold text-amber-700">
                                ({formatBs(mixtoCreditTotalUSD * rate)})
                              </span>
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Barra de cuadre en tiempo real */}
                      <div className="pt-1.5 border-t border-teal-200/90 space-y-1">
                        <div className="flex items-center justify-between text-teal-950">
                          <span className="font-semibold">Total asignado:</span>
                          <span className="font-mono font-bold">
                            {formatUSD(assignedUSD)}{' '}
                            <span className="text-[10px] font-normal text-slate-600">
                              ({formatBs(assignedUSD * rate)})
                            </span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between font-bold gap-2">
                          <span>Estado de cuadre:</span>
                          {isExact ? (
                            <span className="text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded font-mono text-[10px]">
                              ✓ Cuadrado exacto ({formatUSD(totalUSD)})
                            </span>
                          ) : remainingUSD > 0.01 ? (
                            <span className="text-amber-950 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded font-mono text-[10px]">
                              Faltan {formatUSD(remainingUSD)} ({formatBs(remainingUSD * rate)})
                            </span>
                          ) : remainingUSD < -0.01 ? (
                            <span className="text-rose-800 bg-rose-100 border border-rose-300 px-2 py-0.5 rounded font-mono text-[10px]">
                              Excede por {formatUSD(Math.abs(remainingUSD))} ({formatBs(Math.abs(remainingUSD) * rate)})
                            </span>
                          ) : (
                            <span className="text-slate-500 text-[10px]">Agrega productos para cuadrar</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Si es MercadoLibre: Panel de Configuración de Comisión */}
              {!isOpenAccountMode && paymentType === 'MERCADOLIBRE' && (
                <div className="p-3 bg-yellow-50/90 border border-yellow-300 rounded-xl space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-yellow-950">
                    <span className="flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5 text-yellow-700" />
                      Monto que cobra MercadoLibre (Se agrega adicional):
                    </span>
                    <span className="text-[10px] font-semibold bg-yellow-200 text-yellow-900 px-2 py-0.5 rounded">
                      {mlCommissionMode === 'PERCENT' ? `${mlCommissionRate}% sobre precio base` : 'Monto Manual en $'}
                    </span>
                  </div>

                  <p className="text-[11px] text-yellow-950 bg-yellow-100/70 p-2 rounded-lg border border-yellow-200">
                    💡 <strong>Este monto se suma adicional al precio registrado</strong> del repuesto para que el cliente cubra la comisión y tu taller conserve el 100% del precio de venta registrado.
                  </p>

                  {/* Selector de modo: Monto Manual ($ USD) vs Porcentaje (%) */}
                  <div className="grid grid-cols-2 gap-1.5 bg-yellow-100/70 p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setMlCommissionMode('FIXED')}
                      className={`py-1 px-2 text-xs font-bold rounded-md transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                        mlCommissionMode === 'FIXED'
                          ? 'bg-yellow-600 text-white shadow-2xs'
                          : 'text-yellow-950 hover:bg-yellow-200/60'
                      }`}
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      <span>Ingresar Monto ($)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMlCommissionMode('PERCENT')}
                      className={`py-1 px-2 text-xs font-bold rounded-md transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                        mlCommissionMode === 'PERCENT'
                          ? 'bg-yellow-600 text-white shadow-2xs'
                          : 'text-yellow-950 hover:bg-yellow-200/60'
                      }`}
                    >
                      <span>% Porcentaje</span>
                    </button>
                  </div>

                  {/* Chips de ayuda rápida */}
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-bold text-yellow-900 uppercase">Calcular:</span>
                    {[11, 13, 15].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          if (mlCommissionMode === 'FIXED') {
                            const calculated = Math.round(((baseTotalUSD * pct) / 100) * 100) / 100;
                            setMlCommissionUSD(calculated);
                          } else {
                            setMlCommissionRate(pct);
                          }
                        }}
                        className="flex-1 py-1 px-1.5 text-[11px] font-bold rounded-md border border-yellow-300 bg-white hover:bg-yellow-100 text-yellow-900 transition-colors cursor-pointer text-center"
                      >
                        {pct}%
                      </button>
                    ))}
                    {mlCommissionMode === 'FIXED' && (
                      <>
                        {[2, 5, 10, 15].map((quickD) => (
                          <button
                            key={quickD}
                            type="button"
                            onClick={() => setMlCommissionUSD(quickD)}
                            className="py-1 px-2 text-[11px] font-bold rounded-md border border-yellow-300 bg-white hover:bg-yellow-100 text-yellow-900 transition-colors cursor-pointer"
                          >
                            ${quickD}
                          </button>
                        ))}
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {mlCommissionMode === 'PERCENT' ? (
                      <div>
                        <label className="block text-[10px] font-semibold text-yellow-950 mb-1">
                          Porcentaje Comisión (%):
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            max="100"
                            value={mlCommissionRate}
                            onChange={(e) => setMlCommissionRate(e.target.value === '' ? '' : Number(e.target.value))}
                            placeholder="11.0"
                            className="w-full p-1.5 pr-6 border border-yellow-300 rounded-lg text-xs bg-white text-slate-900 font-mono"
                          />
                          <span className="absolute right-2 top-1.5 text-xs text-slate-400 font-bold">%</span>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[10px] font-semibold text-yellow-950 mb-1">
                          Monto Adicional a Sumar ($ USD):
                        </label>
                        <div className="relative">
                          <span className="absolute left-2 top-1.5 text-xs text-slate-400 font-bold">$</span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={mlCommissionUSD}
                            onChange={(e) => setMlCommissionUSD(e.target.value === '' ? '' : Number(e.target.value))}
                            placeholder="0.00"
                            className="w-full p-1.5 pl-5 border border-yellow-300 rounded-lg text-xs bg-white text-slate-900 font-mono font-bold"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-[10px] font-semibold text-yellow-950 mb-1">
                        Recargo Adicional ML:
                      </label>
                      <div className="p-1.5 bg-yellow-100/90 border border-yellow-300 rounded-lg text-xs font-mono font-bold text-yellow-950">
                        +{formatUSD(computedMlCommissionUSD)}
                        <span className="text-[10px] block font-normal text-yellow-800">
                          +{formatBs(computedMlCommissionUSD * rate)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Resumen neto taller y aviso de deuda */}
                  <div className="pt-2 border-t border-yellow-200/90 text-xs space-y-1">
                    <div className="flex justify-between items-center text-yellow-900">
                      <span>Precio registrado de repuestos:</span>
                      <span className="font-mono font-bold text-slate-800">
                        {formatUSD(baseTotalUSD)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-yellow-950 font-bold">
                      <span>Monto ML adicional al precio:</span>
                      <span className="font-mono font-extrabold text-amber-900">
                        +{formatUSD(computedMlCommissionUSD)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-slate-950 font-bold pt-1 border-t border-yellow-300">
                      <span>Total a cobrar al cliente:</span>
                      <span className="font-mono font-extrabold text-base text-slate-950">
                        {formatUSD(totalUSD)}
                      </span>
                    </div>
                    <p className="text-[10px] text-yellow-800">
                      🔔 La comisión de <strong>{formatUSD(computedMlCommissionUSD)}</strong> se sumará a tu <strong>Deuda a MercadoLibre</strong> para notificarte por WhatsApp.
                    </p>
                  </div>

                  {/* Modalidad de Entrega / Envío MercadoLibre (Zoom, MRW, Tealca, Domesa o Retiro en Tienda) */}
                  <div className="pt-2.5 border-t border-yellow-300/90 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-yellow-950">
                      <span className="flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5 text-yellow-700 shrink-0" />
                        <span>Entrega / Envío MercadoLibre:</span>
                      </span>
                      <span className="text-[10px] font-semibold bg-white/90 text-yellow-900 border border-yellow-300 px-2 py-0.5 rounded">
                        Se envía al WhatsApp
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 bg-yellow-100/80 p-1 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setMlDeliveryType('ENVIO')}
                        className={`py-1.5 px-2 text-[11px] font-bold rounded-md transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                          mlDeliveryType === 'ENVIO'
                            ? 'bg-slate-900 text-white shadow-2xs'
                            : 'text-yellow-950 hover:bg-yellow-200/70'
                        }`}
                      >
                        <Truck className="w-3.5 h-3.5 shrink-0" />
                        <span>Envío Nacional</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMlDeliveryType('RETIRO_TIENDA')}
                        className={`py-1.5 px-2 text-[11px] font-bold rounded-md transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                          mlDeliveryType === 'RETIRO_TIENDA'
                            ? 'bg-emerald-700 text-white shadow-2xs'
                            : 'text-yellow-950 hover:bg-yellow-200/70'
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Retiro en Tienda</span>
                      </button>
                    </div>

                    {mlDeliveryType === 'ENVIO' ? (
                      <div className="space-y-2 bg-white/90 p-2.5 rounded-lg border border-yellow-300">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                            ¿Por qué empresa de encomienda se envió?
                          </label>
                          <div className="grid grid-cols-4 gap-1.5">
                            {(['Zoom', 'MRW', 'Tealca', 'Domesa'] as MercadoLibreShippingCourier[]).map(
                              (courier) => (
                                <button
                                  key={courier}
                                  type="button"
                                  onClick={() => setMlShippingCourier(courier)}
                                  className={`py-1.5 px-1.5 text-[11px] font-extrabold rounded-lg border transition-colors cursor-pointer text-center ${
                                    mlShippingCourier === courier
                                      ? 'bg-yellow-500 text-slate-950 border-yellow-600 shadow-2xs'
                                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-yellow-50'
                                  }`}
                                >
                                  {courier}
                                </button>
                              )
                            )}
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                            Número de Guía del Envío ({mlShippingCourier})
                          </label>
                          <input
                            type="text"
                            value={mlTrackingNumber}
                            onChange={(e) => setMlTrackingNumber(e.target.value)}
                            placeholder={`Ej: Guía ${mlShippingCourier} #04829173`}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-yellow-300 bg-white text-xs font-mono font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-yellow-500/40"
                          />
                          <p className="text-[10px] text-slate-500 mt-1">
                            Al facturar, la agencia ({mlShippingCourier}), el número de guía y el link de seguimiento se enviarán automáticamente al WhatsApp del cliente.
                          </p>
                        </div>

                        <div className="pt-1.5 border-t border-yellow-200/80">
                          <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                            Estatus de Seguimiento para el Cliente
                          </label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setMlDeliveryStatus('EN_ESPERA_AGENCIA')}
                              className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                                mlDeliveryStatus === 'EN_ESPERA_AGENCIA'
                                  ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-2xs'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-amber-50'
                              }`}
                            >
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>En espera de agencia</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setMlDeliveryStatus('ENTREGADO_AGENCIA')}
                              className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                                mlDeliveryStatus === 'ENTREGADO_AGENCIA'
                                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                              <span>Ya entregado en agencia</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                        <p className="text-[11px] text-emerald-900 font-medium">
                          ✓ Registrado como <strong>Retiro en nuestra Tienda Física</strong>. Se reflejará en la factura y en el seguimiento del cliente.
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setMlDeliveryStatus('EN_ESPERA_AGENCIA')}
                            className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                              mlDeliveryStatus === 'EN_ESPERA_AGENCIA'
                                ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-2xs'
                                : 'bg-white text-slate-600 border-emerald-200 hover:bg-amber-50'
                            }`}
                          >
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>En espera de retiro</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setMlDeliveryStatus('ENTREGADO_CLIENTE')}
                            className={`py-1.5 px-2 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                              mlDeliveryStatus === 'ENTREGADO_CLIENTE'
                                ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                                : 'bg-white text-slate-600 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>Ya retirado / Entregado</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Si es A Crédito o Sistema de Apartado: Panel de Plazo, Vencimiento y Abono */}
              {!isOpenAccountMode && (paymentType === 'CREDITO' || paymentType === 'APARTADO') && (
                <div
                  className={`p-3 rounded-xl space-y-2.5 border ${
                    paymentType === 'APARTADO'
                      ? 'bg-indigo-50/90 border-indigo-200'
                      : 'bg-amber-50/90 border-amber-200'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between text-xs font-bold ${
                      paymentType === 'APARTADO' ? 'text-indigo-900' : 'text-amber-900'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      {paymentType === 'APARTADO' ? (
                        <BookmarkCheck className="w-3.5 h-3.5 text-indigo-600" />
                      ) : (
                        <Calendar className="w-3.5 h-3.5 text-amber-600" />
                      )}
                      {paymentType === 'APARTADO'
                        ? 'Condiciones del Sistema de Apartado:'
                        : 'Condiciones del Crédito:'}
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                        paymentType === 'APARTADO'
                          ? 'bg-indigo-200/80 text-indigo-900'
                          : 'bg-amber-200/80 text-amber-900'
                      }`}
                    >
                      {paymentType === 'APARTADO'
                        ? `${creditDays} días para retirar`
                        : `${creditDays} días de plazo`}
                    </span>
                  </div>

                  {paymentType === 'APARTADO' && (
                    <p className="text-[11px] text-indigo-900 bg-indigo-100/70 p-2 rounded-lg border border-indigo-200">
                      El repuesto queda reservado para el cliente hasta completar el pago y retirar antes de la fecha límite.
                    </p>
                  )}

                  {/* Chips de Plazo */}
                  <div className="flex items-center gap-1 flex-wrap">
                    {[7, 15, 30, 45, 60].map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => handleSelectCreditDays(days)}
                        className={`flex-1 min-w-[46px] py-1 px-1.5 text-[11px] font-bold rounded-md border transition-colors cursor-pointer ${
                          creditDays === days
                            ? paymentType === 'APARTADO'
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'bg-amber-600 border-amber-600 text-white'
                            : paymentType === 'APARTADO'
                            ? 'bg-white border-indigo-200 text-indigo-800 hover:bg-indigo-100/50'
                            : 'bg-white border-amber-200 text-amber-800 hover:bg-amber-100/50'
                        }`}
                      >
                        {days}d
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label
                        className={`block text-[10px] font-semibold mb-1 ${
                          paymentType === 'APARTADO' ? 'text-indigo-900' : 'text-amber-900'
                        }`}
                      >
                        Otro plazo (días):
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={creditDaysInput}
                        onChange={(e) => handleCustomCreditDaysChange(e.target.value)}
                        onBlur={() => setCreditDaysInput(String(creditDays || 7))}
                        placeholder="Ej. 21"
                        className={`w-full p-1.5 border rounded-lg text-xs bg-white text-slate-800 font-mono font-bold ${
                          paymentType === 'APARTADO' ? 'border-indigo-300' : 'border-amber-300'
                        }`}
                      />
                    </div>
                    <div>
                      <label
                        className={`block text-[10px] font-semibold mb-1 ${
                          paymentType === 'APARTADO' ? 'text-indigo-900' : 'text-amber-900'
                        }`}
                      >
                        {paymentType === 'APARTADO' ? 'Fecha Límite:' : 'Fecha Vencimiento:'}
                      </label>
                      <input
                        type="date"
                        value={creditDueDate}
                        onChange={(e) => handleCreditDueDateChange(e.target.value)}
                        className={`w-full p-1.5 border rounded-lg text-xs bg-white text-slate-800 font-mono ${
                          paymentType === 'APARTADO' ? 'border-indigo-300' : 'border-amber-300'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Abono Inicial en Bolívares o Divisas con equivalente BCV en vivo */}
                  <div
                    className={`p-2.5 rounded-xl bg-white border space-y-2 ${
                      paymentType === 'APARTADO' ? 'border-indigo-200' : 'border-amber-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-extrabold uppercase tracking-wide ${
                          paymentType === 'APARTADO' ? 'text-indigo-900' : 'text-amber-900'
                        }`}
                      >
                        {paymentType === 'APARTADO'
                          ? 'Abono Inicial / Reserva:'
                          : 'Abono Inicial:'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleSetDeferredFraction(0)}
                          className="px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 rounded border border-slate-200 cursor-pointer"
                        >
                          Sin abono
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetDeferredFraction(0.3)}
                          className={`px-1.5 py-0.5 text-[10px] font-bold rounded border cursor-pointer ${
                            paymentType === 'APARTADO'
                              ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                              : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                          }`}
                        >
                          30%
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetDeferredFraction(0.5)}
                          className={`px-1.5 py-0.5 text-[10px] font-bold rounded border cursor-pointer ${
                            paymentType === 'APARTADO'
                              ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                              : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                          }`}
                        >
                          50%
                        </button>
                      </div>
                    </div>

                    {/* Selector de moneda del abono inicial */}
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSelectDeferredCurrencyMode('BS')}
                        className={`py-1.5 px-2 rounded-lg border text-[11px] font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                          creditPaidCurrencyMode === 'BS'
                            ? 'bg-sky-600 border-sky-600 text-white shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-sky-900 hover:bg-sky-50'
                        }`}
                      >
                        <Banknote className="w-3.5 h-3.5 shrink-0" />
                        <span>Bs. Bolívares</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectDeferredCurrencyMode('USD')}
                        className={`py-1.5 px-2 rounded-lg border text-[11px] font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                          creditPaidCurrencyMode === 'USD'
                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-emerald-900 hover:bg-emerald-50'
                        }`}
                      >
                        <DollarSign className="w-3.5 h-3.5 shrink-0" />
                        <span>$ Divisas (USD)</span>
                      </button>
                    </div>

                    {/* Inputs sincronizados Bs y $ USD */}
                    <div className="grid grid-cols-2 gap-2">
                      {creditPaidCurrencyMode === 'BS' ? (
                        <>
                          <div>
                            <label className="block text-[9px] font-extrabold text-sky-800 uppercase mb-0.5">
                              Abono en Bs.
                            </label>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={creditPaidAmountBs}
                              onChange={(e) => handleChangeCreditPaidBs(e.target.value)}
                              placeholder="0.00"
                              className="w-full p-1.5 border-2 border-sky-400 rounded-lg text-xs font-mono font-extrabold text-sky-950 bg-sky-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-400/50"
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
                              value={creditPaidAmount}
                              onChange={(e) => handleChangeCreditPaidUSD(e.target.value)}
                              placeholder="0.00"
                              className="w-full p-1.5 border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-700 bg-slate-50 focus:bg-white focus:outline-none"
                            />
                          </div>
                        </>
                      ) : (
                        <>
                          <div>
                            <label className="block text-[9px] font-extrabold text-emerald-800 uppercase mb-0.5">
                              Abono en Divisas ($)
                            </label>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={creditPaidAmount}
                              onChange={(e) => handleChangeCreditPaidUSD(e.target.value)}
                              placeholder="0.00"
                              className="w-full p-1.5 border-2 border-emerald-500 rounded-lg text-xs font-mono font-extrabold text-emerald-950 bg-emerald-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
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
                              value={creditPaidAmountBs}
                              onChange={(e) => handleChangeCreditPaidBs(e.target.value)}
                              placeholder="0.00"
                              className="w-full p-1.5 border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-700 bg-slate-50 focus:bg-white focus:outline-none"
                            />
                          </div>
                        </>
                      )}
                    </div>

                    {deferredPaidUSD > 0 && (
                      <div
                        className={`px-2 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[10px] ${
                          creditPaidCurrencyMode === 'BS'
                            ? 'bg-sky-50 border-sky-200 text-sky-950'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        }`}
                      >
                        <span className="flex items-center gap-1 font-bold">
                          <ArrowLeftRight className="w-3 h-3 shrink-0" />
                          <span>Abono recibido:</span>
                        </span>
                        <span className="font-mono font-extrabold text-right">
                          {creditPaidCurrencyMode === 'BS'
                            ? `${formatBs(deferredPaidBs)} (Equiv. ${formatUSD(deferredPaidUSD)})`
                            : `${formatUSD(deferredPaidUSD)} (Equiv. ${formatBs(deferredPaidBs)})`}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Saldo Restante */}
                  <div
                    className={`flex items-center justify-between text-xs pt-1.5 border-t ${
                      paymentType === 'APARTADO' ? 'border-indigo-200/80' : 'border-amber-200/80'
                    }`}
                  >
                    <span
                      className={`font-medium ${
                        paymentType === 'APARTADO' ? 'text-indigo-800' : 'text-amber-800'
                      }`}
                    >
                      {paymentType === 'APARTADO' ? 'Saldo restante para retirar:' : 'Saldo por cobrar:'}
                    </span>
                    <div className="text-right font-mono font-bold">
                      <span className={paymentType === 'APARTADO' ? 'text-indigo-950' : 'text-amber-950'}>
                        {formatUSD(Math.max(0, totalUSD - deferredPaidUSD))}
                      </span>
                      <span
                        className={`text-[10px] ml-1 ${
                          paymentType === 'APARTADO' ? 'text-indigo-800' : 'text-amber-800'
                        }`}
                      >
                        ({formatBs(Math.max(0, totalUSD - deferredPaidUSD) * rate)})
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {!isOpenAccountMode && (paymentType === 'MIXTO' ? (
                <div className="text-xs">
                  <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                    Descuento ($ USD):
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={discountUSD || ''}
                    onChange={(e) => setDiscountUSD(Number(e.target.value))}
                    placeholder="0.00"
                    className="w-full p-2 border border-slate-200 rounded-lg text-xs bg-slate-50 font-mono"
                  />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                        {paymentType === 'APARTADO'
                          ? 'Método del Abono / Reserva:'
                          : paymentType === 'CREDITO'
                          ? 'Método del Abono/Liquidación:'
                          : paymentType === 'MERCADOLIBRE'
                          ? 'Canal de Cobro MercadoLibre:'
                          : 'Método de Pago:'}
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => {
                          const nextMethod = e.target.value as PaymentMethod;
                          setPaymentMethod(nextMethod);
                          if (paymentType === 'APARTADO' || paymentType === 'CREDITO') {
                            setCreditPaidCurrencyMode(isBsPaymentMethod(nextMethod) ? 'BS' : 'USD');
                          }
                        }}
                        className="w-full p-2 border border-slate-200 rounded-lg text-xs bg-slate-50 font-medium"
                      >
                        <option value="Pago Móvil">Pago Móvil (Bs.)</option>
                        <option value="Efectivo Bs">Efectivo en Bolívares (Bs.)</option>
                        <option value="Dólares Efectivo (USD)">Dólares Efectivo ($ USD)</option>
                        <option value="Transferencia Bancaria Bs">Transferencia Bs</option>
                        <option value="Punto de Venta (Bs)">Punto de Venta (Bs.)</option>
                        <option value="Binance Pay (USDT)">Binance Pay (USDT)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-1">Descuento ($ USD):</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={discountUSD || ''}
                        onChange={(e) => setDiscountUSD(Number(e.target.value))}
                        placeholder="0.00"
                        className="w-full p-2 border border-slate-200 rounded-lg text-xs bg-slate-50 font-mono"
                      />
                    </div>
                  </div>

                  {/* Cuenta destino del cobro + registro automático en Tesorería */}
                  {paymentMethod === 'Pago Móvil' ? (
                    <div className="p-2.5 rounded-xl bg-blue-50/80 border border-blue-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-blue-950 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          ¿A qué cuenta cae el Pago Móvil?
                        </span>
                        <span className="text-[10px] font-semibold text-blue-700">
                          Ingreso a Tesorería
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setPagoMovilAccount('BANESCO_PERSONAL')}
                          className={`px-2.5 py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                            pagoMovilAccount === 'BANESCO_PERSONAL'
                              ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                              : 'bg-white border-blue-200 text-slate-700 hover:bg-blue-100/60'
                          }`}
                        >
                          Banesco Personal
                        </button>
                        <button
                          type="button"
                          onClick={() => setPagoMovilAccount('PROVINCIAL')}
                          className={`px-2.5 py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                            pagoMovilAccount === 'PROVINCIAL'
                              ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                              : 'bg-white border-blue-200 text-slate-700 hover:bg-blue-100/60'
                          }`}
                        >
                          Provincial
                        </button>
                        <button
                          type="button"
                          onClick={() => setPagoMovilAccount('BANESCO_SMCC')}
                          className={`px-2.5 py-2 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                            pagoMovilAccount === 'BANESCO_SMCC'
                              ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                              : 'bg-white border-blue-200 text-slate-700 hover:bg-blue-100/60'
                          }`}
                        >
                          SMCC Banesco (4333)
                        </button>
                      </div>
                      <p className="text-[10px] text-blue-800 leading-snug">
                        Se registrará automáticamente como ingreso en{' '}
                        <strong>
                          {pagoMovilAccount === 'PROVINCIAL'
                            ? 'Provincial (Bs)'
                            : pagoMovilAccount === 'BANESCO_SMCC'
                              ? 'SMCC Banesco (4333)'
                              : 'Banesco Personal (Bs)'}
                        </strong>{' '}
                        y se sumará a la Liquidez Disponible.
                      </p>
                    </div>
                  ) : paymentMethod === 'Punto de Venta (Bs)' ? (
                    <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-[11px] text-amber-950">
                      <Building2 className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>
                        Destino <strong>SMCC Banesco (4333)</strong> · No se registra hoy en Tesorería; caerá automáticamente al día siguiente después de las <strong>7:00 a. m.</strong>
                      </span>
                    </div>
                  ) : (
                    <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-2 text-[10px] text-slate-600">
                      <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>
                        Ingreso automático en Tesorería:{' '}
                        <strong className="text-slate-800">
                          {paymentMethod === 'Efectivo Bs'
                            ? 'Caja Efectivo Bs'
                            : paymentMethod === 'Dólares Efectivo (USD)'
                              ? 'Caja Efectivo USD ($)'
                              : paymentMethod === 'Binance Pay (USDT)'
                                ? 'Billetera USDT (Binance)'
                                : 'Banesco SMCC (Bs)'}
                        </strong>
                      </span>
                    </div>
                  )}
                </>
              ))}

              {/* Tapicería de Asientos / Solo Forro + Corte y Costura (aparece cuando hay un forro en el carrito POS) */}
              {!isOpenAccountMode &&
                posCart.some((item) => isSeatCoverSaleItem(item.product)) && (() => {
                  const coverCartItems = posCart.filter((item) =>
                    isSeatCoverSaleItem(item.product)
                  );
                  const coverPrice = coverCartItems.reduce(
                    (sum, item) => sum + getItemEffectivePrice(item) * item.quantity,
                    0
                  );
                  const suggestedMatCost = coverCartItems.reduce(
                    (sum, item) =>
                      sum +
                      getVariantEffectiveCostPrice(
                        item.product,
                        getVariantById(item.product, item.variantId)
                      ) *
                        item.quantity,
                    0
                  );
                  const isMlSale = paymentType === 'MERCADOLIBRE';
                  const defaultCoverModel = coverCartItems
                    .map((item) =>
                      item.variantLabel
                        ? `${item.product.name} (${item.variantLabel})`
                        : item.product.name
                    )
                    .join(', ');
                  const autoDelivery: SeatCoverDeliveryMode = isMlSale
                    ? mlDeliveryType === 'RETIRO_TIENDA'
                      ? 'RETIRO_TIENDA'
                      : 'ENVIO'
                    : hasShipping
                    ? 'ENVIO'
                    : 'RETIRO_TIENDA';
                  const effectiveDelivery: SeatCoverDeliveryMode =
                    posCoverDeliveryMode === 'AUTO' ? autoDelivery : posCoverDeliveryMode;
                  const showDetailsForm = isMlSale || sendCoverToUpholstery;

                  return (
                    <div className="space-y-2.5">
                      <div
                        className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
                          isMlSale
                            ? 'bg-purple-50/90 border-purple-300'
                            : sendCoverToUpholstery
                            ? 'bg-purple-50/70 border-purple-300'
                            : 'bg-slate-50 border-slate-200 hover:border-purple-200'
                        }`}
                      >
                        {isMlSale ? (
                          <div className="flex items-start gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-purple-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                              <Scissors className="w-3.5 h-3.5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-extrabold text-purple-950 leading-snug">
                                Envío automático a Tapicería de Asientos · Fabricar Solo Forro
                              </p>
                              <p className="text-[11px] text-purple-800/90 leading-snug mt-0.5">
                                Al ser venta por MercadoLibre, al registrar la factura se creará automáticamente la orden de <strong>Solo Forro</strong> ({effectiveDelivery === 'ENVIO' ? `Envío · ${mlShippingCourier}` : 'Retiro en Tienda'}).
                              </p>
                            </div>
                          </div>
                        ) : (
                          <label className="flex items-start gap-2.5 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={sendCoverToUpholstery}
                              onChange={(e) => setSendCoverToUpholstery(e.target.checked)}
                              className="mt-0.5 w-4 h-4 rounded border-purple-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                            />
                            <div className="min-w-0 flex-1">
                              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <Scissors className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                                <span>Enviar a Tapicería de Asientos (Fabricar Solo Forro)</span>
                              </span>
                              <span className="block text-[11px] text-slate-600 leading-snug mt-0.5">
                                Crea una orden en Solo Forro vinculada a esta factura sin duplicar la venta, el stock ni la caja.
                              </span>
                            </div>
                          </label>
                        )}

                        {showDetailsForm && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5 border-t border-purple-200/70">
                            <div className="sm:col-span-2">
                              <label className="block text-[10px] font-bold uppercase tracking-wide text-purple-900 mb-0.5">
                                Modelo / Descripción del Forro
                              </label>
                              <input
                                type="text"
                                value={posCoverModel}
                                onChange={(e) => setPosCoverModel(e.target.value)}
                                placeholder={defaultCoverModel || 'Ej. Bera SBR 150'}
                                className="w-full px-2.5 py-1.5 text-xs bg-white border border-purple-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold uppercase tracking-wide text-purple-900 mb-0.5">
                                Color / Material (opcional)
                              </label>
                              <input
                                type="text"
                                value={posCoverColorMaterial}
                                onChange={(e) => setPosCoverColorMaterial(e.target.value)}
                                placeholder="Ej. Negro costura roja"
                                className="w-full px-2.5 py-1.5 text-xs bg-white border border-purple-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold uppercase tracking-wide text-purple-900 mb-0.5">
                                Entrega en Tapicería
                              </label>
                              <div className="grid grid-cols-2 gap-1">
                                <button
                                  type="button"
                                  onClick={() => setPosCoverDeliveryMode('RETIRO_TIENDA')}
                                  className={`px-2 py-1.5 text-[11px] font-semibold rounded-lg border inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                                    effectiveDelivery === 'RETIRO_TIENDA'
                                      ? 'bg-amber-100 border-amber-400 text-amber-950'
                                      : 'bg-white border-purple-200 text-slate-600 hover:bg-purple-50'
                                  }`}
                                >
                                  <Store className="w-3 h-3 shrink-0" />
                                  <span>Retiro</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPosCoverDeliveryMode('ENVIO')}
                                  className={`px-2 py-1.5 text-[11px] font-semibold rounded-lg border inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                                    effectiveDelivery === 'ENVIO'
                                      ? 'bg-sky-100 border-sky-400 text-sky-950'
                                      : 'bg-white border-purple-200 text-slate-600 hover:bg-purple-50'
                                  }`}
                                >
                                  <Truck className="w-3 h-3 shrink-0" />
                                  <span>Envío</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <SeatCoverLaborSection
                        compact
                        value={posCoverLabor}
                        onChange={setPosCoverLabor}
                        technicians={technicians}
                        bcvRate={rate}
                        coverSalePriceUSD={coverPrice}
                        suggestedMaterialCostUSD={suggestedMatCost}
                      />
                    </div>
                  );
                })()}

              <div>
                <input
                  type="text"
                  value={saleNotes}
                  onChange={(e) => setSaleNotes(e.target.value)}
                  placeholder="Observaciones de venta (ej. garantía, moto del cliente)..."
                  className="w-full p-2 text-xs border border-slate-200 rounded-lg bg-slate-50"
                />
              </div>

              {/* Fecha real de la compra y Tasa BCV correspondiente */}
              {!isOpenAccountMode && (
                <div
                  className={`p-3 rounded-xl border space-y-2 transition-colors ${
                    isHistoricalSaleDate
                      ? 'bg-amber-50/90 border-amber-300'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Fecha real de la venta y tasa BCV</span>
                    </span>
                    {isHistoricalSaleDate && (
                      <button
                        type="button"
                        onClick={() => handleChangeSaleDate(todayVeYmd)}
                        className="text-[10px] font-bold text-amber-800 hover:text-amber-950 bg-amber-100 hover:bg-amber-200 px-2 py-0.5 rounded-md cursor-pointer"
                      >
                        Volver a hoy
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                        Fecha de compra
                      </label>
                      <input
                        type="date"
                        value={saleDate}
                        max={todayVeYmd}
                        onChange={(e) => handleChangeSaleDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="block text-[10px] font-semibold text-slate-500">
                          Tasa BCV (Bs./$)
                        </label>
                        {saleRateMeta.isManual && (
                          <button
                            type="button"
                            onClick={handleResetSaleRateToAuto}
                            className="text-[9px] font-bold text-sky-700 hover:underline cursor-pointer"
                          >
                            Auto
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={saleRateInput}
                          onChange={(e) => handleManualSaleRateChange(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900 focus:outline-hidden focus:border-amber-500 pr-7"
                        />
                        {isLoadingSaleRate && (
                          <Loader2 className="w-3.5 h-3.5 text-amber-600 animate-spin absolute right-2 top-1/2 -translate-y-1/2" />
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                    <span className={saleRateMeta.error ? 'text-rose-700 font-semibold' : 'text-slate-600'}>
                      {isLoadingSaleRate
                        ? `Consultando tasa BCV del ${formatYmdToVeDisplay(saleDate)}...`
                        : saleRateMeta.error
                          ? saleRateMeta.error
                          : saleRateMeta.isManual
                            ? 'Tasa ajustada manualmente'
                            : saleRateMeta.isExactDate
                              ? `${saleRateMeta.source} (${formatYmdToVeDisplay(saleRateMeta.effectiveDate)})`
                              : `Sin tasa exacta el ${formatYmdToVeDisplay(saleDate)} · usando día hábil previo ${formatYmdToVeDisplay(saleRateMeta.effectiveDate)}`}
                    </span>
                    {isHistoricalSaleDate && (
                      <span className="font-bold text-amber-800">
                        Fecha anterior ({formatYmdToVeDisplay(saleDate)})
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Total Calculation (Dual USD and Bs) */}
              <div className="bg-slate-950 text-white p-4 rounded-xl space-y-2">
                <div className="flex justify-between items-center text-xs pb-1 border-b border-slate-800/80">
                  <span className="text-slate-400">Condición:</span>
                  <span
                    className={`font-bold px-2 py-0.5 rounded text-[11px] ${
                      isOpenAccountMode
                        ? 'bg-violet-500/25 text-violet-200 border border-violet-400/50'
                        : paymentType === 'APARTADO'
                        ? 'bg-indigo-400/20 text-indigo-300 border border-indigo-400/40'
                        : paymentType === 'CREDITO'
                        ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
                        : paymentType === 'MERCADOLIBRE'
                        ? 'bg-yellow-400/20 text-yellow-300 border border-yellow-400/40'
                        : paymentType === 'MIXTO'
                        ? 'bg-teal-400/20 text-teal-300 border border-teal-400/40'
                        : 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/30'
                    }`}
                  >
                    {isOpenAccountMode
                      ? openAccountSubMode === 'SUMAR' && targetOpenAccount
                        ? `SUMAR A CUENTA ${targetOpenAccount.accountNumber}`
                        : 'CUENTA ABIERTA DEL DÍA'
                      : paymentType === 'APARTADO'
                      ? `SISTEMA DE APARTADO (${creditDays} DÍAS)`
                      : paymentType === 'CREDITO'
                      ? `A CRÉDITO (${creditDays} DÍAS)`
                      : paymentType === 'MERCADOLIBRE'
                      ? 'MERCADOLIBRE'
                      : paymentType === 'MIXTO'
                      ? hasMixtoCreditSplit
                        ? `PAGO MIXTO (CONTADO + CRÉDITO ${creditDays}D)`
                        : 'PAGO MIXTO'
                      : 'DE CONTADO'}
                  </span>
                </div>

                <div className="flex justify-between text-xs text-slate-400">
                  <span>{paymentType === 'MERCADOLIBRE' ? 'Subtotal (Precio Registrado):' : 'Subtotal en Dólares:'}</span>
                  <span className="font-mono">{formatUSD(subtotalUSD)}</span>
                </div>
                {discountUSD > 0 && (
                  <div className="flex justify-between text-xs text-emerald-400">
                    <span>Descuento:</span>
                    <span className="font-mono">-{formatUSD(discountUSD)}</span>
                  </div>
                )}
                {!isOpenAccountMode && paymentType === 'MERCADOLIBRE' && computedMlCommissionUSD > 0 && (
                  <div className="flex justify-between text-xs text-yellow-300 font-semibold">
                    <span>+ Recargo MercadoLibre (Adicional):</span>
                    <span className="font-mono">+{formatUSD(computedMlCommissionUSD)}</span>
                  </div>
                )}
                {!isOpenAccountMode && hasShipping && shippingCostUSD > 0 && (
                  <div className="flex justify-between items-baseline text-xs text-sky-300 font-semibold">
                    <span>
                      + Gastos de Envío ({shippingAgency} · {shippingState}):
                    </span>
                    <div className="text-right font-mono">
                      <span>+{formatUSD(shippingCostUSD)}</span>
                      <span className="text-[10px] text-sky-200/80 block font-normal">
                        {formatBs(shippingCostBs)}
                      </span>
                    </div>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-2 border-t border-slate-800">
                  <span className="text-xs sm:text-sm font-bold text-amber-300 uppercase">
                    {isOpenAccountMode
                      ? openAccountSubMode === 'SUMAR'
                        ? 'A SUMAR AHORA ($):'
                        : 'CARGO INICIAL ($):'
                      : 'TOTAL ($ USD):'}
                  </span>
                  <span className="text-2xl sm:text-3xl font-mono text-amber-400 font-extrabold tabular-nums leading-none">
                    {formatUSD(isOpenAccountMode ? subtotalUSD : totalUSD)}
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-800/80 flex justify-between items-baseline">
                  <div>
                    <span className="text-xs sm:text-sm font-bold text-emerald-300 uppercase block">
                      {isOpenAccountMode ? 'EQUIV. EN Bs.:' : 'TOTAL (Bs.):'}
                    </span>
                    <span className="text-[11px] text-slate-400">Tasa BCV: Bs. {rate.toFixed(2)}</span>
                  </div>
                  <span className="text-xl sm:text-2xl font-mono text-emerald-300 font-extrabold tabular-nums leading-none">
                    {formatBs(isOpenAccountMode ? subtotalBs : totalBs)}
                  </span>
                </div>

                {isOpenAccountMode && openAccountSubMode === 'SUMAR' && targetOpenAccount && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-1 text-xs">
                    <div className="flex justify-between text-violet-300">
                      <span>Acumulado anterior ({targetOpenAccount.accountNumber}):</span>
                      <span className="font-mono font-bold">{formatUSD(targetOpenAccount.subtotal)}</span>
                    </div>
                    <div className="flex justify-between items-baseline text-amber-300 font-bold">
                      <span>Nuevo Acumulado Total del Día:</span>
                      <div className="text-right font-mono">
                        <span>{formatUSD(targetOpenAccount.subtotal + subtotalUSD)}</span>
                        <span className="text-[10px] text-emerald-300 block font-normal">
                          {formatBs((targetOpenAccount.subtotal + subtotalUSD) * rate)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {!isOpenAccountMode && (paymentType === 'CREDITO' || paymentType === 'APARTADO') && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-1 text-xs">
                    {deferredPaidUSD > 0 && (
                      <div className="flex justify-between items-baseline text-emerald-300">
                        <span>
                          {paymentType === 'APARTADO' ? 'Abono Inicial / Reserva:' : 'Abono Inicial:'}
                        </span>
                        <div className="text-right font-mono font-bold">
                          {creditPaidCurrencyMode === 'BS' ? (
                            <>
                              <span>{formatBs(deferredPaidBs)}</span>
                              <span className="text-[10px] text-emerald-200/80 block font-normal">
                                Equiv. {formatUSD(deferredPaidUSD)} (BCV)
                              </span>
                            </>
                          ) : (
                            <>
                              <span>{formatUSD(deferredPaidUSD)}</span>
                              <span className="text-[10px] text-emerald-200/80 block font-normal">
                                Equiv. {formatBs(deferredPaidBs)} (BCV)
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                    <div
                      className={`flex justify-between items-baseline ${
                        paymentType === 'APARTADO' ? 'text-indigo-300' : 'text-amber-300'
                      }`}
                    >
                      <span>
                        {paymentType === 'APARTADO' ? 'Saldo Restante para Retirar:' : 'Saldo Restante por Cobrar:'}
                      </span>
                      <div className="text-right font-mono font-bold">
                        <span>{formatUSD(Math.max(0, totalUSD - deferredPaidUSD))}</span>
                        <span className="text-[10px] opacity-80 block font-normal">
                          {formatBs(Math.max(0, totalUSD - deferredPaidUSD) * rate)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {!isOpenAccountMode && paymentType === 'MERCADOLIBRE' && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-1 text-xs">
                    <div className="flex justify-between items-baseline text-emerald-300 font-medium">
                      <span>Tu ingreso neto (Precio registrado):</span>
                      <span className="font-mono font-bold">
                        {formatUSD(baseTotalUSD)}
                      </span>
                    </div>
                    <div className="flex justify-between items-baseline text-yellow-300">
                      <span>Deuda a liquidar con MercadoLibre:</span>
                      <span className="font-mono font-bold">
                        {formatUSD(computedMlCommissionUSD)}
                      </span>
                    </div>
                  </div>
                )}
                {!isOpenAccountMode && paymentType === 'MIXTO' && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-teal-300 font-bold">Resumen de Pago Mixto:</span>
                      <span className="text-[10px] font-mono text-slate-400">
                        BCV: {formatBs(rate)}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {mixtoSplits.map((sp, i) => {
                        const amtUSD = parseFloat(sp.amountUSD) || 0;
                        const parsedBs = parseFloat(sp.amountBs);
                        const amtBs = !Number.isNaN(parsedBs) && parsedBs > 0 ? parsedBs : amtUSD * rate;
                        const isCreditLeg = sp.splitType === 'CREDITO';
                        const isBsLeg = sp.currencyMode
                          ? sp.currencyMode === 'BS'
                          : isBsPaymentMethod(sp.paymentMethod);

                        return (
                          <div
                            key={sp.id || i}
                            className="flex items-start justify-between gap-2 text-slate-200 bg-slate-800/60 px-2 py-1.5 rounded-lg border border-slate-700/60"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1 flex-wrap">
                                <span
                                  className={`px-1 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                                    isCreditLeg
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                  }`}
                                >
                                  {isCreditLeg ? 'CRÉDITO' : 'CONTADO'}
                                </span>
                                <span
                                  className={`px-1 py-0.5 rounded text-[9px] font-extrabold ${
                                    isBsLeg
                                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                                      : 'bg-teal-500/20 text-teal-200 border border-teal-500/40'
                                  }`}
                                >
                                  {isBsLeg ? 'Bs.' : '$ Divisas'}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-300 truncate">
                                {i + 1}.{' '}
                                {isCreditLeg ? (
                                  <span className="text-amber-200 font-semibold">Cuenta por Cobrar</span>
                                ) : (
                                  <>
                                    {sp.paymentMethod}
                                    {sp.paymentMethod === 'Pago Móvil'
                                      ? ` (${
                                          sp.pagoMovilAccount === 'PROVINCIAL'
                                            ? 'Provincial'
                                            : sp.pagoMovilAccount === 'BANESCO_SMCC'
                                              ? 'SMCC Banesco 4333'
                                              : 'Banesco Personal'
                                        })`
                                      : ''}
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div
                                className={`font-mono font-bold text-[11px] ${
                                  isCreditLeg
                                    ? 'text-amber-300'
                                    : isBsLeg
                                      ? 'text-sky-300'
                                      : 'text-emerald-300'
                                }`}
                              >
                                {isBsLeg ? formatBs(amtBs) : formatUSD(amtUSD)}
                              </div>
                              <div className="font-mono text-[9px] text-slate-400">
                                {isBsLeg
                                  ? `≈ ${formatUSD(amtUSD)} BCV`
                                  : `≈ ${formatBs(amtBs)} BCV`}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-1.5 mt-1 border-t border-slate-800 space-y-1 text-[10px]">
                      <div className="flex justify-between text-emerald-300 font-semibold">
                        <span>Cobrado hoy (Contado):</span>
                        <span className="font-mono font-bold">
                          {formatUSD(mixtoCashTotalUSD)} ({formatBs(mixtoCashTotalUSD * rate)})
                        </span>
                      </div>
                      {mixtoCashBsUSD > 0 && (
                        <div className="flex justify-between text-sky-300 pl-2">
                          <span>• En Bolívares:</span>
                          <span className="font-mono">
                            {formatBs(mixtoCashBsTotalBs)} (≈ {formatUSD(mixtoCashBsUSD)})
                          </span>
                        </div>
                      )}
                      {mixtoCashDivisasUSD > 0 && (
                        <div className="flex justify-between text-teal-200 pl-2">
                          <span>• En Divisas:</span>
                          <span className="font-mono">
                            {formatUSD(mixtoCashDivisasUSD)} (≈ {formatBs(mixtoCashDivisasUSD * rate)})
                          </span>
                        </div>
                      )}
                      {hasMixtoCreditSplit && (
                        <div className="flex justify-between text-amber-300 font-semibold pt-0.5">
                          <span>Saldo a Crédito ({creditDays}D):</span>
                          <span className="font-mono font-bold">
                            {formatUSD(mixtoCreditTotalUSD)} ({formatBs(mixtoCreditTotalUSD * rate)})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {posFormError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-start gap-2 text-xs">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span className="font-semibold">{posFormError}</span>
                </div>
              )}

              {/* Finalize Button */}
              {isOpenAccountMode ? (
                <button
                  type="button"
                  onClick={handleSubmitOpenAccount}
                  disabled={
                    openAccountSubMode === 'SUMAR'
                      ? posCart.length === 0 || !targetOpenAccount
                      : false
                  }
                  className="w-full py-3 bg-violet-600 hover:bg-violet-700 text-white font-extrabold text-xs sm:text-sm rounded-xl shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <ClipboardList className="w-4 h-4 shrink-0" />
                  <span>
                    {openAccountSubMode === 'SUMAR' && targetOpenAccount
                      ? `Sumar ${posCart.length > 0 ? `${formatUSD(subtotalUSD)} ` : ''}a Cuenta de ${targetOpenAccount.customerName}`
                      : posCart.length > 0
                      ? `Abrir Cuenta del Día (${formatUSD(subtotalUSD)})`
                      : 'Abrir Cuenta del Día (Sin repuestos iniciales)'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinalizeSale}
                  disabled={posCart.length === 0 || isSubmittingSale}
                  className={`w-full py-3 text-white font-bold text-xs rounded-xl shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${
                    paymentType === 'APARTADO'
                      ? 'bg-indigo-600 hover:bg-indigo-700'
                      : paymentType === 'CREDITO'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : paymentType === 'MERCADOLIBRE'
                      ? 'bg-yellow-600 hover:bg-yellow-700 text-slate-950 font-extrabold'
                      : paymentType === 'MIXTO'
                      ? 'bg-teal-600 hover:bg-teal-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {customerPhone && customerPhone !== 'N/A' && customerPhone.replace(/\D/g, '').length >= 7 ? (
                    <MessageSquare className="w-4 h-4" />
                  ) : (
                    <Printer className="w-4 h-4" />
                  )}
                  <span>
                    {isSubmittingSale
                      ? 'Registrando Venta...'
                      : paymentType === 'APARTADO'
                      ? 'Registrar Apartado y Emitir Comprobante'
                      : paymentType === 'CREDITO'
                      ? 'Registrar Venta a Crédito y Emitir Factura'
                      : paymentType === 'MERCADOLIBRE'
                      ? 'Registrar Venta MercadoLibre y Factura'
                      : paymentType === 'MIXTO'
                      ? hasMixtoCreditSplit
                        ? 'Registrar Pago Mixto (Contado + Crédito)'
                        : 'Cobrar Pago Mixto y Emitir Factura'
                      : customerPhone && customerPhone !== 'N/A' && customerPhone.replace(/\D/g, '').length >= 7
                      ? 'Cobrar y Enviar Factura ($ y Bs) al WhatsApp'
                      : 'Cobrar y Emitir Factura ($ y Bs)'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Toast Notification */}
      {posToast && (
        <div
          role={posToast.type === 'error' ? 'alert' : 'status'}
          className={`fixed top-5 right-5 z-[120] max-w-md px-4 py-3 rounded-xl shadow-2xl border flex items-center gap-2.5 text-xs animate-in fade-in slide-in-from-top-2 ${
            posToast.type === 'error'
              ? 'bg-rose-950 text-white border-rose-500'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          {posToast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span className="font-semibold">{posToast.message}</span>
        </div>
      )}

      {/* Modal: Registrar Repuesto No Registrado en el Momento de la Venta */}
      {showQuickRegisterModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-amber-600 to-amber-700 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
                  <PackagePlus className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Registrar Repuesto Nuevo</h3>
                  <p className="text-[11px] text-amber-100">
                    Agrégalo a la venta actual y guárdalo en inventario
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleAttemptCloseQuickModal}
                className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveQuickProduct} className="p-5 space-y-4">
              {pendingQuickDraft && (
                <div className="p-3 bg-amber-50 border border-amber-300 text-slate-900 rounded-xl text-[11px] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Tienes un borrador sin terminar
                    {pendingQuickDraft.quickName ? ` ("${pendingQuickDraft.quickName}")` : ''}
                    {pendingQuickDraft.savedAt ? ` · ${formatDraftSavedAt(pendingQuickDraft.savedAt)}` : ''}.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        quickDraftSkipNextRef.current = true;
                        setQuickName(pendingQuickDraft.quickName || '');
                        setQuickCategory(pendingQuickDraft.quickCategory || productCategories[0] || 'Accesorios');
                        setQuickCategories(
                          Array.isArray(pendingQuickDraft.quickCategories) && pendingQuickDraft.quickCategories.length > 0
                            ? pendingQuickDraft.quickCategories
                            : [pendingQuickDraft.quickCategory || productCategories[0] || 'Accesorios']
                        );
                        setQuickPriceUSD(pendingQuickDraft.quickPriceUSD ?? '');
                        setQuickCostUSD(pendingQuickDraft.quickCostUSD ?? '');
                        setQuickQuantityToSell(pendingQuickDraft.quickQuantityToSell || 1);
                        setQuickStock(pendingQuickDraft.quickStock ?? 1);
                        setQuickBrand(pendingQuickDraft.quickBrand || '');
                        setQuickCompatibility(pendingQuickDraft.quickCompatibility || '');
                        setQuickLocation(pendingQuickDraft.quickLocation || '');
                        setQuickSku(pendingQuickDraft.quickSku || '');
                        setQuickBarcode(pendingQuickDraft.quickBarcode || '');
                        setQuickSaveToCatalog(pendingQuickDraft.quickSaveToCatalog !== false);
                        setQuickDraftSavedAt(pendingQuickDraft.savedAt || '');
                        quickDraftOwnedRef.current = true;
                        setPendingQuickDraft(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 text-white hover:bg-slate-800 font-bold cursor-pointer"
                    >
                      Restaurar borrador
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        removeDraftKey(posQuickDraftKey);
                        setPendingQuickDraft(null);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
                    >
                      Descartar
                    </button>
                  </div>
                </div>
              )}
              {!pendingQuickDraft && quickDraftSavedAt && (
                <div className="px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg text-[11px] font-semibold">
                  Borrador autoguardado localmente ({formatDraftSavedAt(quickDraftSavedAt)}) · Sin publicar.
                </div>
              )}
              {quickFormError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-start gap-2 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                  <span className="font-medium">{quickFormError}</span>
                </div>
              )}
              {/* Product Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre del Repuesto *
                </label>
                <input
                  type="text"
                  required
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  placeholder="Ej. Pastillas de Freno Traseras Bera SBR 150"
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500 font-medium"
                  autoFocus
                />
              </div>

              {/* Category & Brand */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Categoría *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingQuickCategory((prev) => !prev);
                        setNewQuickCategoryName('');
                      }}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-800 inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      {isAddingQuickCategory ? (
                        <>
                          <X className="w-3 h-3" />
                          <span>Cancelar</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          <span>Nueva</span>
                        </>
                      )}
                    </button>
                  </div>
                  {isAddingQuickCategory ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        autoFocus
                        value={newQuickCategoryName}
                        onChange={(e) => setNewQuickCategoryName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCreateQuickCategory();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setIsAddingQuickCategory(false);
                            setNewQuickCategoryName('');
                          }
                        }}
                        placeholder="Ej. Cascos, Filtros..."
                        className="w-full text-xs p-2.5 rounded-lg border border-amber-400 bg-amber-50/50 focus:bg-white focus:outline-hidden font-medium"
                      />
                      <button
                        type="button"
                        onClick={handleCreateQuickCategory}
                        disabled={!newQuickCategoryName.trim()}
                        className="px-2.5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold rounded-lg text-xs shrink-0 cursor-pointer"
                      >
                        Agregar
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 p-2 rounded-lg border border-slate-200 bg-slate-50 max-h-28 overflow-y-auto">
                      {productCategories.map((cat) => {
                        const isChecked = quickCategories.some(
                          (c) => c.trim().toLowerCase() === cat.trim().toLowerCase()
                        );
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => handleToggleQuickCategory(cat)}
                            className={`px-2 py-1 rounded-md border text-[11px] transition-colors cursor-pointer ${
                              isChecked
                                ? 'bg-indigo-600 border-indigo-700 text-white font-bold'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                            }`}
                          >
                            {isChecked ? `✓ ${cat}` : `+ ${cat}`}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Marca (Opcional)
                  </label>
                  <input
                    type="text"
                    value={quickBrand}
                    onChange={(e) => setQuickBrand(e.target.value)}
                    placeholder="Ej. Bera, Empire, Genérico"
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              {/* Pricing ($ USD & Live BCV) */}
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-amber-950 mb-1">
                      Precio de Venta ($ USD) *
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">$</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required
                        value={quickPriceUSD}
                        onChange={(e) => setQuickPriceUSD(e.target.value === '' ? '' : Number(e.target.value))}
                        placeholder="0.00"
                        className="w-full pl-7 pr-3 py-2 text-xs rounded-lg border border-amber-300 bg-white font-mono font-bold text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Precio de Costo ($ USD)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">$</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={quickCostUSD}
                        onChange={(e) => setQuickCostUSD(e.target.value === '' ? '' : Number(e.target.value))}
                        placeholder="0.00"
                        className="w-full pl-7 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-mono text-slate-700"
                      />
                    </div>
                  </div>
                </div>

                {/* Live BCV preview */}
                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-amber-200 text-amber-900">
                  <span className="flex items-center gap-1 font-medium">
                    <TrendingUp className="w-3.5 h-3.5 text-amber-700" />
                    <span>Equivalente Tasa Oficial BCV ({rate.toFixed(2)}):</span>
                  </span>
                  <span className="font-mono font-bold text-emerald-800">
                    {quickPriceUSD !== '' ? formatBs(Number(quickPriceUSD) * rate) : 'Bs. 0,00'}
                  </span>
                </div>
              </div>

              {/* Quantity to Sell & Initial Stock */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cantidad a Vender Ahora *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={quickQuantityToSell}
                    onChange={(e) => {
                      const val = Math.max(1, Number(e.target.value) || 1);
                      setQuickQuantityToSell(val);
                      if (quickStock === '' || Number(quickStock) < val) {
                        setQuickStock(val);
                      }
                    }}
                    className="w-full p-2.5 text-xs rounded-lg border border-slate-300 bg-slate-50 font-mono font-bold"
                  />
                  <span className="text-[10px] text-slate-400 block mt-0.5">Se agregará al ticket actual</span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Stock Total Disponible *
                  </label>
                  <input
                    type="number"
                    min={quickQuantityToSell}
                    required
                    value={quickStock}
                    onChange={(e) => setQuickStock(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="1"
                    className="w-full p-2.5 text-xs rounded-lg border border-slate-300 bg-slate-50 font-mono"
                  />
                  <span className="text-[10px] text-slate-400 block mt-0.5">
                    Quedarán {Math.max(0, Number(quickStock || quickQuantityToSell) - quickQuantityToSell)} tras la venta
                  </span>
                </div>
              </div>

              {/* Compatibility & SKU */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Compatibilidad (Motos)
                  </label>
                  <input
                    type="text"
                    value={quickCompatibility}
                    onChange={(e) => setQuickCompatibility(e.target.value)}
                    placeholder="Ej. Bera SBR, Horse 150, Universal"
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Código SKU / Referencia
                  </label>
                  <input
                    type="text"
                    value={quickSku}
                    onChange={(e) => {
                      setQuickSku(e.target.value);
                      if (quickFormError) setQuickFormError(null);
                    }}
                    placeholder="Ej. REP-1024"
                    aria-invalid={Boolean(duplicateQuickSkuProduct)}
                    className={`w-full text-xs p-2.5 rounded-lg border font-mono ${
                      duplicateQuickSkuProduct
                        ? 'border-2 border-rose-500 bg-rose-50 text-rose-950 focus:outline-hidden focus:ring-2 focus:ring-rose-300'
                        : 'border-slate-300 bg-slate-50'
                    }`}
                  />
                  {duplicateQuickSkuProduct && (
                    <div
                      role="alert"
                      className="mt-1.5 p-2 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 text-[11px] font-semibold flex items-start gap-1.5 leading-snug"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600 mt-0.5" />
                      <span>
                        {formatDuplicateSkuMessage(quickSku, duplicateQuickSkuProduct)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Ubicación en Almacén */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-amber-600" />
                  <span>Ubicación en Almacén (Opcional)</span>
                </label>
                <input
                  type="text"
                  value={quickLocation}
                  onChange={(e) => setQuickLocation(e.target.value)}
                  placeholder="Ej. Estante A-3, Pasillo 2, Vitrina 1"
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-amber-500"
                />
              </div>

              {/* Save to Catalog Checkbox */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-2.5">
                <input
                  type="checkbox"
                  id="quickSaveToCatalog"
                  checked={quickSaveToCatalog}
                  onChange={(e) => setQuickSaveToCatalog(e.target.checked)}
                  className="mt-0.5 w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                />
                <label htmlFor="quickSaveToCatalog" className="text-xs text-slate-700 cursor-pointer select-none">
                  <span className="font-bold text-slate-900 block">
                    Guardar permanentemente en el catálogo de inventario
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Permitirá consultarlo, venderlo en futuras ocasiones y editarlo desde el módulo de Inventario.
                  </span>
                </label>
              </div>

              {/* Modal Actions */}
              <div className="pt-2 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleAttemptCloseQuickModal}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleManualSaveQuickDraft}
                  className="px-3.5 py-2 text-xs font-bold rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 inline-flex items-center gap-1.5 cursor-pointer"
                  title="Guarda el avance localmente sin agregarlo al inventario ni al ticket"
                >
                  <Save className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>Guardar borrador</span>
                </button>
                <button
                  type="submit"
                  disabled={Boolean(duplicateQuickSkuProduct)}
                  title={
                    duplicateQuickSkuProduct
                      ? 'No puedes guardar un repuesto con un código SKU repetido.'
                      : undefined
                  }
                  className={`px-5 py-2.5 font-bold text-xs rounded-lg shadow-sm flex items-center gap-1.5 ${
                    duplicateQuickSkuProduct
                      ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                      : 'bg-amber-600 hover:bg-amber-700 text-white cursor-pointer'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Registrar e Ingresar al Ticket</span>
                </button>
              </div>
            </form>
          </div>
          {showQuickCloseConfirm && (
            <div className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div
                role="dialog"
                aria-modal="true"
                className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden"
              >
                <div className="px-5 py-4 bg-slate-900 text-white flex items-center gap-2.5">
                  <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
                  <h4 className="font-bold text-sm">Tienes cambios sin guardar</h4>
                </div>
                <div className="p-5 space-y-3 text-xs text-slate-700 leading-relaxed">
                  <p>
                    El repuesto aún no se agregó al inventario ni al ticket. Tu avance se guardó localmente como <strong>borrador</strong>.
                  </p>
                  <div className="flex flex-col gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowQuickCloseConfirm(false)}
                      className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                    >
                      Seguir editando
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        flushQuickDraft(true, true);
                        showToast('✓ Borrador conservado localmente.');
                        setShowQuickCloseConfirm(false);
                        setShowQuickRegisterModal(false);
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 font-bold cursor-pointer"
                    >
                      Guardar borrador y cerrar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        removeDraftKey(posQuickDraftKey);
                        quickDraftOwnedRef.current = false;
                        setQuickDraftSavedAt('');
                        setShowQuickCloseConfirm(false);
                        setShowQuickRegisterModal(false);
                      }}
                      className="w-full py-2 px-4 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 font-semibold cursor-pointer"
                    >
                      Descartar borrador y cerrar
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Editar Datos del Repuesto (desde el Ticket o Catálogo de POS) */}
      {editingProduct && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
                  <Edit3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Editar Repuesto</h3>
                  <p className="text-[11px] text-slate-400">
                    {productHasVariants(editingProduct)
                      ? `${editingProduct.variants!.length} variantes · SKUs: ${getProductDisplaySkuSummary(editingProduct)}`
                      : `Modifica los datos del repuesto registrado (SKU: ${editingProduct.sku})`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveEditProduct} className="p-5 space-y-4">
              {editFormError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-start gap-2 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                  <span className="font-medium">{editFormError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre del Repuesto *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Categoría *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingEditCategory((prev) => !prev);
                        setNewEditCategoryName('');
                      }}
                      className="text-[11px] font-bold text-amber-700 hover:text-amber-800 inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      {isAddingEditCategory ? (
                        <>
                          <X className="w-3 h-3" />
                          <span>Cancelar</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          <span>Nueva</span>
                        </>
                      )}
                    </button>
                  </div>
                  {isAddingEditCategory ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        autoFocus
                        value={newEditCategoryName}
                        onChange={(e) => setNewEditCategoryName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCreateEditCategory();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setIsAddingEditCategory(false);
                            setNewEditCategoryName('');
                          }
                        }}
                        placeholder="Ej. Cascos, Filtros..."
                        className="w-full text-xs p-2.5 rounded-lg border border-amber-400 bg-amber-50/50 focus:bg-white focus:outline-hidden font-medium"
                      />
                      <button
                        type="button"
                        onClick={handleCreateEditCategory}
                        disabled={!newEditCategoryName.trim()}
                        className="px-2.5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold rounded-lg text-xs shrink-0 cursor-pointer"
                      >
                        Agregar
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 p-2 rounded-lg border border-slate-200 bg-slate-50 max-h-28 overflow-y-auto">
                      {productCategories.map((cat) => {
                        const isChecked = editCategories.some(
                          (c) => c.trim().toLowerCase() === cat.trim().toLowerCase()
                        );
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => handleToggleEditCategory(cat)}
                            className={`px-2 py-1 rounded-md border text-[11px] transition-colors cursor-pointer ${
                              isChecked
                                ? 'bg-indigo-600 border-indigo-700 text-white font-bold'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                            }`}
                          >
                            {isChecked ? `✓ ${cat}` : `+ ${cat}`}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Marca
                  </label>
                  <input
                    type="text"
                    value={editBrand}
                    onChange={(e) => setEditBrand(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              {/* Pricing */}
              {productHasVariants(editingProduct) ? (
                (() => {
                  const eRange = getProductVariantPriceRange(editingProduct);
                  return (
                    <div className="p-3 bg-slate-100 border border-slate-200 rounded-xl space-y-2">
                      <div className="grid grid-cols-2 gap-3 opacity-75">
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">
                            Precio de Venta ($ USD)
                          </label>
                          <input
                            type="text"
                            disabled
                            readOnly
                            value={
                              eRange.hasSalePriceRange
                                ? `Desde ${formatUSD(eRange.minSaleUSD)} – ${formatUSD(eRange.maxSaleUSD)}`
                                : formatUSD(eRange.minSaleUSD)
                            }
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-slate-200/70 font-mono font-bold text-slate-600 cursor-not-allowed"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            Precio de Costo ($ USD)
                          </label>
                          <input
                            type="text"
                            disabled
                            readOnly
                            value={
                              eRange.hasCostPriceRange
                                ? `${formatUSD(eRange.minCostUSD)} – ${formatUSD(eRange.maxCostUSD)}`
                                : formatUSD(eRange.minCostUSD)
                            }
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-slate-200/70 font-mono text-slate-600 cursor-not-allowed"
                          />
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50/70 text-[11px] text-amber-950">
                        <strong>Artículo con variantes:</strong> El precio, costo, stock, SKUs y códigos de barra individuales ({getProductDisplaySkuSummary(editingProduct)}) se administran por variante desde el módulo de <strong>Inventario</strong>.
                      </div>
                    </div>
                  );
                })()
              ) : (
                <>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-900 mb-1">
                          Precio de Venta ($ USD) *
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">$</span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            required
                            value={editPriceUSD}
                            onChange={(e) => setEditPriceUSD(e.target.value === '' ? '' : Number(e.target.value))}
                            className="w-full pl-7 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-mono font-bold text-slate-900"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Precio de Costo ($ USD)
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">$</span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={editCostUSD}
                            onChange={(e) => setEditCostUSD(e.target.value === '' ? '' : Number(e.target.value))}
                            className="w-full pl-7 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-mono text-slate-700"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200 text-slate-600">
                      <span>Equivalente en Bolívares (Tasa BCV):</span>
                      <span className="font-mono font-bold text-emerald-700">
                        {editPriceUSD !== '' ? formatBs(Number(editPriceUSD) * rate) : 'Bs. 0,00'}
                      </span>
                    </div>
                  </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Stock en Inventario *
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={editStock}
                      onChange={(e) => setEditStock(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full p-2.5 text-xs rounded-lg border border-slate-300 bg-slate-50 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Código SKU
                    </label>
                    <input
                      type="text"
                      value={editSku}
                      onChange={(e) => {
                        setEditSku(e.target.value);
                        if (editFormError) setEditFormError(null);
                      }}
                      aria-invalid={Boolean(duplicateEditSkuProduct)}
                      className={`w-full text-xs p-2.5 rounded-lg border font-mono ${
                        duplicateEditSkuProduct
                          ? 'border-2 border-rose-500 bg-rose-50 text-rose-950 focus:outline-hidden focus:ring-2 focus:ring-rose-300'
                          : 'border-slate-300 bg-slate-50'
                      }`}
                    />
                    {duplicateEditSkuProduct && (
                      <div
                        role="alert"
                        className="mt-1.5 p-2 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 text-[11px] font-semibold flex items-start gap-1.5 leading-snug"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600 mt-0.5" />
                        <span>
                          {formatDuplicateSkuMessage(editSku, duplicateEditSkuProduct)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                </>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Compatibilidad de Motos
                  </label>
                  <input
                    type="text"
                    value={editCompatibility}
                    onChange={(e) => setEditCompatibility(e.target.value)}
                    placeholder="Ej. Bera, Empire, Universal"
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-600" />
                    <span>Ubicación en Almacén</span>
                  </label>
                  <input
                    type="text"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    placeholder="Ej. Estante A-3, Gaveta 2"
                    className="w-full text-xs p-2.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={Boolean(duplicateEditSkuProduct)}
                  title={
                    duplicateEditSkuProduct
                      ? 'No puedes guardar cambios con un código SKU repetido.'
                      : undefined
                  }
                  className={`px-5 py-2.5 font-bold text-xs rounded-lg shadow-sm flex items-center gap-1.5 ${
                    duplicateEditSkuProduct
                      ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                      : 'bg-slate-900 hover:bg-slate-800 text-white cursor-pointer'
                  }`}
                >
                  <Save className="w-4 h-4 text-amber-400" />
                  <span>Guardar Cambios</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Detalle / Gestión de Cuenta Abierta */}
      {inspectingAccount && (
        <OpenAccountDetailModal
          account={inspectingAccount}
          rate={rate}
          settings={settings}
          onClose={() => setInspectingAccountId(null)}
          onUpdateItem={updateOpenAccountItem}
          onRemoveItem={removeOpenAccountItem}
          onUpdateMeta={updateOpenAccountMeta}
          onCancelAccount={(id) => {
            cancelOpenAccount(id);
            if (targetOpenAccountId === id) {
              setTargetOpenAccountId(null);
              setIsOpenAccountMode(false);
            }
            showToast('Cuenta abierta anulada y repuestos devueltos al inventario.', 'info');
          }}
          onStartAddItems={handleStartAddItemsToOpenAccount}
          onProceedToSettle={(acc) => setSettlingAccountId(acc.id)}
          onSendWhatsAppStatement={handleSendOpenAccountWhatsApp}
        />
      )}

      {/* Modal: Cobrar y Cerrar Cuenta Abierta al Final del Día */}
      {settlingAccount && (
        <SettleOpenAccountModal
          account={settlingAccount}
          rate={rate}
          onClose={() => setSettlingAccountId(null)}
          onConfirmSettle={handleConfirmSettleOpenAccount}
        />
      )}

      {/* Modal: Consulta Bajo Demanda de Últimas Facturas */}
      {isRecentInvoicesOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={handleCloseRecentInvoicesModal}
        >
          <div
            className="bg-white w-full max-w-3xl max-h-[86vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                  <History className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Últimas Facturas Emitidas</span>
                </h2>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Consulta rápida bajo demanda sin cargar el historial completo al iniciar el POS.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseRecentInvoicesModal}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Cerrar consulta de últimas facturas"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search & Refresh Toolbar */}
            <form
              onSubmit={handleSearchRecentInvoices}
              className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={recentInvoicesSearch}
                  onChange={(e) => setRecentInvoicesSearch(e.target.value)}
                  placeholder="Buscar por N° de factura, cliente, cédula o teléfono..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={isLoadingRecentInvoices}
                  className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-slate-950 font-bold text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Buscar</span>
                </button>
                <button
                  type="button"
                  disabled={isLoadingRecentInvoices}
                  onClick={() => void loadRecentInvoices(recentInvoicesLimit, recentInvoicesSearch)}
                  className="px-3 py-2 bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-700 font-semibold text-xs rounded-lg border border-slate-300 transition-colors cursor-pointer flex items-center gap-1.5"
                  title="Actualizar lista"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingRecentInvoices ? 'animate-spin' : ''}`} />
                  <span>Actualizar</span>
                </button>
              </div>
            </form>

            {/* Count bar */}
            <div className="px-4 sm:px-5 py-2 bg-white border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-500 shrink-0">
              <span>
                Mostrando <strong className="text-slate-800">{recentInvoices.length}</strong>
                {recentInvoicesTotal > 0 ? (
                  <>
                    {' '}de <strong className="text-slate-800">{recentInvoicesTotal}</strong> facturas
                  </>
                ) : (
                  ' facturas'
                )}
              </span>
              {recentInvoicesSearch.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setRecentInvoicesSearch('');
                    void loadRecentInvoices(15, '');
                  }}
                  className="text-amber-700 hover:text-amber-800 font-semibold cursor-pointer"
                >
                  Limpiar búsqueda
                </button>
              )}
            </div>

            {/* Results List */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5 bg-slate-50/60">
              {recentInvoicesError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{recentInvoicesError}</span>
                </div>
              )}

              {isLoadingRecentInvoices && recentInvoices.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-amber-600" />
                  <p className="text-xs font-medium">Consultando últimas facturas...</p>
                </div>
              ) : recentInvoices.length === 0 ? (
                <div className="py-12 text-center text-slate-500">
                  <FileText className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                  <p className="text-xs font-semibold text-slate-700">
                    No se encontraron facturas para esta consulta.
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Las facturas nuevas emitidas desde el POS aparecerán aquí al instante.
                  </p>
                </div>
              ) : (
                recentInvoices.map((sale) => {
                  const isVoided = Boolean(sale.isVoided || sale.creditStatus === 'ANULADO');
                  const isCredit = sale.paymentType === 'CREDITO';
                  const formattedDate = (() => {
                    try {
                      return new Date(sale.createdAt).toLocaleString('es-VE', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      });
                    } catch {
                      return sale.createdAt;
                    }
                  })();
                  const totalItems = Array.isArray(sale.items)
                    ? sale.items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0)
                    : 0;

                  return (
                    <div
                      key={sale.id}
                      className={`p-3.5 rounded-xl border bg-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isVoided ? 'border-rose-200 opacity-75' : 'border-slate-200'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-extrabold text-slate-900">
                            {sale.invoiceNumber}
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {formattedDate}
                          </span>
                          {isVoided && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-rose-100 text-rose-700 rounded">
                              ANULADA
                            </span>
                          )}
                          {!isVoided && isCredit && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 rounded">
                              CRÉDITO
                            </span>
                          )}
                        </div>

                        <p className="text-xs font-bold text-slate-800 truncate">
                          {sale.customerName || 'Cliente Mostrador'}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                          {sale.customerDocument && <span>C.I./RIF: {sale.customerDocument}</span>}
                          {sale.customerPhone && sale.customerPhone !== 'N/A' && (
                            <span>Tel: {sale.customerPhone}</span>
                          )}
                          <span>
                            {totalItems} {totalItems === 1 ? 'artículo' : 'artículos'}
                          </span>
                          <span>{sale.paymentMethod}</span>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100">
                        <div className="text-left sm:text-right tabular-nums">
                          <p className="text-sm font-extrabold text-slate-900">
                            {formatUSD(sale.total)}
                          </p>
                          <p className="text-[11px] font-semibold text-emerald-700">
                            {formatBs(sale.totalBs || sale.total * rate)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(sale)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                            title="Ver e imprimir factura"
                          >
                            <Printer className="w-3.5 h-3.5 text-amber-400" />
                            <span>Ver / Imprimir</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResendRecentInvoiceWhatsApp(sale)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                            title="Enviar factura por WhatsApp"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div>
                {recentInvoicesHasMore && recentInvoicesLimit < 100 && (
                  <button
                    type="button"
                    disabled={isLoadingRecentInvoices}
                    onClick={handleLoadMoreRecentInvoices}
                    className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-800 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    {isLoadingRecentInvoices ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>Cargar más (+15)</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={handleCloseRecentInvoicesModal}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Selector Rápido de Variante (Talla / Color) para Caja */}
      {variantPickerProduct && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setVariantPickerProduct(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-950 text-white flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block">
                  Seleccionar Variante (Talla / Color)
                </span>
                <h3 className="text-sm sm:text-base font-bold text-white leading-snug break-words mt-0.5">
                  {variantPickerProduct.name}
                </h3>
                <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                  {variantPickerProduct.variants?.length || 0} opciones disponibles · Tasa BCV: Bs. {rate.toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariantPickerProduct(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                title="Cerrar selector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50/70">
              {(variantPickerProduct.variants || []).map((v) => {
                const tracksInv = productTracksInventory(variantPickerProduct);
                const variantStock = tracksInv ? Math.max(0, Number(v.stock) || 0) : 9999;
                const isAvailable = !tracksInv || variantStock > 0;
                const variantPrice = getVariantEffectiveUnitPrice(variantPickerProduct, v);
                const variantLabel = formatProductVariantLabel(v) || v.sku || 'Variante';
                const lineKey = getCartLineKey(variantPickerProduct.id, v.id);
                const existingInCart = posCart.find(
                  (item) => getCartLineKey(item.product.id, item.variantId) === lineKey
                );

                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={!isAvailable}
                    onClick={() => {
                      handleAddToCart(variantPickerProduct, v.id);
                      setVariantPickerProduct(null);
                    }}
                    className={`w-full text-left p-3 rounded-xl border bg-white flex items-center justify-between gap-3 transition-all ${
                      isAvailable
                        ? 'border-slate-200 hover:border-amber-500 hover:shadow-xs cursor-pointer'
                        : 'border-slate-200 opacity-55 cursor-not-allowed bg-slate-100'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      {v.colorHex && (
                        <span
                          className="w-5 h-5 rounded-full border border-slate-300 shrink-0 shadow-2xs"
                          style={{ backgroundColor: v.colorHex }}
                          title={v.color}
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 leading-snug break-words">
                          {variantLabel}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 mt-0.5">
                          {v.sku && <span className="font-mono">SKU: {v.sku}</span>}
                          {v.barcode && (
                            <span className="font-mono text-indigo-700 inline-flex items-center gap-0.5" title="Código de barra">
                              <Barcode className="w-3 h-3 text-indigo-500 shrink-0" />
                              {v.barcode}
                            </span>
                          )}
                          <span
                            className={`font-semibold ${
                              !tracksInv
                                ? 'text-indigo-700'
                                : isAvailable
                                ? 'text-emerald-700'
                                : 'text-rose-600'
                            }`}
                          >
                            {!tracksInv
                              ? 'Bajo pedido'
                              : isAvailable
                              ? `${variantStock} en stock`
                              : 'Agotada'}
                          </span>
                          {existingInCart && (
                            <span className="font-bold text-amber-700 font-mono">
                              · En lista: {existingInCart.quantity}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right tabular-nums">
                        <span className="text-sm font-extrabold font-mono text-slate-950 block">
                          {formatUSD(variantPrice)}
                        </span>
                        <span className="text-[10px] font-semibold font-mono text-emerald-700 block">
                          {formatBs(variantPrice * rate)}
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          isAvailable
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {isAvailable ? '+ Agregar' : 'Agotada'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
