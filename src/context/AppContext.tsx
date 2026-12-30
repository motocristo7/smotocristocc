import React, { createContext, useContext, useState, useEffect, useRef, useMemo } from 'react';
import {
  Product,
  productTracksInventory,
  Customer,
  CustomerMotorcycle,
  normalizeMotorcyclePlate,
  isRealMotorcyclePlate,
  Sale,
  ServiceOrder,
  ServiceOrderEntryType,
  ServiceOrderPaymentStatus,
  ServiceOrderPaymentConcept,
  ServiceOrderPaymentRecord,
  TechnicianDebtPaymentRecord,
  TechnicianDirectCollectionData,
  getServiceOrderPaymentSummary,
  getServiceOrderLaborCommissionBaseUSD,
  formatExternalServicePaymentReceiver,
  isSeatUpholsteryOrder,
  isSeatCoverOrder,
  SeatCoverFabricationLabor,
  isSeatCoverSaleItem,
  OnlineOrder,
  ShippingAgency,
  ShipmentTrackingInfo,
  BusinessSettings,
  SaleItem,
  ServiceOrderStatus,
  OnlineOrderStatus,
  MercadoLibreEntry,
  SaleCreditStatus,
  AppUser,
  UserRole,
  ProductCategory,
  ProductVariant,
  DEFAULT_PRODUCT_CATEGORIES,
  DEFAULT_PRODUCTION_TIME_LABEL,
  DEFAULT_PRODUCTION_TIME_NOTE,
  getProductCategories,
  normalizeProductCategories,
  sortProductCategoriesAlphabetically,
  DEFAULT_MOTORCYCLE_MODEL_CATEGORIES,
  Technician,
  ServiceCommission,
  ServiceCommissionStatus,
  TechnicianPayout,
  TechnicianPayoutItem,
  PaymentMethod,
  PagoMovilAccountOption,
  SalePaymentType,
  MercadoLibreDeliveryType,
  MercadoLibreShippingCourier,
  MercadoLibreDeliveryStatus,
  SalePaymentSplit,
  isSaleWithCredit,
  PaymentCurrencyMode,
  CreditPaymentRecord,
  CustomerGeneralPaymentAllocation,
  CustomerGeneralPaymentResult,
  Supplier,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchasePaymentCurrency,
  PurchasePaymentRecord,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  DEFAULT_COMMITMENT_CATEGORIES,
  DEFAULT_EXPENSE_POS_BANKS,
  ExpensePaymentCurrency,
  ExpensePaymentMethod,
  BusinessExpense,
  TreasuryAccountGroup,
  TreasuryAccount,
  TreasuryCommitmentCategory,
  TreasuryCommitmentPaymentCurrency,
  TreasuryCommitmentRateType,
  TreasuryCommitmentRecurrence,
  TreasuryCommitmentRecurrenceMode,
  TreasuryAutoDeductMode,
  TreasuryReconciliationStatus,
  TreasuryCommitment,
  TreasuryMovementType,
  TreasuryMovement,
  DEFAULT_DEBT_CATEGORIES,
  DebtPriority,
  DebtStatus,
  DebtPaymentPlan,
  DebtPaymentRecord,
  TreasuryDebt,
  OpenAccount,
  OpenAccountItem,
  AdminTask,
  AdminTaskStatus,
  AdminModuleId,
  AttendancePunctualityStatus,
  StaffAttendanceRecord,
  StaffNotificationType,
  StaffNotificationPriority,
  StaffNotification,
  Insumo,
  FichaForro,
  OrdenFabricacion,
  OrdenFabricacionInsumoDescontado,
  calculateFichaForroBreakdown,
  calculateSuggestedSalePriceFromMargin,
  recalculateFichaForroCost,
} from '../types';
import {
  INITIAL_SETTINGS,
  INITIAL_PRODUCTS,
  INITIAL_CUSTOMERS,
  INITIAL_SALES,
  INITIAL_SERVICE_ORDERS,
  INITIAL_ONLINE_ORDERS,
} from '../data/mockData';
import {
  fetchOfficialBcvRate,
  fetchBinanceUsdtRate,
  subscribeLiveBcvUpdates,
  extractBcvValueDateISO,
  isDirectBcvSource,
  BcvSyncResult,
} from '../services/bcvService';
import {
  normalizeImageUrl,
  PRESET_PRODUCT_IMAGES,
  isPresetFallbackImageUrl,
  MAX_PRODUCT_IMAGES,
} from '../utils/imageUrl';
import {
  calculateExchangeGap,
  calculatePurchaseFreight,
  getPurchaseFreightBaseTotalUSD,
  ExchangeGapInfo,
  round2,
  round4,
  sanitizeProductForPublic,
} from '../utils/pricing';
import {
  calculateCartWholesaleSummary,
  CartWholesaleSummary,
  normalizeWholesaleTiers,
} from '../utils/wholesalePricing';
import {
  applyVariantItemsStockDelta,
  computeTotalVariantStock,
  getCartLineKey,
  getVariantById,
  getVariantOrProductStock,
  normalizeProductVariants,
  productHasVariants,
  syncProductPrimaryImagesFromVariants,
} from '../utils/productVariants';
import { findDuplicateSkuOwner } from '../utils/skuValidation';
import { getPublicAppOrigin, PUBLIC_APP_ORIGIN } from '../utils/whatsapp';
import { activeFirestoreConfig as firebaseConfig } from '../firebase';
import {
  subscribeToProducts,
  subscribeToSettings,
  subscribeToCustomers,
  subscribeToSales,
  fetchRecentSalesFromFirestore,
  fetchLatestInvoiceSequenceFromFirestore,
  subscribeToServiceOrders,
  subscribeToOnlineOrders,
  subscribeToTechnicians,
  subscribeToServiceCommissions,
  subscribeToTechnicianPayouts,
  subscribeToSuppliers,
  subscribeToPurchaseOrders,
  subscribeToExpenses,
  subscribeToTreasuryAccounts,
  subscribeToTreasuryCommitments,
  subscribeToTreasuryMovements,
  subscribeToTreasuryDebts,
  subscribeToOpenAccounts,
  subscribeToAdminTasks,
  subscribeToDeletedIds,
  fetchDeletedIdsFromFirestore,
  syncProductToFirestore,
  removeProductFromFirestore,
  syncSettingsToFirestore,
  syncCustomerToFirestore,
  removeCustomerFromFirestore,
  syncSaleToFirestore,
  syncSaleBundleAtomicToFirestore,
  checkSaleExistsOnServer,
  removeSaleFromFirestore,
  syncServiceOrderToFirestore,
  removeServiceOrderFromFirestore,
  syncOnlineOrderToFirestore,
  removeOnlineOrderFromFirestore,
  syncTechnicianToFirestore,
  removeTechnicianFromFirestore,
  syncServiceCommissionToFirestore,
  removeServiceCommissionFromFirestore,
  syncTechnicianPayoutToFirestore,
  removeTechnicianPayoutFromFirestore,
  syncSupplierToFirestore,
  removeSupplierFromFirestore,
  syncPurchaseOrderToFirestore,
  removePurchaseOrderFromFirestore,
  syncExpenseToFirestore,
  removeExpenseFromFirestore,
  syncTreasuryAccountToFirestore,
  removeTreasuryAccountFromFirestore,
  syncTreasuryCommitmentToFirestore,
  removeTreasuryCommitmentFromFirestore,
  syncTreasuryMovementToFirestore,
  removeTreasuryMovementFromFirestore,
  settlePendingTreasuryMovementAtomic,
  syncTreasuryDebtToFirestore,
  removeTreasuryDebtFromFirestore,
  syncOpenAccountToFirestore,
  removeOpenAccountFromFirestore,
  syncAdminTaskToFirestore,
  removeAdminTaskFromFirestore,
  subscribeToUsers,
  fetchUsersFromFirestore,
  removeUserFromFirestore,
  subscribeToStaffAttendance,
  syncStaffAttendanceToFirestore,
  removeStaffAttendanceFromFirestore,
  subscribeToStaffNotifications,
  syncStaffNotificationToFirestore,
  removeStaffNotificationFromFirestore,
  subscribeToInsumosForros,
  syncInsumoForroToFirestore,
  removeInsumoForroFromFirestore,
  subscribeToFichasForros,
  syncFichaForroToFirestore,
  removeFichaForroFromFirestore,
  subscribeToOrdenesFabricacionForros,
  syncOrdenFabricacionForroToFirestore,
  removeOrdenFabricacionForroFromFirestore,
  recordDeletedIdsInFirestore,
  clearDeletedIdsInFirestore,
  uploadAllToFirestore,
  syncUserToFirestore,
  fetchAdminUserFromFirestore,
  DeletedIdsMap,
  EMPTY_DELETED_IDS,
} from '../services/firestoreSync';
import { testFirestoreConnection } from '../firebase';
import {
  DEFAULT_ADMIN_PROFILE,
  DEFAULT_ADMIN_FALLBACK_PASSWORDS,
  hashPasswordClient,
  isOwnerAdminIdentifier,
  verifyOwnerRecoveryIdentity,
  verifyPasswordClient,
} from '../utils/authCrypto';
import { computePunctuality, calculateWorkedMinutes } from '../utils/staffAnalytics';
import {
  computeHourlyRateUSD,
  computeTardinessDeduction,
  DEFAULT_WORK_HOURS_PER_MONTH,
} from '../utils/payrollAttendance';
import {
  areCommitmentsEquivalent,
  areSamePeriodForCommitments,
  deduplicateTreasuryCommitments,
  findMatchingUnpaidCommitment,
} from '../utils/payrollCommitments';
import {
  AUTO_POS_ORIGIN,
  computeAutoPosChargeAmounts,
  getDefaultBanescoPosAccount,
  hasAutoPosMovementForPeriod,
} from '../utils/autoPosCharges';
import {
  computeDirectCollectionMath,
  deriveDirectCollectionStatus,
} from '../utils/technicianDirectCollection';
import { getLocalTodayISO, getLocalTimeHHMM } from '../utils/taskNotifications';
import {
  parseHashToAdminView,
  getHashForAdminView,
  isAdminHashRoute,
  buildUrlWithHash,
} from '../utils/adminRoutes';
import { isCatalogHashRoute } from '../utils/catalogRoutes';
import { safeSetStorageItem } from '../utils/safeStorage';
import {
  getVenezuelaDateYMD,
  isPendingSettlementDue,
  isPendingTreasurySettlement,
  shouldDeferPosSettlementToNextDay7am,
} from '../utils/treasurySettlement';
import {
  IDB_CACHE_KEYS,
  idbGet,
  idbSet,
  idbGetMany,
  idbClear,
  idbAppendSale,
  idbGetSalesByIds,
  idbRemoveSalesByIds,
  idbUpsertPendingSaleBundle,
  idbRemovePendingSaleBundle,
  idbGetPendingSaleBundles,
  idbGetLatestInvoiceSeq,
  idbGetRecentSales,
  extractInvoiceSeq,
  migrateLegacyLocalStorageToIdb,
  setInMemoryProductsCatalog,
} from '../utils/indexedDbCache';
import { setCloudinaryRuntimeConfig, stripBase64ImagesDeep } from '../services/storageService';

function normalizePhoneKey(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7 || /^0+$/.test(digits)) return '';
  if (digits.length === 12 && digits.startsWith('58')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function normalizeDocumentKey(doc?: string): string {
  if (!doc) return '';
  const digits = doc.replace(/\D/g, '');
  if (digits.length < 5 || /^0+$/.test(digits)) return '';
  return digits;
}

function normalizeNameKey(name?: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function isGenericWalkInName(name?: string): boolean {
  const n = normalizeNameKey(name);
  return !n || n === 'cliente mostrador' || n === 'consumidor final' || n === 'mostrador';
}

function areNamesCompatible(nameA?: string, nameB?: string): boolean {
  const a = normalizeNameKey(nameA);
  const b = normalizeNameKey(nameB);
  if (!a || !b) return true;
  if (isGenericWalkInName(a) || isGenericWalkInName(b)) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  const tokensA = a.split(' ').filter((t) => t.length >= 3);
  const tokensB = new Set(b.split(' ').filter((t) => t.length >= 3));
  return tokensA.some((t) => tokensB.has(t));
}

function mergeDeletedMaps(a?: Partial<DeletedIdsMap>, b?: Partial<DeletedIdsMap>): DeletedIdsMap {
  return {
    sales: Array.from(new Set([...(a?.sales || []), ...(b?.sales || [])])),
    products: Array.from(new Set([...(a?.products || []), ...(b?.products || [])])),
    customers: Array.from(new Set([...(a?.customers || []), ...(b?.customers || [])])),
    serviceOrders: Array.from(new Set([...(a?.serviceOrders || []), ...(b?.serviceOrders || [])])),
    onlineOrders: Array.from(new Set([...(a?.onlineOrders || []), ...(b?.onlineOrders || [])])),
    technicians: Array.from(new Set([...(a?.technicians || []), ...(b?.technicians || [])])),
    serviceCommissions: Array.from(new Set([...(a?.serviceCommissions || []), ...(b?.serviceCommissions || [])])),
    technicianPayouts: Array.from(new Set([...(a?.technicianPayouts || []), ...(b?.technicianPayouts || [])])),
    suppliers: Array.from(new Set([...(a?.suppliers || []), ...(b?.suppliers || [])])),
    purchaseOrders: Array.from(new Set([...(a?.purchaseOrders || []), ...(b?.purchaseOrders || [])])),
    expenses: Array.from(new Set([...(a?.expenses || []), ...(b?.expenses || [])])),
    treasuryAccounts: Array.from(new Set([...(a?.treasuryAccounts || []), ...(b?.treasuryAccounts || [])])),
    treasuryCommitments: Array.from(new Set([...(a?.treasuryCommitments || []), ...(b?.treasuryCommitments || [])])),
    treasuryMovements: Array.from(new Set([...(a?.treasuryMovements || []), ...(b?.treasuryMovements || [])])),
    treasuryDebts: Array.from(new Set([...(a?.treasuryDebts || []), ...(b?.treasuryDebts || [])])),
    openAccounts: Array.from(new Set([...(a?.openAccounts || []), ...(b?.openAccounts || [])])),
    adminTasks: Array.from(new Set([...(a?.adminTasks || []), ...(b?.adminTasks || [])])),
    users: Array.from(new Set([...(a?.users || []), ...(b?.users || [])])),
    staffAttendance: Array.from(new Set([...(a?.staffAttendance || []), ...(b?.staffAttendance || [])])),
    staffNotifications: Array.from(new Set([...(a?.staffNotifications || []), ...(b?.staffNotifications || [])])),
    insumosForros: Array.from(new Set([...(a?.insumosForros || []), ...(b?.insumosForros || [])])),
    fichasForros: Array.from(new Set([...(a?.fichasForros || []), ...(b?.fichasForros || [])])),
    ordenesFabricacionForros: Array.from(
      new Set([...(a?.ordenesFabricacionForros || []), ...(b?.ordenesFabricacionForros || [])])
    ),
  };
}

export type AppView =
  | 'tienda'
  | 'consulta_cliente'
  | 'admin_dashboard'
  | 'admin_tareas'
  | 'admin_pos'
  | 'admin_ventas'
  | 'admin_cuentas_cobrar'
  | 'admin_compras'
  | 'admin_gastos'
  | 'admin_tesoreria'
  | 'admin_rentabilidad'
  | 'admin_inventario'
  | 'admin_mayorista'
  | 'admin_taller'
  | 'admin_tapiceria'
  | 'admin_comisiones'
  | 'admin_pedidos'
  | 'admin_clientes'
  | 'admin_usuarios'
  | 'admin_ajustes';

export interface CartItem {
  product: Product;
  variantId?: string;
  quantity: number;
}

interface AppContextType {
  // Navigation & View
  currentView: AppView;
  setCurrentView: (view: AppView) => void;
  trackedPhone: string;
  setTrackedPhone: (phone: string) => void;

  // Standalone Public Store for Customers (Mercado Moto CC)
  isPublicClientMode: boolean;
  setIsPublicClientMode: (mode: boolean) => void;
  enterPublicStore: () => void;
  enterAdminMode: () => void;
  publicStoreUrl: string;
  onlineStoreBrand: string;

  // Settings, BCV & USDT Exchange Rates
  settings: BusinessSettings;
  updateSettings: (newSettings: Partial<BusinessSettings>) => Promise<void>;
  updateBcvRate: (newRate: number) => void;
  updateUsdtRate: (newRate: number) => void;
  isSyncingBcv: boolean;
  bcvSyncMessage: string | null;
  syncBcvRate: (force?: boolean) => Promise<BcvSyncResult>;
  isSyncingUsdt: boolean;
  usdtSyncMessage: string | null;
  syncUsdtRate: () => Promise<BcvSyncResult>;
  exchangeGap: ExchangeGapInfo;

  // Inventory / Products (in USD)
  products: Product[];
  onlineProducts: Product[]; // ONLY products with stock > 0
  categories: ProductCategory[];
  addCategory: (categoryName: string) => { added: boolean; category: ProductCategory };
  renameCategory: (oldName: string, newName: string) => { updated: boolean; category: ProductCategory };
  deleteCategory: (categoryName: string) => void;
  assignCategoryToProducts: (
    productIds: string[],
    category: ProductCategory,
    mode?: 'add' | 'remove'
  ) => void;
  modelCategories: string[];
  addModelCategory: (modelName: string) => { added: boolean; modelCategory: string };
  renameModelCategory: (oldName: string, newName: string) => { updated: boolean; modelCategory: string };
  deleteModelCategory: (modelName: string) => void;
  assignModelCategoryToProducts: (
    productIds: string[],
    modelCategory: string,
    mode?: 'add' | 'remove'
  ) => void;
  addProduct: (product: Omit<Product, 'id'>) => Product;
  updateProduct: (id: string, updates: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  deleteProducts: (ids: string[]) => void;
  adjustStock: (id: string, delta: number) => void;
  bulkImportProducts: (products: Array<Omit<Product, 'id'> & { id?: string }>) => { added: number; updated: number };

  // Customers (Venezuela)
  customers: Customer[];
  ensureCustomersLoaded: () => void;
  addCustomer: (customer: Omit<Customer, 'id' | 'createdAt'>) => Customer;
  updateCustomer: (id: string, updates: Partial<Customer>) => void;
  deleteCustomer: (id: string) => void;
  upsertCustomerMotorcycle: (
    customerId: string,
    motoData: Omit<CustomerMotorcycle, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => CustomerMotorcycle | null;
  deleteCustomerMotorcycle: (customerId: string, motorcycleId: string) => void;
  getCustomerByPhone: (phone: string) => Customer | undefined;

  // Sales (POS & Invoicing with USD + Bs at Tasa BCV)
  sales: Sale[];
  createSale: (saleData: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    customerDocument?: string;
    items: SaleItem[];
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    paymentMethod: any;
    pagoMovilAccount?: PagoMovilAccountOption;
    paymentSplits?: SalePaymentSplit[];
    notes?: string;
    source?: 'POS' | 'TIENDA_ONLINE';
    paymentType?: SalePaymentType;
    creditDays?: number;
    creditDueDate?: string;
    creditPaidAmount?: number;
    creditPaidAmountBs?: number;
    creditInitialPaymentCurrency?: PaymentCurrencyMode;
    creditStatus?: 'PENDIENTE' | 'PAGADO';
    mercadolibreCommissionUSD?: number;
    mercadolibreCommissionRate?: number;
    mercadolibreFeeStatus?: 'PENDIENTE' | 'PAGADO';
    mercadolibreDeliveryType?: MercadoLibreDeliveryType;
    mercadolibreShippingCourier?: MercadoLibreShippingCourier;
    mercadolibreTrackingNumber?: string;
    mercadolibreDeliveryStatus?: MercadoLibreDeliveryStatus;
    hasShipping?: boolean;
    shippingCostUSD?: number;
    shippingCostBs?: number;
    shippingCurrencyMode?: PaymentCurrencyMode;
    shippingState?: string;
    shippingAgency?: string;
    shippingNotes?: string;
    skipInventoryDeduction?: boolean;
    coverFabricationLabor?: SeatCoverFabricationLabor;
    bcvRate?: number;
    createdAt?: string;
  }) => Sale;
  updateSale: (
    saleId: string,
    updates: Partial<Sale> & {
      reassignCustomer?: boolean;
      syncTreasuryPayment?: boolean;
      syncInventoryOnItemsChange?: boolean;
    }
  ) => Sale | null;
  updateSaleCreditStatus: (saleId: string, status: 'PENDIENTE' | 'PAGADO', paidAmount?: number) => void;
  recordCreditPayment: (
    saleId: string,
    payment: {
      amountUSD: number;
      amountBs?: number;
      currencyMode?: PaymentCurrencyMode;
      paymentMethod: any;
      pagoMovilAccount?: PagoMovilAccountOption;
      reference?: string;
      notes?: string;
      date?: string;
      bcvRate?: number;
    }
  ) => {
    updatedSale: Sale;
    paymentRecord: CreditPaymentRecord;
    totalCustomerDebtAfterUSD: number;
  } | null;
  recordCustomerGeneralPayment: (
    saleIds: string[],
    payment: {
      amountUSD: number;
      amountBs?: number;
      currencyMode?: PaymentCurrencyMode;
      paymentMethod: PaymentMethod;
      pagoMovilAccount?: PagoMovilAccountOption;
      reference?: string;
      notes?: string;
      date?: string;
      bcvRate?: number;
    }
  ) => CustomerGeneralPaymentResult | null;
  deleteSale: (saleId: string, restoreStock?: boolean) => Promise<boolean>;
  voidSale: (saleId: string, reason?: string, restoreStock?: boolean) => Promise<boolean>;
  restoreVoidedSaleStock: (
    saleId: string
  ) => Promise<{ success: boolean; restoredUnits: number; touchedProducts: number; alreadyRestored?: boolean }>;
  reactivateSale: (saleId: string) => Promise<boolean>;
  deleteCustomerCreditSales: (customerIdOrPhoneOrIds: string | string[], restoreStock?: boolean) => Promise<number>;
  voidCustomerCreditSales: (customerIdOrPhoneOrIds: string | string[], reason?: string, restoreStock?: boolean) => Promise<number>;
  clearAllTestCreditSales: () => Promise<number>;

  // Cuentas por Cobrar & Créditos
  pendingCreditSales: Sale[];
  overdueCreditSales: Sale[];
  totalAccountsReceivableUSD: number;
  totalAccountsReceivableBs: number;

  // Lazy / on-demand sales history & recent invoice queries (avoids loading all history in POS)
  isSalesHistoryLoaded: boolean;
  ensureSalesHistoryLoaded: () => void;
  fetchRecentSalesOnDemand: (options?: {
    limit?: number;
    search?: string;
  }) => Promise<{
    sales: Sale[];
    totalCount: number;
    hasMore: boolean;
    source: 'firestore' | 'server' | 'cache';
  }>;

  updateMercadoLibreCommission: (saleId: string, status: 'PENDIENTE' | 'PAGADO', commissionUSD?: number) => void;
  settleAllMercadoLibreCommissions: () => void;
  mercadolibreDebtUSD: number;
  mercadolibreDebtBs: number;
  pendingMercadoLibreSales: Sale[];
  mlEntries: MercadoLibreEntry[];
  addMercadoLibreManualEntry: (amountUSD: number, description: string, isPayment?: boolean) => MercadoLibreEntry;
  deleteMercadoLibreEntry: (id: string) => void;

  // Workshop Service Orders (Mecánica y Tapicería)
  serviceOrders: ServiceOrder[];
  isWorkshopOrdersLoaded: boolean;
  ensureWorkshopLookupLoaded: () => void;
  createServiceOrder: (
    orderData: Omit<ServiceOrder, 'id' | 'orderNumber' | 'createdAt' | 'updatedAt'> & {
      customerCity?: string;
      customerAddress?: string;
      initialPayment?: {
        mode: 'PENDIENTE' | 'ABONO' | 'PAGADO';
        amountUSD?: number;
        amountBs?: number;
        currencyMode?: PaymentCurrencyMode;
        paymentMethod: PaymentMethod;
        pagoMovilAccount?: PagoMovilAccountOption;
        explicitTreasuryAccountId?: string;
        reference?: string;
        notes?: string;
        syncToTreasury?: boolean;
      };
    }
  ) => ServiceOrder;
  updateServiceOrderStatus: (id: string, newStatus: ServiceOrderStatus, notes?: string) => ServiceOrder | undefined;
  updateServiceOrder: (
    id: string,
    updates: Partial<ServiceOrder> & { customerCity?: string; customerAddress?: string }
  ) => ServiceOrder | undefined;
  recordServiceOrderPayment: (
    orderId: string,
    payment: {
      amountUSD: number;
      amountBs?: number;
      currencyMode?: PaymentCurrencyMode;
      paymentMethod: PaymentMethod;
      pagoMovilAccount?: PagoMovilAccountOption;
      explicitTreasuryAccountId?: string;
      reference?: string;
      notes?: string;
      syncToTreasury?: boolean;
      markAsFullPayment?: boolean;
    }
  ) => { updatedOrder: ServiceOrder; paymentRecord: ServiceOrderPaymentRecord } | null;
  recordTechnicianDirectCollection: (
    orderId: string,
    data: {
      technicianId: string;
      collectedCurrency: 'USD' | 'BS';
      collectedAmountNative: number;
      rateType: 'BCV' | 'USDT' | 'MANUAL';
      rateApplied: number;
      commissionBaseUSD: number;
      commissionMode: 'PERCENT' | 'FIXED';
      commissionRatePct: number;
      commissionFixedUSD?: number;
      paymentConcept?: ServiceOrderPaymentConcept;
      collectionDate: string;
      reference?: string;
      notes?: string;
      markAsFullPayment?: boolean;
    }
  ) => { updatedOrder: ServiceOrder; paymentRecord: ServiceOrderPaymentRecord } | null;
  updateTechnicianDirectCollection: (
    orderId: string,
    paymentId: string,
    updates: {
      technicianId?: string;
      collectedCurrency?: 'USD' | 'BS';
      collectedAmountNative?: number;
      rateType?: 'BCV' | 'USDT' | 'MANUAL';
      rateApplied?: number;
      commissionBaseUSD?: number;
      commissionMode?: 'PERCENT' | 'FIXED';
      commissionRatePct?: number;
      commissionFixedUSD?: number;
      paymentConcept?: ServiceOrderPaymentConcept;
      collectionDate?: string;
      reference?: string;
      notes?: string;
    }
  ) => ServiceOrder | null;
  reverseTechnicianDirectCollection: (
    orderId: string,
    paymentId: string,
    reason: string
  ) => { success: boolean; error?: string; updatedOrder?: ServiceOrder };
  recordTechnicianDebtRepayment: (
    orderId: string,
    paymentId: string,
    repayment: {
      date: string;
      currency: 'USD' | 'BS';
      amountNative: number;
      rateType: 'BCV' | 'USDT' | 'MANUAL';
      rateUsed: number;
      paymentMethod: PaymentMethod;
      pagoMovilAccount?: PagoMovilAccountOption;
      explicitAccountId?: string;
      reference?: string;
      notes?: string;
    }
  ) => { success: boolean; error?: string; updatedOrder?: ServiceOrder };
  sendTechnicianDebtToWeeklyPayroll: (
    orderId: string,
    paymentId: string,
    weekStart: string
  ) => { success: boolean; error?: string; updatedOrder?: ServiceOrder };
  settleTechnicianDebtsInWeeklyPayroll: (
    items: Array<{ orderId: string; paymentId: string; amountUSD: number }>,
    weekStart: string,
    payrollTag: string
  ) => number;
  deleteServiceOrderPayment: (orderId: string, paymentId: string) => ServiceOrder | undefined;
  deleteServiceOrder: (id: string, restoreStock?: boolean) => void;

  // Online Store Orders
  onlineOrders: OnlineOrder[];
  placeOnlineOrder: (orderData: Omit<OnlineOrder, 'id' | 'orderCode' | 'createdAt' | 'status' | 'bcvRate' | 'totalBs'>) => OnlineOrder;
  updateOrderStatus: (id: string, status: OnlineOrderStatus) => void;
  updateOnlineOrderShipment: (id: string, tracking: ShipmentTrackingInfo) => void;

  // Cart (USD)
  cart: CartItem[];
  addToCart: (product: Product, quantity?: number, variantId?: string) => void;
  removeFromCart: (productId: string, variantId?: string) => void;
  updateCartQuantity: (productId: string, quantity: number, variantId?: string) => void;
  clearCart: () => void;
  cartTotal: number;
  cartTotalBs: number;
  cartSubtotalBeforeDiscount: number;
  cartWholesaleDiscount: number;
  cartWholesaleSummary: CartWholesaleSummary;
  cartItemCount: number;

  // Workshop Technician Commissions & Payouts
  technicians: Technician[];
  addTechnician: (techData: Omit<Technician, 'id' | 'createdAt'>) => Technician;
  updateTechnician: (id: string, updates: Partial<Technician>, applyRateToPending?: boolean) => void;
  deleteTechnician: (id: string) => void;

  serviceCommissions: ServiceCommission[];
  addServiceCommission: (
    data: Omit<ServiceCommission, 'id' | 'createdAt' | 'commissionAmountUSD' | 'status' | 'paidAmountUSD'> & {
      paidAmountUSD?: number;
    }
  ) => ServiceCommission;
  updateServiceCommission: (id: string, updates: Partial<ServiceCommission>) => void;
  deleteServiceCommission: (id: string) => void;
  syncServiceOrderToCommission: (
    order: ServiceOrder,
    options?: {
      technicianId?: string;
      technicianName?: string;
      commissionRate?: number;
      baseAmountUSD?: number;
    }
  ) => ServiceCommission | null;
  syncAllPendingServiceOrdersToCommissions: (defaultRate?: number) => {
    created: number;
    createdTechnicians: number;
  };

  technicianPayouts: TechnicianPayout[];
  payTechnicianCommissions: (params: {
    technicianId: string;
    commissionIds?: string[];
    amountUSD?: number;
    paymentMethod: PaymentMethod;
    reference?: string;
    notes?: string;
    customPayoutNumber?: string;
    technicianPhoneOverride?: string;
    treasuryAccountId?: string;
    payoutDate?: string;
  }) => TechnicianPayout | null;
  updateTechnicianPayout: (
    payoutId: string,
    updates: {
      treasuryAccountId?: string | null;
      paymentMethod?: PaymentMethod;
      reference?: string;
      notes?: string;
    }
  ) => TechnicianPayout | null;
  registerRetroactiveCommissionPayout: (params: {
    commissionId: string;
    treasuryAccountId: string;
    paymentMethod: PaymentMethod;
    amountUSD?: number;
    reference?: string;
    notes?: string;
  }) => TechnicianPayout | null;
  deleteTechnicianPayout: (payoutId: string, revertPaidAmounts?: boolean) => void;
  pendingTechniciansCommissionUSD: number;
  pendingTechniciansCommissionBs: number;

  // Suppliers & Purchase Orders (Proveedores y Órdenes de Compra)
  suppliers: Supplier[];
  addSupplier: (supplierData: Omit<Supplier, 'id' | 'createdAt' | 'updatedAt'>) => Supplier;
  updateSupplier: (id: string, updates: Partial<Supplier>) => void;
  deleteSupplier: (id: string) => void;

  purchaseOrders: PurchaseOrder[];
  createPurchaseOrder: (orderData: {
    supplierId: string;
    supplierInvoiceNumber?: string;
    items: PurchaseOrderItem[];
    paymentType: 'CONTADO' | 'CREDITO';
    paymentCurrencyCondition?: 'DIVISAS' | 'BS_BCV';
    creditDays?: number;
    creditDueDate?: string;
    isPaidImmediately?: boolean;
    initialPaidUSD?: number;
    initialPaymentCurrency?: PurchasePaymentCurrency;
    initialPaymentMethod?: string;
    initialPaymentReference?: string;
    initialTreasuryAccountId?: string;
    receivedStatus: 'PENDIENTE' | 'RECIBIDA';
    receivedDate?: string;
    applyStockToInventory?: boolean;
    declaredInvoiceTotalUSD?: number;
    hasFreight?: boolean;
    freightAmountUSD?: number;
    notes?: string;
  }) => PurchaseOrder | null;
  updatePurchaseOrder: (
    id: string,
    updates: Partial<PurchaseOrder> & {
      applyStockToInventory?: boolean;
      syncInventoryDelta?: boolean;
    }
  ) => PurchaseOrder | null;
  deletePurchaseOrder: (id: string) => void;
  markPurchaseOrderReceived: (
    id: string,
    receivedDate?: string,
    applyStockToInventory?: boolean
  ) => PurchaseOrder | null;
  recordPurchaseOrderPayment: (
    orderId: string,
    payment: {
      date?: string;
      amountUSD: number;
      amountBs?: number;
      bcvRate?: number;
      currencyCategory: PurchasePaymentCurrency;
      paymentMethod: string;
      reference?: string;
      notes?: string;
      treasuryAccountId?: string;
      treasuryAccountName?: string;
      treasuryMovementId?: string;
      skipTreasuryDeduction?: boolean;
    }
  ) => {
    updatedOrder: PurchaseOrder;
    paymentRecord: PurchasePaymentRecord;
    totalSupplierDebtAfterUSD: number;
    treasuryAccount?: TreasuryAccount;
  } | null;
  updatePurchaseOrderPayment: (
    orderId: string,
    paymentId: string,
    updates: {
      date?: string;
      amountUSD?: number;
      amountBs?: number;
      bcvRate?: number;
      currencyCategory?: PurchasePaymentCurrency;
      paymentMethod?: string;
      reference?: string;
      notes?: string;
      treasuryAccountId?: string;
    }
  ) => {
    updatedOrder: PurchaseOrder;
    paymentRecord: PurchasePaymentRecord;
    treasuryAccount?: TreasuryAccount;
  } | null;
  deletePurchaseOrderPayment: (
    orderId: string,
    paymentId: string
  ) => PurchaseOrder | null;
  totalSupplierDebtUSD: number;
  totalSupplierDebtBs: number;
  pendingReceptionOrdersCount: number;

  // Business Expenses (Gastos del Negocio)
  expenses: BusinessExpense[];
  expenseCategories: string[];
  addExpenseCategory: (categoryName: string) => { added: boolean; category: string };
  deleteExpenseCategory: (categoryName: string) => void;
  incomeCategories: string[];
  addIncomeCategory: (categoryName: string) => { added: boolean; category: string };
  deleteIncomeCategory: (categoryName: string) => void;
  commitmentCategories: Array<{ id: string; label: string; isCustom: boolean }>;
  addCommitmentCategory: (categoryName: string) => { added: boolean; id: string; label: string };
  deleteCommitmentCategory: (categoryIdOrLabel: string) => void;
  expensePosBanks: string[];
  addExpensePosBank: (bankName: string) => { added: boolean; bank: string };
  deleteExpensePosBank: (bankName: string) => void;
  addExpense: (expenseData: {
    date: string;
    category: string;
    description: string;
    beneficiary?: string;
    amountUSD: number;
    amountBs?: number;
    bcvRate?: number;
    paymentCurrencyType: ExpensePaymentCurrency;
    paymentMethod: ExpensePaymentMethod;
    bsPaymentChannel?: 'PAGO_MOVIL' | 'TRANSFERENCIA';
    cardBank?: string;
    bankCommissionPercent?: number;
    bankCommissionUSD?: number;
    bankCommissionBs?: number;
    bankCommissionMovementId?: string;
    deductBankCommission?: boolean;
    reference?: string;
    notes?: string;
    treasuryAccountId?: string;
    treasuryAccountName?: string;
    treasuryMovementId?: string;
    deductFromTreasury?: boolean;
    skipTreasuryDeduction?: boolean;
    isSalaryAdvance?: boolean;
    linkedCommitmentId?: string;
    linkedCommitmentTitle?: string;
    salaryAdvanceAppliedUSD?: number;
    skipCommitmentDeduction?: boolean;
    creditPersonalAccountId?: string;
  }) => BusinessExpense;
  updateExpense: (id: string, updates: Partial<BusinessExpense>) => BusinessExpense | null;
  deleteExpense: (id: string) => void;
  totalExpensesUSD: number;
  totalExpensesBs: number;
  currentMonthExpensesUSD: number;
  currentMonthExpensesBs: number;

  // Treasury & Finance (Tesorería y Finanzas)
  treasuryAccounts: TreasuryAccount[];
  personalAccounts: TreasuryAccount[];
  treasuryCommitments: TreasuryCommitment[];
  treasuryMovements: TreasuryMovement[];
  personalMovements: TreasuryMovement[];
  initializeDefaultTreasuryAccounts: () => TreasuryAccount[];
  addTreasuryAccount: (data: {
    name: string;
    group: TreasuryAccountGroup;
    currency: 'USD' | 'BS' | 'USDT';
    nativeBalance: number;
    institution?: string;
    accountNumber?: string;
    isPersonalAccount?: boolean;
    ownerName?: string;
    notes?: string;
  }) => TreasuryAccount;
  updateTreasuryAccount: (id: string, updates: Partial<TreasuryAccount>) => TreasuryAccount | null;
  deleteTreasuryAccount: (id: string) => void;
  addTreasuryCommitment: (data: {
    title: string;
    workerName?: string;
    category: TreasuryCommitmentCategory;
    dueDate: string;
    amountUSD: number;
    bcvRate?: number;
    paymentCurrency?: TreasuryCommitmentPaymentCurrency;
    exchangeRateType?: TreasuryCommitmentRateType;
    appliedExchangeRate?: number;
    reservedUSD?: number;
    linkedPurchaseOrderId?: string;
    isRecurringMonthly?: boolean;
    recurrenceFrequency?: TreasuryCommitmentRecurrence;
    recurrenceMode?: TreasuryCommitmentRecurrenceMode;
    recurrenceDayOfWeek?: number;
    recurrenceActive?: boolean;
    isAutoPosCharge?: boolean;
    autoDeductOnOpen?: boolean;
    autoDeductAccountId?: string;
    autoDeductAccountName?: string;
    autoDeductMode?: TreasuryAutoDeductMode;
    isFixedBsAmount?: boolean;
    fixedAmountBs?: number;
    notes?: string;
  }) => TreasuryCommitment;
  updateTreasuryCommitment: (
    id: string,
    updates: Partial<TreasuryCommitment>,
    options?: { propagateToFuturePending?: boolean }
  ) => TreasuryCommitment | null;
  deleteTreasuryCommitment: (id: string) => void;
  findDuplicateTreasuryCommitment: (
    candidate: {
      title: string;
      workerName?: string;
      category: TreasuryCommitmentCategory;
      dueDate: string;
      linkedPurchaseOrderId?: string;
      recurrenceFrequency?: TreasuryCommitmentRecurrence;
      isRecurringMonthly?: boolean;
    },
    excludeId?: string
  ) => TreasuryCommitment | null;
  syncRecurringCommitments: (options?: {
    targetGroupId?: string;
    forceFillCurrentMonth?: boolean;
  }) => TreasuryCommitment[];
  markCommitmentPaidFromAccount: (
    commitmentId: string,
    accountId: string,
    options?: {
      paymentDate?: string;
      reference?: string;
      notes?: string;
      syncToExpense?: boolean;
      appliedExchangeRate?: number;
      exchangeRateType?: TreasuryCommitmentRateType;
      movementOrigin?: 'AUTO_POS' | string;
      reconciliationStatus?: TreasuryReconciliationStatus;
      reconciledAt?: string;
      overrideAmountBs?: number;
      overrideAmountUSD?: number;
      skipNextRecurrence?: boolean;
    }
  ) => {
    commitment: TreasuryCommitment;
    movement: TreasuryMovement;
    account: TreasuryAccount;
    generatedNextCommitments?: TreasuryCommitment[];
  } | null;
  recordTreasuryMovement: (data: {
    date: string;
    type: TreasuryMovementType;
    accountId: string;
    category: string;
    description: string;
    amountInput: number;
    inputCurrency?: 'USD' | 'BS' | 'USDT';
    bcvRate?: number;
    reference?: string;
    notes?: string;
    syncToExpense?: boolean;
    beneficiary?: string;
    isSalaryAdvance?: boolean;
    linkedCommitmentId?: string;
    creditPersonalAccountId?: string;
    paymentCurrencyType?: ExpensePaymentCurrency;
    paymentMethod?: ExpensePaymentMethod;
    bsPaymentChannel?: 'PAGO_MOVIL' | 'TRANSFERENCIA';
    cardBank?: string;
    bankCommissionPercent?: number;
    bankCommissionUSD?: number;
    bankCommissionBs?: number;
    deductBankCommission?: boolean;
  }) => {
    movement: TreasuryMovement;
    account: TreasuryAccount;
    expense?: BusinessExpense;
    commissionMovement?: TreasuryMovement;
    updatedCommitment?: TreasuryCommitment;
  } | null;
  recordUsdtPurchase: (data: {
    date: string;
    sourceAccountId: string;
    targetAccountId: string;
    spentBs: number;
    purchasedUsdt: number;
    bcvRate?: number;
    reference?: string;
    notes?: string;
  }) => {
    expenseMovement: TreasuryMovement;
    incomeMovement: TreasuryMovement;
    sourceAccount: TreasuryAccount;
    targetAccount: TreasuryAccount;
    effectiveUsdtRate: number;
  } | null;
  recordCashUsdPurchase: (data: {
    date: string;
    sourceAccountId: string;
    targetAccountId: string;
    spentAmount: number;
    spentCurrency?: 'BS' | 'USD' | 'USDT';
    purchasedUsd: number;
    paymentChannel?: 'TRANSFERENCIA_MISMO_BANCO' | 'PAGO_MOVIL';
    commissionAmount?: number;
    bcvRate?: number;
    reference?: string;
    notes?: string;
  }) => {
    expenseMovement: TreasuryMovement;
    incomeMovement: TreasuryMovement;
    commissionMovement?: TreasuryMovement;
    sourceAccount: TreasuryAccount;
    targetAccount: TreasuryAccount;
    effectiveRate: number;
    spentCurrency: 'BS' | 'USD' | 'USDT';
    commissionAmount: number;
    totalSourceDeducted: number;
  } | null;
  recordUsdtSale: (data: {
    date: string;
    sourceAccountId: string;
    targetAccountId: string;
    soldUsdt: number;
    receivedAmount: number;
    receivedCurrency?: 'BS' | 'USD';
    bcvRate?: number;
    reference?: string;
    notes?: string;
  }) => {
    expenseMovement: TreasuryMovement;
    incomeMovement: TreasuryMovement;
    sourceAccount: TreasuryAccount;
    targetAccount: TreasuryAccount;
    effectiveUsdtRate: number;
    receivedCurrency: 'BS' | 'USD';
  } | null;
  recordBankTransfer: (data: {
    date: string;
    sourceAccountId: string;
    targetAccountId: string;
    amount: number;
    commission?: number;
    inputCurrency?: 'BS' | 'USD';
    bcvRate?: number;
    reference?: string;
    notes?: string;
    registerAsOwnerDebt?: boolean;
    targetDebtId?: string;
    debtTitle?: string;
    debtPriority?: DebtPriority;
    debtDueDate?: string;
    businessToPersonalMode?: 'DEBT_PAYMENT' | 'TRANSFER';
  }) => {
    expenseMovement: TreasuryMovement;
    incomeMovement: TreasuryMovement;
    commissionMovement?: TreasuryMovement;
    sourceAccount: TreasuryAccount;
    targetAccount: TreasuryAccount;
    transferredBs: number;
    transferredUSD: number;
    commissionBs: number;
    commissionUSD: number;
    debt?: TreasuryDebt;
  } | null;
  updateTreasuryMovement: (
    id: string,
    data: {
      date: string;
      type: TreasuryMovementType;
      accountId: string;
      category: string;
      description: string;
      amountInput: number;
      inputCurrency?: 'USD' | 'BS' | 'USDT';
      bcvRate?: number;
      reference?: string;
      notes?: string;
      incomeSource?: string;
      counterpartyAccountName?: string;
      movementOrigin?: 'AUTO_POS' | string;
      reconciliationStatus?: TreasuryReconciliationStatus;
      reconciledAt?: string;
      reconciledOriginalBs?: number;
    }
  ) => {
    movement: TreasuryMovement;
    account: TreasuryAccount;
    previousAccount?: TreasuryAccount;
  } | null;
  reconcileAutoPosMovement: (
    movementId: string,
    actualBs: number,
    options?: { reference?: string; notes?: string; date?: string }
  ) => {
    movement: TreasuryMovement;
    account: TreasuryAccount;
    diffBs: number;
  } | null;
  reconcilePendingAutoPosCommitment: (
    commitmentId: string,
    accountId: string,
    actualBs: number,
    options?: { reference?: string; notes?: string; date?: string }
  ) => {
    commitment: TreasuryCommitment;
    movement: TreasuryMovement;
    account: TreasuryAccount;
  } | null;
  deleteTreasuryMovement: (id: string, revertAccountBalance?: boolean) => void;
  settlePendingTreasuryMovement: (movementId: string) => Promise<boolean>;
  importUnpaidPurchaseOrdersToCommitments: () => number;
  totalLiquidityUSD: number;
  totalLiquidityBs: number;
  pendingCommitmentsUSD: number;
  pendingCommitmentsBs: number;
  projectedFreeBalanceUSD: number;
  projectedFreeBalanceBs: number;

  // Treasury Debts & Debt Payment Planning
  treasuryDebts: TreasuryDebt[];
  debtCategories: string[];
  addDebtCategory: (name: string) => { added: boolean; category: string };
  renameDebtCategory: (
    oldName: string,
    newName: string
  ) => { renamed: boolean; updatedCount: number; newCategory?: string };
  deleteDebtCategory: (name: string) => void;
  addTreasuryDebt: (data: {
    title: string;
    creditor: string;
    category: string;
    priority?: DebtPriority;
    totalAmountUSD: number;
    initialPaidUSD?: number;
    startDate?: string;
    dueDate?: string;
    isPersonalOwnerLoan?: boolean;
    linkedPersonalAccountId?: string;
    linkedPersonalAccountName?: string;
    notes?: string;
    paymentPlan?: DebtPaymentPlan;
  }) => TreasuryDebt;
  updateTreasuryDebt: (
    id: string,
    updates: Partial<Omit<TreasuryDebt, 'id' | 'debtNumber' | 'createdAt'>>
  ) => TreasuryDebt | null;
  deleteTreasuryDebt: (id: string) => void;
  saveDebtPaymentPlan: (debtId: string, plan: DebtPaymentPlan) => TreasuryDebt | null;
  recordDebtPayment: (
    debtId: string,
    data: {
      date: string;
      amountInput: number;
      inputCurrency?: 'USD' | 'BS' | 'USDT';
      bcvRate?: number;
      accountId: string;
      installmentId?: string;
      reference?: string;
      notes?: string;
      syncToExpense?: boolean;
    }
  ) => {
    debt: TreasuryDebt;
    payment: DebtPaymentRecord;
    movement: TreasuryMovement;
    account: TreasuryAccount;
    personalCreditAccount?: TreasuryAccount;
    personalCreditMovement?: TreasuryMovement;
    expense?: BusinessExpense;
  } | null;
  scheduleDebtInstallmentToCommitments: (
    debtId: string,
    installmentId: string
  ) => TreasuryCommitment | null;
  totalPendingDebtsUSD: number;
  totalPendingDebtsBs: number;

  // Personal Owner Accounts & Movements (Excluidos de la Tesorería del Negocio)
  personalAccountsTotalUSD: number;
  personalAccountsTotalBs: number;
  recordPersonalPayrollPayment: (data: {
    date: string;
    sourceAccountId: string;
    targetPersonalAccountId: string;
    commitmentId?: string;
    amountInput: number;
    inputCurrency?: 'USD' | 'BS' | 'USDT';
    bcvRate?: number;
    description?: string;
    reference?: string;
    notes?: string;
    syncToExpense?: boolean;
  }) => {
    businessMovement: TreasuryMovement;
    personalMovement: TreasuryMovement;
    sourceAccount: TreasuryAccount;
    personalAccount: TreasuryAccount;
    expense?: BusinessExpense;
    updatedCommitment?: TreasuryCommitment;
  } | null;
  updatePersonalPayrollPayment: (
    personalMovementId: string,
    data: {
      date: string;
      sourceAccountId: string;
      targetPersonalAccountId: string;
      amountInput: number;
      inputCurrency?: 'USD' | 'BS' | 'USDT';
      bcvRate?: number;
      description?: string;
      reference?: string;
      notes?: string;
      syncToExpense?: boolean;
    }
  ) => {
    personalMovement: TreasuryMovement;
    businessMovement?: TreasuryMovement;
    sourceAccount?: TreasuryAccount;
    personalAccount: TreasuryAccount;
    expense?: BusinessExpense;
  } | null;
  recordBusinessPaymentFromPersonalAccount: (data: {
    date: string;
    personalAccountId: string;
    amountInput: number;
    inputCurrency?: 'USD' | 'BS' | 'USDT';
    bcvRate?: number;
    concept: string;
    payee?: string;
    expenseCategory?: string;
    commitmentId?: string;
    targetDebtId?: string;
    debtPriority?: DebtPriority;
    debtDueDate?: string;
    reference?: string;
    notes?: string;
    syncToExpense?: boolean;
  }) => {
    personalMovement: TreasuryMovement;
    personalAccount: TreasuryAccount;
    debt: TreasuryDebt;
    expense?: BusinessExpense;
    updatedCommitment?: TreasuryCommitment;
  } | null;
  recordPersonalDirectMovement: (data: {
    date: string;
    accountId: string;
    type: 'INGRESO' | 'GASTO';
    category: string;
    description: string;
    amountInput: number;
    inputCurrency?: 'USD' | 'BS' | 'USDT';
    bcvRate?: number;
    incomeSource?: string;
    counterpartyName?: string;
    reference?: string;
    notes?: string;
  }) => {
    movement: TreasuryMovement;
    account: TreasuryAccount;
  } | null;
  syncBusinessValeToPersonalAccount: (data: {
    personalAccountId: string;
    valeExpenseId?: string;
    valeMovementId?: string;
    date: string;
    amountUSD: number;
    amountBs?: number;
    bcvRate?: number;
    description: string;
    sourceAccountId?: string;
    sourceAccountName?: string;
    reference?: string;
    notes?: string;
  }) => {
    movement: TreasuryMovement;
    account: TreasuryAccount;
    alreadySynced: boolean;
  } | null;
  recordValeFromBusinessToPersonalAccount: (data: {
    date: string;
    sourceAccountId: string;
    targetPersonalAccountId: string;
    commitmentId?: string;
    amountInput: number;
    inputCurrency?: 'USD' | 'BS' | 'USDT';
    bcvRate?: number;
    beneficiary: string;
    description: string;
    reference?: string;
    notes?: string;
  }) => {
    businessMovement: TreasuryMovement;
    personalMovement: TreasuryMovement;
    sourceAccount: TreasuryAccount;
    personalAccount: TreasuryAccount;
    expense?: BusinessExpense;
    updatedCommitment?: TreasuryCommitment;
  } | null;

  // POS Daily Open Accounts ("Abrir Cuenta" para talleres vecinos)
  openAccounts: OpenAccount[];
  openCustomerAccount: (data: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    customerDocument?: string;
    workshopName?: string;
    motorcycleInfo?: string;
    notes?: string;
    items: SaleItem[];
  }) => OpenAccount;
  addItemsToOpenAccount: (
    accountId: string,
    items: SaleItem[],
    note?: string
  ) => OpenAccount | null;
  updateOpenAccountItem: (
    accountId: string,
    entryId: string,
    updates: { quantity?: number; unitPrice?: number }
  ) => OpenAccount | null;
  removeOpenAccountItem: (accountId: string, entryId: string) => OpenAccount | null;
  updateOpenAccountMeta: (
    accountId: string,
    updates: {
      customerName?: string;
      customerPhone?: string;
      customerDocument?: string;
      workshopName?: string;
      motorcycleInfo?: string;
      notes?: string;
    }
  ) => OpenAccount | null;
  cancelOpenAccount: (accountId: string) => boolean;
  settleOpenAccount: (
    accountId: string,
    settlement: {
      paymentType: SalePaymentType;
      paymentMethod: PaymentMethod;
      pagoMovilAccount?: PagoMovilAccountOption;
      paymentSplits?: SalePaymentSplit[];
      discount?: number;
      notes?: string;
      creditDays?: number;
      creditDueDate?: string;
      creditPaidAmount?: number;
      creditPaidAmountBs?: number;
      creditInitialPaymentCurrency?: PaymentCurrencyMode;
      hasShipping?: boolean;
      shippingCostUSD?: number;
      shippingCostBs?: number;
      shippingCurrencyMode?: PaymentCurrencyMode;
      shippingState?: string;
      shippingAgency?: string;
      shippingNotes?: string;
    }
  ) => Sale | null;

  // Admin Pending Tasks & Scheduled Reminders (Tareas Pendientes)
  adminTasks: AdminTask[];
  addAdminTask: (
    data: Omit<AdminTask, 'id' | 'status' | 'createdAt' | 'updatedAt'> & {
      status?: AdminTaskStatus;
    }
  ) => AdminTask;
  updateAdminTask: (taskId: string, updates: Partial<AdminTask>) => AdminTask | null;
  toggleAdminTaskStatus: (taskId: string, completedBy?: string) => AdminTask | null;
  markAdminTaskNotified: (taskId: string, kind: 'assigned' | 'preReminder') => void;
  deleteAdminTask: (taskId: string) => boolean;

  // Modals & UI triggers
  selectedInvoice: Sale | null;
  setSelectedInvoice: (sale: Sale | null) => void;
  whatsappModalData: {
    title: string;
    message: string;
    url: string;
    phone: string;
    recipientName: string;
    primaryLabel?: string;
    isTechnician?: boolean;
    isSupplier?: boolean;
    sale?: Sale;
    serviceOrder?: ServiceOrder;
    technicianPayout?: TechnicianPayout;
    purchaseOrder?: PurchaseOrder;
    customerHistoryReport?: {
      customer: Customer;
      sales: Sale[];
      serviceOrders: ServiceOrder[];
    };
    pdfFileName?: string;
    secondaryNotification?: {
      label: string;
      title: string;
      message: string;
      url: string;
      phone: string;
      recipientName: string;
      isTechnician?: boolean;
    };
  } | null;
  setWhatsappModalData: (data: {
    title: string;
    message: string;
    url: string;
    phone: string;
    recipientName: string;
    primaryLabel?: string;
    isTechnician?: boolean;
    isSupplier?: boolean;
    sale?: Sale;
    serviceOrder?: ServiceOrder;
    technicianPayout?: TechnicianPayout;
    purchaseOrder?: PurchaseOrder;
    customerHistoryReport?: {
      customer: Customer;
      sales: Sale[];
      serviceOrders: ServiceOrder[];
    };
    pdfFileName?: string;
    secondaryNotification?: {
      label: string;
      title: string;
      message: string;
      url: string;
      phone: string;
      recipientName: string;
      isTechnician?: boolean;
    };
  } | null) => void;

  // Admin Sidebar Collapsible State
  isAdminSidebarCollapsed: boolean;
  setIsAdminSidebarCollapsed: (collapsed: boolean) => void;
  toggleAdminSidebar: () => void;
  isAdminMobileMenuOpen: boolean;
  setIsAdminMobileMenuOpen: (open: boolean) => void;

  // User Authentication & Roles (ADMIN / EMPLEADO / CLIENTE)
  currentUser: AppUser | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isEmployee: boolean;
  isStaff: boolean;
  canAccessView: (view: AppView) => boolean;
  getDefaultStaffView: (user?: AppUser | null) => AppView;
  isAuthModalOpen: boolean;
  authModalTab: 'login' | 'register';
  openAuthModal: (tab?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  login: (identifier: string, password: string) => Promise<{ success: boolean; user?: AppUser; error?: string }>;
  register: (userData: { name: string; documentId: string; phone: string; email?: string; password: string }) => Promise<{ success: boolean; user?: AppUser; error?: string }>;
  changeAdminPassword: (currentPassword: string, newPassword: string, confirmPassword: string) => Promise<{ success: boolean; error?: string; user?: AppUser }>;
  resetAdminPassword: (params: {
    email: string;
    documentId: string;
    phone: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ success: boolean; error?: string; user?: AppUser }>;
  isChangePasswordModalOpen: boolean;
  setIsChangePasswordModalOpen: (open: boolean) => void;
  logout: () => void;

  // Staff Accounts, Attendance & Internal Notifications
  staffUsers: AppUser[];
  createStaffUser: (data: {
    name: string;
    username: string;
    documentId: string;
    phone: string;
    email?: string;
    position: string;
    password: string;
    allowedModules: AdminModuleId[];
    scheduledStartTime: string;
    scheduledEndTime?: string;
    lateToleranceMinutes?: number;
    monthlySalaryUSD?: number;
    weeklySalaryUSD?: number;
    workHoursPerMonth?: number;
    monthlySalesGoalUSD?: number;
    linkedTechnicianId?: string;
    notes?: string;
    active?: boolean;
  }) => Promise<{ success: boolean; user?: AppUser; error?: string }>;
  updateStaffUser: (
    userId: string,
    updates: Partial<Omit<AppUser, 'id' | 'role' | 'passwordHash'>>,
    newPassword?: string
  ) => Promise<{ success: boolean; user?: AppUser; error?: string }>;
  deleteStaffUser: (userId: string) => boolean;

  staffAttendance: StaffAttendanceRecord[];
  todayUserAttendance: StaffAttendanceRecord | null;
  recordStaffCheckIn: (
    targetUser: AppUser,
    source?: 'AUTO_LOGIN' | 'MANUAL_STAFF' | 'ADMIN',
    customTimeHHMM?: string,
    notes?: string
  ) => StaffAttendanceRecord;
  recordStaffCheckOut: (userIdOrAttendanceId: string, customTimeHHMM?: string) => StaffAttendanceRecord | null;
  upsertStaffAttendance: (data: {
    id?: string;
    userId: string;
    date: string;
    checkInTime?: string;
    checkOutTime?: string;
    punctualityStatus?: AttendancePunctualityStatus;
    deductionExcused?: boolean;
    notes?: string;
    checkInSource?: 'AUTO_LOGIN' | 'MANUAL_STAFF' | 'ADMIN';
  }) => StaffAttendanceRecord | null;
  toggleAttendanceDeductionExcused: (attendanceId: string) => StaffAttendanceRecord | null;
  settleStaffAttendanceWeek: (attendanceIds: string[], weekStart: string) => number;
  deleteStaffAttendance: (attendanceId: string) => boolean;

  staffNotifications: StaffNotification[];
  myStaffNotifications: StaffNotification[];
  unreadStaffNotificationCount: number;
  sendStaffNotification: (data: {
    recipientUserId: string; // user.id or 'ALL_STAFF'
    title: string;
    message: string;
    type?: StaffNotificationType;
    priority?: StaffNotificationPriority;
    relatedTaskId?: string;
    relatedView?: AdminModuleId;
  }) => StaffNotification[];
  markStaffNotificationRead: (notificationId: string) => void;
  markAllStaffNotificationsRead: (userId?: string) => void;
  deleteStaffNotification: (notificationId: string) => boolean;

  // Costeo / Escandallo de Forros de Asiento (Insumos, Fichas Técnicas y Lotes de Producción)
  insumosForros: Insumo[];
  fichasForros: FichaForro[];
  ordenesFabricacionForros: OrdenFabricacion[];
  materialSuppliers: string[];
  addMaterialSupplier: (supplierName: string) => { added: boolean; supplier: string };
  deleteMaterialSupplier: (supplierName: string) => void;
  addInsumo: (data: Omit<Insumo, 'id' | 'createdAt' | 'updatedAt'>) => Insumo;
  updateInsumo: (
    id: string,
    updates: Partial<Omit<Insumo, 'id'>>
  ) => { updatedInsumo: Insumo; recalculatedFichasCount: number } | null;
  adjustInsumoStock: (id: string, deltaConsumo: number) => Insumo | null;
  deleteInsumo: (id: string) => void;
  addFichaForro: (
    data: Omit<FichaForro, 'id' | 'costoTotalCalculadoUSD' | 'createdAt' | 'updatedAt'>
  ) => FichaForro;
  updateFichaForro: (
    id: string,
    updates: Partial<Omit<FichaForro, 'id'>>
  ) => FichaForro | null;
  syncFichaToProductInventory: (fichaId: string, createIfMissing?: boolean) => Product | null;
  deleteFichaForro: (id: string) => void;
  addOrdenFabricacion: (
    data: Omit<OrdenFabricacion, 'id' | 'costoTotalLoteUSD' | 'createdAt' | 'updatedAt'> & {
      costoTotalLoteUSD?: number;
      descontarMateriaPrima?: boolean;
      sumarInventarioProductos?: boolean;
      crearProductoSiNoExiste?: boolean;
    }
  ) => OrdenFabricacion | null;
  deleteOrdenFabricacion: (id: string) => void;

  // Firebase Real-time Synchronization
  isFirebaseConnected: boolean;
  firebaseSyncStatus: 'synced' | 'syncing' | 'error' | 'idle';
  syncAllToFirebase: () => Promise<{ success: boolean; count: number }>;
  firebaseConfigData: any;

  // Reset to demo data
  resetAllData: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// Lightweight localStorage keys only (products, sales, orders & images live exclusively in IndexedDB)
const STORAGE_KEYS = {
  SETTINGS: 'servimotos_settings_ve_v2',
  CUSTOMERS: 'servimotos_customers_ve_v2',
  TECHNICIANS: 'servimotos_technicians_ve_v1',
  SERVICE_COMMISSIONS: 'servimotos_service_commissions_ve_v1',
  TECH_PAYOUTS: 'servimotos_tech_payouts_ve_v1',
  SUPPLIERS: 'servimotos_suppliers_ve_v1',
  EXPENSES: 'servimotos_expenses_ve_v1',
  TREASURY_ACCOUNTS: 'servimotos_treasury_accounts_ve_v1',
  TREASURY_COMMITMENTS: 'servimotos_treasury_commitments_ve_v1',
  TREASURY_MOVEMENTS: 'servimotos_treasury_movements_ve_v1',
  TREASURY_DEBTS: 'servimotos_treasury_debts_ve_v1',
  OPEN_ACCOUNTS: 'servimotos_open_accounts_ve_v1',
  ADMIN_TASKS: 'servimotos_admin_tasks_ve_v1',
  STAFF_USERS: 'servimotos_staff_users_ve_v1',
  STAFF_ATTENDANCE: 'servimotos_staff_attendance_ve_v1',
  STAFF_NOTIFICATIONS: 'servimotos_staff_notifications_ve_v1',
  INSUMOS_FORROS: 'servimotos_insumos_forros_ve_v1',
  FICHAS_FORROS: 'servimotos_fichas_forros_ve_v1',
  ORDENES_FABRICACION_FORROS: 'servimotos_ordenes_fabricacion_forros_ve_v1',
  DEBT_CATEGORIES: 'servimotos_debt_categories_ve_v1',
  CART: 'servimotos_cart_ve_v2',
  ML_ENTRIES: 'servimotos_ml_entries_ve_v2',
  DELETED_IDS: 'servimotos_deleted_ids_v1',
  PENDING_SYNC_SALES: 'servimotos_pending_sync_sales_v1',
  PENDING_SYNC_TREASURY_MOVEMENTS: 'servimotos_pending_sync_treasury_movements_v1',
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const getInitialTrackedPhone = (): string => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return (
        params.get('trackPhone') ||
        params.get('trackMl') ||
        params.get('guia') ||
        params.get('factura') ||
        ''
      );
    }
    return '';
  };

  const getInitialPublicClientMode = (): boolean => {
    if (typeof window === 'undefined') return false;
    const path = window.location.pathname.toLowerCase();
    const search = window.location.search.toLowerCase();
    const hash = window.location.hash.toLowerCase();

    // If explicit admin route is requested in path, query, or hash
    if (
      path.includes('/admin') ||
      search.includes('admin=true') ||
      search.includes('admin=1') ||
      search.includes('vista=admin') ||
      hash.includes('admin') ||
      isAdminHashRoute(window.location.hash)
    ) {
      return false;
    }

    // Direct store routes or product deep links explicitly requested
    if (
      path.includes('mercadomotocc') ||
      path.includes('/tienda') ||
      path.includes('/catalogo') ||
      path.includes('/repuestos') ||
      path.includes('/repuesto/') ||
      path.includes('/producto/') ||
      search.includes('mercadomotocc') ||
      search.includes('tienda=mercadomotocc') ||
      search.includes('repuesto=') ||
      search.includes('producto=') ||
      hash.includes('mercadomotocc') ||
      isCatalogHashRoute(window.location.hash)
    ) {
      return true;
    }

    // Check stored preference
    try {
      const stored = sessionStorage.getItem('servimotos_client_mode');
      if (stored === 'true') return true;
      if (stored === 'false') return false;
    } catch {}

    // Public shared preview URL (ais-pre-, vercel.app or custom domain motocristoc.com) opens store if no admin route
    if (
      window.location.hostname.includes('ais-pre-') ||
      window.location.hostname.includes('vercel.app') ||
      window.location.hostname.includes('motocristoc.com')
    ) {
      return true;
    }

    // Default for developer / admin workspace: false (Admin Mode)
    return false;
  };

  // User Authentication & Roles (ADMIN / CLIENTE)
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    try {
      const stored = localStorage.getItem('servimotos_auth_user_v1');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (
          parsed &&
          typeof parsed === 'object' &&
          typeof parsed.id === 'string' &&
          typeof parsed.name === 'string' &&
          parsed.name.trim().length > 0 &&
          typeof parsed.role === 'string'
        ) {
          return parsed as AppUser;
        }
      }
    } catch {}
    return null;
  });

  const isAuthenticated = Boolean(currentUser);
  const isAdmin = currentUser?.role === 'ADMIN';
  const isEmployee = currentUser?.role === 'EMPLEADO' && currentUser?.active !== false;
  const isStaff = isAdmin || isEmployee;

  const getDefaultStaffView = (user: AppUser | null = currentUser): AppView => {
    if (!user) return 'tienda';
    if (user.role === 'ADMIN') return 'admin_dashboard';
    if (user.role === 'EMPLEADO') {
      const mods = (user.allowedModules || []).filter((m) => m !== 'admin_usuarios');
      return mods.length > 0 ? mods[0] : 'admin_tareas';
    }
    return 'tienda';
  };

  const canUserAccessView = (user: AppUser | null, view: AppView): boolean => {
    if (!view.startsWith('admin_')) return true;
    if (!user) return false;
    if (user.role === 'ADMIN') return true;
    if (user.role === 'EMPLEADO' && user.active !== false) {
      if (view === 'admin_usuarios' || view === 'admin_rentabilidad') return false;
      const mods = user.allowedModules || [];
      return mods.includes(view as AdminModuleId);
    }
    return false;
  };

  const canAccessView = (view: AppView): boolean => canUserAccessView(currentUser, view);

  const syncBrowserHashForView = (
    view: AppView,
    mode: 'push' | 'replace' = 'push',
    basePath?: string
  ) => {
    if (typeof window === 'undefined') return;
    const nextHash = getHashForAdminView(view);
    const currentHash = window.location.hash || '';
    const pathname = basePath !== undefined ? basePath : window.location.pathname;
    const search = basePath !== undefined ? '' : window.location.search;
    try {
      if (nextHash) {
        const targetUrl = buildUrlWithHash(nextHash, pathname, search);
        const currentUrl = `${window.location.pathname}${window.location.search}${currentHash}`;
        if (currentUrl.toLowerCase() === targetUrl.toLowerCase()) return;
        if (mode === 'replace') {
          window.history.replaceState(null, '', targetUrl);
        } else {
          window.history.pushState(null, '', targetUrl);
        }
      } else if (currentHash && isAdminHashRoute(currentHash)) {
        const targetUrl = buildUrlWithHash(null, window.location.pathname, window.location.search);
        window.history.replaceState(null, '', targetUrl);
      }
    } catch {}
  };

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register'>('login');
  const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState(false);

  const openAuthModal = (tab: 'login' | 'register' = 'login') => {
    setAuthModalTab(tab);
    setIsAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setIsAuthModalOpen(false);
  };

  // Ref for auto check-in hook wired after staffAttendance state is initialized
  const autoCheckInOnLoginRef = useRef<((user: AppUser) => void) | null>(null);
  // Preserves a requested admin hash route (e.g. #pos) while awaiting login
  const pendingAdminRouteRef = useRef<AppView | null>(
    typeof window !== 'undefined' ? parseHashToAdminView(window.location.hash) : null
  );
  const didPromptHashAuthRef = useRef<boolean>(false);

  const applyAuthenticatedUser = (user: AppUser) => {
    const cleanUser: AppUser = {
      id: user.id,
      name: user.name,
      username: user.username,
      documentId: user.documentId,
      phone: user.phone,
      email: user.email,
      role: user.role,
      position: user.position,
      active: user.active !== false,
      allowedModules: Array.isArray(user.allowedModules) ? user.allowedModules : undefined,
      scheduledStartTime: user.scheduledStartTime,
      scheduledEndTime: user.scheduledEndTime,
      lateToleranceMinutes: user.lateToleranceMinutes,
      monthlySalesGoalUSD: user.monthlySalesGoalUSD,
      linkedTechnicianId: user.linkedTechnicianId,
      notes: user.notes,
      lastLoginAt: new Date().toISOString(),
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      hasCustomPassword: Boolean(user.hasCustomPassword),
      passwordUpdatedAt: user.passwordUpdatedAt,
    };
    setCurrentUser(cleanUser);
    try {
      safeSetStorageItem('servimotos_auth_user_v1', JSON.stringify(cleanUser));
    } catch {}

    if (cleanUser.role === 'ADMIN' || cleanUser.role === 'EMPLEADO') {
      const requestedView =
        pendingAdminRouteRef.current ||
        (typeof window !== 'undefined' ? parseHashToAdminView(window.location.hash) : null);
      pendingAdminRouteRef.current = null;
      const nextView =
        requestedView && canUserAccessView(cleanUser, requestedView)
          ? requestedView
          : getDefaultStaffView(cleanUser);
      setIsPublicClientMode(false);
      _setCurrentView(nextView);
      syncBrowserHashForView(nextView, 'push');
      if (cleanUser.role === 'EMPLEADO') {
        queueMicrotask(() => {
          autoCheckInOnLoginRef.current?.(cleanUser);
        });
      }
    } else {
      setIsPublicClientMode(true);
      if (cleanUser.phone) {
        setTrackedPhone(cleanUser.phone);
      }
    }
    return cleanUser;
  };

  const login = async (identifier: string, password: string) => {
    const trimmedId = identifier.trim();
    const cleanInput = trimmedId.toLowerCase();
    const cleanNumbers = trimmedId.replace(/\D/g, '');
    const isAdminAttempt = isOwnerAdminIdentifier(trimmedId);

    // Fetch latest shared credential records from Firestore so Dev and Published apps stay in sync
    let cloudAdminUser: AppUser | null = null;
    let cloudStaffUser: AppUser | null = null;
    try {
      if (isAdminAttempt) {
        cloudAdminUser = await fetchAdminUserFromFirestore();
      } else {
        const remoteUsers = await fetchUsersFromFirestore();
        const combinedPool = [...remoteUsers, ...staffUsersRef.current];
        cloudStaffUser =
          combinedPool.find((u) => {
            if (u.role !== 'EMPLEADO') return false;
            const uUser = (u.username || '').trim().toLowerCase();
            const uEmail = (u.email || '').trim().toLowerCase();
            const uPhone = (u.phone || '').replace(/\D/g, '');
            const uDoc = (u.documentId || '').replace(/\D/g, '');
            if (uUser && uUser === cleanInput) return true;
            if (uEmail && uEmail === cleanInput) return true;
            if (cleanNumbers && uPhone && uPhone === cleanNumbers) return true;
            if (cleanNumbers && uDoc && uDoc === cleanNumbers) return true;
            return false;
          }) || null;
      }
    } catch {
      cloudAdminUser = null;
      cloudStaffUser = null;
    }

    let serverError: string | null = null;
    let serverUnavailable = false;

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: trimmedId,
          password,
          cloudAdminUser: isAdminAttempt ? cloudAdminUser : undefined,
          cloudStaffUser: !isAdminAttempt ? cloudStaffUser : undefined,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        serverUnavailable = true;
      } else {
        const data = await res.json();
        if (res.ok && data.success && data.user) {
          const cleanUser = applyAuthenticatedUser(data.user);

          // Ensure Firestore holds the latest custom PBKDF2 admin hash across environments
          if (
            cleanUser.role === 'ADMIN' &&
            data.cloudSyncHash &&
            (!cloudAdminUser?.passwordHash || cloudAdminUser.passwordHash !== data.cloudSyncHash)
          ) {
            syncUserToFirestore({
              ...cleanUser,
              passwordHash: data.cloudSyncHash,
            }).catch(() => {});
          }

          return { success: true, user: cleanUser };
        }
        if (res.status >= 500 || res.status === 404) {
          serverUnavailable = true;
        }
        serverError = data?.error || 'Credenciales inválidas';
      }
    } catch {
      serverUnavailable = true;
    }

    // Fallback 1: verify owner admin credentials directly against shared Firestore + Web Crypto PBKDF2
    if (isAdminAttempt) {
      const targetAdmin = cloudAdminUser || DEFAULT_ADMIN_PROFILE;
      let validInCloud = false;

      if (targetAdmin.hasCustomPassword && targetAdmin.passwordHash) {
        validInCloud = await verifyPasswordClient(password, targetAdmin.passwordHash);
      } else if (!targetAdmin.hasCustomPassword) {
        validInCloud = DEFAULT_ADMIN_FALLBACK_PASSWORDS.includes(password);
      }

      if (validInCloud && (serverUnavailable || cloudAdminUser?.hasCustomPassword)) {
        const cleanUser = applyAuthenticatedUser(targetAdmin);
        return { success: true, user: cleanUser };
      }

      if (serverUnavailable) {
        return {
          success: false,
          error: targetAdmin.hasCustomPassword
            ? 'Contraseña incorrecta. Verifica mayúsculas/minúsculas o usa "Restablecer clave de Administrador".'
            : 'Contraseña incorrecta. En este dominio aún no hay clave personalizada sincronizada: prueba con "admin" o usa "Restablecer clave de Administrador".',
        };
      }
    }

    // Fallback 2: verify employee account directly against Firestore / local staff list via PBKDF2
    if (!isAdminAttempt && cloudStaffUser) {
      if (cloudStaffUser.active === false) {
        return {
          success: false,
          error: 'Esta cuenta de trabajador está desactivada. Contacta al administrador.',
        };
      }
      if (cloudStaffUser.passwordHash) {
        const validStaff = await verifyPasswordClient(password, cloudStaffUser.passwordHash);
        if (validStaff) {
          const cleanUser = applyAuthenticatedUser(cloudStaffUser);
          return { success: true, user: cleanUser };
        }
        if (serverUnavailable) {
          return { success: false, error: 'Contraseña incorrecta. Verifica tus datos con el administrador.' };
        }
      }
    }

    return {
      success: false,
      error: serverError || 'No se pudo conectar con el servidor de autenticación.',
    };
  };

  const register = async (userData: {
    name: string;
    documentId: string;
    phone: string;
    email?: string;
    password: string;
  }) => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData),
      });
      const data = await res.json();
      if (res.ok && data.success && data.user) {
        setCurrentUser(data.user);
        try {
          safeSetStorageItem('servimotos_auth_user_v1', JSON.stringify(data.user));
        } catch {}

        setIsPublicClientMode(true);
        if (data.user.phone) {
          setTrackedPhone(data.user.phone);
        }
        return { success: true, user: data.user };
      }
      return { success: false, error: data.error || 'No se pudo crear la cuenta' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Error de conexión' };
    }
  };

  const changeAdminPassword = async (
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ): Promise<{ success: boolean; error?: string; user?: AppUser }> => {
    if (!currentPassword) {
      return { success: false, error: 'Ingresa tu clave administrativa actual.' };
    }
    if (!newPassword || newPassword.trim().length < 4) {
      return { success: false, error: 'La nueva clave debe tener al menos 4 caracteres.' };
    }
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return { success: false, error: 'La nueva clave y su confirmación no coinciden.' };
    }

    let cloudAdminUser: AppUser | null = null;
    try {
      cloudAdminUser = await fetchAdminUserFromFirestore();
    } catch {
      cloudAdminUser = null;
    }

    let serverUnavailable = false;
    let serverError: string | null = null;

    try {
      const res = await fetch('/api/auth/change-admin-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
          cloudAdminUser,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        serverUnavailable = true;
      } else {
        const data = await res.json();
        if (res.ok && data.success && data.user) {
          const cleanUser = applyAuthenticatedUser(data.user);
          // Persist PBKDF2 hash in Firestore so Dev and Published URLs update immediately
          const hashToStore = data.passwordHash || (await hashPasswordClient(newPassword));
          await syncUserToFirestore({
            ...cleanUser,
            passwordHash: hashToStore,
          }).catch(() => {});
          return { success: true, user: cleanUser };
        }
        if (res.status >= 500 || res.status === 404) {
          serverUnavailable = true;
        }
        serverError = data?.error || 'No se pudo cambiar la clave administrativa.';
      }
    } catch {
      serverUnavailable = true;
    }

    // Fallback when API endpoint is unavailable (e.g. static published environment)
    if (serverUnavailable) {
      const targetAdmin = cloudAdminUser || DEFAULT_ADMIN_PROFILE;
      const isCurrentValid =
        targetAdmin.hasCustomPassword && targetAdmin.passwordHash
          ? await verifyPasswordClient(currentPassword, targetAdmin.passwordHash)
          : DEFAULT_ADMIN_FALLBACK_PASSWORDS.includes(currentPassword);

      if (!isCurrentValid) {
        return {
          success: false,
          error: 'La clave actual es incorrecta. Verifícala e intenta de nuevo.',
        };
      }

      const nowIso = new Date().toISOString();
      const newHash = await hashPasswordClient(newPassword);
      const updatedUser: AppUser = {
        ...DEFAULT_ADMIN_PROFILE,
        ...(cloudAdminUser || {}),
        id: 'usr-admin-1',
        role: 'ADMIN',
        hasCustomPassword: true,
        passwordUpdatedAt: nowIso,
      };
      await syncUserToFirestore({
        ...updatedUser,
        passwordHash: newHash,
      });
      const cleanUser = applyAuthenticatedUser(updatedUser);
      return { success: true, user: cleanUser };
    }

    return {
      success: false,
      error: serverError || 'No se pudo cambiar la clave administrativa.',
    };
  };

  const resetAdminPassword: AppContextType['resetAdminPassword'] = async ({
    email,
    documentId,
    phone,
    newPassword,
    confirmPassword,
  }) => {
    if (!newPassword || newPassword.trim().length < 4) {
      return { success: false, error: 'La nueva clave debe tener al menos 4 caracteres.' };
    }
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return { success: false, error: 'La nueva clave y su confirmación no coinciden.' };
    }

    const identityCheck = verifyOwnerRecoveryIdentity(
      email,
      documentId,
      phone,
      settingsRef.current
    );
    if (!identityCheck.valid) {
      return {
        success: false,
        error: identityCheck.reason || 'Los datos de verificación del propietario no coinciden.',
      };
    }

    let cloudAdminUser: AppUser | null = null;
    try {
      cloudAdminUser = await fetchAdminUserFromFirestore();
    } catch {
      cloudAdminUser = null;
    }

    let serverHash: string | undefined;
    let serverUser: AppUser | undefined;

    try {
      const res = await fetch('/api/auth/reset-admin-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          documentId,
          phone,
          newPassword,
          confirmPassword,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (res.ok && data.success && data.user) {
          serverHash = data.passwordHash;
          serverUser = data.user;
        }
      }
    } catch {
      // Static deployments (e.g. Vercel / custom domain) do not host /api/auth/* — handled directly via Firestore below
    }

    const nowIso = new Date().toISOString();
    const hashToStore = serverHash || (await hashPasswordClient(newPassword));
    const updatedUser: AppUser = {
      ...DEFAULT_ADMIN_PROFILE,
      ...(cloudAdminUser || {}),
      ...(serverUser || {}),
      id: 'usr-admin-1',
      role: 'ADMIN',
      hasCustomPassword: true,
      passwordUpdatedAt: nowIso,
    };

    try {
      await syncUserToFirestore({
        ...updatedUser,
        passwordHash: hashToStore,
      });
    } catch {
      // Even if offline briefly, local session will still authenticate and retry on next sync
    }

    const cleanUser = applyAuthenticatedUser(updatedUser);
    return { success: true, user: cleanUser };
  };

  const logout = () => {
    pendingAdminRouteRef.current = null;
    setCurrentUser(null);
    try {
      localStorage.removeItem('servimotos_auth_user_v1');
    } catch {}
    setIsPublicClientMode(true);
    _setCurrentView('tienda');
    if (typeof window !== 'undefined' && isAdminHashRoute(window.location.hash)) {
      try {
        window.history.replaceState(
          null,
          '',
          buildUrlWithHash(null, window.location.pathname, window.location.search)
        );
      } catch {}
    }
  };

  const initialPhone = getInitialTrackedPhone();
  const initialClientMode = getInitialPublicClientMode();
  const initialIsStaff =
    currentUser?.role === 'ADMIN' ||
    (currentUser?.role === 'EMPLEADO' && currentUser?.active !== false);
  const [isPublicClientMode, _setIsPublicClientMode] = useState<boolean>(() => {
    if (initialIsStaff) return initialClientMode;
    return true; // Non-admin and guest always start in public client mode
  });

  const [currentView, _setCurrentView] = useState<AppView>(() => {
    if (initialPhone) return 'consulta_cliente';
    if (typeof window !== 'undefined') {
      const path = window.location.pathname.toLowerCase();
      const search = window.location.search.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      const hashAdminView = parseHashToAdminView(window.location.hash);

      // Direct hash route to an admin module (loads immediately without passing through Resumen General)
      if (hashAdminView && initialIsStaff) {
        return canUserAccessView(currentUser, hashAdminView)
          ? hashAdminView
          : getDefaultStaffView(currentUser);
      }

      // Explicit store routes or direct product links
      if (
        !hashAdminView &&
        (path.includes('mercadomotocc') ||
          path.includes('/tienda') ||
          path.includes('/catalogo') ||
          path.includes('/repuesto/') ||
          path.includes('/producto/') ||
          search.includes('mercadomotocc') ||
          search.includes('tienda=mercadomotocc') ||
          search.includes('repuesto=') ||
          search.includes('producto=') ||
          hash.includes('mercadomotocc') ||
          isCatalogHashRoute(window.location.hash))
      ) {
        return 'tienda';
      }

      if (path.includes('consulta') || search.includes('consulta')) {
        return 'consulta_cliente';
      }

      // If logged in as staff and explicitly on admin route
      if (initialIsStaff && (path.includes('admin') || !initialClientMode)) {
        return getDefaultStaffView(currentUser);
      }

      // Default for everyone else is public store
      return 'tienda';
    }
    return 'tienda';
  });

  const [trackedPhone, setTrackedPhone] = useState<string>(() => {
    return initialPhone || currentUser?.phone || currentUser?.documentId || '';
  });

  // Views that require the full historical sales dataset; POS ('admin_pos') and Storefront ('tienda') stay lightweight
  const VIEWS_REQUIRING_FULL_SALES = useMemo(
    () =>
      new Set<AppView>([
        'admin_dashboard',
        'admin_ventas',
        'admin_cuentas_cobrar',
        'admin_clientes',
        'admin_usuarios',
        'consulta_cliente',
      ]),
    []
  );

  const [salesHistoryRequested, setSalesHistoryRequested] = useState<boolean>(() =>
    VIEWS_REQUIRING_FULL_SALES.has(currentView)
  );
  const salesHistoryRequestedRef = useRef<boolean>(salesHistoryRequested);
  const [isSalesHistoryLoaded, setIsSalesHistoryLoaded] = useState<boolean>(false);
  const salesHistoryLoadedRef = useRef<boolean>(false);
  const latestInvoiceSeqRef = useRef<number>((() => {
    try {
      const saved = parseInt(localStorage.getItem('servimotos_last_invoice_seq_v1') || '100', 10);
      return Number.isFinite(saved) && saved >= 100 ? saved : 100;
    } catch {
      return 100;
    }
  })());

  const bumpLatestInvoiceSeq = (candidate: number) => {
    if (Number.isFinite(candidate) && candidate > latestInvoiceSeqRef.current) {
      latestInvoiceSeqRef.current = candidate;
      try {
        safeSetStorageItem('servimotos_last_invoice_seq_v1', String(candidate));
      } catch {}
    }
  };

  const ensureSalesHistoryLoaded = () => {
    if (!salesHistoryRequestedRef.current) {
      salesHistoryRequestedRef.current = true;
      setSalesHistoryRequested(true);
    }
  };

  useEffect(() => {
    if (VIEWS_REQUIRING_FULL_SALES.has(currentView)) {
      ensureSalesHistoryLoaded();
    }
  }, [currentView, VIEWS_REQUIRING_FULL_SALES]);

  const setIsPublicClientMode = (mode: boolean) => {
    _setIsPublicClientMode(mode);
    try {
      sessionStorage.setItem('servimotos_client_mode', mode ? 'true' : 'false');
    } catch {}
  };

  const enterPublicStore = () => {
    pendingAdminRouteRef.current = null;
    setIsPublicClientMode(true);
    _setCurrentView('tienda');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
      try {
        window.history.pushState(null, '', '/mercadomotocc');
      } catch {}
    }
  };

  const enterAdminMode = () => {
    const hashAdminView =
      typeof window !== 'undefined' ? parseHashToAdminView(window.location.hash) : null;
    if (!isStaff) {
      if (hashAdminView) {
        pendingAdminRouteRef.current = hashAdminView;
      }
      openAuthModal('login');
      return;
    }
    const nextView =
      hashAdminView && canUserAccessView(currentUser, hashAdminView)
        ? hashAdminView
        : getDefaultStaffView(currentUser);
    setIsPublicClientMode(false);
    _setCurrentView(nextView);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
      syncBrowserHashForView(nextView, 'push');
    }
  };

  // On initial mount: prompt login when unauthenticated user opens an admin hash directly,
  // or normalize the browser URL hash to the active admin module slug for staff.
  useEffect(() => {
    if (typeof window === 'undefined' || didPromptHashAuthRef.current) return;
    didPromptHashAuthRef.current = true;
    const hashAdminView = parseHashToAdminView(window.location.hash);
    if (hashAdminView && !isStaff) {
      pendingAdminRouteRef.current = hashAdminView;
      openAuthModal('login');
      return;
    }
    if (isStaff && currentView.startsWith('admin_')) {
      syncBrowserHashForView(currentView, 'replace');
    }
  }, []);

  // Sync popstate & hashchange (browser Back/Forward, bookmarks, direct hash edits)
  useEffect(() => {
    const handleLocationSync = () => {
      const path = window.location.pathname.toLowerCase();
      const search = window.location.search.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      const hashAdminView = parseHashToAdminView(window.location.hash);

      if (hashAdminView) {
        if (isStaff) {
          const nextView = canUserAccessView(currentUser, hashAdminView)
            ? hashAdminView
            : getDefaultStaffView(currentUser);
          setIsPublicClientMode(false);
          _setCurrentView(nextView);
          if (nextView !== hashAdminView) {
            syncBrowserHashForView(nextView, 'replace');
          }
          window.scrollTo({ top: 0, behavior: 'instant' });
        } else {
          pendingAdminRouteRef.current = hashAdminView;
          openAuthModal('login');
          _setCurrentView('tienda');
        }
        return;
      }

      const isClientPath =
        path.includes('mercadomotocc') ||
        path.includes('/tienda') ||
        path.includes('/repuesto/') ||
        path.includes('/producto/') ||
        search.includes('mercadomotocc') ||
        search.includes('repuesto=') ||
        search.includes('producto=') ||
        hash.includes('mercadomotocc') ||
        isCatalogHashRoute(window.location.hash);
      const isAdminPath =
        path.includes('admin') ||
        search.includes('admin') ||
        hash.includes('admin');

      if (isClientPath) {
        setIsPublicClientMode(true);
        _setCurrentView('tienda');
      } else if (isAdminPath) {
        if (isStaff) {
          const nextView = getDefaultStaffView(currentUser);
          setIsPublicClientMode(false);
          _setCurrentView(nextView);
          syncBrowserHashForView(nextView, 'replace');
        } else {
          openAuthModal('login');
          _setCurrentView('tienda');
        }
      }
    };

    window.addEventListener('popstate', handleLocationSync);
    window.addEventListener('hashchange', handleLocationSync);
    return () => {
      window.removeEventListener('popstate', handleLocationSync);
      window.removeEventListener('hashchange', handleLocationSync);
    };
  }, [isStaff, currentUser]);

  const setCurrentView = (view: AppView) => {
    // Non-staff users cannot access admin views
    if (view.startsWith('admin_') && !isStaff) {
      pendingAdminRouteRef.current = view;
      openAuthModal('login');
      return;
    }

    // Employees can only navigate to views authorized in their allowedModules
    if (view.startsWith('admin_') && !canAccessView(view)) {
      const fallbackView = getDefaultStaffView(currentUser);
      _setCurrentView(fallbackView);
      syncBrowserHashForView(fallbackView, 'replace');
      return;
    }

    if (view.startsWith('admin_')) {
      setIsPublicClientMode(false);
    }
    _setCurrentView(view);
    syncBrowserHashForView(view, 'push');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  };

  const publicStoreUrl = useMemo(() => {
    const origin = getPublicAppOrigin().replace(/\/+$/, '');
    return `${origin}/`;
  }, []);

  // Admin Sidebar State (Collapsible)
  const [isAdminSidebarCollapsed, setIsAdminSidebarCollapsed] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('servimotos_sidebar_collapsed');
      return stored !== null ? JSON.parse(stored) : false;
    } catch {
      return false;
    }
  });
  const [isAdminMobileMenuOpen, setIsAdminMobileMenuOpen] = useState(false);

  const toggleAdminSidebar = () => {
    setIsAdminSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        safeSetStorageItem('servimotos_sidebar_collapsed', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Settings
  const [settings, setSettings] = useState<BusinessSettings>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && typeof parsed === 'object') {
          const parsedRate = Number(parsed.bcvRate);
          return {
            ...INITIAL_SETTINGS,
            ...parsed,
            commercialName:
              typeof parsed.commercialName === 'string' && parsed.commercialName.trim()
                ? parsed.commercialName
                : INITIAL_SETTINGS.commercialName,
            address:
              typeof parsed.address === 'string' ? parsed.address : INITIAL_SETTINGS.address,
            city: typeof parsed.city === 'string' ? parsed.city : INITIAL_SETTINGS.city,
            state: typeof parsed.state === 'string' ? parsed.state : INITIAL_SETTINGS.state,
            phone: typeof parsed.phone === 'string' ? parsed.phone : INITIAL_SETTINGS.phone,
            whatsapp:
              typeof parsed.whatsapp === 'string' ? parsed.whatsapp : INITIAL_SETTINGS.whatsapp,
            bcvRate:
              Number.isFinite(parsedRate) && parsedRate > 0
                ? parsedRate
                : INITIAL_SETTINGS.bcvRate,
            bankDetails: {
              ...INITIAL_SETTINGS.bankDetails,
              ...(parsed.bankDetails && typeof parsed.bankDetails === 'object'
                ? parsed.bankDetails
                : {}),
            },
          };
        }
      }
      return INITIAL_SETTINGS;
    } catch {
      return INITIAL_SETTINGS;
    }
  });

  // Sync Cloudinary unsigned upload configuration from settings into storageService
  useEffect(() => {
    setCloudinaryRuntimeConfig({
      cloudName: settings.cloudinaryCloudName,
      uploadPreset: settings.cloudinaryUploadPreset,
    });
  }, [settings.cloudinaryCloudName, settings.cloudinaryUploadPreset]);

  // Track latest verified live BCV sync in this session so stale server/Firestore snapshots never overwrite it
  const latestLiveBcvRef = useRef<{
    rate: number;
    date?: string;
    valueDateISO?: string;
    source: string;
    lastUpdated: string;
    syncedAtISO: string;
    isDirectOfficial?: boolean;
  } | null>(null);
  const lastBcvCheckAtRef = useRef<number>(0);

  const applyFreshBcvIfNewer = (
    incoming: BusinessSettings,
    prev: BusinessSettings
  ): { merged: BusinessSettings; shouldPushLiveToCloud: boolean } => {
    const live = latestLiveBcvRef.current;
    const incomingDateISO = extractBcvValueDateISO(
      incoming.bcvOfficialDate,
      incoming.bcvValueDateISO
    );
    const prevDateISO = extractBcvValueDateISO(prev.bcvOfficialDate, prev.bcvValueDateISO);
    const liveDateISO = live
      ? extractBcvValueDateISO(live.date, live.valueDateISO)
      : null;

    const incomingTs = incoming.bcvSyncedAtISO ? Date.parse(incoming.bcvSyncedAtISO) : 0;
    const prevTs = prev.bcvSyncedAtISO ? Date.parse(prev.bcvSyncedAtISO) : 0;
    const liveTs = live?.syncedAtISO ? Date.parse(live.syncedAtISO) : 0;

    // 1. Live direct bcv.org.ve result with newer Fecha Valor (or newer timestamp for same date) ALWAYS wins
    if (live && live.rate > 0) {
      const liveHasNewerValueDate =
        liveDateISO !== null && (!incomingDateISO || liveDateISO > incomingDateISO);
      const liveSameDayAndNewerOrDirect =
        (!liveDateISO || !incomingDateISO || liveDateISO === incomingDateISO) &&
        (liveTs > incomingTs ||
          (Boolean(live.isDirectOfficial) && !isDirectBcvSource(incoming.bcvSource)));

      if (liveHasNewerValueDate || liveSameDayAndNewerOrDirect) {
        const differsFromIncoming =
          Math.abs((Number(incoming.bcvRate) || 0) - live.rate) >= 0.005 ||
          (live.date && incoming.bcvOfficialDate !== live.date) ||
          (liveDateISO !== null && incoming.bcvValueDateISO !== liveDateISO);
        return {
          merged: {
            ...incoming,
            bcvRate: live.rate,
            bcvOfficialDate: live.date || incoming.bcvOfficialDate,
            bcvValueDateISO: liveDateISO || incoming.bcvValueDateISO,
            bcvSource: live.source,
            bcvLastUpdated: live.lastUpdated,
            bcvSyncedAtISO: live.syncedAtISO,
          },
          shouldPushLiveToCloud: Boolean(differsFromIncoming),
        };
      }
    }

    // 2. Previous local state with strictly newer official Fecha Valor (or newer timestamp for same date) wins
    const prevHasNewerValueDate =
      prevDateISO !== null && (!incomingDateISO || prevDateISO > incomingDateISO);
    const prevSameDayNewerTs =
      (!prevDateISO || !incomingDateISO || prevDateISO === incomingDateISO) &&
      prevTs > incomingTs;

    if ((prevHasNewerValueDate || prevSameDayNewerTs) && Number(prev.bcvRate) > 0) {
      return {
        merged: {
          ...incoming,
          bcvRate: prev.bcvRate,
          bcvOfficialDate: prev.bcvOfficialDate || incoming.bcvOfficialDate,
          bcvValueDateISO: prevDateISO || incoming.bcvValueDateISO,
          bcvSource: prev.bcvSource || incoming.bcvSource,
          bcvLastUpdated: prev.bcvLastUpdated || incoming.bcvLastUpdated,
          bcvSyncedAtISO: prev.bcvSyncedAtISO,
        },
        shouldPushLiveToCloud: Boolean(prevHasNewerValueDate),
      };
    }

    return { merged: incoming, shouldPushLiveToCloud: false };
  };

const DEMO_PRODUCT_IDS = new Set([
  'prod-1', 'prod-2', 'prod-3', 'prod-4', 'prod-5', 'prod-6',
  'prod-7', 'prod-8', 'prod-9', 'prod-10', 'prod-11', 'prod-12'
]);
const DEMO_CUSTOMER_IDS = new Set(['cust-1', 'cust-2', 'cust-3']);
const DEMO_CUSTOMER_NAMES = new Set([
  'carlos andrés rodríguez',
  'carlos andres rodriguez',
  'valentina gómez pineda',
  'valentina gomez pineda',
  'javier mantilla silva'
]);
const DEMO_SALE_IDS = new Set<string>(['sale-102', 'sale-103']);
const DEMO_SERVICE_ORDER_IDS = new Set(['ord-1', 'ord-2', 'ord-3']);
const DEMO_ONLINE_ORDER_IDS = new Set(['ord-onl-1', 'ord-onl-2']);

  // Tombstones for permanently deleted records across devices & refreshes
  const [deletedIds, setDeletedIds] = useState<DeletedIdsMap>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.DELETED_IDS);
      if (stored) {
        return mergeDeletedMaps(JSON.parse(stored), { sales: ['sale-102', 'sale-103'] });
      }
    } catch {}
    return { ...EMPTY_DELETED_IDS, sales: ['sale-102', 'sale-103'] };
  });
  const deletedIdsRef = useRef<DeletedIdsMap>(deletedIds);
  const deletedIdsReadyResolveRef = useRef<(() => void) | null>(null);
  const deletedIdsReadyPromiseRef = useRef<Promise<void> | null>(null);
  if (!deletedIdsReadyPromiseRef.current) {
    deletedIdsReadyPromiseRef.current = new Promise<void>((resolve) => {
      deletedIdsReadyResolveRef.current = resolve;
    });
  }
  const resolveDeletedIdsReady = () => {
    if (deletedIdsReadyResolveRef.current) {
      const resolve = deletedIdsReadyResolveRef.current;
      deletedIdsReadyResolveRef.current = null;
      resolve();
    }
  };
  const waitForDeletedIdsReady = (timeoutMs = 4000): Promise<void> => {
    const ready = deletedIdsReadyPromiseRef.current;
    if (!ready) return Promise.resolve();
    return Promise.race([
      ready,
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  };
  const lastRemoteDeletedIdsRef = useRef<DeletedIdsMap | null>(null);
  const pendingTombstonePushRef = useRef<boolean>(false);
  const inFlightTombstoneKeysRef = useRef<Set<string>>(new Set());
  const pendingTombstoneSaleDeletesRef = useRef<Set<string>>(new Set());
  const pendingTombstoneMovementDeletesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    deletedIdsRef.current = deletedIds;
    try {
      safeSetStorageItem(STORAGE_KEYS.DELETED_IDS, JSON.stringify(deletedIds));
    } catch {}
  }, [deletedIds]);

  const recordDeleted = (category: keyof DeletedIdsMap, ids: string[]) => {
    const cleanIds = ids.filter(Boolean);
    if (cleanIds.length === 0) return;
    const next = mergeDeletedMaps(deletedIdsRef.current, { [category]: cleanIds });
    deletedIdsRef.current = next;
    setDeletedIds(next);
    try {
      safeSetStorageItem(STORAGE_KEYS.DELETED_IDS, JSON.stringify(next));
    } catch {}
    pendingTombstonePushRef.current = true;
    recordDeletedIdsInFirestore(category, cleanIds).catch((err) => {
      console.warn('Firestore tombstone sync error:', err);
      pendingTombstonePushRef.current = true;
      schedulePendingSyncRetry();
    });
  };

  // Products (cached exclusively in IndexedDB, never localStorage)
  const [products, setProducts] = useState<Product[]>(() => INITIAL_PRODUCTS);

  // Customers
  const [customers, setCustomers] = useState<Customer[]>(() => {
    try {
      const deletedSet = new Set(deletedIdsRef.current.customers);
      const stored = localStorage.getItem(STORAGE_KEYS.CUSTOMERS);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (!Array.isArray(parsed)) return INITIAL_CUSTOMERS;
        const filtered = (parsed as Customer[]).filter(
          (c) =>
            c &&
            typeof c === 'object' &&
            typeof c.id === 'string' &&
            !DEMO_CUSTOMER_IDS.has(c.id) &&
            !deletedSet.has(c.id) &&
            !DEMO_CUSTOMER_NAMES.has((c.name || '').trim().toLowerCase())
        );
        safeSetStorageItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(filtered.length > 0 ? filtered : INITIAL_CUSTOMERS));
        return filtered.length > 0 ? filtered : INITIAL_CUSTOMERS;
      }
      return INITIAL_CUSTOMERS;
    } catch {
      return INITIAL_CUSTOMERS;
    }
  });

  // Sales (cached exclusively in IndexedDB, never localStorage)
  const [sales, setSales] = useState<Sale[]>(() => INITIAL_SALES);

  // Service Orders (cached exclusively in IndexedDB, never localStorage)
  const [serviceOrders, setServiceOrders] = useState<ServiceOrder[]>(() => []);
  const [workshopLookupRequested, setWorkshopLookupRequested] = useState<boolean>(false);
  const [isWorkshopOrdersLoaded, setIsWorkshopOrdersLoaded] = useState<boolean>(false);
  const reconciledWorkshopOrderSigRef = useRef<Map<string, string>>(new Map());
  const [customersLookupRequested, setCustomersLookupRequested] = useState<boolean>(false);
  const ensureCustomersLoaded = () => {
    setCustomersLookupRequested(true);
  };
  const ensureWorkshopLookupLoaded = () => {
    setWorkshopLookupRequested(true);
  };

  // Online Orders (cached exclusively in IndexedDB, never localStorage)
  const [onlineOrders, setOnlineOrders] = useState<OnlineOrder[]>(() => INITIAL_ONLINE_ORDERS);

  // Cart
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.CART);
      if (!stored) return [];
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed)
        ? parsed.filter(
            (item) =>
              item &&
              typeof item === 'object' &&
              item.product &&
              typeof item.product.id === 'string' &&
              Number(item.quantity) > 0
          )
        : [];
    } catch {
      return [];
    }
  });

  // MercadoLibre manual charges and payments ledger
  const [mlEntries, setMlEntries] = useState<MercadoLibreEntry[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.ML_ENTRIES);
      if (!stored) return [];
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Modals state
  const [selectedInvoice, setSelectedInvoice] = useState<Sale | null>(null);
  const [whatsappModalData, setWhatsappModalData] = useState<{
    title: string;
    message: string;
    url: string;
    phone: string;
    recipientName: string;
    primaryLabel?: string;
    isTechnician?: boolean;
    isSupplier?: boolean;
    sale?: Sale;
    serviceOrder?: ServiceOrder;
    technicianPayout?: TechnicianPayout;
    purchaseOrder?: PurchaseOrder;
    customerHistoryReport?: {
      customer: Customer;
      sales: Sale[];
      serviceOrders: ServiceOrder[];
    };
    pdfFileName?: string;
    secondaryNotification?: {
      label: string;
      title: string;
      message: string;
      url: string;
      phone: string;
      recipientName: string;
      isTechnician?: boolean;
    };
  } | null>(null);

  // Technicians, Service Commissions & Technician Payouts
  const [technicians, setTechnicians] = useState<Technician[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.technicians);
      const stored = localStorage.getItem(STORAGE_KEYS.TECHNICIANS);
      if (stored) {
        const parsed: Technician[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((t) => !delSet.has(t.id)) : [];
      }
    } catch {}
    return [];
  });

  const [serviceCommissions, setServiceCommissions] = useState<ServiceCommission[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.serviceCommissions);
      const stored = localStorage.getItem(STORAGE_KEYS.SERVICE_COMMISSIONS);
      if (stored) {
        const parsed: ServiceCommission[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((c) => !delSet.has(c.id)) : [];
      }
    } catch {}
    return [];
  });

  const [technicianPayouts, setTechnicianPayouts] = useState<TechnicianPayout[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.technicianPayouts);
      const stored = localStorage.getItem(STORAGE_KEYS.TECH_PAYOUTS);
      if (stored) {
        const parsed: TechnicianPayout[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((p) => !delSet.has(p.id)) : [];
      }
    } catch {}
    return [];
  });

  // Suppliers & Purchase Orders
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.suppliers);
      const stored = localStorage.getItem(STORAGE_KEYS.SUPPLIERS);
      if (stored) {
        const parsed: Supplier[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((s) => !delSet.has(s.id)) : [];
      }
    } catch {}
    return [];
  });

  // Purchase Orders (cached exclusively in IndexedDB, never localStorage)
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(() => []);

  // Business Expenses
  const [expenses, setExpenses] = useState<BusinessExpense[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.expenses);
      const stored = localStorage.getItem(STORAGE_KEYS.EXPENSES);
      if (stored) {
        const parsed: BusinessExpense[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((ex) => !delSet.has(ex.id)) : [];
      }
    } catch {}
    return [];
  });

  // Treasury Accounts, Commitments & Movements (raw states store both Business & Personal; exported selectors isolate them)
  const [rawTreasuryAccounts, setTreasuryAccounts] = useState<TreasuryAccount[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.treasuryAccounts);
      const stored = localStorage.getItem(STORAGE_KEYS.TREASURY_ACCOUNTS);
      if (stored) {
        const parsed: TreasuryAccount[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((acc) => !delSet.has(acc.id)) : [];
      }
    } catch {}
    return [];
  });

  const treasuryAccounts = useMemo(
    () => rawTreasuryAccounts.filter((acc) => !acc.isPersonalAccount),
    [rawTreasuryAccounts]
  );

  const personalAccounts = useMemo(
    () => rawTreasuryAccounts.filter((acc) => Boolean(acc.isPersonalAccount)),
    [rawTreasuryAccounts]
  );

  const [treasuryCommitments, setTreasuryCommitments] = useState<TreasuryCommitment[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.treasuryCommitments);
      const stored = localStorage.getItem(STORAGE_KEYS.TREASURY_COMMITMENTS);
      if (stored) {
        const parsed: TreasuryCommitment[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((cm) => !delSet.has(cm.id)) : [];
      }
    } catch {}
    return [];
  });

  const [rawTreasuryMovements, setTreasuryMovements] = useState<TreasuryMovement[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.treasuryMovements);
      const stored = localStorage.getItem(STORAGE_KEYS.TREASURY_MOVEMENTS);
      if (stored) {
        const parsed: TreasuryMovement[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((mv) => !delSet.has(mv.id)) : [];
      }
    } catch {}
    return [];
  });

  const treasuryMovements = useMemo(
    () => rawTreasuryMovements.filter((mv) => !mv.isPersonalMovement),
    [rawTreasuryMovements]
  );

  const personalMovements = useMemo(
    () => rawTreasuryMovements.filter((mv) => Boolean(mv.isPersonalMovement)),
    [rawTreasuryMovements]
  );

  const [treasuryDebts, setTreasuryDebts] = useState<TreasuryDebt[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.treasuryDebts);
      const stored = localStorage.getItem(STORAGE_KEYS.TREASURY_DEBTS);
      if (stored) {
        const parsed: TreasuryDebt[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((d) => !delSet.has(d.id)) : [];
      }
    } catch {}
    return [];
  });

  const [openAccounts, setOpenAccounts] = useState<OpenAccount[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.openAccounts);
      const stored = localStorage.getItem(STORAGE_KEYS.OPEN_ACCOUNTS);
      if (stored) {
        const parsed: OpenAccount[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((a) => !delSet.has(a.id)) : [];
      }
    } catch {}
    return [];
  });

  const [adminTasks, setAdminTasks] = useState<AdminTask[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.adminTasks);
      const stored = localStorage.getItem(STORAGE_KEYS.ADMIN_TASKS);
      if (stored) {
        const parsed: AdminTask[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((t) => !delSet.has(t.id)) : [];
      }
    } catch {}
    return [];
  });

  const [staffUsers, setStaffUsers] = useState<AppUser[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.users);
      const stored = localStorage.getItem(STORAGE_KEYS.STAFF_USERS);
      if (stored) {
        const parsed: AppUser[] = JSON.parse(stored);
        return Array.isArray(parsed)
          ? parsed.filter((u) => (u.role === 'EMPLEADO' || u.role === 'ADMIN') && !delSet.has(u.id))
          : [];
      }
    } catch {}
    return [];
  });

  const [staffAttendance, setStaffAttendance] = useState<StaffAttendanceRecord[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.staffAttendance);
      const stored = localStorage.getItem(STORAGE_KEYS.STAFF_ATTENDANCE);
      if (stored) {
        const parsed: StaffAttendanceRecord[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((a) => !delSet.has(a.id)) : [];
      }
    } catch {}
    return [];
  });

  const [staffNotifications, setStaffNotifications] = useState<StaffNotification[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.staffNotifications);
      const stored = localStorage.getItem(STORAGE_KEYS.STAFF_NOTIFICATIONS);
      if (stored) {
        const parsed: StaffNotification[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((n) => !delSet.has(n.id)) : [];
      }
    } catch {}
    return [];
  });

  const [insumosForros, setInsumosForros] = useState<Insumo[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.insumosForros);
      const stored = localStorage.getItem(STORAGE_KEYS.INSUMOS_FORROS);
      if (stored) {
        const parsed: Insumo[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((i) => !delSet.has(i.id)) : [];
      }
    } catch {}
    return [];
  });

  const [fichasForros, setFichasForros] = useState<FichaForro[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.fichasForros);
      const stored = localStorage.getItem(STORAGE_KEYS.FICHAS_FORROS);
      if (stored) {
        const parsed: FichaForro[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((f) => !delSet.has(f.id)) : [];
      }
    } catch {}
    return [];
  });

  const [ordenesFabricacionForros, setOrdenesFabricacionForros] = useState<OrdenFabricacion[]>(() => {
    try {
      const delSet = new Set(deletedIdsRef.current.ordenesFabricacionForros);
      const stored = localStorage.getItem(STORAGE_KEYS.ORDENES_FABRICACION_FORROS);
      if (stored) {
        const parsed: OrdenFabricacion[] = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed.filter((o) => !delSet.has(o.id)) : [];
      }
    } catch {}
    return [];
  });

  const [customDebtCategories, setCustomDebtCategories] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.DEBT_CATEGORIES);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter((c) => typeof c === 'string' && c.trim().length > 0);
        }
      }
    } catch {}
    return [...DEFAULT_DEBT_CATEGORIES];
  });

  const isInitialLoaded = useRef(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isStaffRef = useRef<boolean>(isStaff);
  isStaffRef.current = isStaff;
  const syncInFlightSaleTimestampsRef = useRef<Map<string, number>>(new Map());
  const syncInFlightMovementTimestampsRef = useRef<Map<string, number>>(new Map());
  const isFlushingPendingRef = useRef<boolean>(false);
  const pendingRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRetryAttemptRef = useRef<number>(0);
  const flushPendingSalesAndMovementsRef = useRef<(() => Promise<void>) | null>(null);

  const clearPendingSyncRetryTimer = () => {
    if (pendingRetryTimerRef.current) {
      clearTimeout(pendingRetryTimerRef.current);
      pendingRetryTimerRef.current = null;
    }
    pendingRetryAttemptRef.current = 0;
  };

  const schedulePendingSyncRetry = () => {
    if (pendingRetryTimerRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const delays = [5000, 15000, 30000, 60000];
    const delay = delays[Math.min(pendingRetryAttemptRef.current, delays.length - 1)];
    pendingRetryAttemptRef.current += 1;
    pendingRetryTimerRef.current = setTimeout(() => {
      pendingRetryTimerRef.current = null;
      flushPendingSalesAndMovementsRef.current?.().catch(() => {});
    }, delay);
  };

  // Persistent pending-sync queue for sales not yet confirmed in Firestore
  const pendingSyncSaleIdsRef = useRef<Set<string>>(
    (() => {
      try {
        const stored = localStorage.getItem(STORAGE_KEYS.PENDING_SYNC_SALES);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return new Set<string>(parsed);
        }
      } catch {}
      return new Set<string>();
    })()
  );

  // Persistent pending-sync queue for treasury movements not yet confirmed in Firestore
  const pendingSyncTreasuryMovementIdsRef = useRef<Set<string>>(
    (() => {
      try {
        const stored = localStorage.getItem(STORAGE_KEYS.PENDING_SYNC_TREASURY_MOVEMENTS);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return new Set<string>(parsed);
        }
      } catch {}
      return new Set<string>();
    })()
  );

  const persistPendingSyncSaleIds = () => {
    try {
      safeSetStorageItem(
        STORAGE_KEYS.PENDING_SYNC_SALES,
        JSON.stringify(Array.from(pendingSyncSaleIdsRef.current))
      );
    } catch {}
  };

  const persistPendingSyncTreasuryMovementIds = () => {
    try {
      safeSetStorageItem(
        STORAGE_KEYS.PENDING_SYNC_TREASURY_MOVEMENTS,
        JSON.stringify(Array.from(pendingSyncTreasuryMovementIdsRef.current))
      );
    } catch {}
  };

  const markSalePendingSync = (saleId: string) => {
    if (!saleId) return;
    pendingSyncSaleIdsRef.current.add(saleId);
    persistPendingSyncSaleIds();
  };

  const clearSalePendingSync = (saleId: string) => {
    if (!saleId) return;
    syncInFlightSaleTimestampsRef.current.delete(saleId);
    if (pendingSyncSaleIdsRef.current.delete(saleId)) {
      persistPendingSyncSaleIds();
    }
    idbRemovePendingSaleBundle(saleId).catch(() => {});
  };

  const markTreasuryMovementPendingSync = (movementId: string) => {
    if (!movementId) return;
    pendingSyncTreasuryMovementIdsRef.current.add(movementId);
    persistPendingSyncTreasuryMovementIds();
  };

  const clearTreasuryMovementPendingSync = (movementId: string) => {
    if (!movementId) return;
    syncInFlightMovementTimestampsRef.current.delete(movementId);
    if (pendingSyncTreasuryMovementIdsRef.current.delete(movementId)) {
      persistPendingSyncTreasuryMovementIds();
    }
  };

  const postSaleToLocalServer = (sale: Sale) => {
    try {
      const body = JSON.stringify(stripBase64ImagesDeep(sale));
      fetch('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        ...(body.length <= 60000 ? { keepalive: true } : {}),
      })
        .then((res) => {
          if (!res.ok) {
            console.warn(`Error guardando venta en servidor (${sale.invoiceNumber}): HTTP ${res.status}`);
          }
        })
        .catch((err) => {
          console.warn(`Error guardando venta en servidor (${sale.invoiceNumber}):`, err);
        });
    } catch (err) {
      console.warn('Error serializando venta para servidor:', err);
    }
  };

  const syncSaleWithRetry = (sale: Sale) => {
    if (!sale?.id || deletedIdsRef.current.sales.includes(sale.id)) {
      if (sale?.id) clearSalePendingSync(sale.id);
      return;
    }
    markSalePendingSync(sale.id);
    syncInFlightSaleTimestampsRef.current.set(sale.id, Date.now());
    postSaleToLocalServer(sale);
    syncSaleToFirestore(sale)
      .then(() => {
        clearSalePendingSync(sale.id);
      })
      .catch((err) => {
        syncInFlightSaleTimestampsRef.current.delete(sale.id);
        console.warn(`Firestore sale sync error (${sale.invoiceNumber}, se reintentará automáticamente):`, err);
        schedulePendingSyncRetry();
      });
  };

  // Pending-sync set for modified/newly paid service commissions & purchase orders so Firestore snapshots never overwrite local payouts in flight
  const pendingSyncCommissionIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncPurchaseOrderIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncExpenseIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncTreasuryAccountIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncTreasuryCommitmentIdsRef = useRef<Set<string>>(new Set());
  const settlingMovementIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncTreasuryDebtIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncOpenAccountIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncAdminTaskIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncStaffUserIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncStaffAttendanceIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncStaffNotificationIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncInsumoIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncFichaForroIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncOrdenFabricacionIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncCustomerIdsRef = useRef<Set<string>>(new Set());
  const pendingSyncServiceOrderIdsRef = useRef<Set<string>>(new Set());

  // Live refs so concurrent callbacks never read stale closures
  const salesRef = useRef<Sale[]>(sales);
  const customersRef = useRef<Customer[]>(customers);
  const productsRef = useRef<Product[]>(products);
  const serviceOrdersRef = useRef<ServiceOrder[]>(serviceOrders);
  const onlineOrdersRef = useRef<OnlineOrder[]>(onlineOrders);
  const techniciansRef = useRef<Technician[]>(technicians);
  const serviceCommissionsRef = useRef<ServiceCommission[]>(serviceCommissions);
  const technicianPayoutsRef = useRef<TechnicianPayout[]>(technicianPayouts);
  const suppliersRef = useRef<Supplier[]>(suppliers);
  const purchaseOrdersRef = useRef<PurchaseOrder[]>(purchaseOrders);
  const expensesRef = useRef<BusinessExpense[]>(expenses);
  const treasuryAccountsRef = useRef<TreasuryAccount[]>(rawTreasuryAccounts);
  const treasuryCommitmentsRef = useRef<TreasuryCommitment[]>(treasuryCommitments);
  const treasuryMovementsRef = useRef<TreasuryMovement[]>(rawTreasuryMovements);
  const treasuryDebtsRef = useRef<TreasuryDebt[]>(treasuryDebts);
  const openAccountsRef = useRef<OpenAccount[]>(openAccounts);
  const adminTasksRef = useRef<AdminTask[]>(adminTasks);
  const staffUsersRef = useRef<AppUser[]>(staffUsers);
  const staffAttendanceRef = useRef<StaffAttendanceRecord[]>(staffAttendance);
  const staffNotificationsRef = useRef<StaffNotification[]>(staffNotifications);
  const insumosForrosRef = useRef<Insumo[]>(insumosForros);
  const fichasForrosRef = useRef<FichaForro[]>(fichasForros);
  const ordenesFabricacionForrosRef = useRef<OrdenFabricacion[]>(ordenesFabricacionForros);
  const settingsRef = useRef<BusinessSettings>(settings);

  const idbHydratedRef = useRef<boolean>(false);

  const clearPendingBundleAccountIds = (accounts?: TreasuryAccount[]) => {
    if (!Array.isArray(accounts)) return;
    for (const acc of accounts) {
      if (!acc?.id) continue;
      const currentAcc = treasuryAccountsRef.current.find((a) => a.id === acc.id);
      const hasNewerLocal =
        currentAcc &&
        currentAcc.updatedAt &&
        acc.updatedAt &&
        currentAcc.updatedAt > acc.updatedAt;
      if (!hasNewerLocal) {
        pendingSyncTreasuryAccountIdsRef.current.delete(acc.id);
      }
    }
  };

  const syncSaleBundleWithRetry = async (
    bundle: {
      sale: Sale;
      customer?: Customer | null;
      treasuryAccounts?: TreasuryAccount[];
      treasuryMovements?: TreasuryMovement[];
    },
    options?: { isRetry?: boolean; postToServer?: boolean }
  ): Promise<boolean> => {
    const { sale } = bundle;
    if (!sale?.id) return false;

    if (options?.isRetry && deletedIdsRef.current.sales.includes(sale.id)) {
      clearSalePendingSync(sale.id);
      return true;
    }

    markSalePendingSync(sale.id);
    if (bundle.customer?.id) {
      pendingSyncCustomerIdsRef.current.add(bundle.customer.id);
    }
    (bundle.treasuryAccounts || []).forEach((acc) => {
      if (acc?.id) pendingSyncTreasuryAccountIdsRef.current.add(acc.id);
    });
    (bundle.treasuryMovements || []).forEach((mv) => {
      if (mv?.id) markTreasuryMovementPendingSync(mv.id);
    });

    if (!options?.isRetry) {
      idbUpsertPendingSaleBundle(bundle).catch(() => {});
    }

    if (options?.postToServer !== false) {
      postSaleToLocalServer(sale);
    }

    syncInFlightSaleTimestampsRef.current.set(sale.id, Date.now());
    try {
      if (options?.isRetry) {
        const existsOnServer = await checkSaleExistsOnServer(sale.id);
        if (existsOnServer === true) {
          clearSalePendingSync(sale.id);
          if (bundle.customer?.id) {
            pendingSyncCustomerIdsRef.current.delete(bundle.customer.id);
          }
          clearPendingBundleAccountIds(bundle.treasuryAccounts);
          (bundle.treasuryMovements || []).forEach((mv) => {
            if (mv?.id) clearTreasuryMovementPendingSync(mv.id);
          });
          return true;
        }
      }

      const effectiveAccounts = options?.isRetry && Array.isArray(bundle.treasuryAccounts)
        ? bundle.treasuryAccounts.map((acc) => {
            const currentAcc = treasuryAccountsRef.current.find((a) => a.id === acc.id);
            if (
              currentAcc &&
              currentAcc.updatedAt &&
              (!acc.updatedAt || currentAcc.updatedAt > acc.updatedAt)
            ) {
              return currentAcc;
            }
            return acc;
          })
        : bundle.treasuryAccounts;

      await syncSaleBundleAtomicToFirestore({
        ...bundle,
        treasuryAccounts: effectiveAccounts,
      });

      clearSalePendingSync(sale.id);
      if (bundle.customer?.id) {
        pendingSyncCustomerIdsRef.current.delete(bundle.customer.id);
      }
      clearPendingBundleAccountIds(effectiveAccounts);
      (bundle.treasuryMovements || []).forEach((mv) => {
        if (mv?.id) clearTreasuryMovementPendingSync(mv.id);
      });
      return true;
    } catch (err) {
      syncInFlightSaleTimestampsRef.current.delete(sale.id);
      console.warn(
        `Firestore atomic sale sync error (${sale.invoiceNumber}, se reintentará automáticamente):`,
        err
      );
      schedulePendingSyncRetry();
      return false;
    }
  };

  const hasUnpushedLocalTombstones = (remoteDeleted: DeletedIdsMap): boolean => {
    const categories = Object.keys(EMPTY_DELETED_IDS) as Array<keyof DeletedIdsMap>;
    for (const cat of categories) {
      const localIds = Array.isArray(deletedIdsRef.current[cat]) ? deletedIdsRef.current[cat] : [];
      if (localIds.length === 0) continue;
      const remoteSet = new Set(Array.isArray(remoteDeleted[cat]) ? remoteDeleted[cat] : []);
      if (
        localIds.some(
          (id) =>
            typeof id === 'string' &&
            id.length > 0 &&
            !remoteSet.has(id) &&
            !inFlightTombstoneKeysRef.current.has(`${cat}:${id}`)
        )
      ) {
        return true;
      }
    }
    return false;
  };

  const retryPendingTombstoneDocDeletes = () => {
    if (!isStaffRef.current) return;
    Array.from(pendingTombstoneSaleDeletesRef.current).forEach((id) => {
      removeSaleFromFirestore(id)
        .then(() => {
          pendingTombstoneSaleDeletesRef.current.delete(id);
        })
        .catch((err) => {
          console.warn(`Firestore tombstone sale delete error (${id}):`, err);
          schedulePendingSyncRetry();
        });
      fetch(`/api/sales/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
    });
    Array.from(pendingTombstoneMovementDeletesRef.current).forEach((id) => {
      removeTreasuryMovementFromFirestore(id)
        .then(() => {
          pendingTombstoneMovementDeletesRef.current.delete(id);
        })
        .catch((err) => {
          console.warn(`Firestore tombstone movement delete error (${id}):`, err);
          schedulePendingSyncRetry();
        });
    });
  };

  // Pushes local-only tombstones that never reached Firestore (zero reads/writes when already in sync).
  const pushMissingLocalTombstones = (remoteDeleted: DeletedIdsMap) => {
    const categories = Object.keys(EMPTY_DELETED_IDS) as Array<keyof DeletedIdsMap>;
    for (const cat of categories) {
      const remoteIds = Array.isArray(remoteDeleted[cat]) ? remoteDeleted[cat] : [];
      for (const id of remoteIds) {
        inFlightTombstoneKeysRef.current.delete(`${cat}:${id}`);
      }
    }

    if (!isStaffRef.current) return;

    let startedAny = false;
    for (const cat of categories) {
      const localIds = Array.isArray(deletedIdsRef.current[cat]) ? deletedIdsRef.current[cat] : [];
      if (localIds.length === 0) continue;
      const remoteSet = new Set(Array.isArray(remoteDeleted[cat]) ? remoteDeleted[cat] : []);
      const missing = localIds.filter(
        (id) =>
          typeof id === 'string' &&
          id.length > 0 &&
          !remoteSet.has(id) &&
          !inFlightTombstoneKeysRef.current.has(`${cat}:${id}`)
      );
      if (missing.length === 0) continue;

      startedAny = true;
      missing.forEach((id) => inFlightTombstoneKeysRef.current.add(`${cat}:${id}`));
      recordDeletedIdsInFirestore(cat, missing)
        .then(() => {
          if (cat === 'sales') {
            missing.forEach((id) => pendingTombstoneSaleDeletesRef.current.add(id));
            retryPendingTombstoneDocDeletes();
          } else if (cat === 'treasuryMovements') {
            missing.forEach((id) => pendingTombstoneMovementDeletesRef.current.add(id));
            retryPendingTombstoneDocDeletes();
          }
          missing.forEach((id) => inFlightTombstoneKeysRef.current.delete(`${cat}:${id}`));
        })
        .catch((err) => {
          missing.forEach((id) => inFlightTombstoneKeysRef.current.delete(`${cat}:${id}`));
          pendingTombstonePushRef.current = true;
          console.warn(`Firestore pending tombstone sync error (${cat}):`, err);
          schedulePendingSyncRetry();
        });
    }

    if (!startedAny && inFlightTombstoneKeysRef.current.size === 0) {
      pendingTombstonePushRef.current = false;
    }
  };

  // Retries pending atomic sale bundles, legacy unsynced sales (even on POS without full history loaded),
  // pending treasury movements, and any unconfirmed local tombstones. Zero Firestore reads/writes when nothing is pending.
  const flushPendingSalesAndMovements = async (): Promise<void> => {
    if (isFlushingPendingRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    isFlushingPendingRef.current = true;
    try {
      const bundles = await idbGetPendingSaleBundles();
      const hasMissingTombstones =
        isStaffRef.current &&
        lastRemoteDeletedIdsRef.current !== null &&
        hasUnpushedLocalTombstones(lastRemoteDeletedIdsRef.current);
      const hasQueuedWork =
        bundles.length > 0 ||
        pendingSyncSaleIdsRef.current.size > 0 ||
        pendingSyncTreasuryMovementIdsRef.current.size > 0 ||
        pendingTombstonePushRef.current ||
        pendingTombstoneSaleDeletesRef.current.size > 0 ||
        pendingTombstoneMovementDeletesRef.current.size > 0 ||
        hasMissingTombstones;

      if (!hasQueuedWork) return;

      await waitForDeletedIdsReady(4000);

      if (lastRemoteDeletedIdsRef.current) {
        pushMissingLocalTombstones(lastRemoteDeletedIdsRef.current);
      }
      if (
        pendingTombstoneSaleDeletesRef.current.size > 0 ||
        pendingTombstoneMovementDeletesRef.current.size > 0
      ) {
        retryPendingTombstoneDocDeletes();
      }

      const deletedSales = new Set(deletedIdsRef.current.sales);
      const deletedMovs = new Set(deletedIdsRef.current.treasuryMovements);
      const now = Date.now();
      const IN_FLIGHT_COOLDOWN_MS = 45000;
      let anyFailed = false;

      Array.from(pendingSyncSaleIdsRef.current).forEach((id) => {
        if (deletedSales.has(id)) clearSalePendingSync(id);
      });
      Array.from(pendingSyncTreasuryMovementIdsRef.current).forEach((id) => {
        if (deletedMovs.has(id)) clearTreasuryMovementPendingSync(id);
      });

      const bundledSaleIds = new Set<string>();
      const bundledMovementIds = new Set<string>();

      for (const bundle of bundles) {
        const saleId = bundle?.sale?.id;
        if (!saleId || deletedSales.has(saleId)) {
          if (saleId) clearSalePendingSync(saleId);
          continue;
        }
        bundledSaleIds.add(saleId);
        (bundle.treasuryMovements || []).forEach((mv) => {
          if (mv?.id) bundledMovementIds.add(mv.id);
        });
        const startedAt = syncInFlightSaleTimestampsRef.current.get(saleId);
        if (startedAt && now - startedAt < IN_FLIGHT_COOLDOWN_MS) continue;

        const ok = await syncSaleBundleWithRetry(bundle, { isRetry: true, postToServer: true });
        if (!ok) anyFailed = true;
      }

      const remainingSaleIds = Array.from(pendingSyncSaleIdsRef.current).filter(
        (id) => !bundledSaleIds.has(id) && !deletedSales.has(id)
      );
      const linkedLegacyMovementIds = new Set<string>();

      if (remainingSaleIds.length > 0) {
        const foundById = new Map<string, Sale>();
        for (const s of salesRef.current) {
          if (pendingSyncSaleIdsRef.current.has(s.id)) {
            foundById.set(s.id, s);
          }
        }
        const missingIds = remainingSaleIds.filter((id) => !foundById.has(id));
        if (missingIds.length > 0) {
          const fromIdb = await idbGetSalesByIds(missingIds);
          fromIdb.forEach((s) => foundById.set(s.id, s));
        }

        for (const saleId of remainingSaleIds) {
          const sale = foundById.get(saleId);
          if (!sale) {
            if (idbHydratedRef.current) {
              const exists = await checkSaleExistsOnServer(saleId);
              if (exists === true) {
                clearSalePendingSync(saleId);
              }
            }
            continue;
          }
          if (sale.treasuryMovementId) {
            linkedLegacyMovementIds.add(sale.treasuryMovementId);
          }
          if (Array.isArray(sale.paymentSplits)) {
            sale.paymentSplits.forEach((sp) => {
              if (sp.treasuryMovementId) linkedLegacyMovementIds.add(sp.treasuryMovementId);
            });
          }

          const startedAt = syncInFlightSaleTimestampsRef.current.get(sale.id);
          if (startedAt && now - startedAt < IN_FLIGHT_COOLDOWN_MS) continue;

          syncInFlightSaleTimestampsRef.current.set(sale.id, now);
          postSaleToLocalServer(sale);
          try {
            await syncSaleToFirestore(sale);
            clearSalePendingSync(sale.id);
          } catch (err) {
            syncInFlightSaleTimestampsRef.current.delete(sale.id);
            console.warn(
              `Firestore pending sale retry error (${sale.invoiceNumber}, se reintentará):`,
              err
            );
            anyFailed = true;
          }
        }
      }

      const candidateMovementIds = new Set<string>([
        ...pendingSyncTreasuryMovementIdsRef.current,
        ...linkedLegacyMovementIds,
      ]);
      for (const movId of candidateMovementIds) {
        if (!movId || bundledMovementIds.has(movId) || deletedMovs.has(movId)) continue;
        const startedAt = syncInFlightMovementTimestampsRef.current.get(movId);
        if (startedAt && now - startedAt < IN_FLIGHT_COOLDOWN_MS) continue;

        const mv = treasuryMovementsRef.current.find((m) => m.id === movId);
        if (!mv) continue;

        syncInFlightMovementTimestampsRef.current.set(mv.id, now);
        try {
          await syncTreasuryMovementToFirestore(mv);
          clearTreasuryMovementPendingSync(mv.id);
        } catch (err) {
          syncInFlightMovementTimestampsRef.current.delete(mv.id);
          console.warn(
            `Firestore pending movement retry error (${mv.movementNumber || mv.id}):`,
            err
          );
          anyFailed = true;
        }
      }

      if (
        !anyFailed &&
        pendingSyncSaleIdsRef.current.size === 0 &&
        pendingSyncTreasuryMovementIdsRef.current.size === 0 &&
        !pendingTombstonePushRef.current &&
        pendingTombstoneSaleDeletesRef.current.size === 0 &&
        pendingTombstoneMovementDeletesRef.current.size === 0
      ) {
        clearPendingSyncRetryTimer();
      } else if (anyFailed) {
        schedulePendingSyncRetry();
      }
    } finally {
      isFlushingPendingRef.current = false;
    }
  };

  flushPendingSalesAndMovementsRef.current = flushPendingSalesAndMovements;

  // Automatically flush queued sales/movements when staff loads, reconnects, or returns to the tab
  useEffect(() => {
    if (!isStaff) return;

    flushPendingSalesAndMovementsRef.current?.().catch(() => {});

    const handleOnline = () => {
      clearPendingSyncRetryTimer();
      flushPendingSalesAndMovementsRef.current?.().catch(() => {});
    };
    const handleFocus = () => {
      flushPendingSalesAndMovementsRef.current?.().catch(() => {});
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        flushPendingSalesAndMovementsRef.current?.().catch(() => {});
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearPendingSyncRetryTimer();
    };
  }, [isStaff]);

  // Hydrate heavy collections from IndexedDB on startup (and purge any legacy localStorage copies)
  // NOTE: Full sales history is NOT loaded on POS/storefront startup — only latest invoice sequence is checked.
  useEffect(() => {
    let cancelled = false;
    async function hydrateFromIndexedDb() {
      try {
        await migrateLegacyLocalStorageToIdb();
        const keysToLoad: string[] = [
          IDB_CACHE_KEYS.PRODUCTS,
          IDB_CACHE_KEYS.SERVICE_ORDERS,
          IDB_CACHE_KEYS.ONLINE_ORDERS,
          IDB_CACHE_KEYS.PURCHASE_ORDERS,
        ];
        if (salesHistoryRequestedRef.current) {
          keysToLoad.push(IDB_CACHE_KEYS.SALES);
        }
        const cached = await idbGetMany(keysToLoad);
        if (cancelled) return;

        if (!salesHistoryRequestedRef.current) {
          const seqFromIdb = await idbGetLatestInvoiceSeq();
          bumpLatestInvoiceSeq(seqFromIdb);
        }

        const delProducts = new Set(deletedIdsRef.current.products);
        const delSales = new Set([...DEMO_SALE_IDS, ...deletedIdsRef.current.sales]);
        const delServiceOrders = new Set(deletedIdsRef.current.serviceOrders);
        const delOnlineOrders = new Set(deletedIdsRef.current.onlineOrders);
        const delPurchaseOrders = new Set(deletedIdsRef.current.purchaseOrders);

        const cachedProducts = cached[IDB_CACHE_KEYS.PRODUCTS];
        if (Array.isArray(cachedProducts) && cachedProducts.length > 0) {
          const normalized = (cachedProducts as Product[])
            .filter(
              (p) =>
                p &&
                typeof p === 'object' &&
                typeof p.id === 'string' &&
                !DEMO_PRODUCT_IDS.has(p.id) &&
                !delProducts.has(p.id)
            )
            .map((p) => {
              let updatedImg = normalizeImageUrl(p.imageUrl);
              if (
                (p.name || '').toLowerCase().includes('maleta') &&
                (!updatedImg || updatedImg.includes('brake_kit'))
              ) {
                updatedImg = PRESET_PRODUCT_IMAGES.maletaParaMoto;
              }
              return {
                ...p,
                name: typeof p.name === 'string' ? p.name : 'Repuesto',
                imageUrl: updatedImg || p.imageUrl || PRESET_PRODUCT_IMAGES.brakeKit,
              };
            });
          if (normalized.length > 0) {
            setProducts((prev) => {
              if (prev.length > 0) {
                const existingIds = new Set(prev.map((p) => p.id));
                const extras = normalized.filter((p) => !existingIds.has(p.id));
                const merged = [...prev, ...extras];
                productsRef.current = merged;
                setInMemoryProductsCatalog(merged);
                return merged;
              }
              productsRef.current = normalized;
              setInMemoryProductsCatalog(normalized);
              return normalized;
            });
          }
        }

        const cachedSales = cached[IDB_CACHE_KEYS.SALES];
        if (
          salesHistoryRequestedRef.current &&
          !firestoreSyncedFlags.current.sales &&
          Array.isArray(cachedSales) &&
          cachedSales.length > 0
        ) {
          const cleanSales = (cachedSales as Sale[]).filter(
            (s) => s && typeof s === 'object' && typeof s.id === 'string' && !delSales.has(s.id)
          );
          if (cleanSales.length > 0) {
            cleanSales.forEach((s) => bumpLatestInvoiceSeq(extractInvoiceSeq(s.invoiceNumber)));
            setSales((prev) => {
              const map = new Map<string, Sale>();
              for (const s of cleanSales) map.set(s.id, s);
              for (const s of prev) map.set(s.id, s);
              const merged = Array.from(map.values()).sort((a, b) =>
                (b.createdAt || '').localeCompare(a.createdAt || '')
              );
              salesRef.current = merged;
              return merged;
            });
            salesHistoryLoadedRef.current = true;
            setIsSalesHistoryLoaded(true);
          }
        }

        const cachedServiceOrders = cached[IDB_CACHE_KEYS.SERVICE_ORDERS];
        if (Array.isArray(cachedServiceOrders) && cachedServiceOrders.length > 0) {
          const cleanOrders = (cachedServiceOrders as ServiceOrder[]).filter(
            (o) =>
              o &&
              typeof o === 'object' &&
              typeof o.id === 'string' &&
              !DEMO_SERVICE_ORDER_IDS.has(o.id) &&
              !delServiceOrders.has(o.id)
          );
          if (cleanOrders.length > 0) {
            setServiceOrders((prev) => {
              const map = new Map<string, ServiceOrder>();
              for (const o of cleanOrders) map.set(o.id, o);
              for (const o of prev) map.set(o.id, o);
              const merged = Array.from(map.values()).sort((a, b) =>
                (b.createdAt || '').localeCompare(a.createdAt || '')
              );
              serviceOrdersRef.current = merged;
              return merged;
            });
          }
        }

        const cachedOnlineOrders = cached[IDB_CACHE_KEYS.ONLINE_ORDERS];
        if (Array.isArray(cachedOnlineOrders) && cachedOnlineOrders.length > 0) {
          const cleanOnline = (cachedOnlineOrders as OnlineOrder[]).filter(
            (o) =>
              o &&
              typeof o === 'object' &&
              typeof o.id === 'string' &&
              !DEMO_ONLINE_ORDER_IDS.has(o.id) &&
              !delOnlineOrders.has(o.id)
          );
          if (cleanOnline.length > 0) {
            setOnlineOrders((prev) => {
              const map = new Map<string, OnlineOrder>();
              for (const o of cleanOnline) map.set(o.id, o);
              for (const o of prev) map.set(o.id, o);
              const merged = Array.from(map.values()).sort((a, b) =>
                (b.createdAt || '').localeCompare(a.createdAt || '')
              );
              onlineOrdersRef.current = merged;
              return merged;
            });
          }
        }

        const cachedPurchaseOrders = cached[IDB_CACHE_KEYS.PURCHASE_ORDERS];
        if (Array.isArray(cachedPurchaseOrders) && cachedPurchaseOrders.length > 0) {
          const cleanPo = (cachedPurchaseOrders as PurchaseOrder[]).filter(
            (po) => po && typeof po === 'object' && typeof po.id === 'string' && !delPurchaseOrders.has(po.id)
          );
          if (cleanPo.length > 0) {
            setPurchaseOrders((prev) => {
              const map = new Map<string, PurchaseOrder>();
              for (const po of cleanPo) map.set(po.id, po);
              for (const po of prev) map.set(po.id, po);
              const merged = Array.from(map.values()).sort((a, b) =>
                (b.createdAt || '').localeCompare(a.createdAt || '')
              );
              purchaseOrdersRef.current = merged;
              return merged;
            });
          }
        }
      } catch (err) {
        console.warn('Error hydrating local IndexedDB cache:', err);
      } finally {
        idbHydratedRef.current = true;
        if (!cancelled && isStaffRef.current) {
          flushPendingSalesAndMovementsRef.current?.().catch(() => {});
        }
      }
    }
    hydrateFromIndexedDb();
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync to IndexedDB (heavy collections) / LocalStorage (lightweight settings) and live refs
  useEffect(() => {
    settingsRef.current = settings;
    safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    productsRef.current = products;
    setInMemoryProductsCatalog(products);
    if (idbHydratedRef.current || products.length > 0) {
      idbSet(IDB_CACHE_KEYS.PRODUCTS, products).catch(() => {});
    }
  }, [products]);

  useEffect(() => {
    customersRef.current = customers;
    safeSetStorageItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(customers));
  }, [customers]);

  useEffect(() => {
    salesRef.current = sales;
    sales.forEach((s) => bumpLatestInvoiceSeq(extractInvoiceSeq(s.invoiceNumber)));
    // Only persist the full array to IndexedDB when full history has been loaded;
    // POS-only sessions persist individual emitted invoices via idbAppendSale so history is never overwritten.
    if (salesHistoryLoadedRef.current && (idbHydratedRef.current || sales.length > 0)) {
      idbSet(IDB_CACHE_KEYS.SALES, sales).catch(() => {});
    }
  }, [sales]);

  useEffect(() => {
    serviceOrdersRef.current = serviceOrders;
    if (idbHydratedRef.current || serviceOrders.length > 0) {
      idbSet(IDB_CACHE_KEYS.SERVICE_ORDERS, serviceOrders).catch(() => {});
    }
  }, [serviceOrders]);

  useEffect(() => {
    onlineOrdersRef.current = onlineOrders;
    if (idbHydratedRef.current || onlineOrders.length > 0) {
      idbSet(IDB_CACHE_KEYS.ONLINE_ORDERS, onlineOrders).catch(() => {});
    }
  }, [onlineOrders]);

  useEffect(() => {
    techniciansRef.current = technicians;
    safeSetStorageItem(STORAGE_KEYS.TECHNICIANS, JSON.stringify(technicians));
  }, [technicians]);

  useEffect(() => {
    serviceCommissionsRef.current = serviceCommissions;
    safeSetStorageItem(STORAGE_KEYS.SERVICE_COMMISSIONS, JSON.stringify(serviceCommissions));
  }, [serviceCommissions]);

  useEffect(() => {
    technicianPayoutsRef.current = technicianPayouts;
    safeSetStorageItem(STORAGE_KEYS.TECH_PAYOUTS, JSON.stringify(technicianPayouts));
  }, [technicianPayouts]);

  useEffect(() => {
    suppliersRef.current = suppliers;
    safeSetStorageItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(suppliers));
  }, [suppliers]);

  useEffect(() => {
    purchaseOrdersRef.current = purchaseOrders;
    if (idbHydratedRef.current || purchaseOrders.length > 0) {
      idbSet(IDB_CACHE_KEYS.PURCHASE_ORDERS, purchaseOrders).catch(() => {});
    }
  }, [purchaseOrders]);

  useEffect(() => {
    expensesRef.current = expenses;
    safeSetStorageItem(STORAGE_KEYS.EXPENSES, JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    treasuryAccountsRef.current = rawTreasuryAccounts;
    safeSetStorageItem(STORAGE_KEYS.TREASURY_ACCOUNTS, JSON.stringify(rawTreasuryAccounts));
  }, [rawTreasuryAccounts]);

  useEffect(() => {
    treasuryCommitmentsRef.current = treasuryCommitments;
    safeSetStorageItem(STORAGE_KEYS.TREASURY_COMMITMENTS, JSON.stringify(treasuryCommitments));
  }, [treasuryCommitments]);

  useEffect(() => {
    treasuryMovementsRef.current = rawTreasuryMovements;
    safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(rawTreasuryMovements));
  }, [rawTreasuryMovements]);

  useEffect(() => {
    treasuryDebtsRef.current = treasuryDebts;
    safeSetStorageItem(STORAGE_KEYS.TREASURY_DEBTS, JSON.stringify(treasuryDebts));
  }, [treasuryDebts]);

  useEffect(() => {
    openAccountsRef.current = openAccounts;
    safeSetStorageItem(STORAGE_KEYS.OPEN_ACCOUNTS, JSON.stringify(openAccounts));
  }, [openAccounts]);

  useEffect(() => {
    adminTasksRef.current = adminTasks;
    safeSetStorageItem(STORAGE_KEYS.ADMIN_TASKS, JSON.stringify(adminTasks));
  }, [adminTasks]);

  useEffect(() => {
    staffUsersRef.current = staffUsers;
    // Strip passwordHash before writing staff directory to localStorage except for employees needing offline fallback
    safeSetStorageItem(STORAGE_KEYS.STAFF_USERS, JSON.stringify(staffUsers));
  }, [staffUsers]);

  useEffect(() => {
    staffAttendanceRef.current = staffAttendance;
    safeSetStorageItem(STORAGE_KEYS.STAFF_ATTENDANCE, JSON.stringify(staffAttendance));
  }, [staffAttendance]);

  useEffect(() => {
    staffNotificationsRef.current = staffNotifications;
    safeSetStorageItem(STORAGE_KEYS.STAFF_NOTIFICATIONS, JSON.stringify(staffNotifications));
  }, [staffNotifications]);

  useEffect(() => {
    insumosForrosRef.current = insumosForros;
    safeSetStorageItem(STORAGE_KEYS.INSUMOS_FORROS, JSON.stringify(insumosForros));
  }, [insumosForros]);

  useEffect(() => {
    fichasForrosRef.current = fichasForros;
    safeSetStorageItem(STORAGE_KEYS.FICHAS_FORROS, JSON.stringify(fichasForros));
  }, [fichasForros]);

  useEffect(() => {
    ordenesFabricacionForrosRef.current = ordenesFabricacionForros;
    safeSetStorageItem(
      STORAGE_KEYS.ORDENES_FABRICACION_FORROS,
      JSON.stringify(ordenesFabricacionForros)
    );
  }, [ordenesFabricacionForros]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.DEBT_CATEGORIES, JSON.stringify(customDebtCategories));
  }, [customDebtCategories]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.CART, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    safeSetStorageItem(STORAGE_KEYS.ML_ENTRIES, JSON.stringify(mlEntries));
  }, [mlEntries]);

  // Auto-repair any legacy sales where two distinct customer names accidentally received the same customerId
  useEffect(() => {
    if (sales.length === 0) return;

    const currentCustomers = customersRef.current;
    const customerById = new Map<string, Customer>(currentCustomers.map((c) => [c.id, c]));

    setSales((prevSales) => {
      if (prevSales.length === 0) return prevSales;
      const customerIdNames = new Map<string, string>();
      const repairedToSync: Sale[] = [];
      let needsRepair = false;

      const repairedSales = prevSales.map((sale) => {
        if (isGenericWalkInName(sale.customerName)) return sale;

        const linkedCust = sale.customerId ? customerById.get(sale.customerId) : undefined;
        const firstSeenNameForId = sale.customerId ? customerIdNames.get(sale.customerId) : undefined;

        const linkedMismatch =
          linkedCust &&
          (isGenericWalkInName(linkedCust.name) || !areNamesCompatible(linkedCust.name, sale.customerName));

        const sharedIdMismatch =
          firstSeenNameForId && !areNamesCompatible(firstSeenNameForId, sale.customerName);

        if (!sale.customerId || linkedMismatch || sharedIdMismatch) {
          needsRepair = true;
          const nameSlug =
            normalizeNameKey(sale.customerName)
              .replace(/[^a-z0-9]/g, '-')
              .replace(/-+/g, '-')
              .slice(0, 24) || 'cliente';
          const matchingCust = currentCustomers.find(
            (c) => !isGenericWalkInName(c.name) && areNamesCompatible(c.name, sale.customerName)
          );
          const fixedCustomerId = matchingCust
            ? matchingCust.id
            : `cust-${nameSlug}-${sale.id.slice(-6)}`;
          const fixedSale = { ...sale, customerId: fixedCustomerId };
          repairedToSync.push(fixedSale);
          return fixedSale;
        }

        if (sale.customerId && !firstSeenNameForId) {
          customerIdNames.set(sale.customerId, sale.customerName);
        }
        return sale;
      });

      if (!needsRepair) return prevSales;

      salesRef.current = repairedSales;
      queueMicrotask(() => {
        repairedToSync.forEach((s) => syncSaleWithRetry(s));
      });
      return repairedSales;
    });
  }, [sales.length, customers]);

  // Load persistent data from server on startup and merge with local items (strictly respecting deletedIds)
  useEffect(() => {
    let isMounted = true;

    async function loadServerData() {
      try {
        const endpoint = salesHistoryRequestedRef.current
          ? '/api/data'
          : '/api/data?excludeSales=1';
        const response = await fetch(endpoint);
        if (!response.ok) {
          throw new Error(`Server returned HTTP ${response.status}`);
        }
        const json = await response.json();
        if (json?.success && json.data && isMounted) {
          const serverDb = json.data;
          if (typeof serverDb.latestInvoiceSeq === 'number') {
            bumpLatestInvoiceSeq(serverDb.latestInvoiceSeq);
          }

          // Merge deletedIds tombstones first so deleted items NEVER resurrect
          const mergedDeleted = mergeDeletedMaps(deletedIdsRef.current, serverDb.deletedIds);
          deletedIdsRef.current = mergedDeleted;
          setDeletedIds(mergedDeleted);
          try {
            safeSetStorageItem(STORAGE_KEYS.DELETED_IDS, JSON.stringify(mergedDeleted));
          } catch {}

          const deletedProdsSet = new Set(mergedDeleted.products);
          const deletedCustsSet = new Set(mergedDeleted.customers);
          const deletedSalesSet = new Set([...DEMO_SALE_IDS, ...mergedDeleted.sales]);
          const deletedServiceSet = new Set(mergedDeleted.serviceOrders);
          const deletedOnlineSet = new Set(mergedDeleted.onlineOrders);
          const deletedTechSet = new Set(mergedDeleted.technicians);
          const deletedCommSet = new Set(mergedDeleted.serviceCommissions);
          const deletedPayoutSet = new Set(mergedDeleted.technicianPayouts);
          const deletedSupplierSet = new Set(mergedDeleted.suppliers);
          const deletedPurchaseOrderSet = new Set(mergedDeleted.purchaseOrders);
          const deletedExpenseSet = new Set(mergedDeleted.expenses);
          const deletedTreasuryAccountSet = new Set(mergedDeleted.treasuryAccounts);
          const deletedTreasuryCommitmentSet = new Set(mergedDeleted.treasuryCommitments);
          const deletedTreasuryMovementSet = new Set(mergedDeleted.treasuryMovements);
          const deletedTreasuryDebtSet = new Set(mergedDeleted.treasuryDebts);
          const deletedOpenAccountSet = new Set(mergedDeleted.openAccounts);
          const deletedAdminTaskSet = new Set(mergedDeleted.adminTasks);

          // Merge products (excluding demo & deleted products)
          if (Array.isArray(serverDb.products)) {
            const cleanServerProds: Product[] = serverDb.products.filter(
              (p: Product) => !DEMO_PRODUCT_IDS.has(p.id) && !deletedProdsSet.has(p.id)
            );

            setProducts((currentLocalProds) => {
              const serverIdSet = new Set(cleanServerProds.map((p: Product) => p.id));
              const serverSkuSet = new Set(cleanServerProds.map((p: Product) => (p.sku || '').trim().toLowerCase()));

              const localAdditions = currentLocalProds.filter(
                (p) =>
                  !DEMO_PRODUCT_IDS.has(p.id) &&
                  !deletedProdsSet.has(p.id) &&
                  !serverIdSet.has(p.id) &&
                  !serverSkuSet.has((p.sku || '').trim().toLowerCase())
              );

              const merged = [...cleanServerProds, ...localAdditions].map((p) => {
                let updatedImg = normalizeImageUrl(p.imageUrl);
                if (
                  (p.name || '').toLowerCase().includes('maleta') &&
                  (!updatedImg || updatedImg.includes('brake_kit'))
                ) {
                  updatedImg = PRESET_PRODUCT_IMAGES.maletaParaMoto;
                }
                return {
                  ...p,
                  name: typeof p.name === 'string' ? p.name : 'Repuesto',
                  imageUrl: updatedImg || p.imageUrl || PRESET_PRODUCT_IMAGES.brakeKit,
                };
              });

              idbSet(IDB_CACHE_KEYS.PRODUCTS, merged).catch(() => {});
              return merged;
            });
          }

          // Merge customers (excluding demo & deleted customers)
          if (Array.isArray(serverDb.customers)) {
            const cleanServerCusts: Customer[] = serverDb.customers.filter(
              (c: Customer) =>
                !DEMO_CUSTOMER_IDS.has(c.id) &&
                !deletedCustsSet.has(c.id) &&
                !DEMO_CUSTOMER_NAMES.has((c.name || '').trim().toLowerCase())
            );

            setCustomers((currentLocalCusts) => {
              const serverIdSet = new Set(cleanServerCusts.map((c: Customer) => c.id));
              const serverPhoneSet = new Set(
                cleanServerCusts.map((c: Customer) => normalizePhoneKey(c.phone)).filter(Boolean)
              );

              const localAdditions = currentLocalCusts.filter((c) => {
                if (DEMO_CUSTOMER_IDS.has(c.id) || deletedCustsSet.has(c.id)) return false;
                if (DEMO_CUSTOMER_NAMES.has((c.name || '').trim().toLowerCase())) return false;
                if (serverIdSet.has(c.id)) return false;
                const normP = normalizePhoneKey(c.phone);
                if (normP && serverPhoneSet.has(normP)) return false;
                return true;
              });

              const merged = [...cleanServerCusts, ...localAdditions];
              safeSetStorageItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(merged));
              return merged;
            });
          }

          // Settings (merge customCategories & customExpenseCategories from both server & local)
          if (serverDb.settings) {
            setSettings((prev) => {
              const mergedCustom = Array.from(
                new Set([
                  ...(Array.isArray(serverDb.settings.customCategories) ? serverDb.settings.customCategories : []),
                  ...(Array.isArray(prev.customCategories) ? prev.customCategories : []),
                ])
              );
              const mergedHiddenDefaultCategories = Array.from(
                new Set([
                  ...(Array.isArray(serverDb.settings.hiddenDefaultCategories) ? serverDb.settings.hiddenDefaultCategories : []),
                  ...(Array.isArray(prev.hiddenDefaultCategories) ? prev.hiddenDefaultCategories : []),
                ])
              );
              const mergedCustomModels = Array.from(
                new Set([
                  ...(Array.isArray(serverDb.settings.customModelCategories) ? serverDb.settings.customModelCategories : []),
                  ...(Array.isArray(prev.customModelCategories) ? prev.customModelCategories : []),
                ])
              );
              const mergedHiddenDefaultModels = Array.from(
                new Set([
                  ...(Array.isArray(serverDb.settings.hiddenDefaultModelCategories) ? serverDb.settings.hiddenDefaultModelCategories : []),
                  ...(Array.isArray(prev.hiddenDefaultModelCategories) ? prev.hiddenDefaultModelCategories : []),
                ])
              );
              const mergedCustomExpenses = Array.from(
                new Set([
                  ...(Array.isArray(serverDb.settings.customExpenseCategories) ? serverDb.settings.customExpenseCategories : []),
                  ...(Array.isArray(prev.customExpenseCategories) ? prev.customExpenseCategories : []),
                ])
              );
              const mergedCustomIncomes = Array.from(
                new Set([
                  ...(Array.isArray(serverDb.settings.customIncomeCategories) ? serverDb.settings.customIncomeCategories : []),
                  ...(Array.isArray(prev.customIncomeCategories) ? prev.customIncomeCategories : []),
                ])
              );
              const mergedCustomCommitments = Array.from(
                new Set([
                  ...(Array.isArray(serverDb.settings.customCommitmentCategories) ? serverDb.settings.customCommitmentCategories : []),
                  ...(Array.isArray(prev.customCommitmentCategories) ? prev.customCommitmentCategories : []),
                ])
              );
              const mergedCustomPosBanks = Array.from(
                new Set([
                  ...(Array.isArray(serverDb.settings.customExpensePosBanks) ? serverDb.settings.customExpensePosBanks : []),
                  ...(Array.isArray(prev.customExpensePosBanks) ? prev.customExpensePosBanks : []),
                ])
              );
              const mergedSavedMaterialSuppliers = Array.from(
                new Set([
                  ...(Array.isArray(serverDb.settings.savedMaterialSuppliers) ? serverDb.settings.savedMaterialSuppliers : []),
                  ...(Array.isArray(prev.savedMaterialSuppliers) ? prev.savedMaterialSuppliers : []),
                ])
              );
              const baseNextSettings: BusinessSettings = {
                ...serverDb.settings,
                ...(mergedCustom.length > 0 ? { customCategories: mergedCustom } : {}),
                ...(mergedHiddenDefaultCategories.length > 0 ? { hiddenDefaultCategories: mergedHiddenDefaultCategories } : {}),
                ...(mergedCustomModels.length > 0 ? { customModelCategories: mergedCustomModels } : {}),
                ...(mergedHiddenDefaultModels.length > 0 ? { hiddenDefaultModelCategories: mergedHiddenDefaultModels } : {}),
                ...(mergedCustomExpenses.length > 0 ? { customExpenseCategories: mergedCustomExpenses } : {}),
                ...(mergedCustomIncomes.length > 0 ? { customIncomeCategories: mergedCustomIncomes } : {}),
                ...(mergedCustomCommitments.length > 0 ? { customCommitmentCategories: mergedCustomCommitments } : {}),
                ...(mergedCustomPosBanks.length > 0 ? { customExpensePosBanks: mergedCustomPosBanks } : {}),
                ...(mergedSavedMaterialSuppliers.length > 0 ? { savedMaterialSuppliers: mergedSavedMaterialSuppliers } : {}),
              };
              const { merged: nextSettings } = applyFreshBcvIfNewer(baseNextSettings, prev);
              settingsRef.current = nextSettings;
              try {
                safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(nextSettings));
              } catch {}
              return nextSettings;
            });
          }

          // Sales (excluding demo & deleted sales, preserving newest first; omitted when excludeSales=1)
          if (Array.isArray(serverDb.sales)) {
            const cleanServerSales: Sale[] = serverDb.sales.filter(
              (s: Sale) => !deletedSalesSet.has(s.id)
            );
            cleanServerSales.forEach((s) => bumpLatestInvoiceSeq(extractInvoiceSeq(s.invoiceNumber)));
            salesHistoryLoadedRef.current = true;
            setIsSalesHistoryLoaded(true);
            setSales((currentLocalSales) => {
              const serverById = new Map<string, Sale>(cleanServerSales.map((s: Sale) => [s.id, s]));
              const mergedList: Sale[] = [];
              const seenIds = new Set<string>();

              for (const localSale of currentLocalSales) {
                if (deletedSalesSet.has(localSale.id)) continue;
                seenIds.add(localSale.id);
                const serverSale = serverById.get(localSale.id);
                if (!serverSale) {
                  mergedList.push(localSale);
                } else if (pendingSyncSaleIdsRef.current.has(localSale.id)) {
                  mergedList.push(localSale);
                } else {
                  mergedList.push(serverSale);
                }
              }

              for (const serverSale of cleanServerSales) {
                if (!seenIds.has(serverSale.id) && !deletedSalesSet.has(serverSale.id)) {
                  mergedList.push(serverSale);
                }
              }

              mergedList.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
              salesRef.current = mergedList;
              idbSet(IDB_CACHE_KEYS.SALES, mergedList).catch(() => {});
              return mergedList;
            });
          }

          // Service Orders (excluding demo & deleted orders)
          if (Array.isArray(serverDb.serviceOrders)) {
            const validServerOrders = serverDb.serviceOrders.filter(
              (o: ServiceOrder) => !DEMO_SERVICE_ORDER_IDS.has(o.id) && !deletedServiceSet.has(o.id)
            );
            setServiceOrders((currentOrders) => {
              const serverIdSet = new Set(validServerOrders.map((o: ServiceOrder) => o.id));
              const localAdditions = currentOrders.filter(
                (o) => !DEMO_SERVICE_ORDER_IDS.has(o.id) && !deletedServiceSet.has(o.id) && !serverIdSet.has(o.id)
              );
              const merged = [...validServerOrders, ...localAdditions];
              idbSet(IDB_CACHE_KEYS.SERVICE_ORDERS, merged).catch(() => {});
              return merged;
            });
          }

          // Online Orders (excluding demo & deleted orders)
          if (Array.isArray(serverDb.onlineOrders)) {
            const validServerOnline = serverDb.onlineOrders.filter(
              (o: OnlineOrder) => !DEMO_ONLINE_ORDER_IDS.has(o.id) && !deletedOnlineSet.has(o.id)
            );
            setOnlineOrders((currentOrders) => {
              const serverIdSet = new Set(validServerOnline.map((o: OnlineOrder) => o.id));
              const localAdditions = currentOrders.filter(
                (o) => !DEMO_ONLINE_ORDER_IDS.has(o.id) && !deletedOnlineSet.has(o.id) && !serverIdSet.has(o.id)
              );
              const merged = [...validServerOnline, ...localAdditions];
              idbSet(IDB_CACHE_KEYS.ONLINE_ORDERS, merged).catch(() => {});
              return merged;
            });
          }

          // Technicians (excluding deleted)
          if (Array.isArray(serverDb.technicians)) {
            const validServerTechs = serverDb.technicians.filter(
              (t: Technician) => !deletedTechSet.has(t.id)
            );
            setTechnicians((current) => {
              const serverIdSet = new Set(validServerTechs.map((t: Technician) => t.id));
              const localAdditions = current.filter((t) => !deletedTechSet.has(t.id) && !serverIdSet.has(t.id));
              const merged = [...validServerTechs, ...localAdditions];
              safeSetStorageItem(STORAGE_KEYS.TECHNICIANS, JSON.stringify(merged));
              return merged;
            });
          }

          // Service Commissions (excluding deleted)
          if (Array.isArray(serverDb.serviceCommissions)) {
            const validServerComms = serverDb.serviceCommissions.filter(
              (c: ServiceCommission) => !deletedCommSet.has(c.id)
            );
            setServiceCommissions((current) => {
              const serverIdSet = new Set(validServerComms.map((c: ServiceCommission) => c.id));
              const localAdditions = current.filter((c) => !deletedCommSet.has(c.id) && !serverIdSet.has(c.id));
              const merged = [...validServerComms, ...localAdditions].sort((a, b) =>
                (b.createdAt || '').localeCompare(a.createdAt || '')
              );
              safeSetStorageItem(STORAGE_KEYS.SERVICE_COMMISSIONS, JSON.stringify(merged));
              return merged;
            });
          }

          // Technician Payouts (excluding deleted)
          if (Array.isArray(serverDb.technicianPayouts)) {
            const validServerPayouts = serverDb.technicianPayouts.filter(
              (p: TechnicianPayout) => !deletedPayoutSet.has(p.id)
            );
            setTechnicianPayouts((current) => {
              const serverIdSet = new Set(validServerPayouts.map((p: TechnicianPayout) => p.id));
              const localAdditions = current.filter((p) => !deletedPayoutSet.has(p.id) && !serverIdSet.has(p.id));
              const merged = [...validServerPayouts, ...localAdditions].sort((a, b) =>
                (b.createdAt || '').localeCompare(a.createdAt || '')
              );
              safeSetStorageItem(STORAGE_KEYS.TECH_PAYOUTS, JSON.stringify(merged));
              return merged;
            });
          }

          // Suppliers (excluding deleted)
          if (Array.isArray(serverDb.suppliers)) {
            const validServerSuppliers = serverDb.suppliers.filter(
              (s: Supplier) => !deletedSupplierSet.has(s.id)
            );
            setSuppliers((current) => {
              const serverIdSet = new Set(validServerSuppliers.map((s: Supplier) => s.id));
              const localAdditions = current.filter((s) => !deletedSupplierSet.has(s.id) && !serverIdSet.has(s.id));
              const merged = [...validServerSuppliers, ...localAdditions].sort((a, b) =>
                (a.name || '').localeCompare(b.name || '', 'es', { sensitivity: 'base' })
              );
              suppliersRef.current = merged;
              safeSetStorageItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(merged));
              return merged;
            });
          }

          // Purchase Orders (excluding deleted)
          if (Array.isArray(serverDb.purchaseOrders)) {
            const validServerPurchaseOrders = serverDb.purchaseOrders.filter(
              (po: PurchaseOrder) => !deletedPurchaseOrderSet.has(po.id)
            );
            setPurchaseOrders((current) => {
              const serverById = new Map<string, PurchaseOrder>(
                validServerPurchaseOrders.map((po: PurchaseOrder) => [po.id, po])
              );
              const mergedList: PurchaseOrder[] = [];
              const seenIds = new Set<string>();
              for (const localPo of current) {
                if (deletedPurchaseOrderSet.has(localPo.id)) continue;
                seenIds.add(localPo.id);
                const serverPo = serverById.get(localPo.id);
                if (!serverPo || pendingSyncPurchaseOrderIdsRef.current.has(localPo.id)) {
                  mergedList.push(localPo);
                } else {
                  mergedList.push(serverPo);
                }
              }
              for (const serverPo of validServerPurchaseOrders) {
                if (!seenIds.has(serverPo.id) && !deletedPurchaseOrderSet.has(serverPo.id)) {
                  mergedList.push(serverPo);
                }
              }
              mergedList.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
              purchaseOrdersRef.current = mergedList;
              idbSet(IDB_CACHE_KEYS.PURCHASE_ORDERS, mergedList).catch(() => {});
              return mergedList;
            });
          }

          // Business Expenses (excluding deleted)
          if (Array.isArray(serverDb.expenses)) {
            const validServerExpenses = serverDb.expenses.filter(
              (ex: BusinessExpense) => !deletedExpenseSet.has(ex.id)
            );
            setExpenses((current) => {
              const serverById = new Map<string, BusinessExpense>(
                validServerExpenses.map((ex: BusinessExpense) => [ex.id, ex])
              );
              const mergedList: BusinessExpense[] = [];
              const seenIds = new Set<string>();
              for (const localEx of current) {
                if (deletedExpenseSet.has(localEx.id)) continue;
                seenIds.add(localEx.id);
                const serverEx = serverById.get(localEx.id);
                if (!serverEx || pendingSyncExpenseIdsRef.current.has(localEx.id)) {
                  mergedList.push(localEx);
                } else {
                  mergedList.push(serverEx);
                }
              }
              for (const serverEx of validServerExpenses) {
                if (!seenIds.has(serverEx.id) && !deletedExpenseSet.has(serverEx.id)) {
                  mergedList.push(serverEx);
                }
              }
              mergedList.sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));
              expensesRef.current = mergedList;
              safeSetStorageItem(STORAGE_KEYS.EXPENSES, JSON.stringify(mergedList));
              return mergedList;
            });
          }

          // Treasury Accounts (excluding deleted)
          if (Array.isArray(serverDb.treasuryAccounts)) {
            const validServerAccounts = serverDb.treasuryAccounts.filter(
              (acc: TreasuryAccount) => !deletedTreasuryAccountSet.has(acc.id)
            );
            setTreasuryAccounts((current) => {
              const serverById = new Map<string, TreasuryAccount>(
                validServerAccounts.map((acc: TreasuryAccount) => [acc.id, acc])
              );
              const mergedList: TreasuryAccount[] = [];
              const seenIds = new Set<string>();
              for (const localAcc of current) {
                if (deletedTreasuryAccountSet.has(localAcc.id)) continue;
                seenIds.add(localAcc.id);
                const serverAcc = serverById.get(localAcc.id);
                if (!serverAcc || pendingSyncTreasuryAccountIdsRef.current.has(localAcc.id)) {
                  mergedList.push(localAcc);
                } else {
                  mergedList.push(serverAcc);
                }
              }
              for (const serverAcc of validServerAccounts) {
                if (!seenIds.has(serverAcc.id) && !deletedTreasuryAccountSet.has(serverAcc.id)) {
                  mergedList.push(serverAcc);
                }
              }
              treasuryAccountsRef.current = mergedList;
              safeSetStorageItem(STORAGE_KEYS.TREASURY_ACCOUNTS, JSON.stringify(mergedList));
              return mergedList;
            });
          }

          // Treasury Commitments (excluding deleted)
          if (Array.isArray(serverDb.treasuryCommitments)) {
            const validServerCommitments = serverDb.treasuryCommitments.filter(
              (cm: TreasuryCommitment) => !deletedTreasuryCommitmentSet.has(cm.id)
            );
            setTreasuryCommitments((current) => {
              const serverById = new Map<string, TreasuryCommitment>(
                validServerCommitments.map((cm: TreasuryCommitment) => [cm.id, cm])
              );
              const mergedList: TreasuryCommitment[] = [];
              const seenIds = new Set<string>();
              for (const localCm of current) {
                if (deletedTreasuryCommitmentSet.has(localCm.id)) continue;
                seenIds.add(localCm.id);
                const serverCm = serverById.get(localCm.id);
                if (!serverCm || pendingSyncTreasuryCommitmentIdsRef.current.has(localCm.id)) {
                  mergedList.push(localCm);
                } else {
                  mergedList.push(serverCm);
                }
              }
              for (const serverCm of validServerCommitments) {
                if (!seenIds.has(serverCm.id) && !deletedTreasuryCommitmentSet.has(serverCm.id)) {
                  mergedList.push(serverCm);
                }
              }
              mergedList.sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
              treasuryCommitmentsRef.current = mergedList;
              safeSetStorageItem(STORAGE_KEYS.TREASURY_COMMITMENTS, JSON.stringify(mergedList));
              return mergedList;
            });
          }

          // Treasury Movements (excluding deleted)
          if (Array.isArray(serverDb.treasuryMovements)) {
            const validServerMovements = serverDb.treasuryMovements.filter(
              (mv: TreasuryMovement) => !deletedTreasuryMovementSet.has(mv.id)
            );
            setTreasuryMovements((current) => {
              const serverById = new Map<string, TreasuryMovement>(
                validServerMovements.map((mv: TreasuryMovement) => [mv.id, mv])
              );
              const mergedList: TreasuryMovement[] = [];
              const seenIds = new Set<string>();
              for (const localMv of current) {
                if (deletedTreasuryMovementSet.has(localMv.id)) continue;
                seenIds.add(localMv.id);
                const serverMv = serverById.get(localMv.id);
                if (!serverMv || pendingSyncTreasuryMovementIdsRef.current.has(localMv.id)) {
                  mergedList.push(localMv);
                } else {
                  mergedList.push(serverMv);
                }
              }
              for (const serverMv of validServerMovements) {
                if (!seenIds.has(serverMv.id) && !deletedTreasuryMovementSet.has(serverMv.id)) {
                  mergedList.push(serverMv);
                }
              }
              mergedList.sort(
                (a, b) =>
                  (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
                  (b.createdAt || '').localeCompare(a.createdAt || '')
              );
              treasuryMovementsRef.current = mergedList;
              safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(mergedList));
              return mergedList;
            });
          }

          // Treasury Debts (excluding deleted)
          if (Array.isArray(serverDb.treasuryDebts)) {
            const validServerDebts = serverDb.treasuryDebts.filter(
              (d: TreasuryDebt) => !deletedTreasuryDebtSet.has(d.id)
            );
            setTreasuryDebts((current) => {
              const serverById = new Map<string, TreasuryDebt>(
                validServerDebts.map((d: TreasuryDebt) => [d.id, d])
              );
              const mergedList: TreasuryDebt[] = [];
              const seenIds = new Set<string>();
              for (const localDebt of current) {
                if (deletedTreasuryDebtSet.has(localDebt.id)) continue;
                seenIds.add(localDebt.id);
                const serverDebt = serverById.get(localDebt.id);
                if (!serverDebt || pendingSyncTreasuryDebtIdsRef.current.has(localDebt.id)) {
                  mergedList.push(localDebt);
                } else {
                  mergedList.push(serverDebt);
                }
              }
              for (const serverDebt of validServerDebts) {
                if (!seenIds.has(serverDebt.id) && !deletedTreasuryDebtSet.has(serverDebt.id)) {
                  mergedList.push(serverDebt);
                }
              }
              mergedList.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
              treasuryDebtsRef.current = mergedList;
              safeSetStorageItem(STORAGE_KEYS.TREASURY_DEBTS, JSON.stringify(mergedList));
              return mergedList;
            });
          }

          // POS Open Accounts (excluding deleted)
          if (Array.isArray(serverDb.openAccounts)) {
            const validServerAccounts = serverDb.openAccounts.filter(
              (a: OpenAccount) => !deletedOpenAccountSet.has(a.id)
            );
            setOpenAccounts((current) => {
              const serverById = new Map<string, OpenAccount>(
                validServerAccounts.map((a: OpenAccount) => [a.id, a])
              );
              const mergedList: OpenAccount[] = [];
              const seenIds = new Set<string>();
              for (const localAcc of current) {
                if (deletedOpenAccountSet.has(localAcc.id)) continue;
                seenIds.add(localAcc.id);
                const serverAcc = serverById.get(localAcc.id);
                if (!serverAcc || pendingSyncOpenAccountIdsRef.current.has(localAcc.id)) {
                  mergedList.push(localAcc);
                } else {
                  mergedList.push(serverAcc);
                }
              }
              for (const serverAcc of validServerAccounts) {
                if (!seenIds.has(serverAcc.id) && !deletedOpenAccountSet.has(serverAcc.id)) {
                  mergedList.push(serverAcc);
                }
              }
              mergedList.sort((a, b) => (b.updatedAt || b.openedAt || '').localeCompare(a.updatedAt || a.openedAt || ''));
              openAccountsRef.current = mergedList;
              safeSetStorageItem(STORAGE_KEYS.OPEN_ACCOUNTS, JSON.stringify(mergedList));
              return mergedList;
            });
          }

          // Admin Pending Tasks (excluding deleted)
          if (Array.isArray(serverDb.adminTasks)) {
            const validServerTasks = serverDb.adminTasks.filter(
              (t: AdminTask) => !deletedAdminTaskSet.has(t.id)
            );
            setAdminTasks((current) => {
              const serverById = new Map<string, AdminTask>(
                validServerTasks.map((t: AdminTask) => [t.id, t])
              );
              const mergedList: AdminTask[] = [];
              const seenIds = new Set<string>();
              for (const localTask of current) {
                if (deletedAdminTaskSet.has(localTask.id)) continue;
                seenIds.add(localTask.id);
                const serverTask = serverById.get(localTask.id);
                if (!serverTask || pendingSyncAdminTaskIdsRef.current.has(localTask.id)) {
                  mergedList.push(localTask);
                } else {
                  const localTs = localTask.updatedAt || localTask.createdAt || '';
                  const serverTs = serverTask.updatedAt || serverTask.createdAt || '';
                  mergedList.push(localTs > serverTs ? localTask : serverTask);
                }
              }
              for (const serverTask of validServerTasks) {
                if (!seenIds.has(serverTask.id) && !deletedAdminTaskSet.has(serverTask.id)) {
                  mergedList.push(serverTask);
                }
              }
              mergedList.sort((a, b) =>
                `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`)
              );
              adminTasksRef.current = mergedList;
              safeSetStorageItem(STORAGE_KEYS.ADMIN_TASKS, JSON.stringify(mergedList));
              return mergedList;
            });
          }
          if (Array.isArray(serverDb.users)) {
            const deletedUsersSet = new Set(deletedIdsRef.current.users);
            const serverStaff = (serverDb.users as AppUser[]).filter(
              (u) => (u.role === 'EMPLEADO' || u.role === 'ADMIN') && !deletedUsersSet.has(u.id)
            );
            setStaffUsers((prev) => {
              const map = new Map<string, AppUser>();
              for (const su of serverStaff) map.set(su.id, su);
              for (const lu of prev) {
                if (deletedUsersSet.has(lu.id)) continue;
                const existing = map.get(lu.id);
                if (!existing) {
                  map.set(lu.id, lu);
                } else {
                  map.set(lu.id, {
                    ...existing,
                    ...lu,
                    passwordHash: lu.passwordHash || existing.passwordHash,
                  });
                }
              }
              const merged = Array.from(map.values());
              staffUsersRef.current = merged;
              return merged;
            });
          }
          if (Array.isArray(serverDb.staffAttendance)) {
            const delSet = new Set(deletedIdsRef.current.staffAttendance);
            setStaffAttendance((prev) => {
              const map = new Map<string, StaffAttendanceRecord>();
              for (const r of serverDb.staffAttendance as StaffAttendanceRecord[]) {
                if (!delSet.has(r.id)) map.set(r.id, r);
              }
              for (const l of prev) {
                if (!delSet.has(l.id)) {
                  const r = map.get(l.id);
                  if (!r || (l.updatedAt || l.createdAt) > (r.updatedAt || r.createdAt)) {
                    map.set(l.id, l);
                  }
                }
              }
              const merged = Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
              staffAttendanceRef.current = merged;
              return merged;
            });
          }
          if (Array.isArray(serverDb.staffNotifications)) {
            const delSet = new Set(deletedIdsRef.current.staffNotifications);
            setStaffNotifications((prev) => {
              const map = new Map<string, StaffNotification>();
              for (const n of serverDb.staffNotifications as StaffNotification[]) {
                if (!delSet.has(n.id)) map.set(n.id, n);
              }
              for (const l of prev) {
                if (!delSet.has(l.id)) {
                  const r = map.get(l.id);
                  if (!r || (l.readAt && !r.readAt)) {
                    map.set(l.id, l);
                  }
                }
              }
              const merged = Array.from(map.values()).sort((a, b) =>
                (b.createdAt || '').localeCompare(a.createdAt || '')
              );
              staffNotificationsRef.current = merged;
              return merged;
            });
          }
        }
      } catch (err) {
        console.warn('Servidor de datos no respondió, usando datos locales:', err);
      } finally {
        if (isMounted) {
          isInitialLoaded.current = true;
          // Flush merged state back to /api/data if Firestore hydrated ahead of /api/data
          queueMicrotask(() => {
            fetch('/api/data', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                settings: settingsRef.current,
                products: productsRef.current,
                customers: customersRef.current,
                sales: salesRef.current,
                serviceOrders: serviceOrdersRef.current,
                onlineOrders: onlineOrdersRef.current,
                technicians: techniciansRef.current,
                serviceCommissions: serviceCommissionsRef.current,
                technicianPayouts: technicianPayoutsRef.current,
                suppliers: suppliersRef.current,
                purchaseOrders: purchaseOrdersRef.current,
                expenses: expensesRef.current,
                treasuryAccounts: treasuryAccountsRef.current,
                treasuryCommitments: treasuryCommitmentsRef.current,
                treasuryMovements: treasuryMovementsRef.current,
                treasuryDebts: treasuryDebtsRef.current,
                openAccounts: openAccountsRef.current,
                adminTasks: adminTasksRef.current,
                staffAttendance: staffAttendanceRef.current,
                staffNotifications: staffNotificationsRef.current,
                users: staffUsersRef.current,
                deletedIds: deletedIdsRef.current,
              }),
            }).catch(() => {});
          });
        }
      }
    }

    loadServerData();

    return () => {
      isMounted = false;
    };
  }, []);

  // Firebase Real-Time Firestore Synchronization
  const [isFirebaseConnected, setIsFirebaseConnected] = useState<boolean>(true);
  const [firebaseSyncStatus, setFirebaseSyncStatus] = useState<'synced' | 'syncing' | 'error' | 'idle'>('synced');
  const firestoreSyncedFlags = useRef({
    products: false,
    customers: false,
    sales: false,
    serviceOrders: false,
    onlineOrders: false,
    technicians: false,
    serviceCommissions: false,
    technicianPayouts: false,
    suppliers: false,
    purchaseOrders: false,
    expenses: false,
    treasuryAccounts: false,
    treasuryCommitments: false,
    treasuryMovements: false,
    treasuryDebts: false,
    openAccounts: false,
    adminTasks: false,
    staffUsers: false,
    staffAttendance: false,
    staffNotifications: false,
    insumosForros: false,
    fichasForros: false,
    ordenesFabricacionForros: false,
  });
  const seenFirestoreIdsRef = useRef<{
    products: Set<string>;
    customers: Set<string>;
    sales: Set<string>;
    serviceOrders: Set<string>;
    onlineOrders: Set<string>;
    technicians: Set<string>;
    serviceCommissions: Set<string>;
    technicianPayouts: Set<string>;
    suppliers: Set<string>;
    purchaseOrders: Set<string>;
    expenses: Set<string>;
    treasuryAccounts: Set<string>;
    treasuryCommitments: Set<string>;
    treasuryMovements: Set<string>;
    treasuryDebts: Set<string>;
    openAccounts: Set<string>;
    adminTasks: Set<string>;
    staffUsers: Set<string>;
    staffAttendance: Set<string>;
    staffNotifications: Set<string>;
    insumosForros: Set<string>;
    fichasForros: Set<string>;
    ordenesFabricacionForros: Set<string>;
  }>({
    products: new Set(),
    customers: new Set(),
    sales: new Set(),
    serviceOrders: new Set(),
    onlineOrders: new Set(),
    technicians: new Set(),
    serviceCommissions: new Set(),
    technicianPayouts: new Set(),
    suppliers: new Set(),
    purchaseOrders: new Set(),
    expenses: new Set(),
    treasuryAccounts: new Set(),
    treasuryCommitments: new Set(),
    treasuryMovements: new Set(),
    treasuryDebts: new Set(),
    openAccounts: new Set(),
    adminTasks: new Set(),
    staffUsers: new Set(),
    staffAttendance: new Set(),
    staffNotifications: new Set(),
    insumosForros: new Set(),
    fichasForros: new Set(),
    ordenesFabricacionForros: new Set(),
  });

  useEffect(() => {
    let unsubs: Array<() => void> = [];
    let isCancelled = false;

    const applyTombstonesToState = (merged: DeletedIdsMap) => {
      const delSales = new Set([...DEMO_SALE_IDS, ...merged.sales]);
      const delProds = new Set(merged.products);
      const delCusts = new Set(merged.customers);
      const delServ = new Set(merged.serviceOrders);
      const delOnl = new Set(merged.onlineOrders);
      const delTechs = new Set(merged.technicians);
      const delComms = new Set(merged.serviceCommissions);
      const delPayouts = new Set(merged.technicianPayouts);
      const delSuppliers = new Set(merged.suppliers);
      const delPurchaseOrders = new Set(merged.purchaseOrders);
      const delExpenses = new Set(merged.expenses);
      const delTreasuryAccounts = new Set(merged.treasuryAccounts);
      const delTreasuryCommitments = new Set(merged.treasuryCommitments);
      const delTreasuryMovements = new Set(merged.treasuryMovements);
      const delTreasuryDebts = new Set(merged.treasuryDebts);
      const delOpenAccounts = new Set(merged.openAccounts);
      const delAdminTasks = new Set(merged.adminTasks);
      const delUsers = new Set(merged.users);
      const delStaffAttendance = new Set(merged.staffAttendance);
      const delStaffNotifications = new Set(merged.staffNotifications);
      const delInsumosForros = new Set(merged.insumosForros);
      const delFichasForros = new Set(merged.fichasForros);
      const delOrdenesFabricacion = new Set(merged.ordenesFabricacionForros);

      setSales((prev) => {
        const next = prev.filter((s) => !delSales.has(s.id));
        if (next.length === prev.length) return prev;
        salesRef.current = next;
        return next;
      });
      Array.from(pendingSyncSaleIdsRef.current).forEach((id) => {
        if (delSales.has(id)) clearSalePendingSync(id);
      });
      idbRemoveSalesByIds(delSales).catch(() => {});
      setProducts((prev) => prev.filter((p) => !delProds.has(p.id)));
      setCustomers((prev) => prev.filter((c) => !delCusts.has(c.id)));
      setServiceOrders((prev) => prev.filter((o) => !delServ.has(o.id)));
      setOnlineOrders((prev) => prev.filter((o) => !delOnl.has(o.id)));
      setTechnicians((prev) => prev.filter((t) => !delTechs.has(t.id)));
      setServiceCommissions((prev) => prev.filter((c) => !delComms.has(c.id)));
      setTechnicianPayouts((prev) => prev.filter((p) => !delPayouts.has(p.id)));
      setSuppliers((prev) => prev.filter((s) => !delSuppliers.has(s.id)));
      setPurchaseOrders((prev) => prev.filter((po) => !delPurchaseOrders.has(po.id)));
      setExpenses((prev) => prev.filter((ex) => !delExpenses.has(ex.id)));
      setTreasuryAccounts((prev) => prev.filter((acc) => !delTreasuryAccounts.has(acc.id)));
      setTreasuryCommitments((prev) => prev.filter((cm) => !delTreasuryCommitments.has(cm.id)));
      setTreasuryMovements((prev) => {
        const next = prev.filter((mv) => !delTreasuryMovements.has(mv.id));
        if (next.length === prev.length) return prev;
        treasuryMovementsRef.current = next;
        return next;
      });
      Array.from(pendingSyncTreasuryMovementIdsRef.current).forEach((id) => {
        if (delTreasuryMovements.has(id)) clearTreasuryMovementPendingSync(id);
      });
      setTreasuryDebts((prev) => prev.filter((d) => !delTreasuryDebts.has(d.id)));
      setOpenAccounts((prev) => prev.filter((a) => !delOpenAccounts.has(a.id)));
      setAdminTasks((prev) => prev.filter((t) => !delAdminTasks.has(t.id)));
      setStaffUsers((prev) => prev.filter((u) => u.role === 'ADMIN' || !delUsers.has(u.id)));
      setStaffAttendance((prev) => prev.filter((a) => !delStaffAttendance.has(a.id)));
      setStaffNotifications((prev) => prev.filter((n) => !delStaffNotifications.has(n.id)));
      setInsumosForros((prev) => prev.filter((i) => !delInsumosForros.has(i.id)));
      setFichasForros((prev) => prev.filter((f) => !delFichasForros.has(f.id)));
      setOrdenesFabricacionForros((prev) => prev.filter((o) => !delOrdenesFabricacion.has(o.id)));
    };

    async function initFirestore() {
      try {
        testFirestoreConnection()
          .then((connected) => {
            if (!isCancelled) setIsFirebaseConnected(connected);
          })
          .catch(() => {
            if (!isCancelled) setIsFirebaseConnected(false);
          });

        // 0A. Fetch deletedIds registry FIRST before starting collection listeners so tombstones are fresh
        try {
          const initialDeleted = await fetchDeletedIdsFromFirestore();
          if (isCancelled) return;
          if (initialDeleted) {
            const mergedInit = mergeDeletedMaps(deletedIdsRef.current, initialDeleted);
            deletedIdsRef.current = mergedInit;
            setDeletedIds(mergedInit);
            try {
              safeSetStorageItem(STORAGE_KEYS.DELETED_IDS, JSON.stringify(mergedInit));
            } catch {}
            applyTombstonesToState(mergedInit);
          }
        } finally {
          if (!isCancelled) {
            resolveDeletedIdsReady();
          }
        }

        // 0B. Real-time tombstones listener (ensures deletions persist across devices/sessions)
        const unsubDeleted = subscribeToDeletedIds((remoteDeleted, meta) => {
          const merged = mergeDeletedMaps(deletedIdsRef.current, remoteDeleted);
          deletedIdsRef.current = merged;
          setDeletedIds(merged);
          try {
            safeSetStorageItem(STORAGE_KEYS.DELETED_IDS, JSON.stringify(merged));
          } catch {}
          applyTombstonesToState(merged);
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;
          if (isServerConfirmed) {
            if (!isCancelled) setIsFirebaseConnected(true);
            lastRemoteDeletedIdsRef.current = remoteDeleted;
            pushMissingLocalTombstones(remoteDeleted);
          }
        });

        // 1. Real-time products listener (NON-DESTRUCTIVE merge: preserves & uploads unsynced local items)
        const unsubProducts = subscribeToProducts((firestoreProducts, meta) => {
          if (!Array.isArray(firestoreProducts)) return;
          const delSet = new Set(deletedIdsRef.current.products);
          firestoreProducts.forEach((p) => {
            if (delSet.has(p.id) || DEMO_PRODUCT_IDS.has(p.id)) {
              removeProductFromFirestore(p.id).catch(() => {});
            }
          });
          const cleanProds = firestoreProducts
            .filter((p) => !DEMO_PRODUCT_IDS.has(p.id) && !delSet.has(p.id))
            .map((p) => {
              let updatedImg = normalizeImageUrl(p.imageUrl);
              if (p.name?.toLowerCase().includes('maleta') && (!updatedImg || updatedImg.includes('brake_kit'))) {
                updatedImg = PRESET_PRODUCT_IMAGES.maletaParaMoto;
              }
              return { ...p, imageUrl: updatedImg || p.imageUrl || PRESET_PRODUCT_IMAGES.brakeKit };
            });

          const remoteIdSet = new Set(cleanProds.map((p) => p.id));
          const prevSeen = seenFirestoreIdsRef.current.products;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;
          if (isServerConfirmed && !isCancelled) {
            setIsFirebaseConnected(true);
          }

          setProducts((prev) => {
            const unsyncedLocal = prev.filter(
              (p) =>
                !DEMO_PRODUCT_IDS.has(p.id) &&
                !delSet.has(p.id) &&
                !remoteIdSet.has(p.id) &&
                (!isServerConfirmed || !prevSeen.has(p.id))
            );
            if (unsyncedLocal.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                unsyncedLocal.forEach((p) => syncProductToFirestore(p).catch(() => {}));
              });
            }
            const merged = [...cleanProds, ...unsyncedLocal];
            if (merged.length > 0 || firestoreSyncedFlags.current.products) {
              productsRef.current = merged;
              return merged;
            }
            return prev;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.products = remoteIdSet;
            firestoreSyncedFlags.current.products = true;
          }
          setFirebaseSyncStatus('synced');
        });

        // 2. Real-time settings and BCV rate listener
        const unsubSettings = subscribeToSettings((firestoreSettings) => {
          if (firestoreSettings && firestoreSettings.commercialName) {
            setSettings((prev) => {
              const remoteCustom = Array.isArray(firestoreSettings.customCategories)
                ? firestoreSettings.customCategories
                : [];
              const localCustom = Array.isArray(prev.customCategories)
                ? prev.customCategories
                : [];
              const mergedCustom = Array.from(new Set([...remoteCustom, ...localCustom]));
              const remoteHiddenCategories = Array.isArray(firestoreSettings.hiddenDefaultCategories)
                ? firestoreSettings.hiddenDefaultCategories
                : [];
              const localHiddenCategories = Array.isArray(prev.hiddenDefaultCategories)
                ? prev.hiddenDefaultCategories
                : [];
              const mergedHiddenCategories = Array.from(
                new Set([...remoteHiddenCategories, ...localHiddenCategories])
              );
              const remoteCustomModels = Array.isArray(firestoreSettings.customModelCategories)
                ? firestoreSettings.customModelCategories
                : [];
              const localCustomModels = Array.isArray(prev.customModelCategories)
                ? prev.customModelCategories
                : [];
              const mergedCustomModels = Array.from(
                new Set([...remoteCustomModels, ...localCustomModels])
              );
              const remoteHiddenModels = Array.isArray(firestoreSettings.hiddenDefaultModelCategories)
                ? firestoreSettings.hiddenDefaultModelCategories
                : [];
              const localHiddenModels = Array.isArray(prev.hiddenDefaultModelCategories)
                ? prev.hiddenDefaultModelCategories
                : [];
              const mergedHiddenModels = Array.from(
                new Set([...remoteHiddenModels, ...localHiddenModels])
              );
              const remoteCustomExpenses = Array.isArray(firestoreSettings.customExpenseCategories)
                ? firestoreSettings.customExpenseCategories
                : [];
              const localCustomExpenses = Array.isArray(prev.customExpenseCategories)
                ? prev.customExpenseCategories
                : [];
              const mergedCustomExpenses = Array.from(
                new Set([...remoteCustomExpenses, ...localCustomExpenses])
              );
              const remoteCustomIncomes = Array.isArray(firestoreSettings.customIncomeCategories)
                ? firestoreSettings.customIncomeCategories
                : [];
              const localCustomIncomes = Array.isArray(prev.customIncomeCategories)
                ? prev.customIncomeCategories
                : [];
              const mergedCustomIncomes = Array.from(
                new Set([...remoteCustomIncomes, ...localCustomIncomes])
              );
              const remoteCustomCommitments = Array.isArray(firestoreSettings.customCommitmentCategories)
                ? firestoreSettings.customCommitmentCategories
                : [];
              const localCustomCommitments = Array.isArray(prev.customCommitmentCategories)
                ? prev.customCommitmentCategories
                : [];
              const mergedCustomCommitments = Array.from(
                new Set([...remoteCustomCommitments, ...localCustomCommitments])
              );
              const remoteCustomPosBanks = Array.isArray(firestoreSettings.customExpensePosBanks)
                ? firestoreSettings.customExpensePosBanks
                : [];
              const localCustomPosBanks = Array.isArray(prev.customExpensePosBanks)
                ? prev.customExpensePosBanks
                : [];
              const mergedCustomPosBanks = Array.from(
                new Set([...remoteCustomPosBanks, ...localCustomPosBanks])
              );
              const remoteSavedMaterialSuppliers = Array.isArray(
                firestoreSettings.savedMaterialSuppliers
              )
                ? firestoreSettings.savedMaterialSuppliers
                : [];
              const localSavedMaterialSuppliers = Array.isArray(prev.savedMaterialSuppliers)
                ? prev.savedMaterialSuppliers
                : [];
              const mergedSavedMaterialSuppliers = Array.from(
                new Set([...remoteSavedMaterialSuppliers, ...localSavedMaterialSuppliers])
              );
              const baseNextSettings: BusinessSettings = {
                ...firestoreSettings,
                ...(mergedCustom.length > 0 ? { customCategories: mergedCustom } : {}),
                ...(mergedHiddenCategories.length > 0
                  ? { hiddenDefaultCategories: mergedHiddenCategories }
                  : {}),
                ...(mergedCustomModels.length > 0
                  ? { customModelCategories: mergedCustomModels }
                  : {}),
                ...(mergedHiddenModels.length > 0
                  ? { hiddenDefaultModelCategories: mergedHiddenModels }
                  : {}),
                ...(mergedCustomExpenses.length > 0
                  ? { customExpenseCategories: mergedCustomExpenses }
                  : {}),
                ...(mergedCustomIncomes.length > 0
                  ? { customIncomeCategories: mergedCustomIncomes }
                  : {}),
                ...(mergedCustomCommitments.length > 0
                  ? { customCommitmentCategories: mergedCustomCommitments }
                  : {}),
                ...(mergedCustomPosBanks.length > 0
                  ? { customExpensePosBanks: mergedCustomPosBanks }
                  : {}),
                ...(mergedSavedMaterialSuppliers.length > 0
                  ? { savedMaterialSuppliers: mergedSavedMaterialSuppliers }
                  : {}),
              };
              const { merged: nextSettings, shouldPushLiveToCloud } = applyFreshBcvIfNewer(
                baseNextSettings,
                prev
              );
              settingsRef.current = nextSettings;
              try {
                safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(nextSettings));
              } catch {}
              if (shouldPushLiveToCloud) {
                queueMicrotask(() => {
                  syncSettingsToFirestore(nextSettings).catch(() => {});
                });
              }
              return nextSettings;
            });
            setFirebaseSyncStatus('synced');
          }
        });

        // 6B. Real-time Users (Admin + Employees) listener — kept active for staff login
        const unsubUsers = subscribeToUsers((firestoreUsers, meta) => {
          if (!Array.isArray(firestoreUsers)) return;
          const delSet = new Set(deletedIdsRef.current.users);
          const cleanStaff = firestoreUsers.filter(
            (u) => (u.role === 'EMPLEADO' || u.role === 'ADMIN') && (u.role === 'ADMIN' || !delSet.has(u.id))
          );
          const remoteById = new Map(cleanStaff.map((u) => [u.id, u]));
          const remoteIdSet = new Set(cleanStaff.map((u) => u.id));
          const prevSeen = seenFirestoreIdsRef.current.staffUsers;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => pendingSyncStaffUserIdsRef.current.delete(id));
          }

          setStaffUsers((prev) => {
            const toUpload: AppUser[] = [];
            const mergedMap = new Map<string, AppUser>();
            for (const ru of cleanStaff) mergedMap.set(ru.id, ru);

            for (const lu of prev) {
              if (lu.role !== 'ADMIN' && delSet.has(lu.id)) continue;
              const ru = remoteById.get(lu.id);
              const isPendingLocal = pendingSyncStaffUserIdsRef.current.has(lu.id);
              const isNewerLocal =
                ru &&
                (lu.updatedAt || lu.createdAt) &&
                (!(ru.updatedAt || ru.createdAt) ||
                  (lu.updatedAt || lu.createdAt) > (ru.updatedAt || ru.createdAt));

              if (!ru) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(lu.id)) {
                  mergedMap.set(lu.id, lu);
                  toUpload.push(lu);
                }
              } else if (isPendingLocal || isNewerLocal) {
                mergedMap.set(lu.id, { ...ru, ...lu, passwordHash: lu.passwordHash || ru.passwordHash });
                toUpload.push({ ...ru, ...lu, passwordHash: lu.passwordHash || ru.passwordHash });
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((u) => {
                  pendingSyncStaffUserIdsRef.current.add(u.id);
                  syncUserToFirestore(u)
                    .then(() => pendingSyncStaffUserIdsRef.current.delete(u.id))
                    .catch(() => {});
                });
              });
            }

            const merged = Array.from(mergedMap.values());
            staffUsersRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.staffUsers = remoteIdSet;
            firestoreSyncedFlags.current.staffUsers = true;
          }
        });

        unsubs = [
          unsubDeleted,
          unsubProducts,
          unsubSettings,
          unsubUsers,
        ];
      } catch (err) {
        console.warn('Error starting core Firestore real-time listeners:', err);
        if (!isCancelled) {
          resolveDeletedIdsReady();
        }
      }
    }

    initFirestore();

    return () => {
      isCancelled = true;
      unsubs.forEach((u) => {
        try {
          u();
        } catch {}
      });
    };
  }, []);

  // On-demand full sales history loader & real-time listener (only runs for views that require historical sales; skipped in Facturar POS)
  useEffect(() => {
    if (!salesHistoryRequested) return;
    let isCancelled = false;
    let unsubSales: (() => void) | null = null;

    const mergeSalesBatch = (incoming: Sale[]) => {
      if (!Array.isArray(incoming) || incoming.length === 0) return;
      const delSet = new Set([...DEMO_SALE_IDS, ...deletedIdsRef.current.sales]);
      const clean = incoming.filter((s) => s && typeof s === 'object' && typeof s.id === 'string' && !delSet.has(s.id));
      clean.forEach((s) => bumpLatestInvoiceSeq(extractInvoiceSeq(s.invoiceNumber)));
      if (clean.length === 0) return;

      setSales((prev) => {
        const mergedMap = new Map<string, Sale>();
        for (const s of clean) mergedMap.set(s.id, s);
        for (const s of prev) {
          if (delSet.has(s.id)) continue;
          if (!mergedMap.has(s.id) || pendingSyncSaleIdsRef.current.has(s.id)) {
            mergedMap.set(s.id, s);
          }
        }
        const sorted = Array.from(mergedMap.values()).sort((a, b) =>
          (b.createdAt || '').localeCompare(a.createdAt || '')
        );
        salesRef.current = sorted;
        return sorted;
      });
    };

    async function loadSalesHistoryOnDemand() {
      try {
        // 0. Wait briefly for fresh tombstones so deleted sales are not hydrated from stale cache
        await waitForDeletedIdsReady(4000);
        if (isCancelled) return;

        // 1. Hydrate from IndexedDB first for instant display
        const cachedSales = await idbGet<Sale[]>(IDB_CACHE_KEYS.SALES);
        if (!isCancelled && Array.isArray(cachedSales) && cachedSales.length > 0) {
          mergeSalesBatch(cachedSales);
          salesHistoryLoadedRef.current = true;
          setIsSalesHistoryLoaded(true);
        }

        // 2. Fetch from local server DB if not yet confirmed by Firestore
        if (!isCancelled && !firestoreSyncedFlags.current.sales) {
          try {
            const res = await fetch('/api/data');
            if (res.ok) {
              const json = await res.json();
              if (!isCancelled && json?.success && Array.isArray(json.data?.sales)) {
                mergeSalesBatch(json.data.sales);
                salesHistoryLoadedRef.current = true;
                setIsSalesHistoryLoaded(true);
              }
            }
          } catch {}
        }

        if (isCancelled) return;

        // 3. Subscribe to Firestore sales only when a history-dependent module is active
        unsubSales = subscribeToSales((firestoreSales, meta) => {
          if (!Array.isArray(firestoreSales)) return;
          const delSet = new Set([...DEMO_SALE_IDS, ...deletedIdsRef.current.sales]);
          firestoreSales.forEach((s) => {
            if (delSet.has(s.id)) {
              removeSaleFromFirestore(s.id).catch(() => {});
            }
          });
          const cleanRemoteSales = firestoreSales.filter((s) => !delSet.has(s.id));
          cleanRemoteSales.forEach((s) => bumpLatestInvoiceSeq(extractInvoiceSeq(s.invoiceNumber)));
          const remoteById = new Map<string, Sale>(cleanRemoteSales.map((s) => [s.id, s]));
          const remoteIdSet = new Set(cleanRemoteSales.map((s) => s.id));
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => {
              if (pendingSyncSaleIdsRef.current.has(id)) {
                clearSalePendingSync(id);
              }
            });
          }

          setSales((prev) => {
            const toUpload: Sale[] = [];
            const mergedMap = new Map<string, Sale>();

            for (const remoteSale of cleanRemoteSales) {
              mergedMap.set(remoteSale.id, remoteSale);
            }

            for (const localSale of prev) {
              if (delSet.has(localSale.id)) continue;

              const isPendingLocal = pendingSyncSaleIdsRef.current.has(localSale.id);
              const inRemote = remoteById.has(localSale.id);

              if (!inRemote) {
                if (isPendingLocal) {
                  mergedMap.set(localSale.id, localSale);
                  toUpload.push(localSale);
                } else if (!isServerConfirmed) {
                  mergedMap.set(localSale.id, localSale);
                }
              } else if (isPendingLocal) {
                mergedMap.set(localSale.id, localSale);
                toUpload.push(localSale);
              }
            }

            const mergedSorted = Array.from(mergedMap.values()).sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            );

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((s) => {
                  if (!syncInFlightSaleTimestampsRef.current.has(s.id)) {
                    syncSaleWithRetry(s);
                  }
                });
              });
            }

            salesRef.current = mergedSorted;
            return mergedSorted;
          });

          salesHistoryLoadedRef.current = true;
          setIsSalesHistoryLoaded(true);

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.sales = remoteIdSet;
            firestoreSyncedFlags.current.sales = true;
          }
          setFirebaseSyncStatus('synced');
        });
      } catch (err) {
        console.warn('Error loading sales history on demand:', err);
      }
    }

    loadSalesHistoryOnDemand();

    return () => {
      isCancelled = true;
      if (unsubSales) {
        try {
          unsubSales();
        } catch {}
      }
    };
  }, [salesHistoryRequested]);

  // On-demand recent invoices query for Facturar POS (fetches only top N invoices without loading full history into state)
  const fetchRecentSalesOnDemand = async (options?: {
    limit?: number;
    search?: string;
  }): Promise<{
    sales: Sale[];
    totalCount: number;
    hasMore: boolean;
    source: 'firestore' | 'server' | 'cache';
  }> => {
    const requestedLimit = Math.min(Math.max(1, options?.limit ?? 15), 100);
    const searchTerm = (options?.search || '').trim();
    const delSet = new Set([...DEMO_SALE_IDS, ...deletedIdsRef.current.sales]);
    const combinedMap = new Map<string, Sale>();

    // Always include any newly emitted session sales currently in memory
    for (const localSale of salesRef.current) {
      if (localSale && localSale.id && !delSet.has(localSale.id)) {
        combinedMap.set(localSale.id, localSale);
      }
    }

    let source: 'firestore' | 'server' | 'cache' = 'cache';
    let serverTotalCount = 0;
    let serverHasMore = false;

    // 1. Try lightweight paginated server endpoint first (zero Firestore reads, instant search/pagination)
    try {
      const qs = new URLSearchParams({
        limit: String(requestedLimit),
        ...(searchTerm ? { search: searchTerm } : {}),
      });
      const res = await fetch(`/api/sales/recent?${qs.toString()}`);
      if (res.ok) {
        const json = await res.json();
        if (json?.success && Array.isArray(json.sales)) {
          if (typeof json.latestInvoiceSeq === 'number') {
            bumpLatestInvoiceSeq(json.latestInvoiceSeq);
          }
          for (const s of json.sales as Sale[]) {
            if (s && s.id && !delSet.has(s.id) && !combinedMap.has(s.id)) {
              combinedMap.set(s.id, s);
            }
          }
          serverTotalCount = Number(json.totalCount) || combinedMap.size;
          serverHasMore = Boolean(json.hasMore);
          source = 'server';
        }
      }
    } catch {}

    // 2. Also query bounded Firestore top-N (only N docs, never full collection) when no text search is active
    if (!searchTerm) {
      try {
        const cloudRecent = await fetchRecentSalesFromFirestore(requestedLimit);
        if (cloudRecent.length > 0) {
          for (const s of cloudRecent) {
            if (s && s.id && !delSet.has(s.id)) {
              bumpLatestInvoiceSeq(extractInvoiceSeq(s.invoiceNumber));
              // Cloud wins unless there is a local pending sync edit
              if (!pendingSyncSaleIdsRef.current.has(s.id) || !combinedMap.has(s.id)) {
                combinedMap.set(s.id, s);
              }
            }
          }
          source = 'firestore';
        }
      } catch {}
    }

    // 3. Merge recent slice from IndexedDB as offline fallback
    try {
      const idbRecent = await idbGetRecentSales(requestedLimit, searchTerm, delSet);
      if (idbRecent.latestInvoiceSeq > 100) {
        bumpLatestInvoiceSeq(idbRecent.latestInvoiceSeq);
      }
      for (const s of idbRecent.sales) {
        if (s && s.id && !delSet.has(s.id) && !combinedMap.has(s.id)) {
          combinedMap.set(s.id, s);
        }
      }
      if (idbRecent.totalCount > serverTotalCount) {
        serverTotalCount = idbRecent.totalCount;
      }
    } catch {}

    const term = searchTerm.toLowerCase();
    const filtered = Array.from(combinedMap.values())
      .filter((s) => {
        if (!term) return true;
        return (
          String(s.invoiceNumber || '').toLowerCase().includes(term) ||
          String(s.customerName || '').toLowerCase().includes(term) ||
          String(s.customerDocument || '').toLowerCase().includes(term) ||
          String(s.customerPhone || '').toLowerCase().includes(term)
        );
      })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    const sliced = filtered.slice(0, requestedLimit);
    const totalCount = Math.max(serverTotalCount, filtered.length);
    const hasMore = serverHasMore || filtered.length > requestedLimit || totalCount > sliced.length;

    return {
      sales: sliced,
      totalCount,
      hasMore,
      source,
    };
  };

  // On-demand customers & service orders listeners (only active for staff, customer portal, or storefront cédula lookup)
  const needsCustomerAndWorkshopSync =
    isStaff ||
    currentView === 'consulta_cliente' ||
    salesHistoryRequested ||
    workshopLookupRequested ||
    customersLookupRequested;

  useEffect(() => {
    if (!needsCustomerAndWorkshopSync) return;

    let unsubs: Array<() => void> = [];
    try {
      const unsubCustomers = subscribeToCustomers((firestoreCustomers, meta) => {
        if (!Array.isArray(firestoreCustomers)) return;
        const delSet = new Set(deletedIdsRef.current.customers);
        firestoreCustomers.forEach((c) => {
          if (delSet.has(c.id) || DEMO_CUSTOMER_IDS.has(c.id)) {
            removeCustomerFromFirestore(c.id).catch(() => {});
          }
        });
        const cleanCusts = firestoreCustomers.filter(
          (c) =>
            !DEMO_CUSTOMER_IDS.has(c.id) &&
            !delSet.has(c.id) &&
            !DEMO_CUSTOMER_NAMES.has((c.name || '').trim().toLowerCase())
        );

        const remoteById = new Map(cleanCusts.map((c) => [c.id, c]));
        const remoteIdSet = new Set(cleanCusts.map((c) => c.id));
        const prevSeen = seenFirestoreIdsRef.current.customers;
        const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

        setCustomers((prev) => {
          const toUpload: Customer[] = [];
          const mergedMap = new Map<string, Customer>();

          for (const rc of cleanCusts) {
            mergedMap.set(rc.id, rc);
          }

          for (const lc of prev) {
            if (
              DEMO_CUSTOMER_IDS.has(lc.id) ||
              delSet.has(lc.id) ||
              DEMO_CUSTOMER_NAMES.has((lc.name || '').trim().toLowerCase())
            ) {
              continue;
            }
            const rc = remoteById.get(lc.id);
            const isPendingLocal = pendingSyncCustomerIdsRef.current.has(lc.id);
            if (!rc) {
              if (isPendingLocal || !isServerConfirmed || !prevSeen.has(lc.id)) {
                mergedMap.set(lc.id, lc);
                toUpload.push(lc);
              }
            } else if (isPendingLocal) {
              mergedMap.set(lc.id, lc);
              toUpload.push(lc);
            }
          }

          if (toUpload.length > 0 && isServerConfirmed) {
            queueMicrotask(() => {
              toUpload.forEach((c) => {
                pendingSyncCustomerIdsRef.current.add(c.id);
                syncCustomerToFirestore(c)
                  .then(() => pendingSyncCustomerIdsRef.current.delete(c.id))
                  .catch(() => {});
              });
            });
          }

          const merged = Array.from(mergedMap.values()).sort((a, b) =>
            (b.createdAt || '').localeCompare(a.createdAt || '')
          );
          customersRef.current = merged;
          return merged;
        });

        if (isServerConfirmed) {
          seenFirestoreIdsRef.current.customers = remoteIdSet;
          firestoreSyncedFlags.current.customers = true;
        }
        setFirebaseSyncStatus('synced');
      });

      const unsubServiceOrders = subscribeToServiceOrders((firestoreOrders, meta) => {
        if (!Array.isArray(firestoreOrders)) return;
        const delSet = new Set(deletedIdsRef.current.serviceOrders);
        firestoreOrders.forEach((o) => {
          if (delSet.has(o.id) || DEMO_SERVICE_ORDER_IDS.has(o.id)) {
            removeServiceOrderFromFirestore(o.id).catch(() => {});
          }
        });
        const cleanOrders = firestoreOrders.filter(
          (o) => !DEMO_SERVICE_ORDER_IDS.has(o.id) && !delSet.has(o.id)
        );

        const remoteById = new Map(cleanOrders.map((o) => [o.id, o]));
        const remoteIdSet = new Set(cleanOrders.map((o) => o.id));
        const prevSeen = seenFirestoreIdsRef.current.serviceOrders;
        const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

        setServiceOrders((prev) => {
          const toUpload: ServiceOrder[] = [];
          const mergedMap = new Map<string, ServiceOrder>();

          for (const ro of cleanOrders) {
            mergedMap.set(ro.id, ro);
          }

          for (const lo of prev) {
            if (DEMO_SERVICE_ORDER_IDS.has(lo.id) || delSet.has(lo.id)) continue;
            const ro = remoteById.get(lo.id);
            const isPendingLocal = pendingSyncServiceOrderIdsRef.current.has(lo.id);
            const isNewerLocal =
              Boolean(ro) &&
              Boolean(lo.updatedAt) &&
              (!ro?.updatedAt || lo.updatedAt > ro.updatedAt);

            if (!ro) {
              if (isPendingLocal || !isServerConfirmed || !prevSeen.has(lo.id)) {
                mergedMap.set(lo.id, lo);
                toUpload.push(lo);
              }
            } else if (isPendingLocal || isNewerLocal) {
              mergedMap.set(lo.id, lo);
              toUpload.push(lo);
            }
          }

          if (toUpload.length > 0 && isServerConfirmed) {
            queueMicrotask(() => {
              toUpload.forEach((o) => {
                pendingSyncServiceOrderIdsRef.current.add(o.id);
                syncServiceOrderToFirestore(o)
                  .then(() => pendingSyncServiceOrderIdsRef.current.delete(o.id))
                  .catch(() => {});
              });
            });
          }

          const merged = Array.from(mergedMap.values()).sort((a, b) =>
            (b.createdAt || '').localeCompare(a.createdAt || '')
          );
          serviceOrdersRef.current = merged;
          return merged;
        });

        if (isServerConfirmed) {
          seenFirestoreIdsRef.current.serviceOrders = remoteIdSet;
          firestoreSyncedFlags.current.serviceOrders = true;
        }
        setIsWorkshopOrdersLoaded(true);
        setFirebaseSyncStatus('synced');
      });

      const unsubOnlineOrders = subscribeToOnlineOrders((firestoreOrders, meta) => {
        if (!Array.isArray(firestoreOrders)) return;
        const delSet = new Set(deletedIdsRef.current.onlineOrders);
        firestoreOrders.forEach((o) => {
          if (delSet.has(o.id) || DEMO_ONLINE_ORDER_IDS.has(o.id)) {
            removeOnlineOrderFromFirestore(o.id).catch(() => {});
          }
        });
        const cleanOrders = firestoreOrders.filter(
          (o) => !DEMO_ONLINE_ORDER_IDS.has(o.id) && !delSet.has(o.id)
        );

        const remoteById = new Map(cleanOrders.map((o) => [o.id, o]));
        const remoteIdSet = new Set(cleanOrders.map((o) => o.id));
        const prevSeen = seenFirestoreIdsRef.current.onlineOrders;
        const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

        setOnlineOrders((prev) => {
          const toUpload: OnlineOrder[] = [];
          const mergedMap = new Map<string, OnlineOrder>();

          for (const ro of cleanOrders) {
            mergedMap.set(ro.id, ro);
          }

          for (const lo of prev) {
            if (DEMO_ONLINE_ORDER_IDS.has(lo.id) || delSet.has(lo.id)) continue;
            const ro = remoteById.get(lo.id);
            const localTrackTs = lo.shipmentTracking?.updatedAt || '';
            const remoteTrackTs = ro?.shipmentTracking?.updatedAt || '';
            const isNewerLocalTracking = Boolean(ro) && Boolean(localTrackTs) && localTrackTs > remoteTrackTs;

            if (!ro) {
              if (!isServerConfirmed || !prevSeen.has(lo.id)) {
                mergedMap.set(lo.id, lo);
                toUpload.push(lo);
              }
            } else if (isNewerLocalTracking) {
              mergedMap.set(lo.id, lo);
              toUpload.push(lo);
            }
          }

          if (toUpload.length > 0 && isServerConfirmed) {
            queueMicrotask(() => {
              toUpload.forEach((o) => syncOnlineOrderToFirestore(o).catch(() => {}));
            });
          }

          const merged = Array.from(mergedMap.values()).sort((a, b) =>
            (b.createdAt || '').localeCompare(a.createdAt || '')
          );
          onlineOrdersRef.current = merged;
          return merged;
        });

        if (isServerConfirmed) {
          seenFirestoreIdsRef.current.onlineOrders = remoteIdSet;
          firestoreSyncedFlags.current.onlineOrders = true;
        }
        setFirebaseSyncStatus('synced');
      });

      unsubs = [unsubCustomers, unsubServiceOrders, unsubOnlineOrders];
    } catch (err) {
      console.warn('Error starting customers/serviceOrders/onlineOrders Firestore listeners:', err);
    }

    return () => {
      unsubs.forEach((u) => {
        try {
          u();
        } catch {}
      });
    };
  }, [needsCustomerAndWorkshopSync]);

  // Staff-only internal Firestore listeners (skipped for public storefront visitors to save bandwidth & Firestore read quota)
  useEffect(() => {
    if (!isStaff) return;

    let staffUnsubs: Array<() => void> = [];
    try {
        // Lightweight invoice counter sync (1 document max) when full sales history isn't requested yet
        if (!salesHistoryRequestedRef.current) {
          fetchLatestInvoiceSequenceFromFirestore()
            .then((seq) => bumpLatestInvoiceSeq(seq))
            .catch(() => {});
        }

        // 7. Real-time technicians listener
        const unsubTechnicians = subscribeToTechnicians((firestoreTechs, meta) => {
          if (!Array.isArray(firestoreTechs)) return;
          const delSet = new Set(deletedIdsRef.current.technicians);
          firestoreTechs.forEach((t) => {
            if (delSet.has(t.id)) {
              removeTechnicianFromFirestore(t.id).catch(() => {});
            }
          });
          const cleanTechs = firestoreTechs.filter((t) => !delSet.has(t.id));
          const remoteIdSet = new Set(cleanTechs.map((t) => t.id));
          const prevSeen = seenFirestoreIdsRef.current.technicians;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          setTechnicians((prev) => {
            const unsyncedLocal = prev.filter(
              (t) =>
                !delSet.has(t.id) &&
                !remoteIdSet.has(t.id) &&
                (!isServerConfirmed || !prevSeen.has(t.id))
            );
            if (unsyncedLocal.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                unsyncedLocal.forEach((t) => syncTechnicianToFirestore(t).catch(() => {}));
              });
            }
            const merged = [...cleanTechs, ...unsyncedLocal].sort((a, b) =>
              (a.name || '').localeCompare(b.name || '')
            );
            techniciansRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.technicians = remoteIdSet;
            firestoreSyncedFlags.current.technicians = true;
          }
          setFirebaseSyncStatus('synced');
        });

        // 8. Real-time service commissions listener
        const unsubCommissions = subscribeToServiceCommissions((firestoreComms, meta) => {
          if (!Array.isArray(firestoreComms)) return;
          const delSet = new Set(deletedIdsRef.current.serviceCommissions);
          firestoreComms.forEach((c) => {
            if (delSet.has(c.id)) {
              removeServiceCommissionFromFirestore(c.id).catch(() => {});
            }
          });
          const cleanComms = firestoreComms.filter((c) => !delSet.has(c.id));
          const remoteById = new Map(cleanComms.map((c) => [c.id, c]));
          const remoteIdSet = new Set(cleanComms.map((c) => c.id));
          const prevSeen = seenFirestoreIdsRef.current.serviceCommissions;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => pendingSyncCommissionIdsRef.current.delete(id));
          }

          setServiceCommissions((prev) => {
            const toUpload: ServiceCommission[] = [];
            const mergedMap = new Map<string, ServiceCommission>();

            for (const rc of cleanComms) {
              mergedMap.set(rc.id, rc);
            }

            for (const lc of prev) {
              if (delSet.has(lc.id)) continue;
              const rc = remoteById.get(lc.id);
              const isPendingLocal = pendingSyncCommissionIdsRef.current.has(lc.id);
              const isNewerLocal =
                rc && lc.updatedAt && (!rc.updatedAt || lc.updatedAt > rc.updatedAt);

              if (!rc) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(lc.id)) {
                  mergedMap.set(lc.id, lc);
                  toUpload.push(lc);
                }
              } else if (isPendingLocal || isNewerLocal) {
                mergedMap.set(lc.id, lc);
                toUpload.push(lc);
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((c) => {
                  pendingSyncCommissionIdsRef.current.add(c.id);
                  syncServiceCommissionToFirestore(c)
                    .then(() => pendingSyncCommissionIdsRef.current.delete(c.id))
                    .catch(() => {});
                });
              });
            }

            const merged = Array.from(mergedMap.values()).sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            );
            serviceCommissionsRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.serviceCommissions = remoteIdSet;
            firestoreSyncedFlags.current.serviceCommissions = true;
          }
          setFirebaseSyncStatus('synced');
        });

        // 9. Real-time technician payouts listener
        const unsubPayouts = subscribeToTechnicianPayouts((firestorePayouts, meta) => {
          if (!Array.isArray(firestorePayouts)) return;
          const delSet = new Set(deletedIdsRef.current.technicianPayouts);
          firestorePayouts.forEach((p) => {
            if (delSet.has(p.id)) {
              removeTechnicianPayoutFromFirestore(p.id).catch(() => {});
            }
          });
          const cleanPayouts = firestorePayouts.filter((p) => !delSet.has(p.id));
          const remoteIdSet = new Set(cleanPayouts.map((p) => p.id));
          const prevSeen = seenFirestoreIdsRef.current.technicianPayouts;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          setTechnicianPayouts((prev) => {
            const unsyncedLocal = prev.filter(
              (p) =>
                !delSet.has(p.id) &&
                !remoteIdSet.has(p.id) &&
                (!isServerConfirmed || !prevSeen.has(p.id))
            );
            if (unsyncedLocal.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                unsyncedLocal.forEach((p) => syncTechnicianPayoutToFirestore(p).catch(() => {}));
              });
            }
            const merged = [...cleanPayouts, ...unsyncedLocal].sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            );
            technicianPayoutsRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.technicianPayouts = remoteIdSet;
            firestoreSyncedFlags.current.technicianPayouts = true;
          }
          setFirebaseSyncStatus('synced');
        });

        // 10. Real-time suppliers listener
        const unsubSuppliers = subscribeToSuppliers((firestoreSuppliers, meta) => {
          if (!Array.isArray(firestoreSuppliers)) return;
          const delSet = new Set(deletedIdsRef.current.suppliers);
          firestoreSuppliers.forEach((s) => {
            if (delSet.has(s.id)) {
              removeSupplierFromFirestore(s.id).catch(() => {});
            }
          });
          const cleanSuppliers = firestoreSuppliers.filter((s) => !delSet.has(s.id));
          const remoteIdSet = new Set(cleanSuppliers.map((s) => s.id));
          const prevSeen = seenFirestoreIdsRef.current.suppliers;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          setSuppliers((prev) => {
            const unsyncedLocal = prev.filter(
              (s) =>
                !delSet.has(s.id) &&
                !remoteIdSet.has(s.id) &&
                (!isServerConfirmed || !prevSeen.has(s.id))
            );
            if (unsyncedLocal.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                unsyncedLocal.forEach((s) => syncSupplierToFirestore(s).catch(() => {}));
              });
            }
            const merged = [...cleanSuppliers, ...unsyncedLocal].sort((a, b) =>
              (a.name || '').localeCompare(b.name || '', 'es', { sensitivity: 'base' })
            );
            suppliersRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.suppliers = remoteIdSet;
            firestoreSyncedFlags.current.suppliers = true;
          }
          setFirebaseSyncStatus('synced');
        });

        // 11. Real-time purchase orders listener
        const unsubPurchaseOrders = subscribeToPurchaseOrders((firestoreOrders, meta) => {
          if (!Array.isArray(firestoreOrders)) return;
          const delSet = new Set(deletedIdsRef.current.purchaseOrders);
          firestoreOrders.forEach((po) => {
            if (delSet.has(po.id)) {
              removePurchaseOrderFromFirestore(po.id).catch(() => {});
            }
          });
          const cleanOrders = firestoreOrders.filter((po) => !delSet.has(po.id));
          const remoteById = new Map(cleanOrders.map((po) => [po.id, po]));
          const remoteIdSet = new Set(cleanOrders.map((po) => po.id));
          const prevSeen = seenFirestoreIdsRef.current.purchaseOrders;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => pendingSyncPurchaseOrderIdsRef.current.delete(id));
          }

          setPurchaseOrders((prev) => {
            const toUpload: PurchaseOrder[] = [];
            const mergedMap = new Map<string, PurchaseOrder>();

            for (const rpo of cleanOrders) {
              mergedMap.set(rpo.id, rpo);
            }

            for (const lpo of prev) {
              if (delSet.has(lpo.id)) continue;
              const rpo = remoteById.get(lpo.id);
              const isPendingLocal = pendingSyncPurchaseOrderIdsRef.current.has(lpo.id);
              const isNewerLocal =
                rpo && lpo.updatedAt && (!rpo.updatedAt || lpo.updatedAt > rpo.updatedAt);

              if (!rpo) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(lpo.id)) {
                  mergedMap.set(lpo.id, lpo);
                  toUpload.push(lpo);
                }
              } else if (isPendingLocal || isNewerLocal) {
                mergedMap.set(lpo.id, lpo);
                toUpload.push(lpo);
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((po) => {
                  pendingSyncPurchaseOrderIdsRef.current.add(po.id);
                  syncPurchaseOrderToFirestore(po)
                    .then(() => pendingSyncPurchaseOrderIdsRef.current.delete(po.id))
                    .catch(() => {});
                });
              });
            }

            const merged = Array.from(mergedMap.values()).sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            );
            purchaseOrdersRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.purchaseOrders = remoteIdSet;
            firestoreSyncedFlags.current.purchaseOrders = true;
          }
          setFirebaseSyncStatus('synced');
        });

        // 12. Real-time business expenses listener
        const unsubExpenses = subscribeToExpenses((firestoreExpenses, meta) => {
          if (!Array.isArray(firestoreExpenses)) return;
          const delSet = new Set(deletedIdsRef.current.expenses);
          firestoreExpenses.forEach((ex) => {
            if (delSet.has(ex.id)) {
              removeExpenseFromFirestore(ex.id).catch(() => {});
            }
          });
          const cleanExpenses = firestoreExpenses.filter((ex) => !delSet.has(ex.id));
          const remoteById = new Map(cleanExpenses.map((ex) => [ex.id, ex]));
          const remoteIdSet = new Set(cleanExpenses.map((ex) => ex.id));
          const prevSeen = seenFirestoreIdsRef.current.expenses;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => pendingSyncExpenseIdsRef.current.delete(id));
          }

          setExpenses((prev) => {
            const toUpload: BusinessExpense[] = [];
            const mergedMap = new Map<string, BusinessExpense>();

            for (const rex of cleanExpenses) {
              mergedMap.set(rex.id, rex);
            }

            for (const lex of prev) {
              if (delSet.has(lex.id)) continue;
              const rex = remoteById.get(lex.id);
              const isPendingLocal = pendingSyncExpenseIdsRef.current.has(lex.id);
              const isNewerLocal =
                rex && lex.updatedAt && (!rex.updatedAt || lex.updatedAt > rex.updatedAt);

              if (!rex) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(lex.id)) {
                  mergedMap.set(lex.id, lex);
                  toUpload.push(lex);
                }
              } else if (isPendingLocal || isNewerLocal) {
                mergedMap.set(lex.id, lex);
                toUpload.push(lex);
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((ex) => {
                  pendingSyncExpenseIdsRef.current.add(ex.id);
                  syncExpenseToFirestore(ex)
                    .then(() => pendingSyncExpenseIdsRef.current.delete(ex.id))
                    .catch(() => {});
                });
              });
            }

            const merged = Array.from(mergedMap.values()).sort(
              (a, b) =>
                (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
                (b.createdAt || '').localeCompare(a.createdAt || '')
            );
            expensesRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.expenses = remoteIdSet;
            firestoreSyncedFlags.current.expenses = true;
          }
          setFirebaseSyncStatus('synced');
        });

        // 13. Real-time treasury accounts listener
        const unsubTreasuryAccounts = subscribeToTreasuryAccounts((firestoreAccounts, meta) => {
          if (!Array.isArray(firestoreAccounts)) return;
          const delSet = new Set(deletedIdsRef.current.treasuryAccounts);
          firestoreAccounts.forEach((acc) => {
            if (delSet.has(acc.id)) {
              removeTreasuryAccountFromFirestore(acc.id).catch(() => {});
            }
          });
          const cleanAccounts = firestoreAccounts.filter((acc) => !delSet.has(acc.id));
          const remoteById = new Map(cleanAccounts.map((acc) => [acc.id, acc]));
          const remoteIdSet = new Set(cleanAccounts.map((acc) => acc.id));
          const prevSeen = seenFirestoreIdsRef.current.treasuryAccounts;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => pendingSyncTreasuryAccountIdsRef.current.delete(id));
          }

          setTreasuryAccounts((prev) => {
            const toUpload: TreasuryAccount[] = [];
            const mergedMap = new Map<string, TreasuryAccount>();

            for (const racc of cleanAccounts) {
              mergedMap.set(racc.id, racc);
            }

            for (const lacc of prev) {
              if (delSet.has(lacc.id)) continue;
              const racc = remoteById.get(lacc.id);
              const isPendingLocal = pendingSyncTreasuryAccountIdsRef.current.has(lacc.id);
              const isNewerLocal =
                racc && lacc.updatedAt && (!racc.updatedAt || lacc.updatedAt > racc.updatedAt);

              if (!racc) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(lacc.id)) {
                  mergedMap.set(lacc.id, lacc);
                  toUpload.push(lacc);
                }
              } else if (isPendingLocal || isNewerLocal) {
                mergedMap.set(lacc.id, lacc);
                toUpload.push(lacc);
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((acc) => {
                  pendingSyncTreasuryAccountIdsRef.current.add(acc.id);
                  syncTreasuryAccountToFirestore(acc)
                    .then(() => pendingSyncTreasuryAccountIdsRef.current.delete(acc.id))
                    .catch(() => {});
                });
              });
            }

            const merged = Array.from(mergedMap.values()).sort((a, b) =>
              (a.createdAt || '').localeCompare(b.createdAt || '')
            );
            treasuryAccountsRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.treasuryAccounts = remoteIdSet;
            firestoreSyncedFlags.current.treasuryAccounts = true;
          }
          setFirebaseSyncStatus('synced');
        });

        // 14. Real-time treasury commitments listener
        const unsubTreasuryCommitments = subscribeToTreasuryCommitments((firestoreCommitments, meta) => {
          if (!Array.isArray(firestoreCommitments)) return;
          const delSet = new Set(deletedIdsRef.current.treasuryCommitments);
          firestoreCommitments.forEach((cm) => {
            if (delSet.has(cm.id)) {
              removeTreasuryCommitmentFromFirestore(cm.id).catch(() => {});
            }
          });
          const cleanCommitments = firestoreCommitments.filter((cm) => !delSet.has(cm.id));
          const remoteById = new Map(cleanCommitments.map((cm) => [cm.id, cm]));
          const remoteIdSet = new Set(cleanCommitments.map((cm) => cm.id));
          const prevSeen = seenFirestoreIdsRef.current.treasuryCommitments;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => pendingSyncTreasuryCommitmentIdsRef.current.delete(id));
          }

          setTreasuryCommitments((prev) => {
            const toUpload: TreasuryCommitment[] = [];
            const mergedMap = new Map<string, TreasuryCommitment>();

            for (const rcm of cleanCommitments) {
              mergedMap.set(rcm.id, rcm);
            }

            for (const lcm of prev) {
              if (delSet.has(lcm.id)) continue;
              const rcm = remoteById.get(lcm.id);
              const isPendingLocal = pendingSyncTreasuryCommitmentIdsRef.current.has(lcm.id);
              const isNewerLocal =
                rcm && lcm.updatedAt && (!rcm.updatedAt || lcm.updatedAt > rcm.updatedAt);

              if (!rcm) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(lcm.id)) {
                  mergedMap.set(lcm.id, lcm);
                  toUpload.push(lcm);
                }
              } else if (isPendingLocal || isNewerLocal) {
                mergedMap.set(lcm.id, lcm);
                toUpload.push(lcm);
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((cm) => {
                  pendingSyncTreasuryCommitmentIdsRef.current.add(cm.id);
                  syncTreasuryCommitmentToFirestore(cm)
                    .then(() => pendingSyncTreasuryCommitmentIdsRef.current.delete(cm.id))
                    .catch(() => {});
                });
              });
            }

            const merged = Array.from(mergedMap.values()).sort((a, b) =>
              (a.dueDate || '').localeCompare(b.dueDate || '')
            );
            treasuryCommitmentsRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.treasuryCommitments = remoteIdSet;
            firestoreSyncedFlags.current.treasuryCommitments = true;
          }
          setFirebaseSyncStatus('synced');
        });

        // 15. Real-time treasury movements listener
        const unsubTreasuryMovements = subscribeToTreasuryMovements((firestoreMovements, meta) => {
          if (!Array.isArray(firestoreMovements)) return;
          const delSet = new Set(deletedIdsRef.current.treasuryMovements);
          firestoreMovements.forEach((mv) => {
            if (delSet.has(mv.id)) {
              removeTreasuryMovementFromFirestore(mv.id).catch(() => {});
            }
          });
          const cleanMovements = firestoreMovements.filter((mv) => !delSet.has(mv.id));
          const remoteById = new Map(cleanMovements.map((mv) => [mv.id, mv]));
          const remoteIdSet = new Set(cleanMovements.map((mv) => mv.id));
          const prevSeen = seenFirestoreIdsRef.current.treasuryMovements;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => {
              if (pendingSyncTreasuryMovementIdsRef.current.has(id)) {
                clearTreasuryMovementPendingSync(id);
              }
            });
          }

          setTreasuryMovements((prev) => {
            const toUpload: TreasuryMovement[] = [];
            const mergedMap = new Map<string, TreasuryMovement>();

            for (const rmv of cleanMovements) {
              mergedMap.set(rmv.id, rmv);
            }

            for (const lmv of prev) {
              if (delSet.has(lmv.id)) continue;
              const rmv = remoteById.get(lmv.id);
              const isPendingLocal = pendingSyncTreasuryMovementIdsRef.current.has(lmv.id);
              const isNewerLocal =
                rmv && lmv.updatedAt && (!rmv.updatedAt || lmv.updatedAt > rmv.updatedAt);

              if (!rmv) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(lmv.id)) {
                  mergedMap.set(lmv.id, lmv);
                  toUpload.push(lmv);
                }
              } else if (isPendingLocal || isNewerLocal) {
                mergedMap.set(lmv.id, lmv);
                toUpload.push(lmv);
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((mv) => {
                  markTreasuryMovementPendingSync(mv.id);
                  syncTreasuryMovementToFirestore(mv)
                    .then(() => clearTreasuryMovementPendingSync(mv.id))
                    .catch(() => schedulePendingSyncRetry());
                });
              });
            }

            const merged = Array.from(mergedMap.values()).sort(
              (a, b) =>
                (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
                (b.createdAt || '').localeCompare(a.createdAt || '')
            );
            treasuryMovementsRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.treasuryMovements = remoteIdSet;
            firestoreSyncedFlags.current.treasuryMovements = true;
          }
          setFirebaseSyncStatus('synced');
        });

        // 16. Real-time treasury debts listener
        const unsubTreasuryDebts = subscribeToTreasuryDebts((firestoreDebts, meta) => {
          if (!Array.isArray(firestoreDebts)) return;
          const delSet = new Set(deletedIdsRef.current.treasuryDebts);
          firestoreDebts.forEach((d) => {
            if (delSet.has(d.id)) {
              removeTreasuryDebtFromFirestore(d.id).catch(() => {});
            }
          });
          const cleanDebts = firestoreDebts.filter((d) => !delSet.has(d.id));
          const remoteById = new Map(cleanDebts.map((d) => [d.id, d]));
          const remoteIdSet = new Set(cleanDebts.map((d) => d.id));
          const prevSeen = seenFirestoreIdsRef.current.treasuryDebts;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => pendingSyncTreasuryDebtIdsRef.current.delete(id));
          }

          setTreasuryDebts((prev) => {
            const toUpload: TreasuryDebt[] = [];
            const mergedMap = new Map<string, TreasuryDebt>();

            for (const rd of cleanDebts) {
              mergedMap.set(rd.id, rd);
            }

            for (const ld of prev) {
              if (delSet.has(ld.id)) continue;
              const rd = remoteById.get(ld.id);
              const isPendingLocal = pendingSyncTreasuryDebtIdsRef.current.has(ld.id);
              const isNewerLocal =
                rd && ld.updatedAt && (!rd.updatedAt || ld.updatedAt > rd.updatedAt);

              if (!rd) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(ld.id)) {
                  mergedMap.set(ld.id, ld);
                  toUpload.push(ld);
                }
              } else if (isPendingLocal || isNewerLocal) {
                mergedMap.set(ld.id, ld);
                toUpload.push(ld);
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((d) => {
                  pendingSyncTreasuryDebtIdsRef.current.add(d.id);
                  syncTreasuryDebtToFirestore(d)
                    .then(() => pendingSyncTreasuryDebtIdsRef.current.delete(d.id))
                    .catch(() => {});
                });
              });
            }

            const merged = Array.from(mergedMap.values()).sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            );
            treasuryDebtsRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.treasuryDebts = remoteIdSet;
            firestoreSyncedFlags.current.treasuryDebts = true;
          }
          setFirebaseSyncStatus('synced');
        });

        // 17. Real-time POS daily open accounts listener
        const unsubOpenAccounts = subscribeToOpenAccounts((firestoreAccounts, meta) => {
          if (!Array.isArray(firestoreAccounts)) return;
          const delSet = new Set(deletedIdsRef.current.openAccounts);
          firestoreAccounts.forEach((a) => {
            if (delSet.has(a.id)) {
              removeOpenAccountFromFirestore(a.id).catch(() => {});
            }
          });
          const cleanAccounts = firestoreAccounts.filter((a) => !delSet.has(a.id));
          const remoteById = new Map(cleanAccounts.map((a) => [a.id, a]));
          const remoteIdSet = new Set(cleanAccounts.map((a) => a.id));
          const prevSeen = seenFirestoreIdsRef.current.openAccounts;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => pendingSyncOpenAccountIdsRef.current.delete(id));
          }

          setOpenAccounts((prev) => {
            const toUpload: OpenAccount[] = [];
            const mergedMap = new Map<string, OpenAccount>();

            for (const ra of cleanAccounts) {
              mergedMap.set(ra.id, ra);
            }

            for (const la of prev) {
              if (delSet.has(la.id)) continue;
              const ra = remoteById.get(la.id);
              const isPendingLocal = pendingSyncOpenAccountIdsRef.current.has(la.id);
              const isNewerLocal =
                ra && la.updatedAt && (!ra.updatedAt || la.updatedAt > ra.updatedAt);

              if (!ra) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(la.id)) {
                  mergedMap.set(la.id, la);
                  toUpload.push(la);
                }
              } else if (isPendingLocal || isNewerLocal) {
                mergedMap.set(la.id, la);
                toUpload.push(la);
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((a) => {
                  pendingSyncOpenAccountIdsRef.current.add(a.id);
                  syncOpenAccountToFirestore(a)
                    .then(() => pendingSyncOpenAccountIdsRef.current.delete(a.id))
                    .catch(() => {});
                });
              });
            }

            const merged = Array.from(mergedMap.values()).sort((a, b) =>
              (b.updatedAt || b.openedAt || '').localeCompare(a.updatedAt || a.openedAt || '')
            );
            openAccountsRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.openAccounts = remoteIdSet;
            firestoreSyncedFlags.current.openAccounts = true;
          }
          setFirebaseSyncStatus('synced');
        });

        // 18. Real-time Admin Pending Tasks listener
        const unsubAdminTasks = subscribeToAdminTasks((firestoreTasks, meta) => {
          if (!Array.isArray(firestoreTasks)) return;
          const delSet = new Set(deletedIdsRef.current.adminTasks);
          firestoreTasks.forEach((t) => {
            if (delSet.has(t.id)) {
              removeAdminTaskFromFirestore(t.id).catch(() => {});
            }
          });
          const cleanTasks = firestoreTasks.filter((t) => !delSet.has(t.id));
          const remoteById = new Map(cleanTasks.map((t) => [t.id, t]));
          const remoteIdSet = new Set(cleanTasks.map((t) => t.id));
          const prevSeen = seenFirestoreIdsRef.current.adminTasks;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => pendingSyncAdminTaskIdsRef.current.delete(id));
          }

          setAdminTasks((prev) => {
            const toUpload: AdminTask[] = [];
            const mergedMap = new Map<string, AdminTask>();

            for (const rt of cleanTasks) {
              mergedMap.set(rt.id, rt);
            }

            for (const lt of prev) {
              if (delSet.has(lt.id)) continue;
              const rt = remoteById.get(lt.id);
              const isPendingLocal = pendingSyncAdminTaskIdsRef.current.has(lt.id);
              const isNewerLocal =
                rt &&
                (lt.updatedAt || lt.createdAt) &&
                (!(rt.updatedAt || rt.createdAt) ||
                  (lt.updatedAt || lt.createdAt) > (rt.updatedAt || rt.createdAt));

              if (!rt) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(lt.id)) {
                  mergedMap.set(lt.id, lt);
                  toUpload.push(lt);
                }
              } else if (isPendingLocal || isNewerLocal) {
                mergedMap.set(lt.id, lt);
                toUpload.push(lt);
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((t) => {
                  pendingSyncAdminTaskIdsRef.current.add(t.id);
                  syncAdminTaskToFirestore(t)
                    .then(() => pendingSyncAdminTaskIdsRef.current.delete(t.id))
                    .catch(() => {});
                });
              });
            }

            const merged = Array.from(mergedMap.values()).sort((a, b) =>
              `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`)
            );
            adminTasksRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.adminTasks = remoteIdSet;
            firestoreSyncedFlags.current.adminTasks = true;
          }
          setFirebaseSyncStatus('synced');
        });

        // 20. Real-time Staff Attendance listener
        const unsubStaffAttendance = subscribeToStaffAttendance((firestoreRecs, meta) => {
          if (!Array.isArray(firestoreRecs)) return;
          const delSet = new Set(deletedIdsRef.current.staffAttendance);
          firestoreRecs.forEach((r) => {
            if (delSet.has(r.id)) removeStaffAttendanceFromFirestore(r.id).catch(() => {});
          });
          const cleanRecs = firestoreRecs.filter((r) => !delSet.has(r.id));
          const remoteById = new Map(cleanRecs.map((r) => [r.id, r]));
          const remoteIdSet = new Set(cleanRecs.map((r) => r.id));
          const prevSeen = seenFirestoreIdsRef.current.staffAttendance;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => pendingSyncStaffAttendanceIdsRef.current.delete(id));
          }

          setStaffAttendance((prev) => {
            const toUpload: StaffAttendanceRecord[] = [];
            const mergedMap = new Map<string, StaffAttendanceRecord>();
            for (const rr of cleanRecs) mergedMap.set(rr.id, rr);

            for (const lr of prev) {
              if (delSet.has(lr.id)) continue;
              const rr = remoteById.get(lr.id);
              const isPendingLocal = pendingSyncStaffAttendanceIdsRef.current.has(lr.id);
              const isNewerLocal =
                rr &&
                (lr.updatedAt || lr.createdAt) &&
                (!(rr.updatedAt || rr.createdAt) ||
                  (lr.updatedAt || lr.createdAt) > (rr.updatedAt || rr.createdAt));

              if (!rr) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(lr.id)) {
                  mergedMap.set(lr.id, lr);
                  toUpload.push(lr);
                }
              } else if (isPendingLocal || isNewerLocal) {
                mergedMap.set(lr.id, lr);
                toUpload.push(lr);
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((r) => {
                  pendingSyncStaffAttendanceIdsRef.current.add(r.id);
                  syncStaffAttendanceToFirestore(r)
                    .then(() => pendingSyncStaffAttendanceIdsRef.current.delete(r.id))
                    .catch(() => {});
                });
              });
            }

            const merged = Array.from(mergedMap.values()).sort((a, b) => b.date.localeCompare(a.date));
            staffAttendanceRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.staffAttendance = remoteIdSet;
            firestoreSyncedFlags.current.staffAttendance = true;
          }
        });

        // 21. Real-time Staff Notifications listener
        const unsubStaffNotifications = subscribeToStaffNotifications((firestoreNotifs, meta) => {
          if (!Array.isArray(firestoreNotifs)) return;
          const delSet = new Set(deletedIdsRef.current.staffNotifications);
          firestoreNotifs.forEach((n) => {
            if (delSet.has(n.id)) removeStaffNotificationFromFirestore(n.id).catch(() => {});
          });
          const cleanNotifs = firestoreNotifs.filter((n) => !delSet.has(n.id));
          const remoteById = new Map(cleanNotifs.map((n) => [n.id, n]));
          const remoteIdSet = new Set(cleanNotifs.map((n) => n.id));
          const prevSeen = seenFirestoreIdsRef.current.staffNotifications;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => pendingSyncStaffNotificationIdsRef.current.delete(id));
          }

          setStaffNotifications((prev) => {
            const toUpload: StaffNotification[] = [];
            const mergedMap = new Map<string, StaffNotification>();
            for (const rn of cleanNotifs) mergedMap.set(rn.id, rn);

            for (const ln of prev) {
              if (delSet.has(ln.id)) continue;
              const rn = remoteById.get(ln.id);
              const isPendingLocal = pendingSyncStaffNotificationIdsRef.current.has(ln.id);
              const isReadLocally = Boolean(ln.readAt && rn && !rn.readAt);

              if (!rn) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(ln.id)) {
                  mergedMap.set(ln.id, ln);
                  toUpload.push(ln);
                }
              } else if (isPendingLocal || isReadLocally) {
                mergedMap.set(ln.id, ln);
                toUpload.push(ln);
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((n) => {
                  pendingSyncStaffNotificationIdsRef.current.add(n.id);
                  syncStaffNotificationToFirestore(n)
                    .then(() => pendingSyncStaffNotificationIdsRef.current.delete(n.id))
                    .catch(() => {});
                });
              });
            }

            const merged = Array.from(mergedMap.values()).sort((a, b) =>
              (b.createdAt || '').localeCompare(a.createdAt || '')
            );
            staffNotificationsRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.staffNotifications = remoteIdSet;
            firestoreSyncedFlags.current.staffNotifications = true;
          }
        });

        // 22. Real-time Insumos de Forros listener
        const unsubInsumosForros = subscribeToInsumosForros((firestoreInsumos, meta) => {
          if (!Array.isArray(firestoreInsumos)) return;
          const delSet = new Set(deletedIdsRef.current.insumosForros);
          const cleanItems = firestoreInsumos.filter((i) => !delSet.has(i.id));
          const remoteById = new Map(cleanItems.map((i) => [i.id, i]));
          const remoteIdSet = new Set(cleanItems.map((i) => i.id));
          const prevSeen = seenFirestoreIdsRef.current.insumosForros;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => pendingSyncInsumoIdsRef.current.delete(id));
          }

          setInsumosForros((prev) => {
            const toUpload: Insumo[] = [];
            const mergedMap = new Map<string, Insumo>();
            for (const ri of cleanItems) mergedMap.set(ri.id, ri);

            for (const li of prev) {
              if (delSet.has(li.id)) continue;
              const ri = remoteById.get(li.id);
              const isPendingLocal = pendingSyncInsumoIdsRef.current.has(li.id);
              if (!ri) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(li.id)) {
                  mergedMap.set(li.id, li);
                  toUpload.push(li);
                }
              } else if (isPendingLocal) {
                mergedMap.set(li.id, li);
                toUpload.push(li);
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((item) => {
                  pendingSyncInsumoIdsRef.current.add(item.id);
                  syncInsumoForroToFirestore(item)
                    .then(() => pendingSyncInsumoIdsRef.current.delete(item.id))
                    .catch(() => {});
                });
              });
            }

            const merged = Array.from(mergedMap.values()).sort((a, b) =>
              (a.nombre || '').localeCompare(b.nombre || '')
            );
            insumosForrosRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.insumosForros = remoteIdSet;
            firestoreSyncedFlags.current.insumosForros = true;
          }
        });

        // 23. Real-time Fichas Técnicas de Forros listener
        const unsubFichasForros = subscribeToFichasForros((firestoreFichas, meta) => {
          if (!Array.isArray(firestoreFichas)) return;
          const delSet = new Set(deletedIdsRef.current.fichasForros);
          const cleanItems = firestoreFichas.filter((f) => !delSet.has(f.id));
          const remoteById = new Map(cleanItems.map((f) => [f.id, f]));
          const remoteIdSet = new Set(cleanItems.map((f) => f.id));
          const prevSeen = seenFirestoreIdsRef.current.fichasForros;
          const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

          if (isServerConfirmed) {
            remoteIdSet.forEach((id) => pendingSyncFichaForroIdsRef.current.delete(id));
          }

          setFichasForros((prev) => {
            const toUpload: FichaForro[] = [];
            const mergedMap = new Map<string, FichaForro>();
            for (const rf of cleanItems) mergedMap.set(rf.id, rf);

            for (const lf of prev) {
              if (delSet.has(lf.id)) continue;
              const rf = remoteById.get(lf.id);
              const isPendingLocal = pendingSyncFichaForroIdsRef.current.has(lf.id);
              if (!rf) {
                if (isPendingLocal || !isServerConfirmed || !prevSeen.has(lf.id)) {
                  mergedMap.set(lf.id, lf);
                  toUpload.push(lf);
                }
              } else if (isPendingLocal) {
                mergedMap.set(lf.id, lf);
                toUpload.push(lf);
              }
            }

            if (toUpload.length > 0 && isServerConfirmed) {
              queueMicrotask(() => {
                toUpload.forEach((item) => {
                  pendingSyncFichaForroIdsRef.current.add(item.id);
                  syncFichaForroToFirestore(item)
                    .then(() => pendingSyncFichaForroIdsRef.current.delete(item.id))
                    .catch(() => {});
                });
              });
            }

            const merged = Array.from(mergedMap.values()).sort((a, b) =>
              (a.modeloMoto || '').localeCompare(b.modeloMoto || '')
            );
            fichasForrosRef.current = merged;
            return merged;
          });

          if (isServerConfirmed) {
            seenFirestoreIdsRef.current.fichasForros = remoteIdSet;
            firestoreSyncedFlags.current.fichasForros = true;
          }
        });

        // 24. Real-time Órdenes de Fabricación de Forros (Lotes) listener
        const unsubOrdenesFabricacionForros = subscribeToOrdenesFabricacionForros(
          (firestoreOrdenes, meta) => {
            if (!Array.isArray(firestoreOrdenes)) return;
            const delSet = new Set(deletedIdsRef.current.ordenesFabricacionForros);
            const cleanItems = firestoreOrdenes.filter((o) => !delSet.has(o.id));
            const remoteById = new Map(cleanItems.map((o) => [o.id, o]));
            const remoteIdSet = new Set(cleanItems.map((o) => o.id));
            const prevSeen = seenFirestoreIdsRef.current.ordenesFabricacionForros;
            const isServerConfirmed = !meta?.fromCache && !meta?.hasPendingWrites;

            if (isServerConfirmed) {
              remoteIdSet.forEach((id) => pendingSyncOrdenFabricacionIdsRef.current.delete(id));
            }

            setOrdenesFabricacionForros((prev) => {
              const toUpload: OrdenFabricacion[] = [];
              const mergedMap = new Map<string, OrdenFabricacion>();
              for (const ro of cleanItems) mergedMap.set(ro.id, ro);

              for (const lo of prev) {
                if (delSet.has(lo.id)) continue;
                const ro = remoteById.get(lo.id);
                const isPendingLocal = pendingSyncOrdenFabricacionIdsRef.current.has(lo.id);
                if (!ro) {
                  if (isPendingLocal || !isServerConfirmed || !prevSeen.has(lo.id)) {
                    mergedMap.set(lo.id, lo);
                    toUpload.push(lo);
                  }
                } else if (isPendingLocal) {
                  mergedMap.set(lo.id, lo);
                  toUpload.push(lo);
                }
              }

              if (toUpload.length > 0 && isServerConfirmed) {
                queueMicrotask(() => {
                  toUpload.forEach((item) => {
                    pendingSyncOrdenFabricacionIdsRef.current.add(item.id);
                    syncOrdenFabricacionForroToFirestore(item)
                      .then(() => pendingSyncOrdenFabricacionIdsRef.current.delete(item.id))
                      .catch(() => {});
                  });
                });
              }

              const merged = Array.from(mergedMap.values()).sort((a, b) =>
                (b.fecha || b.createdAt || '').localeCompare(a.fecha || a.createdAt || '')
              );
              ordenesFabricacionForrosRef.current = merged;
              return merged;
            });

            if (isServerConfirmed) {
              seenFirestoreIdsRef.current.ordenesFabricacionForros = remoteIdSet;
              firestoreSyncedFlags.current.ordenesFabricacionForros = true;
            }
          }
        );

        staffUnsubs = [
          unsubTechnicians,
          unsubCommissions,
          unsubPayouts,
          unsubSuppliers,
          unsubPurchaseOrders,
          unsubExpenses,
          unsubTreasuryAccounts,
          unsubTreasuryCommitments,
          unsubTreasuryMovements,
          unsubTreasuryDebts,
          unsubOpenAccounts,
          unsubAdminTasks,
          unsubStaffAttendance,
          unsubStaffNotifications,
          unsubInsumosForros,
          unsubFichasForros,
          unsubOrdenesFabricacionForros,
        ];
    } catch (err) {
      console.warn('Error starting staff Firestore real-time listeners:', err);
    }

    return () => {
      staffUnsubs.forEach((u) => {
        try {
          u();
        } catch {}
      });
    };
  }, [isStaff]);

  const syncAllToFirebase = async (): Promise<{ success: boolean; count: number }> => {
    setFirebaseSyncStatus('syncing');
    try {
      const result = await uploadAllToFirestore({
        products,
        settings,
        customers,
        sales,
        serviceOrders,
        onlineOrders,
        technicians,
        serviceCommissions,
        technicianPayouts,
        suppliers,
        purchaseOrders,
        expenses,
        treasuryAccounts: rawTreasuryAccounts,
        treasuryCommitments,
        treasuryMovements: rawTreasuryMovements,
        treasuryDebts,
        openAccounts,
        adminTasks,
        staffAttendance,
        staffNotifications,
        users: staffUsers,
        deletedIds: deletedIdsRef.current,
      });
      if (result.success) {
        setFirebaseSyncStatus('synced');
      } else {
        setFirebaseSyncStatus('error');
      }
      return result;
    } catch (err) {
      setFirebaseSyncStatus('error');
      return { success: false, count: 0 };
    }
  };

  // Debounced synchronization to server file system database (staff sessions only)
  useEffect(() => {
    if (!isInitialLoaded.current || !isStaff) return;

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(() => {
      fetch('/api/data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings,
          products,
          customers,
          ...(salesHistoryLoadedRef.current || sales.length > 0 ? { sales } : {}),
          serviceOrders,
          onlineOrders,
          technicians,
          serviceCommissions,
          technicianPayouts,
          suppliers,
          purchaseOrders,
          expenses,
          treasuryAccounts: rawTreasuryAccounts,
          treasuryCommitments,
          treasuryMovements: rawTreasuryMovements,
          treasuryDebts,
          openAccounts,
          adminTasks,
          staffAttendance,
          staffNotifications,
          users: staffUsers,
          deletedIds: deletedIdsRef.current,
        }),
      }).catch((err) => {
        console.warn('Error guardando en el servidor:', err);
      });
    }, 350);

    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [settings, products, customers, sales, serviceOrders, onlineOrders, technicians, serviceCommissions, technicianPayouts, suppliers, purchaseOrders, expenses, rawTreasuryAccounts, treasuryCommitments, rawTreasuryMovements, treasuryDebts, openAccounts, adminTasks, staffAttendance, staffNotifications, staffUsers, deletedIds]);

  // Guarantee save before tab/window is closed (staff sessions only)
  useEffect(() => {
    if (!isStaff) return;
    const handleBeforeUnload = () => {
      if (isInitialLoaded.current && isStaff) {
        if (navigator.sendBeacon && pendingSyncSaleIdsRef.current.size > 0) {
          pendingSyncSaleIdsRef.current.forEach((saleId) => {
            if (deletedIdsRef.current.sales.includes(saleId)) return;
            const pendingSale = salesRef.current.find((s) => s.id === saleId);
            if (!pendingSale) return;
            try {
              const saleBody = JSON.stringify(stripBase64ImagesDeep(pendingSale));
              if (saleBody.length <= 60000) {
                navigator.sendBeacon('/api/sales', new Blob([saleBody], { type: 'application/json' }));
              }
            } catch {}
          });
        }

        const payload = JSON.stringify({
          settings,
          products,
          customers,
          ...(salesHistoryLoadedRef.current || sales.length > 0 ? { sales } : {}),
          serviceOrders,
          onlineOrders,
          technicians,
          serviceCommissions,
          technicianPayouts,
          suppliers,
          purchaseOrders,
          expenses,
          treasuryAccounts: rawTreasuryAccounts,
          treasuryCommitments,
          treasuryMovements: rawTreasuryMovements,
          treasuryDebts,
          openAccounts,
          adminTasks,
          staffAttendance,
          staffNotifications,
          users: staffUsers,
          deletedIds: deletedIdsRef.current,
        });

        if (navigator.sendBeacon) {
          const blob = new Blob([payload], { type: 'application/json' });
          navigator.sendBeacon('/api/data', blob);
        } else {
          fetch('/api/data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            keepalive: true,
          }).catch(() => {});
        }
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isStaff, settings, products, customers, sales, serviceOrders, onlineOrders, technicians, serviceCommissions, technicianPayouts, suppliers, purchaseOrders, expenses, rawTreasuryAccounts, treasuryCommitments, rawTreasuryMovements, treasuryDebts, openAccounts, adminTasks, staffAttendance, staffNotifications, staffUsers, deletedIds]);

  // Online products: show items with stock > 0 OR made-to-order (tracksInventory === false), sanitize internal pricing fields, and sort A-Z
  const onlineProducts = useMemo(() => {
    return products
      .filter((p) => !productTracksInventory(p) || p.stock > 0)
      .map((p) => sanitizeProductForPublic(p))
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  }, [products]);

  // Brecha cambiaria activa entre tasa_bcv y tasa_usdt (uso exclusivamente interno / administrativo)
  const exchangeGap = useMemo(
    () => calculateExchangeGap(settings.bcvRate, settings.usdtRate),
    [settings.bcvRate, settings.usdtRate]
  );

  // Combined product categories: defaults (unless hidden/renamed) + saved custom categories + categories on existing products
  const categories = useMemo<ProductCategory[]>(() => {
    const result: ProductCategory[] = [];
    const seenLower = new Set<string>();
    const hiddenLower = new Set<string>(
      (Array.isArray(settings.hiddenDefaultCategories)
        ? settings.hiddenDefaultCategories
        : []
      ).map((c) => c.trim().toLowerCase())
    );

    const registerCategory = (cat?: string, skipIfHidden = false) => {
      const cleaned = (cat || '').trim().replace(/\s+/g, ' ');
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (skipIfHidden && hiddenLower.has(key)) return;
      if (seenLower.has(key)) return;
      seenLower.add(key);
      result.push(cleaned);
    };

    DEFAULT_PRODUCT_CATEGORIES.forEach((c) => registerCategory(c, true));
    if (Array.isArray(settings.customCategories)) {
      settings.customCategories.forEach((c) => registerCategory(c, false));
    }
    products.forEach((p) => {
      getProductCategories(p).forEach((c) => registerCategory(c, false));
    });

    return sortProductCategoriesAlphabetically(result);
  }, [settings.customCategories, settings.hiddenDefaultCategories, products]);

  const addCategory = (categoryName: string): { added: boolean; category: ProductCategory } => {
    const cleaned = categoryName.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      return { added: false, category: categories[0] || 'Accesorios' };
    }

    const existing = categories.find(
      (c) => c.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (existing) {
      return { added: false, category: existing };
    }

    const cleanedLower = cleaned.toLowerCase();
    const matchedDefault = DEFAULT_PRODUCT_CATEGORIES.find(
      (d) => d.trim().toLowerCase() === cleanedLower
    );
    const formatted =
      matchedDefault ||
      (cleaned === cleaned.toLowerCase()
        ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
        : cleaned);

    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customCategories) ? prev.customCategories : [];
      const prevHidden = Array.isArray(prev.hiddenDefaultCategories)
        ? prev.hiddenDefaultCategories
        : [];
      const nextHidden = prevHidden.filter(
        (h) => h.trim().toLowerCase() !== formatted.toLowerCase()
      );
      const nextCustom = sortProductCategoriesAlphabetically(
        matchedDefault
          ? prevCustom
          : prevCustom.some((c) => c.trim().toLowerCase() === formatted.toLowerCase())
            ? prevCustom
            : [...prevCustom, formatted]
      );

      const updated: BusinessSettings = {
        ...prev,
        customCategories: nextCustom,
        hiddenDefaultCategories: nextHidden,
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch((err) =>
        console.warn('Firestore custom category sync error:', err)
      );
      return updated;
    });

    return { added: true, category: formatted };
  };

  const renameCategory = (
    oldName: string,
    newName: string
  ): { updated: boolean; category: ProductCategory } => {
    const oldClean = oldName.trim().replace(/\s+/g, ' ');
    const newRaw = newName.trim().replace(/\s+/g, ' ');
    if (!oldClean || !newRaw) {
      return { updated: false, category: oldClean };
    }
    const newClean =
      newRaw === newRaw.toLowerCase()
        ? newRaw.charAt(0).toUpperCase() + newRaw.slice(1)
        : newRaw;

    if (oldClean === newClean) {
      return { updated: false, category: oldClean };
    }

    const oldLower = oldClean.toLowerCase();
    const newLower = newClean.toLowerCase();
    const isOldDefault = DEFAULT_PRODUCT_CATEGORIES.some(
      (d) => d.trim().toLowerCase() === oldLower
    );
    const matchedNewDefault = DEFAULT_PRODUCT_CATEGORIES.find(
      (d) => d.trim().toLowerCase() === newLower
    );
    const finalNewName = matchedNewDefault && newClean === matchedNewDefault ? matchedNewDefault : newClean;
    const isExactDefaultMatch = Boolean(matchedNewDefault && finalNewName === matchedNewDefault);

    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customCategories) ? prev.customCategories : [];
      const prevHidden = Array.isArray(prev.hiddenDefaultCategories)
        ? prev.hiddenDefaultCategories
        : [];

      let nextHidden = prevHidden.filter((h) => h.trim().toLowerCase() !== newLower);
      if (isOldDefault && oldLower !== newLower && !nextHidden.some((h) => h.trim().toLowerCase() === oldLower)) {
        nextHidden = [...nextHidden, oldClean];
      }
      if (matchedNewDefault && !isExactDefaultMatch && !nextHidden.some((h) => h.trim().toLowerCase() === newLower)) {
        nextHidden = [...nextHidden, matchedNewDefault];
      }

      const withoutOld = prevCustom.filter((c) => c.trim().toLowerCase() !== oldLower);
      const nextCustom = sortProductCategoriesAlphabetically(
        isExactDefaultMatch || withoutOld.some((c) => c.trim().toLowerCase() === newLower)
          ? withoutOld
          : [...withoutOld, finalNewName]
      );

      const updated: BusinessSettings = {
        ...prev,
        customCategories: nextCustom,
        hiddenDefaultCategories: nextHidden,
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch((err) =>
        console.warn('Firestore category rename sync error:', err)
      );
      return updated;
    });

    setProducts((prev) => {
      const touched: Product[] = [];
      const next = prev.map((p) => {
        const currentCats = getProductCategories(p);
        const hasOld = currentCats.some((c) => c.trim().toLowerCase() === oldLower);
        if (!hasOld) return p;
        const replaced = normalizeProductCategories(
          currentCats.map((c) => (c.trim().toLowerCase() === oldLower ? finalNewName : c))
        );
        const updatedProduct: Product = {
          ...p,
          category: replaced[0] || finalNewName,
          categories: replaced.length > 0 ? replaced : [finalNewName],
        };
        touched.push(updatedProduct);
        return updatedProduct;
      });
      productsRef.current = next;
      if (touched.length > 0) {
        try {
          idbSet(IDB_CACHE_KEYS.PRODUCTS, next).catch(() => {});
        } catch {}
        touched.forEach((p) => syncProductToFirestore(p).catch(() => {}));
      }
      return next;
    });

    return { updated: true, category: finalNewName };
  };

  const deleteCategory = (categoryName: string) => {
    const cleaned = categoryName.trim().replace(/\s+/g, ' ');
    if (!cleaned) return;
    const targetLower = cleaned.toLowerCase();
    const isDefault = DEFAULT_PRODUCT_CATEGORIES.some(
      (d) => d.trim().toLowerCase() === targetLower
    );
    const fallbackCategory =
      categories.find((c) => c.trim().toLowerCase() !== targetLower) || 'General';

    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customCategories) ? prev.customCategories : [];
      const prevHidden = Array.isArray(prev.hiddenDefaultCategories)
        ? prev.hiddenDefaultCategories
        : [];

      const nextCustom = prevCustom.filter((c) => c.trim().toLowerCase() !== targetLower);
      const nextHidden =
        isDefault && !prevHidden.some((h) => h.trim().toLowerCase() === targetLower)
          ? [...prevHidden, cleaned]
          : prevHidden;

      const updated: BusinessSettings = {
        ...prev,
        customCategories: nextCustom,
        hiddenDefaultCategories: nextHidden,
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch((err) =>
        console.warn('Firestore category delete sync error:', err)
      );
      return updated;
    });

    setProducts((prev) => {
      const touched: Product[] = [];
      const next = prev.map((p) => {
        const currentCats = getProductCategories(p);
        if (!currentCats.some((c) => c.trim().toLowerCase() === targetLower)) return p;
        const filtered = currentCats.filter((c) => c.trim().toLowerCase() !== targetLower);
        const resolved = filtered.length > 0 ? filtered : [fallbackCategory];
        const updatedProduct: Product = {
          ...p,
          category: resolved[0],
          categories: resolved,
        };
        touched.push(updatedProduct);
        return updatedProduct;
      });
      productsRef.current = next;
      if (touched.length > 0) {
        try {
          idbSet(IDB_CACHE_KEYS.PRODUCTS, next).catch(() => {});
        } catch {}
        touched.forEach((p) => syncProductToFirestore(p).catch(() => {}));
      }
      return next;
    });
  };

  const assignCategoryToProducts = (
    productIds: string[],
    category: ProductCategory,
    mode: 'add' | 'remove' = 'add'
  ) => {
    const cleaned = category.trim().replace(/\s+/g, ' ');
    if (!cleaned || productIds.length === 0) return;
    const idSet = new Set(productIds);
    const targetLower = cleaned.toLowerCase();

    const finalCategory = mode === 'add' ? addCategory(cleaned).category : cleaned;

    setProducts((prev) => {
      const touched: Product[] = [];
      const next = prev.map((p) => {
        if (!idSet.has(p.id)) return p;
        const current = getProductCategories(p);
        let nextCats: ProductCategory[];
        if (mode === 'remove') {
          if (current.length <= 1) return p;
          nextCats = current.filter((c) => c.trim().toLowerCase() !== targetLower);
          if (nextCats.length === current.length || nextCats.length === 0) return p;
        } else {
          if (current.some((c) => c.trim().toLowerCase() === targetLower)) return p;
          nextCats = normalizeProductCategories([...current, finalCategory]);
        }
        const updatedProduct: Product = {
          ...p,
          category: nextCats[0],
          categories: nextCats,
        };
        touched.push(updatedProduct);
        return updatedProduct;
      });
      productsRef.current = next;
      if (touched.length > 0) {
        try {
          idbSet(IDB_CACHE_KEYS.PRODUCTS, next).catch(() => {});
        } catch {}
        touched.forEach((p) => syncProductToFirestore(p).catch(() => {}));
      }
      return next;
    });
  };

  // Categorías de Modelos de Motos Especializados (predefinidos + personalizados + presentes en productos)
  const modelCategories = useMemo<string[]>(() => {
    const result: string[] = [];
    const seenLower = new Set<string>();
    const hiddenLower = new Set<string>(
      (Array.isArray(settings.hiddenDefaultModelCategories)
        ? settings.hiddenDefaultModelCategories
        : []
      ).map((m) => m.trim().toLowerCase())
    );

    const registerModel = (model?: string, skipIfHidden = false) => {
      const cleaned = (model || '').trim().replace(/\s+/g, ' ');
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (skipIfHidden && hiddenLower.has(key)) return;
      if (seenLower.has(key)) return;
      seenLower.add(key);
      result.push(cleaned);
    };

    DEFAULT_MOTORCYCLE_MODEL_CATEGORIES.forEach((m) => registerModel(m, true));
    if (Array.isArray(settings.customModelCategories)) {
      settings.customModelCategories.forEach((m) => registerModel(m, false));
    }
    products.forEach((p) => {
      if (Array.isArray(p.modelCategories)) {
        p.modelCategories.forEach((m) => registerModel(m, false));
      }
    });

    return sortProductCategoriesAlphabetically(result);
  }, [settings.customModelCategories, settings.hiddenDefaultModelCategories, products]);

  const addModelCategory = (modelName: string): { added: boolean; modelCategory: string } => {
    const cleaned = modelName.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      return { added: false, modelCategory: '' };
    }

    const existing = modelCategories.find(
      (m) => m.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (existing) {
      return { added: false, modelCategory: existing };
    }

    const cleanedLower = cleaned.toLowerCase();
    const matchedDefault = DEFAULT_MOTORCYCLE_MODEL_CATEGORIES.find(
      (d) => d.trim().toLowerCase() === cleanedLower
    );
    const finalName = matchedDefault || cleaned;

    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customModelCategories)
        ? prev.customModelCategories
        : [];
      const prevHidden = Array.isArray(prev.hiddenDefaultModelCategories)
        ? prev.hiddenDefaultModelCategories
        : [];
      const nextHidden = prevHidden.filter(
        (h) => h.trim().toLowerCase() !== finalName.toLowerCase()
      );
      const nextCustom = sortProductCategoriesAlphabetically(
        matchedDefault
          ? prevCustom
          : prevCustom.some((c) => c.trim().toLowerCase() === finalName.toLowerCase())
            ? prevCustom
            : [...prevCustom, finalName]
      );

      const updated: BusinessSettings = {
        ...prev,
        customModelCategories: nextCustom,
        hiddenDefaultModelCategories: nextHidden,
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch((err) =>
        console.warn('Firestore custom model category sync error:', err)
      );
      return updated;
    });

    return { added: true, modelCategory: finalName };
  };

  const renameModelCategory = (
    oldName: string,
    newName: string
  ): { updated: boolean; modelCategory: string } => {
    const oldClean = oldName.trim().replace(/\s+/g, ' ');
    const newClean = newName.trim().replace(/\s+/g, ' ');
    if (!oldClean || !newClean) {
      return { updated: false, modelCategory: oldClean };
    }
    const oldLower = oldClean.toLowerCase();
    const newLower = newClean.toLowerCase();
    if (oldClean === newClean) {
      return { updated: false, modelCategory: oldClean };
    }

    const isOldDefault = DEFAULT_MOTORCYCLE_MODEL_CATEGORIES.some(
      (d) => d.trim().toLowerCase() === oldLower
    );
    const isNewDefault = DEFAULT_MOTORCYCLE_MODEL_CATEGORIES.some(
      (d) => d.trim().toLowerCase() === newLower
    );

    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customModelCategories)
        ? prev.customModelCategories
        : [];
      const prevHidden = Array.isArray(prev.hiddenDefaultModelCategories)
        ? prev.hiddenDefaultModelCategories
        : [];

      let nextHidden = prevHidden.filter((h) => h.trim().toLowerCase() !== newLower);
      if (isOldDefault && oldLower !== newLower && !nextHidden.some((h) => h.toLowerCase() === oldLower)) {
        nextHidden = [...nextHidden, oldClean];
      }

      const withoutOld = prevCustom.filter((c) => c.trim().toLowerCase() !== oldLower);
      const nextCustom = sortProductCategoriesAlphabetically(
        isNewDefault || withoutOld.some((c) => c.trim().toLowerCase() === newLower)
          ? withoutOld
          : [...withoutOld, newClean]
      );

      const updated: BusinessSettings = {
        ...prev,
        customModelCategories: nextCustom,
        hiddenDefaultModelCategories: nextHidden,
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch(() => {});
      return updated;
    });

    // Propagate rename to any products explicitly tagged with oldName
    setProducts((prev) => {
      const touched: Product[] = [];
      const next = prev.map((p) => {
        if (!Array.isArray(p.modelCategories) || p.modelCategories.length === 0) return p;
        const hasOld = p.modelCategories.some((m) => m.trim().toLowerCase() === oldLower);
        if (!hasOld) return p;
        const replaced = Array.from(
          new Set(
            p.modelCategories.map((m) => (m.trim().toLowerCase() === oldLower ? newClean : m))
          )
        );
        const updatedProduct: Product = { ...p, modelCategories: replaced };
        touched.push(updatedProduct);
        return updatedProduct;
      });
      if (touched.length > 0) {
        try {
          idbSet(IDB_CACHE_KEYS.PRODUCTS, next).catch(() => {});
        } catch {}
        touched.forEach((p) => syncProductToFirestore(p).catch(() => {}));
      }
      return next;
    });

    return { updated: true, modelCategory: newClean };
  };

  const deleteModelCategory = (modelName: string) => {
    const cleaned = modelName.trim().replace(/\s+/g, ' ');
    if (!cleaned) return;
    const targetLower = cleaned.toLowerCase();
    const isDefault = DEFAULT_MOTORCYCLE_MODEL_CATEGORIES.some(
      (d) => d.trim().toLowerCase() === targetLower
    );

    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customModelCategories)
        ? prev.customModelCategories
        : [];
      const prevHidden = Array.isArray(prev.hiddenDefaultModelCategories)
        ? prev.hiddenDefaultModelCategories
        : [];

      const nextCustom = prevCustom.filter((c) => c.trim().toLowerCase() !== targetLower);
      const nextHidden =
        isDefault && !prevHidden.some((h) => h.trim().toLowerCase() === targetLower)
          ? [...prevHidden, cleaned]
          : prevHidden;

      const updated: BusinessSettings = {
        ...prev,
        customModelCategories: nextCustom,
        hiddenDefaultModelCategories: nextHidden,
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch(() => {});
      return updated;
    });

    setProducts((prev) => {
      const touched: Product[] = [];
      const next = prev.map((p) => {
        if (!Array.isArray(p.modelCategories) || p.modelCategories.length === 0) return p;
        const filtered = p.modelCategories.filter(
          (m) => m.trim().toLowerCase() !== targetLower
        );
        if (filtered.length === p.modelCategories.length) return p;
        const updatedProduct: Product = { ...p, modelCategories: filtered };
        touched.push(updatedProduct);
        return updatedProduct;
      });
      if (touched.length > 0) {
        try {
          idbSet(IDB_CACHE_KEYS.PRODUCTS, next).catch(() => {});
        } catch {}
        touched.forEach((p) => syncProductToFirestore(p).catch(() => {}));
      }
      return next;
    });
  };

  const assignModelCategoryToProducts = (
    productIds: string[],
    modelCategory: string,
    mode: 'add' | 'remove' = 'add'
  ) => {
    const cleaned = modelCategory.trim().replace(/\s+/g, ' ');
    if (!cleaned || productIds.length === 0) return;
    const idSet = new Set(productIds);
    const targetLower = cleaned.toLowerCase();

    if (mode === 'add') {
      addModelCategory(cleaned);
    }

    setProducts((prev) => {
      const touched: Product[] = [];
      const next = prev.map((p) => {
        if (!idSet.has(p.id)) return p;
        const current = Array.isArray(p.modelCategories) ? p.modelCategories : [];
        let updatedModels: string[];
        if (mode === 'remove') {
          updatedModels = current.filter((m) => m.trim().toLowerCase() !== targetLower);
          if (updatedModels.length === current.length) return p;
        } else {
          if (current.some((m) => m.trim().toLowerCase() === targetLower)) return p;
          updatedModels = [...current, cleaned];
        }
        const updatedProduct: Product = { ...p, modelCategories: updatedModels };
        touched.push(updatedProduct);
        return updatedProduct;
      });

      if (touched.length > 0) {
        try {
          idbSet(IDB_CACHE_KEYS.PRODUCTS, next).catch(() => {});
        } catch {}
        touched.forEach((p) => syncProductToFirestore(p).catch(() => {}));
      }
      return next;
    });
  };

  // BCV Automatic Synchronization (Real-Time SSE + Instant Fecha Valor Detection)
  const [isSyncingBcv, setIsSyncingBcv] = useState(false);
  const [bcvSyncMessage, setBcvSyncMessage] = useState<string | null>(null);
  const bcvToastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showBcvToast = (msg: string, durationMs = 4500) => {
    if (bcvToastTimeoutRef.current) {
      clearTimeout(bcvToastTimeoutRef.current);
    }
    setBcvSyncMessage(msg);
    bcvToastTimeoutRef.current = setTimeout(() => {
      setBcvSyncMessage(null);
      bcvToastTimeoutRef.current = null;
    }, durationMs);
  };

  const applyLiveBcvResult = (
    result: BcvSyncResult,
    options?: { force?: boolean; silentIfUnchanged?: boolean }
  ): boolean => {
    if (!result.success || !(result.rate > 0)) return false;

    const syncedAtISO = result.timestamp || new Date().toISOString();
    const checkedTime = new Date().toLocaleTimeString('es-VE', {
      timeZone: 'America/Caracas',
      hour: '2-digit',
      minute: '2-digit',
    });
    const incomingDateISO = extractBcvValueDateISO(result.date, result.valueDateISO) || undefined;
    const isDirect =
      typeof result.isDirectOfficial === 'boolean'
        ? result.isDirectOfficial
        : isDirectBcvSource(result.source);

    const prevSnapshot = settingsRef.current;
    const prevDateISO = extractBcvValueDateISO(
      prevSnapshot.bcvOfficialDate,
      prevSnapshot.bcvValueDateISO
    );
    const prevIsDirect = isDirectBcvSource(prevSnapshot.bcvSource);

    // Anti-downgrade guard: never let a lagging mirror (e.g., DolarApi still on Friday's rate)
    // overwrite a fresher direct bcv.org.ve rate (e.g., Monday's rate published Friday afternoon / Saturday)
    if (!isDirect && prevDateISO) {
      if (!incomingDateISO || incomingDateISO < prevDateISO) {
        return false;
      }
      if (incomingDateISO === prevDateISO && prevIsDirect && Number(prevSnapshot.bcvRate) > 0) {
        return false;
      }
    }

    if (result.isLive !== false) {
      latestLiveBcvRef.current = {
        rate: result.rate,
        date: result.date,
        valueDateISO: incomingDateISO,
        source: result.source,
        lastUpdated: checkedTime,
        syncedAtISO,
        isDirectOfficial: isDirect,
      };
    }

    let didRateOrDateChange = false;
    setSettings((prev) => {
      const prevRate = Number(prev.bcvRate) || 0;
      const currentDateISO = extractBcvValueDateISO(prev.bcvOfficialDate, prev.bcvValueDateISO);

      // Re-verify anti-downgrade against latest state inside functional updater
      if (!isDirect && currentDateISO) {
        if (!incomingDateISO || incomingDateISO < currentDateISO) {
          return prev;
        }
        if (
          incomingDateISO === currentDateISO &&
          isDirectBcvSource(prev.bcvSource) &&
          prevRate > 0
        ) {
          return prev;
        }
      }

      const rateChanged = Math.abs(prevRate - result.rate) >= 0.005;
      const dateChanged = Boolean(result.date && prev.bcvOfficialDate !== result.date);
      const valueDateChanged = Boolean(incomingDateISO && currentDateISO !== incomingDateISO);
      const sourceChanged = Boolean(result.source && prev.bcvSource !== result.source);
      didRateOrDateChange = rateChanged || dateChanged || valueDateChanged;

      const updated: BusinessSettings = {
        ...prev,
        bcvRate: result.rate,
        bcvOfficialDate: result.date || prev.bcvOfficialDate,
        bcvValueDateISO: incomingDateISO || prev.bcvValueDateISO,
        bcvSource: result.source,
        bcvLastUpdated: checkedTime,
        bcvSyncedAtISO: syncedAtISO,
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}

      // Persist to Firestore whenever the official rate/date actually updated or on manual force sync
      if (
        rateChanged ||
        dateChanged ||
        valueDateChanged ||
        sourceChanged ||
        options?.force ||
        !prev.bcvSyncedAtISO
      ) {
        syncSettingsToFirestore(updated).catch(() => {});
      }
      return updated;
    });

    if (didRateOrDateChange) {
      showBcvToast(
        `Tasa BCV actualizada al instante: Bs. ${result.rate.toFixed(2)}${result.date ? ` (${result.date})` : ''}`,
        6000
      );
    } else if (!options?.silentIfUnchanged) {
      showBcvToast(
        `Tasa BCV oficial: Bs. ${result.rate.toFixed(2)}${result.date ? ` (${result.date})` : ''}`,
        4500
      );
    }
    return true;
  };

  const syncBcvRate = async (force: boolean = false): Promise<BcvSyncResult> => {
    lastBcvCheckAtRef.current = Date.now();
    setIsSyncingBcv(true);
    if (force) {
      setBcvSyncMessage('Consultando tasa oficial en vivo en bcv.org.ve...');
    }
    try {
      const result = await fetchOfficialBcvRate({ force });
      if (result.success && result.rate > 0) {
        const applied = applyLiveBcvResult(result, {
          force,
          silentIfUnchanged: !force,
        });
        if (!applied && force) {
          const curr = settingsRef.current;
          showBcvToast(
            `Tasa BCV vigente: Bs. ${curr.bcvRate.toFixed(2)}${curr.bcvOfficialDate ? ` (${curr.bcvOfficialDate})` : ''}`,
            4500
          );
        }
      } else if (force) {
        showBcvToast(result.error || 'No se pudo sincronizar con BCV', 4500);
      }
      return result;
    } catch (err) {
      const errMsg = 'Error al consultar tasa oficial BCV';
      if (force) {
        showBcvToast(errMsg, 4500);
      }
      return {
        success: false,
        rate: 0,
        source: 'Banco Central de Venezuela (bcv.org.ve)',
        timestamp: new Date().toISOString(),
        isLive: false,
        error: errMsg,
      };
    } finally {
      setIsSyncingBcv(false);
    }
  };

  // Auto-sync BCV: immediate check on startup + real-time SSE push (/api/bcv/stream)
  // + 2-minute fallback polling + immediate check on tab focus/reconnect
  useEffect(() => {
    syncBcvRate(false);

    const unsubscribeStream = subscribeLiveBcvUpdates((liveData) => {
      lastBcvCheckAtRef.current = Date.now();
      applyLiveBcvResult(liveData, { force: false, silentIfUnchanged: true });
    });

    const interval = setInterval(() => {
      syncBcvRate(false);
    }, 2 * 60 * 1000);

    const handleVisibilityOrOnline = () => {
      if (document.visibilityState === 'hidden') return;
      const elapsed = Date.now() - lastBcvCheckAtRef.current;
      if (elapsed >= 45 * 1000) {
        syncBcvRate(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrOnline);
    window.addEventListener('focus', handleVisibilityOrOnline);
    window.addEventListener('online', handleVisibilityOrOnline);

    return () => {
      unsubscribeStream();
      clearInterval(interval);
      if (bcvToastTimeoutRef.current) {
        clearTimeout(bcvToastTimeoutRef.current);
      }
      document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
      window.removeEventListener('focus', handleVisibilityOrOnline);
      window.removeEventListener('online', handleVisibilityOrOnline);
    };
  }, []);

  // Update Settings
  const updateSettings = async (newSettings: Partial<BusinessSettings>): Promise<void> => {
    const manualBcvChanged =
      newSettings.bcvRate !== undefined &&
      Math.abs(Number(newSettings.bcvRate) - Number(settings.bcvRate)) >= 0.005;
    const nowISO = new Date().toISOString();
    const updatedSettings: BusinessSettings = {
      ...settings,
      ...newSettings,
      ...(manualBcvChanged
        ? {
            bcvSyncedAtISO: nowISO,
            bcvLastUpdated: new Date().toLocaleTimeString('es-VE', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          }
        : {}),
      bankDetails: {
        ...settings.bankDetails,
        ...(newSettings.bankDetails || {}),
        bankTransferRif:
          newSettings.rif ||
          newSettings.bankDetails?.bankTransferRif ||
          settings.bankDetails?.bankTransferRif ||
          settings.rif,
      },
    };

    if (manualBcvChanged && updatedSettings.bcvRate > 0) {
      latestLiveBcvRef.current = {
        rate: updatedSettings.bcvRate,
        date: updatedSettings.bcvOfficialDate,
        source: updatedSettings.bcvSource || 'Ajuste Manual / BCV',
        lastUpdated: updatedSettings.bcvLastUpdated || '',
        syncedAtISO: nowISO,
      };
    }

    settingsRef.current = updatedSettings;
    setSettings(updatedSettings);
    safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updatedSettings));
    syncSettingsToFirestore(updatedSettings).catch((err) =>
      console.warn('Firestore settings sync error:', err)
    );

    try {
      await fetch('/api/data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings: updatedSettings,
          products,
          customers,
          sales,
          serviceOrders,
          onlineOrders,
          deletedIds: deletedIdsRef.current,
        }),
      });
    } catch (err) {
      console.warn('Error guardando ajustes en el servidor:', err);
    }
  };

  const [isSyncingUsdt, setIsSyncingUsdt] = useState(false);
  const [usdtSyncMessage, setUsdtSyncMessage] = useState<string | null>(null);

  const syncUsdtRate = async (): Promise<BcvSyncResult> => {
    setIsSyncingUsdt(true);
    setUsdtSyncMessage('Consultando referencia USDT Binance...');
    try {
      const result = await fetchBinanceUsdtRate();
      if (result.success && result.rate > 0) {
        setSettings((prev) => {
          const updated: BusinessSettings = {
            ...prev,
            usdtRate: result.rate,
            usdtSource: result.source,
            usdtLastUpdated: new Date().toLocaleTimeString('es-VE', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          };
          try {
            safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
          } catch {}
          syncSettingsToFirestore(updated).catch(() => {});
          return updated;
        });
        setUsdtSyncMessage(`Tasa USDT ref.: Bs. ${result.rate.toFixed(2)}`);
      } else {
        setUsdtSyncMessage(result.error || 'No se pudo consultar la tasa USDT');
      }
      setTimeout(() => setUsdtSyncMessage(null), 4500);
      return result;
    } catch {
      const errMsg = 'Error al consultar tasa USDT Binance';
      setUsdtSyncMessage(errMsg);
      setTimeout(() => setUsdtSyncMessage(null), 4500);
      return {
        success: false,
        rate: 0,
        source: 'Referencia USDT Binance',
        timestamp: new Date().toISOString(),
        error: errMsg,
      };
    } finally {
      setIsSyncingUsdt(false);
    }
  };

  const updateBcvRate = (newRate: number) => {
    if (newRate > 0) {
      const nowISO = new Date().toISOString();
      const checkedTime = new Date().toLocaleTimeString('es-VE', {
        hour: '2-digit',
        minute: '2-digit',
      });
      latestLiveBcvRef.current = {
        rate: newRate,
        date: settingsRef.current.bcvOfficialDate,
        source: 'Ajuste Manual / BCV',
        lastUpdated: checkedTime,
        syncedAtISO: nowISO,
      };
      setSettings((prev) => {
        const updated: BusinessSettings = {
          ...prev,
          bcvRate: newRate,
          bcvLastUpdated: checkedTime,
          bcvSource: 'Ajuste Manual / BCV',
          bcvSyncedAtISO: nowISO,
        };
        settingsRef.current = updated;
        try {
          safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
        } catch {}
        syncSettingsToFirestore(updated).catch(() => {});
        return updated;
      });
    }
  };

  const updateUsdtRate = (newRate: number) => {
    if (newRate > 0) {
      setSettings((prev) => {
        const updated: BusinessSettings = {
          ...prev,
          usdtRate: newRate,
          usdtLastUpdated: new Date().toLocaleTimeString('es-VE', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          usdtSource: 'Ajuste Manual / Binance USDT',
        };
        try {
          safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
        } catch {}
        syncSettingsToFirestore(updated).catch(() => {});
        return updated;
      });
    }
  };

  // Inventory / Products actions
  const addProduct = (productData: Omit<Product, 'id'>): Product => {
    const skuOwner = findDuplicateSkuOwner(productsRef.current, productData.sku);
    if (skuOwner?.productId) {
      const existingDup = productsRef.current.find((p) => p.id === skuOwner.productId);
      if (existingDup) {
        console.warn(`SKU duplicado bloqueado en addProduct: "${productData.sku}" ya existe en "${existingDup.name}".`);
        return existingDup;
      }
    }

    let cleanImage = normalizeImageUrl(productData.imageUrl);
    if (!cleanImage && productData.name.toLowerCase().includes('maleta')) {
      cleanImage = PRESET_PRODUCT_IMAGES.maletaParaMoto;
    }
    const parsedAddWeight = Number(productData.weight);
    const cleanAddWeight =
      Number.isFinite(parsedAddWeight) && parsedAddWeight > 0
        ? Math.round(parsedAddWeight * 1000) / 1000
        : undefined;
    const normalizedVariants = productData.hasVariants
      ? normalizeProductVariants(productData.variants)
      : [];
    const hasValidVariants = Boolean(productData.hasVariants && normalizedVariants.length > 0);
    const resolvedStock = !productTracksInventory(productData)
      ? 0
      : hasValidVariants
      ? computeTotalVariantStock(normalizedVariants)
      : Math.max(0, Number(productData.stock) || 0);

    const resolvedCategories = normalizeProductCategories(
      productData.categories,
      productData.category || 'Accesorios'
    );
    const finalCategories =
      resolvedCategories.length > 0 ? resolvedCategories : (['Accesorios'] as ProductCategory[]);

    const newProduct: Product = {
      ...productData,
      category: finalCategories[0],
      categories: finalCategories,
      sku: (productData.sku || '').trim(),
      warehouseLocation: productData.warehouseLocation?.trim() || undefined,
      invoiceDate: productData.invoiceDate?.trim() || undefined,
      supplierId: productData.supplierId?.trim() || undefined,
      supplierCode: productData.supplierCode?.trim().toUpperCase() || undefined,
      weight: cleanAddWeight,
      weightUnit: cleanAddWeight !== undefined ? (productData.weightUnit === 'g' ? 'g' : 'kg') : undefined,
      imageUrl: cleanImage || productData.imageUrl || PRESET_PRODUCT_IMAGES.brakeKit,
      hasVariants: hasValidVariants,
      ...(hasValidVariants && (productData.variantSizeLabel || '').trim()
        ? { variantSizeLabel: productData.variantSizeLabel!.trim() }
        : { variantSizeLabel: undefined }),
      variants: hasValidVariants ? normalizedVariants : [],
      stock: resolvedStock,
      id: `prod-${Date.now()}`,
    };
    setProducts((prev) => {
      if (findDuplicateSkuOwner(prev, productData.sku)) {
        return prev;
      }
      return [newProduct, ...prev];
    });
    syncProductToFirestore(newProduct).catch((err) => console.warn('Firestore sync error:', err));
    return newProduct;
  };

  const updateProduct = (id: string, updates: Partial<Product>) => {
    const existing = productsRef.current.find((p) => p.id === id);
    if (!existing) return;

    const imageChanged = updates.imageUrl !== undefined || updates.imageUrls !== undefined;
    let img =
      updates.imageUrl !== undefined ? normalizeImageUrl(updates.imageUrl) : existing.imageUrl;
    if (!img && Array.isArray(updates.imageUrls) && updates.imageUrls.length > 0) {
      img = normalizeImageUrl(updates.imageUrls[0]);
    }
    if (!img && (updates.name || existing.name).toLowerCase().includes('maleta')) {
      img = PRESET_PRODUCT_IMAGES.maletaParaMoto;
    }

    const weightUpdates: Partial<Product> = {};
    if ('weight' in updates) {
      const parsedW = Number(updates.weight);
      if (Number.isFinite(parsedW) && parsedW > 0) {
        weightUpdates.weight = Math.round(parsedW * 1000) / 1000;
        weightUpdates.weightUnit =
          updates.weightUnit === 'g'
            ? 'g'
            : updates.weightUnit === 'kg'
            ? 'kg'
            : existing.weightUnit === 'g'
            ? 'g'
            : 'kg';
      } else {
        weightUpdates.weight = undefined;
        weightUpdates.weightUnit = undefined;
      }
    } else if (updates.weightUnit !== undefined && existing.weight && existing.weight > 0) {
      weightUpdates.weightUnit = updates.weightUnit === 'g' ? 'g' : 'kg';
    }

    const nextHasVariantsFlag =
      updates.hasVariants !== undefined ? Boolean(updates.hasVariants) : Boolean(existing.hasVariants);
    const rawNextVariants =
      updates.variants !== undefined ? updates.variants : existing.variants;
    const normalizedVariants = nextHasVariantsFlag
      ? normalizeProductVariants(rawNextVariants)
      : [];
    const hasValidVariants = nextHasVariantsFlag && normalizedVariants.length > 0;
    const nextTracksInv =
      (updates.tracksInventory !== undefined
        ? updates.tracksInventory
        : existing.tracksInventory) !== false;
    const resolvedStock = !nextTracksInv
      ? 0
      : hasValidVariants
      ? computeTotalVariantStock(normalizedVariants)
      : updates.stock !== undefined
      ? Math.max(0, Number(updates.stock) || 0)
      : existing.stock;

    let resolvedCategories: ProductCategory[];
    if (updates.categories !== undefined) {
      const normalized = normalizeProductCategories(
        updates.categories,
        updates.category || existing.category
      );
      resolvedCategories =
        normalized.length > 0 ? normalized : getProductCategories(existing);
    } else if (updates.category !== undefined) {
      const nextPrimary = updates.category.trim().replace(/\s+/g, ' ') || existing.category;
      const prevLower = (existing.category || '').trim().toLowerCase();
      const nextLower = nextPrimary.toLowerCase();
      const others = getProductCategories(existing).filter(
        (c) => c.trim().toLowerCase() !== prevLower && c.trim().toLowerCase() !== nextLower
      );
      resolvedCategories = normalizeProductCategories([nextPrimary, ...others]);
    } else {
      resolvedCategories = getProductCategories(existing);
    }

    let safeSku = existing.sku;
    if (updates.sku !== undefined) {
      const trimmedCandidate = updates.sku.trim();
      if (trimmedCandidate) {
        const dupOwner = findDuplicateSkuOwner(productsRef.current, trimmedCandidate, {
          excludeProductId: id,
        });
        if (dupOwner) {
          console.warn(
            `SKU duplicado bloqueado en updateProduct: "${trimmedCandidate}" ya existe en "${dupOwner.name}".`
          );
          safeSku = existing.sku;
        } else {
          safeSku = trimmedCandidate;
        }
      } else {
        safeSku = existing.sku;
      }
    }

    const updated: Product = {
      ...existing,
      ...updates,
      sku: safeSku,
      category: resolvedCategories[0] || existing.category,
      categories: resolvedCategories,
      ...(updates.warehouseLocation !== undefined
        ? { warehouseLocation: updates.warehouseLocation.trim() || undefined }
        : {}),
      ...(updates.invoiceDate !== undefined
        ? { invoiceDate: updates.invoiceDate.trim() || undefined }
        : {}),
      ...(updates.supplierId !== undefined
        ? { supplierId: updates.supplierId.trim() || undefined }
        : {}),
      ...(updates.supplierCode !== undefined
        ? { supplierCode: updates.supplierCode.trim().toUpperCase() || undefined }
        : {}),
      ...weightUpdates,
      hasVariants: hasValidVariants,
      ...(updates.variantSizeLabel !== undefined
        ? {
            variantSizeLabel:
              hasValidVariants && updates.variantSizeLabel.trim()
                ? updates.variantSizeLabel.trim()
                : undefined,
          }
        : {}),
      variants: hasValidVariants ? normalizedVariants : [],
      stock: resolvedStock,
      imageUrl: img,
    };

    const nextProducts = productsRef.current.map((p) => (p.id === id ? updated : p));
    productsRef.current = nextProducts;
    setProducts(nextProducts);
    syncProductToFirestore(updated).catch((err) => console.warn('Firestore sync error:', err));

    const resolvedPrimaryImg = img || '';
    const resolvedSku = (updated.sku || '').trim().toLowerCase();
    const resolvedName = (updated.name || '').trim().toLowerCase();

    // Propagate updated product photo to existing workshop service orders referencing this spare part
    if (
      imageChanged &&
      resolvedPrimaryImg &&
      !isPresetFallbackImageUrl(resolvedPrimaryImg) &&
      serviceOrdersRef.current.length > 0
    ) {
      const touchedOrders: ServiceOrder[] = [];
      const nowIso = new Date().toISOString();
      const nextOrders = serviceOrdersRef.current.map((order) => {
        if (!order.partsUsed || order.partsUsed.length === 0) return order;
        let orderChanged = false;
        const nextParts = order.partsUsed.map((part) => {
          const matchesId = Boolean(part.productId && part.productId === id);
          const matchesSku = Boolean(
            resolvedSku && part.sku && part.sku.trim().toLowerCase() === resolvedSku
          );
          const matchesName = Boolean(
            !part.productId &&
              resolvedName &&
              part.name &&
              part.name.trim().toLowerCase() === resolvedName
          );
          if ((matchesId || matchesSku || matchesName) && part.imageUrl !== resolvedPrimaryImg) {
            orderChanged = true;
            return {
              ...part,
              productId: part.productId || id,
              imageUrl: resolvedPrimaryImg,
            };
          }
          return part;
        });
        if (!orderChanged) return order;
        const syncedOrder: ServiceOrder = {
          ...order,
          partsUsed: nextParts,
          updatedAt: nowIso,
        };
        touchedOrders.push(syncedOrder);
        return syncedOrder;
      });

      if (touchedOrders.length > 0) {
        touchedOrders.forEach((o) => pendingSyncServiceOrderIdsRef.current.add(o.id));
        serviceOrdersRef.current = nextOrders;
        setServiceOrders(nextOrders);
        try {
          idbSet(IDB_CACHE_KEYS.SERVICE_ORDERS, nextOrders).catch(() => {});
        } catch {}
        touchedOrders.forEach((o) => {
          syncServiceOrderToFirestore(o)
            .then(() => pendingSyncServiceOrderIdsRef.current.delete(o.id))
            .catch((err) => console.warn('Firestore service order part image sync error:', err));
        });
      }
    }
  };

  const deleteProduct = (id: string) => {
    recordDeleted('products', [id]);
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setCart((prev) => prev.filter((item) => item.product.id !== id));
    removeProductFromFirestore(id).catch((err) => console.warn('Firestore delete error:', err));
  };

  const deleteProducts = (ids: string[]) => {
    recordDeleted('products', ids);
    const idSet = new Set(ids);
    setProducts((prev) => prev.filter((p) => !idSet.has(p.id)));
    setCart((prev) => prev.filter((item) => !idSet.has(item.product.id)));
    ids.forEach((id) => removeProductFromFirestore(id).catch(() => {}));
  };

  const adjustStock = (id: string, delta: number) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          if (!productTracksInventory(p)) return p;
          const newStock = Math.max(0, p.stock + delta);
          const updated = { ...p, stock: newStock };
          syncProductToFirestore(updated).catch((err) => console.warn('Firestore sync error:', err));
          return updated;
        }
        return p;
      })
    );
  };

  const bulkImportProducts = (
    importedProducts: Array<Omit<Product, 'id'> & { id?: string }>
  ): { added: number; updated: number } => {
    let addedCount = 0;
    let updatedCount = 0;

    setProducts((prev) => {
      const updatedList = [...prev];
      const timestamp = Date.now();
      const changedProducts: Product[] = [];

      importedProducts.forEach((item, index) => {
        let cleanImage = normalizeImageUrl(item.imageUrl);
        if (!cleanImage && item.name?.toLowerCase().includes('maleta')) {
          cleanImage = PRESET_PRODUCT_IMAGES.maletaParaMoto;
        }

        const normalizedSku = item.sku?.trim().toUpperCase();
        const existingIndex = updatedList.findIndex(
          (p) =>
            (normalizedSku && p.sku.trim().toUpperCase() === normalizedSku) ||
            (item.id && p.id === item.id)
        );

        if (existingIndex >= 0) {
          const existing = updatedList[existingIndex];
          const importedCats =
            Array.isArray(item.categories) && item.categories.length > 0
              ? item.categories
              : item.category
              ? [item.category]
              : undefined;
          const resolvedCats = importedCats
            ? normalizeProductCategories(importedCats, item.category || existing.category)
            : getProductCategories(existing);
          const finalCats =
            resolvedCats.length > 0 ? resolvedCats : getProductCategories(existing);
          const updatedProd: Product = {
            ...existing,
            name: item.name ? item.name.trim() : existing.name,
            category: finalCats[0] || existing.category,
            categories: finalCats,
            description: item.description !== undefined ? item.description : existing.description,
            costPrice: typeof item.costPrice === 'number' && !isNaN(item.costPrice) ? Math.max(0, item.costPrice) : existing.costPrice,
            salePrice: typeof item.salePrice === 'number' && !isNaN(item.salePrice) ? Math.max(0, item.salePrice) : existing.salePrice,
            stock: typeof item.stock === 'number' && !isNaN(item.stock) ? Math.max(0, Math.floor(item.stock)) : existing.stock,
            minStock: typeof item.minStock === 'number' && !isNaN(item.minStock) ? Math.max(0, Math.floor(item.minStock)) : existing.minStock,
            brand: item.brand ? item.brand.trim() : existing.brand,
            compatibility: item.compatibility ? item.compatibility.trim() : existing.compatibility,
            imageUrl: cleanImage || existing.imageUrl || PRESET_PRODUCT_IMAGES.brakeKit,
            barcode: item.barcode !== undefined ? item.barcode?.trim() : existing.barcode,
            warehouseLocation:
              item.warehouseLocation !== undefined
                ? item.warehouseLocation?.trim() || undefined
                : existing.warehouseLocation,
            weight:
              typeof item.weight === 'number' && Number.isFinite(item.weight) && item.weight > 0
                ? Math.round(item.weight * 1000) / 1000
                : existing.weight,
            weightUnit:
              typeof item.weight === 'number' && Number.isFinite(item.weight) && item.weight > 0
                ? item.weightUnit === 'g'
                  ? 'g'
                  : 'kg'
                : existing.weightUnit,
            featured: item.featured !== undefined ? item.featured : existing.featured,
          };
          updatedList[existingIndex] = updatedProd;
          changedProducts.push(updatedProd);
          updatedCount++;
        } else {
          const parsedImportWeight =
            typeof item.weight === 'number' && Number.isFinite(item.weight) && item.weight > 0
              ? Math.round(item.weight * 1000) / 1000
              : undefined;
          const resolvedNewCats = normalizeProductCategories(
            item.categories,
            item.category || 'Accesorios'
          );
          const finalNewCats =
            resolvedNewCats.length > 0 ? resolvedNewCats : (['Accesorios'] as ProductCategory[]);
          const newProd: Product = {
            id: item.id || `prod-bulk-${timestamp}-${index}`,
            sku: item.sku?.trim() || `SKU-${timestamp.toString().slice(-4)}${index}`,
            name: item.name ? item.name.trim() : 'Repuesto Sin Nombre',
            category: finalNewCats[0],
            categories: finalNewCats,
            description: item.description || '',
            costPrice: typeof item.costPrice === 'number' && !isNaN(item.costPrice) ? Math.max(0, item.costPrice) : 0,
            salePrice: typeof item.salePrice === 'number' && !isNaN(item.salePrice) ? Math.max(0, item.salePrice) : 0,
            stock: typeof item.stock === 'number' && !isNaN(item.stock) ? Math.max(0, Math.floor(item.stock)) : 0,
            minStock: typeof item.minStock === 'number' && !isNaN(item.minStock) ? Math.max(0, Math.floor(item.minStock)) : 2,
            brand: item.brand ? item.brand.trim() : 'Genérico',
            compatibility: item.compatibility ? item.compatibility.trim() : 'Universal',
            imageUrl: cleanImage || PRESET_PRODUCT_IMAGES.brakeKit,
            barcode: item.barcode?.trim() || undefined,
            warehouseLocation: item.warehouseLocation?.trim() || undefined,
            weight: parsedImportWeight,
            weightUnit: parsedImportWeight !== undefined ? (item.weightUnit === 'g' ? 'g' : 'kg') : undefined,
            featured: item.featured ?? false,
          };
          updatedList.unshift(newProd);
          changedProducts.push(newProd);
          addedCount++;
        }
      });

      queueMicrotask(() => {
        changedProducts.forEach((p) => syncProductToFirestore(p).catch(() => {}));
      });

      return updatedList;
    });

    return { added: addedCount, updated: updatedCount };
  };

  // Customers actions (uses customersRef so rapid back-to-back calls see just-created customers)
  const addCustomer = (
    customerData: Omit<Customer, 'id' | 'createdAt'>,
    options?: { deferFirestoreSync?: boolean }
  ): Customer => {
    const newCustomer: Customer = {
      ...customerData,
      id: `cust-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      createdAt: new Date().toISOString(),
    };
    pendingSyncCustomerIdsRef.current.add(newCustomer.id);
    const nextCustomers = [newCustomer, ...customersRef.current];
    customersRef.current = nextCustomers;
    setCustomers((prev) => (prev.some((c) => c.id === newCustomer.id) ? prev : [newCustomer, ...prev]));
    try {
      safeSetStorageItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(nextCustomers));
    } catch {}
    if (!options?.deferFirestoreSync) {
      syncCustomerToFirestore(newCustomer)
        .then(() => pendingSyncCustomerIdsRef.current.delete(newCustomer.id))
        .catch((err) => console.warn('Firestore customer sync error:', err));
    }
    return newCustomer;
  };

  const updateCustomer = (id: string, updates: Partial<Customer>) => {
    const prevCustomer = customersRef.current.find((c) => c.id === id);
    if (!prevCustomer) return;

    const cleanUpdates: Partial<Customer> = { ...updates };
    if (cleanUpdates.name !== undefined) {
      cleanUpdates.name = cleanUpdates.name.trim() || prevCustomer.name;
    }
    if (cleanUpdates.phone !== undefined) {
      cleanUpdates.phone = cleanUpdates.phone.trim();
    }
    if (cleanUpdates.documentId !== undefined) {
      cleanUpdates.documentId = cleanUpdates.documentId.trim().toUpperCase();
    }

    const updatedCustomer: Customer = {
      ...prevCustomer,
      ...cleanUpdates,
    };

    pendingSyncCustomerIdsRef.current.add(id);
    const nextCustomers = customersRef.current.map((c) => (c.id === id ? updatedCustomer : c));
    customersRef.current = nextCustomers;
    setCustomers(nextCustomers);
    safeSetStorageItem(STORAGE_KEYS.CUSTOMERS, JSON.stringify(nextCustomers));
    syncCustomerToFirestore(updatedCustomer)
      .then(() => pendingSyncCustomerIdsRef.current.delete(id))
      .catch((err) => console.warn('Firestore customer sync error:', err));

    // Propagar automáticamente cambios de teléfono, nombre o documento del cliente a sus órdenes de taller
    const contactChanged =
      cleanUpdates.phone !== undefined ||
      cleanUpdates.name !== undefined ||
      cleanUpdates.documentId !== undefined;

    if (contactChanged && serviceOrdersRef.current.length > 0) {
      const prevNormDoc = normalizeDocumentKey(prevCustomer.documentId);
      const prevNormPhone = normalizePhoneKey(prevCustomer.phone);
      const prevNormName = normalizeNameKey(prevCustomer.name);
      const prevIsGeneric = isGenericWalkInName(prevCustomer.name);

      const nextPhone = updatedCustomer.phone?.trim() || '';
      const nextName = updatedCustomer.name?.trim() || prevCustomer.name;
      const nextDoc = updatedCustomer.documentId?.trim() || '';
      const nowIso = new Date().toISOString();

      const touchedOrders: ServiceOrder[] = [];
      const nextOrders = serviceOrdersRef.current.map((order) => {
        const matchesById = Boolean(order.customerId && order.customerId === id);
        const matchesByDoc = Boolean(
          prevNormDoc && normalizeDocumentKey(order.customerDocument) === prevNormDoc
        );
        const matchesByPhone = Boolean(
          prevNormPhone &&
            normalizePhoneKey(order.customerPhone) === prevNormPhone &&
            areNamesCompatible(prevCustomer.name, order.customerName)
        );
        const matchesByName = Boolean(
          !prevIsGeneric &&
            !order.customerId &&
            prevNormName &&
            normalizeNameKey(order.customerName) === prevNormName
        );

        if (!matchesById && !matchesByDoc && !matchesByPhone && !matchesByName) {
          return order;
        }

        const desiredPhone =
          cleanUpdates.phone !== undefined && nextPhone
            ? nextPhone
            : order.customerPhone;
        const desiredName =
          cleanUpdates.name !== undefined && nextName ? nextName : order.customerName;
        const desiredDoc =
          cleanUpdates.documentId !== undefined
            ? nextDoc || undefined
            : order.customerDocument;

        const changed =
          order.customerId !== id ||
          order.customerPhone !== desiredPhone ||
          order.customerName !== desiredName ||
          (order.customerDocument || '') !== (desiredDoc || '');

        if (!changed) return order;

        const syncedOrder: ServiceOrder = {
          ...order,
          customerId: id,
          customerName: desiredName,
          customerPhone: desiredPhone,
          customerDocument: desiredDoc,
          updatedAt: nowIso,
        };
        touchedOrders.push(syncedOrder);
        return syncedOrder;
      });

      if (touchedOrders.length > 0) {
        touchedOrders.forEach((o) => pendingSyncServiceOrderIdsRef.current.add(o.id));
        serviceOrdersRef.current = nextOrders;
        setServiceOrders(nextOrders);
        try {
          idbSet(IDB_CACHE_KEYS.SERVICE_ORDERS, nextOrders).catch(() => {});
        } catch {}
        touchedOrders.forEach((o) => {
          syncServiceOrderToFirestore(o)
            .then(() => pendingSyncServiceOrderIdsRef.current.delete(o.id))
            .catch((err) => console.warn('Firestore service order phone propagation error:', err));
        });
      }
    }
  };

  const deleteCustomer = (id: string) => {
    recordDeleted('customers', [id]);
    setCustomers((prev) => {
      const next = prev.filter((c) => c.id !== id);
      customersRef.current = next;
      return next;
    });
    removeCustomerFromFirestore(id).catch((err) =>
      console.warn('Firestore customer delete error:', err)
    );
  };

  const upsertCustomerMotorcycle = (
    customerId: string,
    motoData: Omit<CustomerMotorcycle, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): CustomerMotorcycle | null => {
    const targetCustomer = customersRef.current.find((c) => c.id === customerId);
    if (!targetCustomer) return null;

    const cleanPlate = String(motoData.plate || '').trim().toUpperCase();
    const normPlate = normalizeMotorcyclePlate(cleanPlate);
    if (!isRealMotorcyclePlate(cleanPlate)) return null;

    const now = new Date().toISOString();
    const existingList = Array.isArray(targetCustomer.motorcycles) ? targetCustomer.motorcycles : [];
    const existingIdx = existingList.findIndex(
      (m) => (motoData.id && m.id === motoData.id) || normalizeMotorcyclePlate(m.plate) === normPlate
    );

    let savedMoto: CustomerMotorcycle;
    let nextList: CustomerMotorcycle[];

    if (existingIdx >= 0) {
      const prev = existingList[existingIdx];
      const incomingMileage = Number(motoData.mileage);
      const nextMileage =
        !Number.isNaN(incomingMileage) && incomingMileage > 0
          ? incomingMileage
          : prev.mileage;
      const incomingYear = Number(motoData.year);
      const nextYear =
        !Number.isNaN(incomingYear) && incomingYear > 1950
          ? incomingYear
          : prev.year;

      savedMoto = {
        ...prev,
        plate: cleanPlate || prev.plate,
        brand: motoData.brand?.trim() || prev.brand,
        model: motoData.model?.trim() || prev.model,
        year: nextYear,
        color: motoData.color?.trim() || prev.color,
        mileage: nextMileage,
        serialChassis:
          motoData.serialChassis !== undefined
            ? motoData.serialChassis.trim().toUpperCase() || undefined
            : prev.serialChassis,
        serialEngine:
          motoData.serialEngine !== undefined
            ? motoData.serialEngine.trim().toUpperCase() || undefined
            : prev.serialEngine,
        notes: motoData.notes !== undefined ? motoData.notes.trim() || undefined : prev.notes,
        updatedAt: now,
      };
      nextList = existingList.map((m, i) => (i === existingIdx ? savedMoto : m));
    } else {
      const incomingMileage = Number(motoData.mileage);
      const incomingYear = Number(motoData.year);
      savedMoto = {
        id: motoData.id || `moto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        plate: cleanPlate,
        brand: motoData.brand?.trim() || '',
        model: motoData.model?.trim() || '',
        year: !Number.isNaN(incomingYear) && incomingYear > 1950 ? incomingYear : undefined,
        color: motoData.color?.trim() || '',
        mileage: !Number.isNaN(incomingMileage) && incomingMileage > 0 ? incomingMileage : undefined,
        serialChassis: motoData.serialChassis?.trim().toUpperCase() || undefined,
        serialEngine: motoData.serialEngine?.trim().toUpperCase() || undefined,
        notes: motoData.notes?.trim() || undefined,
        createdAt: now,
        updatedAt: now,
      };
      nextList = [savedMoto, ...existingList];
    }

    updateCustomer(targetCustomer.id, { motorcycles: nextList });
    return savedMoto;
  };

  const deleteCustomerMotorcycle = (customerId: string, motorcycleId: string) => {
    const targetCustomer = customersRef.current.find((c) => c.id === customerId);
    if (!targetCustomer) return;
    const existingList = Array.isArray(targetCustomer.motorcycles) ? targetCustomer.motorcycles : [];
    const nextList = existingList.filter((m) => m.id !== motorcycleId);
    updateCustomer(targetCustomer.id, { motorcycles: nextList });
  };

  const getCustomerByPhone = (phone: string): Customer | undefined => {
    const cleanSearch = normalizePhoneKey(phone);
    if (!cleanSearch) return undefined;
    return customersRef.current.find((c) => {
      const cleanCustomer = normalizePhoneKey(c.phone);
      return cleanCustomer !== '' && cleanCustomer === cleanSearch;
    });
  };

  const ensureCustomer = (
    name: string,
    phone: string,
    documentId?: string,
    state?: string,
    city?: string,
    explicitCustomerId?: string,
    address?: string,
    options?: { deferFirestoreSync?: boolean }
  ): Customer => {
    const currentCustomers = customersRef.current;
    const currentSettings = settingsRef.current;
    const cleanName = name && name.trim() ? name.trim() : 'Cliente Mostrador';
    const cleanPhone = phone && phone.trim() ? phone.trim() : '';
    const cleanAddress = address && address.trim() ? address.trim() : '';
    const normPhone = normalizePhoneKey(cleanPhone);
    const normDoc = normalizeDocumentKey(documentId);

    // 1. Honor explicit customerId ONLY if the name is compatible (never hijack another customer)
    if (explicitCustomerId) {
      const explicitMatch = currentCustomers.find((c) => c.id === explicitCustomerId);
      if (explicitMatch && areNamesCompatible(explicitMatch.name, cleanName)) {
        const updates: Partial<Customer> = {};
        if (normPhone && !normalizePhoneKey(explicitMatch.phone)) {
          updates.phone = cleanPhone;
        }
        if (normDoc && !normalizeDocumentKey(explicitMatch.documentId)) {
          updates.documentId = documentId!.trim().toUpperCase();
        }
        if (city && city.trim() && !explicitMatch.city) {
          updates.city = city.trim();
        }
        if (cleanAddress && !explicitMatch.address) {
          updates.address = cleanAddress;
        }
        if (Object.keys(updates).length > 0) {
          updateCustomer(explicitMatch.id, updates);
        }
        return { ...explicitMatch, ...updates };
      }
    }

    // 2. Truly generic walk-in client (only when name itself is generic AND no valid phone or doc)
    if (isGenericWalkInName(cleanName) && !normPhone && !normDoc) {
      const existingGeneric = currentCustomers.find((c) => isGenericWalkInName(c.name));
      if (existingGeneric) {
        return existingGeneric;
      }
      return addCustomer(
        {
          name: 'Cliente Mostrador',
          phone: '00000000000',
          documentId: documentId || 'V-00000000',
          state: state || currentSettings.state,
          city: city || currentSettings.city,
          notes: 'Cliente mostrador / Venta directa sin registro previo',
        },
        options
      );
    }

    // 3. Find existing named customer by documentId, phone, or exact name — always checking name compatibility
    const normTargetName = normalizeNameKey(cleanName);
    let existing: Customer | undefined;

    if (normDoc) {
      existing = currentCustomers.find(
        (c) =>
          !isGenericWalkInName(c.name) &&
          normalizeDocumentKey(c.documentId) === normDoc &&
          areNamesCompatible(c.name, cleanName)
      );
    }

    if (!existing && normPhone) {
      existing = currentCustomers.find(
        (c) =>
          !isGenericWalkInName(c.name) &&
          normalizePhoneKey(c.phone) === normPhone &&
          areNamesCompatible(c.name, cleanName)
      );
    }

    if (!existing && !isGenericWalkInName(cleanName)) {
      existing = currentCustomers.find(
        (c) => !isGenericWalkInName(c.name) && normalizeNameKey(c.name) === normTargetName
      );
    }

    if (existing) {
      const updates: Partial<Customer> = {};
      if (cleanName && cleanName.length > existing.name.length && areNamesCompatible(existing.name, cleanName)) {
        updates.name = cleanName;
      }
      if (normPhone && !normalizePhoneKey(existing.phone)) {
        updates.phone = cleanPhone;
      }
      if (normDoc && !normalizeDocumentKey(existing.documentId)) {
        updates.documentId = documentId!.trim().toUpperCase();
      }
      if (state && !existing.state) updates.state = state;
      if (city && !existing.city) updates.city = city;
      if (cleanAddress && !existing.address) updates.address = cleanAddress;
      if (Object.keys(updates).length > 0) {
        updateCustomer(existing.id, updates);
      }
      return { ...existing, ...updates };
    }

    return addCustomer(
      {
        name: cleanName,
        phone: cleanPhone || 'N/A',
        documentId: documentId && documentId.trim() ? documentId.trim().toUpperCase() : '',
        state: state || currentSettings.state,
        city: city && city.trim() ? city.trim() : currentSettings.city,
        ...(cleanAddress ? { address: cleanAddress } : {}),
      },
      options
    );
  };

  // Sales (POS) with BCV rate conversion (functional updaters + live salesRef + pending-sync queue)
  const createSale = (saleData: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    customerDocument?: string;
    items: SaleItem[];
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    paymentMethod: any;
    pagoMovilAccount?: PagoMovilAccountOption;
    paymentSplits?: SalePaymentSplit[];
    notes?: string;
    source?: 'POS' | 'TIENDA_ONLINE';
    paymentType?: SalePaymentType;
    creditDays?: number;
    creditDueDate?: string;
    creditPaidAmount?: number;
    creditPaidAmountBs?: number;
    creditInitialPaymentCurrency?: PaymentCurrencyMode;
    creditStatus?: 'PENDIENTE' | 'PAGADO';
    mercadolibreCommissionUSD?: number;
    mercadolibreCommissionRate?: number;
    mercadolibreFeeStatus?: 'PENDIENTE' | 'PAGADO';
    mercadolibreDeliveryType?: MercadoLibreDeliveryType;
    mercadolibreShippingCourier?: MercadoLibreShippingCourier;
    mercadolibreTrackingNumber?: string;
    mercadolibreDeliveryStatus?: MercadoLibreDeliveryStatus;
    hasShipping?: boolean;
    shippingCostUSD?: number;
    shippingCostBs?: number;
    shippingCurrencyMode?: PaymentCurrencyMode;
    shippingState?: string;
    shippingAgency?: string;
    shippingNotes?: string;
    skipInventoryDeduction?: boolean;
    coverFabricationLabor?: SeatCoverFabricationLabor;
    bcvRate?: number;
    createdAt?: string;
  }): Sale => {
    const prevCustomerIds = new Set(customersRef.current.map((c) => c.id));
    const customer = ensureCustomer(
      saleData.customerName,
      saleData.customerPhone,
      saleData.customerDocument,
      undefined,
      undefined,
      saleData.customerId,
      undefined,
      { deferFirestoreSync: true }
    );
    const createdCustomerForBundle = prevCustomerIds.has(customer.id) ? null : customer;

    // Auto-deduct inventory (including per-variant stock) & sync updated product stocks to Firestore
    if (!saleData.skipInventoryDeduction) {
      setProducts((prevProducts) => {
        const touched: Product[] = [];
        const prevProdIdSet = new Set(prevProducts.map((p) => p.id));
        const next = prevProducts.map((prod) => {
          if (!productTracksInventory(prod)) return prod;
          const matchingItems = saleData.items.filter((item) => {
            if (item.isService) return false;
            if (item.productId && prevProdIdSet.has(item.productId)) {
              return item.productId === prod.id;
            }
            return (
              typeof item.sku === 'string' &&
              item.sku.trim().length > 0 &&
              typeof prod.sku === 'string' &&
              prod.sku.trim().length > 0 &&
              item.sku.trim().toLowerCase() === prod.sku.trim().toLowerCase()
            );
          });
          if (matchingItems.length > 0) {
            const changes = matchingItems.map((it) => ({
              variantId: it.variantId,
              delta: -(Number(it.quantity) || 0),
            }));
            const { updatedProduct, changed } = applyVariantItemsStockDelta(prod, changes);
            if (changed) {
              touched.push(updatedProduct);
              return updatedProduct;
            }
          }
          return prod;
        });
        productsRef.current = next;
        queueMicrotask(() => {
          touched.forEach((p) => syncProductToFirestore(p).catch(() => {}));
        });
        return next;
      });
    }

    const year = new Date().getFullYear();
    const maxExistingSeq = salesRef.current.reduce((maxSeq, s) => {
      const seq = extractInvoiceSeq(s.invoiceNumber);
      return seq > maxSeq ? seq : maxSeq;
    }, Math.max(100, latestInvoiceSeqRef.current));
    const nextInvoiceSeq = maxExistingSeq + 1;
    bumpLatestInvoiceSeq(nextInvoiceSeq);
    const invoiceNum = `FACT-${year}-${String(nextInvoiceSeq).padStart(4, '0')}`;
    const explicitRate = Number(saleData.bcvRate);
    const rate =
      Number.isFinite(explicitRate) && explicitRate > 0
        ? Math.round(explicitRate * 100) / 100
        : settingsRef.current.bcvRate;
    const resolvedCreatedAt = (() => {
      if (typeof saleData.createdAt === 'string' && saleData.createdAt.trim()) {
        const parsed = new Date(saleData.createdAt);
        if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
      }
      return new Date().toISOString();
    })();
    const resolvedSaleDateYmd = getVenezuelaDateYMD(new Date(resolvedCreatedAt));

    const saleId = `sale-${Date.now()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;
    const resolvedPaymentType: SalePaymentType = saleData.paymentType || 'CONTADO';
    const rawSplits = Array.isArray(saleData.paymentSplits)
      ? saleData.paymentSplits.filter((sp) => (Number(sp.amountUSD) || 0) > 0)
      : [];
    const isMixto = resolvedPaymentType === 'MIXTO' && rawSplits.length > 0;

    let resolvedPaymentMethod: PaymentMethod = saleData.paymentMethod;
    let resolvedPagoMovilAccount: PagoMovilAccountOption | undefined =
      saleData.paymentMethod === 'Pago Móvil'
        ? saleData.pagoMovilAccount || 'BANESCO_PERSONAL'
        : undefined;

    // Monto efectivamente recibido en el momento de la venta
    const collectedUSD =
      resolvedPaymentType === 'CREDITO' || resolvedPaymentType === 'APARTADO'
        ? Math.max(0, Number(saleData.creditPaidAmount || 0))
        : Math.max(0, Number(saleData.total || 0));

    let linkedTreasuryAccountId: string | undefined;
    let linkedTreasuryAccountName: string | undefined;
    let linkedTreasuryMovementId: string | undefined;
    let resolvedPaymentSplits: SalePaymentSplit[] | undefined;
    const touchedAccountsById = new Map<string, TreasuryAccount>();
    const createdMovements: TreasuryMovement[] = [];

    if (isMixto) {
      const recordedSplits: SalePaymentSplit[] = [];
      let cashPartUSD = 0;
      let creditPartUSD = 0;

      for (let i = 0; i < rawSplits.length; i += 1) {
        const leg = rawSplits[i];
        const legUSD = Math.round((Number(leg.amountUSD) || 0) * 100) / 100;
        const explicitLegBs = Number(leg.amountBs);
        const legBs =
          !Number.isNaN(explicitLegBs) && explicitLegBs > 0
            ? Math.round(explicitLegBs * 100) / 100
            : Math.round(legUSD * rate * 100) / 100;
        const splitType = leg.splitType === 'CREDITO' ? 'CREDITO' : 'CONTADO';

        if (splitType === 'CREDITO') {
          creditPartUSD = Math.round((creditPartUSD + legUSD) * 100) / 100;
          recordedSplits.push({
            id: leg.id || `split-${Date.now()}-${i}`,
            splitType: 'CREDITO',
            paymentMethod: leg.paymentMethod,
            amountUSD: legUSD,
            amountBs: legBs,
            pagoMovilAccount: undefined,
            treasuryAccountId: undefined,
            treasuryAccountName: 'Cuenta por Cobrar (Crédito)',
            treasuryMovementId: undefined,
            reference: leg.reference?.trim() || undefined,
          });
        } else {
          cashPartUSD = Math.round((cashPartUSD + legUSD) * 100) / 100;
          const legPmAccount: PagoMovilAccountOption | undefined =
            leg.paymentMethod === 'Pago Móvil'
              ? leg.pagoMovilAccount || 'BANESCO_PERSONAL'
              : undefined;
          let treasuryIncome: { account: TreasuryAccount; movement: TreasuryMovement } | null = null;
          try {
            treasuryIncome = recordAutomaticSaleIncomeInTreasury({
              saleId,
              invoiceNumber: invoiceNum,
              customerName: customer.name || saleData.customerName,
              amountUSD: legUSD,
              amountBs: legBs,
              bcvRate: rate,
              paymentMethod: leg.paymentMethod,
              pagoMovilAccount: legPmAccount,
              explicitAccountId: leg.treasuryAccountId,
              category: 'Ventas POS (Pago Mixto)',
              reference: leg.reference?.trim() || invoiceNum,
              date: resolvedSaleDateYmd,
              saleCreatedAt: resolvedCreatedAt,
              notes: saleData.notes
                ? `${saleData.notes} · Pago Mixto (${i + 1}/${rawSplits.length})`
                : `Pago Mixto (${i + 1}/${rawSplits.length})`,
              deferFirestoreSync: true,
            });
            if (treasuryIncome) {
              if (!isPendingTreasurySettlement(treasuryIncome.movement)) {
                touchedAccountsById.set(treasuryIncome.account.id, treasuryIncome.account);
              }
              createdMovements.push(treasuryIncome.movement);
            }
          } catch (treasuryErr) {
            console.warn(`Error registrando ingreso en tesorería (${invoiceNum}):`, treasuryErr);
          }
          recordedSplits.push({
            id: leg.id || `split-${Date.now()}-${i}`,
            splitType: 'CONTADO',
            paymentMethod: leg.paymentMethod,
            amountUSD: legUSD,
            amountBs: legBs,
            pagoMovilAccount: legPmAccount,
            treasuryAccountId: treasuryIncome?.account.id || leg.treasuryAccountId,
            treasuryAccountName: treasuryIncome?.account.name || leg.treasuryAccountName,
            treasuryMovementId: treasuryIncome?.movement.id,
            reference: leg.reference?.trim() || undefined,
          });
        }
      }

      resolvedPaymentSplits = recordedSplits;
      const cashLegs = recordedSplits.filter((sp) => sp.splitType !== 'CREDITO');
      const primaryLeg = (cashLegs.length > 0 ? cashLegs : recordedSplits).reduce(
        (best, cur) => (cur.amountUSD > best.amountUSD ? cur : best),
        (cashLegs.length > 0 ? cashLegs : recordedSplits)[0]
      );
      if (primaryLeg) {
        resolvedPaymentMethod = primaryLeg.paymentMethod;
        resolvedPagoMovilAccount =
          primaryLeg.splitType !== 'CREDITO' && primaryLeg.paymentMethod === 'Pago Móvil'
            ? primaryLeg.pagoMovilAccount
            : undefined;
        linkedTreasuryAccountId = primaryLeg.treasuryAccountId;
        linkedTreasuryMovementId = primaryLeg.treasuryMovementId;
      }
      const uniqueAccNames = Array.from(
        new Set(recordedSplits.map((sp) => sp.treasuryAccountName).filter(Boolean) as string[])
      );
      linkedTreasuryAccountName = uniqueAccNames.join(' + ') || primaryLeg?.treasuryAccountName;

      // Si alguna parte es a crédito, vincular automáticamente a Cuentas por Cobrar
      if (creditPartUSD > 0.01) {
        saleData = {
          ...saleData,
          creditDays: saleData.creditDays || 7,
          creditDueDate: saleData.creditDueDate,
          creditPaidAmount: cashPartUSD,
          creditStatus: 'PENDIENTE',
        };
      }
    } else if (collectedUSD > 0) {
      const explicitCollectedBs = Number(saleData.creditPaidAmountBs);
      const collectedBs =
        (resolvedPaymentType === 'CREDITO' || resolvedPaymentType === 'APARTADO') &&
        !Number.isNaN(explicitCollectedBs) &&
        explicitCollectedBs > 0
          ? Math.round(explicitCollectedBs * 100) / 100
          : Math.round(collectedUSD * rate * 100) / 100;
      try {
        const treasuryIncome = recordAutomaticSaleIncomeInTreasury({
          saleId,
          invoiceNumber: invoiceNum,
          customerName: customer.name || saleData.customerName,
          amountUSD: collectedUSD,
          amountBs: collectedBs,
          bcvRate: rate,
          paymentMethod: saleData.paymentMethod,
          pagoMovilAccount: resolvedPagoMovilAccount,
          category:
            resolvedPaymentType === 'CREDITO' || resolvedPaymentType === 'APARTADO'
              ? 'Abono Inicial Venta'
              : resolvedPaymentType === 'MERCADOLIBRE'
                ? 'Venta MercadoLibre'
                : 'Ventas POS',
          date: resolvedSaleDateYmd,
          saleCreatedAt: resolvedCreatedAt,
          notes: saleData.notes,
          deferFirestoreSync: true,
        });
        if (treasuryIncome) {
          linkedTreasuryAccountId = treasuryIncome.account.id;
          linkedTreasuryAccountName = treasuryIncome.account.name;
          linkedTreasuryMovementId = treasuryIncome.movement.id;
          if (!isPendingTreasurySettlement(treasuryIncome.movement)) {
            touchedAccountsById.set(treasuryIncome.account.id, treasuryIncome.account);
          }
          createdMovements.push(treasuryIncome.movement);
        }
      } catch (treasuryErr) {
        console.warn(`Error registrando ingreso en tesorería (${invoiceNum}):`, treasuryErr);
      }
    }

    const mixtoHasCredit =
      isMixto &&
      Array.isArray(resolvedPaymentSplits) &&
      resolvedPaymentSplits.some((sp) => sp.splitType === 'CREDITO' && sp.amountUSD > 0);

    const isDeferredSingle = resolvedPaymentType === 'CREDITO' || resolvedPaymentType === 'APARTADO';
    const resolvedInitialPaidBs =
      isDeferredSingle && collectedUSD > 0
        ? !Number.isNaN(Number(saleData.creditPaidAmountBs)) && Number(saleData.creditPaidAmountBs) > 0
          ? Math.round(Number(saleData.creditPaidAmountBs) * 100) / 100
          : Math.round(collectedUSD * rate * 100) / 100
        : undefined;
    const resolvedInitialCurrency: PaymentCurrencyMode | undefined =
      isDeferredSingle && collectedUSD > 0
        ? saleData.creditInitialPaymentCurrency ||
          (resolvedPaymentMethod === 'Pago Móvil' ||
          resolvedPaymentMethod === 'Efectivo Bs' ||
          resolvedPaymentMethod === 'Punto de Venta (Bs)' ||
          resolvedPaymentMethod === 'Transferencia Bancaria Bs'
            ? 'BS'
            : 'USD')
        : undefined;

    const newSale: Sale = {
      ...saleData,
      id: saleId,
      invoiceNumber: invoiceNum,
      customerId: customer.id,
      customerName: customer.name || saleData.customerName,
      customerPhone:
        saleData.customerPhone && saleData.customerPhone !== 'N/A'
          ? saleData.customerPhone
          : customer.phone || 'N/A',
      customerDocument:
        (saleData.customerDocument && saleData.customerDocument.trim()) ||
        customer.documentId ||
        undefined,
      bcvRate: rate,
      subtotalBs: saleData.subtotal * rate,
      totalBs:
        saleData.shippingCurrencyMode === 'BS' &&
        (saleData.shippingCostBs || 0) > 0 &&
        (saleData.shippingCostUSD || 0) > 0
          ? Math.round(
              ((saleData.total - (saleData.shippingCostUSD || 0)) * rate +
                (saleData.shippingCostBs || 0)) *
                100
            ) / 100
          : saleData.total * rate,
      paymentMethod: resolvedPaymentMethod,
      pagoMovilAccount: resolvedPagoMovilAccount,
      treasuryAccountId: linkedTreasuryAccountId,
      treasuryAccountName: linkedTreasuryAccountName,
      treasuryMovementId: linkedTreasuryMovementId,
      paymentSplits: resolvedPaymentSplits,
      createdAt: resolvedCreatedAt,
      source: saleData.source || 'POS',
      paymentType: resolvedPaymentType,
      creditDays:
        resolvedPaymentType === 'CREDITO' || resolvedPaymentType === 'APARTADO' || mixtoHasCredit
          ? saleData.creditDays
          : undefined,
      creditDueDate:
        resolvedPaymentType === 'CREDITO' || resolvedPaymentType === 'APARTADO' || mixtoHasCredit
          ? saleData.creditDueDate
          : undefined,
      creditPaidAmount:
        resolvedPaymentType === 'CREDITO' || resolvedPaymentType === 'APARTADO' || mixtoHasCredit
          ? (saleData.creditPaidAmount ?? 0)
          : saleData.creditPaidAmount,
      creditPaidAmountBs: resolvedInitialPaidBs,
      creditInitialPaymentCurrency: resolvedInitialCurrency,
      creditStatus:
        resolvedPaymentType === 'CREDITO' || resolvedPaymentType === 'APARTADO' || mixtoHasCredit
          ? (saleData.creditStatus || 'PENDIENTE')
          : undefined,
      creditPayments: [],
      mercadolibreCommissionUSD: resolvedPaymentType === 'MERCADOLIBRE' ? (saleData.mercadolibreCommissionUSD || 0) : undefined,
      mercadolibreCommissionRate: resolvedPaymentType === 'MERCADOLIBRE' ? saleData.mercadolibreCommissionRate : undefined,
      mercadolibreFeeStatus: resolvedPaymentType === 'MERCADOLIBRE' ? (saleData.mercadolibreFeeStatus || 'PENDIENTE') : undefined,
      mercadolibreDeliveryType:
        resolvedPaymentType === 'MERCADOLIBRE' ? saleData.mercadolibreDeliveryType : undefined,
      mercadolibreShippingCourier:
        resolvedPaymentType === 'MERCADOLIBRE' && saleData.mercadolibreDeliveryType === 'ENVIO'
          ? saleData.mercadolibreShippingCourier
          : undefined,
      mercadolibreTrackingNumber:
        resolvedPaymentType === 'MERCADOLIBRE' &&
        saleData.mercadolibreDeliveryType === 'ENVIO' &&
        saleData.mercadolibreTrackingNumber?.trim()
          ? saleData.mercadolibreTrackingNumber.trim()
          : undefined,
      mercadolibreDeliveryStatus:
        resolvedPaymentType === 'MERCADOLIBRE'
          ? saleData.mercadolibreDeliveryStatus || 'EN_ESPERA_AGENCIA'
          : undefined,
      mercadolibreDeliveryStatusUpdatedAt:
        resolvedPaymentType === 'MERCADOLIBRE' ? new Date().toISOString() : undefined,
      mercadolibreDeliveredAt:
        resolvedPaymentType === 'MERCADOLIBRE' &&
        (saleData.mercadolibreDeliveryStatus === 'ENTREGADO_AGENCIA' ||
          saleData.mercadolibreDeliveryStatus === 'ENTREGADO_CLIENTE')
          ? new Date().toISOString()
          : undefined,
      soldByUserId: (saleData as any).soldByUserId || currentUser?.id,
      soldByUserName: (saleData as any).soldByUserName || currentUser?.name,
      soldByUserRole: (saleData as any).soldByUserRole || currentUser?.role,
    };

    const optimisticList = [newSale, ...salesRef.current];
    salesRef.current = optimisticList;

    setSales((prev) => {
      const next = prev.some((s) => s.id === newSale.id) ? prev : [newSale, ...prev];
      salesRef.current = next;
      return next;
    });

    // Persist atomically into IndexedDB without needing or overwriting full history
    if (salesHistoryLoadedRef.current) {
      idbSet(IDB_CACHE_KEYS.SALES, optimisticList).catch(() => {});
    } else {
      idbAppendSale(newSale).catch(() => {});
    }

    syncSaleBundleWithRetry({
      sale: newSale,
      customer: createdCustomerForBundle,
      treasuryAccounts: Array.from(touchedAccountsById.values()),
      treasuryMovements: createdMovements,
    }).catch(() => {});

    if (newSale.coverFabricationLabor && !newSale.serviceOrderId) {
      queueMicrotask(() => {
        syncCoverFabricationLaborCommissionsForSale(newSale);
      });
    }

    return newSale;
  };

  const updateSale = (
    saleId: string,
    updates: Partial<Sale> & {
      reassignCustomer?: boolean;
      syncTreasuryPayment?: boolean;
      syncInventoryOnItemsChange?: boolean;
    }
  ): Sale | null => {
    const existing = salesRef.current.find((s) => s.id === saleId);
    if (!existing) return null;

    const {
      reassignCustomer,
      syncTreasuryPayment,
      syncInventoryOnItemsChange,
      ...saleUpdates
    } = updates;
    const isVoidedExisting = Boolean(existing.isVoided || existing.creditStatus === 'ANULADO');
    const nextName =
      saleUpdates.customerName !== undefined ? saleUpdates.customerName.trim() : existing.customerName;
    const nextPhone =
      saleUpdates.customerPhone !== undefined ? saleUpdates.customerPhone.trim() : existing.customerPhone;
    const nextDoc =
      saleUpdates.customerDocument !== undefined
        ? saleUpdates.customerDocument.trim()
        : existing.customerDocument;

    const identityChanged =
      reassignCustomer ||
      (saleUpdates.customerName !== undefined &&
        normalizeNameKey(saleUpdates.customerName) !== normalizeNameKey(existing.customerName)) ||
      (saleUpdates.customerPhone !== undefined &&
        normalizePhoneKey(saleUpdates.customerPhone) !== normalizePhoneKey(existing.customerPhone)) ||
      (saleUpdates.customerDocument !== undefined &&
        normalizeDocumentKey(saleUpdates.customerDocument) !== normalizeDocumentKey(existing.customerDocument));

    let resolvedCustomerId = saleUpdates.customerId || existing.customerId;
    let resolvedCustomerPhone = nextPhone || 'N/A';
    let resolvedCustomerDoc = nextDoc;

    if (identityChanged && !saleUpdates.customerId) {
      const cust = ensureCustomer(nextName, nextPhone || 'N/A', nextDoc);
      resolvedCustomerId = cust.id;
      if (!nextPhone && cust.phone) resolvedCustomerPhone = cust.phone;
      if (!nextDoc && cust.documentId) resolvedCustomerDoc = cust.documentId;
    }

    // Normalizar ítems y sincronizar inventario (reponer lo quitado / descontar lo agregado)
    const itemsWereProvided = Array.isArray(saleUpdates.items);
    const normalizedItems: SaleItem[] = itemsWereProvided
      ? (saleUpdates.items as SaleItem[]).map((it) => {
          const qty = Math.max(1, Math.round(Number(it.quantity) || 1));
          const unitPrice = Math.max(0, Math.round((Number(it.unitPrice) || 0) * 100) / 100);
          return {
            ...it,
            quantity: qty,
            unitPrice,
            total: Math.round(qty * unitPrice * 100) / 100,
          };
        })
      : existing.items;

    if (itemsWereProvided && !isVoidedExisting && syncInventoryOnItemsChange !== false) {
      const resolveProductIdForSaleItem = (item: SaleItem, catalog: Product[]): string | null => {
        if (item.isService) return null;
        if (item.productId) {
          const byId = catalog.find((p) => p.id === item.productId);
          if (byId) return byId.id;
        }
        const normSku = (item.sku || '').trim().toLowerCase();
        if (normSku) {
          const bySku = catalog.find((p) => (p.sku || '').trim().toLowerCase() === normSku);
          if (bySku) return bySku.id;
        }
        return null;
      };

      const oldQtyByKey = new Map<string, { pid: string; variantId?: string; qty: number }>();
      const newQtyByKey = new Map<string, { pid: string; variantId?: string; qty: number }>();
      const currentCatalog = productsRef.current;

      (existing.items || []).forEach((it) => {
        const pid = resolveProductIdForSaleItem(it, currentCatalog);
        if (!pid) return;
        const lineKey = getCartLineKey(pid, it.variantId);
        const prevEntry = oldQtyByKey.get(lineKey);
        oldQtyByKey.set(lineKey, {
          pid,
          variantId: it.variantId,
          qty: (prevEntry?.qty || 0) + Math.max(0, Number(it.quantity) || 0),
        });
      });

      normalizedItems.forEach((it) => {
        const pid = resolveProductIdForSaleItem(it, currentCatalog);
        if (!pid) return;
        const lineKey = getCartLineKey(pid, it.variantId);
        const prevEntry = newQtyByKey.get(lineKey);
        newQtyByKey.set(lineKey, {
          pid,
          variantId: it.variantId,
          qty: (prevEntry?.qty || 0) + Math.max(0, Number(it.quantity) || 0),
        });
      });

      const affectedKeys = new Set<string>([
        ...Array.from(oldQtyByKey.keys()),
        ...Array.from(newQtyByKey.keys()),
      ]);

      const changesByProdId = new Map<string, Array<{ variantId?: string; delta: number }>>();
      affectedKeys.forEach((lineKey) => {
        const oldEntry = oldQtyByKey.get(lineKey);
        const newEntry = newQtyByKey.get(lineKey);
        const pid = oldEntry?.pid || newEntry?.pid;
        if (!pid) return;
        const variantId = oldEntry?.variantId || newEntry?.variantId;
        const stockDelta = (oldEntry?.qty || 0) - (newEntry?.qty || 0);
        if (stockDelta !== 0) {
          const list = changesByProdId.get(pid) || [];
          list.push({ variantId, delta: stockDelta });
          changesByProdId.set(pid, list);
        }
      });

      if (changesByProdId.size > 0) {
        setProducts((prev) => {
          const touched: Product[] = [];
          const next = prev.map((prod) => {
            if (!productTracksInventory(prod)) return prod;
            const changes = changesByProdId.get(prod.id);
            if (!changes || changes.length === 0) return prod;
            const { updatedProduct, changed } = applyVariantItemsStockDelta(prod, changes);
            if (!changed) return prod;
            touched.push(updatedProduct);
            return updatedProduct;
          });
          productsRef.current = next;
          queueMicrotask(() => {
            touched.forEach((p) =>
              syncProductToFirestore(p).catch((err) =>
                console.warn('Firestore sync error al editar venta:', err)
              )
            );
          });
          return next;
        });
      }
    }

    const nextRate = saleUpdates.bcvRate ?? existing.bcvRate ?? settingsRef.current.bcvRate;
    const nextCreatedAt =
      typeof saleUpdates.createdAt === 'string' &&
      saleUpdates.createdAt.trim() &&
      !Number.isNaN(new Date(saleUpdates.createdAt).getTime())
        ? new Date(saleUpdates.createdAt).toISOString()
        : existing.createdAt;
    const nextCreatedAtYmd = nextCreatedAt ? getVenezuelaDateYMD(new Date(nextCreatedAt)) : undefined;
    const rateChanged = Math.abs(nextRate - (existing.bcvRate || 0)) > 0.001;
    const createdAtChanged = Boolean(
      saleUpdates.createdAt && nextCreatedAt && nextCreatedAt !== existing.createdAt
    );
    const nextDiscount =
      saleUpdates.discount !== undefined
        ? Math.max(0, Math.round((Number(saleUpdates.discount) || 0) * 100) / 100)
        : existing.discount || 0;
    const nextShippingUSD =
      saleUpdates.shippingCostUSD !== undefined
        ? Math.max(0, Math.round((Number(saleUpdates.shippingCostUSD) || 0) * 100) / 100)
        : existing.shippingCostUSD || 0;
    const nextTax =
      saleUpdates.tax !== undefined
        ? Math.max(0, Math.round((Number(saleUpdates.tax) || 0) * 100) / 100)
        : existing.tax || 0;

    const computedItemsSubtotal = Math.round(
      normalizedItems.reduce((sum, it) => sum + (Number(it.total) || 0), 0) * 100
    ) / 100;
    const nextSubtotal =
      saleUpdates.subtotal !== undefined
        ? Math.round((Number(saleUpdates.subtotal) || 0) * 100) / 100
        : itemsWereProvided
          ? computedItemsSubtotal
          : existing.subtotal;
    const nextTotal =
      saleUpdates.total !== undefined
        ? Math.max(0, Math.round((Number(saleUpdates.total) || 0) * 100) / 100)
        : itemsWereProvided || saleUpdates.discount !== undefined || saleUpdates.shippingCostUSD !== undefined
          ? Math.max(0, Math.round((nextSubtotal - nextDiscount + nextShippingUSD + nextTax) * 100) / 100)
          : existing.total;

    const totalChanged = Math.abs(nextTotal - existing.total) > 0.005;

    // Resolve payment type, payment method, payment splits, Pago Móvil destination & Treasury reconciliation
    const nextPaymentType: SalePaymentType = (saleUpdates.paymentType ?? existing.paymentType ?? 'CONTADO') as SalePaymentType;
    let nextPaymentMethod = (saleUpdates.paymentMethod ?? existing.paymentMethod) as PaymentMethod;
    const explicitAccountId = saleUpdates.treasuryAccountId;
    const explicitAccount = explicitAccountId
      ? treasuryAccountsRef.current.find((a) => a.id === explicitAccountId)
      : undefined;

    let nextPagoMovilAccount: PagoMovilAccountOption | undefined =
      nextPaymentMethod === 'Pago Móvil'
        ? saleUpdates.pagoMovilAccount ?? existing.pagoMovilAccount ?? 'BANESCO_PERSONAL'
        : undefined;

    if (nextPaymentMethod === 'Pago Móvil' && explicitAccount) {
      if (explicitAccount.id === 'acc-provincial' || /provincial/i.test(explicitAccount.name)) {
        nextPagoMovilAccount = 'PROVINCIAL';
      } else if (
        explicitAccount.id === 'acc-banesco-smcc' ||
        /banesco\s*smcc|smcc\s*banesco|\bsmcc\b|4333/i.test(
          `${explicitAccount.name || ''} ${explicitAccount.accountNumber || ''}`
        )
      ) {
        nextPagoMovilAccount = 'BANESCO_SMCC';
      } else if (
        explicitAccount.id === 'acc-banesco-personal' ||
        /banesco\s*personal/i.test(explicitAccount.name)
      ) {
        nextPagoMovilAccount = 'BANESCO_PERSONAL';
      }
    }

    const incomingSplitsRaw =
      saleUpdates.paymentSplits !== undefined ? saleUpdates.paymentSplits : existing.paymentSplits;
    const validIncomingSplits = Array.isArray(incomingSplitsRaw)
      ? incomingSplitsRaw.filter((sp) => (Number(sp.amountUSD) || 0) > 0 || (Number(sp.amountBs) || 0) > 0)
      : [];
    const isNextMixto = nextPaymentType === 'MIXTO' && validIncomingSplits.length > 0;
    const wasMixto =
      existing.paymentType === 'MIXTO' ||
      (Array.isArray(existing.paymentSplits) && existing.paymentSplits.length > 0);

    const existingTotalBs =
      Math.round((Number(existing.totalBs) || existing.total * nextRate) * 100) / 100;
    const hasExplicitTotalBs =
      saleUpdates.totalBs !== undefined &&
      !Number.isNaN(Number(saleUpdates.totalBs)) &&
      Number(saleUpdates.totalBs) > 0;

    let nextTotalBs: number;
    if (hasExplicitTotalBs) {
      nextTotalBs = Math.round(Number(saleUpdates.totalBs) * 100) / 100;
    } else if (isNextMixto && validIncomingSplits.length > 0) {
      nextTotalBs =
        Math.round(
          validIncomingSplits.reduce((sum, sp) => {
            const spBs = Number(sp.amountBs);
            return sum + (!Number.isNaN(spBs) && spBs > 0 ? spBs : (Number(sp.amountUSD) || 0) * nextRate);
          }, 0) * 100
        ) / 100;
    } else if (totalChanged || saleUpdates.bcvRate !== undefined) {
      nextTotalBs = Math.round(nextTotal * nextRate * 100) / 100;
    } else {
      nextTotalBs = existingTotalBs;
    }

    const totalBsChanged = Math.abs(nextTotalBs - existingTotalBs) > 0.005;

    const isNextDeferred = nextPaymentType === 'CREDITO' || nextPaymentType === 'APARTADO';
    const wasDeferred = existing.paymentType === 'CREDITO' || existing.paymentType === 'APARTADO';
    const paymentTypeChanged =
      saleUpdates.paymentType !== undefined && saleUpdates.paymentType !== existing.paymentType;
    const creditPaidExplicitlyProvided = saleUpdates.creditPaidAmount !== undefined;
    const paymentChanged =
      Boolean(syncTreasuryPayment) ||
      rateChanged ||
      createdAtChanged ||
      ((totalChanged || totalBsChanged) && !isNextDeferred) ||
      paymentTypeChanged ||
      (isNextDeferred && creditPaidExplicitlyProvided) ||
      saleUpdates.paymentSplits !== undefined ||
      (saleUpdates.paymentMethod !== undefined && saleUpdates.paymentMethod !== existing.paymentMethod) ||
      (saleUpdates.pagoMovilAccount !== undefined &&
        saleUpdates.pagoMovilAccount !== existing.pagoMovilAccount) ||
      (saleUpdates.treasuryAccountId !== undefined &&
        saleUpdates.treasuryAccountId !== (existing.treasuryAccountId || ''));

    let nextTreasuryAccountId = existing.treasuryAccountId;
    let nextTreasuryAccountName = existing.treasuryAccountName;
    let nextTreasuryMovementId = existing.treasuryMovementId;
    let nextPaymentSplits: SalePaymentSplit[] | undefined = isNextMixto
      ? existing.paymentSplits
      : undefined;
    let nextCreditPaidAmount = saleUpdates.creditPaidAmount ?? existing.creditPaidAmount;
    let nextCreditStatus = saleUpdates.creditStatus ?? existing.creditStatus;
    let nextCreditDays = saleUpdates.creditDays ?? existing.creditDays;
    let nextCreditDueDate = saleUpdates.creditDueDate ?? existing.creditDueDate;

    // Recalcular estado de crédito/apartado si cambió el total o la condición de pago
    if (!isVoidedExisting && isNextDeferred) {
      const paidNow = Math.max(0, Number(nextCreditPaidAmount ?? (wasDeferred ? existing.creditPaidAmount : 0) ?? 0));
      nextCreditPaidAmount = Math.min(nextTotal, Math.round(paidNow * 100) / 100);
      nextCreditStatus =
        nextCreditPaidAmount >= nextTotal - 0.01 && nextTotal > 0 ? 'PAGADO' : 'PENDIENTE';
      nextCreditDays = nextCreditDays || 7;
      if (!nextCreditDueDate) {
        const base = existing.createdAt ? new Date(existing.createdAt) : new Date();
        const localBase = Number.isNaN(base.getTime())
          ? new Date()
          : new Date(base.getFullYear(), base.getMonth(), base.getDate());
        localBase.setDate(localBase.getDate() + nextCreditDays);
        nextCreditDueDate = `${localBase.getFullYear()}-${String(localBase.getMonth() + 1).padStart(2, '0')}-${String(localBase.getDate()).padStart(2, '0')}`;
      }
    }

    if (paymentChanged) {
      const isVoidedSale = Boolean(existing.isVoided || existing.creditStatus === 'ANULADO');
      const existingSplitMovIds = new Set(
        (existing.paymentSplits || [])
          .map((sp) => sp.treasuryMovementId)
          .filter(Boolean) as string[]
      );
      const linkedSaleMovements = treasuryMovementsRef.current.filter(
        (m) =>
          (m.saleId === saleId &&
            m.type === 'INGRESO' &&
            m.category !== 'Cobro Cuentas por Cobrar') ||
          (existing.treasuryMovementId && m.id === existing.treasuryMovementId) ||
          existingSplitMovIds.has(m.id)
      );

      if (isNextMixto) {
        const subsequentPaymentsSum = (existing.creditPayments || []).reduce(
          (sum, p) => sum + (Number(p.amountUSD) || 0),
          0
        );
        let cashPartUSD = 0;
        let creditPartUSD = 0;

        if (!isVoidedSale) {
          // Revert all previous initial-sale Treasury movements before recording new split legs
          linkedSaleMovements.forEach((m) => deleteTreasuryMovement(m.id, true));

          const recordedSplits: SalePaymentSplit[] = [];
          const movDate = nextCreatedAtYmd;
          for (let i = 0; i < validIncomingSplits.length; i += 1) {
            const leg = validIncomingSplits[i];
            const legUSD = Math.round((Number(leg.amountUSD) || 0) * 100) / 100;
            const explicitLegBs = Number(leg.amountBs);
            const legBs =
              !Number.isNaN(explicitLegBs) && explicitLegBs > 0
                ? Math.round(explicitLegBs * 100) / 100
                : Math.round(legUSD * nextRate * 100) / 100;
            const splitType = leg.splitType === 'CREDITO' ? 'CREDITO' : 'CONTADO';

            if (splitType === 'CREDITO') {
              creditPartUSD = Math.round((creditPartUSD + legUSD) * 100) / 100;
              recordedSplits.push({
                id: leg.id || `split-${Date.now()}-${i}`,
                splitType: 'CREDITO',
                paymentMethod: leg.paymentMethod,
                amountUSD: legUSD,
                amountBs: legBs,
                pagoMovilAccount: undefined,
                treasuryAccountId: undefined,
                treasuryAccountName: 'Cuenta por Cobrar (Crédito)',
                treasuryMovementId: undefined,
                reference: leg.reference?.trim() || undefined,
              });
            } else {
              cashPartUSD = Math.round((cashPartUSD + legUSD) * 100) / 100;
              const legExplicitAcc = leg.treasuryAccountId
                ? treasuryAccountsRef.current.find((a) => a.id === leg.treasuryAccountId)
                : undefined;
              let legPmAccount: PagoMovilAccountOption | undefined =
                leg.paymentMethod === 'Pago Móvil'
                  ? leg.pagoMovilAccount || 'BANESCO_PERSONAL'
                  : undefined;
              if (leg.paymentMethod === 'Pago Móvil' && legExplicitAcc) {
                if (legExplicitAcc.id === 'acc-provincial' || /provincial/i.test(legExplicitAcc.name)) {
                  legPmAccount = 'PROVINCIAL';
                } else if (
                  legExplicitAcc.id === 'acc-banesco-smcc' ||
                  /banesco\s*smcc|smcc\s*banesco|\bsmcc\b|4333/i.test(
                    `${legExplicitAcc.name || ''} ${legExplicitAcc.accountNumber || ''}`
                  )
                ) {
                  legPmAccount = 'BANESCO_SMCC';
                } else if (
                  legExplicitAcc.id === 'acc-banesco-personal' ||
                  /banesco\s*personal/i.test(legExplicitAcc.name)
                ) {
                  legPmAccount = 'BANESCO_PERSONAL';
                }
              }
              const incomeRes = recordAutomaticSaleIncomeInTreasury({
                saleId,
                invoiceNumber: existing.invoiceNumber,
                customerName: nextName || existing.customerName,
                amountUSD: legUSD,
                amountBs: legBs,
                bcvRate: nextRate,
                paymentMethod: leg.paymentMethod,
                pagoMovilAccount: legPmAccount,
                explicitAccountId: legExplicitAcc?.id,
                date: movDate,
                saleCreatedAt: nextCreatedAt,
                category: 'Ventas POS (Pago Mixto)',
                reference: leg.reference?.trim() || existing.invoiceNumber,
                notes:
                  (saleUpdates.notes !== undefined ? saleUpdates.notes.trim() : existing.notes) ||
                  `Pago Mixto (${i + 1}/${validIncomingSplits.length})`,
              });
              recordedSplits.push({
                id: leg.id || `split-${Date.now()}-${i}`,
                splitType: 'CONTADO',
                paymentMethod: leg.paymentMethod,
                amountUSD: legUSD,
                amountBs: legBs,
                pagoMovilAccount: legPmAccount,
                treasuryAccountId: incomeRes?.account.id || leg.treasuryAccountId,
                treasuryAccountName: incomeRes?.account.name || leg.treasuryAccountName,
                treasuryMovementId: incomeRes?.movement.id,
                reference: leg.reference?.trim() || undefined,
              });
            }
          }

          nextPaymentSplits = recordedSplits;
          const cashLegs = recordedSplits.filter((sp) => sp.splitType !== 'CREDITO');
          const primaryLeg = (cashLegs.length > 0 ? cashLegs : recordedSplits).reduce(
            (best, cur) => (cur.amountUSD > best.amountUSD ? cur : best),
            (cashLegs.length > 0 ? cashLegs : recordedSplits)[0]
          );
          if (primaryLeg) {
            nextPaymentMethod = primaryLeg.paymentMethod;
            nextPagoMovilAccount =
              primaryLeg.splitType !== 'CREDITO' && primaryLeg.paymentMethod === 'Pago Móvil'
                ? primaryLeg.pagoMovilAccount
                : undefined;
            nextTreasuryAccountId = primaryLeg.treasuryAccountId;
            nextTreasuryMovementId = primaryLeg.treasuryMovementId;
          }
          const uniqueAccNames = Array.from(
            new Set(recordedSplits.map((sp) => sp.treasuryAccountName).filter(Boolean) as string[])
          );
          nextTreasuryAccountName = uniqueAccNames.join(' + ') || primaryLeg?.treasuryAccountName;

          if (creditPartUSD > 0.01) {
            const totalPaidNow = Math.min(
              nextTotal,
              Math.round((cashPartUSD + subsequentPaymentsSum) * 100) / 100
            );
            nextCreditPaidAmount = totalPaidNow;
            nextCreditStatus = totalPaidNow >= nextTotal - 0.01 ? 'PAGADO' : 'PENDIENTE';
            nextCreditDays = nextCreditDays || 7;
          } else {
            nextCreditPaidAmount = undefined;
            nextCreditStatus = undefined;
            nextCreditDays = undefined;
            nextCreditDueDate = undefined;
          }
        } else {
          // Voided sale: update split metadata without altering Treasury balances
          nextPaymentSplits = validIncomingSplits.map((leg, i) => {
            const legUSD = Math.round((Number(leg.amountUSD) || 0) * 100) / 100;
            const explicitLegBs = Number(leg.amountBs);
            const legBs =
              !Number.isNaN(explicitLegBs) && explicitLegBs > 0
                ? Math.round(explicitLegBs * 100) / 100
                : Math.round(legUSD * nextRate * 100) / 100;
            const splitType = leg.splitType === 'CREDITO' ? 'CREDITO' : 'CONTADO';
            const legAcc =
              splitType !== 'CREDITO' && leg.treasuryAccountId
                ? treasuryAccountsRef.current.find((a) => a.id === leg.treasuryAccountId)
                : undefined;
            return {
              ...leg,
              id: leg.id || `split-${Date.now()}-${i}`,
              splitType,
              amountUSD: legUSD,
              amountBs: legBs,
              treasuryAccountName:
                splitType === 'CREDITO'
                  ? 'Cuenta por Cobrar (Crédito)'
                  : legAcc?.name || leg.treasuryAccountName,
              treasuryMovementId: undefined,
            };
          });
          const primaryLeg = nextPaymentSplits[0];
          if (primaryLeg) {
            nextPaymentMethod = primaryLeg.paymentMethod;
            nextPagoMovilAccount =
              primaryLeg.splitType !== 'CREDITO' && primaryLeg.paymentMethod === 'Pago Móvil'
                ? primaryLeg.pagoMovilAccount
                : undefined;
            nextTreasuryAccountId = primaryLeg.treasuryAccountId;
          }
          nextTreasuryAccountName =
            Array.from(
              new Set(nextPaymentSplits.map((sp) => sp.treasuryAccountName).filter(Boolean) as string[])
            ).join(' + ') || undefined;
          nextTreasuryMovementId = undefined;
        }
      } else {
        // Single-payment destination
        nextPaymentSplits = undefined;
        if (nextPaymentType !== 'CREDITO' && nextPaymentType !== 'APARTADO') {
          nextCreditPaidAmount = undefined;
          nextCreditStatus = existing.isVoided ? existing.creditStatus : undefined;
          nextCreditDays = undefined;
          nextCreditDueDate = undefined;
        }
        const targetAccount =
          explicitAccount ||
          resolveOrCreateTreasuryAccountForSale(nextPaymentMethod, nextPagoMovilAccount);

        if (!isVoidedSale && (wasMixto || linkedSaleMovements.length > 1)) {
          // Transitioning from multi-movement MIXTO to single payment: revert all old movements and create one clean movement
          linkedSaleMovements.forEach((m) => deleteTreasuryMovement(m.id, true));

          const isDeferred = nextPaymentType === 'CREDITO' || nextPaymentType === 'APARTADO';
          const subsequentPaymentsSum = (existing.creditPayments || []).reduce(
            (sum, p) => sum + (Number(p.amountUSD) || 0),
            0
          );
          const initialCollectedUSD = isDeferred
            ? creditPaidExplicitlyProvided
              ? Math.max(
                  0,
                  Math.min(
                    nextTotal,
                    Math.round(((Number(saleUpdates.creditPaidAmount) || 0) - subsequentPaymentsSum) * 100) / 100
                  )
                )
              : !wasDeferred && paymentTypeChanged
                ? 0
                : Math.max(
                    0,
                    Math.round(((existing.creditPaidAmount || 0) - subsequentPaymentsSum) * 100) / 100
                  )
            : Math.max(0, Math.round((Number(nextTotal) - subsequentPaymentsSum) * 100) / 100);

          if (initialCollectedUSD > 0.005) {
            const incomeRes = recordAutomaticSaleIncomeInTreasury({
              saleId,
              invoiceNumber: existing.invoiceNumber,
              customerName: nextName || existing.customerName,
              amountUSD: initialCollectedUSD,
              amountBs: isDeferred ? undefined : subsequentPaymentsSum > 0 ? undefined : nextTotalBs,
              bcvRate: nextRate,
              paymentMethod: nextPaymentMethod,
              pagoMovilAccount: nextPagoMovilAccount,
              explicitAccountId: targetAccount.id,
              date: nextCreatedAtYmd,
              saleCreatedAt: nextCreatedAt,
              category: isDeferred
                ? 'Abono Inicial Venta'
                : nextPaymentType === 'MERCADOLIBRE'
                  ? 'Venta MercadoLibre'
                  : 'Ventas POS',
              notes: saleUpdates.notes !== undefined ? saleUpdates.notes : existing.notes,
            });
            if (incomeRes) {
              nextTreasuryAccountId = incomeRes.account.id;
              nextTreasuryAccountName = incomeRes.account.name;
              nextTreasuryMovementId = incomeRes.movement.id;
            }
          } else {
            nextTreasuryAccountId = isDeferred ? undefined : targetAccount.id;
            nextTreasuryAccountName = isDeferred ? undefined : targetAccount.name;
            nextTreasuryMovementId = undefined;
          }
        } else {
          const linkedMovement = linkedSaleMovements[0];
          const subsequentPaymentsSum = (existing.creditPayments || []).reduce(
            (sum, p) => sum + (Number(p.amountUSD) || 0),
            0
          );
          const isDeferredSingle = nextPaymentType === 'CREDITO' || nextPaymentType === 'APARTADO';

          if (!isVoidedSale && linkedMovement) {
            const movAmountUSD = Math.round((Number(linkedMovement.amountUSD) || 0) * 100) / 100;
            const movRate =
              linkedMovement.bcvRate && linkedMovement.bcvRate > 0 ? linkedMovement.bcvRate : nextRate;
            const movAmountBs =
              Math.round((Number(linkedMovement.amountBs) || movAmountUSD * movRate) * 100) / 100;

            const desiredMovUSD = isDeferredSingle
              ? creditPaidExplicitlyProvided
                ? Math.max(
                    0,
                    Math.min(
                      nextTotal,
                      Math.round(((Number(saleUpdates.creditPaidAmount) || 0) - subsequentPaymentsSum) * 100) / 100
                    )
                  )
                : !wasDeferred && paymentTypeChanged
                  ? 0
                  : movAmountUSD
              : Math.max(0, Math.round((Number(nextTotal) - subsequentPaymentsSum) * 100) / 100);

            if (desiredMovUSD <= 0.005) {
              // No initial cash paid (e.g. switched CONTADO -> CREDITO con abono $0, o ya cobrado vía abonos CxC): revertir movimiento inicial
              deleteTreasuryMovement(linkedMovement.id, true);
              nextTreasuryAccountId = isDeferredSingle ? undefined : targetAccount.id;
              nextTreasuryAccountName = isDeferredSingle ? undefined : targetAccount.name;
              nextTreasuryMovementId = undefined;
            } else {
              const desiredMovBs = isDeferredSingle
                ? hasExplicitTotalBs
                  ? nextTotalBs
                  : rateChanged
                    ? Math.round(desiredMovUSD * nextRate * 100) / 100
                    : Math.abs(desiredMovUSD - movAmountUSD) < 0.005
                      ? movAmountBs
                      : Math.round(desiredMovUSD * movRate * 100) / 100
                : subsequentPaymentsSum > 0.005
                  ? Math.round(desiredMovUSD * nextRate * 100) / 100
                  : hasExplicitTotalBs
                    ? nextTotalBs
                    : rateChanged
                      ? Math.round(desiredMovUSD * nextRate * 100) / 100
                      : Math.abs(desiredMovUSD - movAmountUSD) < 0.005
                        ? movAmountBs
                        : Math.round(desiredMovUSD * movRate * 100) / 100;

              const wasPending = isPendingTreasurySettlement(linkedMovement);
              const nextDeferCheck = shouldDeferPosSettlementToNextDay7am(
                nextPaymentMethod,
                targetAccount,
                nextCreatedAt
              );

              // 1. Revert income from previous Treasury account (ONLY if it was already accredited)
              const oldAccount = treasuryAccountsRef.current.find(
                (a) => a.id === linkedMovement.accountId
              );
              if (!wasPending && oldAccount && movAmountUSD > 0) {
                const oldNativeRevert = oldAccount.currency === 'BS' ? -movAmountBs : -movAmountUSD;
                applyAccountDelta(oldAccount, -movAmountUSD, movRate, oldNativeRevert);
              }

              // 2. Credit updated income to destination Treasury account (ONLY if NOT deferred to next day 7:00 AM)
              const freshTarget =
                treasuryAccountsRef.current.find((a) => a.id === targetAccount.id) || targetAccount;
              const newNativeDelta = freshTarget.currency === 'BS' ? desiredMovBs : desiredMovUSD;
              const updatedTargetAcc =
                !nextDeferCheck.defer && desiredMovUSD > 0
                  ? applyAccountDelta(freshTarget, desiredMovUSD, nextRate, newNativeDelta)
                  : freshTarget;

              const methodDetail =
                nextPaymentMethod === 'Pago Móvil'
                  ? `Pago Móvil (${updatedTargetAcc.name})`
                  : nextPaymentMethod === 'Punto de Venta (Bs)'
                    ? `Punto de Venta · ${updatedTargetAcc.name}`
                    : `${nextPaymentMethod} · ${updatedTargetAcc.name}`;

              const nowIso = new Date().toISOString();
              const updatedMovement: TreasuryMovement = {
                ...linkedMovement,
                date: nextDeferCheck.defer
                  ? nextDeferCheck.settlementDateYMD || linkedMovement.date
                  : createdAtChanged && nextCreatedAtYmd
                    ? nextCreatedAtYmd
                    : wasPending
                      ? getVenezuelaDateYMD()
                      : linkedMovement.date,
                category: isDeferredSingle
                  ? 'Abono Inicial Venta'
                  : nextPaymentType === 'MERCADOLIBRE'
                    ? 'Venta MercadoLibre'
                    : 'Ventas POS',
                amountUSD: desiredMovUSD,
                amountBs: desiredMovBs,
                bcvRate: nextRate,
                accountId: updatedTargetAcc.id,
                accountName: updatedTargetAcc.name,
                accountGroup: updatedTargetAcc.group,
                description: `${existing.invoiceNumber} · ${nextName || existing.customerName} (${methodDetail})`,
                settlementStatus: nextDeferCheck.defer ? 'PENDIENTE' : 'ACREDITADO',
                scheduledSettlementAt: nextDeferCheck.defer
                  ? nextDeferCheck.scheduledAtISO
                  : undefined,
                settledAt: nextDeferCheck.defer
                  ? undefined
                  : wasPending
                    ? nowIso
                    : linkedMovement.settledAt,
                notes:
                  (saleUpdates.notes !== undefined ? saleUpdates.notes.trim() : existing.notes) ||
                  undefined,
                updatedAt: nowIso,
              };

              pendingSyncTreasuryMovementIdsRef.current.add(updatedMovement.id);
              const nextMovements = treasuryMovementsRef.current
                .map((m) => (m.id === updatedMovement.id ? updatedMovement : m))
                .sort(
                  (a, b) =>
                    (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
                    (b.createdAt || '').localeCompare(a.createdAt || '')
                );
              treasuryMovementsRef.current = nextMovements;
              setTreasuryMovements(nextMovements);
              try {
                safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
              } catch {}
              syncTreasuryMovementToFirestore(updatedMovement)
                .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(updatedMovement.id))
                .catch(() => {});

              nextTreasuryAccountId = updatedTargetAcc.id;
              nextTreasuryAccountName = updatedTargetAcc.name;
              nextTreasuryMovementId = updatedMovement.id;
            }
          } else if (!isVoidedSale) {
            // Legacy sale or CREDITO sin movimiento inicial -> crear movimiento según condición nueva
            const initialCollectedUSD = isDeferredSingle
              ? creditPaidExplicitlyProvided
                ? Math.max(
                    0,
                    Math.min(
                      nextTotal,
                      Math.round(((Number(saleUpdates.creditPaidAmount) || 0) - subsequentPaymentsSum) * 100) / 100
                    )
                  )
                : !wasDeferred && paymentTypeChanged
                  ? 0
                  : Math.max(
                      0,
                      Math.round(((existing.creditPaidAmount || 0) - subsequentPaymentsSum) * 100) / 100
                    )
              : Math.max(0, Math.round((Number(nextTotal) - subsequentPaymentsSum) * 100) / 100);

            if (initialCollectedUSD > 0.005) {
              const incomeRes = recordAutomaticSaleIncomeInTreasury({
                saleId,
                invoiceNumber: existing.invoiceNumber,
                customerName: nextName || existing.customerName,
                amountUSD: initialCollectedUSD,
                amountBs:
                  isDeferredSingle || subsequentPaymentsSum > 0.005 ? undefined : nextTotalBs,
                bcvRate: nextRate,
                paymentMethod: nextPaymentMethod,
                pagoMovilAccount: nextPagoMovilAccount,
                explicitAccountId: targetAccount.id,
                date: nextCreatedAtYmd,
                saleCreatedAt: nextCreatedAt,
                category: isDeferredSingle
                  ? 'Abono Inicial Venta'
                  : nextPaymentType === 'MERCADOLIBRE'
                    ? 'Venta MercadoLibre'
                    : 'Ventas POS',
                notes: saleUpdates.notes !== undefined ? saleUpdates.notes : existing.notes,
              });
              if (incomeRes) {
                nextTreasuryAccountId = incomeRes.account.id;
                nextTreasuryAccountName = incomeRes.account.name;
                nextTreasuryMovementId = incomeRes.movement.id;
              }
            } else {
              nextTreasuryAccountId = isDeferredSingle ? undefined : targetAccount.id;
              nextTreasuryAccountName = isDeferredSingle ? undefined : targetAccount.name;
              nextTreasuryMovementId = undefined;
            }
          } else {
            // Voided sale: update metadata only without altering Treasury liquidity
            nextTreasuryAccountId = isDeferredSingle ? undefined : targetAccount.id;
            nextTreasuryAccountName = isDeferredSingle ? undefined : targetAccount.name;
          }
        }
      }
    }

    const nextMercadoLibreCommissionUSD =
      nextPaymentType === 'MERCADOLIBRE' &&
      totalChanged &&
      existing.mercadolibreCommissionRate &&
      existing.mercadolibreFeeStatus !== 'PAGADO'
        ? Math.round(nextTotal * (existing.mercadolibreCommissionRate / 100) * 100) / 100
        : saleUpdates.mercadolibreCommissionUSD ?? existing.mercadolibreCommissionUSD;

    const updatedSale: Sale = {
      ...existing,
      ...saleUpdates,
      items: normalizedItems,
      customerId: resolvedCustomerId,
      customerName: nextName || existing.customerName,
      customerPhone: resolvedCustomerPhone,
      customerDocument: resolvedCustomerDoc || undefined,
      bcvRate: nextRate,
      createdAt: nextCreatedAt,
      discount: nextDiscount,
      shippingCostUSD: nextShippingUSD > 0 ? nextShippingUSD : existing.shippingCostUSD,
      tax: nextTax,
      subtotal: nextSubtotal,
      total: nextTotal,
      subtotalBs: Math.round(nextSubtotal * nextRate * 100) / 100,
      totalBs: nextTotalBs,
      paymentType: nextPaymentType,
      paymentMethod: nextPaymentMethod,
      pagoMovilAccount: nextPagoMovilAccount,
      treasuryAccountId: nextTreasuryAccountId,
      treasuryAccountName: nextTreasuryAccountName,
      treasuryMovementId: nextTreasuryMovementId,
      paymentSplits: nextPaymentSplits,
      creditDays: nextCreditDays,
      creditDueDate: nextCreditDueDate,
      creditPaidAmount: nextCreditPaidAmount,
      creditStatus: nextCreditStatus,
      mercadolibreCommissionUSD: nextMercadoLibreCommissionUSD,
    };

    setSales((prev) => {
      const next = prev.map((s) => (s.id === saleId ? updatedSale : s));
      salesRef.current = next;
      try {
        idbSet(IDB_CACHE_KEYS.SALES, next).catch(() => {});
      } catch {}
      return next;
    });

    if (selectedInvoice?.id === saleId) {
      setSelectedInvoice(updatedSale);
    }

    fetch(`/api/sales/${saleId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedSale),
      keepalive: true,
    }).catch((err) => {
      console.warn('Error actualizando factura en servidor:', err);
    });

    syncSaleWithRetry(updatedSale);

    return updatedSale;
  };

  const updateSaleCreditStatus = (
    saleId: string,
    status: 'PENDIENTE' | 'PAGADO',
    paidAmount?: number
  ) => {
    let updatedSale: Sale | null = null;
    setSales((prev) => {
      const next = prev.map((s) => {
        if (s.id !== saleId) return s;
        updatedSale = {
          ...s,
          creditStatus: status,
          creditPaidAmount:
            paidAmount !== undefined ? paidAmount : status === 'PAGADO' ? s.total : s.creditPaidAmount,
        };
        return updatedSale;
      });
      salesRef.current = next;
      try {
        idbSet(IDB_CACHE_KEYS.SALES, next).catch(() => {});
      } catch {}
      return next;
    });

    if (!updatedSale) {
      const target = salesRef.current.find((s) => s.id === saleId);
      if (target) {
        updatedSale = {
          ...target,
          creditStatus: status,
          creditPaidAmount:
            paidAmount !== undefined ? paidAmount : status === 'PAGADO' ? target.total : target.creditPaidAmount,
        };
      }
    }

    if (updatedSale) {
      fetch(`/api/sales/${saleId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedSale),
        keepalive: true,
      }).catch((err) => {
        console.warn('Error actualizando crédito de venta en servidor:', err);
      });
      syncSaleWithRetry(updatedSale);
    }
  };

  const resolvePaymentDateParts = (dateInput?: string): { iso: string; ymd: string } => {
    const todayYmd = getVenezuelaDateYMD();
    const trimmed = (dateInput || '').trim();
    if (!trimmed || trimmed === todayYmd) {
      return { iso: new Date().toISOString(), ymd: todayYmd };
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const noonVet = new Date(`${trimmed}T12:00:00-04:00`);
      if (!Number.isNaN(noonVet.getTime())) {
        return { iso: noonVet.toISOString(), ymd: trimmed };
      }
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return { iso: parsed.toISOString(), ymd: getVenezuelaDateYMD(parsed) };
    }
    return { iso: new Date().toISOString(), ymd: todayYmd };
  };

  const recordCreditPayment = (
    saleId: string,
    payment: {
      amountUSD: number;
      amountBs?: number;
      currencyMode?: PaymentCurrencyMode;
      paymentMethod: any;
      pagoMovilAccount?: PagoMovilAccountOption;
      reference?: string;
      notes?: string;
      date?: string;
      bcvRate?: number;
    }
  ) => {
    const explicitRate = Number(payment.bcvRate);
    const rate =
      Number.isFinite(explicitRate) && explicitRate > 0
        ? Math.round(explicitRate * 100) / 100
        : settingsRef.current.bcvRate > 0
          ? settingsRef.current.bcvRate
          : 1;
    const { iso: resolvedDateIso, ymd: resolvedDateYmd } = resolvePaymentDateParts(payment.date);
    const existingSale = salesRef.current.find((s) => s.id === saleId);
    if (!existingSale) return null;

    const currentPaid = existingSale.creditPaidAmount || 0;
    const cleanUSD = Math.round((Number(payment.amountUSD) || 0) * 100) / 100;
    const explicitBs = Number(payment.amountBs);
    const cleanBs =
      !Number.isNaN(explicitBs) && explicitBs > 0
        ? Math.round(explicitBs * 100) / 100
        : Math.round(cleanUSD * rate * 100) / 100;
    const rawNewPaid = Math.round((currentPaid + cleanUSD) * 100) / 100;
    const isPaidFull = rawNewPaid >= existingSale.total - 0.02;
    const newPaid = isPaidFull ? Math.min(existingSale.total, Math.max(rawNewPaid, existingSale.total)) : rawNewPaid;

    const resolvedPagoMovilAccount: PagoMovilAccountOption | undefined =
      payment.paymentMethod === 'Pago Móvil'
        ? payment.pagoMovilAccount || 'BANESCO_PERSONAL'
        : undefined;

    const resolvedCurrencyMode: PaymentCurrencyMode =
      payment.currencyMode ||
      (payment.paymentMethod === 'Pago Móvil' ||
      payment.paymentMethod === 'Efectivo Bs' ||
      payment.paymentMethod === 'Punto de Venta (Bs)' ||
      payment.paymentMethod === 'Transferencia Bancaria Bs'
        ? 'BS'
        : 'USD');

    const treasuryIncome =
      cleanUSD > 0
        ? recordAutomaticSaleIncomeInTreasury({
            saleId: existingSale.id,
            invoiceNumber: existingSale.invoiceNumber,
            customerName: existingSale.customerName,
            amountUSD: cleanUSD,
            amountBs: cleanBs,
            bcvRate: rate,
            date: resolvedDateYmd,
            saleCreatedAt: resolvedDateIso,
            paymentMethod: payment.paymentMethod,
            pagoMovilAccount: resolvedPagoMovilAccount,
            category: 'Cobro Cuentas por Cobrar',
            reference: payment.reference || existingSale.invoiceNumber,
            notes: payment.notes,
          })
        : null;

    const paymentRecord: CreditPaymentRecord = {
      id: `pay-${Date.now()}`,
      date: resolvedDateIso,
      amountUSD: cleanUSD,
      amountBs: cleanBs,
      currencyMode: resolvedCurrencyMode,
      bcvRate: rate,
      paymentMethod: payment.paymentMethod,
      pagoMovilAccount: resolvedPagoMovilAccount,
      treasuryAccountId: treasuryIncome?.account.id,
      treasuryAccountName: treasuryIncome?.account.name,
      treasuryMovementId: treasuryIncome?.movement.id,
      reference: payment.reference,
      notes: payment.notes,
    };

    const updatedSale: Sale = {
      ...existingSale,
      creditPaidAmount: newPaid,
      creditStatus: isPaidFull ? 'PAGADO' : 'PENDIENTE',
      creditPayments: [...(existingSale.creditPayments || []), paymentRecord],
    };

    const nextSalesList = salesRef.current.map((s) => (s.id === saleId ? updatedSale : s));
    salesRef.current = nextSalesList;

    setSales(nextSalesList);
    try {
      idbSet(IDB_CACHE_KEYS.SALES, nextSalesList).catch(() => {});
    } catch {}

    // Compute total remaining debt across all active pending accounts of this customer after applying the payment
    const normDoc = (d?: string) => (d || '').replace(/\D/g, '');
    const normPhone = (p?: string) => {
      const digits = (p || '').replace(/\D/g, '');
      return digits.length >= 7 ? digits.slice(-10) : '';
    };
    const normName = (n?: string) => (n || '').trim().toLowerCase();

    const targetDoc = normDoc(updatedSale.customerDocument);
    const targetPhone = normPhone(updatedSale.customerPhone);
    const targetName = normName(updatedSale.customerName);

    const totalCustomerDebtAfterUSD = Math.round(
      nextSalesList
        .filter((s) => {
          if (!isSaleWithCredit(s)) return false;
          if (s.isVoided || s.creditStatus === 'ANULADO' || s.creditStatus === 'PAGADO') return false;
          const matchesId = Boolean(updatedSale.customerId && s.customerId === updatedSale.customerId);
          const matchesDoc = Boolean(targetDoc.length >= 5 && normDoc(s.customerDocument) === targetDoc);
          const matchesPhone = Boolean(targetPhone && normPhone(s.customerPhone) === targetPhone);
          const matchesName = Boolean(
            targetName &&
              targetName !== 'cliente mostrador' &&
              normName(s.customerName) === targetName
          );
          return matchesId || matchesDoc || matchesPhone || matchesName;
        })
        .reduce((sum, s) => sum + Math.max(0, s.total - (s.creditPaidAmount || 0)), 0) * 100
    ) / 100;

    fetch(`/api/sales/${saleId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedSale),
      keepalive: true,
    }).catch((err) => {
      console.warn('Error registrando abono en servidor:', err);
    });
    syncSaleWithRetry(updatedSale);

    if (updatedSale.serviceOrderId) {
      mirrorSalePaymentToLinkedServiceOrder(updatedSale, paymentRecord);
    }

    return { updatedSale, paymentRecord, totalCustomerDebtAfterUSD };
  };

  const recordCustomerGeneralPayment = (
    saleIds: string[],
    payment: {
      amountUSD: number;
      amountBs?: number;
      currencyMode?: PaymentCurrencyMode;
      paymentMethod: PaymentMethod;
      pagoMovilAccount?: PagoMovilAccountOption;
      reference?: string;
      notes?: string;
      date?: string;
      bcvRate?: number;
    }
  ): CustomerGeneralPaymentResult | null => {
    const explicitRate = Number(payment.bcvRate);
    const rate =
      Number.isFinite(explicitRate) && explicitRate > 0
        ? Math.round(explicitRate * 100) / 100
        : settingsRef.current.bcvRate > 0
          ? settingsRef.current.bcvRate
          : 1;
    const { iso: resolvedDateIso, ymd: resolvedDateYmd } = resolvePaymentDateParts(payment.date);
    const requestedSet = new Set(saleIds);

    // Filter to active pending credit sales and sort chronologically OLDEST FIRST (FIFO)
    const eligibleSales = salesRef.current
      .filter((s) => {
        if (!requestedSet.has(s.id)) return false;
        if (!isSaleWithCredit(s)) return false;
        if (s.isVoided || s.creditStatus === 'ANULADO' || s.creditStatus === 'PAGADO') return false;
        return Math.max(0, s.total - (s.creditPaidAmount || 0)) > 0.01;
      })
      .sort((a, b) => {
        const timeA = new Date(a.createdAt || 0).getTime();
        const timeB = new Date(b.createdAt || 0).getTime();
        if (timeA !== timeB) return timeA - timeB;
        return (a.invoiceNumber || '').localeCompare(b.invoiceNumber || '');
      });

    if (eligibleSales.length === 0) return null;

    const totalPendingCents = eligibleSales.reduce(
      (acc, s) => acc + Math.max(0, Math.round((s.total - (s.creditPaidAmount || 0)) * 100)),
      0
    );
    if (totalPendingCents <= 0) return null;

    const requestedUSD = Math.round((Number(payment.amountUSD) || 0) * 100) / 100;
    if (requestedUSD <= 0) return null;

    const requestedCents = Math.round(requestedUSD * 100);
    // If within 2 cents of total customer debt, snap to exact totalPendingCents
    const totalToApplyCents =
      Math.abs(totalPendingCents - requestedCents) <= 2
        ? totalPendingCents
        : Math.min(requestedCents, totalPendingCents);

    if (totalToApplyCents <= 0) return null;

    const appliedTotalUSD = totalToApplyCents / 100;
    const explicitBs = Number(payment.amountBs);
    const appliedTotalBs =
      !Number.isNaN(explicitBs) && explicitBs > 0
        ? Math.round(explicitBs * 100) / 100
        : Math.round(appliedTotalUSD * rate * 100) / 100;

    const resolvedPagoMovilAccount: PagoMovilAccountOption | undefined =
      payment.paymentMethod === 'Pago Móvil'
        ? payment.pagoMovilAccount || 'BANESCO_PERSONAL'
        : undefined;

    const resolvedCurrencyMode: PaymentCurrencyMode =
      payment.currencyMode ||
      (payment.paymentMethod === 'Pago Móvil' ||
      payment.paymentMethod === 'Efectivo Bs' ||
      payment.paymentMethod === 'Punto de Venta (Bs)' ||
      payment.paymentMethod === 'Transferencia Bancaria Bs'
        ? 'BS'
        : 'USD');

    // Plan FIFO allocations oldest-first
    let remainingCents = totalToApplyCents;
    const planned: Array<{
      sale: Sale;
      previousPendingCents: number;
      applyCents: number;
      paidInFull: boolean;
      newPaidUSD: number;
      remainingAfterUSD: number;
    }> = [];

    for (const sale of eligibleSales) {
      if (remainingCents <= 0) break;
      const previousPendingCents = Math.max(
        0,
        Math.round((sale.total - (sale.creditPaidAmount || 0)) * 100)
      );
      if (previousPendingCents <= 0) continue;

      const applyCents = Math.min(remainingCents, previousPendingCents);
      remainingCents -= applyCents;
      const leftoverCents = Math.max(0, previousPendingCents - applyCents);
      const paidInFull = leftoverCents <= 2;
      const newPaidUSD = paidInFull
        ? sale.total
        : Math.round(((sale.creditPaidAmount || 0) + applyCents / 100) * 100) / 100;
      const remainingAfterUSD = paidInFull ? 0 : leftoverCents / 100;

      planned.push({
        sale,
        previousPendingCents,
        applyCents,
        paidInFull,
        newPaidUSD,
        remainingAfterUSD,
      });
    }

    if (planned.length === 0) return null;

    const primarySale = planned[0].sale;
    const invoiceSummaryList = planned.map((p) => p.sale.invoiceNumber);
    const treasuryInvoiceLabel =
      invoiceSummaryList.length <= 2
        ? invoiceSummaryList.join(', ')
        : `${invoiceSummaryList.slice(0, 2).join(', ')} (+${invoiceSummaryList.length - 2} más)`;

    // Record ONE single consolidated income movement in Treasury for the full general payment
    const treasuryIncome = recordAutomaticSaleIncomeInTreasury({
      saleId: primarySale.id,
      invoiceNumber: treasuryInvoiceLabel,
      customerName: primarySale.customerName,
      amountUSD: appliedTotalUSD,
      amountBs: appliedTotalBs,
      bcvRate: rate,
      date: resolvedDateYmd,
      saleCreatedAt: resolvedDateIso,
      paymentMethod: payment.paymentMethod,
      pagoMovilAccount: resolvedPagoMovilAccount,
      category: 'Cobro Cuentas por Cobrar',
      reference: payment.reference || 'ABONO-GENERAL',
      notes: `Abono general por antigüedad (${invoiceSummaryList.join(', ')})${
        payment.notes ? ` · ${payment.notes}` : ''
      }`,
    });

    const nowIso = resolvedDateIso;
    const baseTimestamp = Date.now();
    const totalBsCents = Math.round(appliedTotalBs * 100);
    let distributedBsCents = 0;

    const updatedSalesById = new Map<string, Sale>();
    const allocations: CustomerGeneralPaymentAllocation[] = [];

    planned.forEach((plan, index) => {
      const isLast = index === planned.length - 1;
      const allocBsCents = isLast
        ? Math.max(0, totalBsCents - distributedBsCents)
        : Math.round((plan.applyCents / totalToApplyCents) * totalBsCents);
      distributedBsCents += allocBsCents;

      const allocUSD = plan.applyCents / 100;
      const allocBs = allocBsCents / 100;

      const userNoteSuffix = payment.notes ? ` · ${payment.notes}` : '';
      const paymentRecord: CreditPaymentRecord = {
        id: `pay-${baseTimestamp}-${index}`,
        date: nowIso,
        amountUSD: allocUSD,
        amountBs: allocBs,
        currencyMode: resolvedCurrencyMode,
        bcvRate: rate,
        paymentMethod: payment.paymentMethod,
        pagoMovilAccount: resolvedPagoMovilAccount,
        treasuryAccountId: treasuryIncome?.account.id,
        treasuryAccountName: treasuryIncome?.account.name,
        treasuryMovementId: treasuryIncome?.movement.id,
        reference: payment.reference,
        notes: `Abono general (${
          resolvedCurrencyMode === 'BS'
            ? `Bs. ${appliedTotalBs.toFixed(2)}`
            : `$${appliedTotalUSD.toFixed(2)}`
        } aplicado por antigüedad)${userNoteSuffix}`,
      };

      const updatedSale: Sale = {
        ...plan.sale,
        creditPaidAmount: plan.newPaidUSD,
        creditStatus: plan.paidInFull ? 'PAGADO' : 'PENDIENTE',
        creditPayments: [...(plan.sale.creditPayments || []), paymentRecord],
      };

      updatedSalesById.set(updatedSale.id, updatedSale);
      allocations.push({
        sale: updatedSale,
        invoiceNumber: updatedSale.invoiceNumber,
        createdAt: updatedSale.createdAt,
        previousPendingUSD: plan.previousPendingCents / 100,
        appliedUSD: allocUSD,
        appliedBs: allocBs,
        remainingAfterUSD: plan.remainingAfterUSD,
        paidInFull: plan.paidInFull,
        paymentRecord,
      });
    });

    const nextSalesList = salesRef.current.map((s) => updatedSalesById.get(s.id) || s);
    salesRef.current = nextSalesList;
    setSales(nextSalesList);

    try {
      idbSet(IDB_CACHE_KEYS.SALES, nextSalesList).catch(() => {});
    } catch {}

    // Persist every updated sale to backend API and Firestore
    updatedSalesById.forEach((updatedSale) => {
      fetch(`/api/sales/${updatedSale.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedSale),
        keepalive: true,
      }).catch((err) => {
        console.warn('Error registrando abono general en servidor:', err);
      });
      syncSaleWithRetry(updatedSale);
    });

    allocations.forEach((alloc) => {
      if (alloc.sale.serviceOrderId) {
        mirrorSalePaymentToLinkedServiceOrder(alloc.sale, alloc.paymentRecord);
      }
    });

    const totalCustomerDebtBeforeUSD = totalPendingCents / 100;
    const totalCustomerDebtAfterUSD = Math.max(
      0,
      Math.round((totalCustomerDebtBeforeUSD - appliedTotalUSD) * 100) / 100
    );

    return {
      customerName: primarySale.customerName,
      customerPhone: primarySale.customerPhone,
      totalAppliedUSD: appliedTotalUSD,
      totalAppliedBs: appliedTotalBs,
      currencyMode: resolvedCurrencyMode,
      paymentMethod: payment.paymentMethod,
      bcvRate: rate,
      reference: payment.reference,
      notes: payment.notes,
      date: nowIso,
      allocations,
      paidFullCount: allocations.filter((a) => a.paidInFull).length,
      partialCount: allocations.filter((a) => !a.paidInFull).length,
      totalCustomerDebtBeforeUSD,
      totalCustomerDebtAfterUSD,
    };
  };

  const resolveProductIdForSaleItemGlobal = (
    item: SaleItem,
    catalog: Product[]
  ): string | null => {
    if (!item || item.isService) return null;
    if (item.productId) {
      const byId = catalog.find((p) => p.id === item.productId);
      if (byId) return byId.id;
    }
    const normSku = (item.sku || '').trim().toLowerCase();
    if (normSku) {
      const bySku = catalog.find((p) => (p.sku || '').trim().toLowerCase() === normSku);
      if (bySku) return bySku.id;
    }
    const normName = (item.name || '').trim().toLowerCase();
    if (normName) {
      const byName = catalog.filter((p) => (p.name || '').trim().toLowerCase() === normName);
      if (byName.length === 1) return byName[0].id;
    }
    return null;
  };

  const adjustInventoryForSales = async (
    salesList: Sale[],
    direction: 'RESTORE' | 'DEDUCT'
  ): Promise<{ restoredUnits: number; touchedProducts: number }> => {
    const currentCatalog = productsRef.current;
    const changesByProdId = new Map<string, Array<{ variantId?: string; delta: number }>>();
    const sign = direction === 'RESTORE' ? 1 : -1;
    let totalUnits = 0;

    salesList.forEach((sale) => {
      (sale.items || []).forEach((item) => {
        if (!item || item.isService) return;
        const pid = resolveProductIdForSaleItemGlobal(item, currentCatalog);
        if (!pid) return;
        const qty = Math.max(0, Number(item.quantity) || 0);
        if (qty <= 0) return;
        const list = changesByProdId.get(pid) || [];
        list.push({ variantId: item.variantId, delta: sign * qty });
        changesByProdId.set(pid, list);
      });
    });

    if (changesByProdId.size === 0) {
      return { restoredUnits: 0, touchedProducts: 0 };
    }

    const touched: Product[] = [];

    const nextProducts = currentCatalog.map((prod) => {
      if (!productTracksInventory(prod)) return prod;
      const changes = changesByProdId.get(prod.id);
      if (!changes || changes.length === 0) return prod;
      const { updatedProduct, changed } = applyVariantItemsStockDelta(prod, changes);
      if (!changed) return prod;
      totalUnits += changes.reduce((sum, ch) => sum + Math.abs(ch.delta), 0);
      touched.push(updatedProduct);
      return updatedProduct;
    });

    if (touched.length === 0) {
      return { restoredUnits: 0, touchedProducts: 0 };
    }

    productsRef.current = nextProducts;
    setProducts(nextProducts);
    try {
      idbSet(IDB_CACHE_KEYS.PRODUCTS, nextProducts).catch(() => {});
    } catch {}

    await Promise.all(
      touched.map((p) =>
        syncProductToFirestore(p).catch((err) =>
          console.warn('Firestore sync error al actualizar inventario de venta:', err)
        )
      )
    );

    return { restoredUnits: totalUnits, touchedProducts: touched.length };
  };

  const deleteSale = async (saleId: string, restoreStock: boolean = true): Promise<boolean> => {
    const saleToDelete = salesRef.current.find((s) => s.id === saleId);
    clearSalePendingSync(saleId);
    recordDeleted('sales', [saleId]);

    // Revertir ingresos automáticos vinculados en Tesorería para no inflar liquidez (incluye Pago Mixto)
    const splitMovIds = new Set(
      (saleToDelete?.paymentSplits || [])
        .map((sp) => sp.treasuryMovementId)
        .filter(Boolean) as string[]
    );
    const linkedMovements = treasuryMovementsRef.current.filter(
      (m) =>
        m.saleId === saleId ||
        (saleToDelete?.treasuryMovementId && m.id === saleToDelete.treasuryMovementId) ||
        splitMovIds.has(m.id)
    );
    linkedMovements.forEach((m) => deleteTreasuryMovement(m.id, true));

    if (
      restoreStock &&
      saleToDelete &&
      !saleToDelete.stockRestoredOnVoid &&
      Array.isArray(saleToDelete.items)
    ) {
      await adjustInventoryForSales([saleToDelete], 'RESTORE');
    }

    setSales((prev) => {
      const next = prev.filter((s) => s.id !== saleId);
      salesRef.current = next;
      try {
        idbSet(IDB_CACHE_KEYS.SALES, next).catch(() => {});
      } catch {}
      return next;
    });

    removeSaleFromFirestore(saleId).catch((err) =>
      console.warn('Firestore delete sale error:', err)
    );

    // Eliminar comisiones impagas de corte/costura vinculadas a esta venta directa POS
    const linkedCoverComms = serviceCommissionsRef.current.filter(
      (c) =>
        (c.saleId === saleId ||
          c.id === `comm-cut-${saleId}` ||
          c.id === `comm-sew-${saleId}`) &&
        c.paidAmountUSD <= 0.01
    );
    linkedCoverComms.forEach((c) => deleteServiceCommission(c.id));

    try {
      await fetch(`/api/sales/${saleId}`, {
        method: 'DELETE',
        keepalive: true,
      });
    } catch (err) {
      console.warn('Error eliminando venta en servidor:', err);
    }
    return true;
  };

  const voidSale = async (
    saleId: string,
    reason: string = 'Anulada por administración / cuenta no reconocida',
    restoreStock: boolean = true
  ): Promise<boolean> => {
    const saleToVoid = salesRef.current.find((s) => s.id === saleId);
    if (!saleToVoid) return false;
    if (saleToVoid.isVoided || saleToVoid.creditStatus === 'ANULADO') {
      return false;
    }

    const now = new Date().toISOString();
    const shouldRestoreNow = Boolean(restoreStock) && !saleToVoid.stockRestoredOnVoid;

    if (shouldRestoreNow && Array.isArray(saleToVoid.items)) {
      await adjustInventoryForSales([saleToVoid], 'RESTORE');
    }

    // Revertir ingresos automáticos vinculados en Tesorería al anular la venta (incluye Pago Mixto)
    const splitMovIds = new Set(
      (saleToVoid.paymentSplits || [])
        .map((sp) => sp.treasuryMovementId)
        .filter(Boolean) as string[]
    );
    const linkedMovements = treasuryMovementsRef.current.filter(
      (m) =>
        m.saleId === saleId ||
        (saleToVoid.treasuryMovementId && m.id === saleToVoid.treasuryMovementId) ||
        splitMovIds.has(m.id)
    );
    linkedMovements.forEach((m) => deleteTreasuryMovement(m.id, true));

    const updatedTargetSale: Sale = {
      ...saleToVoid,
      creditStatus: 'ANULADO' as SaleCreditStatus,
      isVoided: true,
      voidedAt: now,
      voidReason: reason,
      stockRestoredOnVoid: Boolean(saleToVoid.stockRestoredOnVoid || shouldRestoreNow),
      stockRestoredAt: shouldRestoreNow ? now : saleToVoid.stockRestoredAt,
      treasuryMovementId: undefined,
      paymentSplits: saleToVoid.paymentSplits
        ? saleToVoid.paymentSplits.map((sp) => ({ ...sp, treasuryMovementId: undefined }))
        : undefined,
    };

    setSales((prev) => {
      const next = prev.map((s) => (s.id === saleId ? updatedTargetSale : s));
      salesRef.current = next;
      try {
        idbSet(IDB_CACHE_KEYS.SALES, next).catch(() => {});
      } catch {}
      return next;
    });

    syncSaleWithRetry(updatedTargetSale);

    try {
      await fetch(`/api/sales/void/${saleId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, restoreStock: shouldRestoreNow }),
        keepalive: true,
      });
    } catch (err) {
      console.warn('Error anulando venta en servidor:', err);
    }
    return true;
  };

  const restoreVoidedSaleStock = async (
    saleId: string
  ): Promise<{ success: boolean; restoredUnits: number; touchedProducts: number; alreadyRestored?: boolean }> => {
    const sale = salesRef.current.find((s) => s.id === saleId);
    if (!sale || (!sale.isVoided && sale.creditStatus !== 'ANULADO')) {
      return { success: false, restoredUnits: 0, touchedProducts: 0 };
    }
    if (sale.stockRestoredOnVoid) {
      return { success: true, restoredUnits: 0, touchedProducts: 0, alreadyRestored: true };
    }

    const { restoredUnits, touchedProducts } = await adjustInventoryForSales([sale], 'RESTORE');
    const now = new Date().toISOString();
    const updatedTargetSale: Sale = {
      ...sale,
      stockRestoredOnVoid: true,
      stockRestoredAt: now,
    };

    setSales((prev) => {
      const next = prev.map((s) => (s.id === saleId ? updatedTargetSale : s));
      salesRef.current = next;
      try {
        idbSet(IDB_CACHE_KEYS.SALES, next).catch(() => {});
      } catch {}
      return next;
    });

    syncSaleWithRetry(updatedTargetSale);

    try {
      await fetch(`/api/sales/restore-stock/${saleId}`, {
        method: 'POST',
        keepalive: true,
      });
    } catch (err) {
      console.warn('Error reponiendo stock de venta anulada en servidor:', err);
    }

    return { success: true, restoredUnits, touchedProducts };
  };

  const reactivateSale = async (saleId: string): Promise<boolean> => {
    const sale = salesRef.current.find((s) => s.id === saleId);
    if (!sale) return false;

    if (sale.stockRestoredOnVoid) {
      await adjustInventoryForSales([sale], 'DEDUCT');
    }

    const isDeferred = isSaleWithCredit(sale);
    const isPaid =
      !isDeferred || (sale.creditPaidAmount || 0) >= sale.total;
    const updatedTargetSale: Sale = {
      ...sale,
      creditStatus: (isPaid ? 'PAGADO' : 'PENDIENTE') as SaleCreditStatus,
      isVoided: false,
      voidedAt: undefined,
      voidReason: undefined,
      stockRestoredOnVoid: false,
      stockRestoredAt: undefined,
    };

    setSales((prev) => {
      const next = prev.map((s) => (s.id === saleId ? updatedTargetSale : s));
      salesRef.current = next;
      try {
        idbSet(IDB_CACHE_KEYS.SALES, next).catch(() => {});
      } catch {}
      return next;
    });

    syncSaleWithRetry(updatedTargetSale);

    try {
      await fetch(`/api/sales/reactivate/${saleId}`, {
        method: 'POST',
        keepalive: true,
      });
    } catch (err) {
      console.warn('Error reactivando venta en servidor:', err);
    }
    return true;
  };

  const deleteCustomerCreditSales = async (
    customerIdOrPhoneOrIds: string | string[],
    restoreStock: boolean = true
  ): Promise<number> => {
    const currentSales = salesRef.current;
    let targetSales: Sale[] = [];
    if (Array.isArray(customerIdOrPhoneOrIds)) {
      const explicitIds = new Set(customerIdOrPhoneOrIds);
      targetSales = currentSales.filter(
        (s) => isSaleWithCredit(s) && explicitIds.has(s.id)
      );
    } else {
      const normSearchPhone = normalizePhoneKey(customerIdOrPhoneOrIds);
      targetSales = currentSales.filter(
        (s) =>
          isSaleWithCredit(s) &&
          (s.customerId === customerIdOrPhoneOrIds ||
            (normSearchPhone !== '' && normalizePhoneKey(s.customerPhone) === normSearchPhone))
      );
    }
    if (targetSales.length === 0) return 0;

    if (restoreStock) {
      const salesToRestore = targetSales.filter((s) => !s.stockRestoredOnVoid);
      if (salesToRestore.length > 0) {
        await adjustInventoryForSales(salesToRestore, 'RESTORE');
      }
    }

    const idsArray = targetSales.map((s) => s.id);
    const targetIds = new Set(idsArray);
    idsArray.forEach((id) => clearSalePendingSync(id));
    recordDeleted('sales', idsArray);

    setSales((prev) => {
      const next = prev.filter((s) => !targetIds.has(s.id));
      salesRef.current = next;
      try {
        idbSet(IDB_CACHE_KEYS.SALES, next).catch(() => {});
      } catch {}
      return next;
    });

    idsArray.forEach((id) => removeSaleFromFirestore(id).catch(() => {}));

    try {
      await fetch('/api/sales/clear-credit-sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ saleIds: idsArray, action: 'DELETE', restoreStock }),
        keepalive: true,
      });
    } catch (err) {
      console.warn('Error eliminando cuentas de cliente en servidor:', err);
    }
    return targetSales.length;
  };

  const voidCustomerCreditSales = async (
    customerIdOrPhoneOrIds: string | string[],
    reason: string = 'Anulada por usuario / cuenta no reconocida',
    restoreStock: boolean = true
  ): Promise<number> => {
    const currentSales = salesRef.current;
    let targetSales: Sale[] = [];
    if (Array.isArray(customerIdOrPhoneOrIds)) {
      const explicitIds = new Set(customerIdOrPhoneOrIds);
      targetSales = currentSales.filter(
        (s) =>
          isSaleWithCredit(s) &&
          !s.isVoided &&
          s.creditStatus !== 'ANULADO' &&
          explicitIds.has(s.id)
      );
    } else {
      const normSearchPhone = normalizePhoneKey(customerIdOrPhoneOrIds);
      targetSales = currentSales.filter(
        (s) =>
          isSaleWithCredit(s) &&
          !s.isVoided &&
          s.creditStatus !== 'ANULADO' &&
          (s.customerId === customerIdOrPhoneOrIds ||
            (normSearchPhone !== '' && normalizePhoneKey(s.customerPhone) === normSearchPhone))
      );
    }
    if (targetSales.length === 0) return 0;

    if (restoreStock) {
      const salesToRestore = targetSales.filter((s) => !s.stockRestoredOnVoid);
      if (salesToRestore.length > 0) {
        await adjustInventoryForSales(salesToRestore, 'RESTORE');
      }
    }

    const targetIds = new Set(targetSales.map((s) => s.id));
    // Revertir movimientos de tesorería vinculados a estas ventas
    targetSales.forEach((saleToVoid) => {
      const splitMovIds = new Set(
        (saleToVoid.paymentSplits || [])
          .map((sp) => sp.treasuryMovementId)
          .filter(Boolean) as string[]
      );
      const linkedMovements = treasuryMovementsRef.current.filter(
        (m) =>
          m.saleId === saleToVoid.id ||
          (saleToVoid.treasuryMovementId && m.id === saleToVoid.treasuryMovementId) ||
          splitMovIds.has(m.id)
      );
      linkedMovements.forEach((m) => deleteTreasuryMovement(m.id, true));
    });

    const now = new Date().toISOString();
    const voidedCopies: Sale[] = [];

    setSales((prev) => {
      const next = prev.map((s) => {
        if (targetIds.has(s.id)) {
          const restoredNow = Boolean(restoreStock) && !s.stockRestoredOnVoid;
          const voidedSale: Sale = {
            ...s,
            creditStatus: 'ANULADO' as SaleCreditStatus,
            isVoided: true,
            voidedAt: now,
            voidReason: reason,
            stockRestoredOnVoid: Boolean(s.stockRestoredOnVoid || restoredNow),
            stockRestoredAt: restoredNow ? now : s.stockRestoredAt,
            treasuryMovementId: undefined,
            paymentSplits: s.paymentSplits
              ? s.paymentSplits.map((sp) => ({ ...sp, treasuryMovementId: undefined }))
              : undefined,
          };
          voidedCopies.push(voidedSale);
          return voidedSale;
        }
        return s;
      });
      salesRef.current = next;
      try {
        idbSet(IDB_CACHE_KEYS.SALES, next).catch(() => {});
      } catch {}
      return next;
    });

    voidedCopies.forEach((vs) => syncSaleWithRetry(vs));

    try {
      await fetch('/api/sales/clear-credit-sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ saleIds: Array.from(targetIds), action: 'VOID', restoreStock }),
        keepalive: true,
      });
    } catch (err) {
      console.warn('Error anulando cuentas de cliente en servidor:', err);
    }
    return targetSales.length;
  };

  const clearAllTestCreditSales = async (): Promise<number> => {
    const targetSales = salesRef.current.filter((s) => isSaleWithCredit(s));
    if (targetSales.length === 0) return 0;

    const idsArray = targetSales.map((s) => s.id);
    const targetIds = new Set(idsArray);
    idsArray.forEach((id) => clearSalePendingSync(id));
    recordDeleted('sales', idsArray);

    setSales((prev) => {
      const next = prev.filter((s) => !targetIds.has(s.id));
      salesRef.current = next;
      try {
        idbSet(IDB_CACHE_KEYS.SALES, next).catch(() => {});
      } catch {}
      return next;
    });

    idsArray.forEach((id) => removeSaleFromFirestore(id).catch(() => {}));

    try {
      await fetch('/api/sales/clear-credit-sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ saleIds: idsArray, action: 'DELETE' }),
        keepalive: true,
      });
    } catch (err) {
      console.warn('Error limpiando cuentas en servidor:', err);
    }
    return targetSales.length;
  };

  // Cuentas por Cobrar & Créditos Computados (Excluye ventas anuladas, canceladas y órdenes de garantía; incluye Pago Mixto con parte a crédito)
  const warrantyServiceOrderIds = useMemo(() => {
    const ids = new Set<string>();
    serviceOrders.forEach((o) => {
      if (o?.isWarranty) ids.add(o.id);
    });
    return ids;
  }, [serviceOrders]);

  const pendingCreditSales = useMemo(() => {
    return sales.filter((s) => {
      if (!isSaleWithCredit(s)) return false;
      if (s.isVoided || s.creditStatus === 'PAGADO' || s.creditStatus === 'ANULADO') return false;
      if (s.serviceOrderId && warrantyServiceOrderIds.has(s.serviceOrderId)) return false;
      if (s.id.startsWith('sale-srv-') && warrantyServiceOrderIds.has(s.id.slice('sale-srv-'.length))) {
        return false;
      }
      return s.total - (s.creditPaidAmount || 0) > 0.01;
    });
  }, [sales, warrantyServiceOrderIds]);

  const overdueCreditSales = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return pendingCreditSales.filter(
      (s) => s.creditDueDate && s.creditDueDate < today
    );
  }, [pendingCreditSales]);

  const totalAccountsReceivableUSD = useMemo(() => {
    return Math.round(
      pendingCreditSales.reduce(
        (sum, s) => sum + Math.max(0, s.total - (s.creditPaidAmount || 0)),
        0
      ) * 100
    ) / 100;
  }, [pendingCreditSales]);

  const totalAccountsReceivableBs = totalAccountsReceivableUSD * settings.bcvRate;

  const updateMercadoLibreCommission = (
    saleId: string,
    status: 'PENDIENTE' | 'PAGADO',
    commissionUSD?: number
  ) => {
    const target = salesRef.current.find((s) => s.id === saleId);
    if (!target) return;
    const updated: Sale = {
      ...target,
      mercadolibreFeeStatus: status,
      mercadolibreCommissionUSD: commissionUSD !== undefined ? commissionUSD : target.mercadolibreCommissionUSD,
      mercadolibreSettledAt: status === 'PAGADO' ? new Date().toISOString() : undefined,
    };
    setSales((prev) => {
      const next = prev.map((s) => (s.id === saleId ? updated : s));
      salesRef.current = next;
      return next;
    });
    syncSaleWithRetry(updated);
  };

  const addMercadoLibreManualEntry = (amountUSD: number, description: string, isPayment: boolean = false): MercadoLibreEntry => {
    const cleanAmount = Math.max(0.01, Math.round(Math.abs(amountUSD) * 100) / 100);
    const newEntry: MercadoLibreEntry = {
      id: `ml-entry-${Date.now()}`,
      createdAt: new Date().toISOString(),
      description: description.trim() || (isPayment ? 'Pago / Abono realizado a MercadoLibre' : 'Comisión adicional / Cargo manual'),
      amountUSD: isPayment ? -cleanAmount : cleanAmount,
      type: isPayment ? 'ABONO_PAGO' : 'CARGO_MANUAL',
      status: 'PENDIENTE',
    };
    setMlEntries((prev) => [newEntry, ...prev]);
    return newEntry;
  };

  const deleteMercadoLibreEntry = (id: string) => {
    setMlEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const settleAllMercadoLibreCommissions = () => {
    const now = new Date().toISOString();
    const updatedById = new Map<string, Sale>();
    for (const s of salesRef.current) {
      if (s.paymentType === 'MERCADOLIBRE' && s.mercadolibreFeeStatus !== 'PAGADO') {
        updatedById.set(s.id, {
          ...s,
          mercadolibreFeeStatus: 'PAGADO',
          mercadolibreSettledAt: now,
        });
      }
    }
    if (updatedById.size > 0) {
      setSales((prev) => {
        const next = prev.map((s) => updatedById.get(s.id) || s);
        salesRef.current = next;
        return next;
      });
      updatedById.forEach((updated) => syncSaleWithRetry(updated));
    }
    setMlEntries((prev) =>
      prev.map((e) => ({
        ...e,
        status: 'PAGADO',
      }))
    );
  };

  const pendingMercadoLibreSales = useMemo(() => {
    return sales.filter(
      (s) => s.paymentType === 'MERCADOLIBRE' && s.mercadolibreFeeStatus !== 'PAGADO' && (s.mercadolibreCommissionUSD || 0) > 0
    );
  }, [sales]);

  const mercadolibreDebtUSD = useMemo(() => {
    const salesDebt = pendingMercadoLibreSales.reduce((sum: number, s: Sale) => sum + (s.mercadolibreCommissionUSD || 0), 0);
    const manualDebt = mlEntries
      .filter((e) => e.status !== 'PAGADO')
      .reduce((sum: number, e: MercadoLibreEntry) => sum + e.amountUSD, 0);
    return Math.max(0, Math.round((salesDebt + manualDebt) * 100) / 100);
  }, [pendingMercadoLibreSales, mlEntries]);

  const mercadolibreDebtBs = mercadolibreDebtUSD * settings.bcvRate;

  // --- Sincronización automática: Taller de Mecánica y Tapicería (Asientos y Solo Forro) -> Base de Datos de Ventas ---
  const buildSaleFromWorkshopOrder = (
    order: ServiceOrder,
    existingSale?: Sale
  ): Sale => {
    const rate = order.bcvRate || existingSale?.bcvRate || settingsRef.current.bcvRate || 1;
    const totalUSD = Math.max(0, Math.round((Number(order.totalCost) || 0) * 100) / 100);
    const totalBs =
      order.totalCostBs && order.totalCostBs > 0
        ? Math.round(order.totalCostBs * 100) / 100
        : Math.round(totalUSD * rate * 100) / 100;
    const isCover = isSeatCoverOrder(order);
    const isUpholstery =
      isSeatUpholsteryOrder(order) || order.serviceType === 'Tapicería y Asientos';
    const saleSource: Sale['source'] = isUpholstery ? 'TAPICERIA' : 'TALLER';
    const resolvedEntryType: ServiceOrderEntryType =
      order.entryType || (isCover ? 'FORRO' : isUpholstery ? 'ASIENTO' : 'MOTOCICLETA');
    const paySummary = getServiceOrderPaymentSummary(order, rate);
    const rawOrderPayments = Array.isArray(order.payments) ? order.payments : [];
    const orderPayments = rawOrderPayments.filter(
      (p) => !(p.destination === 'TECNICO_DEUDA_USD' && p.directCollection?.reversedAt)
    );
    const sortedOrderPayments = [...orderPayments].sort((a, b) => {
      const ta = new Date(a.date || 0).getTime();
      const tb = new Date(b.date || 0).getTime();
      return (Number.isNaN(ta) ? 0 : ta) - (Number.isNaN(tb) ? 0 : tb);
    });
    const lastPayment =
      sortedOrderPayments.length > 0
        ? sortedOrderPayments[sortedOrderPayments.length - 1]
        : undefined;

    const defaultCategory = isUpholstery
      ? 'Tapicería y Asientos'
      : order.serviceType || 'Taller de Mecánica';

    const serviceItems: SaleItem[] =
      Array.isArray(order.servicesList) && order.servicesList.length > 0
        ? order.servicesList.map((srv) => {
            const cost = Math.max(0, Math.round((Number(srv.cost) || 0) * 100) / 100);
            const baseName =
              srv.name ||
              (isUpholstery ? 'Trabajo de Tapicería' : order.serviceType || 'Servicio de Taller');
            const externalMeta = srv.isExternal
              ? ` [Externo${srv.externalProvider ? `: ${srv.externalProvider.trim()}` : ''} · Recibió pago: ${formatExternalServicePaymentReceiver(srv)}]`
              : '';
            return {
              name: `${baseName}${externalMeta}`,
              category: srv.isExternal ? 'Servicio Externo' : defaultCategory,
              quantity: 1,
              unitPrice: cost,
              total: cost,
              isService: true,
            };
          })
        : [];

    const partItems: SaleItem[] = Array.isArray(order.partsUsed)
      ? order.partsUsed.map((p) => ({ ...p }))
      : [];

    let items: SaleItem[] = [...serviceItems, ...partItems];
    if (items.length === 0) {
      const qty = isCover ? Math.max(1, Number(order.coverProduction?.quantity) || 1) : 1;
      const unitPrice = qty > 0 ? Math.round((totalUSD / qty) * 100) / 100 : totalUSD;
      const motoLabel = [order.motorcycle?.brand, order.motorcycle?.model]
        .filter(Boolean)
        .join(' ')
        .trim();
      const plateLabel =
        order.motorcycle?.plate && order.motorcycle.plate !== 'ASIENTO'
          ? ` (${order.motorcycle.plate})`
          : '';
      const fallbackName = isCover
        ? `Fabricación Solo Forro · ${order.coverProduction?.coverModel || order.motorcycle?.model || 'Asiento'}`
        : isUpholstery
          ? `Tapicería de Asiento · ${order.motorcycle?.model || order.reportedIssue || 'Trabajo de tapicería'}`
          : `${order.serviceType || 'Taller de Mecánica'} · ${motoLabel || order.reportedIssue || 'Servicio mecánico'}${plateLabel}`;
      items = [
        {
          name: fallbackName,
          category: defaultCategory,
          quantity: qty,
          unitPrice,
          total: totalUSD,
          isService: true,
        },
      ];
    }

    const isMlCover = isCover && order.coverProduction?.purchaseChannel === 'MERCADOLIBRE';
    const isWarrantyOrder = Boolean(order.isWarranty);
    const isPaidFull = paySummary.paymentStatus === 'PAGADO' || totalUSD <= 0;

    let paymentType: SalePaymentType;
    if (isMlCover) {
      paymentType = 'MERCADOLIBRE';
    } else if (isWarrantyOrder) {
      // Garantía nunca genera cuenta por cobrar / crédito
      paymentType = 'CONTADO';
    } else if (isPaidFull) {
      paymentType =
        existingSale?.paymentType === 'CREDITO' && orderPayments.length > 1
          ? 'CREDITO'
          : 'CONTADO';
    } else {
      paymentType = 'CREDITO';
    }

    const isLastPaymentDirect = lastPayment?.destination === 'TECNICO_DEUDA_USD';

    const paymentMethod: PaymentMethod =
      lastPayment?.paymentMethod ||
      existingSale?.paymentMethod ||
      (isMlCover ? 'Transferencia Bancaria Bs' : 'Dólares Efectivo (USD)');

    const mappedCreditPayments: CreditPaymentRecord[] | undefined =
      sortedOrderPayments.length > 0
        ? sortedOrderPayments.map((p) => {
            const isDirect = p.destination === 'TECNICO_DEUDA_USD';
            return {
              id: p.id,
              date: p.date,
              amountUSD: p.amountUSD,
              amountBs: p.amountBs,
              currencyMode: p.currencyMode,
              bcvRate: p.bcvRate,
              paymentMethod: p.paymentMethod,
              pagoMovilAccount: isDirect ? undefined : p.pagoMovilAccount,
              treasuryAccountId: isDirect ? undefined : p.treasuryAccountId,
              treasuryAccountName: isDirect ? undefined : p.treasuryAccountName,
              treasuryMovementId: isDirect ? undefined : p.treasuryMovementId,
              reference: p.reference,
              notes: isDirect
                ? p.notes ||
                  `Cobrado por técnico${
                    p.directCollection?.technicianName
                      ? ` (${p.directCollection.technicianName})`
                      : ''
                  } · No ingresó a Tesorería`
                : p.notes,
            };
          })
        : existingSale?.creditPayments;

    const orderCreatedIso = order.createdAt || existingSale?.createdAt || new Date().toISOString();
    const orderCreatedTs = new Date(orderCreatedIso).getTime();
    const lastPayDate = lastPayment?.date;
    const lastPayTs = lastPayDate ? new Date(lastPayDate).getTime() : NaN;
    // Cuando un trabajo de taller/tapicería se cobra después de la fecha de ingreso,
    // usamos la fecha del pago para que el dinero aparezca en el día en que realmente entró.
    const effectiveCreatedAt =
      lastPayDate &&
      !Number.isNaN(lastPayTs) &&
      (Number.isNaN(orderCreatedTs) || lastPayTs > orderCreatedTs)
        ? lastPayDate
        : orderCreatedIso;

    const defaultDueDate = (() => {
      if (existingSale?.creditDueDate) return existingSale.creditDueDate;
      const d = new Date(orderCreatedIso);
      if (Number.isNaN(d.getTime())) {
        const fallback = new Date();
        fallback.setDate(fallback.getDate() + 15);
        return fallback.toISOString().split('T')[0];
      }
      d.setDate(d.getDate() + 15);
      return d.toISOString().split('T')[0];
    })();

    const motoSummary = [order.motorcycle?.brand, order.motorcycle?.model]
      .filter(Boolean)
      .join(' ')
      .trim();
    const hasPlate = Boolean(
      order.motorcycle?.plate &&
        order.motorcycle.plate !== 'ASIENTO' &&
        order.motorcycle.plate !== 'FORRO'
    );
    const intakeDayDiffers =
      effectiveCreatedAt !== orderCreatedIso &&
      !Number.isNaN(orderCreatedTs) &&
      effectiveCreatedAt.slice(0, 10) !== orderCreatedIso.slice(0, 10);

    const noteParts = [
      isCover
        ? 'Tapicería · Solo Forro'
        : isUpholstery
          ? 'Tapicería · Asiento'
          : `Taller · ${order.serviceType || 'Mecánica'}`,
      motoSummary ? `Moto: ${motoSummary}` : '',
      hasPlate ? `Placa: ${order.motorcycle.plate}` : '',
      order.reportedIssue || '',
      order.assignedTechnician ? `Técnico: ${order.assignedTechnician}` : '',
      intakeDayDiffers
        ? `Ingreso: ${new Date(orderCreatedIso).toLocaleDateString('es-VE', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
          })}`
        : '',
    ].filter(Boolean);

    return {
      ...(existingSale || {}),
      id: existingSale?.id || `sale-srv-${order.id}`,
      invoiceNumber: order.orderNumber || existingSale?.invoiceNumber || `ORD-${order.id.slice(-6)}`,
      customerId: order.customerId || existingSale?.customerId,
      customerName:
        order.customerName ||
        existingSale?.customerName ||
        (isUpholstery ? 'Cliente Tapicería' : 'Cliente Taller'),
      customerPhone: order.customerPhone || existingSale?.customerPhone || 'N/A',
      customerDocument: order.customerDocument || existingSale?.customerDocument,
      items,
      subtotal: totalUSD,
      discount: 0,
      tax: 0,
      total: totalUSD,
      bcvRate: rate,
      subtotalBs: totalBs,
      totalBs,
      paymentMethod,
      pagoMovilAccount:
        !isLastPaymentDirect && paymentMethod === 'Pago Móvil'
          ? lastPayment?.pagoMovilAccount || existingSale?.pagoMovilAccount || 'BANESCO_PERSONAL'
          : undefined,
      treasuryAccountId: isLastPaymentDirect
        ? undefined
        : lastPayment?.treasuryAccountId ||
          (isMlCover ? order.coverProduction?.mercadolibreTreasuryAccountId : undefined) ||
          existingSale?.treasuryAccountId,
      treasuryAccountName: isLastPaymentDirect
        ? undefined
        : lastPayment?.treasuryAccountName ||
          (isMlCover ? order.coverProduction?.mercadolibreTreasuryAccountName : undefined) ||
          existingSale?.treasuryAccountName,
      treasuryMovementId: isLastPaymentDirect
        ? undefined
        : lastPayment?.treasuryMovementId || existingSale?.treasuryMovementId,
      mercadolibreCommissionUSD: isMlCover
        ? order.coverProduction?.mercadolibreCommissionUSD ??
          existingSale?.mercadolibreCommissionUSD ??
          0
        : existingSale?.mercadolibreCommissionUSD,
      mercadolibreCommissionRate: isMlCover
        ? (() => {
            const comm =
              order.coverProduction?.mercadolibreCommissionUSD ??
              existingSale?.mercadolibreCommissionUSD ??
              0;
            return totalUSD > 0 && comm > 0
              ? Math.round((comm / totalUSD) * 10000) / 100
              : existingSale?.mercadolibreCommissionRate;
          })()
        : existingSale?.mercadolibreCommissionRate,
      mercadolibreFeeStatus: isMlCover
        ? existingSale?.mercadolibreFeeStatus || 'PENDIENTE'
        : existingSale?.mercadolibreFeeStatus,
      notes: noteParts.join(' · '),
      createdAt: effectiveCreatedAt,
      source: saleSource,
      paymentType,
      creditDays: paymentType === 'CREDITO' ? existingSale?.creditDays || 15 : undefined,
      creditDueDate: paymentType === 'CREDITO' ? defaultDueDate : undefined,
      creditPaidAmount: paymentType === 'CREDITO' ? paySummary.paidUSD : undefined,
      creditPaidAmountBs: paymentType === 'CREDITO' ? paySummary.paidBs : undefined,
      creditStatus:
        paymentType === 'CREDITO' ? (isPaidFull ? 'PAGADO' : 'PENDIENTE') : undefined,
      creditPayments: paymentType === 'CREDITO' ? mappedCreditPayments : undefined,
      hasShipping:
        isCover && order.coverProduction?.deliveryMode === 'ENVIO'
          ? true
          : existingSale?.hasShipping,
      shippingAgency:
        isCover && order.coverProduction?.deliveryMode === 'ENVIO'
          ? order.coverProduction.shippingAgency || existingSale?.shippingAgency
          : existingSale?.shippingAgency,
      shippingState:
        isCover && order.coverProduction?.deliveryMode === 'ENVIO'
          ? order.coverProduction.shippingCityState || existingSale?.shippingState
          : existingSale?.shippingState,
      shipmentTracking:
        isCover && order.coverProduction?.shipmentTracking
          ? order.coverProduction.shipmentTracking
          : existingSale?.shipmentTracking,
      serviceOrderId: order.id,
      serviceOrderNumber: order.orderNumber,
      serviceEntryType: resolvedEntryType,
      coverFabricationLabor: order.coverFabricationLabor || existingSale?.coverFabricationLabor,
      soldByUserId: existingSale?.soldByUserId || currentUser?.id,
      soldByUserName:
        existingSale?.soldByUserName || order.assignedTechnician || currentUser?.name,
      soldByUserRole: existingSale?.soldByUserRole || currentUser?.role,
    };
  };

  const getWorkshopSaleSyncSignature = (sale: Sale): string =>
    [
      sale.createdAt || '',
      sale.total ?? 0,
      sale.totalBs ?? 0,
      sale.source || '',
      sale.serviceEntryType || '',
      sale.paymentType || '',
      sale.paymentMethod || '',
      sale.pagoMovilAccount || '',
      sale.treasuryAccountId || '',
      sale.treasuryAccountName || '',
      sale.treasuryMovementId || '',
      sale.creditStatus || '',
      Math.round((sale.creditPaidAmount || 0) * 100),
      (sale.creditPayments || []).length,
      sale.coverFabricationLabor?.cutterName || '',
      Math.round((sale.coverFabricationLabor?.cutterPayUSD || 0) * 100),
      sale.coverFabricationLabor?.sewerName || '',
      Math.round((sale.coverFabricationLabor?.sewerPayUSD || 0) * 100),
      Math.round((sale.coverFabricationLabor?.totalCoverCostUSD || 0) * 100),
      Math.round((sale.mercadolibreCommissionUSD || 0) * 100),
      sale.mercadolibreFeeStatus || '',
    ].join('|');

  const syncWorkshopOrderToSale = (
    order: ServiceOrder,
    options?: { allowRecreateDeleted?: boolean }
  ): Sale | null => {
    if (!order || order.sourceSaleId || DEMO_SERVICE_ORDER_IDS.has(order.id)) return null;
    const deterministicSaleId = `sale-srv-${order.id}`;
    const existingSale = salesRef.current.find(
      (s) => s.id === deterministicSaleId || s.serviceOrderId === order.id
    );
    const deletedSalesSet = new Set(deletedIdsRef.current.sales);
    if (!existingSale && !options?.allowRecreateDeleted && deletedSalesSet.has(deterministicSaleId)) {
      return null;
    }

    const rate = order.bcvRate || existingSale?.bcvRate || settingsRef.current.bcvRate || 1;
    const paySummary = getServiceOrderPaymentSummary(order, rate);
    const totalUSD = Math.max(0, Math.round((Number(order.totalCost) || 0) * 100) / 100);

    // Órdenes de garantía sin pago cobrado no deben existir en Cuentas por Cobrar ni en Ventas
    if (order.isWarranty && paySummary.paidUSD <= 0.009) {
      reconciledWorkshopOrderSigRef.current.delete(order.id);
      if (existingSale) {
        clearSalePendingSync(existingSale.id);
        const nextSalesList = salesRef.current.filter((s) => s.id !== existingSale.id);
        salesRef.current = nextSalesList;
        setSales(nextSalesList);
        try {
          idbSet(IDB_CACHE_KEYS.SALES, nextSalesList).catch(() => {});
        } catch {}
        removeSaleFromFirestore(existingSale.id).catch((err) =>
          console.warn('Firestore delete warranty sale error:', err)
        );
        fetch(`/api/sales/${existingSale.id}`, {
          method: 'DELETE',
          keepalive: true,
        }).catch(() => {});
      }
      return null;
    }

    // No crear filas en $0 mientras la orden aún no tiene presupuesto ni pago; en cuanto tenga monto o abono se sincroniza
    if (!existingSale && totalUSD <= 0 && paySummary.paidUSD <= 0) {
      return null;
    }

    const syncedSale = buildSaleFromWorkshopOrder(order, existingSale);
    reconciledWorkshopOrderSigRef.current.set(order.id, getWorkshopSaleSyncSignature(syncedSale));
    markSalePendingSync(syncedSale.id);

    const nextSalesList = (
      existingSale
        ? salesRef.current.map((s) => (s.id === existingSale.id ? syncedSale : s))
        : [syncedSale, ...salesRef.current.filter((s) => s.id !== syncedSale.id)]
    ).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    salesRef.current = nextSalesList;
    setSales(nextSalesList);

    try {
      if (salesHistoryLoadedRef.current) {
        idbSet(IDB_CACHE_KEYS.SALES, nextSalesList).catch(() => {});
      } else {
        idbAppendSale(syncedSale).catch(() => {});
      }
    } catch {}

    syncSaleWithRetry(syncedSale);
    return syncedSale;
  };

  const mirrorSalePaymentToLinkedServiceOrder = (
    updatedSale: Sale,
    paymentRecord: CreditPaymentRecord
  ) => {
    if (!updatedSale.serviceOrderId) return;
    const existingOrder = serviceOrdersRef.current.find((o) => o.id === updatedSale.serviceOrderId);
    if (!existingOrder) return;

    const existingPayments = Array.isArray(existingOrder.payments) ? existingOrder.payments : [];
    if (existingPayments.some((p) => p.id === paymentRecord.id)) return;

    const rate = paymentRecord.bcvRate || existingOrder.bcvRate || settingsRef.current.bcvRate || 1;
    const orderPaymentRecord: ServiceOrderPaymentRecord = {
      id: paymentRecord.id,
      date: paymentRecord.date,
      amountUSD: paymentRecord.amountUSD,
      amountBs: paymentRecord.amountBs,
      currencyMode: paymentRecord.currencyMode,
      bcvRate: rate,
      paymentMethod: paymentRecord.paymentMethod,
      pagoMovilAccount: paymentRecord.pagoMovilAccount,
      treasuryAccountId: paymentRecord.treasuryAccountId,
      treasuryAccountName: paymentRecord.treasuryAccountName,
      treasuryMovementId: paymentRecord.treasuryMovementId,
      reference: paymentRecord.reference,
      notes: paymentRecord.notes || 'Abono registrado desde Base de Datos de Ventas / CxC',
    };

    const nextPayments = [...existingPayments, orderPaymentRecord];
    const nextPaidUSD =
      Math.round(nextPayments.reduce((sum, p) => sum + (Number(p.amountUSD) || 0), 0) * 100) / 100;
    const nextPaidBs =
      Math.round(nextPayments.reduce((sum, p) => sum + (Number(p.amountBs) || 0), 0) * 100) / 100;
    const isPaidFull =
      updatedSale.creditStatus === 'PAGADO' ||
      (existingOrder.totalCost > 0 && nextPaidUSD >= existingOrder.totalCost - 0.02);
    const nextStatus: ServiceOrderPaymentStatus = isPaidFull
      ? 'PAGADO'
      : nextPaidUSD > 0.009
      ? 'ABONO'
      : 'PENDIENTE';

    const updatedOrder: ServiceOrder = {
      ...existingOrder,
      paymentStatus: nextStatus,
      paidAmountUSD: nextPaidUSD,
      paidAmountBs: nextPaidBs,
      payments: nextPayments,
      updatedAt: new Date().toISOString(),
    };

    pendingSyncServiceOrderIdsRef.current.add(updatedOrder.id);
    const nextOrdersList = serviceOrdersRef.current.map((o) =>
      o.id === updatedOrder.id ? updatedOrder : o
    );
    serviceOrdersRef.current = nextOrdersList;
    setServiceOrders(nextOrdersList);
    try {
      idbSet(IDB_CACHE_KEYS.SERVICE_ORDERS, nextOrdersList).catch(() => {});
    } catch {}
    syncServiceOrderToFirestore(updatedOrder)
      .then(() => pendingSyncServiceOrderIdsRef.current.delete(updatedOrder.id))
      .catch((err) => console.warn('Firestore mirrored order payment sync error:', err));
  };

  // Backfill y reconciliación automática (máximo 1 escritura por cambio real):
  // Refleja en Base de Datos de Ventas todos los trabajos de Taller de Mecánica y Tapicería
  useEffect(() => {
    if (!isStaff || !isSalesHistoryLoaded) return;
    if (serviceOrders.length === 0) return;

    const deletedSalesSet = new Set(deletedIdsRef.current.sales);
    const existingById = new Map<string, Sale>();
    const existingByOrderId = new Map<string, Sale>();
    for (const s of salesRef.current) {
      existingById.set(s.id, s);
      if (s.serviceOrderId) {
        existingByOrderId.set(s.serviceOrderId, s);
      }
    }

    const touchedSales: Sale[] = [];
    const warrantySalesToRemove: Sale[] = [];
    for (const order of serviceOrders) {
      if (!order || order.sourceSaleId || DEMO_SERVICE_ORDER_IDS.has(order.id)) continue;
      const saleId = `sale-srv-${order.id}`;
      if (deletedSalesSet.has(saleId)) continue;

      const existingSale = existingById.get(saleId) || existingByOrderId.get(order.id);
      const rate = order.bcvRate || existingSale?.bcvRate || settingsRef.current.bcvRate || 1;
      const paySummary = getServiceOrderPaymentSummary(order, rate);
      const totalUSD = Math.max(0, Math.round((Number(order.totalCost) || 0) * 100) / 100);

      // Si es garantía y no tiene pago registrado, retirar cualquier cuenta por cobrar / venta sincronizada existente
      if (order.isWarranty && paySummary.paidUSD <= 0.009) {
        reconciledWorkshopOrderSigRef.current.delete(order.id);
        if (existingSale) {
          warrantySalesToRemove.push(existingSale);
        }
        continue;
      }

      if (!existingSale && totalUSD <= 0 && paySummary.paidUSD <= 0) continue;

      const candidate = buildSaleFromWorkshopOrder(order, existingSale);
      const candidateSig = getWorkshopSaleSyncSignature(candidate);
      if (reconciledWorkshopOrderSigRef.current.get(order.id) === candidateSig) continue;

      const needsSync =
        !existingSale || getWorkshopSaleSyncSignature(existingSale) !== candidateSig;

      reconciledWorkshopOrderSigRef.current.set(order.id, candidateSig);
      if (!needsSync) continue;

      markSalePendingSync(candidate.id);
      touchedSales.push(candidate);
    }

    if (touchedSales.length === 0 && warrantySalesToRemove.length === 0) return;

    const removeIds = new Set(warrantySalesToRemove.map((s) => s.id));
    const touchedById = new Map<string, Sale>(touchedSales.map((s) => [s.id, s]));
    const mergedMap = new Map<string, Sale>();
    for (const s of salesRef.current) {
      if (removeIds.has(s.id)) continue;
      mergedMap.set(s.id, touchedById.get(s.id) || s);
    }
    for (const s of touchedSales) {
      if (removeIds.has(s.id)) continue;
      mergedMap.set(s.id, s);
    }

    const mergedSales = Array.from(mergedMap.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    salesRef.current = mergedSales;
    setSales(mergedSales);
    try {
      idbSet(IDB_CACHE_KEYS.SALES, mergedSales).catch(() => {});
    } catch {}

    warrantySalesToRemove.forEach((sale) => {
      clearSalePendingSync(sale.id);
      removeSaleFromFirestore(sale.id).catch((err) =>
        console.warn('Firestore cleanup warranty sale error:', err)
      );
      fetch(`/api/sales/${sale.id}`, {
        method: 'DELETE',
        keepalive: true,
      }).catch(() => {});
    });

    touchedSales.forEach((sale) => {
      syncSaleWithRetry(sale);
    });
  }, [isStaff, isSalesHistoryLoaded, isWorkshopOrdersLoaded, serviceOrders]);

  // Limpieza adicional si una venta sincronizada de una orden de garantía sin pago llega después desde Firestore
  const staleWarrantySyncedSaleIdsKey = useMemo(() => {
    if (!isStaff || !isSalesHistoryLoaded || warrantyServiceOrderIds.size === 0) return '';
    const orderById = new Map(serviceOrders.map((o) => [o.id, o]));
    return sales
      .filter((s) => {
        const oid =
          s.serviceOrderId ||
          (s.id.startsWith('sale-srv-') ? s.id.slice('sale-srv-'.length) : '');
        if (!oid || !warrantyServiceOrderIds.has(oid)) return false;
        const ord = orderById.get(oid);
        if (!ord || !ord.isWarranty) return false;
        const paySummary = getServiceOrderPaymentSummary(
          ord,
          ord.bcvRate || s.bcvRate || settingsRef.current.bcvRate || 1
        );
        return paySummary.paidUSD <= 0.009;
      })
      .map((s) => s.id)
      .sort()
      .join(',');
  }, [isStaff, isSalesHistoryLoaded, sales, serviceOrders, warrantyServiceOrderIds]);

  useEffect(() => {
    if (!staleWarrantySyncedSaleIdsKey) return;
    const ids = staleWarrantySyncedSaleIdsKey.split(',').filter(Boolean);
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const nextSales = salesRef.current.filter((s) => !idSet.has(s.id));
    salesRef.current = nextSales;
    setSales(nextSales);
    try {
      idbSet(IDB_CACHE_KEYS.SALES, nextSales).catch(() => {});
    } catch {}
    ids.forEach((id) => {
      clearSalePendingSync(id);
      removeSaleFromFirestore(id).catch((err) =>
        console.warn('Firestore cleanup stale warranty sale error:', err)
      );
      fetch(`/api/sales/${id}`, {
        method: 'DELETE',
        keepalive: true,
      }).catch(() => {});
    });
  }, [staleWarrantySyncedSaleIdsKey]);

  // Workshop Service Orders
  const createServiceOrder = (
    orderData: Omit<ServiceOrder, 'id' | 'orderNumber' | 'createdAt' | 'updatedAt'> & {
      customerCity?: string;
      customerAddress?: string;
      initialPayment?: {
        mode: 'PENDIENTE' | 'ABONO' | 'PAGADO';
        amountUSD?: number;
        amountBs?: number;
        currencyMode?: PaymentCurrencyMode;
        paymentMethod: PaymentMethod;
        pagoMovilAccount?: PagoMovilAccountOption;
        explicitTreasuryAccountId?: string;
        reference?: string;
        notes?: string;
        syncToTreasury?: boolean;
      };
    }
  ): ServiceOrder => {
    const { customerCity, customerAddress, initialPayment, ...serviceOrderFields } = orderData;
    const customer = ensureCustomer(
      serviceOrderFields.customerName,
      serviceOrderFields.customerPhone,
      serviceOrderFields.customerDocument,
      undefined,
      customerCity,
      serviceOrderFields.customerId,
      customerAddress
    );

    if (serviceOrderFields.partsUsed && serviceOrderFields.partsUsed.length > 0) {
      setProducts((prevProducts) => {
        const touched: Product[] = [];
        const next = prevProducts.map((prod) => {
          if (!productTracksInventory(prod)) return prod;
          const totalUsedQty = serviceOrderFields.partsUsed
            .filter((item) => item.productId === prod.id || (prod.sku && item.sku === prod.sku))
            .reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
          if (totalUsedQty > 0) {
            const updatedStock = Math.max(0, prod.stock - totalUsedQty);
            const updatedProd = { ...prod, stock: updatedStock };
            touched.push(updatedProd);
            return updatedProd;
          }
          return prod;
        });
        queueMicrotask(() => {
          touched.forEach((p) => syncProductToFirestore(p).catch(() => {}));
        });
        return next;
      });
    }

    const year = new Date().getFullYear();
    const orderId = `ord-${Date.now()}`;
    const orderNum = `ORD-${year}-${String(serviceOrders.length + 1).padStart(4, '0')}`;
    const rate = settingsRef.current.bcvRate || settings.bcvRate;
    const totalCostUSD = Math.max(0, Math.round((Number(serviceOrderFields.totalCost) || 0) * 100) / 100);
    const totalCostBs = Math.round(totalCostUSD * rate * 100) / 100;

    let paymentStatus: ServiceOrderPaymentStatus = serviceOrderFields.paymentStatus || 'PENDIENTE';
    let paidAmountUSD = Number(serviceOrderFields.paidAmountUSD) || 0;
    let paidAmountBs = Number(serviceOrderFields.paidAmountBs) || 0;
    let payments: ServiceOrderPaymentRecord[] = Array.isArray(serviceOrderFields.payments)
      ? [...serviceOrderFields.payments]
      : [];

    if (initialPayment && initialPayment.mode !== 'PENDIENTE') {
      const isFull = initialPayment.mode === 'PAGADO';
      const explicitInitUSD = Number(initialPayment.amountUSD);
      const rawUSD =
        !Number.isNaN(explicitInitUSD) && explicitInitUSD > 0
          ? Math.round(explicitInitUSD * 100) / 100
          : isFull
            ? totalCostUSD
            : 0;
      const explicitBs = Number(initialPayment.amountBs);
      const rawBs =
        !Number.isNaN(explicitBs) && explicitBs > 0
          ? Math.round(explicitBs * 100) / 100
          : isFull && rawUSD === totalCostUSD
            ? totalCostBs
            : Math.round(rawUSD * rate * 100) / 100;

      if (rawUSD > 0) {
        const resolvedPagoMovilAccount: PagoMovilAccountOption | undefined =
          initialPayment.paymentMethod === 'Pago Móvil'
            ? initialPayment.pagoMovilAccount || 'BANESCO_PERSONAL'
            : undefined;
        const resolvedCurrencyMode: PaymentCurrencyMode =
          initialPayment.currencyMode ||
          (initialPayment.paymentMethod === 'Pago Móvil' ||
          initialPayment.paymentMethod === 'Efectivo Bs' ||
          initialPayment.paymentMethod === 'Punto de Venta (Bs)' ||
          initialPayment.paymentMethod === 'Transferencia Bancaria Bs'
            ? 'BS'
            : 'USD');

        const treasuryIncome =
          initialPayment.syncToTreasury !== false
            ? recordAutomaticSaleIncomeInTreasury({
                saleId: orderId,
                invoiceNumber: orderNum,
                customerName: customer.name,
                amountUSD: rawUSD,
                amountBs: rawBs,
                bcvRate: rate,
                paymentMethod: initialPayment.paymentMethod,
                pagoMovilAccount: resolvedPagoMovilAccount,
                explicitAccountId: initialPayment.explicitTreasuryAccountId,
                category: 'Servicios de Taller',
                reference: initialPayment.reference || orderNum,
                notes:
                  initialPayment.notes ||
                  (isFull
                    ? `Pago total orden ${orderNum} (${serviceOrderFields.entryType === 'ASIENTO' ? 'Tapicería / Asiento' : serviceOrderFields.serviceType})`
                    : `Abono inicial orden ${orderNum} (${serviceOrderFields.entryType === 'ASIENTO' ? 'Tapicería / Asiento' : serviceOrderFields.serviceType})`),
              })
            : null;

        const record: ServiceOrderPaymentRecord = {
          id: `ordpay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: new Date().toISOString(),
          amountUSD: rawUSD,
          amountBs: rawBs,
          currencyMode: resolvedCurrencyMode,
          bcvRate: rate,
          paymentMethod: initialPayment.paymentMethod,
          pagoMovilAccount: resolvedPagoMovilAccount,
          treasuryAccountId: treasuryIncome?.account.id,
          treasuryAccountName: treasuryIncome?.account.name,
          treasuryMovementId: treasuryIncome?.movement.id,
          reference: initialPayment.reference?.trim() || undefined,
          notes:
            initialPayment.notes?.trim() ||
            (isFull ? 'Pago total al ingresar la orden' : 'Abono inicial al ingresar la orden'),
        };

        payments = [record];
        paidAmountUSD = rawUSD;
        paidAmountBs = rawBs;
        paymentStatus =
          isFull || (totalCostUSD > 0 && paidAmountUSD >= totalCostUSD - 0.02)
            ? 'PAGADO'
            : 'ABONO';
      } else if (isFull) {
        paymentStatus = 'PAGADO';
        paidAmountUSD = totalCostUSD;
        paidAmountBs = totalCostBs;
      }
    }

    // Registrar / actualizar automáticamente la motocicleta en la ficha del cliente
    let linkedMotorcycleId = serviceOrderFields.motorcycleId;
    if (
      serviceOrderFields.entryType !== 'ASIENTO' &&
      serviceOrderFields.entryType !== 'FORRO' &&
      serviceOrderFields.motorcycle &&
      isRealMotorcyclePlate(serviceOrderFields.motorcycle.plate)
    ) {
      const savedMoto = upsertCustomerMotorcycle(customer.id, {
        id: serviceOrderFields.motorcycleId,
        plate: serviceOrderFields.motorcycle.plate,
        brand: serviceOrderFields.motorcycle.brand,
        model: serviceOrderFields.motorcycle.model,
        year: serviceOrderFields.motorcycle.year,
        color: serviceOrderFields.motorcycle.color,
        mileage: serviceOrderFields.motorcycle.mileage,
        serialChassis: serviceOrderFields.motorcycle.serialChassis,
        serialEngine: serviceOrderFields.motorcycle.serialEngine,
      });
      if (savedMoto) {
        linkedMotorcycleId = savedMoto.id;
      }
    }

    const newOrder: ServiceOrder = {
      ...serviceOrderFields,
      id: orderId,
      orderNumber: orderNum,
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: serviceOrderFields.customerPhone.trim() || customer.phone,
      customerDocument:
        (serviceOrderFields.customerDocument && serviceOrderFields.customerDocument.trim()) ||
        customer.documentId ||
        undefined,
      motorcycleId: linkedMotorcycleId,
      bcvRate: rate,
      totalCost: totalCostUSD,
      totalCostBs,
      paymentStatus,
      paidAmountUSD,
      paidAmountBs,
      payments,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    pendingSyncServiceOrderIdsRef.current.add(newOrder.id);
    const nextOrdersList = [newOrder, ...serviceOrdersRef.current];
    serviceOrdersRef.current = nextOrdersList;
    setServiceOrders(nextOrdersList);
    try {
      idbSet(IDB_CACHE_KEYS.SERVICE_ORDERS, nextOrdersList).catch(() => {});
    } catch {}
    syncServiceOrderToFirestore(newOrder)
      .then(() => pendingSyncServiceOrderIdsRef.current.delete(newOrder.id))
      .catch((err) => console.warn('Firestore service order sync error:', err));

    const enteredOrderPhone = serviceOrderFields.customerPhone.trim();
    if (
      !isGenericWalkInName(customer.name) &&
      enteredOrderPhone &&
      enteredOrderPhone !== 'N/A' &&
      normalizePhoneKey(enteredOrderPhone) !== '' &&
      normalizePhoneKey(enteredOrderPhone) !== normalizePhoneKey(customer.phone)
    ) {
      updateCustomer(customer.id, { phone: enteredOrderPhone });
    }

    if (newOrder.coverFabricationLabor) {
      queueMicrotask(() => {
        syncCoverFabricationLaborCommissionsForOrder(newOrder);
      });
    }

    if (newOrder.status === 'CULMINADA' || newOrder.status === 'ENTREGADA') {
      queueMicrotask(() => {
        autoSyncServiceOrderCommissionIfMatched(newOrder);
      });
    }

    if (!newOrder.sourceSaleId) {
      syncWorkshopOrderToSale(newOrder, { allowRecreateDeleted: true });
    }

    return newOrder;
  };

  const updateServiceOrderStatus = (
    id: string,
    newStatus: ServiceOrderStatus,
    notes?: string
  ): ServiceOrder | undefined => {
    const existing = serviceOrdersRef.current.find((o) => o.id === id);
    if (!existing) return undefined;

    const nextNotes = notes
      ? `${existing.notes || ''}\n[${new Date().toLocaleTimeString('es-VE')}]: ${notes}`.trim()
      : existing.notes;
    const updatedOrder: ServiceOrder = {
      ...existing,
      status: newStatus,
      updatedAt: new Date().toISOString(),
      ...(nextNotes !== undefined ? { notes: nextNotes } : {}),
    };

    pendingSyncServiceOrderIdsRef.current.add(updatedOrder.id);
    const nextList = serviceOrdersRef.current.map((order) =>
      order.id === id ? updatedOrder : order
    );
    serviceOrdersRef.current = nextList;
    setServiceOrders(nextList);
    try {
      idbSet(IDB_CACHE_KEYS.SERVICE_ORDERS, nextList).catch(() => {});
    } catch {}
    syncServiceOrderToFirestore(updatedOrder)
      .then(() => pendingSyncServiceOrderIdsRef.current.delete(updatedOrder.id))
      .catch(() => {});

    if (newStatus === 'CULMINADA' || newStatus === 'ENTREGADA') {
      queueMicrotask(() => {
        autoSyncServiceOrderCommissionIfMatched(updatedOrder);
      });
    }

    syncWorkshopOrderToSale(updatedOrder);

    return updatedOrder;
  };

  const updateServiceOrder = (
    id: string,
    updates: Partial<ServiceOrder> & { customerCity?: string; customerAddress?: string }
  ): ServiceOrder | undefined => {
    const { customerCity, customerAddress, ...cleanUpdates } = updates;
    const existingOrder = serviceOrdersRef.current.find((o) => o.id === id);
    if (!existingOrder) return undefined;

    const incomingName =
      cleanUpdates.customerName !== undefined ? cleanUpdates.customerName.trim() : undefined;
    const incomingPhone =
      cleanUpdates.customerPhone !== undefined ? cleanUpdates.customerPhone.trim() : undefined;
    const incomingDoc =
      cleanUpdates.customerDocument !== undefined
        ? cleanUpdates.customerDocument.trim()
        : undefined;

    let resolvedCustomer: Customer | undefined;
    if (
      incomingName !== undefined ||
      incomingPhone !== undefined ||
      incomingDoc !== undefined ||
      cleanUpdates.customerId !== undefined
    ) {
      resolvedCustomer = ensureCustomer(
        incomingName ?? existingOrder.customerName,
        incomingPhone ?? existingOrder.customerPhone,
        incomingDoc !== undefined ? incomingDoc : existingOrder.customerDocument,
        undefined,
        customerCity,
        cleanUpdates.customerId !== undefined && cleanUpdates.customerId !== ''
          ? cleanUpdates.customerId
          : existingOrder.customerId,
        customerAddress
      );
    }

    // Check if partsUsed changed to sync inventory stock
    if (cleanUpdates.partsUsed) {
      const oldParts = existingOrder.partsUsed || [];
      const newParts = cleanUpdates.partsUsed || [];

      const oldQtyMap = new Map<string, number>();
      oldParts.forEach((p) => {
        if (p.productId) {
          oldQtyMap.set(p.productId, (oldQtyMap.get(p.productId) || 0) + p.quantity);
        }
      });

      const newQtyMap = new Map<string, number>();
      newParts.forEach((p) => {
        if (p.productId) {
          newQtyMap.set(p.productId, (newQtyMap.get(p.productId) || 0) + p.quantity);
        }
      });

      const allProductIds = new Set([...oldQtyMap.keys(), ...newQtyMap.keys()]);
      allProductIds.forEach((prodId) => {
        const oldQty = oldQtyMap.get(prodId) || 0;
        const newQty = newQtyMap.get(prodId) || 0;
        const delta = newQty - oldQty;
        if (delta !== 0) {
          adjustStock(prodId, -delta);
        }
      });
    }

    const currentRate = cleanUpdates.bcvRate || existingOrder.bcvRate || settingsRef.current.bcvRate;
    const currentTotal =
      cleanUpdates.totalCost !== undefined ? cleanUpdates.totalCost : existingOrder.totalCost;
    const currentTotalBs =
      cleanUpdates.totalCostBs !== undefined ? cleanUpdates.totalCostBs : currentTotal * currentRate;

    const incomingPhoneValid =
      incomingPhone !== undefined && incomingPhone !== '' && incomingPhone !== 'N/A';
    const resolvedPhone =
      incomingPhone !== undefined
        ? incomingPhoneValid
          ? incomingPhone
          : resolvedCustomer?.phone && resolvedCustomer.phone !== 'N/A'
            ? resolvedCustomer.phone
            : existingOrder.customerPhone
        : existingOrder.customerPhone;
    const resolvedName =
      incomingName && incomingName.length > 0
        ? incomingName
        : resolvedCustomer?.name || existingOrder.customerName;
    const resolvedDoc =
      incomingDoc !== undefined
        ? incomingDoc || resolvedCustomer?.documentId || undefined
        : existingOrder.customerDocument;

    const mergedDraft: ServiceOrder = {
      ...existingOrder,
      ...cleanUpdates,
      customerId: resolvedCustomer
        ? resolvedCustomer.id
        : cleanUpdates.customerId || existingOrder.customerId,
      customerName: resolvedName,
      customerPhone: resolvedPhone,
      customerDocument: resolvedDoc,
      bcvRate: currentRate,
      totalCost: currentTotal,
      totalCostBs: currentTotalBs,
      updatedAt: new Date().toISOString(),
    };

    // Reconcile paymentStatus if totalCost changed and payments exist (unless explicitly set)
    if (
      cleanUpdates.paymentStatus === undefined &&
      (mergedDraft.payments?.length || (mergedDraft.paidAmountUSD || 0) > 0)
    ) {
      const summary = getServiceOrderPaymentSummary(mergedDraft, currentRate);
      mergedDraft.paymentStatus = summary.paymentStatus;
      mergedDraft.paidAmountUSD = summary.paidUSD;
      mergedDraft.paidAmountBs = summary.paidBs;
    }

    // Sincronizar también datos actualizados de la motocicleta con la ficha del cliente
    if (
      mergedDraft.entryType !== 'ASIENTO' &&
      mergedDraft.customerId &&
      mergedDraft.motorcycle &&
      isRealMotorcyclePlate(mergedDraft.motorcycle.plate)
    ) {
      const savedMoto = upsertCustomerMotorcycle(mergedDraft.customerId, {
        id: mergedDraft.motorcycleId,
        plate: mergedDraft.motorcycle.plate,
        brand: mergedDraft.motorcycle.brand,
        model: mergedDraft.motorcycle.model,
        year: mergedDraft.motorcycle.year,
        color: mergedDraft.motorcycle.color,
        mileage: mergedDraft.motorcycle.mileage,
        serialChassis: mergedDraft.motorcycle.serialChassis,
        serialEngine: mergedDraft.motorcycle.serialEngine,
      });
      if (savedMoto) {
        mergedDraft.motorcycleId = savedMoto.id;
      }
    }

    pendingSyncServiceOrderIdsRef.current.add(mergedDraft.id);
    const nextOrdersList = serviceOrdersRef.current.map((order) =>
      order.id === id ? mergedDraft : order
    );
    serviceOrdersRef.current = nextOrdersList;
    setServiceOrders(nextOrdersList);
    try {
      idbSet(IDB_CACHE_KEYS.SERVICE_ORDERS, nextOrdersList).catch(() => {});
    } catch {}
    syncServiceOrderToFirestore(mergedDraft)
      .then(() => pendingSyncServiceOrderIdsRef.current.delete(mergedDraft.id))
      .catch((err) => console.warn('Firestore service order update sync error:', err));

    // Si se editó el teléfono/documento/ciudad/dirección del cliente desde la orden, actualizar también su ficha de cliente (y sus demás órdenes)
    if (resolvedCustomer && !isGenericWalkInName(resolvedCustomer.name)) {
      const customerContactUpdates: Partial<Customer> = {};
      if (
        incomingPhone &&
        normalizePhoneKey(incomingPhone) !== '' &&
        normalizePhoneKey(incomingPhone) !== normalizePhoneKey(resolvedCustomer.phone)
      ) {
        customerContactUpdates.phone = incomingPhone;
      }
      if (
        incomingDoc &&
        normalizeDocumentKey(incomingDoc) !== '' &&
        normalizeDocumentKey(incomingDoc) !== normalizeDocumentKey(resolvedCustomer.documentId)
      ) {
        customerContactUpdates.documentId = incomingDoc.toUpperCase();
      }
      if (customerCity && customerCity.trim() && customerCity.trim() !== (resolvedCustomer.city || '').trim()) {
        customerContactUpdates.city = customerCity.trim();
      }
      if (
        customerAddress &&
        customerAddress.trim() &&
        customerAddress.trim() !== (resolvedCustomer.address || '').trim()
      ) {
        customerContactUpdates.address = customerAddress.trim();
      }
      if (Object.keys(customerContactUpdates).length > 0) {
        updateCustomer(resolvedCustomer.id, customerContactUpdates);
      }
    }

    if (
      'coverFabricationLabor' in cleanUpdates ||
      mergedDraft.coverFabricationLabor
    ) {
      queueMicrotask(() => {
        syncCoverFabricationLaborCommissionsForOrder(mergedDraft);
      });
    }

    if (mergedDraft.status === 'CULMINADA' || mergedDraft.status === 'ENTREGADA') {
      queueMicrotask(() => {
        autoSyncServiceOrderCommissionIfMatched(mergedDraft);
      });
    }

    syncWorkshopOrderToSale(mergedDraft, {
      allowRecreateDeleted: Boolean(existingOrder.isWarranty) && cleanUpdates.isWarranty === false,
    });

    return mergedDraft;
  };

  const recordServiceOrderPayment = (
    orderId: string,
    payment: {
      amountUSD: number;
      amountBs?: number;
      currencyMode?: PaymentCurrencyMode;
      paymentMethod: PaymentMethod;
      pagoMovilAccount?: PagoMovilAccountOption;
      explicitTreasuryAccountId?: string;
      reference?: string;
      notes?: string;
      syncToTreasury?: boolean;
      markAsFullPayment?: boolean;
    }
  ): { updatedOrder: ServiceOrder; paymentRecord: ServiceOrderPaymentRecord } | null => {
    const existing = serviceOrdersRef.current.find((o) => o.id === orderId);
    if (!existing) return null;

    const rate = settingsRef.current.bcvRate || existing.bcvRate || 1;
    const prevSummary = getServiceOrderPaymentSummary(existing, rate);
    const cleanUSD = Math.max(0, Math.round((Number(payment.amountUSD) || 0) * 100) / 100);
    const explicitBs = Number(payment.amountBs);
    const cleanBs =
      !Number.isNaN(explicitBs) && explicitBs > 0
        ? Math.round(explicitBs * 100) / 100
        : Math.round(cleanUSD * rate * 100) / 100;

    const resolvedPagoMovilAccount: PagoMovilAccountOption | undefined =
      payment.paymentMethod === 'Pago Móvil'
        ? payment.pagoMovilAccount || 'BANESCO_PERSONAL'
        : undefined;

    const resolvedCurrencyMode: PaymentCurrencyMode =
      payment.currencyMode ||
      (payment.paymentMethod === 'Pago Móvil' ||
      payment.paymentMethod === 'Efectivo Bs' ||
      payment.paymentMethod === 'Punto de Venta (Bs)' ||
      payment.paymentMethod === 'Transferencia Bancaria Bs'
        ? 'BS'
        : 'USD');

    const treasuryIncome =
      cleanUSD > 0 && payment.syncToTreasury !== false
        ? recordAutomaticSaleIncomeInTreasury({
            saleId: existing.id,
            invoiceNumber: existing.orderNumber,
            customerName: existing.customerName,
            amountUSD: cleanUSD,
            amountBs: cleanBs,
            bcvRate: rate,
            paymentMethod: payment.paymentMethod,
            pagoMovilAccount: resolvedPagoMovilAccount,
            explicitAccountId: payment.explicitTreasuryAccountId,
            category: 'Servicios de Taller',
            reference: payment.reference?.trim() || existing.orderNumber,
            notes:
              payment.notes?.trim() ||
              `${payment.markAsFullPayment ? 'Pago total' : 'Abono'} orden ${existing.orderNumber} (${existing.entryType === 'ASIENTO' ? 'Tapicería / Asiento' : existing.serviceType})`,
          })
        : null;

    const paymentRecord: ServiceOrderPaymentRecord = {
      id: `ordpay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: new Date().toISOString(),
      amountUSD: cleanUSD,
      amountBs: cleanBs,
      currencyMode: resolvedCurrencyMode,
      bcvRate: rate,
      paymentMethod: payment.paymentMethod,
      pagoMovilAccount: resolvedPagoMovilAccount,
      treasuryAccountId: treasuryIncome?.account.id,
      treasuryAccountName: treasuryIncome?.account.name,
      treasuryMovementId: treasuryIncome?.movement.id,
      reference: payment.reference?.trim() || undefined,
      notes: payment.notes?.trim() || undefined,
    };

    const existingPayments = Array.isArray(existing.payments) ? existing.payments : [];
    const nextPayments = cleanUSD > 0 ? [...existingPayments, paymentRecord] : existingPayments;
    const nextPaidUSD =
      cleanUSD > 0
        ? Math.round((prevSummary.paidUSD + cleanUSD) * 100) / 100
        : payment.markAsFullPayment
        ? existing.totalCost
        : prevSummary.paidUSD;
    const nextPaidBs =
      cleanUSD > 0
        ? Math.round((prevSummary.paidBs + cleanBs) * 100) / 100
        : payment.markAsFullPayment
        ? existing.totalCostBs || Math.round(existing.totalCost * rate * 100) / 100
        : prevSummary.paidBs;

    const isPaidFull =
      Boolean(payment.markAsFullPayment) ||
      (existing.totalCost > 0 && nextPaidUSD >= existing.totalCost - 0.02);

    const nextStatus: ServiceOrderPaymentStatus = isPaidFull
      ? 'PAGADO'
      : nextPaidUSD > 0.009
      ? 'ABONO'
      : 'PENDIENTE';

    const updatedOrder: ServiceOrder = {
      ...existing,
      paymentStatus: nextStatus,
      paidAmountUSD: nextPaidUSD,
      paidAmountBs: nextPaidBs,
      payments: nextPayments,
      updatedAt: new Date().toISOString(),
    };

    const nextList = serviceOrdersRef.current.map((o) => (o.id === orderId ? updatedOrder : o));
    serviceOrdersRef.current = nextList;
    setServiceOrders(nextList);
    try {
      idbSet(IDB_CACHE_KEYS.SERVICE_ORDERS, nextList).catch(() => {});
    } catch {}
    syncServiceOrderToFirestore(updatedOrder).catch((err) =>
      console.warn('Firestore service order payment sync error:', err)
    );

    syncWorkshopOrderToSale(updatedOrder);

    return { updatedOrder, paymentRecord };
  };

  const deleteServiceOrderPayment = (orderId: string, paymentId: string): ServiceOrder | undefined => {
    const existing = serviceOrdersRef.current.find((o) => o.id === orderId);
    if (!existing) return undefined;

    const existingPayments = Array.isArray(existing.payments) ? existing.payments : [];
    const targetPayment = existingPayments.find((p) => p.id === paymentId);
    if (targetPayment?.treasuryMovementId) {
      deleteTreasuryMovement(targetPayment.treasuryMovementId, true);
    }

    const nextPayments = existingPayments.filter((p) => p.id !== paymentId);
    const activePayments = nextPayments.filter(
      (p) => !(p.destination === 'TECNICO_DEUDA_USD' && p.directCollection?.reversedAt)
    );
    const nextPaidUSD = Math.round(activePayments.reduce((s, p) => s + (Number(p.amountUSD) || 0), 0) * 100) / 100;
    const nextPaidBs = Math.round(activePayments.reduce((s, p) => s + (Number(p.amountBs) || 0), 0) * 100) / 100;
    const nextStatus: ServiceOrderPaymentStatus =
      existing.totalCost > 0 && nextPaidUSD >= existing.totalCost - 0.02
        ? 'PAGADO'
        : nextPaidUSD > 0.009
        ? 'ABONO'
        : 'PENDIENTE';

    const updatedOrder: ServiceOrder = {
      ...existing,
      paymentStatus: nextStatus,
      paidAmountUSD: nextPaidUSD,
      paidAmountBs: nextPaidBs,
      payments: nextPayments,
      updatedAt: new Date().toISOString(),
    };

    const nextList = serviceOrdersRef.current.map((o) => (o.id === orderId ? updatedOrder : o));
    serviceOrdersRef.current = nextList;
    setServiceOrders(nextList);
    try {
      idbSet(IDB_CACHE_KEYS.SERVICE_ORDERS, nextList).catch(() => {});
    } catch {}
    syncServiceOrderToFirestore(updatedOrder).catch((err) =>
      console.warn('Firestore service order payment delete sync error:', err)
    );

    syncWorkshopOrderToSale(updatedOrder);

    return updatedOrder;
  };

  const persistUpdatedServiceOrder = (updatedOrder: ServiceOrder) => {
    const nextList = serviceOrdersRef.current.map((o) =>
      o.id === updatedOrder.id ? updatedOrder : o
    );
    serviceOrdersRef.current = nextList;
    setServiceOrders(nextList);
    try {
      idbSet(IDB_CACHE_KEYS.SERVICE_ORDERS, nextList).catch(() => {});
    } catch {}
    syncServiceOrderToFirestore(updatedOrder).catch((err) =>
      console.warn('Firestore service order direct collection sync error:', err)
    );
    syncWorkshopOrderToSale(updatedOrder);
  };

  const cleanupTreasuryMovementsForDirectPayment = (
    order: ServiceOrder,
    payment: ServiceOrderPaymentRecord,
    allPaymentsOverride?: ServiceOrderPaymentRecord[]
  ): string[] => {
    const removedIds: string[] = [];
    const seen = new Set<string>();
    const allPayments = allPaymentsOverride || (Array.isArray(order.payments) ? order.payments : []);
    const activeBusinessMovIds = new Set(
      allPayments
        .filter(
          (p) =>
            p.id !== payment.id &&
            p.destination !== 'TECNICO_DEUDA_USD' &&
            Boolean(p.treasuryMovementId)
        )
        .map((p) => p.treasuryMovementId as string)
    );

    const removeIfSafe = (movId: string) => {
      if (!movId || seen.has(movId) || activeBusinessMovIds.has(movId)) return;
      const mov = treasuryMovementsRef.current.find((m) => m.id === movId);
      if (!mov) return;
      if (mov.category === 'Cobros de Taller / Deuda Técnico') return;
      if (mov.type !== 'INGRESO') return;
      seen.add(movId);
      removedIds.push(movId);
      deleteTreasuryMovement(movId, true);
    };

    if (payment.treasuryMovementId) {
      removeIfSafe(payment.treasuryMovementId);
    }

    const payAmountUSD = Number(payment.amountUSD) || 0;
    if (payAmountUSD > 0.009) {
      const deterministicSaleId = `sale-srv-${order.id}`;
      const orderNum = (order.orderNumber || '').trim();
      const matchingMovements = treasuryMovementsRef.current.filter((m) => {
        if (seen.has(m.id) || activeBusinessMovIds.has(m.id)) return false;
        if (m.type !== 'INGRESO') return false;
        if (m.category === 'Cobros de Taller / Deuda Técnico') return false;
        if (m.category !== 'Servicios de Taller') return false;
        const matchesOrder =
          m.saleId === order.id ||
          m.saleId === deterministicSaleId ||
          (Boolean(orderNum) &&
            (m.saleInvoiceNumber === orderNum ||
              (m.description || '').includes(orderNum)));
        if (!matchesOrder) return false;
        return Math.abs((Number(m.amountUSD) || 0) - payAmountUSD) <= 0.05;
      });

      if (matchingMovements.length > 0) {
        const otherBusinessSameAmountCount = allPayments.filter(
          (p) =>
            p.id !== payment.id &&
            p.destination !== 'TECNICO_DEUDA_USD' &&
            Math.abs((Number(p.amountUSD) || 0) - payAmountUSD) <= 0.05
        ).length;
        const excessCount = Math.max(0, matchingMovements.length - otherBusinessSameAmountCount);
        const candidates = [...matchingMovements].sort((a, b) => {
          const payRef = (payment.reference || '').trim();
          const aRefMatch = payRef && a.reference === payRef ? 1 : 0;
          const bRefMatch = payRef && b.reference === payRef ? 1 : 0;
          if (aRefMatch !== bRefMatch) return bRefMatch - aRefMatch;
          const payDate = (payment.date || '').slice(0, 10);
          const aDateMatch = payDate && (a.date || a.createdAt || '').slice(0, 10) === payDate ? 1 : 0;
          const bDateMatch = payDate && (b.date || b.createdAt || '').slice(0, 10) === payDate ? 1 : 0;
          return bDateMatch - aDateMatch;
        });
        for (let i = 0; i < excessCount; i++) {
          removeIfSafe(candidates[i].id);
        }
      }
    }

    return removedIds;
  };

  const reconcileDirectCollectionCommission = (params: {
    order: ServiceOrder;
    paymentId: string;
    technician: Technician;
    commissionBaseUSD: number;
    commissionMode: 'PERCENT' | 'FIXED';
    commissionRatePct: number;
    commissionAmountUSD: number;
    commissionCompensatedUSD: number;
    previousCompensatedUSD?: number;
    existingCommissionId?: string;
    collectionDate: string;
    reverseOnly?: boolean;
  }): string | undefined => {
    const prevComp = Math.max(0, Number(params.previousCompensatedUSD || 0));
    const existingComm =
      (params.existingCommissionId
        ? serviceCommissionsRef.current.find((c) => c.id === params.existingCommissionId)
        : undefined) ||
      serviceCommissionsRef.current.find(
        (c) =>
          c.serviceOrderId === params.order.id &&
          c.technicianId === params.technician.id &&
          (!c.roleTag || c.roleTag === 'GENERAL')
      );

    if (params.reverseOnly) {
      if (!existingComm) return undefined;
      const nextPaid = Math.max(
        0,
        Math.round((existingComm.paidAmountUSD - prevComp) * 100) / 100
      );
      const updatedComm: ServiceCommission = {
        ...existingComm,
        paidAmountUSD: nextPaid,
        status: computeCommissionStatus(existingComm.commissionAmountUSD, nextPaid),
        compensatedByDirectCollectionPaymentId: undefined,
        compensatedAmountUSD: undefined,
        compensatedNote: `Compensación reversada (${params.order.orderNumber})`,
        updatedAt: new Date().toISOString(),
      };
      const nextComms = serviceCommissionsRef.current.map((c) =>
        c.id === existingComm.id ? updatedComm : c
      );
      serviceCommissionsRef.current = nextComms;
      setServiceCommissions(nextComms);
      syncServiceCommissionToFirestore(updatedComm).catch(() => {});
      return existingComm.id;
    }

    const nowISO = new Date().toISOString();
    const effectiveRate =
      params.commissionMode === 'PERCENT'
        ? params.commissionRatePct
        : params.commissionBaseUSD > 0
        ? Math.min(100, Math.round((params.commissionAmountUSD / params.commissionBaseUSD) * 10000) / 100)
        : 0;

    if (existingComm) {
      const otherPaid = Math.max(0, existingComm.paidAmountUSD - prevComp);
      const isPartialOrderPayment =
        params.commissionBaseUSD > 0 &&
        existingComm.baseAmountUSD > params.commissionBaseUSD + 0.01;
      const nextBase = isPartialOrderPayment
        ? existingComm.baseAmountUSD
        : params.commissionBaseUSD;
      const nextAmount = isPartialOrderPayment
        ? Math.max(
            existingComm.commissionAmountUSD,
            Math.round((otherPaid + params.commissionCompensatedUSD) * 100) / 100
          )
        : Math.max(0, Math.round(params.commissionAmountUSD * 100) / 100);
      const nextPaid = Math.min(
        nextAmount,
        Math.round((otherPaid + params.commissionCompensatedUSD) * 100) / 100
      );
      const updatedComm: ServiceCommission = {
        ...existingComm,
        baseAmountUSD: nextBase,
        commissionRate: isPartialOrderPayment ? existingComm.commissionRate : effectiveRate,
        commissionAmountUSD: nextAmount,
        paidAmountUSD: nextPaid,
        status: computeCommissionStatus(nextAmount, nextPaid),
        compensatedByDirectCollectionPaymentId: params.paymentId,
        compensatedAmountUSD: params.commissionCompensatedUSD,
        compensatedNote: `Pagada automáticamente por cobro de mano de obra del técnico (${params.order.orderNumber}) · $${params.commissionCompensatedUSD.toFixed(2)}`,
        updatedAt: nowISO,
      };
      const nextComms = serviceCommissionsRef.current.map((c) =>
        c.id === existingComm.id ? updatedComm : c
      );
      serviceCommissionsRef.current = nextComms;
      setServiceCommissions(nextComms);
      syncServiceCommissionToFirestore(updatedComm).catch(() => {});
      return existingComm.id;
    }

    if (params.commissionAmountUSD <= 0) return undefined;

    const motoLabel = [
      params.order.motorcycle?.brand,
      params.order.motorcycle?.model,
      params.order.motorcycle?.plate && params.order.motorcycle.plate !== 'ASIENTO'
        ? `(${params.order.motorcycle.plate})`
        : '',
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    const newComm: ServiceCommission = {
      id: `comm-dc-${params.paymentId}`,
      serviceOrderId: params.order.id,
      roleTag: 'GENERAL',
      orderNumber: params.order.orderNumber,
      technicianId: params.technician.id,
      technicianName: params.technician.name,
      technicianPhone: params.technician.phone,
      motorcycleLabel: motoLabel || params.order.serviceType || 'Taller',
      customerName: params.order.customerName,
      serviceDescription: params.order.reportedIssue || params.order.serviceType || 'Servicio de taller',
      baseAmountUSD: params.commissionBaseUSD,
      commissionRate: effectiveRate,
      commissionAmountUSD: params.commissionAmountUSD,
      paidAmountUSD: Math.min(params.commissionAmountUSD, params.commissionCompensatedUSD),
      status: computeCommissionStatus(
        params.commissionAmountUSD,
        Math.min(params.commissionAmountUSD, params.commissionCompensatedUSD)
      ),
      compensatedByDirectCollectionPaymentId: params.paymentId,
      compensatedAmountUSD: params.commissionCompensatedUSD,
      compensatedNote: `Pagada automáticamente por cobro de mano de obra del técnico (${params.order.orderNumber}) · $${params.commissionCompensatedUSD.toFixed(2)}`,
      workDate: `${params.collectionDate}T12:00:00.000Z`,
      createdAt: nowISO,
    };
    const nextComms = [newComm, ...serviceCommissionsRef.current];
    serviceCommissionsRef.current = nextComms;
    setServiceCommissions(nextComms);
    syncServiceCommissionToFirestore(newComm).catch(() => {});
    return newComm.id;
  };

  const recordTechnicianDirectCollection: AppContextType['recordTechnicianDirectCollection'] = (
    orderId,
    data
  ) => {
    const existing = serviceOrdersRef.current.find((o) => o.id === orderId);
    const technician = techniciansRef.current.find((t) => t.id === data.technicianId);
    if (!existing || !technician) return null;

    const paymentConcept: ServiceOrderPaymentConcept = data.paymentConcept || 'MANO_DE_OBRA';
    const safeRate = data.rateApplied > 0 ? data.rateApplied : settingsRef.current.bcvRate || 1;
    const calc = computeDirectCollectionMath({
      collectedCurrency: data.collectedCurrency,
      collectedAmountNative: data.collectedAmountNative,
      rateApplied: safeRate,
      commissionBaseUSD: data.commissionBaseUSD,
      commissionMode: data.commissionMode,
      commissionRatePct: data.commissionRatePct,
      commissionFixedUSD: data.commissionFixedUSD,
      paymentConcept,
    });
    if (calc.collectedAmountUSD <= 0) return null;

    const nowISO = new Date().toISOString();
    const paymentId = `orddc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const amountBs =
      data.collectedCurrency === 'BS'
        ? Math.round(data.collectedAmountNative * 100) / 100
        : Math.round(calc.collectedAmountUSD * safeRate * 100) / 100;

    const linkedCommissionId =
      paymentConcept === 'REPUESTOS'
        ? undefined
        : reconcileDirectCollectionCommission({
            order: existing,
            paymentId,
            technician,
            commissionBaseUSD: data.commissionBaseUSD,
            commissionMode: data.commissionMode,
            commissionRatePct: data.commissionRatePct,
            commissionAmountUSD: calc.commissionAmountUSD,
            commissionCompensatedUSD: calc.commissionCompensatedUSD,
            collectionDate: data.collectionDate,
          });

    const initialStatus = deriveDirectCollectionStatus({
      netDebtUSD: calc.netDebtUSD,
      paidToBusinessUSD: 0,
      weeklyDeductedUSD: 0,
    });

    const directCollection: TechnicianDirectCollectionData = {
      technicianId: technician.id,
      technicianName: technician.name,
      technicianPhone: technician.phone,
      collectedCurrency: data.collectedCurrency,
      collectedAmountNative: Math.round(data.collectedAmountNative * 100) / 100,
      rateType: data.rateType,
      rateApplied: safeRate,
      collectedAmountUSD: calc.collectedAmountUSD,
      commissionBaseUSD: Math.round(data.commissionBaseUSD * 100) / 100,
      commissionMode: data.commissionMode,
      commissionRatePct: data.commissionRatePct,
      commissionFixedUSD:
        data.commissionMode === 'FIXED' ? Math.round((data.commissionFixedUSD || 0) * 100) / 100 : undefined,
      commissionAmountUSD: calc.commissionAmountUSD,
      netDebtUSD: calc.netDebtUSD,
      technicianCreditUSD: calc.technicianCreditUSD,
      commissionCompensatedUSD: calc.commissionCompensatedUSD,
      paidToBusinessUSD: 0,
      weeklyDeductedUSD: 0,
      remainingDebtUSD: initialStatus.remainingDebtUSD,
      status: initialStatus.status,
      linkedCommissionId,
      paymentConcept,
      collectionDate: data.collectionDate,
      reference: data.reference?.trim() || existing.orderNumber,
      notes: data.notes?.trim() || undefined,
      repayments: [],
      createdAt: nowISO,
      updatedAt: nowISO,
    };

    // IMPORTANT: Do NOT record Treasury cash/bank income here!
    const paymentRecord: ServiceOrderPaymentRecord = {
      id: paymentId,
      date: `${data.collectionDate}T12:00:00.000Z`,
      amountUSD: calc.collectedAmountUSD,
      amountBs,
      currencyMode: data.collectedCurrency,
      bcvRate: safeRate,
      paymentMethod:
        data.collectedCurrency === 'BS' ? 'Efectivo Bs' : 'Dólares Efectivo (USD)',
      destination: 'TECNICO_DEUDA_USD',
      paymentConcept,
      directCollection,
      reference: data.reference?.trim() || existing.orderNumber,
      notes:
        data.notes?.trim() ||
        `Cobrado directo por ${technician.name} (${paymentConcept === 'REPUESTOS' ? 'Repuestos' : 'Mano de obra'}) · Deuda neta USD: $${calc.netDebtUSD.toFixed(2)}`,
    };

    const existingPayments = Array.isArray(existing.payments) ? existing.payments : [];
    const nextPayments = [...existingPayments, paymentRecord];
    const activePayments = nextPayments.filter(
      (p) => !(p.destination === 'TECNICO_DEUDA_USD' && p.directCollection?.reversedAt)
    );
    const nextPaidUSD =
      Math.round(activePayments.reduce((s, p) => s + (Number(p.amountUSD) || 0), 0) * 100) / 100;
    const nextPaidBs =
      Math.round(activePayments.reduce((s, p) => s + (Number(p.amountBs) || 0), 0) * 100) / 100;
    const isPaidFull =
      Boolean(data.markAsFullPayment) ||
      (existing.totalCost > 0 && nextPaidUSD >= existing.totalCost - 0.02);

    const updatedOrder: ServiceOrder = {
      ...existing,
      paymentStatus: isPaidFull ? 'PAGADO' : nextPaidUSD > 0.009 ? 'ABONO' : 'PENDIENTE',
      paidAmountUSD: nextPaidUSD,
      paidAmountBs: nextPaidBs,
      payments: nextPayments,
      updatedAt: nowISO,
    };

    persistUpdatedServiceOrder(updatedOrder);
    return { updatedOrder, paymentRecord };
  };

  const updateTechnicianDirectCollection: AppContextType['updateTechnicianDirectCollection'] = (
    orderId,
    paymentId,
    updates
  ) => {
    const existing = serviceOrdersRef.current.find((o) => o.id === orderId);
    if (!existing) return null;
    const payments = Array.isArray(existing.payments) ? existing.payments : [];
    const target = payments.find((p) => p.id === paymentId);
    if (!target) return null;

    const wasDirect = target.destination === 'TECNICO_DEUDA_USD' && Boolean(target.directCollection);
    const prevDc = target.directCollection;
    if (prevDc?.reversedAt) return null;

    const nextTech =
      (updates.technicianId
        ? techniciansRef.current.find((t) => t.id === updates.technicianId)
        : undefined) ||
      (prevDc
        ? techniciansRef.current.find((t) => t.id === prevDc.technicianId) || {
            id: prevDc.technicianId,
            name: prevDc.technicianName,
            phone: prevDc.technicianPhone || '',
            commissionRate: prevDc.commissionRatePct,
            active: true,
            createdAt: prevDc.createdAt,
          }
        : undefined);
    if (!nextTech) return null;

    // Si este abono antes estaba registrado como ingreso del negocio en Tesorería (o quedó algún movimiento huérfano), revertirlo para evitar dinero fantasma en caja/banco
    cleanupTreasuryMovementsForDirectPayment(existing, target, payments);

    const paymentConcept: ServiceOrderPaymentConcept =
      updates.paymentConcept ?? prevDc?.paymentConcept ?? target.paymentConcept ?? 'MANO_DE_OBRA';
    const collectedCurrency: 'USD' | 'BS' =
      updates.collectedCurrency ??
      prevDc?.collectedCurrency ??
      (target.currencyMode === 'BS' ? 'BS' : 'USD');
    const collectedAmountNative =
      updates.collectedAmountNative ??
      prevDc?.collectedAmountNative ??
      (collectedCurrency === 'BS' ? target.amountBs : target.amountUSD);
    const rateType = updates.rateType ?? prevDc?.rateType ?? 'BCV';
    const rateApplied =
      updates.rateApplied ?? prevDc?.rateApplied ?? target.bcvRate ?? settingsRef.current.bcvRate ?? 1;
    const commissionBaseUSD =
      updates.commissionBaseUSD ??
      prevDc?.commissionBaseUSD ??
      (target.amountUSD > 0 ? target.amountUSD : existing.laborCost > 0 ? existing.laborCost : existing.totalCost || 0);
    const commissionMode = updates.commissionMode ?? prevDc?.commissionMode ?? 'PERCENT';
    const commissionRatePct = updates.commissionRatePct ?? prevDc?.commissionRatePct ?? nextTech.commissionRate ?? 50;
    const commissionFixedUSD =
      updates.commissionFixedUSD !== undefined
        ? updates.commissionFixedUSD
        : prevDc?.commissionFixedUSD;
    const collectionDate =
      updates.collectionDate ??
      prevDc?.collectionDate ??
      (target.date ? target.date.slice(0, 10) : new Date().toISOString().slice(0, 10));

    const calc = computeDirectCollectionMath({
      collectedCurrency,
      collectedAmountNative,
      rateApplied,
      commissionBaseUSD,
      commissionMode,
      commissionRatePct,
      commissionFixedUSD,
      paymentConcept,
    });
    const amountBs =
      collectedCurrency === 'BS'
        ? Math.round(collectedAmountNative * 100) / 100
        : Math.round(calc.collectedAmountUSD * rateApplied * 100) / 100;

    let linkedCommissionId = prevDc?.linkedCommissionId;
    if (paymentConcept === 'REPUESTOS') {
      if (prevDc && (prevDc.commissionCompensatedUSD || 0) > 0) {
        reconcileDirectCollectionCommission({
          order: existing,
          paymentId,
          technician: nextTech,
          commissionBaseUSD,
          commissionMode,
          commissionRatePct,
          commissionAmountUSD: 0,
          commissionCompensatedUSD: 0,
          previousCompensatedUSD: prevDc.commissionCompensatedUSD,
          existingCommissionId: prevDc.linkedCommissionId,
          collectionDate,
          reverseOnly: true,
        });
      }
      linkedCommissionId = undefined;
    } else {
      linkedCommissionId = reconcileDirectCollectionCommission({
        order: existing,
        paymentId,
        technician: nextTech,
        commissionBaseUSD,
        commissionMode,
        commissionRatePct,
        commissionAmountUSD: calc.commissionAmountUSD,
        commissionCompensatedUSD: calc.commissionCompensatedUSD,
        previousCompensatedUSD: prevDc?.commissionCompensatedUSD || 0,
        existingCommissionId: prevDc?.linkedCommissionId,
        collectionDate,
      });
    }

    const baseDc = {
      paidToBusinessUSD: prevDc?.paidToBusinessUSD || 0,
      weeklyDeductedUSD: prevDc?.weeklyDeductedUSD || 0,
      sentToWeeklyPayrollWeekStart: prevDc?.sentToWeeklyPayrollWeekStart,
      weeklyPayrollSettledAt: prevDc?.weeklyPayrollSettledAt,
      weeklyPayrollTag: prevDc?.weeklyPayrollTag,
      reversedAt: prevDc?.reversedAt,
      repayments: prevDc?.repayments || [],
      createdAt: prevDc?.createdAt || target.date || new Date().toISOString(),
    };
    const derived = deriveDirectCollectionStatus({
      ...baseDc,
      netDebtUSD: calc.netDebtUSD,
    });

    const nextDc: TechnicianDirectCollectionData = {
      ...baseDc,
      technicianId: nextTech.id,
      technicianName: nextTech.name,
      technicianPhone: nextTech.phone,
      collectedCurrency,
      collectedAmountNative: Math.round(collectedAmountNative * 100) / 100,
      rateType,
      rateApplied,
      collectedAmountUSD: calc.collectedAmountUSD,
      commissionBaseUSD: Math.round(commissionBaseUSD * 100) / 100,
      commissionMode,
      commissionRatePct,
      commissionFixedUSD: commissionMode === 'FIXED' ? commissionFixedUSD : undefined,
      commissionAmountUSD: calc.commissionAmountUSD,
      netDebtUSD: calc.netDebtUSD,
      technicianCreditUSD: calc.technicianCreditUSD,
      commissionCompensatedUSD: calc.commissionCompensatedUSD,
      remainingDebtUSD: derived.remainingDebtUSD,
      status: derived.status,
      linkedCommissionId,
      paymentConcept,
      collectionDate,
      reference:
        updates.reference !== undefined
          ? updates.reference.trim() || undefined
          : prevDc?.reference ?? target.reference ?? existing.orderNumber,
      notes:
        updates.notes !== undefined
          ? updates.notes.trim() || undefined
          : prevDc?.notes ?? target.notes,
      updatedAt: new Date().toISOString(),
    };

    const nextPayments = payments.map((p) =>
      p.id === paymentId
        ? {
            ...p,
            date: `${collectionDate}T12:00:00.000Z`,
            amountUSD: calc.collectedAmountUSD,
            amountBs,
            currencyMode: collectedCurrency,
            bcvRate: rateApplied,
            paymentMethod:
              collectedCurrency === 'BS' ? ('Efectivo Bs' as PaymentMethod) : ('Dólares Efectivo (USD)' as PaymentMethod),
            destination: 'TECNICO_DEUDA_USD' as const,
            paymentConcept,
            treasuryAccountId: undefined,
            treasuryAccountName: undefined,
            treasuryMovementId: undefined,
            directCollection: nextDc,
            reference: nextDc.reference,
            notes:
              nextDc.notes ||
              `Cobrado directo por ${nextTech.name} (${paymentConcept === 'REPUESTOS' ? 'Repuestos' : 'Mano de obra'}) · Deuda neta USD: $${calc.netDebtUSD.toFixed(2)}`,
          }
        : p
    );
    const activePayments = nextPayments.filter(
      (p) => !(p.destination === 'TECNICO_DEUDA_USD' && p.directCollection?.reversedAt)
    );
    const nextPaidUSD =
      Math.round(activePayments.reduce((s, p) => s + (Number(p.amountUSD) || 0), 0) * 100) / 100;
    const nextPaidBs =
      Math.round(activePayments.reduce((s, p) => s + (Number(p.amountBs) || 0), 0) * 100) / 100;

    const updatedOrder: ServiceOrder = {
      ...existing,
      paymentStatus:
        existing.totalCost > 0 && nextPaidUSD >= existing.totalCost - 0.02
          ? 'PAGADO'
          : nextPaidUSD > 0.009
          ? 'ABONO'
          : 'PENDIENTE',
      paidAmountUSD: nextPaidUSD,
      paidAmountBs: nextPaidBs,
      payments: nextPayments,
      updatedAt: new Date().toISOString(),
    };
    persistUpdatedServiceOrder(updatedOrder);
    return updatedOrder;
  };

  // Auto-saneamiento seguro e idempotente: si algún abono ya marcado como "Cobrado por técnico"
  // conservaba cuenta/movimiento de Tesorería (ej. SMCC) en la orden o en Tesorería, se limpia y revierte.
  useEffect(() => {
    if (isStaff || !isWorkshopOrdersLoaded) return;
    if (!serviceOrders || serviceOrders.length === 0) return;

    for (const order of serviceOrders) {
      const payments = Array.isArray(order.payments) ? order.payments : [];
      const activeDirectPayments = payments.filter(
        (p) =>
          p.destination === 'TECNICO_DEUDA_USD' &&
          Boolean(p.directCollection) &&
          !p.directCollection?.reversedAt
      );
      if (activeDirectPayments.length === 0) continue;

      let orderDirty = false;
      const nextPayments = payments.map((p) => {
        if (
          p.destination !== 'TECNICO_DEUDA_USD' ||
          !p.directCollection ||
          p.directCollection.reversedAt
        ) {
          return p;
        }
        cleanupTreasuryMovementsForDirectPayment(order, p, payments);
        if (
          p.treasuryAccountId ||
          p.treasuryAccountName ||
          p.treasuryMovementId ||
          p.pagoMovilAccount
        ) {
          orderDirty = true;
          return {
            ...p,
            pagoMovilAccount: undefined,
            treasuryAccountId: undefined,
            treasuryAccountName: undefined,
            treasuryMovementId: undefined,
          };
        }
        return p;
      });

      if (orderDirty) {
        persistUpdatedServiceOrder({
          ...order,
          payments: nextPayments,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  }, [isStaff, isWorkshopOrdersLoaded, serviceOrders, treasuryMovements]);

  const reverseTechnicianDirectCollection: AppContextType['reverseTechnicianDirectCollection'] = (
    orderId,
    paymentId,
    reason
  ) => {
    const cleanReason = reason.trim();
    if (!cleanReason) {
      return { success: false, error: 'Indica el motivo del reverso.' };
    }
    const existing = serviceOrdersRef.current.find((o) => o.id === orderId);
    if (!existing) return { success: false, error: 'Orden no encontrada.' };
    const payments = Array.isArray(existing.payments) ? existing.payments : [];
    const target = payments.find((p) => p.id === paymentId);
    if (!target || target.destination !== 'TECNICO_DEUDA_USD' || !target.directCollection) {
      return { success: false, error: 'Registro no encontrado.' };
    }
    const dc = target.directCollection;
    if (dc.reversedAt) return { success: false, error: 'Este registro ya fue reversado.' };
    if ((dc.paidToBusinessUSD || 0) > 0.009) {
      return {
        success: false,
        error: 'Este cobro ya tiene abonos entregados en Tesorería. Registra el ajuste correspondiente antes de reversar.',
      };
    }
    if ((dc.weeklyDeductedUSD || 0) > 0.009) {
      return {
        success: false,
        error: 'Esta deuda ya fue descontada en Pago Semanal y no puede reversarse directamente.',
      };
    }

    const tech = techniciansRef.current.find((t) => t.id === dc.technicianId) || {
      id: dc.technicianId,
      name: dc.technicianName,
      phone: dc.technicianPhone || '',
      commissionRate: dc.commissionRatePct,
      active: true,
      createdAt: dc.createdAt,
    };

    reconcileDirectCollectionCommission({
      order: existing,
      paymentId,
      technician: tech,
      commissionBaseUSD: dc.commissionBaseUSD,
      commissionMode: dc.commissionMode,
      commissionRatePct: dc.commissionRatePct,
      commissionAmountUSD: dc.commissionAmountUSD,
      commissionCompensatedUSD: 0,
      previousCompensatedUSD: dc.commissionCompensatedUSD,
      existingCommissionId: dc.linkedCommissionId,
      collectionDate: dc.collectionDate,
      reverseOnly: true,
    });

    const nowISO = new Date().toISOString();
    const nextPayments = payments.map((p) =>
      p.id === paymentId
        ? {
            ...p,
            directCollection: {
              ...dc,
              status: 'REVERSADO' as const,
              remainingDebtUSD: 0,
              reversedAt: nowISO,
              reversedReason: cleanReason,
              updatedAt: nowISO,
            },
          }
        : p
    );
    const activePayments = nextPayments.filter(
      (p) => !(p.destination === 'TECNICO_DEUDA_USD' && p.directCollection?.reversedAt)
    );
    const nextPaidUSD =
      Math.round(activePayments.reduce((s, p) => s + (Number(p.amountUSD) || 0), 0) * 100) / 100;
    const nextPaidBs =
      Math.round(activePayments.reduce((s, p) => s + (Number(p.amountBs) || 0), 0) * 100) / 100;

    const updatedOrder: ServiceOrder = {
      ...existing,
      paymentStatus:
        existing.totalCost > 0 && nextPaidUSD >= existing.totalCost - 0.02
          ? 'PAGADO'
          : nextPaidUSD > 0.009
          ? 'ABONO'
          : 'PENDIENTE',
      paidAmountUSD: nextPaidUSD,
      paidAmountBs: nextPaidBs,
      payments: nextPayments,
      updatedAt: nowISO,
    };
    persistUpdatedServiceOrder(updatedOrder);
    return { success: true, updatedOrder };
  };

  const recordTechnicianDebtRepayment: AppContextType['recordTechnicianDebtRepayment'] = (
    orderId,
    paymentId,
    repayment
  ) => {
    const existing = serviceOrdersRef.current.find((o) => o.id === orderId);
    if (!existing) return { success: false, error: 'Orden no encontrada.' };
    const payments = Array.isArray(existing.payments) ? existing.payments : [];
    const target = payments.find((p) => p.id === paymentId);
    if (!target || target.destination !== 'TECNICO_DEUDA_USD' || !target.directCollection) {
      return { success: false, error: 'Cobro directo no encontrado.' };
    }
    const dc = target.directCollection;
    if (dc.reversedAt) return { success: false, error: 'El registro está reversado.' };

    const safeRate = repayment.rateUsed > 0 ? repayment.rateUsed : settingsRef.current.bcvRate || 1;
    const native = Math.max(0, Number(repayment.amountNative) || 0);
    if (native <= 0) return { success: false, error: 'Ingresa un monto mayor a 0.' };

    const appliedUSD =
      repayment.currency === 'BS'
        ? Math.round((native / safeRate) * 100) / 100
        : Math.round(native * 100) / 100;
    const appliedBs =
      repayment.currency === 'BS'
        ? Math.round(native * 100) / 100
        : Math.round(appliedUSD * safeRate * 100) / 100;

    const currentRemaining = deriveDirectCollectionStatus(dc).remainingDebtUSD;
    if (currentRemaining <= 0.009) {
      return { success: false, error: 'Esta deuda ya está saldada.' };
    }

    const creditedUSD = Math.min(currentRemaining, appliedUSD);
    const treasuryIncome = recordAutomaticSaleIncomeInTreasury({
      saleId: existing.id,
      invoiceNumber: existing.orderNumber,
      customerName: `${dc.technicianName} (Entrega taller)`,
      amountUSD: creditedUSD,
      amountBs: repayment.currency === 'BS' ? appliedBs : Math.round(creditedUSD * safeRate * 100) / 100,
      bcvRate: safeRate,
      paymentMethod: repayment.paymentMethod,
      pagoMovilAccount: repayment.pagoMovilAccount,
      explicitAccountId: repayment.explicitAccountId,
      date: repayment.date,
      category: 'Cobros de Taller / Deuda Técnico',
      reference: repayment.reference?.trim() || existing.orderNumber,
      notes:
        repayment.notes?.trim() ||
        `Entrega de ${dc.technicianName} por orden #${existing.orderNumber} (${existing.customerName})`,
    });

    const nowISO = new Date().toISOString();
    const repRecord: TechnicianDebtPaymentRecord = {
      id: `techrep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: repayment.date,
      createdAt: nowISO,
      amountUSD: creditedUSD,
      amountBs: repayment.currency === 'BS' ? appliedBs : Math.round(creditedUSD * safeRate * 100) / 100,
      currency: repayment.currency,
      rateType: repayment.rateType,
      rateUsed: safeRate,
      paymentMethod: repayment.paymentMethod,
      pagoMovilAccount: repayment.pagoMovilAccount,
      treasuryAccountId: treasuryIncome?.account.id,
      treasuryAccountName: treasuryIncome?.account.name,
      treasuryMovementId: treasuryIncome?.movement.id,
      reference: repayment.reference?.trim() || undefined,
      notes: repayment.notes?.trim() || undefined,
    };

    const nextPaidToBusinessUSD = Math.round(((dc.paidToBusinessUSD || 0) + creditedUSD) * 100) / 100;
    const derived = deriveDirectCollectionStatus({
      ...dc,
      paidToBusinessUSD: nextPaidToBusinessUSD,
    });

    const nextDc: TechnicianDirectCollectionData = {
      ...dc,
      paidToBusinessUSD: nextPaidToBusinessUSD,
      remainingDebtUSD: derived.remainingDebtUSD,
      status: derived.status,
      repayments: [...(dc.repayments || []), repRecord],
      updatedAt: nowISO,
    };

    const nextPayments = payments.map((p) =>
      p.id === paymentId ? { ...p, directCollection: nextDc } : p
    );
    const updatedOrder: ServiceOrder = { ...existing, payments: nextPayments, updatedAt: nowISO };
    persistUpdatedServiceOrder(updatedOrder);
    return { success: true, updatedOrder };
  };

  const sendTechnicianDebtToWeeklyPayroll: AppContextType['sendTechnicianDebtToWeeklyPayroll'] = (
    orderId,
    paymentId,
    weekStart
  ) => {
    const existing = serviceOrdersRef.current.find((o) => o.id === orderId);
    if (!existing) return { success: false, error: 'Orden no encontrada.' };
    const payments = Array.isArray(existing.payments) ? existing.payments : [];
    const target = payments.find((p) => p.id === paymentId);
    if (!target || target.destination !== 'TECNICO_DEUDA_USD' || !target.directCollection) {
      return { success: false, error: 'Cobro directo no encontrado.' };
    }
    const dc = target.directCollection;
    const derived = deriveDirectCollectionStatus(dc);
    if (dc.reversedAt) return { success: false, error: 'El registro está reversado.' };
    if (derived.remainingDebtUSD <= 0.009) {
      return { success: false, error: 'Esta deuda ya fue liquidada.' };
    }
    const nowISO = new Date().toISOString();
    const nextDc: TechnicianDirectCollectionData = {
      ...dc,
      sentToWeeklyPayrollWeekStart: weekStart,
      weeklyPayrollSettledAt: undefined,
      status: 'EN_DESCUENTO_SEMANAL',
      remainingDebtUSD: derived.remainingDebtUSD,
      updatedAt: nowISO,
    };
    const nextPayments = payments.map((p) =>
      p.id === paymentId ? { ...p, directCollection: nextDc } : p
    );
    const updatedOrder: ServiceOrder = { ...existing, payments: nextPayments, updatedAt: nowISO };
    persistUpdatedServiceOrder(updatedOrder);
    return { success: true, updatedOrder };
  };

  const settleTechnicianDebtsInWeeklyPayroll: AppContextType['settleTechnicianDebtsInWeeklyPayroll'] = (
    items,
    weekStart,
    payrollTag
  ) => {
    if (!items || items.length === 0) return 0;
    const nowISO = new Date().toISOString();
    const touchedOrderIds = new Set<string>();
    const mapByOrder = new Map<string, Array<{ paymentId: string; amountUSD: number }>>();
    for (const item of items) {
      const list = mapByOrder.get(item.orderId) || [];
      list.push({ paymentId: item.paymentId, amountUSD: item.amountUSD });
      mapByOrder.set(item.orderId, list);
    }

    const nextOrders = serviceOrdersRef.current.map((order) => {
      const orderItems = mapByOrder.get(order.id);
      if (!orderItems) return order;
      const payments = Array.isArray(order.payments) ? order.payments : [];
      let changed = false;
      const nextPayments = payments.map((p) => {
        const match = orderItems.find((it) => it.paymentId === p.id);
        if (!match || p.destination !== 'TECNICO_DEUDA_USD' || !p.directCollection) return p;
        const dc = p.directCollection;
        if (dc.reversedAt || dc.weeklyPayrollSettledAt) return p;
        const currentRemaining = deriveDirectCollectionStatus(dc).remainingDebtUSD;
        if (currentRemaining <= 0.009) return p;
        const applyUSD = Math.min(currentRemaining, Math.max(0, Math.round(match.amountUSD * 100) / 100));
        const nextDeducted = Math.round(((dc.weeklyDeductedUSD || 0) + applyUSD) * 100) / 100;
        const nextDcBase: TechnicianDirectCollectionData = {
          ...dc,
          weeklyDeductedUSD: nextDeducted,
          sentToWeeklyPayrollWeekStart: weekStart,
          weeklyPayrollSettledAt: nowISO,
          weeklyPayrollTag: payrollTag,
          updatedAt: nowISO,
        };
        const derived = deriveDirectCollectionStatus(nextDcBase);
        changed = true;
        return {
          ...p,
          directCollection: {
            ...nextDcBase,
            remainingDebtUSD: derived.remainingDebtUSD,
            status: derived.status,
          },
        };
      });
      if (!changed) return order;
      touchedOrderIds.add(order.id);
      return { ...order, payments: nextPayments, updatedAt: nowISO };
    });

    if (touchedOrderIds.size > 0) {
      serviceOrdersRef.current = nextOrders;
      setServiceOrders(nextOrders);
      try {
        idbSet(IDB_CACHE_KEYS.SERVICE_ORDERS, nextOrders).catch(() => {});
      } catch {}
      for (const orderId of touchedOrderIds) {
        const o = nextOrders.find((x) => x.id === orderId);
        if (o) {
          syncServiceOrderToFirestore(o).catch(() => {});
        }
      }
    }
    return touchedOrderIds.size;
  };

  const deleteServiceOrder = (id: string, restoreStock: boolean = true) => {
    const targetOrder = serviceOrdersRef.current.find((o) => o.id === id);
    if (targetOrder && Array.isArray(targetOrder.payments)) {
      targetOrder.payments.forEach((pay) => {
        if (pay.treasuryMovementId) {
          deleteTreasuryMovement(pay.treasuryMovementId, true);
        }
      });
    }
    recordDeleted('serviceOrders', [id]);
    removeServiceOrderFromFirestore(id).catch((err) =>
      console.warn('Firestore service order delete error:', err)
    );
    setServiceOrders((prev) => {
      const order = prev.find((o) => o.id === id);
      if (order && restoreStock && order.partsUsed) {
        order.partsUsed.forEach((part) => {
          if (part.productId) {
            adjustStock(part.productId, part.quantity);
          }
        });
      }
      return prev.filter((o) => o.id !== id);
    });

    // Eliminar también la venta vinculada en Base de Datos de Ventas (sin revertir stock ni tesorería dos veces)
    const linkedSale = salesRef.current.find(
      (s) => s.id === `sale-srv-${id}` || s.serviceOrderId === id
    );
    if (linkedSale) {
      clearSalePendingSync(linkedSale.id);
      recordDeleted('sales', [linkedSale.id]);
      const nextSales = salesRef.current.filter((s) => s.id !== linkedSale.id);
      salesRef.current = nextSales;
      setSales(nextSales);
      try {
        idbSet(IDB_CACHE_KEYS.SALES, nextSales).catch(() => {});
      } catch {}
      removeSaleFromFirestore(linkedSale.id).catch((err) =>
        console.warn('Firestore delete linked upholstery sale error:', err)
      );
      fetch(`/api/sales/${linkedSale.id}`, {
        method: 'DELETE',
        keepalive: true,
      }).catch(() => {});
    }

    // Eliminar comisiones impagas de corte/costura vinculadas a esta orden eliminada
    const linkedUnpaidCoverComms = serviceCommissionsRef.current.filter(
      (c) =>
        (c.serviceOrderId === id ||
          c.id === `comm-cut-${id}` ||
          c.id === `comm-sew-${id}`) &&
        (c.roleTag === 'CORTE_FORRO' || c.roleTag === 'COSTURA_FORRO') &&
        c.paidAmountUSD <= 0.01
    );
    linkedUnpaidCoverComms.forEach((c) => deleteServiceCommission(c.id));
  };

  // --- Workshop Technician Commissions & Payouts ---
  const computeCommissionStatus = (
    commissionAmountUSD: number,
    paidAmountUSD: number
  ): ServiceCommissionStatus => {
    if (paidAmountUSD >= commissionAmountUSD - 0.01 && commissionAmountUSD > 0) return 'PAGADO';
    if (paidAmountUSD > 0.01) return 'PARCIAL';
    return 'PENDIENTE';
  };

  const getOrderCommissionBaseUSD = (order: ServiceOrder): number => {
    return getServiceOrderLaborCommissionBaseUSD(order);
  };

  const getOrderServiceDescription = (order: ServiceOrder): string => {
    if (Array.isArray(order.servicesList) && order.servicesList.length > 0) {
      const internalServices = order.servicesList.filter((s) => !s.isExternal);
      const source = internalServices.length > 0 ? internalServices : order.servicesList;
      return source
        .map((s) => (s.isExternal ? `${s.name} (Externo)` : s.name))
        .filter(Boolean)
        .join(', ');
    }
    return order.reportedIssue || order.serviceType || 'Servicio de taller';
  };

  const addTechnician = (techData: Omit<Technician, 'id' | 'createdAt'>): Technician => {
    const cleanName = techData.name.trim();
    const rateVal = Math.min(100, Math.max(0, Number(techData.commissionRate) || 0));
    const newTech: Technician = {
      ...techData,
      id: `tech-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: cleanName,
      phone: (techData.phone || '').trim(),
      documentId: techData.documentId?.trim() || undefined,
      specialty: techData.specialty?.trim() || 'Mecánica General',
      commissionRate: Math.round(rateVal * 100) / 100,
      active: techData.active !== false,
      createdAt: new Date().toISOString(),
    };
    const nextList = [...techniciansRef.current, newTech].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    techniciansRef.current = nextList;
    setTechnicians(nextList);
    syncTechnicianToFirestore(newTech).catch(() => {});
    return newTech;
  };

  const updateTechnician = (
    id: string,
    updates: Partial<Technician>,
    applyRateToPending: boolean = false
  ) => {
    const existing = techniciansRef.current.find((t) => t.id === id);
    if (!existing) return;

    const cleanRate =
      updates.commissionRate !== undefined
        ? Math.min(100, Math.max(0, Math.round(Number(updates.commissionRate) * 100) / 100))
        : existing.commissionRate;

    const updatedTech: Technician = {
      ...existing,
      ...updates,
      name: updates.name !== undefined ? updates.name.trim() : existing.name,
      phone: updates.phone !== undefined ? updates.phone.trim() : existing.phone,
      commissionRate: cleanRate,
      updatedAt: new Date().toISOString(),
    };

    const nextTechs = techniciansRef.current.map((t) => (t.id === id ? updatedTech : t));
    techniciansRef.current = nextTechs;
    setTechnicians(nextTechs);
    syncTechnicianToFirestore(updatedTech).catch(() => {});

    // Keep technician name / phone / rate synced on unpaid or partial commissions if requested
    const updatedComms: ServiceCommission[] = [];
    const nextComms = serviceCommissionsRef.current.map((c) => {
      if (c.technicianId !== id) return c;
      const isFixedCoverLabor =
        c.roleTag === 'CORTE_FORRO' || c.roleTag === 'COSTURA_FORRO';
      const shouldUpdateRate =
        !isFixedCoverLabor &&
        applyRateToPending &&
        c.status !== 'PAGADO' &&
        c.paidAmountUSD <= 0.01;
      const nextRate = shouldUpdateRate ? cleanRate : c.commissionRate;
      const nextAmount = shouldUpdateRate
        ? Math.round(c.baseAmountUSD * (nextRate / 100) * 100) / 100
        : c.commissionAmountUSD;
      const nextStatus = computeCommissionStatus(nextAmount, c.paidAmountUSD);
      const changed =
        c.technicianName !== updatedTech.name ||
        c.technicianPhone !== updatedTech.phone ||
        c.commissionRate !== nextRate ||
        c.commissionAmountUSD !== nextAmount;
      if (!changed) return c;
      const nextC: ServiceCommission = {
        ...c,
        technicianName: updatedTech.name,
        technicianPhone: updatedTech.phone,
        commissionRate: nextRate,
        commissionAmountUSD: nextAmount,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      };
      updatedComms.push(nextC);
      return nextC;
    });
    if (updatedComms.length > 0) {
      serviceCommissionsRef.current = nextComms;
      setServiceCommissions(nextComms);
      updatedComms.forEach((c) => syncServiceCommissionToFirestore(c).catch(() => {}));
    }
  };

  const deleteTechnician = (id: string) => {
    recordDeleted('technicians', [id]);
    removeTechnicianFromFirestore(id).catch(() => {});
    const next = techniciansRef.current.filter((t) => t.id !== id);
    techniciansRef.current = next;
    setTechnicians(next);
  };

  const addServiceCommission = (
    data: Omit<ServiceCommission, 'id' | 'createdAt' | 'commissionAmountUSD' | 'status' | 'paidAmountUSD'> & {
      paidAmountUSD?: number;
    }
  ): ServiceCommission => {
    const base = Math.max(0, Math.round((Number(data.baseAmountUSD) || 0) * 100) / 100);
    const rate = Math.min(100, Math.max(0, Math.round((Number(data.commissionRate) || 0) * 100) / 100));
    const commissionAmountUSD = Math.round(base * (rate / 100) * 100) / 100;
    const paidAmountUSD = Math.min(
      commissionAmountUSD,
      Math.max(0, Math.round((Number(data.paidAmountUSD) || 0) * 100) / 100)
    );
    const newComm: ServiceCommission = {
      ...data,
      id: `comm-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      baseAmountUSD: base,
      commissionRate: rate,
      commissionAmountUSD,
      paidAmountUSD,
      status: computeCommissionStatus(commissionAmountUSD, paidAmountUSD),
      createdAt: new Date().toISOString(),
    };
    const next = [newComm, ...serviceCommissionsRef.current];
    serviceCommissionsRef.current = next;
    setServiceCommissions(next);
    syncServiceCommissionToFirestore(newComm).catch(() => {});
    return newComm;
  };

  const updateServiceCommission = (id: string, updates: Partial<ServiceCommission>) => {
    const existing = serviceCommissionsRef.current.find((c) => c.id === id);
    if (!existing) return;

    const nextBase =
      updates.baseAmountUSD !== undefined
        ? Math.max(0, Math.round(Number(updates.baseAmountUSD) * 100) / 100)
        : existing.baseAmountUSD;
    const nextRate =
      updates.commissionRate !== undefined
        ? Math.min(100, Math.max(0, Math.round(Number(updates.commissionRate) * 100) / 100))
        : existing.commissionRate;
    const nextAmount =
      updates.commissionAmountUSD !== undefined &&
      updates.baseAmountUSD === undefined &&
      updates.commissionRate === undefined
        ? Math.max(0, Math.round(Number(updates.commissionAmountUSD) * 100) / 100)
        : Math.round(nextBase * (nextRate / 100) * 100) / 100;
    const nextPaid =
      updates.paidAmountUSD !== undefined
        ? Math.min(nextAmount, Math.max(0, Math.round(Number(updates.paidAmountUSD) * 100) / 100))
        : Math.min(nextAmount, existing.paidAmountUSD);

    const updatedComm: ServiceCommission = {
      ...existing,
      ...updates,
      baseAmountUSD: nextBase,
      commissionRate: nextRate,
      commissionAmountUSD: nextAmount,
      paidAmountUSD: nextPaid,
      status: computeCommissionStatus(nextAmount, nextPaid),
      updatedAt: new Date().toISOString(),
    };

    const next = serviceCommissionsRef.current.map((c) => (c.id === id ? updatedComm : c));
    serviceCommissionsRef.current = next;
    setServiceCommissions(next);
    syncServiceCommissionToFirestore(updatedComm).catch(() => {});
  };

  const deleteServiceCommission = (id: string) => {
    recordDeleted('serviceCommissions', [id]);
    removeServiceCommissionFromFirestore(id).catch(() => {});
    const next = serviceCommissionsRef.current.filter((c) => c.id !== id);
    serviceCommissionsRef.current = next;
    setServiceCommissions(next);
  };

  const upsertDeterministicCoverLaborCommission = (params: {
    commId: string;
    roleTag: 'CORTE_FORRO' | 'COSTURA_FORRO';
    serviceOrderId?: string;
    saleId?: string;
    orderNumber: string;
    technicianId?: string;
    technicianName?: string;
    payUSD: number;
    motorcycleLabel: string;
    customerName?: string;
    serviceDescription: string;
    workDate: string;
    notes?: string;
  }) => {
    const cleanPay = Math.max(0, Math.round((Number(params.payUSD) || 0) * 100) / 100);
    const cleanName = (params.technicianName || '').trim();
    const existing = serviceCommissionsRef.current.find((c) => c.id === params.commId);

    if (cleanPay <= 0 || (!params.technicianId && !cleanName)) {
      if (existing && existing.paidAmountUSD <= 0.01) {
        removeServiceCommissionFromFirestore(existing.id).catch(() => {});
        const nextList = serviceCommissionsRef.current.filter((c) => c.id !== existing.id);
        serviceCommissionsRef.current = nextList;
        setServiceCommissions(nextList);
      }
      return;
    }

    let tech: Technician | undefined;
    if (params.technicianId) {
      tech = techniciansRef.current.find((t) => t.id === params.technicianId);
    }
    if (!tech && cleanName) {
      tech = techniciansRef.current.find(
        (t) => normalizeNameKey(t.name) === normalizeNameKey(cleanName)
      );
    }
    if (!tech && cleanName) {
      tech = addTechnician({
        name: cleanName,
        phone: '',
        specialty: 'Tapicería y Asientos',
        commissionRate: 50,
        active: true,
      });
    }
    if (!tech) return;

    if (existing) {
      if (existing.paidAmountUSD > 0.01) {
        // Ya tiene abono o liquidación registrada: no alterar monto ni técnico
        return;
      }
      const noChanges =
        existing.technicianId === tech.id &&
        existing.technicianName === tech.name &&
        Math.abs(existing.baseAmountUSD - cleanPay) < 0.005 &&
        Math.abs(existing.commissionAmountUSD - cleanPay) < 0.005 &&
        existing.commissionRate === 100 &&
        existing.roleTag === params.roleTag &&
        existing.motorcycleLabel === params.motorcycleLabel &&
        existing.customerName === params.customerName &&
        existing.serviceDescription === params.serviceDescription;
      if (noChanges) return;

      updateServiceCommission(existing.id, {
        technicianId: tech.id,
        technicianName: tech.name,
        technicianPhone: tech.phone,
        roleTag: params.roleTag,
        orderNumber: params.orderNumber,
        motorcycleLabel: params.motorcycleLabel,
        customerName: params.customerName,
        serviceDescription: params.serviceDescription,
        baseAmountUSD: cleanPay,
        commissionRate: 100,
        commissionAmountUSD: cleanPay,
        notes: params.notes,
      });
      return;
    }

    // Limpiar localmente de deletedIds si el usuario borró manualmente antes y ahora reasigna corte/costura
    if (deletedIdsRef.current.serviceCommissions.includes(params.commId)) {
      const nextDel = {
        ...deletedIdsRef.current,
        serviceCommissions: deletedIdsRef.current.serviceCommissions.filter(
          (id) => id !== params.commId
        ),
      };
      deletedIdsRef.current = nextDel;
      setDeletedIds(nextDel);
    }

    const newComm: ServiceCommission = {
      id: params.commId,
      ...(params.serviceOrderId ? { serviceOrderId: params.serviceOrderId } : {}),
      ...(params.saleId ? { saleId: params.saleId } : {}),
      roleTag: params.roleTag,
      orderNumber: params.orderNumber,
      technicianId: tech.id,
      technicianName: tech.name,
      technicianPhone: tech.phone,
      motorcycleLabel: params.motorcycleLabel,
      customerName: params.customerName,
      serviceDescription: params.serviceDescription,
      baseAmountUSD: cleanPay,
      commissionRate: 100,
      commissionAmountUSD: cleanPay,
      paidAmountUSD: 0,
      status: 'PENDIENTE',
      workDate: params.workDate,
      createdAt: new Date().toISOString(),
      ...(params.notes ? { notes: params.notes } : {}),
    };

    const next = [newComm, ...serviceCommissionsRef.current];
    serviceCommissionsRef.current = next;
    setServiceCommissions(next);
    syncServiceCommissionToFirestore(newComm).catch(() => {});
  };

  const syncCoverFabricationLaborCommissionsForOrder = (order: ServiceOrder) => {
    if (!order || order.skipCommissionSync) return;
    const baseKey = order.sourceSaleId || order.id;
    const safeId = baseKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 110);
    const labor = order.coverFabricationLabor;
    const coverModel =
      order.coverProduction?.coverModel ||
      order.partsUsed?.find((p) => isSeatCoverSaleItem(p))?.name ||
      order.motorcycle?.model ||
      'Forro de Asiento';
    const motorcycleLabel = isSeatCoverOrder(order)
      ? `Solo Forro · ${coverModel}`
      : `Asiento · ${coverModel}`;
    const notePrefix = order.sourceInvoiceNumber
      ? `POS ${order.sourceInvoiceNumber} · `
      : '';
    const totalCoverCostNote =
      labor?.totalCoverCostUSD !== undefined
        ? `${notePrefix}Incluido en costo del forro ($${Number(labor.totalCoverCostUSD).toFixed(2)})`
        : `${notePrefix}Incluido en costo del forro`;

    upsertDeterministicCoverLaborCommission({
      commId: `comm-cut-${safeId}`,
      roleTag: 'CORTE_FORRO',
      serviceOrderId: order.id,
      saleId: order.sourceSaleId,
      orderNumber: order.sourceInvoiceNumber || order.orderNumber,
      technicianId: labor?.cutterTechnicianId,
      technicianName: labor?.cutterName,
      payUSD: labor?.cutterPayUSD || 0,
      motorcycleLabel,
      customerName: order.customerName,
      serviceDescription: `Corte de forro (${coverModel})`,
      workDate: order.updatedAt || order.createdAt,
      notes: totalCoverCostNote,
    });

    upsertDeterministicCoverLaborCommission({
      commId: `comm-sew-${safeId}`,
      roleTag: 'COSTURA_FORRO',
      serviceOrderId: order.id,
      saleId: order.sourceSaleId,
      orderNumber: order.sourceInvoiceNumber || order.orderNumber,
      technicianId: labor?.sewerTechnicianId,
      technicianName: labor?.sewerName,
      payUSD: labor?.sewerPayUSD || 0,
      motorcycleLabel,
      customerName: order.customerName,
      serviceDescription: `Costura de forro (${coverModel})`,
      workDate: order.updatedAt || order.createdAt,
      notes: totalCoverCostNote,
    });

    // En órdenes Solo Forro, si ya se asignó pago fijo de corte o costura, retirar comisión general impaga para evitar doble pago
    if (
      isSeatCoverOrder(order) &&
      ((labor?.cutterPayUSD || 0) > 0 || (labor?.sewerPayUSD || 0) > 0)
    ) {
      const generalUnpaid = serviceCommissionsRef.current.filter(
        (c) =>
          c.serviceOrderId === order.id &&
          (!c.roleTag || c.roleTag === 'GENERAL') &&
          c.paidAmountUSD <= 0.01
      );
      generalUnpaid.forEach((c) => deleteServiceCommission(c.id));
    }
  };

  const syncCoverFabricationLaborCommissionsForSale = (sale: Sale) => {
    if (!sale || sale.serviceOrderId) return;
    const safeId = sale.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 110);
    const labor = sale.coverFabricationLabor;
    const coverItemNames = (sale.items || [])
      .filter((item) => isSeatCoverSaleItem(item))
      .map((item) => item.name)
      .filter(Boolean);
    const coverLabel = coverItemNames.length > 0 ? coverItemNames.join(', ') : 'Forro de Asiento';
    const totalCoverCostNote =
      labor?.totalCoverCostUSD !== undefined
        ? `Venta POS · Incluido en costo del forro ($${Number(labor.totalCoverCostUSD).toFixed(2)})`
        : 'Venta POS · Incluido en costo del forro';

    upsertDeterministicCoverLaborCommission({
      commId: `comm-cut-${safeId}`,
      roleTag: 'CORTE_FORRO',
      saleId: sale.id,
      orderNumber: sale.invoiceNumber,
      technicianId: labor?.cutterTechnicianId,
      technicianName: labor?.cutterName,
      payUSD: labor?.cutterPayUSD || 0,
      motorcycleLabel: `Venta Forro · ${coverLabel}`,
      customerName: sale.customerName,
      serviceDescription: `Corte de forro (${coverLabel})`,
      workDate: sale.createdAt,
      notes: totalCoverCostNote,
    });

    upsertDeterministicCoverLaborCommission({
      commId: `comm-sew-${safeId}`,
      roleTag: 'COSTURA_FORRO',
      saleId: sale.id,
      orderNumber: sale.invoiceNumber,
      technicianId: labor?.sewerTechnicianId,
      technicianName: labor?.sewerName,
      payUSD: labor?.sewerPayUSD || 0,
      motorcycleLabel: `Venta Forro · ${coverLabel}`,
      customerName: sale.customerName,
      serviceDescription: `Costura de forro (${coverLabel})`,
      workDate: sale.createdAt,
      notes: totalCoverCostNote,
    });
  };

  const autoSyncServiceOrderCommissionIfMatched = (order: ServiceOrder) => {
    if (order.skipCommissionSync) return;
    // En Solo Forro con pagos explícitos de corte/costura, evitar generar una comisión general adicional
    if (
      isSeatCoverOrder(order) &&
      ((order.coverFabricationLabor?.cutterPayUSD || 0) > 0 ||
        (order.coverFabricationLabor?.sewerPayUSD || 0) > 0)
    ) {
      return;
    }
    const baseUSD = getOrderCommissionBaseUSD(order);
    if (baseUSD <= 0) return;
    const rawTechName = (order.assignedTechnician || '').trim();
    if (!rawTechName && !order.assignedTechnicianId) return;

    const matchedTech =
      (order.assignedTechnicianId
        ? techniciansRef.current.find((t) => t.id === order.assignedTechnicianId)
        : undefined) ||
      techniciansRef.current.find(
        (t) => normalizeNameKey(t.name) === normalizeNameKey(rawTechName)
      );
    if (!matchedTech) return;

    const existingComm = serviceCommissionsRef.current.find(
      (c) => c.serviceOrderId === order.id && (!c.roleTag || c.roleTag === 'GENERAL')
    );
    if (existingComm) {
      if (existingComm.status === 'PENDIENTE' && existingComm.paidAmountUSD <= 0.01) {
        updateServiceCommission(existingComm.id, {
          baseAmountUSD: baseUSD,
          motorcycleLabel:
            order.entryType === 'ASIENTO'
              ? `Asiento · ${order.motorcycle.model}`
              : `${order.motorcycle.brand} ${order.motorcycle.model} (${order.motorcycle.plate})`,
          customerName: order.customerName,
          serviceDescription: getOrderServiceDescription(order),
        });
      }
      return;
    }

    syncServiceOrderToCommission(order, {
      technicianId: matchedTech.id,
      technicianName: matchedTech.name,
      commissionRate: matchedTech.commissionRate,
    });
  };

  const syncServiceOrderToCommission = (
    order: ServiceOrder,
    options?: {
      technicianId?: string;
      technicianName?: string;
      commissionRate?: number;
      baseAmountUSD?: number;
    }
  ): ServiceCommission | null => {
    const existing = serviceCommissionsRef.current.find(
      (c) => c.serviceOrderId === order.id && (!c.roleTag || c.roleTag === 'GENERAL')
    );
    if (existing) return existing;

    const baseAmountUSD =
      options?.baseAmountUSD !== undefined
        ? Math.max(0, Math.round(options.baseAmountUSD * 100) / 100)
        : getOrderCommissionBaseUSD(order);
    if (baseAmountUSD <= 0) return null;

    const targetTechName = (options?.technicianName || order.assignedTechnician || '').trim();
    let tech: Technician | undefined;
    if (options?.technicianId) {
      tech = techniciansRef.current.find((t) => t.id === options.technicianId);
    }
    if (!tech && targetTechName) {
      tech = techniciansRef.current.find(
        (t) => normalizeNameKey(t.name) === normalizeNameKey(targetTechName)
      );
    }
    if (!tech && targetTechName) {
      tech = addTechnician({
        name: targetTechName,
        phone: '',
        specialty: order.serviceType || 'Mecánica General',
        commissionRate: options?.commissionRate !== undefined ? options.commissionRate : 50,
        active: true,
      });
    }
    if (!tech) return null;

    const rate =
      options?.commissionRate !== undefined ? options.commissionRate : tech.commissionRate;

    return addServiceCommission({
      serviceOrderId: order.id,
      roleTag: 'GENERAL',
      orderNumber: order.orderNumber,
      technicianId: tech.id,
      technicianName: tech.name,
      technicianPhone: tech.phone,
      motorcycleLabel:
        order.entryType === 'ASIENTO'
          ? `Asiento · ${order.motorcycle.model}`
          : `${order.motorcycle.brand} ${order.motorcycle.model} · ${order.motorcycle.plate}`,
      customerName: order.customerName,
      serviceDescription: getOrderServiceDescription(order),
      baseAmountUSD,
      commissionRate: rate,
      workDate: order.updatedAt || order.createdAt,
    });
  };

  const syncAllPendingServiceOrdersToCommissions = (
    defaultRate: number = 50
  ): { created: number; createdTechnicians: number } => {
    const initialTechCount = techniciansRef.current.length;
    let created = 0;
    const existingOrderIds = new Set(
      serviceCommissionsRef.current
        .filter((c) => !c.roleTag || c.roleTag === 'GENERAL')
        .map((c) => c.serviceOrderId)
        .filter(Boolean)
    );

    for (const order of serviceOrdersRef.current) {
      if (order.skipCommissionSync) continue;
      if (
        isSeatCoverOrder(order) &&
        ((order.coverFabricationLabor?.cutterPayUSD || 0) > 0 ||
          (order.coverFabricationLabor?.sewerPayUSD || 0) > 0)
      ) {
        continue;
      }
      if (existingOrderIds.has(order.id)) continue;
      if (order.status !== 'CULMINADA' && order.status !== 'ENTREGADA') continue;
      const baseUSD = getOrderCommissionBaseUSD(order);
      if (baseUSD <= 0) continue;
      const techName = (order.assignedTechnician || '').trim();
      if (!techName) continue;

      const result = syncServiceOrderToCommission(order, {
        technicianName: techName,
        commissionRate: defaultRate,
      });
      if (result) {
        created++;
        existingOrderIds.add(order.id);
      }
    }

    return {
      created,
      createdTechnicians: Math.max(0, techniciansRef.current.length - initialTechCount),
    };
  };

  const payTechnicianCommissions = (params: {
    technicianId: string;
    commissionIds?: string[];
    amountUSD?: number;
    paymentMethod: PaymentMethod;
    reference?: string;
    notes?: string;
    customPayoutNumber?: string;
    technicianPhoneOverride?: string;
    treasuryAccountId?: string;
    payoutDate?: string;
  }): TechnicianPayout | null => {
    const existingTech = techniciansRef.current.find((t) => t.id === params.technicianId);
    const matchedCommsById = serviceCommissionsRef.current.filter(
      (c) => c.technicianId === params.technicianId
    );

    if (!existingTech && matchedCommsById.length === 0) return null;

    const cleanOverridePhone = (params.technicianPhoneOverride || '').trim();
    const firstComm = matchedCommsById[0];

    const resolvedTech: Technician = existingTech
      ? {
          ...existingTech,
          phone: cleanOverridePhone || existingTech.phone || '',
        }
      : {
          id: params.technicianId,
          name: firstComm?.technicianName || 'Técnico de Taller',
          phone: cleanOverridePhone || firstComm?.technicianPhone || '',
          commissionRate: firstComm?.commissionRate ?? 50,
          active: true,
          createdAt: firstComm?.createdAt || new Date().toISOString(),
        };

    // Persist newly supplied phone onto saved technician if previously blank
    if (existingTech && cleanOverridePhone && cleanOverridePhone !== (existingTech.phone || '').trim()) {
      const updatedTechRec: Technician = {
        ...existingTech,
        phone: cleanOverridePhone,
        updatedAt: new Date().toISOString(),
      };
      const nextTechList = techniciansRef.current.map((t) =>
        t.id === existingTech.id ? updatedTechRec : t
      );
      techniciansRef.current = nextTechList;
      setTechnicians(nextTechList);
      try {
        safeSetStorageItem(STORAGE_KEYS.TECHNICIANS, JSON.stringify(nextTechList));
      } catch {}
      syncTechnicianToFirestore(updatedTechRec).catch(() => {});
    }

    const allTechComms = serviceCommissionsRef.current.filter(
      (c) => c.technicianId === resolvedTech.id
    );

    const selectedSet =
      params.commissionIds && params.commissionIds.length > 0
        ? new Set(params.commissionIds)
        : null;

    // Sort oldest pending commissions first (FIFO)
    const eligiblePending = allTechComms
      .filter((c) => {
        const pending = Math.max(0, c.commissionAmountUSD - c.paidAmountUSD);
        if (pending <= 0.005) return false;
        if (selectedSet && !selectedSet.has(c.id)) return false;
        return true;
      })
      .sort((a, b) => (a.workDate || a.createdAt).localeCompare(b.workDate || b.createdAt));

    const totalEligiblePending =
      Math.round(
        eligiblePending.reduce(
          (acc, c) => acc + Math.max(0, c.commissionAmountUSD - c.paidAmountUSD),
          0
        ) * 100
      ) / 100;

    if (totalEligiblePending <= 0) return null;

    const requestedAmount =
      params.amountUSD !== undefined && params.amountUSD > 0
        ? Math.min(totalEligiblePending, Math.round(params.amountUSD * 100) / 100)
        : totalEligiblePending;

    if (requestedAmount <= 0) return null;

    let remainingToAllocate = requestedAmount;
    const payoutItems: TechnicianPayoutItem[] = [];
    const updatedMap = new Map<string, ServiceCommission>();

    for (const comm of eligiblePending) {
      if (remainingToAllocate <= 0.005) break;
      const pendingThis = Math.max(0, comm.commissionAmountUSD - comm.paidAmountUSD);
      const payNow = Math.min(pendingThis, remainingToAllocate);
      const roundedPayNow = Math.round(payNow * 100) / 100;
      if (roundedPayNow <= 0) continue;

      const newPaid = Math.min(
        comm.commissionAmountUSD,
        Math.round((comm.paidAmountUSD + roundedPayNow) * 100) / 100
      );
      const remainingAfter = Math.max(
        0,
        Math.round((comm.commissionAmountUSD - newPaid) * 100) / 100
      );

      const updatedComm: ServiceCommission = {
        ...comm,
        paidAmountUSD: newPaid,
        technicianPhone: resolvedTech.phone || comm.technicianPhone,
        status: computeCommissionStatus(comm.commissionAmountUSD, newPaid),
        updatedAt: new Date().toISOString(),
      };
      updatedMap.set(comm.id, updatedComm);

      payoutItems.push({
        commissionId: comm.id,
        orderNumber: comm.orderNumber,
        motorcycleLabel: comm.motorcycleLabel,
        serviceDescription: comm.serviceDescription,
        baseAmountUSD: comm.baseAmountUSD,
        commissionRate: comm.commissionRate,
        commissionAmountUSD: comm.commissionAmountUSD,
        amountPaidInThisPayoutUSD: roundedPayNow,
        previousPaidUSD: comm.paidAmountUSD,
        remainingAfterPayoutUSD: remainingAfter,
      });

      remainingToAllocate = Math.round((remainingToAllocate - roundedPayNow) * 100) / 100;
    }

    if (payoutItems.length === 0) return null;

    const nextComms = serviceCommissionsRef.current.map((c) => updatedMap.get(c.id) || c);
    serviceCommissionsRef.current = nextComms;
    setServiceCommissions(nextComms);
    try {
      safeSetStorageItem(STORAGE_KEYS.SERVICE_COMMISSIONS, JSON.stringify(nextComms));
    } catch {}
    updatedMap.forEach((c) => {
      pendingSyncCommissionIdsRef.current.add(c.id);
      syncServiceCommissionToFirestore(c)
        .then(() => pendingSyncCommissionIdsRef.current.delete(c.id))
        .catch(() => {});
    });

    // Compute exact total debt & total paid for this technician AFTER this payout
    const techCommsAfter = nextComms.filter((c) => c.technicianId === resolvedTech.id);
    const remainingDebtUSD = Math.max(
      0,
      Math.round(
        techCommsAfter.reduce(
          (acc, c) => acc + Math.max(0, c.commissionAmountUSD - c.paidAmountUSD),
          0
        ) * 100
      ) / 100
    );
    const totalPaidAfterUSD =
      Math.round(techCommsAfter.reduce((acc, c) => acc + c.paidAmountUSD, 0) * 100) / 100;

    const rate = settingsRef.current.bcvRate || 1;
    const actualPaidUSD =
      Math.round(
        payoutItems.reduce((acc, it) => acc + it.amountPaidInThisPayoutUSD, 0) * 100
      ) / 100;

    const year = new Date().getFullYear();
    const maxSeq = technicianPayoutsRef.current.reduce((max, p) => {
      const match = String(p.payoutNumber || '').match(/(\d+)$/);
      const num = match ? parseInt(match[1], 10) : 0;
      return num > max ? num : max;
    }, technicianPayoutsRef.current.length);
    const payoutNumber =
      params.customPayoutNumber?.trim() ||
      `LIQ-${year}-${String(maxSeq + 1).padStart(4, '0')}`;

    const amountBs = Math.round(actualPaidUSD * rate * 100) / 100;

    // Deduct from selected Business Treasury Account if specified
    let treasuryResult: ReturnType<AppContextType['recordTreasuryMovement']> = null;
    if (params.treasuryAccountId && actualPaidUSD > 0) {
      const targetAccount = treasuryAccountsRef.current.find(
        (a) => a.id === params.treasuryAccountId && !a.isPersonalAccount
      );
      if (targetAccount) {
        const todayStr = new Date().toISOString().split('T')[0];
        treasuryResult = recordTreasuryMovement({
          date: params.payoutDate || todayStr,
          type: 'GASTO',
          accountId: targetAccount.id,
          category: 'Comisiones de Técnicos / Taller',
          description: `Pago comisión taller #${payoutNumber} - ${resolvedTech.name}`,
          amountInput: targetAccount.currency === 'BS' ? amountBs : actualPaidUSD,
          inputCurrency: targetAccount.currency,
          bcvRate: rate,
          reference: params.reference?.trim() || payoutNumber,
          notes: params.notes?.trim() || undefined,
          syncToExpense: false,
        });
      }
    }

    const newPayout: TechnicianPayout = {
      id: `pay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      payoutNumber,
      technicianId: resolvedTech.id,
      technicianName: resolvedTech.name,
      technicianPhone: resolvedTech.phone,
      technicianDocument: resolvedTech.documentId,
      amountUSD: actualPaidUSD,
      bcvRate: rate,
      amountBs,
      paymentMethod: params.paymentMethod,
      reference: params.reference?.trim() || undefined,
      notes: params.notes?.trim() || undefined,
      treasuryAccountId: treasuryResult ? treasuryResult.account.id : undefined,
      treasuryAccountName: treasuryResult ? treasuryResult.account.name : undefined,
      treasuryMovementId: treasuryResult ? treasuryResult.movement.id : undefined,
      deductedFromTreasury: Boolean(treasuryResult),
      commissionItems: payoutItems,
      totalPaidToTechnicianAfterPayoutUSD: totalPaidAfterUSD,
      remainingDebtUSD,
      remainingDebtBs: Math.round(remainingDebtUSD * rate * 100) / 100,
      createdAt: new Date().toISOString(),
    };

    const nextPayouts = [newPayout, ...technicianPayoutsRef.current];
    technicianPayoutsRef.current = nextPayouts;
    setTechnicianPayouts(nextPayouts);
    try {
      safeSetStorageItem(STORAGE_KEYS.TECH_PAYOUTS, JSON.stringify(nextPayouts));
    } catch {}
    syncTechnicianPayoutToFirestore(newPayout).catch(() => {});

    return newPayout;
  };

  const updateTechnicianPayout: AppContextType['updateTechnicianPayout'] = (payoutId, updates) => {
    const existing = technicianPayoutsRef.current.find((p) => p.id === payoutId);
    if (!existing) return null;

    const now = new Date().toISOString();
    const nextPaymentMethod = updates.paymentMethod ?? existing.paymentMethod;
    const nextReference =
      updates.reference !== undefined ? updates.reference.trim() || undefined : existing.reference;
    const nextNotes =
      updates.notes !== undefined ? updates.notes.trim() || undefined : existing.notes;

    const existingMovement = existing.treasuryMovementId
      ? treasuryMovementsRef.current.find((m) => m.id === existing.treasuryMovementId)
      : undefined;

    let nextTreasuryAccountId = existing.treasuryAccountId;
    let nextTreasuryAccountName = existing.treasuryAccountName;
    let nextTreasuryMovementId = existingMovement?.id;
    let nextDeductedFromTreasury = Boolean(existingMovement);

    if (updates.treasuryAccountId !== undefined) {
      if (!updates.treasuryAccountId) {
        if (existingMovement) {
          deleteTreasuryMovement(existingMovement.id, true);
        }
        nextTreasuryAccountId = undefined;
        nextTreasuryAccountName = undefined;
        nextTreasuryMovementId = undefined;
        nextDeductedFromTreasury = false;
      } else {
        const targetAccount = treasuryAccountsRef.current.find(
          (a) => a.id === updates.treasuryAccountId && !a.isPersonalAccount
        );
        if (targetAccount) {
          const rate = existing.bcvRate || settingsRef.current.bcvRate || 1;
          const payoutBs =
            Number(existing.amountBs) > 0
              ? Number(existing.amountBs)
              : Math.round((Number(existing.amountUSD) || 0) * rate * 100) / 100;
          const amountInput =
            targetAccount.currency === 'BS' ? payoutBs : Number(existing.amountUSD) || 0;
          const description = `Pago comisión taller #${existing.payoutNumber} - ${existing.technicianName}`;
          const movRef = nextReference || existing.payoutNumber;

          if (existingMovement) {
            const updatedMov = updateTreasuryMovement(existingMovement.id, {
              date:
                existingMovement.date ||
                (existing.createdAt ? existing.createdAt.split('T')[0] : now.split('T')[0]),
              type: 'GASTO',
              accountId: targetAccount.id,
              category: existingMovement.category || 'Comisiones de Técnicos / Taller',
              description: existingMovement.description || description,
              amountInput,
              inputCurrency: targetAccount.currency,
              bcvRate: rate,
              reference: movRef,
              notes: nextNotes,
            });
            if (updatedMov) {
              nextTreasuryAccountId = updatedMov.account.id;
              nextTreasuryAccountName = updatedMov.account.name;
              nextTreasuryMovementId = updatedMov.movement.id;
              nextDeductedFromTreasury = true;
            }
          } else {
            const createdMov = recordTreasuryMovement({
              date: existing.createdAt ? existing.createdAt.split('T')[0] : now.split('T')[0],
              type: 'GASTO',
              accountId: targetAccount.id,
              category: 'Comisiones de Técnicos / Taller',
              description,
              amountInput,
              inputCurrency: targetAccount.currency,
              bcvRate: rate,
              reference: movRef,
              notes: nextNotes,
              syncToExpense: false,
            });
            if (createdMov) {
              nextTreasuryAccountId = createdMov.account.id;
              nextTreasuryAccountName = createdMov.account.name;
              nextTreasuryMovementId = createdMov.movement.id;
              nextDeductedFromTreasury = true;
            }
          }
        }
      }
    } else if (existingMovement && (updates.reference !== undefined || updates.notes !== undefined)) {
      const linkedAcc = treasuryAccountsRef.current.find((a) => a.id === existingMovement.accountId);
      if (linkedAcc) {
        const rate = existingMovement.bcvRate || existing.bcvRate || settingsRef.current.bcvRate || 1;
        const amountInput =
          linkedAcc.currency === 'BS'
            ? Number(existingMovement.amountBs) || Number(existing.amountBs)
            : Number(existingMovement.amountUSD) || Number(existing.amountUSD);
        updateTreasuryMovement(existingMovement.id, {
          date: existingMovement.date,
          type: existingMovement.type,
          accountId: linkedAcc.id,
          category: existingMovement.category,
          description: existingMovement.description,
          amountInput,
          inputCurrency: linkedAcc.currency,
          bcvRate: rate,
          reference: nextReference || existing.payoutNumber,
          notes: nextNotes,
        });
      }
    }

    const updatedPayout: TechnicianPayout = {
      ...existing,
      paymentMethod: nextPaymentMethod,
      reference: nextReference,
      notes: nextNotes,
      treasuryAccountId: nextTreasuryAccountId,
      treasuryAccountName: nextTreasuryAccountName,
      treasuryMovementId: nextTreasuryMovementId,
      deductedFromTreasury: nextDeductedFromTreasury,
      updatedAt: now,
    };

    const nextPayouts = technicianPayoutsRef.current.map((p) =>
      p.id === payoutId ? updatedPayout : p
    );
    technicianPayoutsRef.current = nextPayouts;
    setTechnicianPayouts(nextPayouts);
    try {
      safeSetStorageItem(STORAGE_KEYS.TECH_PAYOUTS, JSON.stringify(nextPayouts));
    } catch {}
    syncTechnicianPayoutToFirestore(updatedPayout).catch(() => {});

    return updatedPayout;
  };

  const registerRetroactiveCommissionPayout: AppContextType['registerRetroactiveCommissionPayout'] = (
    params
  ) => {
    const comm = serviceCommissionsRef.current.find((c) => c.id === params.commissionId);
    if (!comm) return null;

    const paidUSD = Math.round((params.amountUSD !== undefined ? params.amountUSD : comm.paidAmountUSD) * 100) / 100;
    if (paidUSD <= 0.005) return null;

    const targetAccount = treasuryAccountsRef.current.find(
      (a) => a.id === params.treasuryAccountId && !a.isPersonalAccount
    );
    if (!targetAccount) return null;

    const rate = settingsRef.current.bcvRate || 1;
    const amountBs = Math.round(paidUSD * rate * 100) / 100;

    const year = new Date().getFullYear();
    const maxSeq = technicianPayoutsRef.current.reduce((max, p) => {
      const match = String(p.payoutNumber || '').match(/(\d+)$/);
      const num = match ? parseInt(match[1], 10) : 0;
      return num > max ? num : max;
    }, technicianPayoutsRef.current.length);
    const payoutNumber = `LIQ-${year}-${String(maxSeq + 1).padStart(4, '0')}`;

    const payDate = (comm.workDate || comm.createdAt || new Date().toISOString()).split('T')[0];
    const treasuryResult = recordTreasuryMovement({
      date: payDate,
      type: 'GASTO',
      accountId: targetAccount.id,
      category: 'Comisiones de Técnicos / Taller',
      description: `Pago comisión taller #${payoutNumber} - ${comm.technicianName} (${comm.orderNumber})`,
      amountInput: targetAccount.currency === 'BS' ? amountBs : paidUSD,
      inputCurrency: targetAccount.currency,
      bcvRate: rate,
      reference: params.reference?.trim() || payoutNumber,
      notes: params.notes?.trim() || undefined,
      syncToExpense: false,
    });
    if (!treasuryResult) return null;

    const techComms = serviceCommissionsRef.current.filter(
      (c) => c.technicianId === comm.technicianId
    );
    const remainingDebtUSD = Math.max(
      0,
      Math.round(
        techComms.reduce(
          (acc, c) => acc + Math.max(0, c.commissionAmountUSD - c.paidAmountUSD),
          0
        ) * 100
      ) / 100
    );
    const totalPaidAfterUSD =
      Math.round(techComms.reduce((acc, c) => acc + c.paidAmountUSD, 0) * 100) / 100;

    const tech = techniciansRef.current.find((t) => t.id === comm.technicianId);
    const newPayout: TechnicianPayout = {
      id: `pay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      payoutNumber,
      technicianId: comm.technicianId,
      technicianName: comm.technicianName,
      technicianPhone: tech?.phone || comm.technicianPhone,
      technicianDocument: tech?.documentId,
      amountUSD: paidUSD,
      bcvRate: rate,
      amountBs,
      paymentMethod: params.paymentMethod,
      reference: params.reference?.trim() || undefined,
      notes: params.notes?.trim() || undefined,
      treasuryAccountId: treasuryResult.account.id,
      treasuryAccountName: treasuryResult.account.name,
      treasuryMovementId: treasuryResult.movement.id,
      deductedFromTreasury: true,
      commissionItems: [
        {
          commissionId: comm.id,
          orderNumber: comm.orderNumber,
          motorcycleLabel: comm.motorcycleLabel,
          serviceDescription: comm.serviceDescription,
          baseAmountUSD: comm.baseAmountUSD,
          commissionRate: comm.commissionRate,
          commissionAmountUSD: comm.commissionAmountUSD,
          amountPaidInThisPayoutUSD: paidUSD,
          previousPaidUSD: 0,
          remainingAfterPayoutUSD: Math.max(
            0,
            Math.round((comm.commissionAmountUSD - comm.paidAmountUSD) * 100) / 100
          ),
        },
      ],
      totalPaidToTechnicianAfterPayoutUSD: totalPaidAfterUSD,
      remainingDebtUSD,
      remainingDebtBs: Math.round(remainingDebtUSD * rate * 100) / 100,
      createdAt: new Date().toISOString(),
    };

    const nextPayouts = [newPayout, ...technicianPayoutsRef.current];
    technicianPayoutsRef.current = nextPayouts;
    setTechnicianPayouts(nextPayouts);
    try {
      safeSetStorageItem(STORAGE_KEYS.TECH_PAYOUTS, JSON.stringify(nextPayouts));
    } catch {}
    syncTechnicianPayoutToFirestore(newPayout).catch(() => {});

    return newPayout;
  };

  const deleteTechnicianPayout = (payoutId: string, revertPaidAmounts: boolean = true) => {
    const payout = technicianPayoutsRef.current.find((p) => p.id === payoutId);
    if (
      payout?.treasuryMovementId &&
      treasuryMovementsRef.current.some((m) => m.id === payout.treasuryMovementId)
    ) {
      deleteTreasuryMovement(payout.treasuryMovementId, true);
    }

    recordDeleted('technicianPayouts', [payoutId]);
    removeTechnicianPayoutFromFirestore(payoutId).catch(() => {});

    if (payout && revertPaidAmounts && Array.isArray(payout.commissionItems)) {
      const revertByCommId = new Map<string, number>();
      payout.commissionItems.forEach((it) => {
        revertByCommId.set(
          it.commissionId,
          (revertByCommId.get(it.commissionId) || 0) + it.amountPaidInThisPayoutUSD
        );
      });

      const updatedComms: ServiceCommission[] = [];
      const nextComms = serviceCommissionsRef.current.map((c) => {
        const revertAmt = revertByCommId.get(c.id);
        if (!revertAmt) return c;
        const nextPaid = Math.max(0, Math.round((c.paidAmountUSD - revertAmt) * 100) / 100);
        const updatedC: ServiceCommission = {
          ...c,
          paidAmountUSD: nextPaid,
          status: computeCommissionStatus(c.commissionAmountUSD, nextPaid),
          updatedAt: new Date().toISOString(),
        };
        updatedComms.push(updatedC);
        return updatedC;
      });
      serviceCommissionsRef.current = nextComms;
      setServiceCommissions(nextComms);
      try {
        safeSetStorageItem(STORAGE_KEYS.SERVICE_COMMISSIONS, JSON.stringify(nextComms));
      } catch {}
      updatedComms.forEach((c) => syncServiceCommissionToFirestore(c).catch(() => {}));
    }

    const nextPayouts = technicianPayoutsRef.current.filter((p) => p.id !== payoutId);
    technicianPayoutsRef.current = nextPayouts;
    setTechnicianPayouts(nextPayouts);
    try {
      safeSetStorageItem(STORAGE_KEYS.TECH_PAYOUTS, JSON.stringify(nextPayouts));
    } catch {}
  };

  const pendingTechniciansCommissionUSD = useMemo(() => {
    return (
      Math.round(
        serviceCommissions.reduce(
          (sum, c) => sum + Math.max(0, c.commissionAmountUSD - c.paidAmountUSD),
          0
        ) * 100
      ) / 100
    );
  }, [serviceCommissions]);

  const pendingTechniciansCommissionBs = pendingTechniciansCommissionUSD * settings.bcvRate;

  // Suppliers & Purchase Orders Operations
  const generateNextSupplierCode = (): string => {
    let maxNum = suppliersRef.current.length;
    suppliersRef.current.forEach((s) => {
      const match = (s.code || '').match(/(\d+)$/);
      if (match) {
        const parsed = parseInt(match[1], 10);
        if (!isNaN(parsed) && parsed > maxNum) maxNum = parsed;
      }
    });
    return `PROV-${String(maxNum + 1).padStart(3, '0')}`;
  };

  const addSupplier = (supplierData: Omit<Supplier, 'id' | 'createdAt' | 'updatedAt'>): Supplier => {
    const now = new Date().toISOString();
    const newSupplier: Supplier = {
      ...supplierData,
      id: `sup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code: (supplierData.code || '').trim().toUpperCase() || generateNextSupplierCode(),
      name: (supplierData.name || '').trim(),
      vendorName: (supplierData.vendorName || '').trim(),
      vendorPhone: (supplierData.vendorPhone || '').trim(),
      createdAt: now,
      updatedAt: now,
    };
    const nextList = [...suppliersRef.current, newSupplier].sort((a, b) =>
      (a.name || '').localeCompare(b.name || '', 'es', { sensitivity: 'base' })
    );
    suppliersRef.current = nextList;
    setSuppliers(nextList);
    syncSupplierToFirestore(newSupplier).catch(() => {});
    return newSupplier;
  };

  const updateSupplier = (id: string, updates: Partial<Supplier>) => {
    const existing = suppliersRef.current.find((s) => s.id === id);
    if (!existing) return;
    const updatedSupplier: Supplier = {
      ...existing,
      ...updates,
      code: updates.code !== undefined ? updates.code.trim().toUpperCase() : existing.code,
      updatedAt: new Date().toISOString(),
    };
    const nextList = suppliersRef.current
      .map((s) => (s.id === id ? updatedSupplier : s))
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'es', { sensitivity: 'base' }));
    suppliersRef.current = nextList;
    setSuppliers(nextList);
    syncSupplierToFirestore(updatedSupplier).catch(() => {});

    // Keep denormalized supplier snapshots updated on existing purchase orders
    const touchedOrders: PurchaseOrder[] = [];
    const nextOrders = purchaseOrdersRef.current.map((po) => {
      if (po.supplierId !== id) return po;
      const syncedPo: PurchaseOrder = {
        ...po,
        supplierCode: updatedSupplier.code,
        supplierName: updatedSupplier.name,
        vendorName: updatedSupplier.vendorName,
        vendorPhone: updatedSupplier.vendorPhone,
        updatedAt: new Date().toISOString(),
      };
      touchedOrders.push(syncedPo);
      return syncedPo;
    });
    if (touchedOrders.length > 0) {
      purchaseOrdersRef.current = nextOrders;
      setPurchaseOrders(nextOrders);
      touchedOrders.forEach((po) => syncPurchaseOrderToFirestore(po).catch(() => {}));
    }

    // Keep denormalized supplierCode updated on products and variants referencing this supplier
    const touchedProducts: Product[] = [];
    const nextProducts = productsRef.current.map((prod) => {
      let changed = false;
      let nextProd = prod;
      if (prod.supplierId === id && prod.supplierCode !== updatedSupplier.code) {
        nextProd = { ...nextProd, supplierCode: updatedSupplier.code };
        changed = true;
      }
      if (Array.isArray(prod.variants) && prod.variants.length > 0) {
        let varChanged = false;
        const nextVars = prod.variants.map((v) => {
          if (v.supplierId === id && v.supplierCode !== updatedSupplier.code) {
            varChanged = true;
            return { ...v, supplierCode: updatedSupplier.code };
          }
          return v;
        });
        if (varChanged) {
          nextProd = { ...nextProd, variants: nextVars };
          changed = true;
        }
      }
      if (changed) touchedProducts.push(nextProd);
      return nextProd;
    });
    if (touchedProducts.length > 0) {
      productsRef.current = nextProducts;
      setProducts(nextProducts);
      touchedProducts.forEach((prod) => syncProductToFirestore(prod).catch(() => {}));
    }
  };

  const deleteSupplier = (id: string) => {
    recordDeleted('suppliers', [id]);
    removeSupplierFromFirestore(id).catch(() => {});
    const nextList = suppliersRef.current.filter((s) => s.id !== id);
    suppliersRef.current = nextList;
    setSuppliers(nextList);
  };

  const roundPurchaseQty = (value: number): number =>
    Math.round(Math.max(0, Number(value) || 0) * 1000) / 1000;

  const findMatchingProductVariantIdx = (
    list: ProductVariant[],
    target: ProductVariant
  ): number => {
    if (!Array.isArray(list) || list.length === 0) return -1;
    const tId = (target.id || '').trim();
    if (tId) {
      const byId = list.findIndex((v) => v.id === tId);
      if (byId >= 0) return byId;
    }
    const tSku = (target.sku || '').trim().toLowerCase();
    if (tSku) {
      const bySku = list.findIndex((v) => (v.sku || '').trim().toLowerCase() === tSku);
      if (bySku >= 0) return bySku;
    }
    const tSig = [target.size, target.color, target.customLabel]
      .map((s) => (s || '').trim().toLowerCase())
      .join('|');
    if (tSig !== '||') {
      const bySig = list.findIndex(
        (v) =>
          [v.size, v.color, v.customLabel]
            .map((s) => (s || '').trim().toLowerCase())
            .join('|') === tSig
      );
      if (bySig >= 0) return bySig;
    }
    return -1;
  };

  const scalePurchaseVariantForInventory = (
    v: ProductVariant,
    costMultiplier: number,
    stockValue: number
  ): ProductVariant => {
    const rawCost = Number(v.costPrice);
    const scaledCost =
      Number.isFinite(rawCost) && rawCost > 0
        ? costMultiplier !== 1
          ? round2(rawCost * costMultiplier)
          : round2(rawCost)
        : undefined;
    return {
      ...v,
      stock: roundPurchaseQty(stockValue),
      ...(scaledCost !== undefined ? { costPrice: scaledCost } : {}),
    };
  };

  const normalizePurchaseOrderItemFinancials = (
    it: PurchaseOrderItem,
    roundUnitCost2: boolean
  ): PurchaseOrderItem => {
    const tracksInv = it.tracksInventory !== false;
    const salePrice =
      it.salePriceUSD !== undefined && !isNaN(Number(it.salePriceUSD))
        ? round4(Math.max(0, Number(it.salePriceUSD)))
        : undefined;

    if (it.hasVariants && Array.isArray(it.variants) && it.variants.length > 0) {
      const normVariants = normalizeProductVariants(it.variants);
      if (normVariants.length > 0) {
        if (tracksInv) {
          const varQty = computeTotalVariantStock(normVariants);
          const qty = varQty > 0 ? varQty : Math.max(0.001, roundPurchaseQty(it.quantity || 1));
          const totalCost = round2(
            normVariants.reduce(
              (sum, v) =>
                sum + Math.max(0, Number(v.stock) || 0) * Math.max(0, Number(v.costPrice) || 0),
              0
            )
          );
          const unitCost =
            qty > 0 ? round4(totalCost / qty) : round2(Math.max(0, Number(it.unitCostUSD) || 0));
          return {
            ...it,
            hasVariants: true,
            variants: normVariants,
            quantity: qty,
            unitCostUSD: unitCost,
            salePriceUSD: salePrice,
            totalCostUSD: totalCost,
          };
        }
        const qty = Math.max(0.001, roundPurchaseQty(it.quantity || 1));
        const unitCost = round4(Math.max(0, Number(it.unitCostUSD) || 0));
        return {
          ...it,
          hasVariants: true,
          variants: normVariants,
          quantity: qty,
          unitCostUSD: roundUnitCost2 ? round2(unitCost) : unitCost,
          salePriceUSD: salePrice,
          totalCostUSD: round2(qty * unitCost),
        };
      }
    }

    const qty = Math.max(0.001, roundPurchaseQty(it.quantity || 1));
    const rawUnitCost = Math.max(0, Number(it.unitCostUSD) || 0);
    const unitCost = roundUnitCost2 ? round2(rawUnitCost) : round4(rawUnitCost);
    return {
      ...it,
      quantity: qty,
      unitCostUSD: unitCost,
      salePriceUSD: salePrice,
      totalCostUSD: round2(qty * unitCost),
    };
  };

  const resolvePurchaseItemMetadataForProduct = (
    it: PurchaseOrderItem,
    existingProd: Product | undefined
  ) => {
    const cleanName = (it.name || '').trim() || existingProd?.name || 'Repuesto Nuevo';

    // Categories (register all assigned categories)
    let finalCategories: ProductCategory[];
    if (Array.isArray(it.categories) && it.categories.length > 0) {
      it.categories.forEach((c) => {
        if (typeof c === 'string' && c.trim()) addCategory(c.trim());
      });
      const normalized = normalizeProductCategories(
        it.categories,
        it.category || existingProd?.category || 'Accesorios'
      );
      finalCategories =
        normalized.length > 0
          ? normalized
          : existingProd
          ? getProductCategories(existingProd)
          : (['Accesorios'] as ProductCategory[]);
    } else if (it.category && it.category.trim()) {
      const nextPrimary = it.category.trim().replace(/\s+/g, ' ');
      addCategory(nextPrimary);
      if (existingProd) {
        const prevLower = (existingProd.category || '').trim().toLowerCase();
        const nextLower = nextPrimary.toLowerCase();
        const others = getProductCategories(existingProd).filter(
          (c) => c.trim().toLowerCase() !== prevLower && c.trim().toLowerCase() !== nextLower
        );
        finalCategories = [nextPrimary as ProductCategory, ...others];
      } else {
        finalCategories = [nextPrimary as ProductCategory];
      }
    } else if (existingProd) {
      finalCategories = getProductCategories(existingProd);
    } else {
      finalCategories = ['Accesorios'] as ProductCategory[];
    }
    const finalCategory = (finalCategories[0] || 'Accesorios') as ProductCategory;

    // Specialized motorcycle model categories
    let finalModelCategories: string[] | undefined;
    if (Array.isArray(it.modelCategories)) {
      const cleanedModels: string[] = [];
      it.modelCategories.forEach((mc) => {
        const trimmed = (mc || '').trim();
        if (!trimmed) return;
        const res = addModelCategory(trimmed);
        const canonical = res.modelCategory || trimmed;
        if (!cleanedModels.some((m) => m.toLowerCase() === canonical.toLowerCase())) {
          cleanedModels.push(canonical);
        }
      });
      finalModelCategories = cleanedModels;
    } else if (existingProd) {
      finalModelCategories = existingProd.modelCategories;
    } else {
      finalModelCategories = [];
    }

    // Images gallery (never persist raw data: base64 strings)
    const isNonDataUrl = (u: string) => Boolean(u) && !u.trim().toLowerCase().startsWith('data:');
    const singleNormalized = it.imageUrl ? normalizeImageUrl(it.imageUrl) : '';
    const cleanSingle = isNonDataUrl(singleNormalized) ? singleNormalized : '';
    let finalImageUrl = existingProd?.imageUrl || '';
    let finalImageUrls: string[] | undefined = existingProd?.imageUrls;

    if (Array.isArray(it.imageUrls)) {
      const deduped = Array.from(
        new Set(
          [...it.imageUrls, ...(cleanSingle ? [cleanSingle] : [])]
            .map((u) => normalizeImageUrl(u || ''))
            .filter(isNonDataUrl)
        )
      ).slice(0, MAX_PRODUCT_IMAGES);
      if (deduped.length > 0) {
        finalImageUrl = deduped[0];
        finalImageUrls = deduped;
      } else if (!existingProd) {
        const fallback = cleanName.toLowerCase().includes('maleta')
          ? PRESET_PRODUCT_IMAGES.maletaParaMoto
          : PRESET_PRODUCT_IMAGES.brakeKit;
        finalImageUrl = fallback;
        finalImageUrls = [fallback];
      }
    } else if (cleanSingle) {
      finalImageUrl = cleanSingle;
      if (existingProd && Array.isArray(existingProd.imageUrls) && existingProd.imageUrls.length > 0) {
        finalImageUrls = Array.from(
          new Set([cleanSingle, ...existingProd.imageUrls.filter(isNonDataUrl)])
        ).slice(0, MAX_PRODUCT_IMAGES);
      } else {
        finalImageUrls = [cleanSingle];
      }
    } else if (!finalImageUrl) {
      finalImageUrl = cleanName.toLowerCase().includes('maleta')
        ? PRESET_PRODUCT_IMAGES.maletaParaMoto
        : PRESET_PRODUCT_IMAGES.brakeKit;
      finalImageUrls = [finalImageUrl];
    }

    // Weight (0 explicitly clears prior weight when editing an existing product via the full form)
    let finalWeight: number | undefined = existingProd?.weight;
    let finalWeightUnit: Product['weightUnit'] = existingProd?.weightUnit;
    if (it.weight !== undefined) {
      const parsedW = Number(it.weight);
      if (Number.isFinite(parsedW) && parsedW > 0) {
        finalWeight = Math.round(parsedW * 1000) / 1000;
        finalWeightUnit =
          it.weightUnit === 'g'
            ? 'g'
            : it.weightUnit === 'kg'
            ? 'kg'
            : existingProd?.weightUnit === 'g'
            ? 'g'
            : 'kg';
      } else {
        finalWeight = undefined;
        finalWeightUnit = undefined;
      }
    } else if (it.weightUnit !== undefined && finalWeight && finalWeight > 0) {
      finalWeightUnit = it.weightUnit === 'g' ? 'g' : 'kg';
    }

    const nextTracksInv =
      it.tracksInventory !== undefined
        ? it.tracksInventory !== false
        : existingProd
        ? existingProd.tracksInventory !== false
        : true;
    const nextProductionTimeLabel = !nextTracksInv
      ? (it.productionTimeLabel || '').trim() ||
        existingProd?.productionTimeLabel ||
        DEFAULT_PRODUCTION_TIME_LABEL
      : undefined;
    const nextProductionTimeNote = !nextTracksInv
      ? (it.productionTimeNote || '').trim() ||
        existingProd?.productionTimeNote ||
        DEFAULT_PRODUCTION_TIME_NOTE
      : undefined;

    const nextUnitOfMeasure =
      it.unitOfMeasure !== undefined && it.unitOfMeasure.trim()
        ? it.unitOfMeasure.trim()
        : existingProd?.unitOfMeasure || 'UNIDAD';

    const nextTargetProfitPct =
      it.targetProfitPct !== undefined && Number.isFinite(Number(it.targetProfitPct))
        ? Number(it.targetProfitPct)
        : existingProd?.targetProfitPct;

    const nextWholesaleTiers =
      it.wholesaleTiers !== undefined
        ? normalizeWholesaleTiers(it.wholesaleTiers)
        : existingProd?.wholesaleTiers;

    return {
      cleanName,
      finalCategory,
      finalCategories,
      finalModelCategories,
      finalImageUrl,
      finalImageUrls,
      finalWeight,
      finalWeightUnit,
      nextTracksInv,
      nextProductionTimeLabel,
      nextProductionTimeNote,
      nextUnitOfMeasure,
      nextTargetProfitPct,
      nextWholesaleTiers,
    };
  };

  const matchProductIndexForPurchaseItem = (
    list: Product[],
    it: PurchaseOrderItem
  ): number => {
    const rawSku = (it.sku || '').trim();
    const normalizedSku =
      rawSku && rawSku.toUpperCase() !== 'NUEVO' ? rawSku.toLowerCase() : '';
    const isAutoVarSku = normalizedSku.startsWith('var-');
    return list.findIndex(
      (prod) =>
        (it.productId && prod.id === it.productId) ||
        (normalizedSku &&
          !isAutoVarSku &&
          !it.hasVariants &&
          !productHasVariants(prod) &&
          prod.sku &&
          prod.sku.trim().toLowerCase() === normalizedSku)
    );
  };

  const applyPurchaseItemsToInventory = (
    items: PurchaseOrderItem[],
    costMultiplier: number = 1,
    defaultInvoiceDate?: string
  ): PurchaseOrderItem[] => {
    if (!Array.isArray(items) || items.length === 0) return items;

    const safeMultiplier =
      Number.isFinite(costMultiplier) && costMultiplier > 0 ? costMultiplier : 1;
    const currentUsdtRate = calculateExchangeGap(
      settingsRef.current.bcvRate,
      settingsRef.current.usdtRate
    ).usdtRate;
    const updatedList = [...productsRef.current];
    const changedProducts: Product[] = [];
    const timestamp = Date.now();
    const resolvedItems: PurchaseOrderItem[] = [];

    items.forEach((it, index) => {
      const qty = roundPurchaseQty(it.quantity);
      const normItemVariants =
        it.hasVariants && Array.isArray(it.variants)
          ? normalizeProductVariants(it.variants)
          : [];
      const itemHasValidVariants = Boolean(it.hasVariants && normItemVariants.length > 0);
      const anchorVariant = itemHasValidVariants
        ? normItemVariants
            .slice()
            .sort((a, b) => (Number(a.salePrice) || 0) - (Number(b.salePrice) || 0))[0]
        : undefined;

      const itemMultiplier = it.applyFreight === false ? 1 : safeMultiplier;
      const baseUnitCost = itemHasValidVariants && anchorVariant?.costPrice
        ? round2(Math.max(0, Number(anchorVariant.costPrice) || 0))
        : round2(Math.max(0, Number(it.unitCostUSD) || 0));
      const unitCost = round2(baseUnitCost * itemMultiplier);
      const baseCostPriceBs =
        it.costPriceBs !== undefined && Number(it.costPriceBs) > 0
          ? Number(it.costPriceBs)
          : undefined;
      const inventoryCostPriceBs =
        itemHasValidVariants && unitCost > 0
          ? round2(unitCost * currentUsdtRate)
          : baseCostPriceBs !== undefined
          ? round2(baseCostPriceBs * itemMultiplier)
          : itemMultiplier !== 1 && it.costCurrencyOrigin !== 'BS_BCV' && unitCost > 0
          ? round2(unitCost * currentUsdtRate)
          : undefined;
      const baseRefCostUSD =
        it.referenceCostUSD !== undefined && Number(it.referenceCostUSD) > 0
          ? Number(it.referenceCostUSD)
          : undefined;
      const inventoryRefCostUSD =
        itemHasValidVariants && unitCost > 0
          ? unitCost
          : baseRefCostUSD !== undefined
          ? round2(baseRefCostUSD * itemMultiplier)
          : unitCost > 0
          ? unitCost
          : undefined;
      const salePrice =
        it.salePriceUSD !== undefined && !isNaN(Number(it.salePriceUSD))
          ? round4(Math.max(0, Number(it.salePriceUSD)))
          : undefined;

      const rawSku = (it.sku || '').trim();
      const existingIdx = matchProductIndexForPurchaseItem(updatedList, it);
      const existingProd = existingIdx >= 0 ? updatedList[existingIdx] : undefined;
      const meta = resolvePurchaseItemMetadataForProduct(it, existingProd);

      if (existingIdx >= 0 && existingProd) {
        const prod = existingProd;
        let nextHasVariants = prod.hasVariants;
        let nextVariants = prod.variants;
        let nextStock = prod.stock;
        let resolvedItemVariants = it.variants;

        if (itemHasValidVariants) {
          const itemInvoiceDate = (it.invoiceDate || '').trim() || defaultInvoiceDate || undefined;
          const merged = Array.isArray(prod.variants) ? [...prod.variants] : [];
          const mappedItemVariants: ProductVariant[] = [];
          normItemVariants.forEach((iv) => {
            const mIdx = findMatchingProductVariantIdx(merged, iv);
            const buyQty = meta.nextTracksInv ? roundPurchaseQty(iv.stock) : 0;
            const resolvedVariantDate =
              (iv.invoiceDate || '').trim() || itemInvoiceDate || undefined;
            if (mIdx >= 0) {
              const prevV = merged[mIdx];
              const hasNewCost = typeof iv.costPrice === 'number' && iv.costPrice > 0;
              const nextVariantDate = resolvedVariantDate || prevV.invoiceDate;
              const updatedV = scalePurchaseVariantForInventory(
                {
                  ...prevV,
                  ...iv,
                  id: prevV.id,
                  sku: iv.sku !== undefined ? iv.sku : prevV.sku,
                  barcode: iv.barcode !== undefined ? iv.barcode : prevV.barcode,
                  costPrice: hasNewCost ? iv.costPrice : prevV.costPrice,
                  salePrice:
                    typeof iv.salePrice === 'number' && iv.salePrice > 0
                      ? iv.salePrice
                      : prevV.salePrice,
                  salePriceRefUSD:
                    typeof iv.salePriceRefUSD === 'number' && iv.salePriceRefUSD > 0
                      ? iv.salePriceRefUSD
                      : prevV.salePriceRefUSD,
                  ...(nextVariantDate ? { invoiceDate: nextVariantDate } : {}),
                  imageUrl: iv.imageUrl !== undefined ? iv.imageUrl : prevV.imageUrl,
                },
                hasNewCost ? itemMultiplier : 1,
                meta.nextTracksInv ? (Number(prevV.stock) || 0) + buyQty : 0
              );
              merged[mIdx] = updatedV;
              mappedItemVariants.push({
                ...iv,
                id: prevV.id,
                ...(nextVariantDate ? { invoiceDate: nextVariantDate } : {}),
              });
            } else {
              const newVarWithDate: ProductVariant = {
                ...iv,
                ...(resolvedVariantDate ? { invoiceDate: resolvedVariantDate } : {}),
              };
              merged.push(scalePurchaseVariantForInventory(newVarWithDate, itemMultiplier, buyQty));
              mappedItemVariants.push(newVarWithDate);
            }
          });
          nextHasVariants = true;
          nextVariants = meta.nextTracksInv
            ? merged
            : merged.map((v) => ({ ...v, stock: 0 }));
          nextStock = meta.nextTracksInv ? computeTotalVariantStock(nextVariants) : 0;
          resolvedItemVariants = mappedItemVariants;
        } else if (it.hasVariants === false) {
          nextHasVariants = false;
          nextVariants = [];
          nextStock = meta.nextTracksInv
            ? roundPurchaseQty((Number(prod.stock) || 0) + qty)
            : 0;
        } else {
          nextStock = meta.nextTracksInv
            ? roundPurchaseQty((Number(prod.stock) || 0) + qty)
            : 0;
        }

        const updatedProd: Product = {
          ...prod,
          name: meta.cleanName,
          category: meta.finalCategory,
          categories: meta.finalCategories,
          description:
            it.description !== undefined && it.description.trim() !== ''
              ? it.description.trim()
              : prod.description,
          brand: it.brand?.trim() ? it.brand.trim() : prod.brand,
          compatibility: it.compatibility?.trim() ? it.compatibility.trim() : prod.compatibility,
          modelCategories: meta.finalModelCategories,
          warehouseLocation:
            it.warehouseLocation !== undefined
              ? it.warehouseLocation.trim() || prod.warehouseLocation
              : prod.warehouseLocation,
          invoiceDate: (it.invoiceDate || '').trim() || defaultInvoiceDate || prod.invoiceDate,
          weight: meta.finalWeight,
          weightUnit: meta.finalWeightUnit,
          unitOfMeasure: meta.nextUnitOfMeasure,
          tracksInventory: meta.nextTracksInv,
          productionTimeLabel: meta.nextProductionTimeLabel,
          productionTimeNote: meta.nextProductionTimeNote,
          barcode: nextHasVariants
            ? undefined
            : it.barcode !== undefined
            ? it.barcode.trim() || prod.barcode
            : prod.barcode,
          minStock: !meta.nextTracksInv
            ? 0
            : it.minStock !== undefined && !isNaN(Number(it.minStock))
            ? roundPurchaseQty(it.minStock)
            : prod.minStock,
          stock: nextStock,
          costPrice: unitCost > 0 ? unitCost : prod.costPrice,
          costCurrencyOrigin: it.costCurrencyOrigin ?? prod.costCurrencyOrigin,
          costPriceBs: inventoryCostPriceBs !== undefined ? inventoryCostPriceBs : prod.costPriceBs,
          referenceCostUSD:
            inventoryRefCostUSD !== undefined ? inventoryRefCostUSD : prod.referenceCostUSD,
          salePrice: salePrice !== undefined && salePrice > 0 ? salePrice : prod.salePrice,
          salePriceRefUSD:
            it.salePriceRefUSD !== undefined && Number(it.salePriceRefUSD) > 0
              ? Number(it.salePriceRefUSD)
              : prod.salePriceRefUSD,
          salePriceBsBcv:
            it.salePriceBsBcv !== undefined && Number(it.salePriceBsBcv) > 0
              ? Number(it.salePriceBsBcv)
              : prod.salePriceBsBcv,
          targetProfitPct: meta.nextTargetProfitPct,
          wholesaleTiers: meta.nextWholesaleTiers,
          hasVariants: nextHasVariants,
          variants: nextVariants,
          imageUrl: meta.finalImageUrl,
          imageUrls: meta.finalImageUrls,
        };
        updatedList[existingIdx] = updatedProd;
        const existingTouchIdx = changedProducts.findIndex((p) => p.id === updatedProd.id);
        if (existingTouchIdx >= 0) {
          changedProducts[existingTouchIdx] = updatedProd;
        } else {
          changedProducts.push(updatedProd);
        }
        resolvedItems.push({
          ...it,
          productId: updatedProd.id,
          sku: updatedProd.sku,
          invoiceDate: (it.invoiceDate || '').trim() || defaultInvoiceDate || updatedProd.invoiceDate,
          ...(itemHasValidVariants ? { variants: resolvedItemVariants } : {}),
          isNewProduct: false,
        });
      } else {
        const finalSku = itemHasValidVariants
          ? normItemVariants.find((v) => v.sku)?.sku ||
            (rawSku && rawSku.toUpperCase() !== 'NUEVO' ? rawSku.toUpperCase() : '') ||
            `VAR-${String(timestamp).slice(-5)}${index + 1}`
          : rawSku && rawSku.toUpperCase() !== 'NUEVO'
          ? rawSku.toUpperCase()
          : `REP-${String(timestamp).slice(-5)}${index + 1}`;

        const itemInvoiceDateForNew =
          (it.invoiceDate || '').trim() || defaultInvoiceDate || undefined;
        const scaledVariants = itemHasValidVariants
          ? normItemVariants.map((iv) => {
              const resolvedVarDate = (iv.invoiceDate || '').trim() || itemInvoiceDateForNew;
              return scalePurchaseVariantForInventory(
                {
                  ...iv,
                  ...(resolvedVarDate ? { invoiceDate: resolvedVarDate } : {}),
                },
                itemMultiplier,
                meta.nextTracksInv ? roundPurchaseQty(iv.stock) : 0
              );
            })
          : [];
        const initialStock = !meta.nextTracksInv
          ? 0
          : itemHasValidVariants
          ? computeTotalVariantStock(scaledVariants)
          : qty;

        const newProd: Product = {
          id: `prod-po-${timestamp}-${index}-${Math.random().toString(36).slice(2, 5)}`,
          sku: finalSku,
          barcode: itemHasValidVariants ? undefined : it.barcode?.trim() || undefined,
          name: meta.cleanName,
          category: meta.finalCategory,
          categories: meta.finalCategories,
          description: it.description?.trim() || '',
          costPrice: unitCost,
          costCurrencyOrigin: it.costCurrencyOrigin || 'DIVISAS',
          costPriceBs: inventoryCostPriceBs,
          referenceCostUSD: inventoryRefCostUSD !== undefined ? inventoryRefCostUSD : unitCost,
          salePrice: salePrice !== undefined && salePrice >= 0 ? salePrice : unitCost,
          salePriceRefUSD:
            it.salePriceRefUSD !== undefined && Number(it.salePriceRefUSD) > 0
              ? Number(it.salePriceRefUSD)
              : undefined,
          salePriceBsBcv:
            it.salePriceBsBcv !== undefined && Number(it.salePriceBsBcv) > 0
              ? Number(it.salePriceBsBcv)
              : undefined,
          targetProfitPct: meta.nextTargetProfitPct,
          unitOfMeasure: meta.nextUnitOfMeasure,
          tracksInventory: meta.nextTracksInv,
          productionTimeLabel: meta.nextProductionTimeLabel,
          productionTimeNote: meta.nextProductionTimeNote,
          stock: initialStock,
          minStock: !meta.nextTracksInv
            ? 0
            : it.minStock !== undefined && !isNaN(Number(it.minStock))
            ? roundPurchaseQty(it.minStock)
            : 2,
          brand: it.brand?.trim() || 'Genérico',
          compatibility: it.compatibility?.trim() || 'Universal',
          modelCategories: meta.finalModelCategories || [],
          warehouseLocation: it.warehouseLocation?.trim() || undefined,
          invoiceDate: (it.invoiceDate || '').trim() || defaultInvoiceDate || undefined,
          weight: meta.finalWeight,
          weightUnit: meta.finalWeightUnit,
          imageUrl: meta.finalImageUrl,
          imageUrls: meta.finalImageUrls,
          wholesaleTiers: meta.nextWholesaleTiers || [],
          hasVariants: itemHasValidVariants,
          variants: scaledVariants,
          featured: false,
        };
        updatedList.unshift(newProd);
        changedProducts.push(newProd);
        resolvedItems.push({
          ...it,
          productId: newProd.id,
          sku: newProd.sku,
          invoiceDate: (it.invoiceDate || '').trim() || defaultInvoiceDate || newProd.invoiceDate,
          ...(itemHasValidVariants ? { variants: normItemVariants } : {}),
          isNewProduct: false,
        });
      }
    });

    if (changedProducts.length > 0) {
      productsRef.current = updatedList;
      setProducts(updatedList);
      queueMicrotask(() => {
        changedProducts.forEach((p) => syncProductToFirestore(p).catch(() => {}));
      });
    }

    return resolvedItems;
  };

  const computeOrderDueDate = (days?: number): string | undefined => {
    if (!days || days <= 0) return undefined;
    const d = new Date();
    d.setDate(d.getDate() + Number(days));
    return d.toISOString().split('T')[0];
  };

  const createTreasuryDeductionForPurchasePayment = (
    orderMeta: { id: string; orderNumber: string; supplierName: string; bcvRate?: number },
    paymentRecord: PurchasePaymentRecord,
    accountId: string
  ): { movement: TreasuryMovement; updatedAccount: TreasuryAccount } | null => {
    const cleanAccountId = (accountId || '').trim();
    if (!cleanAccountId) return null;
    const account = treasuryAccountsRef.current.find((a) => a.id === cleanAccountId);
    if (!account) return null;

    const rate =
      Number(paymentRecord.bcvRate) > 0
        ? Number(paymentRecord.bcvRate)
        : settingsRef.current.bcvRate || orderMeta.bcvRate || 1;
    const amountUSD = Math.round(Math.max(0, Number(paymentRecord.amountUSD) || 0) * 100) / 100;
    if (amountUSD <= 0) return null;
    const amountBs =
      Number(paymentRecord.amountBs) > 0
        ? Math.round(Number(paymentRecord.amountBs) * 100) / 100
        : Math.round(amountUSD * rate * 100) / 100;

    const explicitNativeDelta = account.currency === 'BS' ? -amountBs : -amountUSD;
    const updatedAccount = applyAccountDelta(account, -amountUSD, rate, explicitNativeDelta);

    const now = new Date().toISOString();
    const movementDate = (paymentRecord.date || now).split('T')[0];
    const newMovement: TreasuryMovement = {
      id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      movementNumber: nextMovementNumber(),
      date: movementDate,
      type: 'GASTO',
      accountId: account.id,
      accountName: account.name,
      accountGroup: account.group,
      category: 'Proveedores',
      description: `Abono Orden #${orderMeta.orderNumber} · ${orderMeta.supplierName}`,
      amountUSD,
      bcvRate: rate,
      amountBs,
      reference: paymentRecord.reference?.trim() || undefined,
      purchaseOrderId: orderMeta.id,
      purchasePaymentId: paymentRecord.id,
      notes:
        paymentRecord.notes?.trim() ||
        `Pago a proveedor (${paymentRecord.paymentMethod})`,
      createdAt: now,
      updatedAt: now,
    };

    pendingSyncTreasuryMovementIdsRef.current.add(newMovement.id);
    const nextMovements = [newMovement, ...treasuryMovementsRef.current].sort(
      (a, b) =>
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}
    syncTreasuryMovementToFirestore(newMovement)
      .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(newMovement.id))
      .catch(() => {});

    return { movement: newMovement, updatedAccount };
  };

  const syncLinkedCommitmentsForPurchaseOrder = (updatedOrder: PurchaseOrder) => {
    const linkedCommitments = treasuryCommitmentsRef.current.filter(
      (c) => c.linkedPurchaseOrderId === updatedOrder.id
    );
    if (linkedCommitments.length === 0) return;

    const pendingUSD =
      Math.round(Math.max(0, updatedOrder.totalUSD - (updatedOrder.paidAmountUSD || 0)) * 100) / 100;
    const isBsBcv = updatedOrder.paymentCurrencyCondition === 'BS_BCV';
    const currentRate = settingsRef.current.bcvRate || updatedOrder.bcvRate || 1;
    const updatedCommitments: TreasuryCommitment[] = [];
    const nextCommitments = treasuryCommitmentsRef.current.map((c) => {
      if (c.linkedPurchaseOrderId !== updatedOrder.id) return c;
      const synced: TreasuryCommitment = {
        ...c,
        title: `${updatedOrder.supplierName} (${updatedOrder.orderNumber})`,
        dueDate: updatedOrder.creditDueDate || updatedOrder.createdAt.split('T')[0],
        amountUSD: pendingUSD > 0.01 ? pendingUSD : updatedOrder.totalUSD,
        amountBs:
          Math.round((pendingUSD > 0.01 ? pendingUSD : updatedOrder.totalUSD) * currentRate * 100) /
          100,
        bcvRate: currentRate,
        paymentCurrency: isBsBcv ? 'BS' : c.paymentCurrency || 'EFECTIVO_USD',
        isPaid: pendingUSD <= 0.01,
        paidAt: pendingUSD <= 0.01 ? c.paidAt || new Date().toISOString() : undefined,
        notes: updatedOrder.supplierInvoiceNumber
          ? `Factura proveedor: ${updatedOrder.supplierInvoiceNumber}`
          : c.notes,
        updatedAt: new Date().toISOString(),
      };
      updatedCommitments.push(synced);
      return synced;
    });
    treasuryCommitmentsRef.current = nextCommitments;
    setTreasuryCommitments(nextCommitments);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_COMMITMENTS, JSON.stringify(nextCommitments));
    } catch {}
    updatedCommitments.forEach((cm) => {
      syncTreasuryCommitmentToFirestore(cm).catch(() => {});
    });
  };

  const createPurchaseOrder: AppContextType['createPurchaseOrder'] = (orderData) => {
    const supplier = suppliersRef.current.find((s) => s.id === orderData.supplierId);
    if (!supplier) return null;

    const rate = settingsRef.current.bcvRate || 1;
    const now = new Date().toISOString();
    const cleanItems: PurchaseOrderItem[] = (orderData.items || []).map((it) =>
      normalizePurchaseOrderItemFinancials(it, true)
    );

    const totalUSD =
      Math.round(cleanItems.reduce((sum, it) => sum + it.totalCostUSD, 0) * 100) / 100;
    const totalBs = Math.round(totalUSD * rate * 100) / 100;

    let initialPaid = 0;
    if (orderData.paymentType === 'CONTADO') {
      initialPaid = orderData.isPaidImmediately !== false ? totalUSD : Math.min(totalUSD, Math.max(0, Number(orderData.initialPaidUSD) || 0));
    } else {
      initialPaid = Math.min(totalUSD, Math.max(0, Number(orderData.initialPaidUSD) || 0));
    }
    initialPaid = Math.round(initialPaid * 100) / 100;

    let nextIndex = purchaseOrdersRef.current.length + 1;
    purchaseOrdersRef.current.forEach((po) => {
      const m = (po.orderNumber || '').match(/(\d+)$/);
      if (m) {
        const parsed = parseInt(m[1], 10);
        if (!isNaN(parsed) && parsed >= nextIndex) nextIndex = parsed + 1;
      }
    });
    const year = new Date().getFullYear();
    const orderNumber = `OC-${year}-${String(nextIndex).padStart(4, '0')}`;
    const orderId = `po-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const payments: PurchasePaymentRecord[] = [];
    if (initialPaid > 0.009) {
      const currCat: PurchasePaymentCurrency = orderData.initialPaymentCurrency || 'DIVISAS';
      const methodLabel =
        orderData.initialPaymentMethod ||
        (currCat === 'DIVISAS'
          ? 'Divisas ($ Efectivo)'
          : currCat === 'USDT'
          ? 'USDT (Binance Pay)'
          : 'Bolívares (Pago Móvil / Transf.)');
      const initialPaymentRecord: PurchasePaymentRecord = {
        id: `popay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        date: now,
        amountUSD: initialPaid,
        amountBs: Math.round(initialPaid * rate * 100) / 100,
        bcvRate: rate,
        currencyCategory: currCat,
        paymentMethod: methodLabel,
        reference: orderData.initialPaymentReference?.trim() || undefined,
        notes: orderData.paymentType === 'CONTADO' ? 'Pago de contado al emitir orden' : 'Abono inicial',
      };
      if (orderData.initialTreasuryAccountId) {
        const treasuryRes = createTreasuryDeductionForPurchasePayment(
          { id: orderId, orderNumber, supplierName: supplier.name, bcvRate: rate },
          initialPaymentRecord,
          orderData.initialTreasuryAccountId
        );
        if (treasuryRes) {
          initialPaymentRecord.treasuryAccountId = treasuryRes.updatedAccount.id;
          initialPaymentRecord.treasuryAccountName = treasuryRes.updatedAccount.name;
          initialPaymentRecord.treasuryMovementId = treasuryRes.movement.id;
          initialPaymentRecord.deductedFromTreasury = true;
        }
      }
      payments.push(initialPaymentRecord);
    }

    const paymentStatus: PurchaseOrder['paymentStatus'] =
      initialPaid >= totalUSD - 0.01 && totalUSD > 0
        ? 'PAGADO'
        : initialPaid > 0.01
        ? 'PARCIAL'
        : 'PENDIENTE';

    const cleanDeclaredInvoiceTotal =
      orderData.declaredInvoiceTotalUSD !== undefined &&
      Number(orderData.declaredInvoiceTotalUSD) > 0
        ? round2(Number(orderData.declaredInvoiceTotalUSD))
        : undefined;
    const freightBaseUSD = getPurchaseFreightBaseTotalUSD(cleanDeclaredInvoiceTotal, totalUSD);
    const freightInfo = calculatePurchaseFreight(
      orderData.hasFreight,
      orderData.freightAmountUSD,
      freightBaseUSD
    );

    const orderInvoiceDate =
      (orderData.receivedStatus === 'RECIBIDA' && orderData.receivedDate
        ? orderData.receivedDate
        : orderData.receivedDate || now.split('T')[0]
      ).slice(0, 10) || undefined;
    const shouldApplyStock = orderData.applyStockToInventory !== false;
    const finalItems = shouldApplyStock
      ? applyPurchaseItemsToInventory(cleanItems, freightInfo.costMultiplier, orderInvoiceDate)
      : cleanItems.map((it) => ({
          ...it,
          invoiceDate: (it.invoiceDate || '').trim() || orderInvoiceDate,
        }));

    const newOrder: PurchaseOrder = {
      id: orderId,
      orderNumber,
      supplierInvoiceNumber: orderData.supplierInvoiceNumber?.trim() || undefined,
      supplierId: supplier.id,
      supplierCode: supplier.code,
      supplierName: supplier.name,
      vendorName: supplier.vendorName,
      vendorPhone: supplier.vendorPhone,
      items: finalItems,
      totalUSD,
      bcvRate: rate,
      totalBs,
      declaredInvoiceTotalUSD: cleanDeclaredInvoiceTotal,
      hasFreight: freightInfo.hasFreight,
      freightAmountUSD: freightInfo.freightAmountUSD > 0 ? freightInfo.freightAmountUSD : undefined,
      freightPercentage: freightInfo.freightPercentage > 0 ? freightInfo.freightPercentage : undefined,
      paymentType: orderData.paymentType,
      paymentCurrencyCondition: orderData.paymentCurrencyCondition || 'DIVISAS',
      creditDays: orderData.paymentType === 'CREDITO' ? Number(orderData.creditDays) || 15 : undefined,
      creditDueDate:
        orderData.paymentType === 'CREDITO'
          ? orderData.creditDueDate || computeOrderDueDate(Number(orderData.creditDays) || 15)
          : undefined,
      paymentStatus,
      paidAmountUSD: initialPaid,
      payments,
      initialPaymentCurrency: orderData.initialPaymentCurrency,
      initialPaymentMethod: orderData.initialPaymentMethod,
      receivedStatus: orderData.receivedStatus,
      receivedDate:
        orderData.receivedStatus === 'RECIBIDA'
          ? orderData.receivedDate || new Date().toISOString().split('T')[0]
          : undefined,
      stockApplied: shouldApplyStock,
      notes: orderData.notes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    pendingSyncPurchaseOrderIdsRef.current.add(newOrder.id);
    const nextOrders = [newOrder, ...purchaseOrdersRef.current];
    purchaseOrdersRef.current = nextOrders;
    setPurchaseOrders(nextOrders);
    try {
      idbSet(IDB_CACHE_KEYS.PURCHASE_ORDERS, nextOrders).catch(() => {});
    } catch {}
    syncPurchaseOrderToFirestore(newOrder)
      .then(() => pendingSyncPurchaseOrderIdsRef.current.delete(newOrder.id))
      .catch(() => {});

    return newOrder;
  };

  const reconcilePurchaseItemsInInventory = (
    oldItems: PurchaseOrderItem[],
    newItems: PurchaseOrderItem[],
    costMultiplier: number = 1,
    defaultInvoiceDate?: string
  ): PurchaseOrderItem[] => {
    const safeMultiplier =
      Number.isFinite(costMultiplier) && costMultiplier > 0 ? costMultiplier : 1;
    const currentUsdtRate = calculateExchangeGap(
      settingsRef.current.bcvRate,
      settingsRef.current.usdtRate
    ).usdtRate;
    const updatedList = [...productsRef.current];
    const changedProducts: Product[] = [];
    const timestamp = Date.now();

    const markChanged = (prod: Product) => {
      const idx = changedProducts.findIndex((p) => p.id === prod.id);
      if (idx >= 0) {
        changedProducts[idx] = prod;
      } else {
        changedProducts.push(prod);
      }
    };

    // 1. Aggregate previous quantities per matched product (and per variant when applicable)
    const oldQtyByProdId = new Map<string, number>();
    const oldVarQtyByProdId = new Map<string, Map<string, number>>();
    (oldItems || []).forEach((it) => {
      const idx = matchProductIndexForPurchaseItem(updatedList, it);
      if (idx < 0) return;
      const prod = updatedList[idx];
      if (it.tracksInventory === false) return;
      if (it.hasVariants && Array.isArray(it.variants) && it.variants.length > 0 && Array.isArray(prod.variants)) {
        const varMap = oldVarQtyByProdId.get(prod.id) || new Map<string, number>();
        normalizeProductVariants(it.variants).forEach((ov) => {
          const mIdx = findMatchingProductVariantIdx(prod.variants!, ov);
          if (mIdx >= 0) {
            const vId = prod.variants![mIdx].id;
            varMap.set(vId, roundPurchaseQty((varMap.get(vId) || 0) + roundPurchaseQty(ov.stock)));
          }
        });
        oldVarQtyByProdId.set(prod.id, varMap);
      } else {
        const qty = roundPurchaseQty(it.quantity);
        oldQtyByProdId.set(prod.id, roundPurchaseQty((oldQtyByProdId.get(prod.id) || 0) + qty));
      }
    });

    // 2. Aggregate new quantities per matched existing product & update metadata/costs
    const newQtyByProdId = new Map<string, number>();
    const newVarQtyByProdId = new Map<string, Map<string, number>>();
    const resolvedItems: PurchaseOrderItem[] = [];

    (newItems || []).forEach((it, index) => {
      const qty = roundPurchaseQty(it.quantity);
      const normItemVariants =
        it.hasVariants && Array.isArray(it.variants)
          ? normalizeProductVariants(it.variants)
          : [];
      const itemHasValidVariants = Boolean(it.hasVariants && normItemVariants.length > 0);
      const anchorVariant = itemHasValidVariants
        ? normItemVariants
            .slice()
            .sort((a, b) => (Number(a.salePrice) || 0) - (Number(b.salePrice) || 0))[0]
        : undefined;

      const itemMultiplier = it.applyFreight === false ? 1 : safeMultiplier;
      const baseUnitCost =
        itemHasValidVariants && anchorVariant?.costPrice
          ? round2(Math.max(0, Number(anchorVariant.costPrice) || 0))
          : round4(Math.max(0, Number(it.unitCostUSD) || 0));
      const unitCost =
        itemMultiplier === 1 ? baseUnitCost : round2(baseUnitCost * itemMultiplier);
      const baseCostPriceBs =
        it.costPriceBs !== undefined && Number(it.costPriceBs) > 0
          ? Number(it.costPriceBs)
          : undefined;
      const inventoryCostPriceBs =
        itemHasValidVariants && unitCost > 0
          ? round2(unitCost * currentUsdtRate)
          : baseCostPriceBs !== undefined
          ? round2(baseCostPriceBs * itemMultiplier)
          : itemMultiplier !== 1 && it.costCurrencyOrigin !== 'BS_BCV' && unitCost > 0
          ? round2(unitCost * currentUsdtRate)
          : undefined;
      const baseRefCostUSD =
        it.referenceCostUSD !== undefined && Number(it.referenceCostUSD) > 0
          ? Number(it.referenceCostUSD)
          : undefined;
      const inventoryRefCostUSD =
        itemHasValidVariants && unitCost > 0
          ? unitCost
          : baseRefCostUSD !== undefined
          ? round2(baseRefCostUSD * itemMultiplier)
          : unitCost > 0
          ? unitCost
          : undefined;
      const salePrice =
        it.salePriceUSD !== undefined && !isNaN(Number(it.salePriceUSD))
          ? round4(Math.max(0, Number(it.salePriceUSD)))
          : undefined;

      const existingIdx = matchProductIndexForPurchaseItem(updatedList, it);
      const existingProd = existingIdx >= 0 ? updatedList[existingIdx] : undefined;
      const meta = resolvePurchaseItemMetadataForProduct(it, existingProd);

      if (existingIdx >= 0 && existingProd) {
        const prod = existingProd;
        let nextHasVariants = prod.hasVariants;
        let nextVariants = prod.variants;
        let resolvedItemVariants = it.variants;

        if (itemHasValidVariants) {
          const itemInvoiceDate = (it.invoiceDate || '').trim() || defaultInvoiceDate || undefined;
          const merged = Array.isArray(prod.variants) ? [...prod.variants] : [];
          const varMap = newVarQtyByProdId.get(prod.id) || new Map<string, number>();
          const mappedItemVariants: ProductVariant[] = [];

          normItemVariants.forEach((iv) => {
            const mIdx = findMatchingProductVariantIdx(merged, iv);
            const buyQty = meta.nextTracksInv ? roundPurchaseQty(iv.stock) : 0;
            const resolvedVariantDate =
              (iv.invoiceDate || '').trim() || itemInvoiceDate || undefined;
            if (mIdx >= 0) {
              const prevV = merged[mIdx];
              const hasNewCost = typeof iv.costPrice === 'number' && iv.costPrice > 0;
              const nextVariantDate = resolvedVariantDate || prevV.invoiceDate;
              // Keep prevV.stock intact here; step 3 applies exact (newQty - oldQty) delta
              merged[mIdx] = scalePurchaseVariantForInventory(
                {
                  ...prevV,
                  ...iv,
                  id: prevV.id,
                  sku: iv.sku !== undefined ? iv.sku : prevV.sku,
                  barcode: iv.barcode !== undefined ? iv.barcode : prevV.barcode,
                  costPrice: hasNewCost ? iv.costPrice : prevV.costPrice,
                  salePrice:
                    typeof iv.salePrice === 'number' && iv.salePrice > 0
                      ? iv.salePrice
                      : prevV.salePrice,
                  salePriceRefUSD:
                    typeof iv.salePriceRefUSD === 'number' && iv.salePriceRefUSD > 0
                      ? iv.salePriceRefUSD
                      : prevV.salePriceRefUSD,
                  ...(nextVariantDate ? { invoiceDate: nextVariantDate } : {}),
                  imageUrl: iv.imageUrl !== undefined ? iv.imageUrl : prevV.imageUrl,
                },
                hasNewCost ? itemMultiplier : 1,
                meta.nextTracksInv ? Number(prevV.stock) || 0 : 0
              );
              if (meta.nextTracksInv) {
                varMap.set(prevV.id, roundPurchaseQty((varMap.get(prevV.id) || 0) + buyQty));
              }
              mappedItemVariants.push({
                ...iv,
                id: prevV.id,
                ...(nextVariantDate ? { invoiceDate: nextVariantDate } : {}),
              });
            } else {
              // Newly introduced variant starts at 0; step 3 adds (buyQty - 0)
              const newVarWithDate: ProductVariant = {
                ...iv,
                ...(resolvedVariantDate ? { invoiceDate: resolvedVariantDate } : {}),
              };
              const addedV = scalePurchaseVariantForInventory(newVarWithDate, itemMultiplier, 0);
              merged.push(addedV);
              if (meta.nextTracksInv) {
                varMap.set(addedV.id, roundPurchaseQty((varMap.get(addedV.id) || 0) + buyQty));
              }
              mappedItemVariants.push(newVarWithDate);
            }
          });

          if (meta.nextTracksInv) {
            newVarQtyByProdId.set(prod.id, varMap);
          }
          nextHasVariants = true;
          nextVariants = meta.nextTracksInv
            ? merged
            : merged.map((v) => ({ ...v, stock: 0 }));
          resolvedItemVariants = mappedItemVariants;
        } else if (it.hasVariants === false) {
          nextHasVariants = false;
          nextVariants = [];
          if (meta.nextTracksInv) {
            newQtyByProdId.set(prod.id, roundPurchaseQty((newQtyByProdId.get(prod.id) || 0) + qty));
          }
        } else if (meta.nextTracksInv) {
          newQtyByProdId.set(prod.id, roundPurchaseQty((newQtyByProdId.get(prod.id) || 0) + qty));
        }

        const updatedProd: Product = {
          ...prod,
          name: meta.cleanName,
          category: meta.finalCategory,
          categories: meta.finalCategories,
          description:
            it.description !== undefined && it.description.trim() !== ''
              ? it.description.trim()
              : prod.description,
          brand: it.brand?.trim() ? it.brand.trim() : prod.brand,
          compatibility: it.compatibility?.trim() ? it.compatibility.trim() : prod.compatibility,
          modelCategories: meta.finalModelCategories,
          warehouseLocation:
            it.warehouseLocation !== undefined
              ? it.warehouseLocation.trim() || prod.warehouseLocation
              : prod.warehouseLocation,
          invoiceDate: (it.invoiceDate || '').trim() || defaultInvoiceDate || prod.invoiceDate,
          weight: meta.finalWeight,
          weightUnit: meta.finalWeightUnit,
          unitOfMeasure: meta.nextUnitOfMeasure,
          tracksInventory: meta.nextTracksInv,
          productionTimeLabel: meta.nextProductionTimeLabel,
          productionTimeNote: meta.nextProductionTimeNote,
          barcode: nextHasVariants
            ? undefined
            : it.barcode !== undefined
            ? it.barcode.trim() || prod.barcode
            : prod.barcode,
          minStock: !meta.nextTracksInv
            ? 0
            : it.minStock !== undefined && !isNaN(Number(it.minStock))
            ? roundPurchaseQty(it.minStock)
            : prod.minStock,
          stock: !meta.nextTracksInv ? 0 : prod.stock,
          costPrice: unitCost > 0 ? unitCost : prod.costPrice,
          costCurrencyOrigin: it.costCurrencyOrigin ?? prod.costCurrencyOrigin,
          costPriceBs: inventoryCostPriceBs !== undefined ? inventoryCostPriceBs : prod.costPriceBs,
          referenceCostUSD:
            inventoryRefCostUSD !== undefined ? inventoryRefCostUSD : prod.referenceCostUSD,
          salePrice: salePrice !== undefined && salePrice > 0 ? salePrice : prod.salePrice,
          salePriceRefUSD:
            it.salePriceRefUSD !== undefined && Number(it.salePriceRefUSD) > 0
              ? Number(it.salePriceRefUSD)
              : prod.salePriceRefUSD,
          salePriceBsBcv:
            it.salePriceBsBcv !== undefined && Number(it.salePriceBsBcv) > 0
              ? Number(it.salePriceBsBcv)
              : prod.salePriceBsBcv,
          targetProfitPct: meta.nextTargetProfitPct,
          wholesaleTiers: meta.nextWholesaleTiers,
          hasVariants: nextHasVariants,
          variants: nextVariants,
          imageUrl: meta.finalImageUrl,
          imageUrls: meta.finalImageUrls,
        };
        updatedList[existingIdx] = updatedProd;
        markChanged(updatedProd);

        resolvedItems.push({
          ...it,
          productId: updatedProd.id,
          sku: updatedProd.sku,
          invoiceDate: (it.invoiceDate || '').trim() || defaultInvoiceDate || updatedProd.invoiceDate,
          ...(itemHasValidVariants ? { variants: resolvedItemVariants } : {}),
          isNewProduct: false,
        });
      } else {
        const rawSku = (it.sku || '').trim();
        const finalSku = itemHasValidVariants
          ? normItemVariants.find((v) => v.sku)?.sku ||
            (rawSku && rawSku.toUpperCase() !== 'NUEVO' ? rawSku.toUpperCase() : '') ||
            `VAR-${String(timestamp).slice(-5)}${index + 1}`
          : rawSku && rawSku.toUpperCase() !== 'NUEVO'
          ? rawSku.toUpperCase()
          : `REP-${String(timestamp).slice(-5)}${index + 1}`;

        const itemInvoiceDateForNew =
          (it.invoiceDate || '').trim() || defaultInvoiceDate || undefined;
        const scaledVariants = itemHasValidVariants
          ? normItemVariants.map((iv) => {
              const resolvedVarDate = (iv.invoiceDate || '').trim() || itemInvoiceDateForNew;
              return scalePurchaseVariantForInventory(
                {
                  ...iv,
                  ...(resolvedVarDate ? { invoiceDate: resolvedVarDate } : {}),
                },
                itemMultiplier,
                meta.nextTracksInv ? roundPurchaseQty(iv.stock) : 0
              );
            })
          : [];
        const initialStock = !meta.nextTracksInv
          ? 0
          : itemHasValidVariants
          ? computeTotalVariantStock(scaledVariants)
          : qty;

        const newProd: Product = {
          id: `prod-po-${timestamp}-${index}-${Math.random().toString(36).slice(2, 5)}`,
          sku: finalSku,
          barcode: itemHasValidVariants ? undefined : it.barcode?.trim() || undefined,
          name: meta.cleanName,
          category: meta.finalCategory,
          categories: meta.finalCategories,
          description: it.description?.trim() || '',
          costPrice: unitCost,
          costCurrencyOrigin: it.costCurrencyOrigin || 'DIVISAS',
          costPriceBs: inventoryCostPriceBs,
          referenceCostUSD: inventoryRefCostUSD !== undefined ? inventoryRefCostUSD : unitCost,
          salePrice: salePrice !== undefined && salePrice >= 0 ? salePrice : unitCost,
          salePriceRefUSD:
            it.salePriceRefUSD !== undefined && Number(it.salePriceRefUSD) > 0
              ? Number(it.salePriceRefUSD)
              : undefined,
          salePriceBsBcv:
            it.salePriceBsBcv !== undefined && Number(it.salePriceBsBcv) > 0
              ? Number(it.salePriceBsBcv)
              : undefined,
          targetProfitPct: meta.nextTargetProfitPct,
          unitOfMeasure: meta.nextUnitOfMeasure,
          tracksInventory: meta.nextTracksInv,
          productionTimeLabel: meta.nextProductionTimeLabel,
          productionTimeNote: meta.nextProductionTimeNote,
          stock: initialStock,
          minStock: !meta.nextTracksInv
            ? 0
            : it.minStock !== undefined && !isNaN(Number(it.minStock))
            ? roundPurchaseQty(it.minStock)
            : 2,
          brand: it.brand?.trim() || 'Genérico',
          compatibility: it.compatibility?.trim() || 'Universal',
          modelCategories: meta.finalModelCategories || [],
          warehouseLocation: it.warehouseLocation?.trim() || undefined,
          invoiceDate: (it.invoiceDate || '').trim() || defaultInvoiceDate || undefined,
          weight: meta.finalWeight,
          weightUnit: meta.finalWeightUnit,
          imageUrl: meta.finalImageUrl,
          imageUrls: meta.finalImageUrls,
          wholesaleTiers: meta.nextWholesaleTiers || [],
          hasVariants: itemHasValidVariants,
          variants: scaledVariants,
          featured: false,
        };
        updatedList.unshift(newProd);
        markChanged(newProd);
        resolvedItems.push({
          ...it,
          productId: newProd.id,
          sku: newProd.sku,
          invoiceDate: (it.invoiceDate || '').trim() || defaultInvoiceDate || newProd.invoiceDate,
          ...(itemHasValidVariants ? { variants: normItemVariants } : {}),
          isNewProduct: false,
        });
      }
    });

    // 3a. Apply per-variant stock delta (newVarQty - oldVarQty)
    const allVariantTouchedProdIds = new Set<string>([
      ...Array.from(oldVarQtyByProdId.keys()),
      ...Array.from(newVarQtyByProdId.keys()),
    ]);
    allVariantTouchedProdIds.forEach((prodId) => {
      const pIdx = updatedList.findIndex((p) => p.id === prodId);
      if (pIdx < 0) return;
      const prod = updatedList[pIdx];
      if (!productHasVariants(prod)) return;
      if (prod.tracksInventory === false) {
        const zeroed: Product = {
          ...prod,
          stock: 0,
          variants: prod.variants!.map((v) => ({ ...v, stock: 0 })),
        };
        updatedList[pIdx] = zeroed;
        markChanged(zeroed);
        return;
      }
      const oldMap = oldVarQtyByProdId.get(prodId) || new Map<string, number>();
      const newMap = newVarQtyByProdId.get(prodId) || new Map<string, number>();
      let modified = false;
      const nextVariants = prod.variants!.map((v) => {
        const delta = roundPurchaseQty(newMap.get(v.id) || 0) - roundPurchaseQty(oldMap.get(v.id) || 0);
        if (Math.abs(delta) < 0.0001) return v;
        modified = true;
        return {
          ...v,
          stock: Math.max(0, roundPurchaseQty((Number(v.stock) || 0) + delta)),
        };
      });
      const syncedTotal = computeTotalVariantStock(nextVariants);
      if (modified || syncedTotal !== prod.stock) {
        const adjusted: Product = syncProductPrimaryImagesFromVariants({
          ...prod,
          variants: nextVariants,
          stock: syncedTotal,
        });
        updatedList[pIdx] = adjusted;
        markChanged(adjusted);
      }
    });

    // 3b. Apply stock delta (newQty - oldQty) for every non-variant product touched
    const allTouchedProdIds = new Set<string>([
      ...Array.from(oldQtyByProdId.keys()),
      ...Array.from(newQtyByProdId.keys()),
    ]);
    allTouchedProdIds.forEach((prodId) => {
      const oldQty = oldQtyByProdId.get(prodId) || 0;
      const newQty = newQtyByProdId.get(prodId) || 0;
      const delta = roundPurchaseQty(newQty) - roundPurchaseQty(oldQty);
      if (Math.abs(delta) >= 0.0001) {
        const pIdx = updatedList.findIndex((p) => p.id === prodId);
        if (pIdx >= 0) {
          const prod = updatedList[pIdx];
          if (prod.tracksInventory === false || productHasVariants(prod)) return;
          const adjustedProd: Product = {
            ...prod,
            stock: Math.max(0, roundPurchaseQty((Number(prod.stock) || 0) + delta)),
          };
          updatedList[pIdx] = adjustedProd;
          markChanged(adjustedProd);
        }
      }
    });

    if (changedProducts.length > 0) {
      productsRef.current = updatedList;
      setProducts(updatedList);
      queueMicrotask(() => {
        changedProducts.forEach((p) => syncProductToFirestore(p).catch(() => {}));
      });
    }

    return resolvedItems;
  };

  const updatePurchaseOrder: AppContextType['updatePurchaseOrder'] = (id, updates) => {
    const existing = purchaseOrdersRef.current.find((po) => po.id === id);
    if (!existing) return null;

    const rate =
      updates.bcvRate !== undefined && Number(updates.bcvRate) > 0
        ? Number(updates.bcvRate)
        : existing.bcvRate || settingsRef.current.bcvRate || 1;

    const nextItems = Array.isArray(updates.items)
      ? updates.items.map((it) => normalizePurchaseOrderItemFinancials(it, false))
      : existing.items;

    const nextTotalUSD =
      Math.round(nextItems.reduce((sum, it) => sum + it.totalCostUSD, 0) * 100) / 100;
    const nextTotalBs = Math.round(nextTotalUSD * rate * 100) / 100;

    let supplierFields = {
      supplierId: existing.supplierId,
      supplierCode: existing.supplierCode,
      supplierName: existing.supplierName,
      vendorName: existing.vendorName,
      vendorPhone: existing.vendorPhone,
    };
    if (updates.supplierId && updates.supplierId !== existing.supplierId) {
      const sup = suppliersRef.current.find((s) => s.id === updates.supplierId);
      if (sup) {
        supplierFields = {
          supplierId: sup.id,
          supplierCode: sup.code,
          supplierName: sup.name,
          vendorName: sup.vendorName,
          vendorPhone: sup.vendorPhone,
        };
      }
    }

    const nextHasFreight =
      updates.hasFreight !== undefined ? Boolean(updates.hasFreight) : Boolean(existing.hasFreight);
    const nextRawFreightAmount =
      updates.freightAmountUSD !== undefined
        ? Number(updates.freightAmountUSD) || 0
        : Number(existing.freightAmountUSD) || 0;
    const nextDeclaredInvoiceTotal =
      updates.declaredInvoiceTotalUSD !== undefined
        ? Number(updates.declaredInvoiceTotalUSD) > 0
          ? round2(Number(updates.declaredInvoiceTotalUSD))
          : undefined
        : existing.declaredInvoiceTotalUSD;
    const prevFreightBase = getPurchaseFreightBaseTotalUSD(
      existing.declaredInvoiceTotalUSD,
      existing.totalUSD
    );
    const nextFreightBase = getPurchaseFreightBaseTotalUSD(
      nextDeclaredInvoiceTotal,
      nextTotalUSD
    );
    const prevFreightInfo = calculatePurchaseFreight(
      existing.hasFreight,
      existing.freightAmountUSD,
      prevFreightBase
    );
    const freightInfo = calculatePurchaseFreight(
      nextHasFreight,
      nextRawFreightAmount,
      nextFreightBase
    );
    const freightChanged =
      prevFreightInfo.hasFreight !== freightInfo.hasFreight ||
      Math.abs(prevFreightInfo.freightAmountUSD - freightInfo.freightAmountUSD) > 0.001 ||
      Math.abs(prevFreightInfo.freightPercentage - freightInfo.freightPercentage) > 0.0001;

    const nextReceivedStatus = updates.receivedStatus || existing.receivedStatus;
    const shouldApplyStock =
      !existing.stockApplied &&
      (updates.applyStockToInventory === true ||
        (nextReceivedStatus === 'RECIBIDA' && updates.applyStockToInventory !== false));

    const shouldReconcileStock =
      Boolean(existing.stockApplied) &&
      (Array.isArray(updates.items) || freightChanged) &&
      updates.syncInventoryDelta !== false;

    const orderInvoiceDate =
      (nextReceivedStatus === 'RECIBIDA'
        ? updates.receivedDate || existing.receivedDate
        : undefined
      )?.slice(0, 10) ||
      (updates.createdAt || existing.createdAt || '').slice(0, 10) ||
      undefined;

    const resolvedItems = shouldApplyStock
      ? applyPurchaseItemsToInventory(nextItems, freightInfo.costMultiplier, orderInvoiceDate)
      : shouldReconcileStock
      ? reconcilePurchaseItemsInInventory(
          existing.items,
          nextItems,
          freightInfo.costMultiplier,
          orderInvoiceDate
        )
      : nextItems.map((it) => ({
          ...it,
          invoiceDate: (it.invoiceDate || '').trim() || orderInvoiceDate,
        }));

    const nextOrderNumber =
      updates.orderNumber && updates.orderNumber.trim()
        ? updates.orderNumber.trim()
        : existing.orderNumber;

    // Normalize payments & reconcile Treasury movements if payments array is provided
    let nextPayments: PurchasePaymentRecord[] = existing.payments || [];
    if (Array.isArray(updates.payments)) {
      const oldPayments = existing.payments || [];
      const keptNormalized = updates.payments
        .filter((p) => Number(p.amountUSD) > 0)
        .map((p) => {
          const pAmountUSD = Math.round(Math.max(0, Number(p.amountUSD) || 0) * 100) / 100;
          const pRate = Number(p.bcvRate) > 0 ? Number(p.bcvRate) : rate;
          const pAmountBs =
            Number(p.amountBs) > 0 && Math.abs(pAmountUSD - (Number(oldPayments.find((op) => op.id === p.id)?.amountUSD) || -1)) < 0.001
              ? Math.round(Number(p.amountBs) * 100) / 100
              : Math.round(pAmountUSD * pRate * 100) / 100;
          return {
            ...p,
            id: p.id || `popay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            date: p.date || new Date().toISOString(),
            amountUSD: pAmountUSD,
            bcvRate: pRate,
            amountBs: pAmountBs,
            currencyCategory: p.currencyCategory || 'DIVISAS',
            paymentMethod: p.paymentMethod || 'Divisas ($ Efectivo)',
            reference: p.reference?.trim() || undefined,
            notes: p.notes?.trim() || undefined,
          };
        });

      const keptIds = new Set(keptNormalized.map((p) => p.id));

      // 1. Revert Treasury movements for any deleted payments
      oldPayments.forEach((oldPay) => {
        if (!keptIds.has(oldPay.id) && oldPay.treasuryMovementId) {
          if (treasuryMovementsRef.current.some((m) => m.id === oldPay.treasuryMovementId)) {
            deleteTreasuryMovement(oldPay.treasuryMovementId, true);
          }
        }
      });

      // 2. Reconcile added/modified payments against Treasury
      nextPayments = keptNormalized.map((p) => {
        const oldPay = oldPayments.find((op) => op.id === p.id);
        const desiredAccountId = (p.treasuryAccountId || '').trim();
        const existingMovId = oldPay?.treasuryMovementId || p.treasuryMovementId;
        const hasLiveMovement = Boolean(
          existingMovId && treasuryMovementsRef.current.some((m) => m.id === existingMovId)
        );

        const changedTreasuryOrAmount =
          !oldPay ||
          desiredAccountId !== (oldPay.treasuryAccountId || '').trim() ||
          Math.abs(p.amountUSD - (Number(oldPay.amountUSD) || 0)) > 0.001 ||
          Math.abs(p.amountBs - (Number(oldPay.amountBs) || 0)) > 0.01 ||
          (p.date || '').split('T')[0] !== (oldPay.date || '').split('T')[0] ||
          (p.reference || '') !== (oldPay.reference || '') ||
          (Boolean(desiredAccountId) && !hasLiveMovement);

        if (!changedTreasuryOrAmount) {
          return {
            ...p,
            treasuryAccountId: hasLiveMovement ? oldPay?.treasuryAccountId : undefined,
            treasuryAccountName: hasLiveMovement ? oldPay?.treasuryAccountName : undefined,
            treasuryMovementId: hasLiveMovement ? existingMovId : undefined,
            deductedFromTreasury: hasLiveMovement,
          };
        }

        if (hasLiveMovement && existingMovId) {
          deleteTreasuryMovement(existingMovId, true);
        }

        if (desiredAccountId) {
          const treasuryRes = createTreasuryDeductionForPurchasePayment(
            {
              id: existing.id,
              orderNumber: nextOrderNumber,
              supplierName: supplierFields.supplierName,
              bcvRate: rate,
            },
            p,
            desiredAccountId
          );
          if (treasuryRes) {
            return {
              ...p,
              treasuryAccountId: treasuryRes.updatedAccount.id,
              treasuryAccountName: treasuryRes.updatedAccount.name,
              treasuryMovementId: treasuryRes.movement.id,
              deductedFromTreasury: true,
            };
          }
        }

        return {
          ...p,
          treasuryAccountId: undefined,
          treasuryAccountName: undefined,
          treasuryMovementId: undefined,
          deductedFromTreasury: false,
        };
      });
    }

    const nextPaidUSD = Array.isArray(updates.payments)
      ? Math.round(nextPayments.reduce((sum, p) => sum + (Number(p.amountUSD) || 0), 0) * 100) / 100
      : updates.paidAmountUSD !== undefined
      ? Math.round(Math.max(0, Number(updates.paidAmountUSD) || 0) * 100) / 100
      : existing.paidAmountUSD || 0;

    const nextPaymentStatus: PurchaseOrder['paymentStatus'] =
      nextPaidUSD >= nextTotalUSD - 0.01 && nextTotalUSD > 0
        ? 'PAGADO'
        : nextPaidUSD > 0.01
        ? 'PARCIAL'
        : 'PENDIENTE';

    const {
      applyStockToInventory: _ignoreApply,
      syncInventoryDelta: _ignoreDelta,
      ...cleanUpdates
    } = updates;

    const nextPaymentType = updates.paymentType || existing.paymentType;

    const updatedOrder: PurchaseOrder = {
      ...existing,
      ...cleanUpdates,
      ...supplierFields,
      orderNumber: nextOrderNumber,
      createdAt: updates.createdAt || existing.createdAt,
      items: resolvedItems,
      totalUSD: nextTotalUSD,
      bcvRate: rate,
      totalBs: nextTotalBs,
      declaredInvoiceTotalUSD: nextDeclaredInvoiceTotal,
      hasFreight: freightInfo.hasFreight,
      freightAmountUSD: freightInfo.freightAmountUSD > 0 ? freightInfo.freightAmountUSD : undefined,
      freightPercentage: freightInfo.freightPercentage > 0 ? freightInfo.freightPercentage : undefined,
      paymentType: nextPaymentType,
      creditDays:
        nextPaymentType === 'CREDITO'
          ? updates.creditDays !== undefined
            ? updates.creditDays
            : existing.creditDays
          : undefined,
      creditDueDate:
        nextPaymentType === 'CREDITO'
          ? updates.creditDueDate !== undefined
            ? updates.creditDueDate
            : existing.creditDueDate
          : undefined,
      payments: nextPayments,
      paidAmountUSD: nextPaidUSD,
      paymentStatus: updates.paymentStatus || nextPaymentStatus,
      receivedStatus: nextReceivedStatus,
      receivedDate:
        nextReceivedStatus === 'RECIBIDA'
          ? updates.receivedDate || existing.receivedDate || new Date().toISOString().split('T')[0]
          : undefined,
      stockApplied: existing.stockApplied || shouldApplyStock,
      updatedAt: new Date().toISOString(),
    };

    pendingSyncPurchaseOrderIdsRef.current.add(id);
    const nextList = purchaseOrdersRef.current.map((po) => (po.id === id ? updatedOrder : po));
    purchaseOrdersRef.current = nextList;
    setPurchaseOrders(nextList);
    try {
      idbSet(IDB_CACHE_KEYS.PURCHASE_ORDERS, nextList).catch(() => {});
    } catch {}
    syncPurchaseOrderToFirestore(updatedOrder)
      .then(() => pendingSyncPurchaseOrderIdsRef.current.delete(id))
      .catch(() => {});

    // Keep any linked Treasury Commitment synchronized with the edited Purchase Order
    syncLinkedCommitmentsForPurchaseOrder(updatedOrder);

    return updatedOrder;
  };

  const markPurchaseOrderReceived = (
    id: string,
    receivedDate?: string,
    applyStockToInventory: boolean = true
  ): PurchaseOrder | null => {
    const existing = purchaseOrdersRef.current.find((po) => po.id === id);
    if (!existing) return null;
    const shouldApply = !existing.stockApplied && applyStockToInventory;
    const freightBaseUSD = getPurchaseFreightBaseTotalUSD(
      existing.declaredInvoiceTotalUSD,
      existing.totalUSD
    );
    const freightInfo = calculatePurchaseFreight(
      existing.hasFreight,
      existing.freightAmountUSD,
      freightBaseUSD
    );
    const markInvoiceDate = (receivedDate || existing.receivedDate || new Date().toISOString().split('T')[0]).slice(0, 10);
    const resolvedItems = shouldApply
      ? applyPurchaseItemsToInventory(existing.items, freightInfo.costMultiplier, markInvoiceDate)
      : existing.items;
    const updatedOrder: PurchaseOrder = {
      ...existing,
      items: resolvedItems,
      receivedStatus: 'RECIBIDA',
      receivedDate: receivedDate || new Date().toISOString().split('T')[0],
      stockApplied: existing.stockApplied || shouldApply,
      updatedAt: new Date().toISOString(),
    };
    pendingSyncPurchaseOrderIdsRef.current.add(id);
    const nextList = purchaseOrdersRef.current.map((po) => (po.id === id ? updatedOrder : po));
    purchaseOrdersRef.current = nextList;
    setPurchaseOrders(nextList);
    try {
      idbSet(IDB_CACHE_KEYS.PURCHASE_ORDERS, nextList).catch(() => {});
    } catch {}
    syncPurchaseOrderToFirestore(updatedOrder)
      .then(() => pendingSyncPurchaseOrderIdsRef.current.delete(id))
      .catch(() => {});
    return updatedOrder;
  };

  const recordPurchaseOrderPayment: AppContextType['recordPurchaseOrderPayment'] = (
    orderId,
    payment
  ) => {
    const existing = purchaseOrdersRef.current.find((po) => po.id === orderId);
    if (!existing) return null;

    const rate =
      Number(payment.bcvRate) > 0
        ? Number(payment.bcvRate)
        : settingsRef.current.bcvRate || existing.bcvRate || 1;
    const remainingBefore = Math.max(0, existing.totalUSD - (existing.paidAmountUSD || 0));
    const appliedUSD = Math.min(
      remainingBefore > 0 ? remainingBefore : Number(payment.amountUSD) || 0,
      Math.max(0, Math.round((Number(payment.amountUSD) || 0) * 100) / 100)
    );
    if (appliedUSD <= 0) return null;

    const appliedBs =
      Number(payment.amountBs) > 0
        ? Math.round(Number(payment.amountBs) * 100) / 100
        : Math.round(appliedUSD * rate * 100) / 100;

    const paymentRecord: PurchasePaymentRecord = {
      id: `popay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: payment.date || new Date().toISOString(),
      amountUSD: appliedUSD,
      amountBs: appliedBs,
      bcvRate: rate,
      currencyCategory: payment.currencyCategory,
      paymentMethod: payment.paymentMethod,
      reference: payment.reference?.trim() || undefined,
      notes: payment.notes?.trim() || undefined,
    };

    let deductedTreasuryAccount: TreasuryAccount | undefined;
    if (payment.skipTreasuryDeduction) {
      if (payment.treasuryAccountId) {
        paymentRecord.treasuryAccountId = payment.treasuryAccountId;
        paymentRecord.treasuryAccountName =
          payment.treasuryAccountName ||
          treasuryAccountsRef.current.find((a) => a.id === payment.treasuryAccountId)?.name;
      }
      if (payment.treasuryMovementId) {
        paymentRecord.treasuryMovementId = payment.treasuryMovementId;
        paymentRecord.deductedFromTreasury = true;
      }
    } else if (payment.treasuryAccountId) {
      const treasuryRes = createTreasuryDeductionForPurchasePayment(
        existing,
        paymentRecord,
        payment.treasuryAccountId
      );
      if (treasuryRes) {
        paymentRecord.treasuryAccountId = treasuryRes.updatedAccount.id;
        paymentRecord.treasuryAccountName = treasuryRes.updatedAccount.name;
        paymentRecord.treasuryMovementId = treasuryRes.movement.id;
        paymentRecord.deductedFromTreasury = true;
        deductedTreasuryAccount = treasuryRes.updatedAccount;
      }
    }

    const nextPaidUSD = Math.round(((existing.paidAmountUSD || 0) + appliedUSD) * 100) / 100;
    const nextPaymentStatus: PurchaseOrder['paymentStatus'] =
      nextPaidUSD >= existing.totalUSD - 0.01
        ? 'PAGADO'
        : nextPaidUSD > 0.01
        ? 'PARCIAL'
        : 'PENDIENTE';

    const updatedOrder: PurchaseOrder = {
      ...existing,
      paidAmountUSD: nextPaidUSD,
      paymentStatus: nextPaymentStatus,
      payments: [...(existing.payments || []), paymentRecord],
      updatedAt: new Date().toISOString(),
    };

    pendingSyncPurchaseOrderIdsRef.current.add(orderId);
    const nextList = purchaseOrdersRef.current.map((po) => (po.id === orderId ? updatedOrder : po));
    purchaseOrdersRef.current = nextList;
    setPurchaseOrders(nextList);
    try {
      idbSet(IDB_CACHE_KEYS.PURCHASE_ORDERS, nextList).catch(() => {});
    } catch {}
    syncPurchaseOrderToFirestore(updatedOrder)
      .then(() => pendingSyncPurchaseOrderIdsRef.current.delete(orderId))
      .catch(() => {});

    if (!payment.skipTreasuryDeduction) {
      syncLinkedCommitmentsForPurchaseOrder(updatedOrder);
    }

    const totalSupplierDebtAfterUSD = Math.round(
      nextList
        .filter((po) => po.supplierId === existing.supplierId)
        .reduce((sum, po) => sum + Math.max(0, po.totalUSD - (po.paidAmountUSD || 0)), 0) * 100
    ) / 100;

    return {
      updatedOrder,
      paymentRecord,
      totalSupplierDebtAfterUSD,
      treasuryAccount: deductedTreasuryAccount,
    };
  };

  const updatePurchaseOrderPayment: AppContextType['updatePurchaseOrderPayment'] = (
    orderId,
    paymentId,
    updates
  ) => {
    const existingOrder = purchaseOrdersRef.current.find((po) => po.id === orderId);
    if (!existingOrder) return null;
    const existingPayment = (existingOrder.payments || []).find((p) => p.id === paymentId);
    if (!existingPayment) return null;

    const nextAmountUSD =
      updates.amountUSD !== undefined
        ? Math.round(Math.max(0, Number(updates.amountUSD) || 0) * 100) / 100
        : existingPayment.amountUSD;
    if (nextAmountUSD <= 0) return null;

    const nextRate =
      updates.bcvRate !== undefined && Number(updates.bcvRate) > 0
        ? Number(updates.bcvRate)
        : existingPayment.bcvRate || settingsRef.current.bcvRate || existingOrder.bcvRate || 1;
    const nextAmountBs =
      updates.amountBs !== undefined && Number(updates.amountBs) > 0
        ? Math.round(Number(updates.amountBs) * 100) / 100
        : Math.abs(nextAmountUSD - existingPayment.amountUSD) < 0.001 && existingPayment.amountBs > 0
          ? existingPayment.amountBs
          : Math.round(nextAmountUSD * nextRate * 100) / 100;

    const nextDate = updates.date || existingPayment.date || new Date().toISOString();
    const nextCurrencyCategory = updates.currencyCategory || existingPayment.currencyCategory;
    const nextPaymentMethod = updates.paymentMethod || existingPayment.paymentMethod;
    const nextReference =
      'reference' in updates
        ? updates.reference?.trim() || undefined
        : existingPayment.reference;
    const nextNotes =
      'notes' in updates ? updates.notes?.trim() || undefined : existingPayment.notes;

    const targetAccountId =
      'treasuryAccountId' in updates
        ? (updates.treasuryAccountId || '').trim()
        : (existingPayment.treasuryAccountId || '').trim();

    const existingMovId = existingPayment.treasuryMovementId;
    const hasLiveMovement = Boolean(
      existingMovId && treasuryMovementsRef.current.some((m) => m.id === existingMovId)
    );

    const needsTreasuryReconcile =
      targetAccountId !== (existingPayment.treasuryAccountId || '').trim() ||
      Math.abs(nextAmountUSD - existingPayment.amountUSD) > 0.001 ||
      Math.abs(nextAmountBs - (existingPayment.amountBs || 0)) > 0.01 ||
      nextDate.split('T')[0] !== (existingPayment.date || '').split('T')[0] ||
      (nextReference || '') !== (existingPayment.reference || '') ||
      (nextNotes || '') !== (existingPayment.notes || '') ||
      (Boolean(targetAccountId) && !hasLiveMovement);

    let updatedPayment: PurchasePaymentRecord = {
      ...existingPayment,
      date: nextDate,
      amountUSD: nextAmountUSD,
      amountBs: nextAmountBs,
      bcvRate: nextRate,
      currencyCategory: nextCurrencyCategory,
      paymentMethod: nextPaymentMethod,
      reference: nextReference,
      notes: nextNotes,
    };

    let affectedTreasuryAccount: TreasuryAccount | undefined;

    if (needsTreasuryReconcile) {
      if (hasLiveMovement && existingMovId) {
        deleteTreasuryMovement(existingMovId, true);
      }

      if (targetAccountId) {
        const treasuryRes = createTreasuryDeductionForPurchasePayment(
          existingOrder,
          updatedPayment,
          targetAccountId
        );
        if (treasuryRes) {
          updatedPayment = {
            ...updatedPayment,
            treasuryAccountId: treasuryRes.updatedAccount.id,
            treasuryAccountName: treasuryRes.updatedAccount.name,
            treasuryMovementId: treasuryRes.movement.id,
            deductedFromTreasury: true,
          };
          affectedTreasuryAccount = treasuryRes.updatedAccount;
        } else {
          updatedPayment = {
            ...updatedPayment,
            treasuryAccountId: undefined,
            treasuryAccountName: undefined,
            treasuryMovementId: undefined,
            deductedFromTreasury: false,
          };
        }
      } else {
        updatedPayment = {
          ...updatedPayment,
          treasuryAccountId: undefined,
          treasuryAccountName: undefined,
          treasuryMovementId: undefined,
          deductedFromTreasury: false,
        };
      }
    } else if (hasLiveMovement && updatedPayment.treasuryAccountId) {
      affectedTreasuryAccount = treasuryAccountsRef.current.find(
        (a) => a.id === updatedPayment.treasuryAccountId
      );
    }

    const nextPayments = (existingOrder.payments || []).map((p) =>
      p.id === paymentId ? updatedPayment : p
    );
    const nextPaidUSD =
      Math.round(nextPayments.reduce((sum, p) => sum + (Number(p.amountUSD) || 0), 0) * 100) / 100;
    const nextPaymentStatus: PurchaseOrder['paymentStatus'] =
      nextPaidUSD >= existingOrder.totalUSD - 0.01 && existingOrder.totalUSD > 0
        ? 'PAGADO'
        : nextPaidUSD > 0.01
        ? 'PARCIAL'
        : 'PENDIENTE';

    const updatedOrder: PurchaseOrder = {
      ...existingOrder,
      payments: nextPayments,
      paidAmountUSD: nextPaidUSD,
      paymentStatus: nextPaymentStatus,
      updatedAt: new Date().toISOString(),
    };

    pendingSyncPurchaseOrderIdsRef.current.add(orderId);
    const nextList = purchaseOrdersRef.current.map((po) =>
      po.id === orderId ? updatedOrder : po
    );
    purchaseOrdersRef.current = nextList;
    setPurchaseOrders(nextList);
    try {
      idbSet(IDB_CACHE_KEYS.PURCHASE_ORDERS, nextList).catch(() => {});
    } catch {}
    syncPurchaseOrderToFirestore(updatedOrder)
      .then(() => pendingSyncPurchaseOrderIdsRef.current.delete(orderId))
      .catch(() => {});

    syncLinkedCommitmentsForPurchaseOrder(updatedOrder);

    return {
      updatedOrder,
      paymentRecord: updatedPayment,
      treasuryAccount: affectedTreasuryAccount,
    };
  };

  const deletePurchaseOrderPayment: AppContextType['deletePurchaseOrderPayment'] = (
    orderId,
    paymentId
  ) => {
    const existingOrder = purchaseOrdersRef.current.find((po) => po.id === orderId);
    if (!existingOrder) return null;
    const targetPayment = (existingOrder.payments || []).find((p) => p.id === paymentId);
    if (!targetPayment) return null;

    if (
      targetPayment.treasuryMovementId &&
      treasuryMovementsRef.current.some((m) => m.id === targetPayment.treasuryMovementId)
    ) {
      deleteTreasuryMovement(targetPayment.treasuryMovementId, true);
    }

    const nextPayments = (existingOrder.payments || []).filter((p) => p.id !== paymentId);
    const nextPaidUSD =
      Math.round(nextPayments.reduce((sum, p) => sum + (Number(p.amountUSD) || 0), 0) * 100) / 100;
    const nextPaymentStatus: PurchaseOrder['paymentStatus'] =
      nextPaidUSD >= existingOrder.totalUSD - 0.01 && existingOrder.totalUSD > 0
        ? 'PAGADO'
        : nextPaidUSD > 0.01
        ? 'PARCIAL'
        : 'PENDIENTE';

    const updatedOrder: PurchaseOrder = {
      ...existingOrder,
      payments: nextPayments,
      paidAmountUSD: nextPaidUSD,
      paymentStatus: nextPaymentStatus,
      updatedAt: new Date().toISOString(),
    };

    pendingSyncPurchaseOrderIdsRef.current.add(orderId);
    const nextList = purchaseOrdersRef.current.map((po) =>
      po.id === orderId ? updatedOrder : po
    );
    purchaseOrdersRef.current = nextList;
    setPurchaseOrders(nextList);
    try {
      idbSet(IDB_CACHE_KEYS.PURCHASE_ORDERS, nextList).catch(() => {});
    } catch {}
    syncPurchaseOrderToFirestore(updatedOrder)
      .then(() => pendingSyncPurchaseOrderIdsRef.current.delete(orderId))
      .catch(() => {});

    syncLinkedCommitmentsForPurchaseOrder(updatedOrder);

    return updatedOrder;
  };

  const deletePurchaseOrder = (id: string) => {
    const existingOrder = purchaseOrdersRef.current.find((po) => po.id === id);
    if (existingOrder?.payments?.length) {
      existingOrder.payments.forEach((pay) => {
        if (
          pay.treasuryMovementId &&
          treasuryMovementsRef.current.some((m) => m.id === pay.treasuryMovementId)
        ) {
          deleteTreasuryMovement(pay.treasuryMovementId, true);
        }
      });
    }
    recordDeleted('purchaseOrders', [id]);
    removePurchaseOrderFromFirestore(id).catch(() => {});
    const nextList = purchaseOrdersRef.current.filter((po) => po.id !== id);
    purchaseOrdersRef.current = nextList;
    setPurchaseOrders(nextList);
    try {
      idbSet(IDB_CACHE_KEYS.PURCHASE_ORDERS, nextList).catch(() => {});
    } catch {}
  };

  const totalSupplierDebtUSD = useMemo(() => {
    return (
      Math.round(
        purchaseOrders.reduce(
          (sum, po) => sum + Math.max(0, po.totalUSD - (po.paidAmountUSD || 0)),
          0
        ) * 100
      ) / 100
    );
  }, [purchaseOrders]);

  const totalSupplierDebtBs = totalSupplierDebtUSD * settings.bcvRate;

  const pendingReceptionOrdersCount = useMemo(() => {
    return purchaseOrders.filter((po) => po.receivedStatus === 'PENDIENTE').length;
  }, [purchaseOrders]);

  // Business Expenses Categories & CRUD
  const expenseCategories = useMemo<string[]>(() => {
    const result: string[] = [];
    const seenLower = new Set<string>();
    const registerCat = (cat?: string) => {
      const cleaned = (cat || '').trim().replace(/\s+/g, ' ');
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seenLower.has(key)) return;
      seenLower.add(key);
      result.push(cleaned);
    };
    DEFAULT_EXPENSE_CATEGORIES.forEach(registerCat);
    if (Array.isArray(settings.customExpenseCategories)) {
      settings.customExpenseCategories.forEach(registerCat);
    }
    expenses.forEach((ex) => registerCat(ex.category));
    return result;
  }, [settings.customExpenseCategories, expenses]);

  const addExpenseCategory = (categoryName: string): { added: boolean; category: string } => {
    const cleaned = categoryName.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      return { added: false, category: 'Otros Gastos' };
    }
    const existing = expenseCategories.find(
      (c) => c.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (existing) {
      return { added: false, category: existing };
    }
    const formatted =
      cleaned === cleaned.toLowerCase()
        ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
        : cleaned;

    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customExpenseCategories)
        ? prev.customExpenseCategories
        : [];
      if (prevCustom.some((c) => c.trim().toLowerCase() === formatted.toLowerCase())) {
        return prev;
      }
      const updated: BusinessSettings = {
        ...prev,
        customExpenseCategories: [...prevCustom, formatted],
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch((err) =>
        console.warn('Firestore custom expense category sync error:', err)
      );
      return updated;
    });

    return { added: true, category: formatted };
  };

  const deleteExpenseCategory = (categoryName: string) => {
    const targetLower = categoryName.trim().toLowerCase();
    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customExpenseCategories)
        ? prev.customExpenseCategories
        : [];
      const nextCustom = prevCustom.filter((c) => c.trim().toLowerCase() !== targetLower);
      const updated: BusinessSettings = {
        ...prev,
        customExpenseCategories: nextCustom,
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch(() => {});
      return updated;
    });
  };

  // Treasury Income / Record Categories (Categorías de Ingresos y Registros)
  const incomeCategories = useMemo<string[]>(() => {
    const result: string[] = [];
    const seenLower = new Set<string>();
    const registerCat = (cat?: string) => {
      const cleaned = (cat || '').trim().replace(/\s+/g, ' ');
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seenLower.has(key)) return;
      seenLower.add(key);
      result.push(cleaned);
    };
    DEFAULT_INCOME_CATEGORIES.forEach(registerCat);
    if (Array.isArray(settings.customIncomeCategories)) {
      settings.customIncomeCategories.forEach(registerCat);
    }
    treasuryMovements
      .filter((m) => m.type === 'INGRESO')
      .forEach((m) => registerCat(m.category));
    return result;
  }, [settings.customIncomeCategories, treasuryMovements]);

  const addIncomeCategory = (categoryName: string): { added: boolean; category: string } => {
    const cleaned = categoryName.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      return { added: false, category: 'Otros Ingresos' };
    }
    const existing = incomeCategories.find(
      (c) => c.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (existing) {
      return { added: false, category: existing };
    }
    const formatted =
      cleaned === cleaned.toLowerCase()
        ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
        : cleaned;

    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customIncomeCategories)
        ? prev.customIncomeCategories
        : [];
      if (prevCustom.some((c) => c.trim().toLowerCase() === formatted.toLowerCase())) {
        return prev;
      }
      const updated: BusinessSettings = {
        ...prev,
        customIncomeCategories: [...prevCustom, formatted],
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch((err) =>
        console.warn('Firestore custom income category sync error:', err)
      );
      return updated;
    });

    return { added: true, category: formatted };
  };

  const deleteIncomeCategory = (categoryName: string) => {
    const targetLower = categoryName.trim().toLowerCase();
    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customIncomeCategories)
        ? prev.customIncomeCategories
        : [];
      const nextCustom = prevCustom.filter((c) => c.trim().toLowerCase() !== targetLower);
      const updated: BusinessSettings = {
        ...prev,
        customIncomeCategories: nextCustom,
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch(() => {});
      return updated;
    });
  };

  // Planned Payment / Fixed Expense Categories (Categorías de Pagos Planificados / Compromisos)
  const commitmentCategories = useMemo<
    Array<{ id: string; label: string; isCustom: boolean }>
  >(() => {
    const result: Array<{ id: string; label: string; isCustom: boolean }> = [];
    const seenIds = new Set<string>();
    const seenLabels = new Set<string>();

    DEFAULT_COMMITMENT_CATEGORIES.forEach((def) => {
      seenIds.add(def.id.toLowerCase());
      seenLabels.add(def.label.toLowerCase());
      result.push({ id: def.id, label: def.label, isCustom: false });
    });

    const registerCustom = (raw?: string) => {
      const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
      if (!cleaned) return;
      const lower = cleaned.toLowerCase();
      if (seenIds.has(lower) || seenLabels.has(lower)) return;
      seenIds.add(lower);
      seenLabels.add(lower);
      result.push({ id: cleaned, label: cleaned, isCustom: true });
    };

    if (Array.isArray(settings.customCommitmentCategories)) {
      settings.customCommitmentCategories.forEach(registerCustom);
    }
    treasuryCommitments.forEach((cm) => registerCustom(cm.category));

    return result;
  }, [settings.customCommitmentCategories, treasuryCommitments]);

  const addCommitmentCategory = (
    categoryName: string
  ): { added: boolean; id: string; label: string } => {
    const cleaned = categoryName.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      return { added: false, id: 'GASTOS_FIJOS', label: 'Gastos Fijos' };
    }
    const existing = commitmentCategories.find(
      (c) =>
        c.id.trim().toLowerCase() === cleaned.toLowerCase() ||
        c.label.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (existing) {
      return { added: false, id: existing.id, label: existing.label };
    }
    const formatted =
      cleaned === cleaned.toLowerCase()
        ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
        : cleaned;

    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customCommitmentCategories)
        ? prev.customCommitmentCategories
        : [];
      if (prevCustom.some((c) => c.trim().toLowerCase() === formatted.toLowerCase())) {
        return prev;
      }
      const updated: BusinessSettings = {
        ...prev,
        customCommitmentCategories: [...prevCustom, formatted],
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch((err) =>
        console.warn('Firestore custom commitment category sync error:', err)
      );
      return updated;
    });

    return { added: true, id: formatted, label: formatted };
  };

  const deleteCommitmentCategory = (categoryIdOrLabel: string) => {
    const targetLower = categoryIdOrLabel.trim().toLowerCase();
    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customCommitmentCategories)
        ? prev.customCommitmentCategories
        : [];
      const nextCustom = prevCustom.filter((c) => c.trim().toLowerCase() !== targetLower);
      const updated: BusinessSettings = {
        ...prev,
        customCommitmentCategories: nextCustom,
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch(() => {});
      return updated;
    });
  };

  const expensePosBanks = useMemo<string[]>(() => {
    const result: string[] = [];
    const seenLower = new Set<string>();
    const registerBank = (bank?: string) => {
      const cleaned = (bank || '').trim().replace(/\s+/g, ' ');
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seenLower.has(key)) return;
      seenLower.add(key);
      result.push(cleaned);
    };
    DEFAULT_EXPENSE_POS_BANKS.forEach(registerBank);
    if (Array.isArray(settings.customExpensePosBanks)) {
      settings.customExpensePosBanks.forEach(registerBank);
    }
    expenses.forEach((ex) => registerBank(ex.cardBank));
    return result;
  }, [settings.customExpensePosBanks, expenses]);

  const addExpensePosBank = (bankName: string): { added: boolean; bank: string } => {
    const cleaned = bankName.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      return { added: false, bank: DEFAULT_EXPENSE_POS_BANKS[0] };
    }
    const existing = expensePosBanks.find(
      (b) => b.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (existing) {
      return { added: false, bank: existing };
    }
    const formatted =
      cleaned === cleaned.toLowerCase()
        ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
        : cleaned;

    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customExpensePosBanks)
        ? prev.customExpensePosBanks
        : [];
      if (prevCustom.some((b) => b.trim().toLowerCase() === formatted.toLowerCase())) {
        return prev;
      }
      const updated: BusinessSettings = {
        ...prev,
        customExpensePosBanks: [...prevCustom, formatted],
      };
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch((err) =>
        console.warn('Firestore custom POS bank sync error:', err)
      );
      return updated;
    });

    return { added: true, bank: formatted };
  };

  const deleteExpensePosBank = (bankName: string) => {
    const targetLower = bankName.trim().toLowerCase();
    setSettings((prev) => {
      const prevCustom = Array.isArray(prev.customExpensePosBanks)
        ? prev.customExpensePosBanks
        : [];
      const nextCustom = prevCustom.filter((b) => b.trim().toLowerCase() !== targetLower);
      const updated: BusinessSettings = {
        ...prev,
        customExpensePosBanks: nextCustom,
      };
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch(() => {});
      return updated;
    });
  };

  const resolveTreasuryAccountForExpense = (
    paymentCurrencyType: ExpensePaymentCurrency,
    preferredAccountId?: string,
    cardBank?: string
  ): TreasuryAccount | undefined => {
    if (treasuryAccountsRef.current.filter((a) => !a.isPersonalAccount).length === 0) {
      initializeDefaultTreasuryAccounts();
    }
    const accounts = treasuryAccountsRef.current.filter((a) => !a.isPersonalAccount);
    if (accounts.length === 0) return undefined;

    if (preferredAccountId) {
      const explicit = accounts.find((a) => a.id === preferredAccountId);
      if (explicit) return explicit;
    }

    if (paymentCurrencyType === 'EFECTIVO_USD') {
      return (
        accounts.find((a) => a.currency === 'USD' && a.group === 'EFECTIVO') ||
        accounts.find((a) => a.currency === 'USD') ||
        accounts[0]
      );
    }
    if (paymentCurrencyType === 'EFECTIVO_BS') {
      return (
        accounts.find((a) => a.currency === 'BS' && a.group === 'EFECTIVO') ||
        accounts.find((a) => a.currency === 'BS') ||
        accounts[0]
      );
    }
    if (paymentCurrencyType === 'PUNTO_VENTA') {
      const bankNeedle = (cardBank || '').trim().toLowerCase();
      if (bankNeedle) {
        const matchedByBank = accounts.find((a) => {
          const hay = `${a.name} ${a.institution || ''}`.toLowerCase();
          return hay.includes(bankNeedle);
        });
        if (matchedByBank) return matchedByBank;
      }
      return (
        accounts.find((a) => a.currency === 'BS' && a.group === 'BANCO_NACIONAL') ||
        accounts.find((a) => a.currency === 'BS') ||
        accounts[0]
      );
    }
    if (paymentCurrencyType === 'BS') {
      return (
        accounts.find((a) => a.currency === 'BS' && a.group === 'BANCO_NACIONAL') ||
        accounts.find((a) => a.currency === 'BS') ||
        accounts[0]
      );
    }
    // USDT
    return (
      accounts.find((a) => a.currency === 'USDT') ||
      accounts.find((a) => a.group === 'BILLETERA_DIVISAS') ||
      accounts.find((a) => a.currency === 'USD') ||
      accounts[0]
    );
  };

  const formatCommitmentDisplayLabel = (cm: TreasuryCommitment): string => {
    const worker = cm.workerName?.trim();
    if (worker && !cm.title.toLowerCase().includes(worker.toLowerCase())) {
      return `${cm.title} (${worker})`;
    }
    return cm.title;
  };

  const adjustCommitmentForSalaryAdvance = (
    commitmentId: string,
    deltaAdvanceUSD: number
  ): { commitment: TreasuryCommitment; appliedUSD: number } | null => {
    const existing = treasuryCommitmentsRef.current.find((c) => c.id === commitmentId);
    if (!existing) return null;

    const cleanDelta = Math.round((Number(deltaAdvanceUSD) || 0) * 100) / 100;
    if (Math.abs(cleanDelta) < 0.005) {
      return { commitment: existing, appliedUSD: 0 };
    }

    const prevAdvances = Math.max(
      0,
      Math.round((Number(existing.advancesTotalUSD) || 0) * 100) / 100
    );
    const currentAmountUSD = Math.max(
      0,
      Math.round((Number(existing.amountUSD) || 0) * 100) / 100
    );
    const baseOriginalUSD =
      existing.originalAmountUSD !== undefined && Number(existing.originalAmountUSD) > 0
        ? Math.round(Number(existing.originalAmountUSD) * 100) / 100
        : Math.round((currentAmountUSD + prevAdvances) * 100) / 100;

    let appliedUSD = 0;
    let nextAdvances = prevAdvances;
    let nextAmountUSD = currentAmountUSD;

    if (cleanDelta > 0) {
      appliedUSD = Math.round(Math.min(currentAmountUSD, cleanDelta) * 100) / 100;
      nextAmountUSD = Math.max(0, Math.round((currentAmountUSD - appliedUSD) * 100) / 100);
      nextAdvances = Math.round((prevAdvances + appliedUSD) * 100) / 100;
    } else {
      const revertAmt = Math.abs(cleanDelta);
      const actualRevert = Math.round(Math.min(prevAdvances, revertAmt) * 100) / 100;
      appliedUSD = -actualRevert;
      nextAdvances = Math.max(0, Math.round((prevAdvances - actualRevert) * 100) / 100);
      nextAmountUSD = Math.min(
        baseOriginalUSD,
        Math.round((currentAmountUSD + actualRevert) * 100) / 100
      );
    }

    const rate =
      existing.paymentCurrency === 'BS' &&
      existing.appliedExchangeRate &&
      existing.appliedExchangeRate > 0
        ? existing.appliedExchangeRate
        : existing.bcvRate || settingsRef.current.bcvRate || 1;
    const nextAmountBs = Math.round(nextAmountUSD * rate * 100) / 100;
    const nextReservedUSD = Math.min(nextAmountUSD, Math.max(0, Number(existing.reservedUSD) || 0));

    const now = new Date().toISOString();
    let nextIsPaid = existing.isPaid;
    let nextPaidByAdvances = Boolean(existing.paidByAdvances);
    let nextPaidAt = existing.paidAt;
    let nextPaidAccountId = existing.paidAccountId;
    let nextPaidAccountName = existing.paidAccountName;

    if (cleanDelta > 0 && nextAmountUSD <= 0.009) {
      nextIsPaid = true;
      nextPaidByAdvances = true;
      nextPaidAt = now;
      nextPaidAccountId = undefined;
      nextPaidAccountName = 'Liquidado con Vales / Adelantos';
    } else if (cleanDelta < 0 && nextAmountUSD > 0.009 && existing.paidByAdvances) {
      nextIsPaid = false;
      nextPaidByAdvances = false;
      nextPaidAt = undefined;
      nextPaidAccountId = undefined;
      nextPaidAccountName = undefined;
    }

    const updatedCommitment: TreasuryCommitment = {
      ...existing,
      originalAmountUSD: baseOriginalUSD,
      advancesTotalUSD: nextAdvances,
      amountUSD: nextAmountUSD,
      amountBs: nextAmountBs,
      reservedUSD: nextReservedUSD,
      isPaid: nextIsPaid,
      paidByAdvances: nextPaidByAdvances || undefined,
      paidAt: nextPaidAt,
      paidAccountId: nextPaidAccountId,
      paidAccountName: nextPaidAccountName,
      updatedAt: now,
    };

    pendingSyncTreasuryCommitmentIdsRef.current.add(updatedCommitment.id);
    const nextList = treasuryCommitmentsRef.current
      .map((c) => (c.id === updatedCommitment.id ? updatedCommitment : c))
      .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
    treasuryCommitmentsRef.current = nextList;
    setTreasuryCommitments(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_COMMITMENTS, JSON.stringify(nextList));
    } catch {}
    syncTreasuryCommitmentToFirestore(updatedCommitment)
      .then(() => pendingSyncTreasuryCommitmentIdsRef.current.delete(updatedCommitment.id))
      .catch(() => {});

    if (
      nextIsPaid &&
      !existing.isPaid &&
      getEffectiveRecurrenceFrequency(updatedCommitment) !== 'UNICO' &&
      updatedCommitment.recurrenceActive !== false
    ) {
      syncRecurringCommitments({
        targetGroupId: updatedCommitment.recurrenceGroupId || updatedCommitment.id,
      });
    }

    return { commitment: updatedCommitment, appliedUSD };
  };

  const addExpense: AppContextType['addExpense'] = (expenseData) => {
    const activeRate = Number(expenseData.bcvRate) > 0 ? Number(expenseData.bcvRate) : settingsRef.current.bcvRate || 1;
    const rawAmountUSD = Math.max(0, Number(expenseData.amountUSD) || 0);
    const amountUSD = Math.round(rawAmountUSD * 100) / 100;
    const amountBs =
      expenseData.amountBs !== undefined && Number(expenseData.amountBs) > 0
        ? Math.round(Number(expenseData.amountBs) * 100) / 100
        : Math.round(amountUSD * activeRate * 100) / 100;

    let nextIndex = expensesRef.current.length + 1;
    expensesRef.current.forEach((ex) => {
      const m = (ex.expenseNumber || '').match(/(\d+)$/);
      if (m) {
        const parsed = parseInt(m[1], 10);
        if (!isNaN(parsed) && parsed >= nextIndex) nextIndex = parsed + 1;
      }
    });
    const year = new Date().getFullYear();
    const expenseNumber = `GAS-${year}-${String(nextIndex).padStart(4, '0')}`;
    const now = new Date().toISOString();
    const expenseId = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const expenseDate = expenseData.date || now.split('T')[0];

    let isSalaryAdvance = Boolean(expenseData.isSalaryAdvance && expenseData.linkedCommitmentId);
    let linkedCommitmentId = isSalaryAdvance ? expenseData.linkedCommitmentId : undefined;
    let linkedCommitmentTitle = isSalaryAdvance ? expenseData.linkedCommitmentTitle : undefined;
    let salaryAdvanceAppliedUSD =
      isSalaryAdvance && expenseData.salaryAdvanceAppliedUSD !== undefined
        ? Math.round(Math.max(0, Number(expenseData.salaryAdvanceAppliedUSD) || 0) * 100) / 100
        : undefined;

    if (
      !expenseData.skipCommitmentDeduction &&
      isSalaryAdvance &&
      linkedCommitmentId &&
      amountUSD > 0
    ) {
      const advResult = adjustCommitmentForSalaryAdvance(linkedCommitmentId, amountUSD);
      if (advResult) {
        linkedCommitmentTitle = formatCommitmentDisplayLabel(advResult.commitment);
        salaryAdvanceAppliedUSD = advResult.appliedUSD;
      } else {
        isSalaryAdvance = false;
        linkedCommitmentId = undefined;
        linkedCommitmentTitle = undefined;
        salaryAdvanceAppliedUSD = undefined;
      }
    }

    let linkedAccountId = expenseData.treasuryAccountId;
    let linkedAccountName = expenseData.treasuryAccountName;
    let linkedMovementId = expenseData.treasuryMovementId;
    let deductedFromTreasury = Boolean(
      expenseData.skipTreasuryDeduction && (expenseData.treasuryAccountId || expenseData.treasuryMovementId)
    );

    const cleanCardBank =
      expenseData.paymentCurrencyType === 'PUNTO_VENTA' && expenseData.cardBank?.trim()
        ? expenseData.cardBank.trim()
        : undefined;
    const cleanBsChannel =
      expenseData.paymentCurrencyType === 'BS' ? expenseData.bsPaymentChannel : undefined;
    const isPagoMovilChannel = cleanBsChannel === 'PAGO_MOVIL';
    const cleanCommPct =
      isPagoMovilChannel && Number(expenseData.bankCommissionPercent) > 0
        ? Math.round(Number(expenseData.bankCommissionPercent) * 1000) / 1000
        : undefined;
    let cleanCommBs =
      isPagoMovilChannel && Number(expenseData.bankCommissionBs) > 0
        ? Math.round(Number(expenseData.bankCommissionBs) * 100) / 100
        : undefined;
    let cleanCommUSD =
      isPagoMovilChannel && Number(expenseData.bankCommissionUSD) > 0
        ? Math.round(Number(expenseData.bankCommissionUSD) * 100) / 100
        : undefined;
    if (isPagoMovilChannel) {
      if ((cleanCommBs === undefined || cleanCommBs <= 0) && cleanCommUSD && cleanCommUSD > 0) {
        cleanCommBs = Math.round(cleanCommUSD * activeRate * 100) / 100;
      } else if (
        (cleanCommUSD === undefined || cleanCommUSD <= 0) &&
        cleanCommBs &&
        cleanCommBs > 0
      ) {
        cleanCommUSD = Math.round((cleanCommBs / activeRate) * 100) / 100;
      }
    }
    let linkedCommissionMovementId = expenseData.bankCommissionMovementId;

    const shouldDeduct = !expenseData.skipTreasuryDeduction && expenseData.deductFromTreasury !== false;
    if (shouldDeduct && amountUSD > 0) {
      const targetAccount = resolveTreasuryAccountForExpense(
        expenseData.paymentCurrencyType,
        expenseData.treasuryAccountId,
        cleanCardBank
      );
      if (targetAccount) {
        const nativeDelta = targetAccount.currency === 'BS' ? -amountBs : -amountUSD;
        let updatedTargetAcc = applyAccountDelta(targetAccount, -amountUSD, activeRate, nativeDelta);

        const cardNoteSuffix = cleanCardBank ? ` · Punto de Venta (Tarjeta ${cleanCardBank})` : '';
        const channelNoteSuffix =
          cleanBsChannel === 'PAGO_MOVIL'
            ? ' · Pago Móvil'
            : cleanBsChannel === 'TRANSFERENCIA'
            ? ' · Transferencia'
            : '';
        const advanceNoteSuffix =
          isSalaryAdvance && linkedCommitmentTitle
            ? ` · Vale descontado de: ${linkedCommitmentTitle}`
            : '';

        const mainMovId = `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const mainMovNumber = nextMovementNumber();
        const newMovement: TreasuryMovement = {
          id: mainMovId,
          movementNumber: mainMovNumber,
          date: expenseDate,
          type: 'GASTO',
          accountId: targetAccount.id,
          accountName: targetAccount.name,
          accountGroup: targetAccount.group,
          category: expenseData.category.trim() || 'Otros Gastos',
          description: expenseData.description.trim(),
          amountUSD,
          bcvRate: activeRate,
          amountBs,
          reference: expenseData.reference?.trim() || undefined,
          expenseId,
          salaryAdvanceCommitmentId: linkedCommitmentId,
          salaryAdvanceAppliedUSD,
          notes:
            (expenseData.notes?.trim() ||
              (expenseData.beneficiary?.trim()
                ? `Gasto ${expenseNumber} · Pagado a: ${expenseData.beneficiary.trim()}`
                : `Gasto del negocio ${expenseNumber}`)) +
            cardNoteSuffix +
            channelNoteSuffix +
            advanceNoteSuffix,
          createdAt: now,
          updatedAt: now,
        };

        const createdMovs: TreasuryMovement[] = [newMovement];

        const shouldDeductCommission =
          isPagoMovilChannel &&
          expenseData.deductBankCommission !== false &&
          ((cleanCommBs || 0) > 0 || (cleanCommUSD || 0) > 0);

        if (shouldDeductCommission) {
          const commBsVal = Math.round((cleanCommBs || (cleanCommUSD || 0) * activeRate) * 100) / 100;
          const commUsdVal = Math.round((cleanCommUSD || commBsVal / activeRate) * 100) / 100;
          const commNativeDelta = updatedTargetAcc.currency === 'BS' ? -commBsVal : -commUsdVal;
          updatedTargetAcc = applyAccountDelta(updatedTargetAcc, -commUsdVal, activeRate, commNativeDelta);
          const commMovId = `mov-comm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const pctLabel = cleanCommPct ? `${cleanCommPct}% · ` : '';
          const commissionMovement: TreasuryMovement = {
            id: commMovId,
            movementNumber: nextMovementNumber(),
            date: expenseDate,
            type: 'GASTO',
            accountId: updatedTargetAcc.id,
            accountName: updatedTargetAcc.name,
            accountGroup: updatedTargetAcc.group,
            category: 'Comisión Bancaria',
            description: `Comisión bancaria Pago Móvil por gasto: ${expenseData.description.trim()} (${pctLabel}Bs. ${commBsVal.toFixed(2)})`,
            amountUSD: commUsdVal,
            bcvRate: activeRate,
            amountBs: commBsVal,
            reference: expenseData.reference?.trim() || undefined,
            expenseId,
            linkedMovementId: mainMovId,
            notes: `Comisión asociada a ${expenseNumber} (${mainMovNumber})`,
            createdAt: now,
            updatedAt: now,
          };
          createdMovs.push(commissionMovement);
          linkedCommissionMovementId = commMovId;
          cleanCommBs = commBsVal;
          cleanCommUSD = commUsdVal;
        }

        createdMovs.forEach((m) => pendingSyncTreasuryMovementIdsRef.current.add(m.id));
        const nextMovements = [...createdMovs, ...treasuryMovementsRef.current].sort(
          (a, b) =>
            (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
            (b.createdAt || '').localeCompare(a.createdAt || '')
        );
        treasuryMovementsRef.current = nextMovements;
        setTreasuryMovements(nextMovements);
        try {
          safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
        } catch {}
        createdMovs.forEach((m) => {
          syncTreasuryMovementToFirestore(m)
            .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(m.id))
            .catch(() => {});
        });

        linkedAccountId = targetAccount.id;
        linkedAccountName = targetAccount.name;
        linkedMovementId = newMovement.id;
        deductedFromTreasury = true;
      }
    }

    const newExpense: BusinessExpense = {
      id: expenseId,
      expenseNumber,
      date: expenseDate,
      category: expenseData.category.trim() || 'Otros Gastos',
      description: expenseData.description.trim(),
      beneficiary: expenseData.beneficiary?.trim() || undefined,
      amountUSD,
      bcvRate: activeRate,
      amountBs,
      paymentCurrencyType: expenseData.paymentCurrencyType,
      paymentMethod: expenseData.paymentMethod,
      bsPaymentChannel: cleanBsChannel,
      cardBank: cleanCardBank,
      bankCommissionPercent: cleanCommPct,
      bankCommissionUSD: cleanCommUSD,
      bankCommissionBs: cleanCommBs,
      bankCommissionMovementId: linkedCommissionMovementId,
      reference: expenseData.reference?.trim() || undefined,
      notes: expenseData.notes?.trim() || undefined,
      treasuryAccountId: linkedAccountId,
      treasuryAccountName: linkedAccountName,
      treasuryMovementId: linkedMovementId,
      deductedFromTreasury,
      isSalaryAdvance: isSalaryAdvance || undefined,
      linkedCommitmentId,
      linkedCommitmentTitle,
      salaryAdvanceAppliedUSD,
      createdAt: now,
      updatedAt: now,
    };

    pendingSyncExpenseIdsRef.current.add(newExpense.id);
    const nextList = [newExpense, ...expensesRef.current].sort(
      (a, b) =>
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    expensesRef.current = nextList;
    setExpenses(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.EXPENSES, JSON.stringify(nextList));
    } catch {}
    syncExpenseToFirestore(newExpense)
      .then(() => pendingSyncExpenseIdsRef.current.delete(newExpense.id))
      .catch(() => {});

    if (expenseData.creditPersonalAccountId && amountUSD > 0) {
      syncBusinessValeToPersonalAccount({
        personalAccountId: expenseData.creditPersonalAccountId,
        valeExpenseId: newExpense.id,
        valeMovementId: linkedMovementId,
        date: expenseDate,
        amountUSD,
        amountBs,
        bcvRate: activeRate,
        description: newExpense.description,
        sourceAccountId: linkedAccountId,
        sourceAccountName: linkedAccountName,
        reference: newExpense.reference,
        notes: newExpense.notes,
      });
    }

    return newExpense;
  };

  const updateExpense: AppContextType['updateExpense'] = (id, updates) => {
    const existing = expensesRef.current.find((ex) => ex.id === id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const rate =
      updates.bcvRate !== undefined && Number(updates.bcvRate) > 0
        ? Number(updates.bcvRate)
        : existing.bcvRate || settingsRef.current.bcvRate || 1;
    const nextUSD =
      updates.amountUSD !== undefined
        ? Math.round(Math.max(0, Number(updates.amountUSD) || 0) * 100) / 100
        : existing.amountUSD;
    const nextBs =
      updates.amountBs !== undefined
        ? Math.round(Math.max(0, Number(updates.amountBs) || 0) * 100) / 100
        : Math.round(nextUSD * rate * 100) / 100;
    const nextPaymentCurrencyType = updates.paymentCurrencyType || existing.paymentCurrencyType;
    const nextDate = updates.date || existing.date;
    const nextCategory = (updates.category !== undefined ? updates.category : existing.category).trim() || 'Otros Gastos';
    const nextDescription = (updates.description !== undefined ? updates.description : existing.description).trim();
    const nextReference = updates.reference !== undefined ? updates.reference?.trim() || undefined : existing.reference;
    const nextNotes = updates.notes !== undefined ? updates.notes?.trim() || undefined : existing.notes;
    const nextBeneficiary = updates.beneficiary !== undefined ? updates.beneficiary?.trim() || undefined : existing.beneficiary;

    // Handle salary advance (vale al sueldo) commitment deduction updates cleanly
    const prevLinkedCommitmentId = existing.linkedCommitmentId;
    const prevAppliedAdvanceUSD = Math.max(
      0,
      Math.round((Number(existing.salaryAdvanceAppliedUSD) || 0) * 100) / 100
    );

    const nextIsSalaryAdvanceFlag =
      updates.isSalaryAdvance !== undefined
        ? Boolean(updates.isSalaryAdvance)
        : Boolean(existing.isSalaryAdvance);
    const nextTargetCommitmentId = nextIsSalaryAdvanceFlag
      ? updates.linkedCommitmentId !== undefined
        ? updates.linkedCommitmentId
        : existing.linkedCommitmentId
      : undefined;

    let nextIsSalaryAdvance: boolean | undefined = existing.isSalaryAdvance;
    let nextLinkedCommitmentId: string | undefined = existing.linkedCommitmentId;
    let nextLinkedCommitmentTitle: string | undefined = existing.linkedCommitmentTitle;
    let nextSalaryAdvanceAppliedUSD: number | undefined = existing.salaryAdvanceAppliedUSD;

    const advanceChanged =
      updates.isSalaryAdvance !== undefined ||
      updates.linkedCommitmentId !== undefined ||
      (prevLinkedCommitmentId && Math.abs(nextUSD - existing.amountUSD) >= 0.005);

    if (advanceChanged) {
      if (prevLinkedCommitmentId && prevAppliedAdvanceUSD > 0) {
        adjustCommitmentForSalaryAdvance(prevLinkedCommitmentId, -prevAppliedAdvanceUSD);
      }
      if (nextIsSalaryAdvanceFlag && nextTargetCommitmentId && nextUSD > 0) {
        const advResult = adjustCommitmentForSalaryAdvance(nextTargetCommitmentId, nextUSD);
        if (advResult) {
          nextIsSalaryAdvance = true;
          nextLinkedCommitmentId = advResult.commitment.id;
          nextLinkedCommitmentTitle = formatCommitmentDisplayLabel(advResult.commitment);
          nextSalaryAdvanceAppliedUSD = advResult.appliedUSD;
        } else {
          nextIsSalaryAdvance = undefined;
          nextLinkedCommitmentId = undefined;
          nextLinkedCommitmentTitle = undefined;
          nextSalaryAdvanceAppliedUSD = undefined;
        }
      } else {
        nextIsSalaryAdvance = undefined;
        nextLinkedCommitmentId = undefined;
        nextLinkedCommitmentTitle = undefined;
        nextSalaryAdvanceAppliedUSD = undefined;
      }
    }

    const linkedMovement =
      (existing.treasuryMovementId
        ? treasuryMovementsRef.current.find((m) => m.id === existing.treasuryMovementId)
        : undefined) || treasuryMovementsRef.current.find((m) => m.expenseId === id);

    const nextCardBank =
      nextPaymentCurrencyType === 'PUNTO_VENTA'
        ? (updates.cardBank !== undefined ? updates.cardBank : existing.cardBank)?.trim() ||
          undefined
        : undefined;
    const cardNoteSuffix = nextCardBank ? ` · Punto de Venta (Tarjeta ${nextCardBank})` : '';

    const wantsTreasuryLink =
      updates.deductedFromTreasury !== undefined
        ? updates.deductedFromTreasury
        : Boolean(existing.deductedFromTreasury || linkedMovement || updates.treasuryAccountId);

    let nextTreasuryAccountId = existing.treasuryAccountId;
    let nextTreasuryAccountName = existing.treasuryAccountName;
    let nextTreasuryMovementId = linkedMovement?.id || existing.treasuryMovementId;
    let nextDeductedFromTreasury = Boolean(linkedMovement);

    if (linkedMovement && !wantsTreasuryLink) {
      // Unlink and revert balance in Treasury
      deleteTreasuryMovement(linkedMovement.id, true);
      nextTreasuryAccountId = undefined;
      nextTreasuryAccountName = undefined;
      nextTreasuryMovementId = undefined;
      nextDeductedFromTreasury = false;
    } else if (linkedMovement && wantsTreasuryLink) {
      // Revert previous movement deduction from previous account
      const oldAccount = treasuryAccountsRef.current.find((a) => a.id === linkedMovement.accountId);
      if (oldAccount) {
        const oldRevertSign = linkedMovement.type === 'INGRESO' ? -1 : 1;
        const oldNativeRevert =
          oldAccount.currency === 'BS' && Number(linkedMovement.amountBs) > 0
            ? oldRevertSign * Number(linkedMovement.amountBs)
            : oldRevertSign * (Number(linkedMovement.amountUSD) || 0);
        applyAccountDelta(
          oldAccount,
          oldRevertSign * (Number(linkedMovement.amountUSD) || 0),
          linkedMovement.bcvRate || rate,
          oldNativeRevert
        );
      }

      const preferredAccountId =
        updates.treasuryAccountId !== undefined
          ? updates.treasuryAccountId
          : updates.paymentCurrencyType && updates.paymentCurrencyType !== existing.paymentCurrencyType
            ? undefined
            : linkedMovement.accountId;
      const targetAccount = resolveTreasuryAccountForExpense(
        nextPaymentCurrencyType,
        preferredAccountId,
        nextCardBank
      );
      if (targetAccount) {
        const freshTarget =
          treasuryAccountsRef.current.find((a) => a.id === targetAccount.id) || targetAccount;
        const newNativeDelta = freshTarget.currency === 'BS' ? -nextBs : -nextUSD;
        applyAccountDelta(freshTarget, -nextUSD, rate, newNativeDelta);

        const updatedMovement: TreasuryMovement = {
          ...linkedMovement,
          date: nextDate,
          accountId: freshTarget.id,
          accountName: freshTarget.name,
          accountGroup: freshTarget.group,
          category: nextCategory,
          description: nextDescription,
          amountUSD: nextUSD,
          bcvRate: rate,
          amountBs: nextBs,
          reference: nextReference,
          salaryAdvanceCommitmentId: nextLinkedCommitmentId,
          salaryAdvanceAppliedUSD: nextSalaryAdvanceAppliedUSD,
          notes:
            (nextNotes ||
              (nextBeneficiary
                ? `Gasto ${existing.expenseNumber} · Pagado a: ${nextBeneficiary}`
                : `Gasto del negocio ${existing.expenseNumber}`)) + cardNoteSuffix,
          updatedAt: now,
        };

        pendingSyncTreasuryMovementIdsRef.current.add(updatedMovement.id);
        const nextMovements = treasuryMovementsRef.current
          .map((m) => (m.id === updatedMovement.id ? updatedMovement : m))
          .sort(
            (a, b) =>
              (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
              (b.createdAt || '').localeCompare(a.createdAt || '')
          );
        treasuryMovementsRef.current = nextMovements;
        setTreasuryMovements(nextMovements);
        try {
          safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
        } catch {}
        syncTreasuryMovementToFirestore(updatedMovement)
          .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(updatedMovement.id))
          .catch(() => {});

        nextTreasuryAccountId = freshTarget.id;
        nextTreasuryAccountName = freshTarget.name;
        nextTreasuryMovementId = updatedMovement.id;
        nextDeductedFromTreasury = true;
      }
    } else if (!linkedMovement && wantsTreasuryLink && nextUSD > 0) {
      const targetAccount = resolveTreasuryAccountForExpense(
        nextPaymentCurrencyType,
        updates.treasuryAccountId || existing.treasuryAccountId,
        nextCardBank
      );
      if (targetAccount) {
        const nativeDelta = targetAccount.currency === 'BS' ? -nextBs : -nextUSD;
        applyAccountDelta(targetAccount, -nextUSD, rate, nativeDelta);

        const newMovement: TreasuryMovement = {
          id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          movementNumber: nextMovementNumber(),
          date: nextDate,
          type: 'GASTO',
          accountId: targetAccount.id,
          accountName: targetAccount.name,
          accountGroup: targetAccount.group,
          category: nextCategory,
          description: nextDescription,
          amountUSD: nextUSD,
          bcvRate: rate,
          amountBs: nextBs,
          reference: nextReference,
          expenseId: id,
          salaryAdvanceCommitmentId: nextLinkedCommitmentId,
          salaryAdvanceAppliedUSD: nextSalaryAdvanceAppliedUSD,
          notes:
            (nextNotes ||
              (nextBeneficiary
                ? `Gasto ${existing.expenseNumber} · Pagado a: ${nextBeneficiary}`
                : `Gasto del negocio ${existing.expenseNumber}`)) + cardNoteSuffix,
          createdAt: now,
          updatedAt: now,
        };

        pendingSyncTreasuryMovementIdsRef.current.add(newMovement.id);
        const nextMovements = [newMovement, ...treasuryMovementsRef.current].sort(
          (a, b) =>
            (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
            (b.createdAt || '').localeCompare(a.createdAt || '')
        );
        treasuryMovementsRef.current = nextMovements;
        setTreasuryMovements(nextMovements);
        try {
          safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
        } catch {}
        syncTreasuryMovementToFirestore(newMovement)
          .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(newMovement.id))
          .catch(() => {});

        nextTreasuryAccountId = targetAccount.id;
        nextTreasuryAccountName = targetAccount.name;
        nextTreasuryMovementId = newMovement.id;
        nextDeductedFromTreasury = true;
      }
    }

    const updatedExpense: BusinessExpense = {
      ...existing,
      ...updates,
      date: nextDate,
      category: nextCategory,
      description: nextDescription,
      beneficiary: nextBeneficiary,
      cardBank: nextCardBank,
      reference: nextReference,
      notes: nextNotes,
      amountUSD: nextUSD,
      bcvRate: rate,
      amountBs: nextBs,
      treasuryAccountId: nextTreasuryAccountId,
      treasuryAccountName: nextTreasuryAccountName,
      treasuryMovementId: nextTreasuryMovementId,
      deductedFromTreasury: nextDeductedFromTreasury,
      isSalaryAdvance: nextIsSalaryAdvance,
      linkedCommitmentId: nextLinkedCommitmentId,
      linkedCommitmentTitle: nextLinkedCommitmentTitle,
      salaryAdvanceAppliedUSD: nextSalaryAdvanceAppliedUSD,
      updatedAt: now,
    };

    pendingSyncExpenseIdsRef.current.add(id);
    const nextList = expensesRef.current
      .map((ex) => (ex.id === id ? updatedExpense : ex))
      .sort(
        (a, b) =>
          (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
          (b.createdAt || '').localeCompare(a.createdAt || '')
      );
    expensesRef.current = nextList;
    setExpenses(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.EXPENSES, JSON.stringify(nextList));
    } catch {}
    syncExpenseToFirestore(updatedExpense)
      .then(() => pendingSyncExpenseIdsRef.current.delete(id))
      .catch(() => {});

    return updatedExpense;
  };

  const deleteExpense = (id: string) => {
    const existing = expensesRef.current.find((ex) => ex.id === id);

    // If this expense was a salary advance (vale al sueldo), restore the deducted balance to the worker's commitment
    if (existing?.linkedCommitmentId && (Number(existing.salaryAdvanceAppliedUSD) || 0) > 0) {
      adjustCommitmentForSalaryAdvance(
        existing.linkedCommitmentId,
        -Number(existing.salaryAdvanceAppliedUSD)
      );
    }

    const linkedMovement =
      (existing?.treasuryMovementId
        ? treasuryMovementsRef.current.find((m) => m.id === existing.treasuryMovementId)
        : undefined) ||
      treasuryMovementsRef.current.find(
        (m) => m.expenseId === id && m.id !== existing?.bankCommissionMovementId
      );

    // Revert deducted liquidity in Treasury & remove linked movement
    if (linkedMovement) {
      deleteTreasuryMovement(linkedMovement.id, true);
    }

    // Revert & remove linked bank commission movement if one was deducted for Pago Móvil
    if (existing?.bankCommissionMovementId) {
      const commMov = treasuryMovementsRef.current.find(
        (m) => m.id === existing.bankCommissionMovementId
      );
      if (commMov) {
        deleteTreasuryMovement(commMov.id, true);
      }
    }

    recordDeleted('expenses', [id]);
    removeExpenseFromFirestore(id).catch(() => {});
    const nextList = expensesRef.current.filter((ex) => ex.id !== id);
    expensesRef.current = nextList;
    setExpenses(nextList);
  };

  const totalExpensesUSD = useMemo(() => {
    return (
      Math.round(expenses.reduce((sum, ex) => sum + (Number(ex.amountUSD) || 0), 0) * 100) / 100
    );
  }, [expenses]);

  const totalExpensesBs = totalExpensesUSD * settings.bcvRate;

  const currentMonthExpensesUSD = useMemo(() => {
    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return (
      Math.round(
        expenses
          .filter((ex) => (ex.date || ex.createdAt || '').startsWith(monthPrefix))
          .reduce((sum, ex) => sum + (Number(ex.amountUSD) || 0), 0) * 100
      ) / 100
    );
  }, [expenses]);

  const currentMonthExpensesBs = currentMonthExpensesUSD * settings.bcvRate;

  // Treasury & Finance (Tesorería y Finanzas) Operations
  const computeAccountBalanceUSD = (
    currency: 'USD' | 'BS' | 'USDT',
    nativeBalance: number,
    rate: number
  ): number => {
    const cleanNative = Number(nativeBalance) || 0;
    if (currency === 'BS') {
      const safeRate = rate > 0 ? rate : 1;
      return Math.round((cleanNative / safeRate) * 100) / 100;
    }
    return Math.round(cleanNative * 100) / 100;
  };

  const initializeDefaultTreasuryAccounts = (): TreasuryAccount[] => {
    const now = new Date().toISOString();
    const defaults: TreasuryAccount[] = [
      {
        id: 'acc-efectivo-usd',
        name: 'Caja Efectivo USD ($)',
        group: 'EFECTIVO',
        currency: 'USD',
        nativeBalance: 0,
        balanceUSD: 0,
        institution: 'Caja Mostrador',
        notes: 'Efectivo en divisas disponibles en caja',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'acc-efectivo-bs',
        name: 'Caja Efectivo Bs',
        group: 'EFECTIVO',
        currency: 'BS',
        nativeBalance: 0,
        balanceUSD: 0,
        institution: 'Caja Mostrador',
        notes: 'Efectivo en Bolívares en caja',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'acc-banesco-personal',
        name: 'Banesco Personal (Bs)',
        group: 'BANCO_NACIONAL',
        currency: 'BS',
        nativeBalance: 0,
        balanceUSD: 0,
        institution: 'Banesco',
        notes: 'Cuenta para ingresos por Pago Móvil (Banesco Personal)',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'acc-provincial',
        name: 'Provincial (Bs)',
        group: 'BANCO_NACIONAL',
        currency: 'BS',
        nativeBalance: 0,
        balanceUSD: 0,
        institution: 'BBVA Provincial',
        notes: 'Cuenta para ingresos por Pago Móvil (Provincial)',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'acc-banesco-smcc',
        name: 'Banesco SMCC (Bs)',
        group: 'BANCO_NACIONAL',
        currency: 'BS',
        nativeBalance: 0,
        balanceUSD: 0,
        institution: 'Banesco',
        notes: 'Cuenta para ingresos automáticos por Punto de Venta (Bs)',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'acc-billetera-usdt',
        name: 'Billetera USDT (Binance)',
        group: 'BILLETERA_DIVISAS',
        currency: 'USDT',
        nativeBalance: 0,
        balanceUSD: 0,
        institution: 'Binance Pay',
        notes: 'Saldo digital en USDT / divisas electrónicas',
        createdAt: now,
        updatedAt: now,
      },
    ];

    const existingIds = new Set(treasuryAccountsRef.current.map((a) => a.id));
    const toInsert = defaults.filter((d) => !existingIds.has(d.id));
    if (toInsert.length === 0) return treasuryAccountsRef.current;

    // Remove from tombstones if user explicitly requested re-initializing default accounts
    const restoredIds = toInsert.map((a) => a.id);
    if (deletedIdsRef.current.treasuryAccounts.some((id) => restoredIds.includes(id))) {
      const nextDeleted = {
        ...deletedIdsRef.current,
        treasuryAccounts: deletedIdsRef.current.treasuryAccounts.filter(
          (id) => !restoredIds.includes(id)
        ),
      };
      deletedIdsRef.current = nextDeleted;
      setDeletedIds(nextDeleted);
    }

    const nextAccounts = [...treasuryAccountsRef.current, ...toInsert];
    treasuryAccountsRef.current = nextAccounts;
    setTreasuryAccounts(nextAccounts);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_ACCOUNTS, JSON.stringify(nextAccounts));
    } catch {}
    toInsert.forEach((acc) => {
      pendingSyncTreasuryAccountIdsRef.current.add(acc.id);
      syncTreasuryAccountToFirestore(acc)
        .then(() => pendingSyncTreasuryAccountIdsRef.current.delete(acc.id))
        .catch(() => {});
    });
    return nextAccounts;
  };

  const ensureSalesTreasuryAccount = (
    preset:
      | 'BANESCO_PERSONAL'
      | 'PROVINCIAL'
      | 'BANESCO_SMCC'
      | 'EFECTIVO_BS'
      | 'EFECTIVO_USD'
      | 'BILLETERA_USDT'
  ): TreasuryAccount => {
    const accounts = treasuryAccountsRef.current.filter((a) => !a.isPersonalAccount);

    const findByPreset = (): TreasuryAccount | undefined => {
      if (preset === 'BANESCO_PERSONAL') {
        return (
          accounts.find((a) => a.id === 'acc-banesco-personal') ||
          accounts.find((a) => /banesco\s*personal/i.test(a.name))
        );
      }
      if (preset === 'PROVINCIAL') {
        return (
          accounts.find((a) => a.id === 'acc-provincial') ||
          accounts.find((a) => /provincial/i.test(a.name))
        );
      }
      if (preset === 'BANESCO_SMCC') {
        return (
          accounts.find((a) => /4333/.test(`${a.name || ''} ${a.accountNumber || ''}`)) ||
          accounts.find((a) => a.id === 'acc-banesco-smcc') ||
          accounts.find((a) => /banesco\s*smcc|smcc\s*banesco|\bsmcc\b/i.test(a.name))
        );
      }
      if (preset === 'EFECTIVO_BS') {
        return (
          accounts.find((a) => a.id === 'acc-efectivo-bs') ||
          accounts.find((a) => /caja\s*efectivo\s*bs/i.test(a.name)) ||
          accounts.find((a) => a.currency === 'BS' && a.group === 'EFECTIVO')
        );
      }
      if (preset === 'EFECTIVO_USD') {
        return (
          accounts.find((a) => a.id === 'acc-efectivo-usd') ||
          accounts.find((a) => a.currency === 'USD' && a.group === 'EFECTIVO') ||
          accounts.find((a) => a.currency === 'USD')
        );
      }
      return (
        accounts.find((a) => a.id === 'acc-billetera-usdt') ||
        accounts.find((a) => a.currency === 'USDT') ||
        accounts.find((a) => a.group === 'BILLETERA_DIVISAS')
      );
    };

    const existing = findByPreset();
    if (existing) return existing;

    const now = new Date().toISOString();
    const presetDefinitions: Record<
      typeof preset,
      Omit<TreasuryAccount, 'createdAt' | 'updatedAt' | 'nativeBalance' | 'balanceUSD'>
    > = {
      BANESCO_PERSONAL: {
        id: 'acc-banesco-personal',
        name: 'Banesco Personal (Bs)',
        group: 'BANCO_NACIONAL',
        currency: 'BS',
        institution: 'Banesco',
        notes: 'Cuenta para ingresos por Pago Móvil (Banesco Personal)',
      },
      PROVINCIAL: {
        id: 'acc-provincial',
        name: 'Provincial (Bs)',
        group: 'BANCO_NACIONAL',
        currency: 'BS',
        institution: 'BBVA Provincial',
        notes: 'Cuenta para ingresos por Pago Móvil (Provincial)',
      },
      BANESCO_SMCC: {
        id: 'acc-banesco-smcc',
        name: 'SMCC Banesco (4333)',
        group: 'BANCO_NACIONAL',
        currency: 'BS',
        institution: 'Banesco',
        accountNumber: '4333',
        notes: 'Cuenta para ingresos automáticos por Pago Móvil y Punto de Venta (SMCC Banesco 4333)',
      },
      EFECTIVO_BS: {
        id: 'acc-efectivo-bs',
        name: 'Caja Efectivo Bs',
        group: 'EFECTIVO',
        currency: 'BS',
        institution: 'Caja Mostrador',
        notes: 'Efectivo en Bolívares disponible en caja mostrador',
      },
      EFECTIVO_USD: {
        id: 'acc-efectivo-usd',
        name: 'Caja Efectivo USD ($)',
        group: 'EFECTIVO',
        currency: 'USD',
        institution: 'Caja Mostrador',
        notes: 'Efectivo en divisas disponibles en caja',
      },
      BILLETERA_USDT: {
        id: 'acc-billetera-usdt',
        name: 'Billetera USDT (Binance)',
        group: 'BILLETERA_DIVISAS',
        currency: 'USDT',
        institution: 'Binance Pay',
        notes: 'Saldo digital en USDT / divisas electrónicas',
      },
    };

    const def = presetDefinitions[preset];
    const created: TreasuryAccount = {
      ...def,
      nativeBalance: 0,
      balanceUSD: 0,
      createdAt: now,
      updatedAt: now,
    };

    if (deletedIdsRef.current.treasuryAccounts.includes(created.id)) {
      const nextDeleted = {
        ...deletedIdsRef.current,
        treasuryAccounts: deletedIdsRef.current.treasuryAccounts.filter(
          (id) => id !== created.id
        ),
      };
      deletedIdsRef.current = nextDeleted;
      setDeletedIds(nextDeleted);
    }

    pendingSyncTreasuryAccountIdsRef.current.add(created.id);
    const nextAccounts = [...treasuryAccountsRef.current, created];
    treasuryAccountsRef.current = nextAccounts;
    setTreasuryAccounts(nextAccounts);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_ACCOUNTS, JSON.stringify(nextAccounts));
    } catch {}
    syncTreasuryAccountToFirestore(created)
      .then(() => pendingSyncTreasuryAccountIdsRef.current.delete(created.id))
      .catch(() => {});

    return created;
  };

  const resolveOrCreateTreasuryAccountForSale = (
    paymentMethod: PaymentMethod | string,
    pagoMovilAccount?: PagoMovilAccountOption
  ): TreasuryAccount => {
    if (paymentMethod === 'Pago Móvil') {
      return ensureSalesTreasuryAccount(
        pagoMovilAccount === 'PROVINCIAL'
          ? 'PROVINCIAL'
          : pagoMovilAccount === 'BANESCO_SMCC'
            ? 'BANESCO_SMCC'
            : 'BANESCO_PERSONAL'
      );
    }
    if (paymentMethod === 'Efectivo Bs') {
      return ensureSalesTreasuryAccount('EFECTIVO_BS');
    }
    if (paymentMethod === 'Punto de Venta (Bs)') {
      return ensureSalesTreasuryAccount('BANESCO_SMCC');
    }
    if (paymentMethod === 'Dólares Efectivo (USD)') {
      return ensureSalesTreasuryAccount('EFECTIVO_USD');
    }
    if (paymentMethod === 'Binance Pay (USDT)') {
      return ensureSalesTreasuryAccount('BILLETERA_USDT');
    }
    // Transferencia Bancaria Bs u otro método en Bolívares
    const businessAccounts = treasuryAccountsRef.current.filter((a) => !a.isPersonalAccount);
    const existingBank =
      businessAccounts.find(
        (a) => a.id === 'acc-banesco-smcc' || /banesco\s*smcc|\bsmcc\b/i.test(a.name)
      ) ||
      businessAccounts.find(
        (a) => a.group === 'BANCO_NACIONAL' && a.currency === 'BS'
      );
    return existingBank || ensureSalesTreasuryAccount('BANESCO_SMCC');
  };

  const recordAutomaticSaleIncomeInTreasury = (params: {
    saleId: string;
    invoiceNumber: string;
    customerName: string;
    amountUSD: number;
    amountBs?: number;
    bcvRate: number;
    paymentMethod: PaymentMethod | string;
    pagoMovilAccount?: PagoMovilAccountOption;
    explicitAccountId?: string;
    date?: string;
    saleCreatedAt?: string;
    category: string;
    reference?: string;
    notes?: string;
    deferFirestoreSync?: boolean;
  }): { account: TreasuryAccount; movement: TreasuryMovement } | null => {
    const cleanUSD = Math.round((Number(params.amountUSD) || 0) * 100) / 100;
    if (cleanUSD <= 0) return null;

    const safeRate = params.bcvRate > 0 ? params.bcvRate : settingsRef.current.bcvRate || 1;
    const explicitBs = Number(params.amountBs);
    const cleanBs =
      !Number.isNaN(explicitBs) && explicitBs > 0
        ? Math.round(explicitBs * 100) / 100
        : Math.round(cleanUSD * safeRate * 100) / 100;

    const explicitAcc = params.explicitAccountId
      ? treasuryAccountsRef.current.find((a) => a.id === params.explicitAccountId)
      : undefined;
    const targetAccount =
      explicitAcc ||
      resolveOrCreateTreasuryAccountForSale(
        params.paymentMethod,
        params.pagoMovilAccount
      );

    const now = new Date().toISOString();
    const deferCheck = shouldDeferPosSettlementToNextDay7am(
      String(params.paymentMethod),
      targetAccount,
      params.saleCreatedAt || params.date || now
    );

    // Si es Punto de Venta (Bs) hacia SMCC Banesco, NO se suma de inmediato al saldo:
    // queda programado para acreditarse automáticamente al día siguiente después de las 7:00 AM VET.
    const explicitNativeDelta =
      targetAccount.currency === 'BS' ? cleanBs : cleanUSD;
    const updatedAccount = deferCheck.defer
      ? targetAccount
      : applyAccountDelta(
          targetAccount,
          cleanUSD,
          safeRate,
          explicitNativeDelta,
          params.deferFirestoreSync
        );

    const movDate = deferCheck.defer
      ? deferCheck.settlementDateYMD || getVenezuelaDateYMD()
      : params.date || getVenezuelaDateYMD();
    const movementId = `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const methodDetail =
      params.paymentMethod === 'Pago Móvil'
        ? `Pago Móvil (${updatedAccount.name})`
        : params.paymentMethod === 'Punto de Venta (Bs)'
          ? `Punto de Venta · ${updatedAccount.name}`
          : `${String(params.paymentMethod)} · ${updatedAccount.name}`;

    const newMovement: TreasuryMovement = {
      id: movementId,
      movementNumber: nextMovementNumber(),
      date: movDate,
      type: 'INGRESO',
      accountId: updatedAccount.id,
      accountName: updatedAccount.name,
      accountGroup: updatedAccount.group,
      category: params.category,
      description: `${params.invoiceNumber} · ${params.customerName} (${methodDetail})`,
      amountUSD: cleanUSD,
      bcvRate: safeRate,
      amountBs: cleanBs,
      reference: params.reference || params.invoiceNumber,
      saleId: params.saleId,
      saleInvoiceNumber: params.invoiceNumber,
      settlementStatus: deferCheck.defer ? 'PENDIENTE' : 'ACREDITADO',
      scheduledSettlementAt: deferCheck.defer ? deferCheck.scheduledAtISO : undefined,
      settledAt: deferCheck.defer ? undefined : now,
      notes: params.notes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    markTreasuryMovementPendingSync(newMovement.id);
    const nextMovements = [newMovement, ...treasuryMovementsRef.current].sort(
      (a, b) =>
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}
    if (!params.deferFirestoreSync) {
      syncTreasuryMovementToFirestore(newMovement)
        .then(() => clearTreasuryMovementPendingSync(newMovement.id))
        .catch(() => schedulePendingSyncRetry());
    }

    return { account: updatedAccount, movement: newMovement };
  };

  const addTreasuryAccount: AppContextType['addTreasuryAccount'] = (data) => {
    const now = new Date().toISOString();
    const rate = settingsRef.current.bcvRate || 1;
    const nativeBal = Math.round((Number(data.nativeBalance) || 0) * 100) / 100;
    const balanceUSD = computeAccountBalanceUSD(data.currency, nativeBal, rate);

    const newAccount: TreasuryAccount = {
      id: `${data.isPersonalAccount ? 'pacc' : 'acc'}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: data.name.trim(),
      group: data.group,
      currency: data.currency,
      nativeBalance: nativeBal,
      balanceUSD,
      institution: data.institution?.trim() || undefined,
      accountNumber: data.accountNumber?.trim() || undefined,
      isPersonalAccount: data.isPersonalAccount ? true : undefined,
      ownerName: data.ownerName?.trim() || undefined,
      notes: data.notes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    pendingSyncTreasuryAccountIdsRef.current.add(newAccount.id);
    const nextList = [...treasuryAccountsRef.current, newAccount];
    treasuryAccountsRef.current = nextList;
    setTreasuryAccounts(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_ACCOUNTS, JSON.stringify(nextList));
    } catch {}
    syncTreasuryAccountToFirestore(newAccount)
      .then(() => pendingSyncTreasuryAccountIdsRef.current.delete(newAccount.id))
      .catch(() => {});

    return newAccount;
  };

  const updateTreasuryAccount: AppContextType['updateTreasuryAccount'] = (id, updates) => {
    const existing = treasuryAccountsRef.current.find((a) => a.id === id);
    if (!existing) return null;

    const rate = settingsRef.current.bcvRate || 1;
    const nextCurrency = updates.currency ?? existing.currency;
    const nextNative =
      updates.nativeBalance !== undefined
        ? Math.round((Number(updates.nativeBalance) || 0) * 100) / 100
        : existing.nativeBalance;
    const nextBalanceUSD =
      updates.nativeBalance !== undefined || updates.currency !== undefined
        ? computeAccountBalanceUSD(nextCurrency, nextNative, rate)
        : updates.balanceUSD !== undefined
          ? Math.round((Number(updates.balanceUSD) || 0) * 100) / 100
          : existing.balanceUSD;

    const updatedAccount: TreasuryAccount = {
      ...existing,
      ...updates,
      currency: nextCurrency,
      nativeBalance: nextNative,
      balanceUSD: nextBalanceUSD,
      updatedAt: new Date().toISOString(),
    };

    pendingSyncTreasuryAccountIdsRef.current.add(id);
    const nextList = treasuryAccountsRef.current.map((a) => (a.id === id ? updatedAccount : a));
    treasuryAccountsRef.current = nextList;
    setTreasuryAccounts(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_ACCOUNTS, JSON.stringify(nextList));
    } catch {}
    syncTreasuryAccountToFirestore(updatedAccount)
      .then(() => pendingSyncTreasuryAccountIdsRef.current.delete(id))
      .catch(() => {});

    return updatedAccount;
  };

  const deleteTreasuryAccount = (id: string) => {
    recordDeleted('treasuryAccounts', [id]);
    removeTreasuryAccountFromFirestore(id).catch(() => {});
    const nextList = treasuryAccountsRef.current.filter((a) => a.id !== id);
    treasuryAccountsRef.current = nextList;
    setTreasuryAccounts(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_ACCOUNTS, JSON.stringify(nextList));
    } catch {}
  };

  // Local calendar date helpers (immune to UTC midnight timezone shifts)
  const getLocalTodayYMD = (): string => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  };

  const parseLocalYMD = (ymd: string): Date | null => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((ymd || '').trim());
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
    return isNaN(d.getTime()) ? null : d;
  };

  const formatLocalYMD = (d: Date): string =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;

  const addDaysYMD = (ymd: string, days: number): string => {
    const d = parseLocalYMD(ymd);
    if (!d) return ymd;
    d.setDate(d.getDate() + days);
    return formatLocalYMD(d);
  };

  const addMonthsYMD = (ymd: string, months: number): string => {
    const d = parseLocalYMD(ymd);
    if (!d) return ymd;
    const targetDay = d.getDate();
    const targetMonthIndex = d.getMonth() + months;
    const firstOfTarget = new Date(d.getFullYear(), targetMonthIndex, 1, 12, 0, 0);
    const daysInTargetMonth = new Date(
      firstOfTarget.getFullYear(),
      firstOfTarget.getMonth() + 1,
      0,
      12,
      0,
      0
    ).getDate();
    firstOfTarget.setDate(Math.min(targetDay, daysInTargetMonth));
    return formatLocalYMD(firstOfTarget);
  };

  const getEndOfMonthYMD = (ymd: string): string => {
    const d = parseLocalYMD(ymd) || new Date();
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0, 12, 0, 0);
    return formatLocalYMD(lastDay);
  };

  const getDayOfWeekYMD = (ymd: string): number => {
    const d = parseLocalYMD(ymd);
    return d ? d.getDay() : new Date().getDay();
  };

  const getEffectiveRecurrenceFrequency = (
    cm: TreasuryCommitment
  ): TreasuryCommitmentRecurrence => {
    if (cm.recurrenceFrequency) return cm.recurrenceFrequency;
    if (cm.isRecurringMonthly) return 'MENSUAL';
    return 'UNICO';
  };

  const advanceCommitmentDate = (
    ymd: string,
    freq: TreasuryCommitmentRecurrence
  ): string | null => {
    if (freq === 'DIARIO') return addDaysYMD(ymd, 1);
    if (freq === 'SEMANAL') return addDaysYMD(ymd, 7);
    if (freq === 'QUINCENAL') return addDaysYMD(ymd, 14);
    if (freq === 'MENSUAL') return addMonthsYMD(ymd, 1);
    return null;
  };

  const sanitizeRecurrenceGroupId = (raw: string): string => {
    const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '');
    return cleaned || `rec${Date.now()}`;
  };

  const syncRecurringCommitments: AppContextType['syncRecurringCommitments'] = (options) => {
    const currentList = treasuryCommitmentsRef.current;
    if (currentList.length === 0) return [];

    const deletedSet = new Set(deletedIdsRef.current.treasuryCommitments || []);
    const existingIds = new Set(currentList.map((c) => c.id));
    const today = getLocalTodayYMD();
    const endOfCurrentMonth = getEndOfMonthYMD(today);

    // Group recurring commitments by recurrenceGroupId (or own id for legacy monthly entries)
    const groups = new Map<string, TreasuryCommitment[]>();
    currentList.forEach((cm) => {
      const freq = getEffectiveRecurrenceFrequency(cm);
      if (freq === 'UNICO') return;
      const gKey = sanitizeRecurrenceGroupId(cm.recurrenceGroupId || cm.id);
      if (options?.targetGroupId && gKey !== sanitizeRecurrenceGroupId(options.targetGroupId)) {
        return;
      }
      const list = groups.get(gKey) || [];
      list.push(cm);
      groups.set(gKey, list);
    });

    if (groups.size === 0) return [];

    // Sort groups so the most complete/established series wins if two groups represent the same payment
    const scoreGroupRepresentative = (cm: TreasuryCommitment): number => {
      let score = 0;
      if ((Number(cm.advancesTotalUSD) || 0) > 0.009) score += 1000;
      if ((Number(cm.reservedUSD) || 0) > 0.009) score += 200;
      const wLen = (cm.workerName || '').trim().length;
      if (wLen > 0) score += 100 + Math.min(40, wLen);
      if (cm.recurrenceActive !== false) score += 50;
      if (cm.linkedPurchaseOrderId) score += 40;
      if ((Number(cm.amountUSD) || 0) > 0) score += 20;
      return score;
    };

    const orderedGroups = Array.from(groups.entries()).sort(([, itemsA], [, itemsB]) => {
      const repA = itemsA[itemsA.length - 1];
      const repB = itemsB[itemsB.length - 1];
      const diff = scoreGroupRepresentative(repB) - scoreGroupRepresentative(repA);
      if (diff !== 0) return diff;
      return (repA.createdAt || '').localeCompare(repB.createdAt || '');
    });

    const claimedGroupReps: TreasuryCommitment[] = [];
    const hasEquivalentInPeriod = (
      rep: TreasuryCommitment,
      targetDueDate: string,
      safeGroupId: string
    ): boolean => {
      const probe: TreasuryCommitment = {
        ...rep,
        dueDate: targetDueDate,
      };
      return currentList.some((cm) => {
        if (sanitizeRecurrenceGroupId(cm.recurrenceGroupId || cm.id) === safeGroupId) return false;
        return (
          areCommitmentsEquivalent(probe, cm, currentList) &&
          areSamePeriodForCommitments(probe, cm)
        );
      });
    };

    const createdList: TreasuryCommitment[] = [];
    const nowIso = new Date().toISOString();
    const currentBcvRate = settingsRef.current.bcvRate || 1;

    orderedGroups.forEach(([safeGroupId, items]) => {
      const sorted = [...items].sort(
        (a, b) =>
          (a.dueDate || '').localeCompare(b.dueDate || '') ||
          (a.createdAt || '').localeCompare(b.createdAt || '')
      );
      const latest = sorted[sorted.length - 1];
      if (!latest) return;

      const freq = getEffectiveRecurrenceFrequency(latest);
      if (freq === 'UNICO' || latest.recurrenceActive === false) return;
      if (!parseLocalYMD(latest.dueDate)) return;

      // Skip if another active recurring group already represents this exact same payment commitment
      if (claimedGroupReps.some((rep) => areCommitmentsEquivalent(rep, latest, currentList))) {
        return;
      }
      claimedGroupReps.push(latest);

      const mode: TreasuryCommitmentRecurrenceMode =
        options?.forceFillCurrentMonth
          ? 'MES_COMPLETO'
          : latest.recurrenceMode || 'PROGRESIVO';

      const existingDates = new Set(sorted.map((item) => item.dueDate));
      const datesToCreate: string[] = [];

      let cursor = advanceCommitmentDate(latest.dueDate, freq);
      let guard = 0;
      const maxSteps = 24;

      if (freq === 'DIARIO') {
        // Daily commitments keep at most ONE active next occurrence (tomorrow or today) to avoid flooding the list
        const hasUnpaid = sorted.some((item) => !item.isPaid);
        if (!hasUnpaid && latest.isPaid) {
          const tomorrow = addDaysYMD(today, 1);
          const nextDue = cursor && cursor > today ? cursor : tomorrow;
          const occIdCheck = `cmt-${safeGroupId}-${nextDue}`;
          if (
            !existingDates.has(nextDue) &&
            !existingIds.has(occIdCheck) &&
            !deletedSet.has(occIdCheck) &&
            !hasEquivalentInPeriod(latest, nextDue, safeGroupId)
          ) {
            datesToCreate.push(nextDue);
            existingDates.add(nextDue);
          }
        }
      } else if (mode === 'MES_COMPLETO') {
        const nextWeekHorizon = addDaysYMD(today, 7);
        while (cursor && guard < maxSteps) {
          guard += 1;
          const withinCurrentMonth = cursor <= endOfCurrentMonth;
          const isImmediateNextAfterPayingLast =
            latest.isPaid && datesToCreate.length === 0 && cursor <= nextWeekHorizon;

          if (withinCurrentMonth || isImmediateNextAfterPayingLast) {
            if (
              !existingDates.has(cursor) &&
              !hasEquivalentInPeriod(latest, cursor, safeGroupId)
            ) {
              datesToCreate.push(cursor);
              existingDates.add(cursor);
            }
            if (!withinCurrentMonth) break;
            cursor = advanceCommitmentDate(cursor, freq);
          } else {
            break;
          }
        }
      } else {
        // PROGRESIVO: appears week-by-week depending on its payment date (or right after marking paid)
        const shouldGenerateNext = latest.isPaid || latest.dueDate < today;
        if (shouldGenerateNext) {
          while (cursor && guard < maxSteps) {
            guard += 1;
            const occIdCheck = `cmt-${safeGroupId}-${cursor}`;
            const isDeleted = deletedSet.has(occIdCheck);
            const alreadyExists =
              existingDates.has(cursor) ||
              existingIds.has(occIdCheck) ||
              hasEquivalentInPeriod(latest, cursor, safeGroupId);

            if (!alreadyExists && !isDeleted) {
              datesToCreate.push(cursor);
              existingDates.add(cursor);
            }

            // Keep catching up any missed dates <= today, then stop once we have scheduled the next upcoming date > today
            if (cursor > today && (!isDeleted || cursor > addDaysYMD(today, 35))) {
              break;
            }
            cursor = advanceCommitmentDate(cursor, freq);
          }
        }
      }

      if (datesToCreate.length === 0) return;

      const paymentCurrency: TreasuryCommitmentPaymentCurrency =
        latest.paymentCurrency === 'BS' ? 'BS' : 'EFECTIVO_USD';
      const exchangeRateType: TreasuryCommitmentRateType | undefined =
        paymentCurrency === 'BS' ? latest.exchangeRateType || 'BCV' : undefined;
      const appliedRate =
        paymentCurrency === 'BS'
          ? exchangeRateType === 'BCV'
            ? currentBcvRate
            : Number(latest.appliedExchangeRate) > 0
              ? Number(latest.appliedExchangeRate)
              : currentBcvRate
          : currentBcvRate;
      const isFixedBs = Boolean(latest.isFixedBsAmount) && Number(latest.fixedAmountBs) > 0;
      const fixedBsVal = isFixedBs ? Math.round(Number(latest.fixedAmountBs) * 100) / 100 : undefined;
      const baseAmountUSD = isFixedBs && fixedBsVal
        ? Math.round((fixedBsVal / (appliedRate > 0 ? appliedRate : 1)) * 100) / 100
        : Math.round(
            Math.max(0, Number(latest.originalAmountUSD ?? latest.amountUSD) || 0) * 100
          ) / 100;
      const amountBs = isFixedBs && fixedBsVal
        ? fixedBsVal
        : Math.round(baseAmountUSD * appliedRate * 100) / 100;

      datesToCreate.forEach((dueDate) => {
        const occId = `cmt-${safeGroupId}-${dueDate}`;
        if (deletedSet.has(occId) || existingIds.has(occId)) return;
        existingIds.add(occId);

        const nextCommitment: TreasuryCommitment = {
          id: occId,
          title: latest.title,
          workerName: latest.workerName,
          category: latest.category,
          dueDate,
          amountUSD: baseAmountUSD,
          originalAmountUSD: baseAmountUSD,
          advancesTotalUSD: 0,
          bcvRate: appliedRate,
          amountBs,
          paymentCurrency,
          exchangeRateType,
          appliedExchangeRate: paymentCurrency === 'BS' ? appliedRate : undefined,
          reservedUSD: 0,
          isPaid: false,
          isRecurringMonthly: freq === 'MENSUAL',
          recurrenceFrequency: freq,
          recurrenceMode: latest.recurrenceMode || 'PROGRESIVO',
          recurrenceGroupId: safeGroupId,
          recurrenceDayOfWeek:
            freq === 'SEMANAL'
              ? latest.recurrenceDayOfWeek ?? getDayOfWeekYMD(dueDate)
              : undefined,
          recurrenceActive: true,
          isAutoGenerated: true,
          isAutoPosCharge: latest.isAutoPosCharge,
          autoDeductOnOpen: latest.autoDeductOnOpen,
          autoDeductAccountId: latest.autoDeductAccountId,
          autoDeductAccountName: latest.autoDeductAccountName,
          autoDeductMode: latest.autoDeductMode,
          isFixedBsAmount: isFixedBs || undefined,
          fixedAmountBs: fixedBsVal,
          notes: latest.notes,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        createdList.push(nextCommitment);
      });
    });

    if (createdList.length === 0) return [];

    createdList.forEach((cm) => pendingSyncTreasuryCommitmentIdsRef.current.add(cm.id));
    const nextList = [...treasuryCommitmentsRef.current, ...createdList].sort((a, b) =>
      (a.dueDate || '').localeCompare(b.dueDate || '')
    );
    treasuryCommitmentsRef.current = nextList;
    setTreasuryCommitments(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_COMMITMENTS, JSON.stringify(nextList));
    } catch {}
    createdList.forEach((cm) => {
      syncTreasuryCommitmentToFirestore(cm)
        .then(() => pendingSyncTreasuryCommitmentIdsRef.current.delete(cm.id))
        .catch(() => {});
    });

    return createdList;
  };

  const findDuplicateTreasuryCommitment: AppContextType['findDuplicateTreasuryCommitment'] = (
    candidate,
    excludeId
  ) => {
    return findMatchingUnpaidCommitment(
      treasuryCommitmentsRef.current,
      candidate,
      excludeId ? { excludeId } : undefined
    );
  };

  const addTreasuryCommitment: AppContextType['addTreasuryCommitment'] = (data) => {
    const now = new Date().toISOString();
    const paymentCurrency: TreasuryCommitmentPaymentCurrency =
      data.paymentCurrency === 'BS' ? 'BS' : 'EFECTIVO_USD';
    const exchangeRateType: TreasuryCommitmentRateType | undefined =
      paymentCurrency === 'BS' ? data.exchangeRateType || 'BCV' : undefined;
    const baseBcv = Number(data.bcvRate) > 0 ? Number(data.bcvRate) : settingsRef.current.bcvRate || 1;
    const appliedRate =
      paymentCurrency === 'BS'
        ? Number(data.appliedExchangeRate) > 0
          ? Number(data.appliedExchangeRate)
          : baseBcv
        : baseBcv;
    const isFixedBs =
      paymentCurrency === 'BS' && Boolean(data.isFixedBsAmount) && Number(data.fixedAmountBs) > 0;
    const fixedAmountBs = isFixedBs
      ? Math.round(Math.max(0, Number(data.fixedAmountBs) || 0) * 100) / 100
      : undefined;
    const amountUSD =
      isFixedBs && fixedAmountBs
        ? Math.round((fixedAmountBs / (appliedRate > 0 ? appliedRate : 1)) * 100) / 100
        : Math.round(Math.max(0, Number(data.amountUSD) || 0) * 100) / 100;
    const amountBs =
      isFixedBs && fixedAmountBs
        ? fixedAmountBs
        : Math.round(amountUSD * appliedRate * 100) / 100;
    const reservedUSD =
      data.reservedUSD !== undefined
        ? Math.min(amountUSD, Math.max(0, Math.round(Number(data.reservedUSD) * 100) / 100))
        : 0;

    const dueDate = data.dueDate || getLocalTodayYMD();
    const recurrenceFrequency: TreasuryCommitmentRecurrence =
      data.recurrenceFrequency || (data.isRecurringMonthly ? 'MENSUAL' : 'UNICO');
    const isRecurring = recurrenceFrequency !== 'UNICO';
    const recurrenceMode: TreasuryCommitmentRecurrenceMode | undefined = isRecurring
      ? data.recurrenceMode || 'PROGRESIVO'
      : undefined;

    // Duplicate guard: never create a second unpaid commitment for the same payroll/fixed expense/PO
    const duplicate = findMatchingUnpaidCommitment(treasuryCommitmentsRef.current, {
      title: data.title.trim(),
      workerName: data.workerName?.trim() || undefined,
      category: data.category,
      dueDate,
      linkedPurchaseOrderId: data.linkedPurchaseOrderId || undefined,
      recurrenceFrequency,
      isRecurringMonthly: recurrenceFrequency === 'MENSUAL' || Boolean(data.isRecurringMonthly),
    });
    if (duplicate) {
      const nextWorkerName =
        (duplicate.workerName || '').trim().length >= (data.workerName || '').trim().length
          ? duplicate.workerName
          : data.workerName?.trim() || undefined;
      const incomingNotes = (data.notes || '').trim();
      const existingNotes = (duplicate.notes || '').trim();
      const shouldMergeNotes =
        Boolean(incomingNotes) && !existingNotes.toLowerCase().includes(incomingNotes.toLowerCase());
      const shouldMergePO = !duplicate.linkedPurchaseOrderId && Boolean(data.linkedPurchaseOrderId);

      if (nextWorkerName !== duplicate.workerName || shouldMergeNotes || shouldMergePO) {
        const enriched: TreasuryCommitment = {
          ...duplicate,
          workerName: nextWorkerName,
          linkedPurchaseOrderId: duplicate.linkedPurchaseOrderId || data.linkedPurchaseOrderId || undefined,
          notes: shouldMergeNotes
            ? existingNotes
              ? `${existingNotes} | ${incomingNotes}`
              : incomingNotes
            : duplicate.notes,
          updatedAt: now,
        };
        pendingSyncTreasuryCommitmentIdsRef.current.add(enriched.id);
        const updatedList = treasuryCommitmentsRef.current.map((c) =>
          c.id === enriched.id ? enriched : c
        );
        treasuryCommitmentsRef.current = updatedList;
        setTreasuryCommitments(updatedList);
        try {
          safeSetStorageItem(STORAGE_KEYS.TREASURY_COMMITMENTS, JSON.stringify(updatedList));
        } catch {}
        syncTreasuryCommitmentToFirestore(enriched)
          .then(() => pendingSyncTreasuryCommitmentIdsRef.current.delete(enriched.id))
          .catch(() => {});
        return enriched;
      }
      return duplicate;
    }

    const recurrenceGroupId = isRecurring
      ? sanitizeRecurrenceGroupId(`rec${Date.now()}${Math.random().toString(36).slice(2, 6)}`)
      : undefined;
    const recurrenceDayOfWeek =
      recurrenceFrequency === 'SEMANAL'
        ? data.recurrenceDayOfWeek ?? getDayOfWeekYMD(dueDate)
        : undefined;
    const recurrenceActive = isRecurring ? data.recurrenceActive !== false : false;

    const newCommitment: TreasuryCommitment = {
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: data.title.trim(),
      workerName: data.workerName?.trim() || undefined,
      category: data.category,
      dueDate,
      amountUSD,
      originalAmountUSD: amountUSD,
      advancesTotalUSD: 0,
      bcvRate: appliedRate,
      amountBs,
      paymentCurrency,
      exchangeRateType,
      appliedExchangeRate: paymentCurrency === 'BS' ? appliedRate : undefined,
      reservedUSD,
      isPaid: false,
      linkedPurchaseOrderId: data.linkedPurchaseOrderId || undefined,
      isRecurringMonthly: recurrenceFrequency === 'MENSUAL' || Boolean(data.isRecurringMonthly),
      recurrenceFrequency,
      recurrenceMode,
      recurrenceGroupId,
      recurrenceDayOfWeek,
      recurrenceActive: isRecurring ? recurrenceActive : undefined,
      isAutoPosCharge: data.isAutoPosCharge || undefined,
      autoDeductOnOpen: data.autoDeductOnOpen || undefined,
      autoDeductAccountId: data.autoDeductAccountId || undefined,
      autoDeductAccountName: data.autoDeductAccountName || undefined,
      autoDeductMode: data.autoDeductMode || undefined,
      isFixedBsAmount: isFixedBs || undefined,
      fixedAmountBs,
      notes: data.notes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    pendingSyncTreasuryCommitmentIdsRef.current.add(newCommitment.id);
    const nextList = [...treasuryCommitmentsRef.current, newCommitment].sort((a, b) =>
      (a.dueDate || '').localeCompare(b.dueDate || '')
    );
    treasuryCommitmentsRef.current = nextList;
    setTreasuryCommitments(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_COMMITMENTS, JSON.stringify(nextList));
    } catch {}
    syncTreasuryCommitmentToFirestore(newCommitment)
      .then(() => pendingSyncTreasuryCommitmentIdsRef.current.delete(newCommitment.id))
      .catch(() => {});

    // Immediately generate remaining weeks of current month (or catch-up dates) if recurring
    if (isRecurring && recurrenceActive && recurrenceGroupId) {
      syncRecurringCommitments({ targetGroupId: recurrenceGroupId });
    }

    return newCommitment;
  };

  const updateTreasuryCommitment: AppContextType['updateTreasuryCommitment'] = (
    id,
    updates,
    options
  ) => {
    const existing = treasuryCommitmentsRef.current.find((c) => c.id === id);
    if (!existing) return null;

    const nextPaymentCurrency: TreasuryCommitmentPaymentCurrency =
      updates.paymentCurrency !== undefined
        ? updates.paymentCurrency
        : existing.paymentCurrency || 'EFECTIVO_USD';
    const nextRateType: TreasuryCommitmentRateType | undefined =
      nextPaymentCurrency === 'BS'
        ? updates.exchangeRateType || existing.exchangeRateType || 'BCV'
        : undefined;
    const nextAppliedRate =
      nextPaymentCurrency === 'BS'
        ? updates.appliedExchangeRate !== undefined && Number(updates.appliedExchangeRate) > 0
          ? Number(updates.appliedExchangeRate)
          : updates.bcvRate !== undefined && Number(updates.bcvRate) > 0
            ? Number(updates.bcvRate)
            : existing.appliedExchangeRate || existing.bcvRate || settingsRef.current.bcvRate || 1
        : updates.bcvRate !== undefined && Number(updates.bcvRate) > 0
          ? Number(updates.bcvRate)
          : existing.bcvRate || settingsRef.current.bcvRate || 1;
    const nextAmountUSD =
      updates.amountUSD !== undefined
        ? Math.round(Math.max(0, Number(updates.amountUSD) || 0) * 100) / 100
        : existing.amountUSD;
    const nextAmountBs =
      updates.amountBs !== undefined
        ? Math.round(Math.max(0, Number(updates.amountBs) || 0) * 100) / 100
        : Math.round(nextAmountUSD * nextAppliedRate * 100) / 100;
    const currentAdvances = Math.max(0, Number(updates.advancesTotalUSD ?? existing.advancesTotalUSD) || 0);
    const nextOriginalAmountUSD =
      updates.originalAmountUSD !== undefined
        ? Math.round(Math.max(0, Number(updates.originalAmountUSD) || 0) * 100) / 100
        : updates.amountUSD !== undefined
          ? Math.round((nextAmountUSD + currentAdvances) * 100) / 100
          : existing.originalAmountUSD;
    const nextWorkerName =
      updates.workerName !== undefined
        ? updates.workerName?.trim() || undefined
        : existing.workerName;
    const nextDueDate = updates.dueDate !== undefined ? updates.dueDate : existing.dueDate;

    const nextRecurrenceFreq: TreasuryCommitmentRecurrence =
      updates.recurrenceFrequency !== undefined
        ? updates.recurrenceFrequency
        : getEffectiveRecurrenceFrequency(existing);
    const isNowRecurring = nextRecurrenceFreq !== 'UNICO';
    const nextRecurrenceGroupId = isNowRecurring
      ? sanitizeRecurrenceGroupId(
          updates.recurrenceGroupId ||
            existing.recurrenceGroupId ||
            `rec${Date.now()}${Math.random().toString(36).slice(2, 6)}`
        )
      : undefined;
    const nextRecurrenceMode: TreasuryCommitmentRecurrenceMode | undefined = isNowRecurring
      ? updates.recurrenceMode || existing.recurrenceMode || 'PROGRESIVO'
      : undefined;
    const nextRecurrenceDayOfWeek =
      nextRecurrenceFreq === 'SEMANAL'
        ? updates.recurrenceDayOfWeek ?? getDayOfWeekYMD(nextDueDate)
        : undefined;
    const nextRecurrenceActive = isNowRecurring
      ? updates.recurrenceActive !== undefined
        ? updates.recurrenceActive
        : existing.recurrenceActive !== false
      : false;

    const updatedCommitment: TreasuryCommitment = {
      ...existing,
      ...updates,
      dueDate: nextDueDate,
      workerName: nextWorkerName,
      paymentCurrency: nextPaymentCurrency,
      exchangeRateType: nextRateType,
      appliedExchangeRate: nextPaymentCurrency === 'BS' ? nextAppliedRate : undefined,
      amountUSD: nextAmountUSD,
      originalAmountUSD: nextOriginalAmountUSD,
      bcvRate: nextAppliedRate,
      amountBs: nextAmountBs,
      isRecurringMonthly: nextRecurrenceFreq === 'MENSUAL',
      recurrenceFrequency: nextRecurrenceFreq,
      recurrenceMode: nextRecurrenceMode,
      recurrenceGroupId: nextRecurrenceGroupId,
      recurrenceDayOfWeek: nextRecurrenceDayOfWeek,
      recurrenceActive: isNowRecurring ? nextRecurrenceActive : undefined,
      updatedAt: new Date().toISOString(),
    };

    const stoppedExistingSeries =
      Boolean(existing.recurrenceGroupId) &&
      (!isNowRecurring || nextRecurrenceActive === false);
    const shouldPropagateSeries =
      Boolean(options?.propagateToFuturePending) &&
      !stoppedExistingSeries &&
      Boolean(existing.recurrenceGroupId);

    pendingSyncTreasuryCommitmentIdsRef.current.add(id);
    const siblingsToSync: TreasuryCommitment[] = [];
    const nextList = treasuryCommitmentsRef.current
      .map((c) => {
        if (c.id === id) return updatedCommitment;
        if (
          stoppedExistingSeries &&
          existing.recurrenceGroupId &&
          c.recurrenceGroupId === existing.recurrenceGroupId &&
          c.recurrenceActive !== false
        ) {
          const pausedSibling: TreasuryCommitment = {
            ...c,
            recurrenceActive: false,
            updatedAt: new Date().toISOString(),
          };
          pendingSyncTreasuryCommitmentIdsRef.current.add(pausedSibling.id);
          siblingsToSync.push(pausedSibling);
          return pausedSibling;
        }
        if (
          shouldPropagateSeries &&
          existing.recurrenceGroupId &&
          c.recurrenceGroupId === existing.recurrenceGroupId &&
          !c.isPaid
        ) {
          const sibAdvances = Math.max(0, Number(c.advancesTotalUSD) || 0);
          const sibBaseUSD =
            updates.amountUSD !== undefined
              ? nextOriginalAmountUSD ?? nextAmountUSD
              : Number(c.originalAmountUSD ?? c.amountUSD) || 0;
          const sibRemainingUSD =
            updates.amountUSD !== undefined
              ? Math.round(Math.max(0, sibBaseUSD - sibAdvances) * 100) / 100
              : c.amountUSD;
          const sibAmountBs = Math.round(sibRemainingUSD * nextAppliedRate * 100) / 100;
          const updatedSibling: TreasuryCommitment = {
            ...c,
            title: updates.title !== undefined ? updatedCommitment.title : c.title,
            workerName: updates.workerName !== undefined ? nextWorkerName : c.workerName,
            category: updates.category !== undefined ? updatedCommitment.category : c.category,
            paymentCurrency: nextPaymentCurrency,
            exchangeRateType: nextRateType,
            appliedExchangeRate: nextPaymentCurrency === 'BS' ? nextAppliedRate : undefined,
            bcvRate: nextAppliedRate,
            amountUSD: sibRemainingUSD,
            originalAmountUSD: sibBaseUSD,
            amountBs: sibAmountBs,
            isRecurringMonthly: nextRecurrenceFreq === 'MENSUAL',
            recurrenceFrequency: nextRecurrenceFreq,
            recurrenceMode: nextRecurrenceMode,
            recurrenceGroupId: nextRecurrenceGroupId,
            recurrenceDayOfWeek: nextRecurrenceDayOfWeek,
            recurrenceActive: isNowRecurring ? nextRecurrenceActive : undefined,
            isAutoPosCharge:
              updates.isAutoPosCharge !== undefined ? updatedCommitment.isAutoPosCharge : c.isAutoPosCharge,
            autoDeductOnOpen:
              updates.autoDeductOnOpen !== undefined ? updatedCommitment.autoDeductOnOpen : c.autoDeductOnOpen,
            autoDeductAccountId:
              updates.autoDeductAccountId !== undefined ? updatedCommitment.autoDeductAccountId : c.autoDeductAccountId,
            autoDeductAccountName:
              updates.autoDeductAccountName !== undefined ? updatedCommitment.autoDeductAccountName : c.autoDeductAccountName,
            autoDeductMode:
              updates.autoDeductMode !== undefined ? updatedCommitment.autoDeductMode : c.autoDeductMode,
            isFixedBsAmount:
              updates.isFixedBsAmount !== undefined ? updatedCommitment.isFixedBsAmount : c.isFixedBsAmount,
            fixedAmountBs:
              updates.fixedAmountBs !== undefined ? updatedCommitment.fixedAmountBs : c.fixedAmountBs,
            notes: updates.notes !== undefined ? updatedCommitment.notes : c.notes,
            updatedAt: new Date().toISOString(),
          };
          pendingSyncTreasuryCommitmentIdsRef.current.add(updatedSibling.id);
          siblingsToSync.push(updatedSibling);
          return updatedSibling;
        }
        return c;
      })
      .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
    treasuryCommitmentsRef.current = nextList;
    setTreasuryCommitments(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_COMMITMENTS, JSON.stringify(nextList));
    } catch {}
    syncTreasuryCommitmentToFirestore(updatedCommitment)
      .then(() => pendingSyncTreasuryCommitmentIdsRef.current.delete(id))
      .catch(() => {});
    siblingsToSync.forEach((sib) => {
      syncTreasuryCommitmentToFirestore(sib)
        .then(() => pendingSyncTreasuryCommitmentIdsRef.current.delete(sib.id))
        .catch(() => {});
    });

    if (
      isNowRecurring &&
      nextRecurrenceActive &&
      nextRecurrenceGroupId &&
      (updates.recurrenceFrequency !== undefined ||
        updates.recurrenceMode !== undefined ||
        updates.recurrenceActive === true ||
        updates.dueDate !== undefined)
    ) {
      syncRecurringCommitments({ targetGroupId: nextRecurrenceGroupId });
    }

    return updatedCommitment;
  };

  const deleteTreasuryCommitment = (id: string) => {
    recordDeleted('treasuryCommitments', [id]);
    removeTreasuryCommitmentFromFirestore(id).catch(() => {});
    const nextList = treasuryCommitmentsRef.current.filter((c) => c.id !== id);
    treasuryCommitmentsRef.current = nextList;
    setTreasuryCommitments(nextList);
  };

  // Auto-deduplicate unpaid commitments (e.g. "SUELDO" Peter Isdael & "SEMANA PETER") once synced
  const duplicateCommitmentLoserIdsKey = useMemo(() => {
    if (!isStaff || treasuryCommitments.length < 2) return '';
    const linkedIds = new Set(
      expenses.map((e) => e.linkedCommitmentId).filter((id): id is string => Boolean(id))
    );
    const res = deduplicateTreasuryCommitments(treasuryCommitments, linkedIds);
    return res.loserIds.slice().sort().join(',');
  }, [isStaff, treasuryCommitments, expenses]);

  useEffect(() => {
    if (!duplicateCommitmentLoserIdsKey || !isStaff) return;
    if (!firestoreSyncedFlags.current.treasuryCommitments) return;

    const linkedIds = new Set(
      expensesRef.current
        .map((e) => e.linkedCommitmentId)
        .filter((id): id is string => Boolean(id))
    );
    const result = deduplicateTreasuryCommitments(treasuryCommitmentsRef.current, linkedIds);
    if (result.loserIds.length === 0) return;

    recordDeleted('treasuryCommitments', result.loserIds);
    treasuryCommitmentsRef.current = result.cleanedList;
    setTreasuryCommitments(result.cleanedList);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_COMMITMENTS, JSON.stringify(result.cleanedList));
    } catch {}

    result.loserIds.forEach((loserId) => {
      pendingSyncTreasuryCommitmentIdsRef.current.delete(loserId);
      removeTreasuryCommitmentFromFirestore(loserId).catch(() => {});
    });

    result.mergedWinners.forEach((winner) => {
      pendingSyncTreasuryCommitmentIdsRef.current.add(winner.id);
      syncTreasuryCommitmentToFirestore(winner)
        .then(() => pendingSyncTreasuryCommitmentIdsRef.current.delete(winner.id))
        .catch(() => {});
    });

    if (result.deactivatedSiblingIds.length > 0) {
      const deactivatedSet = new Set(result.deactivatedSiblingIds);
      result.cleanedList
        .filter((cm) => deactivatedSet.has(cm.id))
        .forEach((sib) => {
          pendingSyncTreasuryCommitmentIdsRef.current.add(sib.id);
          syncTreasuryCommitmentToFirestore(sib)
            .then(() => pendingSyncTreasuryCommitmentIdsRef.current.delete(sib.id))
            .catch(() => {});
        });
    }

    const relinkEntries = Object.keys(result.relinkMap);
    if (relinkEntries.length > 0) {
      const expensesToSync: BusinessExpense[] = [];
      const nextExpenses = expensesRef.current.map((exp) => {
        if (!exp.linkedCommitmentId) return exp;
        const nextCmtId = result.relinkMap[exp.linkedCommitmentId];
        if (!nextCmtId || nextCmtId === exp.linkedCommitmentId) return exp;
        const updatedExp: BusinessExpense = {
          ...exp,
          linkedCommitmentId: nextCmtId,
          updatedAt: new Date().toISOString(),
        };
        expensesToSync.push(updatedExp);
        return updatedExp;
      });
      if (expensesToSync.length > 0) {
        expensesRef.current = nextExpenses;
        setExpenses(nextExpenses);
        try {
          safeSetStorageItem(STORAGE_KEYS.EXPENSES, JSON.stringify(nextExpenses));
        } catch {}
        expensesToSync.forEach((exp) => {
          syncExpenseToFirestore(exp).catch(() => {});
        });
      }
    }
  }, [duplicateCommitmentLoserIdsKey, isStaff]);

  // Auto-schedule recurring weekly/biweekly/monthly commitments on mount, data sync, and daily check
  useEffect(() => {
    const timer = window.setTimeout(() => {
      syncRecurringCommitments();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [treasuryCommitments]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      syncRecurringCommitments();
    }, 1000 * 60 * 15);
    return () => window.clearInterval(interval);
  }, []);

  // Auto-POS Runner: automatically deducts active daily/monthly Banesco POS charges without duplicating
  const autoPosRunKeyRef = useRef<string>('');
  useEffect(() => {
    if (!isStaff) return;
    if (
      !firestoreSyncedFlags.current.treasuryCommitments ||
      !firestoreSyncedFlags.current.treasuryAccounts ||
      !firestoreSyncedFlags.current.treasuryMovements
    ) {
      return;
    }

    const today = getLocalTodayYMD();
    const candidates = treasuryCommitments.filter(
      (cm) =>
        !cm.isPaid &&
        cm.recurrenceActive !== false &&
        Boolean(cm.autoDeductOnOpen) &&
        cm.autoDeductMode !== 'PENDIENTE_CONCILIAR' &&
        (cm.dueDate || '').slice(0, 10) <= today
    );
    if (candidates.length === 0) return;

    const sig = `${today}|${candidates.map((c) => `${c.id}:${c.dueDate}:${c.autoDeductAccountId || ''}:${c.amountUSD}:${c.fixedAmountBs || ''}`).sort().join(',')}`;
    if (autoPosRunKeyRef.current === sig) return;

    const timer = window.setTimeout(() => {
      autoPosRunKeyRef.current = sig;
      const currentBcv = settingsRef.current.bcvRate || 1;
      const nowToday = getLocalTodayYMD();

      candidates.forEach((cand) => {
        const liveCm = treasuryCommitmentsRef.current.find((c) => c.id === cand.id);
        if (!liveCm || liveCm.isPaid || liveCm.recurrenceActive === false) return;
        if (!liveCm.autoDeductOnOpen || liveCm.autoDeductMode === 'PENDIENTE_CONCILIAR') return;

        const freq = getEffectiveRecurrenceFrequency(liveCm);
        const chargeDate =
          freq === 'DIARIO'
            ? nowToday
            : (liveCm.dueDate || '').slice(0, 10) <= nowToday
              ? nowToday
              : liveCm.dueDate;

        // Strict duplicate guard: never charge twice in the same day (daily) or month (monthly)
        if (
          hasAutoPosMovementForPeriod(
            treasuryMovementsRef.current,
            treasuryCommitmentsRef.current,
            liveCm,
            chargeDate
          )
        ) {
          if (freq === 'DIARIO' && (liveCm.dueDate || '').slice(0, 10) <= nowToday) {
            const tomorrow = addDaysYMD(nowToday, 1);
            updateTreasuryCommitment(liveCm.id, { dueDate: tomorrow });
          }
          return;
        }

        const targetAcc =
          treasuryAccountsRef.current.find(
            (a) => a.id === liveCm.autoDeductAccountId && !a.isPersonalAccount
          ) || getDefaultBanescoPosAccount(treasuryAccountsRef.current);
        if (!targetAcc) return;

        const { amountUSD, amountBs, appliedRate } = computeAutoPosChargeAmounts(liveCm, currentBcv);
        if (amountBs <= 0 && amountUSD <= 0) return;

        markCommitmentPaidFromAccount(liveCm.id, targetAcc.id, {
          paymentDate: chargeDate,
          syncToExpense: true,
          appliedExchangeRate: appliedRate,
          exchangeRateType: liveCm.exchangeRateType || 'BCV',
          movementOrigin: AUTO_POS_ORIGIN,
          reconciliationStatus: 'PENDIENTE_CONCILIAR',
          overrideAmountBs: amountBs,
          overrideAmountUSD: amountUSD,
          notes: `Auto-POS · Descuento automático (${liveCm.isFixedBsAmount ? 'Monto fijo Bs.' : `Tasa BCV ${appliedRate.toFixed(2)}`}) · Pendiente de conciliar`,
        });
      });
    }, 900);

    return () => window.clearTimeout(timer);
  }, [isStaff, treasuryCommitments, treasuryAccounts, treasuryMovements, settings.bcvRate]);

  const mapAccountToExpensePayment = (
    account: TreasuryAccount
  ): { currencyType: ExpensePaymentCurrency; method: ExpensePaymentMethod } => {
    if (account.currency === 'USDT') {
      return { currencyType: 'USDT', method: 'USDT (Binance Pay)' };
    }
    if (account.currency === 'BS' && account.group === 'EFECTIVO') {
      return { currencyType: 'EFECTIVO_BS', method: 'Efectivo Bs' };
    }
    if (account.currency === 'BS') {
      return { currencyType: 'BS', method: 'Bolívares (Transferencia / Pago Móvil)' };
    }
    return { currencyType: 'EFECTIVO_USD', method: 'Efectivo en Dólares ($)' };
  };

  const nextMovementNumber = (): string => {
    let nextIndex = treasuryMovementsRef.current.length + 1;
    treasuryMovementsRef.current.forEach((mv) => {
      const m = (mv.movementNumber || '').match(/(\d+)$/);
      if (m) {
        const parsed = parseInt(m[1], 10);
        if (!isNaN(parsed) && parsed >= nextIndex) nextIndex = parsed + 1;
      }
    });
    const year = new Date().getFullYear();
    return `MOV-${year}-${String(nextIndex).padStart(4, '0')}`;
  };

  const applyAccountDelta = (
    account: TreasuryAccount,
    deltaUSD: number,
    rate: number,
    explicitNativeDelta?: number,
    deferFirestoreSync?: boolean
  ): TreasuryAccount => {
    const safeRate = rate > 0 ? rate : settingsRef.current.bcvRate || 1;
    const nativeDelta =
      explicitNativeDelta !== undefined
        ? explicitNativeDelta
        : account.currency === 'BS'
          ? Math.round(deltaUSD * safeRate * 100) / 100
          : Math.round(deltaUSD * 100) / 100;

    const nextNative = Math.round(((Number(account.nativeBalance) || 0) + nativeDelta) * 100) / 100;
    const nextBalanceUSD = computeAccountBalanceUSD(account.currency, nextNative, safeRate);
    const updatedAcc: TreasuryAccount = {
      ...account,
      nativeBalance: nextNative,
      balanceUSD: nextBalanceUSD,
      updatedAt: new Date().toISOString(),
    };

    pendingSyncTreasuryAccountIdsRef.current.add(updatedAcc.id);
    const nextAccounts = treasuryAccountsRef.current.map((a) =>
      a.id === updatedAcc.id ? updatedAcc : a
    );
    treasuryAccountsRef.current = nextAccounts;
    setTreasuryAccounts(nextAccounts);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_ACCOUNTS, JSON.stringify(nextAccounts));
    } catch {}
    if (!deferFirestoreSync) {
      syncTreasuryAccountToFirestore(updatedAcc)
        .then(() => pendingSyncTreasuryAccountIdsRef.current.delete(updatedAcc.id))
        .catch(() => {});
    }

    return updatedAcc;
  };

  const markCommitmentPaidFromAccount: AppContextType['markCommitmentPaidFromAccount'] = (
    commitmentId,
    accountId,
    options
  ) => {
    const commitment = treasuryCommitmentsRef.current.find((c) => c.id === commitmentId);
    const account = treasuryAccountsRef.current.find((a) => a.id === accountId);
    if (!commitment || !account) return null;

    const isBsCommitment = commitment.paymentCurrency === 'BS';
    const rateType = options?.exchangeRateType || commitment.exchangeRateType || 'BCV';
    const rate =
      options?.appliedExchangeRate && Number(options.appliedExchangeRate) > 0
        ? Number(options.appliedExchangeRate)
        : isBsCommitment && rateType !== 'BCV' && commitment.appliedExchangeRate && commitment.appliedExchangeRate > 0
          ? Number(commitment.appliedExchangeRate)
          : settingsRef.current.bcvRate || commitment.bcvRate || 1;
    const now = new Date().toISOString();
    const payDate = options?.paymentDate || now.split('T')[0];
    const amountUSD =
      options?.overrideAmountUSD !== undefined && Number(options.overrideAmountUSD) > 0
        ? Math.round(Number(options.overrideAmountUSD) * 100) / 100
        : Math.round((Number(commitment.amountUSD) || 0) * 100) / 100;
    const amountBs =
      options?.overrideAmountBs !== undefined && Number(options.overrideAmountBs) > 0
        ? Math.round(Number(options.overrideAmountBs) * 100) / 100
        : Math.round(amountUSD * rate * 100) / 100;

    const rateLabelNote = isBsCommitment
      ? `Pago en Bs (${rateType === 'EURO' ? 'Tasa Euro' : rateType === 'USDT' ? 'Tasa USDT' : 'Tasa BCV'}: Bs. ${rate.toFixed(2)})`
      : 'Pago en Efectivo Dólares ($)';

    // 1. Deduct from selected account using exact native amount (respects Euro/USDT/BCV rate when paying from Bs account)
    const explicitNativeDelta = account.currency === 'BS' ? -amountBs : -amountUSD;
    const updatedAccount = applyAccountDelta(account, -amountUSD, rate, explicitNativeDelta);

    // 2. Sync linked Purchase Order if applicable (create movementId upfront to avoid double Treasury deduction)
    const movementId = `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let linkedPoPaymentId: string | undefined;
    if (commitment.linkedPurchaseOrderId) {
      const linkedPo = purchaseOrdersRef.current.find(
        (po) => po.id === commitment.linkedPurchaseOrderId
      );
      if (linkedPo) {
        const remainingPo = Math.max(0, linkedPo.totalUSD - (linkedPo.paidAmountUSD || 0));
        if (remainingPo > 0.01) {
          const poCurrency: PurchasePaymentCurrency =
            account.currency === 'USDT'
              ? 'USDT'
              : account.currency === 'BS'
                ? 'BS'
                : 'DIVISAS';
          const poPayRes = recordPurchaseOrderPayment(linkedPo.id, {
            date: `${payDate}T12:00:00.000Z`,
            amountUSD: Math.min(amountUSD, remainingPo),
            amountBs,
            bcvRate: rate,
            currencyCategory: poCurrency,
            paymentMethod: account.name,
            reference: options?.reference,
            notes: `Pagado desde Tesorería (${account.name}) · ${rateLabelNote}`,
            treasuryAccountId: account.id,
            treasuryAccountName: account.name,
            treasuryMovementId: movementId,
            skipTreasuryDeduction: true,
          });
          linkedPoPaymentId = poPayRes?.paymentRecord.id;
        }
      }
    }

    // 3. Optionally mirror into Gastos del Negocio (except Proveedores already tracked in purchaseOrders)
    let createdExpense: BusinessExpense | undefined;
    if (options?.syncToExpense !== false && commitment.category !== 'PROVEEDORES') {
      const mapped = mapAccountToExpensePayment(account);
      const expenseCategory =
        commitment.category === 'NOMINA_SUELDOS'
          ? 'Sueldos y Nómina'
          : commitment.category === 'GASTOS_FIJOS'
            ? 'Servicios Públicos (Luz, Agua, Internet)'
            : commitment.category;
      createdExpense = addExpense({
        date: payDate,
        category: expenseCategory,
        description: commitment.title,
        amountUSD,
        amountBs,
        bcvRate: rate,
        paymentCurrencyType: mapped.currencyType,
        paymentMethod: mapped.method,
        reference: options?.reference,
        notes: options?.notes || `${rateLabelNote} desde ${account.name}`,
        treasuryAccountId: account.id,
        treasuryAccountName: account.name,
        treasuryMovementId: movementId,
        skipTreasuryDeduction: true,
      });
    }

    // 4. Create Treasury Movement
    const categoryLabel =
      commitment.category === 'NOMINA_SUELDOS'
        ? 'Nómina/Sueldos'
        : commitment.category === 'PROVEEDORES'
          ? 'Proveedores'
          : commitment.category === 'GASTOS_FIJOS'
            ? 'Gastos Fijos'
            : commitment.category;

    const newMovement: TreasuryMovement = {
      id: movementId,
      movementNumber: nextMovementNumber(),
      date: payDate,
      type: 'PAGO_PLANIFICADO',
      accountId: account.id,
      accountName: account.name,
      accountGroup: account.group,
      category: categoryLabel,
      description: commitment.title,
      amountUSD,
      bcvRate: rate,
      amountBs,
      reference: options?.reference?.trim() || undefined,
      commitmentId: commitment.id,
      expenseId: createdExpense?.id,
      purchaseOrderId: commitment.linkedPurchaseOrderId,
      purchasePaymentId: linkedPoPaymentId,
      movementOrigin: options?.movementOrigin,
      reconciliationStatus: options?.reconciliationStatus,
      reconciledAt: options?.reconciledAt,
      reconciledOriginalBs: options?.movementOrigin === AUTO_POS_ORIGIN ? amountBs : undefined,
      notes: options?.notes?.trim() || rateLabelNote,
      createdAt: now,
      updatedAt: now,
    };

    pendingSyncTreasuryMovementIdsRef.current.add(newMovement.id);
    const nextMovements = [newMovement, ...treasuryMovementsRef.current].sort(
      (a, b) =>
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}
    syncTreasuryMovementToFirestore(newMovement)
      .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(newMovement.id))
      .catch(() => {});

    // 5. Update Commitment status -> Pagado
    const updatedCommitment = updateTreasuryCommitment(commitment.id, {
      isPaid: true,
      paidAt: now,
      paidAccountId: account.id,
      paidAccountName: account.name,
      reservedUSD: amountUSD,
      bcvRate: rate,
      amountBs,
      ...(isBsCommitment ? { exchangeRateType: rateType, appliedExchangeRate: rate } : {}),
    });

    // 6. If recurring (semanal / quincenal / mensual), automatically schedule the next payment date
    let generatedNextCommitments: TreasuryCommitment[] = [];
    const targetCm = updatedCommitment || commitment;
    if (
      !options?.skipNextRecurrence &&
      getEffectiveRecurrenceFrequency(targetCm) !== 'UNICO' &&
      targetCm.recurrenceActive !== false
    ) {
      generatedNextCommitments = syncRecurringCommitments({
        targetGroupId: targetCm.recurrenceGroupId || targetCm.id,
      });
    }

    return {
      commitment: updatedCommitment || { ...commitment, isPaid: true },
      movement: newMovement,
      account: updatedAccount,
      generatedNextCommitments,
    };
  };

  const recordTreasuryMovement: AppContextType['recordTreasuryMovement'] = (data) => {
    const account = treasuryAccountsRef.current.find((a) => a.id === data.accountId);
    if (!account) return null;

    const rate =
      Number(data.bcvRate) > 0 ? Number(data.bcvRate) : settingsRef.current.bcvRate || 1;
    const rawInput = Math.max(0, Number(data.amountInput) || 0);
    if (rawInput <= 0) return null;

    const effectiveCurrency = data.inputCurrency || account.currency;
    const amountUSD =
      effectiveCurrency === 'BS'
        ? Math.round((rawInput / rate) * 100) / 100
        : Math.round(rawInput * 100) / 100;
    const amountBs =
      effectiveCurrency === 'BS'
        ? Math.round(rawInput * 100) / 100
        : Math.round(amountUSD * rate * 100) / 100;

    const sign = data.type === 'INGRESO' ? 1 : -1;
    const explicitNativeDelta =
      account.currency === 'BS' && effectiveCurrency === 'BS'
        ? sign * Math.round(rawInput * 100) / 100
        : account.currency !== 'BS' && effectiveCurrency !== 'BS'
          ? sign * Math.round(rawInput * 100) / 100
          : undefined;

    let updatedAccount = applyAccountDelta(account, sign * amountUSD, rate, explicitNativeDelta);

    const now = new Date().toISOString();
    const movDate = data.date || now.split('T')[0];

    const movementId = `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const mainMovementNumber = nextMovementNumber();

    // Optional automatic bank commission deduction for Pago Móvil expenses
    const isPagoMovilExpense =
      data.type === 'GASTO' &&
      data.bsPaymentChannel === 'PAGO_MOVIL' &&
      data.deductBankCommission !== false;
    const rawCommBs =
      isPagoMovilExpense && Number(data.bankCommissionBs) > 0
        ? Math.round(Number(data.bankCommissionBs) * 100) / 100
        : isPagoMovilExpense && Number(data.bankCommissionUSD) > 0
        ? Math.round(Number(data.bankCommissionUSD) * rate * 100) / 100
        : 0;
    const rawCommUSD =
      isPagoMovilExpense && Number(data.bankCommissionUSD) > 0
        ? Math.round(Number(data.bankCommissionUSD) * 100) / 100
        : rawCommBs > 0
        ? Math.round((rawCommBs / rate) * 100) / 100
        : 0;
    const cleanCommPct =
      isPagoMovilExpense && Number(data.bankCommissionPercent) > 0
        ? Math.round(Number(data.bankCommissionPercent) * 1000) / 1000
        : undefined;
    const commissionMovementId =
      rawCommBs > 0 || rawCommUSD > 0
        ? `mov-comm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        : undefined;

    if (commissionMovementId) {
      const commNativeDelta =
        updatedAccount.currency === 'BS' ? -rawCommBs : -rawCommUSD;
      updatedAccount = applyAccountDelta(updatedAccount, -rawCommUSD, rate, commNativeDelta);
    }

    let updatedCommitment: TreasuryCommitment | undefined;
    let salaryAdvanceCommitmentId: string | undefined;
    let salaryAdvanceCommitmentTitle: string | undefined;
    let salaryAdvanceAppliedUSD: number | undefined;

    if (
      data.type === 'GASTO' &&
      data.isSalaryAdvance &&
      data.linkedCommitmentId &&
      amountUSD > 0
    ) {
      const advResult = adjustCommitmentForSalaryAdvance(data.linkedCommitmentId, amountUSD);
      if (advResult) {
        updatedCommitment = advResult.commitment;
        salaryAdvanceCommitmentId = advResult.commitment.id;
        salaryAdvanceCommitmentTitle = formatCommitmentDisplayLabel(advResult.commitment);
        salaryAdvanceAppliedUSD = advResult.appliedUSD;
      }
    }

    let createdExpense: BusinessExpense | undefined;
    if (data.type !== 'INGRESO' && data.syncToExpense) {
      const mapped = mapAccountToExpensePayment(account);
      createdExpense = addExpense({
        date: movDate,
        category: data.category.trim() || 'Otros Gastos',
        description: data.description.trim(),
        beneficiary: data.beneficiary?.trim() || undefined,
        amountUSD,
        amountBs,
        bcvRate: rate,
        paymentCurrencyType: data.paymentCurrencyType || mapped.currencyType,
        paymentMethod: data.paymentMethod || mapped.method,
        bsPaymentChannel: data.bsPaymentChannel,
        cardBank: data.cardBank,
        bankCommissionPercent: cleanCommPct,
        bankCommissionUSD: rawCommUSD > 0 ? rawCommUSD : undefined,
        bankCommissionBs: rawCommBs > 0 ? rawCommBs : undefined,
        bankCommissionMovementId: commissionMovementId,
        deductBankCommission: false,
        reference: data.reference,
        notes: data.notes,
        treasuryAccountId: account.id,
        treasuryAccountName: account.name,
        treasuryMovementId: movementId,
        skipTreasuryDeduction: true,
        isSalaryAdvance: Boolean(salaryAdvanceCommitmentId),
        linkedCommitmentId: salaryAdvanceCommitmentId,
        linkedCommitmentTitle: salaryAdvanceCommitmentTitle,
        salaryAdvanceAppliedUSD,
        skipCommitmentDeduction: true,
      });
    }

    const paymentChannelNote =
      data.bsPaymentChannel === 'PAGO_MOVIL'
        ? 'Pago Móvil'
        : data.bsPaymentChannel === 'TRANSFERENCIA'
        ? 'Transferencia'
        : data.paymentMethod && data.type === 'GASTO'
        ? data.paymentMethod
        : undefined;
    const advanceNote = salaryAdvanceCommitmentTitle
      ? `Vale descontado de: ${salaryAdvanceCommitmentTitle}`
      : undefined;
    const combinedNotes =
      [data.notes?.trim(), paymentChannelNote, advanceNote].filter(Boolean).join(' · ') ||
      undefined;

    const newMovement: TreasuryMovement = {
      id: movementId,
      movementNumber: mainMovementNumber,
      date: movDate,
      type: data.type,
      accountId: account.id,
      accountName: account.name,
      accountGroup: account.group,
      category: data.category.trim() || (data.type === 'INGRESO' ? 'Ingreso Operativo' : 'Gasto Operativo'),
      description: data.description.trim(),
      amountUSD,
      bcvRate: rate,
      amountBs,
      reference: data.reference?.trim() || undefined,
      expenseId: createdExpense?.id,
      salaryAdvanceCommitmentId,
      salaryAdvanceAppliedUSD,
      notes: combinedNotes,
      createdAt: now,
      updatedAt: now,
    };

    const createdMovements: TreasuryMovement[] = [newMovement];
    let commissionMovement: TreasuryMovement | undefined;
    if (commissionMovementId) {
      const pctLabel = cleanCommPct ? `${cleanCommPct}% · ` : '';
      commissionMovement = {
        id: commissionMovementId,
        movementNumber: nextMovementNumber(),
        date: movDate,
        type: 'GASTO',
        accountId: updatedAccount.id,
        accountName: updatedAccount.name,
        accountGroup: updatedAccount.group,
        category: 'Comisión Bancaria',
        description: `Comisión bancaria Pago Móvil por gasto: ${data.description.trim()} (${pctLabel}Bs. ${rawCommBs.toFixed(2)})`,
        amountUSD: rawCommUSD,
        bcvRate: rate,
        amountBs: rawCommBs,
        reference: data.reference?.trim() || undefined,
        expenseId: createdExpense?.id,
        linkedMovementId: movementId,
        notes: `Comisión asociada a ${mainMovementNumber}`,
        createdAt: now,
        updatedAt: now,
      };
      createdMovements.push(commissionMovement);
    }

    createdMovements.forEach((m) => pendingSyncTreasuryMovementIdsRef.current.add(m.id));
    const nextMovements = [...createdMovements, ...treasuryMovementsRef.current].sort(
      (a, b) =>
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}
    createdMovements.forEach((m) => {
      syncTreasuryMovementToFirestore(m)
        .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(m.id))
        .catch(() => {});
    });

    if (data.type === 'GASTO' && data.creditPersonalAccountId && amountUSD > 0) {
      syncBusinessValeToPersonalAccount({
        personalAccountId: data.creditPersonalAccountId,
        valeExpenseId: createdExpense?.id,
        valeMovementId: newMovement.id,
        date: movDate,
        amountUSD,
        amountBs,
        bcvRate: rate,
        description: newMovement.description,
        sourceAccountId: account.id,
        sourceAccountName: account.name,
        reference: newMovement.reference,
        notes: newMovement.notes,
      });
    }

    return {
      movement: newMovement,
      account: updatedAccount,
      expense: createdExpense,
      commissionMovement,
      updatedCommitment,
    };
  };

  const recordUsdtPurchase: AppContextType['recordUsdtPurchase'] = (data) => {
    const sourceAccount = treasuryAccountsRef.current.find((a) => a.id === data.sourceAccountId);
    const initialTargetAccount = treasuryAccountsRef.current.find(
      (a) => a.id === data.targetAccountId
    );
    if (!sourceAccount || !initialTargetAccount) return null;
    if (sourceAccount.id === initialTargetAccount.id) return null;

    const cleanSpentBs = Math.round(Math.max(0, Number(data.spentBs) || 0) * 100) / 100;
    const cleanPurchasedUsdt =
      Math.round(Math.max(0, Number(data.purchasedUsdt) || 0) * 100) / 100;
    if (cleanSpentBs <= 0 || cleanPurchasedUsdt <= 0) return null;

    const safeBcvRate =
      Number(data.bcvRate) > 0 ? Number(data.bcvRate) : settingsRef.current.bcvRate || 1;
    const effectiveUsdtRate = Math.round((cleanSpentBs / cleanPurchasedUsdt) * 100) / 100;
    const sourceDeductUSD = Math.round((cleanSpentBs / safeBcvRate) * 100) / 100;

    // 1) Deduct exact Bolívares (or USD equivalent if non-Bs source) from the source account
    const sourceExplicitNativeDelta =
      sourceAccount.currency === 'BS' ? -cleanSpentBs : -sourceDeductUSD;
    const updatedSourceAccount = applyAccountDelta(
      sourceAccount,
      -sourceDeductUSD,
      safeBcvRate,
      sourceExplicitNativeDelta
    );

    // 2) Re-read target account from ref after source update so both updates persist cleanly
    const freshTargetAccount =
      treasuryAccountsRef.current.find((a) => a.id === data.targetAccountId) ||
      initialTargetAccount;
    const targetExplicitNativeDelta =
      freshTargetAccount.currency === 'BS' ? cleanSpentBs : cleanPurchasedUsdt;
    const updatedTargetAccount = applyAccountDelta(
      freshTargetAccount,
      cleanPurchasedUsdt,
      safeBcvRate,
      targetExplicitNativeDelta
    );

    // 3) Create two linked TreasuryMovements (GASTO on source account + INGRESO on USDT wallet)
    const now = new Date().toISOString();
    const movDate = data.date || now.split('T')[0];
    const ts = Date.now();
    const expenseMovementId = `mov-${ts}-usdt-out-${Math.random().toString(36).slice(2, 6)}`;
    const incomeMovementId = `mov-${ts}-usdt-in-${Math.random().toString(36).slice(2, 6)}`;

    const expenseMovNum = nextMovementNumber();
    const numMatch = expenseMovNum.match(/^(.+-)(\d+)$/);
    const incomeMovNum = numMatch
      ? `${numMatch[1]}${String(parseInt(numMatch[2], 10) + 1).padStart(4, '0')}`
      : `${expenseMovNum}-B`;

    const formattedRateStr = effectiveUsdtRate.toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const formattedSpentBsStr = cleanSpentBs.toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const formattedUsdtStr = cleanPurchasedUsdt.toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

    const userNote = data.notes?.trim() || '';
    const rateNote = `Tasa efectiva: Bs. ${formattedRateStr}/USDT`;
    const combinedNotes = [userNote, rateNote].filter(Boolean).join(' · ');

    const expenseMovement: TreasuryMovement = {
      id: expenseMovementId,
      movementNumber: expenseMovNum,
      date: movDate,
      type: 'GASTO',
      accountId: updatedSourceAccount.id,
      accountName: updatedSourceAccount.name,
      accountGroup: updatedSourceAccount.group,
      category: 'Compra de USDT / Divisas',
      description: `Compra de ${formattedUsdtStr} USDT → ${updatedTargetAccount.name} (Bs. ${formattedSpentBsStr})`,
      amountUSD: sourceDeductUSD,
      bcvRate: safeBcvRate,
      amountBs: cleanSpentBs,
      reference: data.reference?.trim() || undefined,
      linkedMovementId: incomeMovementId,
      notes: combinedNotes,
      createdAt: now,
      updatedAt: now,
    };

    const incomeMovement: TreasuryMovement = {
      id: incomeMovementId,
      movementNumber: incomeMovNum,
      date: movDate,
      type: 'INGRESO',
      accountId: updatedTargetAccount.id,
      accountName: updatedTargetAccount.name,
      accountGroup: updatedTargetAccount.group,
      category: 'Ingreso de USDT (Compra)',
      description: `Ingreso de ${formattedUsdtStr} USDT (Pagado desde ${updatedSourceAccount.name}: Bs. ${formattedSpentBsStr})`,
      amountUSD: cleanPurchasedUsdt,
      bcvRate: safeBcvRate,
      amountBs: cleanSpentBs,
      reference: data.reference?.trim() || undefined,
      linkedMovementId: expenseMovementId,
      notes: combinedNotes,
      createdAt: now,
      updatedAt: now,
    };

    pendingSyncTreasuryMovementIdsRef.current.add(expenseMovement.id);
    pendingSyncTreasuryMovementIdsRef.current.add(incomeMovement.id);
    const nextMovements = [incomeMovement, expenseMovement, ...treasuryMovementsRef.current].sort(
      (a, b) =>
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}
    syncTreasuryMovementToFirestore(expenseMovement)
      .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(expenseMovement.id))
      .catch(() => {});
    syncTreasuryMovementToFirestore(incomeMovement)
      .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(incomeMovement.id))
      .catch(() => {});

    return {
      expenseMovement,
      incomeMovement,
      sourceAccount: updatedSourceAccount,
      targetAccount: updatedTargetAccount,
      effectiveUsdtRate,
    };
  };

  const recordCashUsdPurchase: AppContextType['recordCashUsdPurchase'] = (data) => {
    const sourceAccount = treasuryAccountsRef.current.find((a) => a.id === data.sourceAccountId);
    const initialTargetAccount = treasuryAccountsRef.current.find(
      (a) => a.id === data.targetAccountId
    );
    if (!sourceAccount || !initialTargetAccount) return null;
    if (sourceAccount.id === initialTargetAccount.id) return null;

    const cleanSpentAmount = Math.round(Math.max(0, Number(data.spentAmount) || 0) * 100) / 100;
    const cleanPurchasedUsd = Math.round(Math.max(0, Number(data.purchasedUsd) || 0) * 100) / 100;
    const cleanCommission =
      Math.round(Math.max(0, Number(data.commissionAmount) || 0) * 100) / 100;
    if (cleanSpentAmount <= 0 || cleanPurchasedUsd <= 0) return null;

    const safeBcvRate =
      Number(data.bcvRate) > 0 ? Number(data.bcvRate) : settingsRef.current.bcvRate || 1;
    const spentCurrency: 'BS' | 'USD' | 'USDT' =
      data.spentCurrency || sourceAccount.currency || 'BS';

    const sourceDeductUSD =
      spentCurrency === 'BS'
        ? Math.round((cleanSpentAmount / safeBcvRate) * 100) / 100
        : cleanSpentAmount;
    const sourceDeductBs =
      spentCurrency === 'BS'
        ? cleanSpentAmount
        : Math.round(cleanSpentAmount * safeBcvRate * 100) / 100;

    const commissionUSD =
      cleanCommission <= 0
        ? 0
        : spentCurrency === 'BS'
          ? Math.round((cleanCommission / safeBcvRate) * 100) / 100
          : cleanCommission;
    const commissionBs =
      cleanCommission <= 0
        ? 0
        : spentCurrency === 'BS'
          ? cleanCommission
          : Math.round(cleanCommission * safeBcvRate * 100) / 100;

    const totalSourceDeducted = Math.round((cleanSpentAmount + cleanCommission) * 100) / 100;
    const totalSourceDeductUSD = Math.round((sourceDeductUSD + commissionUSD) * 100) / 100;
    const totalSourceDeductBs = Math.round((sourceDeductBs + commissionBs) * 100) / 100;

    const effectiveRate =
      spentCurrency === 'BS'
        ? Math.round((cleanSpentAmount / cleanPurchasedUsd) * 100) / 100
        : 0;

    // 1) Deduct purchase amount + optional bank commission from the selected source account
    const sourceExplicitNativeDelta =
      sourceAccount.currency === 'BS'
        ? -totalSourceDeductBs
        : spentCurrency === 'BS'
          ? -totalSourceDeductUSD
          : -totalSourceDeducted;
    const updatedSourceAccount = applyAccountDelta(
      sourceAccount,
      -totalSourceDeductUSD,
      safeBcvRate,
      sourceExplicitNativeDelta
    );

    // 2) Re-read target cash USD account from ref after source update so both updates persist cleanly
    const freshTargetAccount =
      treasuryAccountsRef.current.find((a) => a.id === data.targetAccountId) ||
      initialTargetAccount;
    const targetExplicitNativeDelta =
      freshTargetAccount.currency === 'BS'
        ? Math.round(cleanPurchasedUsd * safeBcvRate * 100) / 100
        : cleanPurchasedUsd;
    const updatedTargetAccount = applyAccountDelta(
      freshTargetAccount,
      cleanPurchasedUsd,
      safeBcvRate,
      targetExplicitNativeDelta
    );

    // 3) Create linked TreasuryMovements (GASTO on source, INGRESO on cash USD, plus optional GASTO Comisión Bancaria)
    const now = new Date().toISOString();
    const movDate = data.date || getVenezuelaDateYMD();
    const ts = Date.now();
    const randTag = Math.random().toString(36).slice(2, 6);
    const transferGroupId = `usd-buy-${ts}-${randTag}`;
    const expenseMovementId = `mov-${ts}-usd-out-${randTag}`;
    const incomeMovementId = `mov-${ts}-usd-in-${randTag}`;
    const commissionMovementId = `mov-${ts}-usd-fee-${randTag}`;

    const expenseMovNum = nextMovementNumber();
    const numMatch = expenseMovNum.match(/^(.+-)(\d+)$/);
    const incomeMovNum = numMatch
      ? `${numMatch[1]}${String(parseInt(numMatch[2], 10) + 1).padStart(4, '0')}`
      : `${expenseMovNum}-B`;
    const commissionMovNum = numMatch
      ? `${numMatch[1]}${String(parseInt(numMatch[2], 10) + 2).padStart(4, '0')}`
      : `${expenseMovNum}-C`;

    const formattedUsdStr = cleanPurchasedUsd.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const formatCurrencyVal = (val: number) =>
      spentCurrency === 'BS'
        ? `Bs. ${val.toLocaleString('es-VE', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`
        : spentCurrency === 'USDT'
          ? `${val.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })} USDT`
          : `$${val.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}`;

    const formattedSpentStr = formatCurrencyVal(cleanSpentAmount);
    const formattedCommissionStr = cleanCommission > 0 ? formatCurrencyVal(cleanCommission) : '';

    const channelLabel =
      data.paymentChannel === 'PAGO_MOVIL'
        ? 'Pago Móvil'
        : data.paymentChannel === 'TRANSFERENCIA_MISMO_BANCO'
          ? 'Transferencia mismo banco'
          : '';
    const channelSuffix = channelLabel ? ` · ${channelLabel}` : '';

    const userNote = data.notes?.trim() || '';
    const rateNote =
      spentCurrency === 'BS' && effectiveRate > 0
        ? `Tasa efectiva: Bs. ${effectiveRate.toLocaleString('es-VE', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}/$`
        : spentCurrency !== 'BS' && Math.abs(cleanSpentAmount - cleanPurchasedUsd) > 0.009
          ? `Diferencia/comisión: ${(cleanSpentAmount - cleanPurchasedUsd).toFixed(2)} ${spentCurrency}`
          : '';
    const commissionNote =
      cleanCommission > 0 ? `Comisión bancaria descontada: ${formattedCommissionStr}` : '';
    const combinedNotes =
      [userNote, channelLabel, rateNote, commissionNote].filter(Boolean).join(' · ') || undefined;
    const cleanRef = data.reference?.trim() || undefined;

    const expenseMovement: TreasuryMovement = {
      id: expenseMovementId,
      movementNumber: expenseMovNum,
      date: movDate,
      type: 'GASTO',
      accountId: updatedSourceAccount.id,
      accountName: updatedSourceAccount.name,
      accountGroup: updatedSourceAccount.group,
      category: 'Compra de Dólares en Efectivo',
      description: `Compra de $${formattedUsdStr} en efectivo → ${updatedTargetAccount.name} (${formattedSpentStr}${channelSuffix})`,
      amountUSD: sourceDeductUSD,
      bcvRate: safeBcvRate,
      amountBs: sourceDeductBs,
      reference: cleanRef,
      linkedMovementId: incomeMovementId,
      transferGroupId,
      notes: combinedNotes,
      createdAt: now,
      updatedAt: now,
    };

    const incomeMovement: TreasuryMovement = {
      id: incomeMovementId,
      movementNumber: incomeMovNum,
      date: movDate,
      type: 'INGRESO',
      accountId: updatedTargetAccount.id,
      accountName: updatedTargetAccount.name,
      accountGroup: updatedTargetAccount.group,
      category: 'Ingreso de Dólares en Efectivo (Compra)',
      description: `Compra de $${formattedUsdStr} en efectivo (Pagado desde ${updatedSourceAccount.name}: ${formattedSpentStr}${channelSuffix})`,
      amountUSD: cleanPurchasedUsd,
      bcvRate: safeBcvRate,
      amountBs: sourceDeductBs,
      reference: cleanRef,
      linkedMovementId: expenseMovementId,
      transferGroupId,
      notes: combinedNotes,
      createdAt: now,
      updatedAt: now,
    };

    const createdMovements: TreasuryMovement[] = [incomeMovement, expenseMovement];
    let commissionMovement: TreasuryMovement | undefined;

    if (cleanCommission > 0) {
      commissionMovement = {
        id: commissionMovementId,
        movementNumber: commissionMovNum,
        date: movDate,
        type: 'GASTO',
        accountId: updatedSourceAccount.id,
        accountName: updatedSourceAccount.name,
        accountGroup: updatedSourceAccount.group,
        category: 'Comisión Bancaria',
        description: `Comisión bancaria ${channelLabel || 'Pago Móvil'} por compra de $${formattedUsdStr} en efectivo (${formattedCommissionStr})`,
        amountUSD: commissionUSD,
        bcvRate: safeBcvRate,
        amountBs: commissionBs,
        reference: cleanRef,
        linkedMovementId: expenseMovementId,
        transferGroupId,
        notes: userNote || `Comisión asociada a ${expenseMovNum}`,
        createdAt: now,
        updatedAt: now,
      };
      createdMovements.push(commissionMovement);
    }

    createdMovements.forEach((m) => pendingSyncTreasuryMovementIdsRef.current.add(m.id));
    const nextMovements = [...createdMovements, ...treasuryMovementsRef.current].sort(
      (a, b) =>
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}
    createdMovements.forEach((m) => {
      syncTreasuryMovementToFirestore(m)
        .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(m.id))
        .catch(() => {});
    });

    return {
      expenseMovement,
      incomeMovement,
      commissionMovement,
      sourceAccount: updatedSourceAccount,
      targetAccount: updatedTargetAccount,
      effectiveRate,
      spentCurrency,
      commissionAmount: cleanCommission,
      totalSourceDeducted,
    };
  };

  const recordUsdtSale: AppContextType['recordUsdtSale'] = (data) => {
    const sourceAccount = treasuryAccountsRef.current.find((a) => a.id === data.sourceAccountId);
    const initialTargetAccount = treasuryAccountsRef.current.find(
      (a) => a.id === data.targetAccountId
    );
    if (!sourceAccount || !initialTargetAccount) return null;
    if (sourceAccount.id === initialTargetAccount.id) return null;

    const cleanSoldUsdt = Math.round(Math.max(0, Number(data.soldUsdt) || 0) * 100) / 100;
    const cleanReceivedAmount =
      Math.round(Math.max(0, Number(data.receivedAmount) || 0) * 100) / 100;
    if (cleanSoldUsdt <= 0 || cleanReceivedAmount <= 0) return null;

    const safeBcvRate =
      Number(data.bcvRate) > 0 ? Number(data.bcvRate) : settingsRef.current.bcvRate || 1;
    const receivedCurrency: 'BS' | 'USD' =
      data.receivedCurrency || (initialTargetAccount.currency === 'BS' ? 'BS' : 'USD');

    const receivedBs =
      receivedCurrency === 'BS'
        ? cleanReceivedAmount
        : Math.round(cleanReceivedAmount * safeBcvRate * 100) / 100;
    const receivedUSD =
      receivedCurrency === 'USD'
        ? cleanReceivedAmount
        : Math.round((cleanReceivedAmount / safeBcvRate) * 100) / 100;
    const effectiveUsdtRate =
      receivedCurrency === 'BS'
        ? Math.round((cleanReceivedAmount / cleanSoldUsdt) * 100) / 100
        : 0;

    // 1) Deduct sold USDT from Binance / Divisas source wallet
    const sourceExplicitNativeDelta =
      sourceAccount.currency === 'BS' ? -receivedBs : -cleanSoldUsdt;
    const updatedSourceAccount = applyAccountDelta(
      sourceAccount,
      -cleanSoldUsdt,
      safeBcvRate,
      sourceExplicitNativeDelta
    );

    // 2) Re-read target account from ref after source update so both updates persist cleanly
    const freshTargetAccount =
      treasuryAccountsRef.current.find((a) => a.id === data.targetAccountId) ||
      initialTargetAccount;
    const targetExplicitNativeDelta =
      freshTargetAccount.currency === 'BS' ? receivedBs : receivedUSD;
    const updatedTargetAccount = applyAccountDelta(
      freshTargetAccount,
      receivedUSD,
      safeBcvRate,
      targetExplicitNativeDelta
    );

    // 3) Create two linked TreasuryMovements (GASTO on Binance USDT wallet + INGRESO on destination account)
    const now = new Date().toISOString();
    const movDate = data.date || now.split('T')[0];
    const ts = Date.now();
    const expenseMovementId = `mov-${ts}-usdt-sell-out-${Math.random().toString(36).slice(2, 6)}`;
    const incomeMovementId = `mov-${ts}-usdt-sell-in-${Math.random().toString(36).slice(2, 6)}`;

    const expenseMovNum = nextMovementNumber();
    const numMatch = expenseMovNum.match(/^(.+-)(\d+)$/);
    const incomeMovNum = numMatch
      ? `${numMatch[1]}${String(parseInt(numMatch[2], 10) + 1).padStart(4, '0')}`
      : `${expenseMovNum}-B`;

    const formattedUsdtStr = cleanSoldUsdt.toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const formattedReceivedStr =
      receivedCurrency === 'BS'
        ? `Bs. ${receivedBs.toLocaleString('es-VE', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`
        : `$${receivedUSD.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`;
    const formattedRateStr = effectiveUsdtRate.toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

    const userNote = data.notes?.trim() || '';
    const rateNote =
      effectiveUsdtRate > 0 ? `Tasa venta: Bs. ${formattedRateStr}/USDT` : '';
    const combinedNotes = [userNote, rateNote].filter(Boolean).join(' · ') || undefined;

    const expenseMovement: TreasuryMovement = {
      id: expenseMovementId,
      movementNumber: expenseMovNum,
      date: movDate,
      type: 'GASTO',
      accountId: updatedSourceAccount.id,
      accountName: updatedSourceAccount.name,
      accountGroup: updatedSourceAccount.group,
      category: 'Venta de USDT / Divisas',
      description: `Venta de ${formattedUsdtStr} USDT → ${updatedTargetAccount.name} (${formattedReceivedStr})`,
      amountUSD: cleanSoldUsdt,
      bcvRate: safeBcvRate,
      amountBs: receivedBs,
      reference: data.reference?.trim() || undefined,
      linkedMovementId: incomeMovementId,
      notes: combinedNotes,
      createdAt: now,
      updatedAt: now,
    };

    const incomeMovement: TreasuryMovement = {
      id: incomeMovementId,
      movementNumber: incomeMovNum,
      date: movDate,
      type: 'INGRESO',
      accountId: updatedTargetAccount.id,
      accountName: updatedTargetAccount.name,
      accountGroup: updatedTargetAccount.group,
      category: 'Ingreso por Venta de USDT',
      description: `Ingreso por venta de ${formattedUsdtStr} USDT desde ${updatedSourceAccount.name} (${formattedReceivedStr})`,
      amountUSD: receivedUSD,
      bcvRate: safeBcvRate,
      amountBs: receivedBs,
      reference: data.reference?.trim() || undefined,
      linkedMovementId: expenseMovementId,
      notes: combinedNotes,
      createdAt: now,
      updatedAt: now,
    };

    pendingSyncTreasuryMovementIdsRef.current.add(expenseMovement.id);
    pendingSyncTreasuryMovementIdsRef.current.add(incomeMovement.id);
    const nextMovements = [incomeMovement, expenseMovement, ...treasuryMovementsRef.current].sort(
      (a, b) =>
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}
    syncTreasuryMovementToFirestore(expenseMovement)
      .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(expenseMovement.id))
      .catch(() => {});
    syncTreasuryMovementToFirestore(incomeMovement)
      .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(incomeMovement.id))
      .catch(() => {});

    return {
      expenseMovement,
      incomeMovement,
      sourceAccount: updatedSourceAccount,
      targetAccount: updatedTargetAccount,
      effectiveUsdtRate,
      receivedCurrency,
    };
  };

  const recordBankTransfer: AppContextType['recordBankTransfer'] = (data) => {
    const sourceAccount = treasuryAccountsRef.current.find((a) => a.id === data.sourceAccountId);
    const initialTargetAccount = treasuryAccountsRef.current.find(
      (a) => a.id === data.targetAccountId
    );
    if (!sourceAccount || !initialTargetAccount) return null;
    if (sourceAccount.id === initialTargetAccount.id) return null;

    const inputCurrency: 'BS' | 'USD' = data.inputCurrency === 'USD' ? 'USD' : 'BS';
    const rawAmount = Math.round(Math.max(0, Number(data.amount) || 0) * 100) / 100;
    const rawCommission = Math.round(Math.max(0, Number(data.commission) || 0) * 100) / 100;
    if (rawAmount <= 0) return null;

    const safeBcvRate =
      Number(data.bcvRate) > 0 ? Number(data.bcvRate) : settingsRef.current.bcvRate || 1;

    const transferredBs =
      inputCurrency === 'BS'
        ? rawAmount
        : Math.round(rawAmount * safeBcvRate * 100) / 100;
    const transferredUSD =
      inputCurrency === 'USD'
        ? rawAmount
        : Math.round((rawAmount / safeBcvRate) * 100) / 100;

    const commissionBs =
      rawCommission <= 0
        ? 0
        : inputCurrency === 'BS'
          ? rawCommission
          : Math.round(rawCommission * safeBcvRate * 100) / 100;
    const commissionUSD =
      rawCommission <= 0
        ? 0
        : inputCurrency === 'USD'
          ? rawCommission
          : Math.round((rawCommission / safeBcvRate) * 100) / 100;

    const totalSourceDeductBs = Math.round((transferredBs + commissionBs) * 100) / 100;
    const totalSourceDeductUSD = Math.round((transferredUSD + commissionUSD) * 100) / 100;

    // 1) Deduct transferred amount + optional transaction commission from the source account
    const sourceExplicitNativeDelta =
      sourceAccount.currency === 'BS' ? -totalSourceDeductBs : -totalSourceDeductUSD;
    const updatedSourceAccount = applyAccountDelta(
      sourceAccount,
      -totalSourceDeductUSD,
      safeBcvRate,
      sourceExplicitNativeDelta
    );

    // 2) Re-read target account from ref and credit ONLY the transferred amount (never deduct commission from destination)
    const freshTargetAccount =
      treasuryAccountsRef.current.find((a) => a.id === data.targetAccountId) ||
      initialTargetAccount;
    const targetExplicitNativeDelta =
      freshTargetAccount.currency === 'BS' ? transferredBs : transferredUSD;
    const updatedTargetAccount = applyAccountDelta(
      freshTargetAccount,
      transferredUSD,
      safeBcvRate,
      targetExplicitNativeDelta
    );

    const sourceIsPersonal = Boolean(updatedSourceAccount.isPersonalAccount);
    const targetIsPersonal = Boolean(updatedTargetAccount.isPersonalAccount);
    const isPersonalToBusiness = sourceIsPersonal && !targetIsPersonal;
    const isBusinessToPersonal = !sourceIsPersonal && targetIsPersonal;
    const shouldRegisterOwnerDebt = isPersonalToBusiness && data.registerAsOwnerDebt !== false;

    // 3) Create linked TreasuryMovements (GASTO on source, INGRESO on target, plus optional GASTO for bank commission on source)
    const now = new Date().toISOString();
    const movDate = data.date || now.split('T')[0];
    const ts = Date.now();
    const randTag = Math.random().toString(36).slice(2, 6);
    const transferGroupId = `trf-${ts}-${randTag}`;
    const expenseMovementId = `${sourceIsPersonal ? 'pmov' : 'mov'}-${ts}-trf-out-${randTag}`;
    const incomeMovementId = `${targetIsPersonal ? 'pmov' : 'mov'}-${ts}-trf-in-${randTag}`;
    const commissionMovementId = `${sourceIsPersonal ? 'pmov' : 'mov'}-${ts}-trf-fee-${randTag}`;

    const baseMovNum = nextMovementNumber();
    const numMatch = baseMovNum.match(/^(.+-)(\d+)$/);
    const expenseMovNum = baseMovNum;
    const incomeMovNum = numMatch
      ? `${numMatch[1]}${String(parseInt(numMatch[2], 10) + 1).padStart(4, '0')}`
      : `${baseMovNum}-B`;
    const commissionMovNum = numMatch
      ? `${numMatch[1]}${String(parseInt(numMatch[2], 10) + 2).padStart(4, '0')}`
      : `${baseMovNum}-C`;

    const fmtBs = (v: number) =>
      `Bs. ${v.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const hasCommission = commissionBs > 0 || commissionUSD > 0;
    const userNote = data.notes?.trim() || '';
    const commissionNote = hasCommission
      ? `Comisión descontada en origen: ${fmtBs(commissionBs)}`
      : '';
    const combinedNotes = [userNote, commissionNote].filter(Boolean).join(' · ') || undefined;
    const cleanRef = data.reference?.trim() || undefined;

    // 3a) If transferring from a Personal Account (e.g. Bancamiga Personal) to Business Treasury, register/update Business Debt owed to Owner
    let resultingDebt: TreasuryDebt | undefined;
    if (shouldRegisterOwnerDebt) {
      const existingTargetDebt = data.targetDebtId
        ? treasuryDebtsRef.current.find(
            (d) => d.id === data.targetDebtId && d.status !== 'PAGADA'
          )
        : undefined;

      if (existingTargetDebt) {
        const nextTotal =
          Math.round(((Number(existingTargetDebt.totalAmountUSD) || 0) + transferredUSD) * 100) /
          100;
        const appendNote = `${movDate}: +$${transferredUSD.toFixed(2)} (${fmtBs(transferredBs)}) · Transferencia ${updatedSourceAccount.name} → ${updatedTargetAccount.name}`;
        const combinedDebtNotes = [existingTargetDebt.notes, appendNote].filter(Boolean).join('\n');
        resultingDebt =
          updateTreasuryDebt(existingTargetDebt.id, {
            totalAmountUSD: nextTotal,
            isPersonalOwnerLoan: true,
            linkedPersonalAccountId:
              existingTargetDebt.linkedPersonalAccountId || updatedSourceAccount.id,
            linkedPersonalAccountName:
              existingTargetDebt.linkedPersonalAccountName || updatedSourceAccount.name,
            notes: combinedDebtNotes,
          }) || existingTargetDebt;
      } else {
        const defaultDebtTitle = `Transferencia ${updatedSourceAccount.name} → ${updatedTargetAccount.name}`;
        const debtNotes = [
          `Transferencia bancaria desde cuenta personal ${updatedSourceAccount.name} hacia ${updatedTargetAccount.name} (${fmtBs(transferredBs)})`,
          cleanRef ? `Ref: ${cleanRef}` : '',
          userNote,
        ]
          .filter(Boolean)
          .join(' · ');

        resultingDebt = addTreasuryDebt({
          title: data.debtTitle?.trim() || defaultDebtTitle,
          creditor: updatedSourceAccount.ownerName?.trim() || updatedSourceAccount.name,
          category: 'Socios / Capital',
          priority: data.debtPriority || 'ALTA',
          totalAmountUSD: transferredUSD,
          initialPaidUSD: 0,
          startDate: movDate,
          dueDate: data.debtDueDate || undefined,
          isPersonalOwnerLoan: true,
          linkedPersonalAccountId: updatedSourceAccount.id,
          linkedPersonalAccountName: updatedSourceAccount.name,
          notes: debtNotes,
        });
      }
    }

    // 3b) If transferring from Business Bank -> Personal Account to pay/abonar an existing owner debt
    let settledOwnerDebt: TreasuryDebt | undefined;
    if (
      isBusinessToPersonal &&
      data.businessToPersonalMode === 'DEBT_PAYMENT' &&
      data.targetDebtId
    ) {
      const targetDebt = treasuryDebtsRef.current.find(
        (d) => d.id === data.targetDebtId && d.status !== 'PAGADA'
      );
      if (targetDebt) {
        const paymentRecord: DebtPaymentRecord = {
          id: `dpay-${ts}-${randTag}`,
          date: movDate,
          amountUSD: transferredUSD,
          amountBs: transferredBs,
          bcvRate: safeBcvRate,
          accountId: updatedSourceAccount.id,
          accountName: updatedSourceAccount.name,
          reference: cleanRef,
          notes: userNote || `Transferencia a ${updatedTargetAccount.name}`,
          treasuryMovementId: expenseMovementId,
          createdAt: now,
        };
        const nextPaidUSD =
          Math.round(((Number(targetDebt.paidAmountUSD) || 0) + transferredUSD) * 100) / 100;
        const nextRemainingUSD =
          Math.round(Math.max(0, (Number(targetDebt.totalAmountUSD) || 0) - nextPaidUSD) * 100) /
          100;
        const nextStatus: DebtStatus =
          nextRemainingUSD <= 0.009
            ? 'PAGADA'
            : targetDebt.paymentPlan && targetDebt.paymentPlan.installments.length > 0
              ? 'EN_PLAN'
              : 'ACTIVA';
        settledOwnerDebt =
          updateTreasuryDebt(targetDebt.id, {
            paidAmountUSD: nextPaidUSD,
            remainingAmountUSD: nextRemainingUSD,
            payments: [paymentRecord, ...(targetDebt.payments || [])],
            status: nextStatus,
          }) || targetDebt;
        resultingDebt = settledOwnerDebt;
      }
    }

    const expenseMovement: TreasuryMovement = {
      id: expenseMovementId,
      movementNumber: expenseMovNum,
      date: movDate,
      type: settledOwnerDebt ? 'PAGO_PLANIFICADO' : 'GASTO',
      accountId: updatedSourceAccount.id,
      accountName: updatedSourceAccount.name,
      accountGroup: updatedSourceAccount.group,
      category: settledOwnerDebt
        ? `Deuda · ${settledOwnerDebt.category}`
        : isPersonalToBusiness
          ? shouldRegisterOwnerDebt
            ? 'Préstamo / Transferencia al Negocio'
            : 'Transferencia al Negocio'
          : isBusinessToPersonal
            ? 'Transferencia a Cuenta Personal'
            : 'Transferencia entre Bancos',
      description: settledOwnerDebt
        ? `Abono a Deuda (${settledOwnerDebt.debtNumber}): ${settledOwnerDebt.title} → ${updatedTargetAccount.name}`
        : `Transferencia enviada → ${updatedTargetAccount.name} (${fmtBs(transferredBs)})${resultingDebt ? ` · Deuda ${resultingDebt.debtNumber}` : ''}`,
      amountUSD: transferredUSD,
      bcvRate: safeBcvRate,
      amountBs: transferredBs,
      reference: cleanRef,
      linkedMovementId: incomeMovementId,
      transferGroupId,
      counterpartyAccountId: updatedTargetAccount.id,
      counterpartyAccountName: updatedTargetAccount.name,
      ...(settledOwnerDebt ? { debtId: settledOwnerDebt.id, linkedDebtId: settledOwnerDebt.id } : {}),
      ...(shouldRegisterOwnerDebt && resultingDebt ? { linkedDebtId: resultingDebt.id } : {}),
      ...(sourceIsPersonal
        ? {
            isPersonalMovement: true,
            personalMovementKind: shouldRegisterOwnerDebt
              ? ('PRESTAMO_A_NEGOCIO' as const)
              : ('RETIRO_PERSONAL' as const),
          }
        : {}),
      notes: combinedNotes,
      createdAt: now,
      updatedAt: now,
    };

    const incomeMovement: TreasuryMovement = {
      id: incomeMovementId,
      movementNumber: incomeMovNum,
      date: movDate,
      type: 'INGRESO',
      accountId: updatedTargetAccount.id,
      accountName: updatedTargetAccount.name,
      accountGroup: updatedTargetAccount.group,
      category: settledOwnerDebt
        ? 'Cobro de Deuda del Negocio'
        : isPersonalToBusiness
          ? shouldRegisterOwnerDebt
            ? 'Préstamo de Cuenta Personal'
            : 'Aporte de Cuenta Personal'
          : isBusinessToPersonal
            ? 'Ingreso desde Tesorería del Negocio'
            : 'Transferencia entre Bancos',
      description: settledOwnerDebt
        ? `Reembolso ${settledOwnerDebt.debtNumber}: ${settledOwnerDebt.title} ← ${updatedSourceAccount.name}`
        : `Transferencia recibida ← ${updatedSourceAccount.name} (${fmtBs(transferredBs)})${resultingDebt ? ` · Deuda ${resultingDebt.debtNumber}` : ''}`,
      amountUSD: transferredUSD,
      bcvRate: safeBcvRate,
      amountBs: transferredBs,
      reference: cleanRef,
      linkedMovementId: expenseMovementId,
      transferGroupId,
      counterpartyAccountId: updatedSourceAccount.id,
      counterpartyAccountName: updatedSourceAccount.name,
      ...(resultingDebt ? { linkedDebtId: resultingDebt.id } : {}),
      ...(targetIsPersonal
        ? {
            isPersonalMovement: true,
            personalMovementKind: settledOwnerDebt
              ? ('COBRO_DEUDA_NEGOCIO' as const)
              : ('INGRESO_PERSONAL' as const),
            incomeSource: settledOwnerDebt
              ? `Reembolso deuda ${settledOwnerDebt.debtNumber} (${updatedSourceAccount.name})`
              : `Transferencia desde ${updatedSourceAccount.name}`,
          }
        : {}),
      notes: userNote || undefined,
      createdAt: now,
      updatedAt: now,
    };

    const createdMovements: TreasuryMovement[] = [incomeMovement, expenseMovement];
    let commissionMovement: TreasuryMovement | undefined;

    if (hasCommission) {
      commissionMovement = {
        id: commissionMovementId,
        movementNumber: commissionMovNum,
        date: movDate,
        type: 'GASTO',
        accountId: updatedSourceAccount.id,
        accountName: updatedSourceAccount.name,
        accountGroup: updatedSourceAccount.group,
        category: 'Comisión Bancaria',
        description: `Comisión por transferencia → ${updatedTargetAccount.name} (${fmtBs(commissionBs)})`,
        amountUSD: commissionUSD,
        bcvRate: safeBcvRate,
        amountBs: commissionBs,
        reference: cleanRef,
        linkedMovementId: expenseMovementId,
        transferGroupId,
        ...(sourceIsPersonal
          ? {
              isPersonalMovement: true,
              personalMovementKind: 'RETIRO_PERSONAL' as const,
            }
          : {}),
        notes: userNote || undefined,
        createdAt: now,
        updatedAt: now,
      };
      createdMovements.unshift(commissionMovement);
    }

    createdMovements.forEach((mv) => pendingSyncTreasuryMovementIdsRef.current.add(mv.id));

    const nextMovements = [...createdMovements, ...treasuryMovementsRef.current].sort(
      (a, b) =>
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}

    createdMovements.forEach((mv) => {
      syncTreasuryMovementToFirestore(mv)
        .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(mv.id))
        .catch(() => {});
    });

    return {
      expenseMovement,
      incomeMovement,
      commissionMovement,
      sourceAccount: updatedSourceAccount,
      targetAccount: updatedTargetAccount,
      transferredBs,
      transferredUSD,
      commissionBs,
      commissionUSD,
      debt: resultingDebt,
    };
  };

  const updateTreasuryMovement: AppContextType['updateTreasuryMovement'] = (id, data) => {
    const existing = treasuryMovementsRef.current.find((m) => m.id === id);
    if (!existing) return null;

    const targetAccountExists = treasuryAccountsRef.current.find((a) => a.id === data.accountId);
    if (!targetAccountExists) return null;

    const rawInput = Math.max(0, Number(data.amountInput) || 0);
    if (rawInput <= 0) return null;

    const wasPending = isPendingTreasurySettlement(existing);

    // 1. Revert previous movement impact on its original account (only if already accredited)
    let previousAccount: TreasuryAccount | undefined;
    const oldAccount = treasuryAccountsRef.current.find((a) => a.id === existing.accountId);
    if (!wasPending && oldAccount) {
      const revertSign = existing.type === 'INGRESO' ? -1 : 1;
      const oldRate = existing.bcvRate || settingsRef.current.bcvRate || 1;
      const explicitNativeRevert =
        oldAccount.currency === 'BS' && Number(existing.amountBs) > 0
          ? revertSign * Number(existing.amountBs)
          : revertSign * (Number(existing.amountUSD) || 0);
      previousAccount = applyAccountDelta(
        oldAccount,
        revertSign * (Number(existing.amountUSD) || 0),
        oldRate,
        explicitNativeRevert
      );
    }

    // 2. Re-fetch target account from ref (already reflects reversal if same account) and apply new impact
    const freshTargetAccount = treasuryAccountsRef.current.find((a) => a.id === data.accountId);
    if (!freshTargetAccount) return null;

    const newRate =
      Number(data.bcvRate) > 0
        ? Number(data.bcvRate)
        : existing.bcvRate || settingsRef.current.bcvRate || 1;
    const effectiveCurrency = data.inputCurrency || freshTargetAccount.currency;
    const newAmountUSD =
      effectiveCurrency === 'BS'
        ? Math.round((rawInput / newRate) * 100) / 100
        : Math.round(rawInput * 100) / 100;
    const newAmountBs =
      effectiveCurrency === 'BS'
        ? Math.round(rawInput * 100) / 100
        : Math.round(newAmountUSD * newRate * 100) / 100;

    const newSign = data.type === 'INGRESO' ? 1 : -1;
    const explicitNativeDelta =
      freshTargetAccount.currency === 'BS' && effectiveCurrency === 'BS'
        ? newSign * Math.round(rawInput * 100) / 100
        : freshTargetAccount.currency !== 'BS' && effectiveCurrency !== 'BS'
          ? newSign * Math.round(rawInput * 100) / 100
          : undefined;

    const updatedAccount = wasPending
      ? freshTargetAccount
      : applyAccountDelta(
          freshTargetAccount,
          newSign * newAmountUSD,
          newRate,
          explicitNativeDelta
        );

    const now = new Date().toISOString();
    const updatedPersonalKind =
      existing.isPersonalMovement &&
      (existing.personalMovementKind === 'INGRESO_PERSONAL' ||
        existing.personalMovementKind === 'RETIRO_PERSONAL')
        ? data.type === 'INGRESO'
          ? ('INGRESO_PERSONAL' as const)
          : ('RETIRO_PERSONAL' as const)
        : existing.personalMovementKind;
    const updatedMovement: TreasuryMovement = {
      ...existing,
      date: data.date || existing.date,
      type: data.type,
      accountId: updatedAccount.id,
      accountName: updatedAccount.name,
      accountGroup: updatedAccount.group,
      category:
        data.category.trim() ||
        (data.type === 'INGRESO' ? 'Ingreso Personal' : 'Gasto Operativo'),
      description: data.description.trim() || existing.description,
      amountUSD: newAmountUSD,
      bcvRate: newRate,
      amountBs: newAmountBs,
      reference: data.reference?.trim() || undefined,
      notes: data.notes?.trim() || undefined,
      personalMovementKind: updatedPersonalKind,
      incomeSource:
        data.incomeSource !== undefined
          ? data.incomeSource.trim() || undefined
          : existing.incomeSource,
      counterpartyAccountName:
        data.counterpartyAccountName !== undefined
          ? data.counterpartyAccountName.trim() || undefined
          : existing.counterpartyAccountName,
      salaryAdvanceAppliedUSD:
        existing.salaryAdvanceCommitmentId && !existing.expenseId
          ? newAmountUSD
          : existing.salaryAdvanceAppliedUSD,
      movementOrigin:
        data.movementOrigin !== undefined ? data.movementOrigin : existing.movementOrigin,
      reconciliationStatus:
        data.reconciliationStatus !== undefined
          ? data.reconciliationStatus
          : existing.reconciliationStatus,
      reconciledAt:
        data.reconciledAt !== undefined ? data.reconciledAt : existing.reconciledAt,
      reconciledOriginalBs:
        data.reconciledOriginalBs !== undefined
          ? data.reconciledOriginalBs
          : existing.reconciledOriginalBs,
      updatedAt: now,
    };

    pendingSyncTreasuryMovementIdsRef.current.add(updatedMovement.id);
    const nextMovements = treasuryMovementsRef.current
      .map((m) => (m.id === updatedMovement.id ? updatedMovement : m))
      .sort(
        (a, b) =>
          (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
          (b.createdAt || '').localeCompare(a.createdAt || '')
      );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}
    syncTreasuryMovementToFirestore(updatedMovement)
      .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(updatedMovement.id))
      .catch(() => {});

    // 3. Keep linked BusinessExpense synchronized if applicable
    if (existing.expenseId) {
      const linkedExp = expensesRef.current.find(
        (ex) => ex.id === existing.expenseId && ex.treasuryMovementId === existing.id
      );
      if (linkedExp) {
        const mapped = mapAccountToExpensePayment(updatedAccount);
        const syncedExp: BusinessExpense = {
          ...linkedExp,
          date: updatedMovement.date,
          category: updatedMovement.category,
          description: updatedMovement.description,
          amountUSD: newAmountUSD,
          amountBs: newAmountBs,
          bcvRate: newRate,
          paymentCurrencyType: mapped.currencyType,
          paymentMethod: mapped.method,
          reference: updatedMovement.reference,
          notes: updatedMovement.notes,
          treasuryAccountId: updatedAccount.id,
          treasuryAccountName: updatedAccount.name,
          updatedAt: now,
        };
        pendingSyncExpenseIdsRef.current.add(syncedExp.id);
        const nextExpenses = expensesRef.current.map((ex) =>
          ex.id === syncedExp.id ? syncedExp : ex
        );
        expensesRef.current = nextExpenses;
        setExpenses(nextExpenses);
        try {
          safeSetStorageItem(STORAGE_KEYS.EXPENSES, JSON.stringify(nextExpenses));
        } catch {}
        syncExpenseToFirestore(syncedExp)
          .then(() => pendingSyncExpenseIdsRef.current.delete(syncedExp.id))
          .catch(() => {});
      }
    }

    // 4. Keep linked PurchaseOrder abono synchronized if applicable
    if (existing.purchaseOrderId) {
      const linkedPo = purchaseOrdersRef.current.find((po) => po.id === existing.purchaseOrderId);
      if (linkedPo && (linkedPo.payments || []).length > 0) {
        let poChanged = false;
        const nextPoPayments = (linkedPo.payments || []).map((p) => {
          if (
            p.treasuryMovementId === existing.id ||
            (existing.purchasePaymentId && p.id === existing.purchasePaymentId)
          ) {
            poChanged = true;
            return {
              ...p,
              date: updatedMovement.date,
              amountUSD: newAmountUSD,
              amountBs: newAmountBs,
              bcvRate: newRate,
              reference: updatedMovement.reference,
              notes: updatedMovement.notes,
              treasuryAccountId: updatedAccount.id,
              treasuryAccountName: updatedAccount.name,
              deductedFromTreasury: true,
            };
          }
          return p;
        });

        if (poChanged) {
          const nextPaidUSD =
            Math.round(nextPoPayments.reduce((s, p) => s + (Number(p.amountUSD) || 0), 0) * 100) /
            100;
          const nextStatus: PurchaseOrder['paymentStatus'] =
            nextPaidUSD <= 0.009
              ? 'PENDIENTE'
              : nextPaidUSD + 0.01 >= linkedPo.totalUSD
                ? 'PAGADO'
                : 'PARCIAL';
          const updatedPo: PurchaseOrder = {
            ...linkedPo,
            payments: nextPoPayments,
            paidAmountUSD: nextPaidUSD,
            paymentStatus: nextStatus,
            updatedAt: now,
          };
          pendingSyncPurchaseOrderIdsRef.current.add(updatedPo.id);
          const nextOrders = purchaseOrdersRef.current.map((po) =>
            po.id === updatedPo.id ? updatedPo : po
          );
          purchaseOrdersRef.current = nextOrders;
          setPurchaseOrders(nextOrders);
          try {
            idbSet(IDB_CACHE_KEYS.PURCHASE_ORDERS, nextOrders).catch(() => {});
          } catch {}
          syncPurchaseOrderToFirestore(updatedPo)
            .then(() => pendingSyncPurchaseOrderIdsRef.current.delete(updatedPo.id))
            .catch(() => {});
        }
      }
    }

    // 5. Keep linked TreasuryCommitment paid account & amount metadata synchronized if applicable
    if (existing.commitmentId) {
      const linkedCmt = treasuryCommitmentsRef.current.find((c) => c.id === existing.commitmentId);
      if (linkedCmt && linkedCmt.isPaid) {
        const syncPaidAmounts =
          existing.type === 'PAGO_PLANIFICADO' && (Number(linkedCmt.advancesTotalUSD) || 0) <= 0.009;
        const syncedCmt: TreasuryCommitment = {
          ...linkedCmt,
          paidAccountId: updatedAccount.id,
          paidAccountName: updatedAccount.name,
          paidAt: updatedMovement.date,
          ...(syncPaidAmounts
            ? {
                amountUSD: newAmountUSD,
                originalAmountUSD: newAmountUSD,
                amountBs: newAmountBs,
                bcvRate: newRate,
                reservedUSD: newAmountUSD,
              }
            : {}),
          updatedAt: now,
        };
        pendingSyncTreasuryCommitmentIdsRef.current.add(syncedCmt.id);
        const nextCmts = treasuryCommitmentsRef.current.map((c) =>
          c.id === syncedCmt.id ? syncedCmt : c
        );
        treasuryCommitmentsRef.current = nextCmts;
        setTreasuryCommitments(nextCmts);
        try {
          safeSetStorageItem(STORAGE_KEYS.TREASURY_COMMITMENTS, JSON.stringify(nextCmts));
        } catch {}
        syncTreasuryCommitmentToFirestore(syncedCmt)
          .then(() => pendingSyncTreasuryCommitmentIdsRef.current.delete(syncedCmt.id))
          .catch(() => {});
      }
    }

    // 6. Keep standalone salary advance commitment delta synchronized if amount changed
    if (
      existing.salaryAdvanceCommitmentId &&
      !existing.expenseId &&
      Math.abs(newAmountUSD - (Number(existing.salaryAdvanceAppliedUSD) || 0)) > 0.009
    ) {
      const deltaAdv = newAmountUSD - (Number(existing.salaryAdvanceAppliedUSD) || 0);
      adjustCommitmentForSalaryAdvance(existing.salaryAdvanceCommitmentId, deltaAdv);
    }

    // 7. Keep paired personal movement (e.g. Owner Payroll NOMINA_RECIBIDA or VALE_RECIBIDO) synchronized
    if (existing.linkedMovementId) {
      const pairedMov = treasuryMovementsRef.current.find(
        (m) => m.id === existing.linkedMovementId && m.isPersonalMovement
      );
      if (pairedMov && pairedMov.linkedMovementId === existing.id) {
        const pairedAcc = treasuryAccountsRef.current.find((a) => a.id === pairedMov.accountId);
        if (pairedAcc) {
          const oldPairedSign = pairedMov.type === 'INGRESO' ? -1 : 1;
          const oldPairedRate = pairedMov.bcvRate || newRate || 1;
          const oldPairedNativeRevert =
            pairedAcc.currency === 'BS' && Number(pairedMov.amountBs) > 0
              ? oldPairedSign * Number(pairedMov.amountBs)
              : oldPairedSign * (Number(pairedMov.amountUSD) || 0);
          applyAccountDelta(
            pairedAcc,
            oldPairedSign * (Number(pairedMov.amountUSD) || 0),
            oldPairedRate,
            oldPairedNativeRevert
          );

          const freshPairedAcc =
            treasuryAccountsRef.current.find((a) => a.id === pairedMov.accountId) || pairedAcc;
          const newPairedSign = pairedMov.type === 'INGRESO' ? 1 : -1;
          const newPairedNativeDelta =
            freshPairedAcc.currency === 'BS'
              ? newPairedSign * newAmountBs
              : newPairedSign * newAmountUSD;
          applyAccountDelta(
            freshPairedAcc,
            newPairedSign * newAmountUSD,
            newRate,
            newPairedNativeDelta
          );
        }

        const updatedPaired: TreasuryMovement = {
          ...pairedMov,
          date: updatedMovement.date,
          description: updatedMovement.description,
          amountUSD: newAmountUSD,
          bcvRate: newRate,
          amountBs: newAmountBs,
          reference: updatedMovement.reference,
          counterpartyAccountId: updatedAccount.id,
          counterpartyAccountName: updatedAccount.name,
          updatedAt: now,
        };
        pendingSyncTreasuryMovementIdsRef.current.add(updatedPaired.id);
        const syncedMovList = treasuryMovementsRef.current
          .map((m) => (m.id === updatedPaired.id ? updatedPaired : m))
          .sort(
            (a, b) =>
              (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
              (b.createdAt || '').localeCompare(a.createdAt || '')
          );
        treasuryMovementsRef.current = syncedMovList;
        setTreasuryMovements(syncedMovList);
        try {
          safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(syncedMovList));
        } catch {}
        syncTreasuryMovementToFirestore(updatedPaired)
          .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(updatedPaired.id))
          .catch(() => {});
      }
    }

    return {
      movement: updatedMovement,
      account: updatedAccount,
      previousAccount: previousAccount && previousAccount.id !== updatedAccount.id ? previousAccount : undefined,
    };
  };

  const reconcileAutoPosMovement: AppContextType['reconcileAutoPosMovement'] = (
    movementId,
    actualBs,
    options
  ) => {
    const existing = treasuryMovementsRef.current.find((m) => m.id === movementId);
    if (!existing || existing.type === 'INGRESO') return null;
    const cleanActualBs = Math.round(Math.max(0.01, Number(actualBs) || 0) * 100) / 100;
    if (!Number.isFinite(cleanActualBs) || cleanActualBs <= 0) return null;

    const prevBs = Math.round((Number(existing.amountBs) || 0) * 100) / 100;
    const diffBs = Math.round((cleanActualBs - prevBs) * 100) / 100;
    const rate = existing.bcvRate > 0 ? existing.bcvRate : settingsRef.current.bcvRate || 1;
    const now = new Date().toISOString();
    const originalBs = existing.reconciledOriginalBs ?? prevBs;
    const nextNotes =
      options?.notes?.trim() ||
      `Auto-POS · Conciliado (Original: Bs. ${originalBs.toFixed(2)} → Real: Bs. ${cleanActualBs.toFixed(2)}${diffBs !== 0 ? `, dif. ${diffBs > 0 ? '+' : ''}${diffBs.toFixed(2)}` : ''})`;

    const res = updateTreasuryMovement(movementId, {
      date: options?.date || existing.date,
      type: existing.type,
      accountId: existing.accountId,
      category: existing.category,
      description: existing.description,
      amountInput: cleanActualBs,
      inputCurrency: 'BS',
      bcvRate: rate,
      reference: options?.reference !== undefined ? options.reference : existing.reference,
      notes: nextNotes,
      movementOrigin: AUTO_POS_ORIGIN,
      reconciliationStatus: 'CONCILIADO',
      reconciledAt: now,
      reconciledOriginalBs: originalBs,
    });
    if (!res) return null;
    return {
      movement: res.movement,
      account: res.account,
      diffBs,
    };
  };

  const reconcilePendingAutoPosCommitment: AppContextType['reconcilePendingAutoPosCommitment'] = (
    commitmentId,
    accountId,
    actualBs,
    options
  ) => {
    const cm = treasuryCommitmentsRef.current.find((c) => c.id === commitmentId);
    const acc = treasuryAccountsRef.current.find((a) => a.id === accountId);
    if (!cm || !acc) return null;
    const cleanActualBs = Math.round(Math.max(0.01, Number(actualBs) || 0) * 100) / 100;
    if (!Number.isFinite(cleanActualBs) || cleanActualBs <= 0) return null;

    const rate = settingsRef.current.bcvRate || cm.bcvRate || 1;
    const equivUSD = Math.round((cleanActualBs / (rate > 0 ? rate : 1)) * 100) / 100;
    const now = new Date().toISOString();
    const payDate = options?.date || getLocalTodayYMD();

    const res = markCommitmentPaidFromAccount(commitmentId, accountId, {
      paymentDate: payDate,
      reference: options?.reference,
      notes:
        options?.notes?.trim() ||
        `Auto-POS · Conciliado desde estado de cuenta bancario (Bs. ${cleanActualBs.toFixed(2)})`,
      syncToExpense: true,
      appliedExchangeRate: rate,
      exchangeRateType: 'BCV',
      movementOrigin: AUTO_POS_ORIGIN,
      reconciliationStatus: 'CONCILIADO',
      reconciledAt: now,
      overrideAmountBs: cleanActualBs,
      overrideAmountUSD: equivUSD,
    });
    if (!res) return null;
    return {
      commitment: res.commitment,
      movement: res.movement,
      account: res.account,
    };
  };

  const deleteTreasuryMovement = (id: string, revertAccountBalance: boolean = true) => {
    const existing = treasuryMovementsRef.current.find((m) => m.id === id);
    if (existing && revertAccountBalance && !isPendingTreasurySettlement(existing)) {
      const account = treasuryAccountsRef.current.find((a) => a.id === existing.accountId);
      if (account) {
        const revertSign = existing.type === 'INGRESO' ? -1 : 1;
        const rate = existing.bcvRate || settingsRef.current.bcvRate || 1;
        const explicitNativeRevert =
          account.currency === 'BS' && Number(existing.amountBs) > 0
            ? revertSign * Number(existing.amountBs)
            : revertSign * (Number(existing.amountUSD) || 0);
        applyAccountDelta(
          account,
          revertSign * (Number(existing.amountUSD) || 0),
          rate,
          explicitNativeRevert
        );
      }
    }
    clearTreasuryMovementPendingSync(id);
    recordDeleted('treasuryMovements', [id]);
    removeTreasuryMovementFromFirestore(id).catch(() => {});
    const nextList = treasuryMovementsRef.current.filter((m) => m.id !== id);
    treasuryMovementsRef.current = nextList;
    setTreasuryMovements(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextList));
    } catch {}

    // If this standalone movement (without a linked BusinessExpense) discounted a worker commitment as a vale, restore it
    if (
      existing?.salaryAdvanceCommitmentId &&
      (Number(existing.salaryAdvanceAppliedUSD) || 0) > 0 &&
      !existing.expenseId
    ) {
      adjustCommitmentForSalaryAdvance(
        existing.salaryAdvanceCommitmentId,
        -Number(existing.salaryAdvanceAppliedUSD)
      );
    }

    // If a BusinessExpense pointed to this movement, clear the link so deleting the expense later won't double-revert
    if (existing?.expenseId) {
      const linkedExp = expensesRef.current.find(
        (ex) => ex.id === existing.expenseId && ex.treasuryMovementId === id
      );
      if (linkedExp) {
        const unlinkedExp: BusinessExpense = {
          ...linkedExp,
          treasuryMovementId: undefined,
          deductedFromTreasury: false,
          updatedAt: new Date().toISOString(),
        };
        pendingSyncExpenseIdsRef.current.add(unlinkedExp.id);
        const nextExpenses = expensesRef.current.map((ex) =>
          ex.id === unlinkedExp.id ? unlinkedExp : ex
        );
        expensesRef.current = nextExpenses;
        setExpenses(nextExpenses);
        try {
          safeSetStorageItem(STORAGE_KEYS.EXPENSES, JSON.stringify(nextExpenses));
        } catch {}
        syncExpenseToFirestore(unlinkedExp)
          .then(() => pendingSyncExpenseIdsRef.current.delete(unlinkedExp.id))
          .catch(() => {});
      }
    }

    // If a Sale pointed to this movement, unlink it so deleting/voiding the sale later won't double-revert
    if (existing?.saleId) {
      const linkedSale = salesRef.current.find(
        (s) => s.id === existing.saleId && s.treasuryMovementId === id
      );
      if (linkedSale) {
        const unlinkedSale: Sale = {
          ...linkedSale,
          treasuryMovementId: undefined,
        };
        const nextSales = salesRef.current.map((s) =>
          s.id === unlinkedSale.id ? unlinkedSale : s
        );
        salesRef.current = nextSales;
        setSales(nextSales);
        try {
          idbSet(IDB_CACHE_KEYS.SALES, nextSales).catch(() => {});
        } catch {}
        syncSaleWithRetry(unlinkedSale);
      }
    }

    // If a TreasuryDebt payment pointed to this movement, revert that payment on the debt
    if (existing?.debtId) {
      const linkedDebt = treasuryDebtsRef.current.find((d) => d.id === existing.debtId);
      if (linkedDebt) {
        const removedPayment = (linkedDebt.payments || []).find(
          (p) => p.treasuryMovementId === id
        );
        if (removedPayment) {
          const remainingPayments = (linkedDebt.payments || []).filter(
            (p) => p.treasuryMovementId !== id
          );
          const nextPaidUSD =
            Math.round(
              Math.max(0, (Number(linkedDebt.paidAmountUSD) || 0) - (Number(removedPayment.amountUSD) || 0)) *
                100
            ) / 100;
          const nextRemainingUSD =
            Math.round(Math.max(0, (Number(linkedDebt.totalAmountUSD) || 0) - nextPaidUSD) * 100) /
            100;
          const nextPlan = linkedDebt.paymentPlan
            ? {
                ...linkedDebt.paymentPlan,
                installments: linkedDebt.paymentPlan.installments.map((inst) =>
                  removedPayment.installmentId && inst.id === removedPayment.installmentId
                    ? {
                        ...inst,
                        status: 'PENDIENTE' as const,
                        paidAt: undefined,
                        paidAccountId: undefined,
                        paidAccountName: undefined,
                        reference: undefined,
                      }
                    : inst
                ),
              }
            : undefined;
          const nextStatus: DebtStatus =
            nextRemainingUSD <= 0.009
              ? 'PAGADA'
              : nextPlan && nextPlan.installments.length > 0
                ? 'EN_PLAN'
                : 'ACTIVA';
          const updatedDebt: TreasuryDebt = {
            ...linkedDebt,
            payments: remainingPayments,
            paidAmountUSD: nextPaidUSD,
            remainingAmountUSD: nextRemainingUSD,
            status: nextStatus,
            paymentPlan: nextPlan,
            updatedAt: new Date().toISOString(),
          };
          pendingSyncTreasuryDebtIdsRef.current.add(updatedDebt.id);
          const nextDebts = treasuryDebtsRef.current.map((d) =>
            d.id === updatedDebt.id ? updatedDebt : d
          );
          treasuryDebtsRef.current = nextDebts;
          setTreasuryDebts(nextDebts);
          try {
            safeSetStorageItem(STORAGE_KEYS.TREASURY_DEBTS, JSON.stringify(nextDebts));
          } catch {}
          syncTreasuryDebtToFirestore(updatedDebt)
            .then(() => pendingSyncTreasuryDebtIdsRef.current.delete(updatedDebt.id))
            .catch(() => {});
        }
      }
    }

    // If deleting a transfer/loan movement from a personal account that originated/incremented an owner loan debt, revert that loan amount
    if (
      existing?.linkedDebtId &&
      existing.personalMovementKind === 'PRESTAMO_A_NEGOCIO' &&
      existing.transferGroupId
    ) {
      const createdDebt = treasuryDebtsRef.current.find((d) => d.id === existing.linkedDebtId);
      if (createdDebt) {
        const addedUSD = Math.max(0, Number(existing.amountUSD) || 0);
        const currentTotalUSD = Number(createdDebt.totalAmountUSD) || 0;
        const nextTotalUSD = Math.round(Math.max(0, currentTotalUSD - addedUSD) * 100) / 100;
        if (nextTotalUSD <= 0.009 && (createdDebt.payments || []).length === 0) {
          deleteTreasuryDebt(createdDebt.id);
        } else if (addedUSD > 0) {
          const nextRemainingUSD =
            Math.round(
              Math.max(0, nextTotalUSD - (Number(createdDebt.paidAmountUSD) || 0)) * 100
            ) / 100;
          const nextStatus: DebtStatus =
            nextRemainingUSD <= 0.009
              ? 'PAGADA'
              : createdDebt.paymentPlan && createdDebt.paymentPlan.installments.length > 0
                ? 'EN_PLAN'
                : 'ACTIVA';
          updateTreasuryDebt(createdDebt.id, {
            totalAmountUSD: nextTotalUSD,
            remainingAmountUSD: nextRemainingUSD,
            status: nextStatus,
          });
        }
      }
    }

    // If a PurchaseOrder payment pointed to this movement, unlink it so editing/deleting later won't double-revert
    if (existing?.purchaseOrderId) {
      const linkedPo = purchaseOrdersRef.current.find((po) => po.id === existing.purchaseOrderId);
      if (linkedPo && (linkedPo.payments || []).length > 0) {
        let changed = false;
        const nextPoPayments = (linkedPo.payments || []).map((p) => {
          if (
            p.treasuryMovementId === id ||
            (existing.purchasePaymentId && p.id === existing.purchasePaymentId && p.treasuryMovementId === id)
          ) {
            changed = true;
            return {
              ...p,
              treasuryMovementId: undefined,
              deductedFromTreasury: false,
            };
          }
          return p;
        });
        if (changed) {
          const updatedPo: PurchaseOrder = {
            ...linkedPo,
            payments: nextPoPayments,
            updatedAt: new Date().toISOString(),
          };
          pendingSyncPurchaseOrderIdsRef.current.add(updatedPo.id);
          const nextOrders = purchaseOrdersRef.current.map((po) =>
            po.id === updatedPo.id ? updatedPo : po
          );
          purchaseOrdersRef.current = nextOrders;
          setPurchaseOrders(nextOrders);
          try {
            idbSet(IDB_CACHE_KEYS.PURCHASE_ORDERS, nextOrders).catch(() => {});
          } catch {}
          syncPurchaseOrderToFirestore(updatedPo)
            .then(() => pendingSyncPurchaseOrderIdsRef.current.delete(updatedPo.id))
            .catch(() => {});
        }
      }
    }

    // If this movement belongs to a multi-leg bank transfer group (out + in + optional commission), revert & remove all legs together
    if (existing?.transferGroupId) {
      const groupSiblings = treasuryMovementsRef.current.filter(
        (m) => m.transferGroupId === existing.transferGroupId && m.id !== existing.id
      );
      groupSiblings.forEach((sib) => {
        if (treasuryMovementsRef.current.some((m) => m.id === sib.id)) {
          deleteTreasuryMovement(sib.id, revertAccountBalance);
        }
      });
    }

    // If this movement was paired with another (e.g. USDT purchase deducting Bs from source account), revert & remove the paired movement too
    if (existing?.linkedMovementId) {
      const sibling = treasuryMovementsRef.current.find(
        (m) => m.id === existing.linkedMovementId
      );
      if (sibling) {
        deleteTreasuryMovement(sibling.id, revertAccountBalance);
      }
    }

    // If a TechnicianPayout pointed to this movement, unlink it so editing/deleting later won't assume an active Treasury link
    const linkedTechPayout = technicianPayoutsRef.current.find(
      (p) => p.treasuryMovementId === id
    );
    if (linkedTechPayout) {
      const unlinkedPayout: TechnicianPayout = {
        ...linkedTechPayout,
        treasuryMovementId: undefined,
        deductedFromTreasury: false,
        updatedAt: new Date().toISOString(),
      };
      const nextPayouts = technicianPayoutsRef.current.map((p) =>
        p.id === unlinkedPayout.id ? unlinkedPayout : p
      );
      technicianPayoutsRef.current = nextPayouts;
      setTechnicianPayouts(nextPayouts);
      try {
        safeSetStorageItem(STORAGE_KEYS.TECH_PAYOUTS, JSON.stringify(nextPayouts));
      } catch {}
      syncTechnicianPayoutToFirestore(unlinkedPayout).catch(() => {});
    }
  };

  const settlePendingTreasuryMovement = async (movementId: string): Promise<boolean> => {
    if (!movementId || settlingMovementIdsRef.current.has(movementId)) return false;
    const existing = treasuryMovementsRef.current.find((m) => m.id === movementId);
    if (!existing || !isPendingTreasurySettlement(existing)) return false;

    settlingMovementIdsRef.current.add(movementId);
    try {
      const targetAccount =
        treasuryAccountsRef.current.find((a) => a.id === existing.accountId) ||
        ensureSalesTreasuryAccount('BANESCO_SMCC');
      const settledAtISO = new Date().toISOString();
      const settledDateYMD = getVenezuelaDateYMD(new Date());
      const fallbackRate = settingsRef.current.bcvRate || existing.bcvRate || 1;

      const applyLocalCommit = (settledMov: TreasuryMovement, settledAcc: TreasuryAccount) => {
        const nextAccounts = treasuryAccountsRef.current.map((a) =>
          a.id === settledAcc.id ? settledAcc : a
        );
        treasuryAccountsRef.current = nextAccounts;
        setTreasuryAccounts(nextAccounts);
        try {
          safeSetStorageItem(STORAGE_KEYS.TREASURY_ACCOUNTS, JSON.stringify(nextAccounts));
        } catch {}

        const nextMovements = treasuryMovementsRef.current
          .map((m) => (m.id === settledMov.id ? settledMov : m))
          .sort(
            (a, b) =>
              (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
              (b.createdAt || '').localeCompare(a.createdAt || '')
          );
        treasuryMovementsRef.current = nextMovements;
        setTreasuryMovements(nextMovements);
        try {
          safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
        } catch {}
      };

      try {
        const txResult = await settlePendingTreasuryMovementAtomic({
          movementId: existing.id,
          accountId: targetAccount.id,
          settledAtISO,
          settledDateYMD,
          fallbackBcvRate: fallbackRate,
        });

        if (txResult.status === 'already_settled') {
          if (txResult.movement) {
            const nextMovements = treasuryMovementsRef.current
              .map((m) => (m.id === txResult.movement!.id ? txResult.movement! : m))
              .sort(
                (a, b) =>
                  (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
                  (b.createdAt || '').localeCompare(a.createdAt || '')
              );
            treasuryMovementsRef.current = nextMovements;
            setTreasuryMovements(nextMovements);
            try {
              safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
            } catch {}
          }
          return false;
        }

        if (txResult.status === 'settled') {
          applyLocalCommit(txResult.movement, txResult.account);
          return true;
        }
      } catch (err) {
        console.warn('Transacción Firestore de acreditación diferida falló; aplicando respaldo local:', err);
      }

      // Fallback local (ej. sin conexión o documento aún no subido a Firestore)
      const freshExisting = treasuryMovementsRef.current.find((m) => m.id === movementId);
      if (!freshExisting || !isPendingTreasurySettlement(freshExisting)) return false;
      const freshAcc =
        treasuryAccountsRef.current.find((a) => a.id === freshExisting.accountId) || targetAccount;
      const safeRate = freshExisting.bcvRate > 0 ? freshExisting.bcvRate : fallbackRate;
      const cleanUSD = Math.round((Number(freshExisting.amountUSD) || 0) * 100) / 100;
      const cleanBs =
        Number(freshExisting.amountBs) > 0
          ? Math.round(Number(freshExisting.amountBs) * 100) / 100
          : Math.round(cleanUSD * safeRate * 100) / 100;
      const nativeDelta = freshAcc.currency === 'BS' ? cleanBs : cleanUSD;
      const updatedAcc = applyAccountDelta(freshAcc, cleanUSD, safeRate, nativeDelta);
      const settledMov: TreasuryMovement = {
        ...freshExisting,
        date: settledDateYMD,
        accountId: updatedAcc.id,
        accountName: updatedAcc.name,
        accountGroup: updatedAcc.group,
        settlementStatus: 'ACREDITADO',
        settledAt: settledAtISO,
        updatedAt: settledAtISO,
      };
      pendingSyncTreasuryMovementIdsRef.current.add(settledMov.id);
      applyLocalCommit(settledMov, updatedAcc);
      syncTreasuryMovementToFirestore(settledMov)
        .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(settledMov.id))
        .catch(() => {});
      return true;
    } finally {
      settlingMovementIdsRef.current.delete(movementId);
    }
  };

  // Acreditación automática al día siguiente después de las 7:00 AM VET para ventas por Punto de Venta en SMCC Banesco
  const settlePendingTreasuryMovementRef = useRef(settlePendingTreasuryMovement);
  settlePendingTreasuryMovementRef.current = settlePendingTreasuryMovement;

  useEffect(() => {
    const processDuePosSettlements = () => {
      const nowMs = Date.now();
      const dueMovements = treasuryMovementsRef.current.filter(
        (mv) =>
          isPendingSettlementDue(mv, nowMs) && !settlingMovementIdsRef.current.has(mv.id)
      );
      if (dueMovements.length === 0) return;

      void (async () => {
        for (const mv of dueMovements) {
          await settlePendingTreasuryMovementRef.current(mv.id);
        }
      })();
    };

    // Comprobar inmediatamente al cargar / recibir cambios en movimientos
    processDuePosSettlements();

    // Comprobar cada 60 segundos en memoria (0 lecturas Firestore mientras no haya vencimientos)
    const intervalId = window.setInterval(processDuePosSettlements, 60_000);
    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        processDuePosSettlements();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [treasuryMovements]);

  const importUnpaidPurchaseOrdersToCommitments = (): number => {
    const existingLinkedIds = new Set(
      treasuryCommitmentsRef.current.map((c) => c.linkedPurchaseOrderId).filter(Boolean)
    );
    const rate = settingsRef.current.bcvRate || 1;
    let added = 0;

    purchaseOrdersRef.current.forEach((po) => {
      const pendingUSD = Math.round(Math.max(0, po.totalUSD - (po.paidAmountUSD || 0)) * 100) / 100;
      if (pendingUSD <= 0.01 || existingLinkedIds.has(po.id)) return;
      const isBsBcv = po.paymentCurrencyCondition === 'BS_BCV';
      addTreasuryCommitment({
        title: `${po.supplierName} (${po.orderNumber})`,
        category: 'PROVEEDORES',
        dueDate: po.creditDueDate || po.createdAt.split('T')[0],
        amountUSD: pendingUSD,
        bcvRate: rate,
        paymentCurrency: isBsBcv ? 'BS' : 'EFECTIVO_USD',
        exchangeRateType: isBsBcv ? 'BCV' : undefined,
        appliedExchangeRate: isBsBcv ? rate : undefined,
        linkedPurchaseOrderId: po.id,
        notes: po.supplierInvoiceNumber ? `Factura proveedor: ${po.supplierInvoiceNumber}` : undefined,
      });
      added += 1;
    });

    return added;
  };

  // Computed Treasury KPIs (live linked to BCV rate & unpaid commitments)
  const totalLiquidityUSD = useMemo(() => {
    const rate = settings.bcvRate || 1;
    return (
      Math.round(
        treasuryAccounts.reduce(
          (sum, acc) =>
            sum + computeAccountBalanceUSD(acc.currency, Number(acc.nativeBalance) || 0, rate),
          0
        ) * 100
      ) / 100
    );
  }, [treasuryAccounts, settings.bcvRate]);

  const totalLiquidityBs = totalLiquidityUSD * settings.bcvRate;

  const personalAccountsTotalUSD = useMemo(() => {
    const rate = settings.bcvRate || 1;
    return (
      Math.round(
        personalAccounts.reduce(
          (sum, acc) =>
            sum + computeAccountBalanceUSD(acc.currency, Number(acc.nativeBalance) || 0, rate),
          0
        ) * 100
      ) / 100
    );
  }, [personalAccounts, settings.bcvRate]);

  const personalAccountsTotalBs = personalAccountsTotalUSD * settings.bcvRate;

  const pendingCommitmentsUSD = useMemo(() => {
    return (
      Math.round(
        treasuryCommitments
          .filter((cm) => !cm.isPaid)
          .reduce((sum, cm) => sum + (Number(cm.amountUSD) || 0), 0) * 100
      ) / 100
    );
  }, [treasuryCommitments]);

  const pendingCommitmentsBs = pendingCommitmentsUSD * settings.bcvRate;
  const projectedFreeBalanceUSD =
    Math.round((totalLiquidityUSD - pendingCommitmentsUSD) * 100) / 100;
  const projectedFreeBalanceBs = projectedFreeBalanceUSD * settings.bcvRate;

  // =========================================================================
  // TREASURY DEBTS & DEBT PAYMENT PLANNING
  // =========================================================================
  const debtCategories = useMemo<string[]>(() => {
    const result: string[] = [];
    const seen = new Set<string>();
    const addUnique = (raw?: string) => {
      const cleaned = (raw || '').trim().replace(/\s+/g, ' ');
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      result.push(cleaned);
    };
    customDebtCategories.forEach(addUnique);
    treasuryDebts.forEach((d) => addUnique(d.category));
    if (result.length === 0) {
      DEFAULT_DEBT_CATEGORIES.forEach(addUnique);
    }
    return result;
  }, [customDebtCategories, treasuryDebts]);

  const addDebtCategory = (name: string): { added: boolean; category: string } => {
    const cleaned = (name || '').trim().replace(/\s+/g, ' ');
    if (!cleaned) return { added: false, category: '' };
    const existing = debtCategories.find((c) => c.toLowerCase() === cleaned.toLowerCase());
    if (existing) return { added: false, category: existing };
    setCustomDebtCategories((prev) => {
      const next = [...prev, cleaned];
      try {
        safeSetStorageItem(STORAGE_KEYS.DEBT_CATEGORIES, JSON.stringify(next));
      } catch {}
      return next;
    });
    return { added: true, category: cleaned };
  };

  const renameDebtCategory = (
    oldName: string,
    newName: string
  ): { renamed: boolean; updatedCount: number; newCategory?: string } => {
    const oldClean = (oldName || '').trim();
    const newClean = (newName || '').trim().replace(/\s+/g, ' ');
    if (!oldClean || !newClean || oldClean.toLowerCase() === newClean.toLowerCase()) {
      return { renamed: false, updatedCount: 0 };
    }

    setCustomDebtCategories((prev) => {
      const seen = new Set<string>();
      const next: string[] = [];
      const source = prev.length > 0 ? prev : [...DEFAULT_DEBT_CATEGORIES];
      source.forEach((cat) => {
        const replaced = cat.toLowerCase() === oldClean.toLowerCase() ? newClean : cat;
        const key = replaced.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          next.push(replaced);
        }
      });
      if (!seen.has(newClean.toLowerCase())) {
        next.push(newClean);
      }
      try {
        safeSetStorageItem(STORAGE_KEYS.DEBT_CATEGORIES, JSON.stringify(next));
      } catch {}
      return next;
    });

    const now = new Date().toISOString();
    let updatedCount = 0;
    const touchedDebts: TreasuryDebt[] = [];
    const nextDebts = treasuryDebtsRef.current.map((debt) => {
      if ((debt.category || '').trim().toLowerCase() !== oldClean.toLowerCase()) return debt;
      updatedCount += 1;
      const updated: TreasuryDebt = {
        ...debt,
        category: newClean,
        updatedAt: now,
      };
      touchedDebts.push(updated);
      return updated;
    });

    if (touchedDebts.length > 0) {
      treasuryDebtsRef.current = nextDebts;
      setTreasuryDebts(nextDebts);
      try {
        safeSetStorageItem(STORAGE_KEYS.TREASURY_DEBTS, JSON.stringify(nextDebts));
      } catch {}
      touchedDebts.forEach((d) => {
        pendingSyncTreasuryDebtIdsRef.current.add(d.id);
        syncTreasuryDebtToFirestore(d)
          .then(() => pendingSyncTreasuryDebtIdsRef.current.delete(d.id))
          .catch(() => {});
      });
    }

    return { renamed: true, updatedCount, newCategory: newClean };
  };

  const deleteDebtCategory = (name: string) => {
    const target = (name || '').trim().toLowerCase();
    if (!target) return;
    setCustomDebtCategories((prev) => {
      const next = prev.filter((c) => c.trim().toLowerCase() !== target);
      const safeNext = next.length > 0 ? next : ['Otras Deudas'];
      try {
        safeSetStorageItem(STORAGE_KEYS.DEBT_CATEGORIES, JSON.stringify(safeNext));
      } catch {}
      return safeNext;
    });
  };

  const nextDebtNumber = (): string => {
    const year = new Date().getFullYear();
    const prefix = `DEU-${year}-`;
    let maxNum = 0;
    treasuryDebtsRef.current.forEach((d) => {
      if (d.debtNumber?.startsWith(prefix)) {
        const n = parseInt(d.debtNumber.slice(prefix.length), 10);
        if (!Number.isNaN(n) && n > maxNum) maxNum = n;
      }
    });
    return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
  };

  const addTreasuryDebt: AppContextType['addTreasuryDebt'] = (data) => {
    const now = new Date().toISOString();
    const totalAmountUSD = Math.round(Math.max(0, Number(data.totalAmountUSD) || 0) * 100) / 100;
    const paidAmountUSD =
      Math.round(
        Math.min(totalAmountUSD, Math.max(0, Number(data.initialPaidUSD) || 0)) * 100
      ) / 100;
    const remainingAmountUSD = Math.round(Math.max(0, totalAmountUSD - paidAmountUSD) * 100) / 100;
    const cleanedCategory = (data.category || '').trim() || 'Otras Deudas';
    addDebtCategory(cleanedCategory);

    const status: DebtStatus =
      remainingAmountUSD <= 0.009
        ? 'PAGADA'
        : data.paymentPlan && data.paymentPlan.installments.length > 0
          ? 'EN_PLAN'
          : 'ACTIVA';

    const newDebt: TreasuryDebt = {
      id: `deu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      debtNumber: nextDebtNumber(),
      title: data.title.trim(),
      creditor: data.creditor.trim() || 'Acreedor general',
      category: cleanedCategory,
      priority: data.priority || 'MEDIA',
      totalAmountUSD,
      paidAmountUSD,
      remainingAmountUSD,
      status,
      startDate: data.startDate || now.split('T')[0],
      dueDate: data.dueDate || undefined,
      paymentPlan: data.paymentPlan,
      payments: [],
      isPersonalOwnerLoan: data.isPersonalOwnerLoan || undefined,
      linkedPersonalAccountId: data.linkedPersonalAccountId || undefined,
      linkedPersonalAccountName: data.linkedPersonalAccountName || undefined,
      notes: data.notes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    pendingSyncTreasuryDebtIdsRef.current.add(newDebt.id);
    const nextList = [newDebt, ...treasuryDebtsRef.current];
    treasuryDebtsRef.current = nextList;
    setTreasuryDebts(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_DEBTS, JSON.stringify(nextList));
    } catch {}
    syncTreasuryDebtToFirestore(newDebt)
      .then(() => pendingSyncTreasuryDebtIdsRef.current.delete(newDebt.id))
      .catch(() => {});

    return newDebt;
  };

  const updateTreasuryDebt: AppContextType['updateTreasuryDebt'] = (id, updates) => {
    const existing = treasuryDebtsRef.current.find((d) => d.id === id);
    if (!existing) return null;

    if (updates.category) {
      addDebtCategory(updates.category);
    }

    const totalAmountUSD =
      updates.totalAmountUSD !== undefined
        ? Math.round(Math.max(0, Number(updates.totalAmountUSD) || 0) * 100) / 100
        : existing.totalAmountUSD;
    const paidAmountUSD =
      updates.paidAmountUSD !== undefined
        ? Math.round(Math.max(0, Number(updates.paidAmountUSD) || 0) * 100) / 100
        : existing.paidAmountUSD;
    const remainingAmountUSD = Math.round(Math.max(0, totalAmountUSD - paidAmountUSD) * 100) / 100;

    const effectivePlan =
      updates.paymentPlan !== undefined ? updates.paymentPlan : existing.paymentPlan;
    const computedStatus: DebtStatus =
      remainingAmountUSD <= 0.009
        ? 'PAGADA'
        : effectivePlan && effectivePlan.installments.length > 0
          ? 'EN_PLAN'
          : 'ACTIVA';

    const updatedDebt: TreasuryDebt = {
      ...existing,
      ...updates,
      title: updates.title !== undefined ? updates.title.trim() : existing.title,
      creditor: updates.creditor !== undefined ? updates.creditor.trim() : existing.creditor,
      category: updates.category !== undefined ? updates.category.trim() : existing.category,
      totalAmountUSD,
      paidAmountUSD,
      remainingAmountUSD,
      status: updates.status || computedStatus,
      updatedAt: new Date().toISOString(),
    };

    pendingSyncTreasuryDebtIdsRef.current.add(updatedDebt.id);
    const nextList = treasuryDebtsRef.current.map((d) => (d.id === id ? updatedDebt : d));
    treasuryDebtsRef.current = nextList;
    setTreasuryDebts(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_DEBTS, JSON.stringify(nextList));
    } catch {}
    syncTreasuryDebtToFirestore(updatedDebt)
      .then(() => pendingSyncTreasuryDebtIdsRef.current.delete(updatedDebt.id))
      .catch(() => {});

    return updatedDebt;
  };

  const deleteTreasuryDebt = (id: string) => {
    recordDeleted('treasuryDebts', [id]);
    removeTreasuryDebtFromFirestore(id).catch(() => {});
    const nextList = treasuryDebtsRef.current.filter((d) => d.id !== id);
    treasuryDebtsRef.current = nextList;
    setTreasuryDebts(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_DEBTS, JSON.stringify(nextList));
    } catch {}
  };

  const saveDebtPaymentPlan: AppContextType['saveDebtPaymentPlan'] = (debtId, plan) => {
    const existing = treasuryDebtsRef.current.find((d) => d.id === debtId);
    if (!existing) return null;

    const sortedInstallments = [...(plan.installments || [])]
      .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''))
      .map((inst, idx) => ({
        ...inst,
        number: idx + 1,
        amountUSD: Math.round(Math.max(0, Number(inst.amountUSD) || 0) * 100) / 100,
      }));

    const lastDueDate =
      sortedInstallments.length > 0
        ? sortedInstallments[sortedInstallments.length - 1].dueDate
        : existing.dueDate;

    const normalizedPlan: DebtPaymentPlan = {
      ...plan,
      installmentsCount: sortedInstallments.length,
      installments: sortedInstallments,
      updatedAt: new Date().toISOString(),
    };

    return updateTreasuryDebt(debtId, {
      paymentPlan: normalizedPlan,
      dueDate: lastDueDate || existing.dueDate,
      status:
        existing.remainingAmountUSD <= 0.009
          ? 'PAGADA'
          : sortedInstallments.length > 0
            ? 'EN_PLAN'
            : 'ACTIVA',
    });
  };

  const recordDebtPayment: AppContextType['recordDebtPayment'] = (debtId, data) => {
    const debt = treasuryDebtsRef.current.find((d) => d.id === debtId);
    const account = treasuryAccountsRef.current.find((a) => a.id === data.accountId);
    if (!debt || !account) return null;

    const rate =
      Number(data.bcvRate) > 0 ? Number(data.bcvRate) : settingsRef.current.bcvRate || 1;
    const rawInput = Math.max(0, Number(data.amountInput) || 0);
    if (rawInput <= 0) return null;

    const effectiveCurrency = data.inputCurrency || account.currency;
    const amountUSD =
      effectiveCurrency === 'BS'
        ? Math.round((rawInput / rate) * 100) / 100
        : Math.round(rawInput * 100) / 100;
    const amountBs =
      effectiveCurrency === 'BS'
        ? Math.round(rawInput * 100) / 100
        : Math.round(amountUSD * rate * 100) / 100;

    if (amountUSD <= 0) return null;

    const explicitNativeDelta =
      account.currency === 'BS' && effectiveCurrency === 'BS'
        ? -Math.round(rawInput * 100) / 100
        : account.currency !== 'BS' && effectiveCurrency !== 'BS'
          ? -Math.round(rawInput * 100) / 100
          : undefined;

    // 1. Deduct from selected Treasury Account
    const updatedAccount = applyAccountDelta(account, -amountUSD, rate, explicitNativeDelta);

    const now = new Date().toISOString();
    const payDate = data.date || now.split('T')[0];
    const movementId = `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const matchedInstallment = data.installmentId
      ? debt.paymentPlan?.installments.find((inst) => inst.id === data.installmentId)
      : undefined;

    const descriptionText = matchedInstallment
      ? `Pago Deuda (${debt.debtNumber}): ${debt.title} · Cuota #${matchedInstallment.number}`
      : `Abono a Deuda (${debt.debtNumber}): ${debt.title}`;

    // 2. Optionally mirror into Gastos del Negocio
    let createdExpense: BusinessExpense | undefined;
    if (data.syncToExpense) {
      const mapped = mapAccountToExpensePayment(account);
      createdExpense = addExpense({
        date: payDate,
        category: `Pago de Deuda · ${debt.category}`,
        description: descriptionText,
        beneficiary: debt.creditor || undefined,
        amountUSD,
        amountBs,
        bcvRate: rate,
        paymentCurrencyType: mapped.currencyType,
        paymentMethod: mapped.method,
        reference: data.reference?.trim() || undefined,
        notes: data.notes?.trim() || undefined,
        treasuryAccountId: account.id,
        treasuryAccountName: account.name,
        treasuryMovementId: movementId,
        skipTreasuryDeduction: true,
        skipCommitmentDeduction: true,
      });
    }

    // 3. Create TreasuryMovement
    const newMovement: TreasuryMovement = {
      id: movementId,
      movementNumber: nextMovementNumber(),
      date: payDate,
      type: 'PAGO_PLANIFICADO',
      accountId: account.id,
      accountName: account.name,
      accountGroup: account.group,
      category: `Deuda · ${debt.category}`,
      description: descriptionText,
      amountUSD,
      bcvRate: rate,
      amountBs,
      reference: data.reference?.trim() || undefined,
      expenseId: createdExpense?.id,
      debtId: debt.id,
      notes: data.notes?.trim() || (debt.creditor ? `Acreedor: ${debt.creditor}` : undefined),
      createdAt: now,
      updatedAt: now,
    };

    pendingSyncTreasuryMovementIdsRef.current.add(newMovement.id);
    const nextMovements = [newMovement, ...treasuryMovementsRef.current].sort(
      (a, b) =>
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}
    syncTreasuryMovementToFirestore(newMovement)
      .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(newMovement.id))
      .catch(() => {});

    // 4. Update linked commitment if this installment had been scheduled
    if (matchedInstallment?.linkedCommitmentId) {
      const linkedCm = treasuryCommitmentsRef.current.find(
        (c) => c.id === matchedInstallment.linkedCommitmentId
      );
      if (linkedCm && !linkedCm.isPaid) {
        updateTreasuryCommitment(linkedCm.id, {
          isPaid: true,
          paidAt: now,
          paidAccountId: account.id,
          paidAccountName: account.name,
          reservedUSD: linkedCm.amountUSD,
        });
      }
    }

    // 5. Update Debt record
    const paymentRecord: DebtPaymentRecord = {
      id: `dpay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: payDate,
      amountUSD,
      amountBs,
      bcvRate: rate,
      accountId: account.id,
      accountName: account.name,
      reference: data.reference?.trim() || undefined,
      notes: data.notes?.trim() || undefined,
      installmentId: matchedInstallment?.id,
      installmentNumber: matchedInstallment?.number,
      treasuryMovementId: newMovement.id,
      createdAt: now,
    };

    const nextPaidUSD =
      Math.round(((Number(debt.paidAmountUSD) || 0) + amountUSD) * 100) / 100;
    const nextRemainingUSD =
      Math.round(Math.max(0, (Number(debt.totalAmountUSD) || 0) - nextPaidUSD) * 100) / 100;

    let nextPlan = debt.paymentPlan;
    if (nextPlan && matchedInstallment) {
      nextPlan = {
        ...nextPlan,
        installments: nextPlan.installments.map((inst) =>
          inst.id === matchedInstallment.id
            ? {
                ...inst,
                status: 'PAGADA' as const,
                paidAt: now,
                paidAccountId: account.id,
                paidAccountName: account.name,
                reference: data.reference?.trim() || undefined,
              }
            : inst
        ),
        updatedAt: now,
      };
    }

    const updatedDebt = updateTreasuryDebt(debt.id, {
      paidAmountUSD: nextPaidUSD,
      remainingAmountUSD: nextRemainingUSD,
      paymentPlan: nextPlan,
      payments: [paymentRecord, ...(debt.payments || [])],
      status:
        nextRemainingUSD <= 0.009
          ? 'PAGADA'
          : nextPlan && nextPlan.installments.length > 0
            ? 'EN_PLAN'
            : 'ACTIVA',
    });

    // 6. If this debt originated from a Personal Account (owner loan), automatically credit back the linked Personal Account!
    let personalCreditAccount: TreasuryAccount | undefined;
    let personalCreditMovement: TreasuryMovement | undefined;
    const targetPersonalAcc = debt.linkedPersonalAccountId
      ? treasuryAccountsRef.current.find(
          (a) => a.id === debt.linkedPersonalAccountId && a.isPersonalAccount
        )
      : undefined;
    if (targetPersonalAcc) {
      const explicitPersonalNativeDelta =
        targetPersonalAcc.currency === 'BS' ? amountBs : amountUSD;
      personalCreditAccount = applyAccountDelta(
        targetPersonalAcc,
        amountUSD,
        rate,
        explicitPersonalNativeDelta
      );
      const personalMovId = `pmov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      personalCreditMovement = {
        id: personalMovId,
        movementNumber: nextMovementNumber(),
        date: payDate,
        type: 'INGRESO',
        accountId: targetPersonalAcc.id,
        accountName: targetPersonalAcc.name,
        accountGroup: targetPersonalAcc.group,
        category: 'Cobro de Deuda del Negocio',
        description: `Reembolso ${debt.debtNumber}: ${debt.title}`,
        amountUSD,
        bcvRate: rate,
        amountBs,
        reference: data.reference?.trim() || undefined,
        debtId: debt.id,
        linkedDebtId: debt.id,
        linkedMovementId: newMovement.id,
        counterpartyAccountId: account.id,
        counterpartyAccountName: account.name,
        isPersonalMovement: true,
        personalMovementKind: 'COBRO_DEUDA_NEGOCIO',
        notes: data.notes?.trim() || `Pagado desde ${account.name}`,
        createdAt: now,
        updatedAt: now,
      };
      pendingSyncTreasuryMovementIdsRef.current.add(personalCreditMovement.id);
      const withPersonalMov = [personalCreditMovement, ...treasuryMovementsRef.current].sort(
        (a, b) =>
          (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
          (b.createdAt || '').localeCompare(a.createdAt || '')
      );
      treasuryMovementsRef.current = withPersonalMov;
      setTreasuryMovements(withPersonalMov);
      try {
        safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(withPersonalMov));
      } catch {}
      syncTreasuryMovementToFirestore(personalCreditMovement)
        .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(personalCreditMovement!.id))
        .catch(() => {});
    }

    return {
      debt: updatedDebt || debt,
      payment: paymentRecord,
      movement: newMovement,
      account: updatedAccount,
      personalCreditAccount,
      personalCreditMovement,
      expense: createdExpense,
    };
  };

  // =========================================================================
  // PERSONAL OWNER ACCOUNTS & OWNER DEBT WORKFLOWS
  // =========================================================================
  const recordPersonalPayrollPayment: AppContextType['recordPersonalPayrollPayment'] = (data) => {
    const sourceAccount = treasuryAccountsRef.current.find(
      (a) => a.id === data.sourceAccountId && !a.isPersonalAccount
    );
    const targetPersonalAcc = treasuryAccountsRef.current.find(
      (a) => a.id === data.targetPersonalAccountId && a.isPersonalAccount
    );
    if (!sourceAccount || !targetPersonalAcc) return null;

    const rate =
      Number(data.bcvRate) > 0 ? Number(data.bcvRate) : settingsRef.current.bcvRate || 1;
    const rawInput = Math.max(0, Number(data.amountInput) || 0);
    if (rawInput <= 0) return null;

    const effectiveCurrency = data.inputCurrency || sourceAccount.currency;
    const amountUSD =
      effectiveCurrency === 'BS'
        ? Math.round((rawInput / rate) * 100) / 100
        : Math.round(rawInput * 100) / 100;
    const amountBs =
      effectiveCurrency === 'BS'
        ? Math.round(rawInput * 100) / 100
        : Math.round(amountUSD * rate * 100) / 100;
    if (amountUSD <= 0) return null;

    const now = new Date().toISOString();
    const payDate = data.date || now.split('T')[0];

    // 1. Deduct from Business Treasury account
    const sourceNativeDelta =
      sourceAccount.currency === 'BS' ? -amountBs : -amountUSD;
    const updatedSource = applyAccountDelta(sourceAccount, -amountUSD, rate, sourceNativeDelta);

    // 2. Credit Personal Account
    const freshTarget =
      treasuryAccountsRef.current.find((a) => a.id === targetPersonalAcc.id) || targetPersonalAcc;
    const targetNativeDelta =
      freshTarget.currency === 'BS' ? amountBs : amountUSD;
    const updatedPersonal = applyAccountDelta(freshTarget, amountUSD, rate, targetNativeDelta);

    const linkedCommitment = data.commitmentId
      ? treasuryCommitmentsRef.current.find((c) => c.id === data.commitmentId)
      : undefined;
    const descText =
      data.description?.trim() ||
      linkedCommitment?.title ||
      `Pago de Nómina / Sueldo (${freshTarget.ownerName || freshTarget.name})`;

    // 3. Handle optional commitment settlement/advance
    let updatedCommitment: TreasuryCommitment | undefined;
    if (linkedCommitment && !linkedCommitment.isPaid) {
      if (amountUSD >= (Number(linkedCommitment.amountUSD) || 0) - 0.01) {
        updatedCommitment =
          updateTreasuryCommitment(linkedCommitment.id, {
            isPaid: true,
            paidAt: now,
            paidAccountId: sourceAccount.id,
            paidAccountName: sourceAccount.name,
            reservedUSD: linkedCommitment.amountUSD,
          }) || undefined;
        if (linkedCommitment.recurrenceGroupId && linkedCommitment.recurrenceActive !== false) {
          syncRecurringCommitments({ targetGroupId: linkedCommitment.recurrenceGroupId });
        }
      } else {
        updatedCommitment =
          adjustCommitmentForSalaryAdvance(linkedCommitment.id, amountUSD)?.commitment;
      }
    }

    const businessMovId = `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const personalMovId = `pmov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // 4. Optionally mirror into Gastos del Negocio (no double treasury deduction)
    let createdExpense: BusinessExpense | undefined;
    if (data.syncToExpense !== false) {
      const mapped = mapAccountToExpensePayment(sourceAccount);
      createdExpense = addExpense({
        date: payDate,
        category: 'Sueldos y Nómina',
        description: descText,
        beneficiary: freshTarget.ownerName || freshTarget.name,
        amountUSD,
        amountBs,
        bcvRate: rate,
        paymentCurrencyType: mapped.currencyType,
        paymentMethod: mapped.method,
        reference: data.reference?.trim() || undefined,
        notes: data.notes?.trim() || `Transferido a Cuenta Personal (${freshTarget.name})`,
        treasuryAccountId: sourceAccount.id,
        treasuryAccountName: sourceAccount.name,
        treasuryMovementId: businessMovId,
        skipTreasuryDeduction: true,
        skipCommitmentDeduction: true,
      });
    }

    // 5. Create Business Movement + Personal Movement
    const baseNum = nextMovementNumber();
    const businessMovement: TreasuryMovement = {
      id: businessMovId,
      movementNumber: baseNum,
      date: payDate,
      type: linkedCommitment ? 'PAGO_PLANIFICADO' : 'GASTO',
      accountId: sourceAccount.id,
      accountName: sourceAccount.name,
      accountGroup: sourceAccount.group,
      category: 'Nómina/Sueldos',
      description: descText,
      amountUSD,
      bcvRate: rate,
      amountBs,
      reference: data.reference?.trim() || undefined,
      commitmentId: linkedCommitment?.id,
      expenseId: createdExpense?.id,
      linkedMovementId: personalMovId,
      counterpartyAccountId: freshTarget.id,
      counterpartyAccountName: `${freshTarget.name} (Personal)`,
      notes: data.notes?.trim() || `Pago de sueldo a cuenta personal`,
      createdAt: now,
      updatedAt: now,
    };

    const personalMovement: TreasuryMovement = {
      id: personalMovId,
      movementNumber: `${baseNum}-P`,
      date: payDate,
      type: 'INGRESO',
      accountId: freshTarget.id,
      accountName: freshTarget.name,
      accountGroup: freshTarget.group,
      category: 'Cobro de Sueldo / Nómina',
      description: descText,
      amountUSD,
      bcvRate: rate,
      amountBs,
      reference: data.reference?.trim() || undefined,
      commitmentId: linkedCommitment?.id,
      expenseId: createdExpense?.id,
      linkedMovementId: businessMovId,
      counterpartyAccountId: sourceAccount.id,
      counterpartyAccountName: sourceAccount.name,
      isPersonalMovement: true,
      personalMovementKind: 'NOMINA_RECIBIDA',
      notes: data.notes?.trim() || `Recibido desde ${sourceAccount.name}`,
      createdAt: now,
      updatedAt: now,
    };

    pendingSyncTreasuryMovementIdsRef.current.add(businessMovement.id);
    pendingSyncTreasuryMovementIdsRef.current.add(personalMovement.id);
    const nextMovements = [
      personalMovement,
      businessMovement,
      ...treasuryMovementsRef.current,
    ].sort(
      (a, b) =>
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}
    syncTreasuryMovementToFirestore(businessMovement)
      .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(businessMovement.id))
      .catch(() => {});
    syncTreasuryMovementToFirestore(personalMovement)
      .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(personalMovement.id))
      .catch(() => {});

    return {
      businessMovement,
      personalMovement,
      sourceAccount: updatedSource,
      personalAccount: updatedPersonal,
      expense: createdExpense,
      updatedCommitment,
    };
  };

  const updatePersonalPayrollPayment: AppContextType['updatePersonalPayrollPayment'] = (
    personalMovementId,
    data
  ) => {
    const existingPersonal = treasuryMovementsRef.current.find(
      (m) => m.id === personalMovementId && m.isPersonalMovement
    );
    if (!existingPersonal) return null;

    const targetSourceAcc = treasuryAccountsRef.current.find(
      (a) => a.id === data.sourceAccountId && !a.isPersonalAccount
    );
    const targetPersonalAcc = treasuryAccountsRef.current.find(
      (a) => a.id === data.targetPersonalAccountId && a.isPersonalAccount
    );
    if (!targetPersonalAcc) return null;

    const existingBusiness = existingPersonal.linkedMovementId
      ? treasuryMovementsRef.current.find((m) => m.id === existingPersonal.linkedMovementId)
      : undefined;

    if (existingBusiness && !targetSourceAcc) return null;

    const rate =
      Number(data.bcvRate) > 0
        ? Number(data.bcvRate)
        : existingPersonal.bcvRate || settingsRef.current.bcvRate || 1;
    const rawInput = Math.max(0, Number(data.amountInput) || 0);
    if (rawInput <= 0) return null;

    const effectiveCurrency = data.inputCurrency || targetSourceAcc?.currency || targetPersonalAcc.currency;
    const newAmountUSD =
      effectiveCurrency === 'BS'
        ? Math.round((rawInput / rate) * 100) / 100
        : Math.round(rawInput * 100) / 100;
    const newAmountBs =
      effectiveCurrency === 'BS'
        ? Math.round(rawInput * 100) / 100
        : Math.round(newAmountUSD * rate * 100) / 100;
    if (newAmountUSD <= 0) return null;

    const now = new Date().toISOString();
    const payDate = data.date || existingPersonal.date || now.split('T')[0];

    // 1. Revert old impact on Personal Account and apply new impact
    const oldPersonalAcc = treasuryAccountsRef.current.find(
      (a) => a.id === existingPersonal.accountId
    );
    if (oldPersonalAcc) {
      const oldRate = existingPersonal.bcvRate || rate;
      const oldNative =
        oldPersonalAcc.currency === 'BS' && Number(existingPersonal.amountBs) > 0
          ? Number(existingPersonal.amountBs)
          : Number(existingPersonal.amountUSD) || 0;
      applyAccountDelta(
        oldPersonalAcc,
        -(Number(existingPersonal.amountUSD) || 0),
        oldRate,
        -oldNative
      );
    }
    const freshTargetPersonal =
      treasuryAccountsRef.current.find((a) => a.id === targetPersonalAcc.id) || targetPersonalAcc;
    const newPersonalNative =
      freshTargetPersonal.currency === 'BS' ? newAmountBs : newAmountUSD;
    const updatedPersonalAcc = applyAccountDelta(
      freshTargetPersonal,
      newAmountUSD,
      rate,
      newPersonalNative
    );

    // 2. Revert old impact on Business Source Account and apply new impact (if paired movement exists)
    let updatedSourceAcc: TreasuryAccount | undefined = targetSourceAcc;
    if (existingBusiness && targetSourceAcc) {
      const oldBizPending = isPendingTreasurySettlement(existingBusiness);
      if (!oldBizPending) {
        const oldSourceAcc = treasuryAccountsRef.current.find(
          (a) => a.id === existingBusiness.accountId
        );
        if (oldSourceAcc) {
          const oldBizRate = existingBusiness.bcvRate || rate;
          const oldBizNative =
            oldSourceAcc.currency === 'BS' && Number(existingBusiness.amountBs) > 0
              ? Number(existingBusiness.amountBs)
              : Number(existingBusiness.amountUSD) || 0;
          applyAccountDelta(
            oldSourceAcc,
            Number(existingBusiness.amountUSD) || 0,
            oldBizRate,
            oldBizNative
          );
        }
        const freshSourceAcc =
          treasuryAccountsRef.current.find((a) => a.id === targetSourceAcc.id) || targetSourceAcc;
        const newSourceNative =
          freshSourceAcc.currency === 'BS' ? -newAmountBs : -newAmountUSD;
        updatedSourceAcc = applyAccountDelta(
          freshSourceAcc,
          -newAmountUSD,
          rate,
          newSourceNative
        );
      }
    }

    const descText =
      data.description?.trim() ||
      existingPersonal.description ||
      `Pago de Nómina / Sueldo (${updatedPersonalAcc.ownerName || updatedPersonalAcc.name})`;

    // 3. Synchronize linked BusinessExpense
    const linkedExpId = existingPersonal.expenseId || existingBusiness?.expenseId;
    const existingExp = linkedExpId
      ? expensesRef.current.find((ex) => ex.id === linkedExpId)
      : undefined;
    let finalExpense: BusinessExpense | undefined = existingExp;
    let nextExpenseId: string | undefined = existingExp?.id;

    if (existingExp && data.syncToExpense === false) {
      recordDeleted('expenses', [existingExp.id]);
      removeExpenseFromFirestore(existingExp.id).catch(() => {});
      const nextExpList = expensesRef.current.filter((ex) => ex.id !== existingExp.id);
      expensesRef.current = nextExpList;
      setExpenses(nextExpList);
      try {
        safeSetStorageItem(STORAGE_KEYS.EXPENSES, JSON.stringify(nextExpList));
      } catch {}
      finalExpense = undefined;
      nextExpenseId = undefined;
    } else if (existingExp && data.syncToExpense !== false && updatedSourceAcc) {
      const mapped = mapAccountToExpensePayment(updatedSourceAcc);
      const syncedExp: BusinessExpense = {
        ...existingExp,
        date: payDate,
        description: descText,
        beneficiary: updatedPersonalAcc.ownerName || updatedPersonalAcc.name,
        amountUSD: newAmountUSD,
        amountBs: newAmountBs,
        bcvRate: rate,
        paymentCurrencyType: mapped.currencyType,
        paymentMethod: mapped.method,
        reference: data.reference?.trim() || undefined,
        notes: data.notes?.trim() || existingExp.notes,
        treasuryAccountId: updatedSourceAcc.id,
        treasuryAccountName: updatedSourceAcc.name,
        updatedAt: now,
      };
      pendingSyncExpenseIdsRef.current.add(syncedExp.id);
      const nextExpList = expensesRef.current.map((ex) =>
        ex.id === syncedExp.id ? syncedExp : ex
      );
      expensesRef.current = nextExpList;
      setExpenses(nextExpList);
      try {
        safeSetStorageItem(STORAGE_KEYS.EXPENSES, JSON.stringify(nextExpList));
      } catch {}
      syncExpenseToFirestore(syncedExp)
        .then(() => pendingSyncExpenseIdsRef.current.delete(syncedExp.id))
        .catch(() => {});
      finalExpense = syncedExp;
      nextExpenseId = syncedExp.id;
    } else if (!existingExp && data.syncToExpense === true && updatedSourceAcc) {
      const mapped = mapAccountToExpensePayment(updatedSourceAcc);
      finalExpense = addExpense({
        date: payDate,
        category: 'Sueldos y Nómina',
        description: descText,
        beneficiary: updatedPersonalAcc.ownerName || updatedPersonalAcc.name,
        amountUSD: newAmountUSD,
        amountBs: newAmountBs,
        bcvRate: rate,
        paymentCurrencyType: mapped.currencyType,
        paymentMethod: mapped.method,
        reference: data.reference?.trim() || undefined,
        notes: data.notes?.trim() || `Transferido a Cuenta Personal (${updatedPersonalAcc.name})`,
        treasuryAccountId: updatedSourceAcc.id,
        treasuryAccountName: updatedSourceAcc.name,
        treasuryMovementId: existingBusiness?.id,
        skipTreasuryDeduction: true,
        skipCommitmentDeduction: true,
      });
      nextExpenseId = finalExpense.id;
    }

    // 4. Update paired Business & Personal Movements
    const updatedPersonalMov: TreasuryMovement = {
      ...existingPersonal,
      date: payDate,
      accountId: updatedPersonalAcc.id,
      accountName: updatedPersonalAcc.name,
      accountGroup: updatedPersonalAcc.group,
      description: descText,
      amountUSD: newAmountUSD,
      bcvRate: rate,
      amountBs: newAmountBs,
      reference: data.reference?.trim() || undefined,
      expenseId: nextExpenseId,
      counterpartyAccountId: updatedSourceAcc?.id || existingPersonal.counterpartyAccountId,
      counterpartyAccountName: updatedSourceAcc?.name || existingPersonal.counterpartyAccountName,
      notes:
        data.notes?.trim() ||
        (updatedSourceAcc ? `Recibido desde ${updatedSourceAcc.name}` : existingPersonal.notes),
      updatedAt: now,
    };

    const updatedBusinessMov: TreasuryMovement | undefined =
      existingBusiness && updatedSourceAcc
        ? {
            ...existingBusiness,
            date: payDate,
            accountId: updatedSourceAcc.id,
            accountName: updatedSourceAcc.name,
            accountGroup: updatedSourceAcc.group,
            description: descText,
            amountUSD: newAmountUSD,
            bcvRate: rate,
            amountBs: newAmountBs,
            reference: data.reference?.trim() || undefined,
            expenseId: nextExpenseId,
            counterpartyAccountId: updatedPersonalAcc.id,
            counterpartyAccountName: `${updatedPersonalAcc.name} (Personal)`,
            notes: data.notes?.trim() || existingBusiness.notes,
            updatedAt: now,
          }
        : undefined;

    pendingSyncTreasuryMovementIdsRef.current.add(updatedPersonalMov.id);
    if (updatedBusinessMov) {
      pendingSyncTreasuryMovementIdsRef.current.add(updatedBusinessMov.id);
    }

    const nextMovements = treasuryMovementsRef.current
      .map((m) => {
        if (m.id === updatedPersonalMov.id) return updatedPersonalMov;
        if (updatedBusinessMov && m.id === updatedBusinessMov.id) return updatedBusinessMov;
        return m;
      })
      .sort(
        (a, b) =>
          (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
          (b.createdAt || '').localeCompare(a.createdAt || '')
      );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}
    syncTreasuryMovementToFirestore(updatedPersonalMov)
      .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(updatedPersonalMov.id))
      .catch(() => {});
    if (updatedBusinessMov) {
      syncTreasuryMovementToFirestore(updatedBusinessMov)
        .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(updatedBusinessMov.id))
        .catch(() => {});
    }

    // 5. Keep linked Commitment paid metadata synchronized
    if (existingPersonal.commitmentId && updatedSourceAcc) {
      const linkedCmt = treasuryCommitmentsRef.current.find(
        (c) => c.id === existingPersonal.commitmentId
      );
      if (linkedCmt && linkedCmt.isPaid) {
        const syncAmt = (Number(linkedCmt.advancesTotalUSD) || 0) <= 0.009;
        updateTreasuryCommitment(linkedCmt.id, {
          paidAccountId: updatedSourceAcc.id,
          paidAccountName: updatedSourceAcc.name,
          paidAt: payDate,
          ...(syncAmt
            ? {
                amountUSD: newAmountUSD,
                originalAmountUSD: newAmountUSD,
                amountBs: newAmountBs,
                bcvRate: rate,
                reservedUSD: newAmountUSD,
              }
            : {}),
        });
      }
    }

    return {
      personalMovement: updatedPersonalMov,
      businessMovement: updatedBusinessMov,
      sourceAccount: updatedSourceAcc,
      personalAccount: updatedPersonalAcc,
      expense: finalExpense,
    };
  };

  const recordBusinessPaymentFromPersonalAccount: AppContextType['recordBusinessPaymentFromPersonalAccount'] =
    (data) => {
      const personalAccount = treasuryAccountsRef.current.find(
        (a) => a.id === data.personalAccountId && a.isPersonalAccount
      );
      if (!personalAccount) return null;

      const rate =
        Number(data.bcvRate) > 0 ? Number(data.bcvRate) : settingsRef.current.bcvRate || 1;
      const rawInput = Math.max(0, Number(data.amountInput) || 0);
      if (rawInput <= 0 || !data.concept.trim()) return null;

      const effectiveCurrency = data.inputCurrency || personalAccount.currency;
      const amountUSD =
        effectiveCurrency === 'BS'
          ? Math.round((rawInput / rate) * 100) / 100
          : Math.round(rawInput * 100) / 100;
      const amountBs =
        effectiveCurrency === 'BS'
          ? Math.round(rawInput * 100) / 100
          : Math.round(amountUSD * rate * 100) / 100;
      if (amountUSD <= 0) return null;

      const now = new Date().toISOString();
      const payDate = data.date || now.split('T')[0];

      // 1. Deduct from Personal Account ONLY (Business Treasury accounts untouched)
      const personalNativeDelta =
        personalAccount.currency === 'BS' ? -amountBs : -amountUSD;
      const updatedPersonal = applyAccountDelta(
        personalAccount,
        -amountUSD,
        rate,
        personalNativeDelta
      );

      // 2. Register or add onto Business Debt owed to Owner / Personal Account
      let resultingDebt: TreasuryDebt | null = null;
      const existingTargetDebt = data.targetDebtId
        ? treasuryDebtsRef.current.find(
            (d) => d.id === data.targetDebtId && d.status !== 'PAGADA'
          )
        : undefined;

      if (existingTargetDebt) {
        const nextTotal =
          Math.round(((Number(existingTargetDebt.totalAmountUSD) || 0) + amountUSD) * 100) / 100;
        const appendNote = `${payDate}: +$${amountUSD.toFixed(2)} (${data.concept.trim()}${data.payee ? ` · ${data.payee}` : ''})`;
        const combinedNotes = [existingTargetDebt.notes, appendNote].filter(Boolean).join('\n');
        resultingDebt =
          updateTreasuryDebt(existingTargetDebt.id, {
            totalAmountUSD: nextTotal,
            isPersonalOwnerLoan: true,
            linkedPersonalAccountId:
              existingTargetDebt.linkedPersonalAccountId || personalAccount.id,
            linkedPersonalAccountName:
              existingTargetDebt.linkedPersonalAccountName || personalAccount.name,
            notes: combinedNotes,
          }) || existingTargetDebt;
      } else {
        const debtNotes = [
          data.payee?.trim() ? `Pagado a: ${data.payee.trim()}` : '',
          `Cubierto desde Cuenta Personal: ${personalAccount.name}`,
          data.notes?.trim() || '',
        ]
          .filter(Boolean)
          .join(' · ');

        resultingDebt = addTreasuryDebt({
          title: data.concept.trim(),
          creditor: personalAccount.ownerName?.trim() || personalAccount.name,
          category: 'Socios / Capital',
          priority: data.debtPriority || 'ALTA',
          totalAmountUSD: amountUSD,
          initialPaidUSD: 0,
          startDate: payDate,
          dueDate: data.debtDueDate || undefined,
          isPersonalOwnerLoan: true,
          linkedPersonalAccountId: personalAccount.id,
          linkedPersonalAccountName: personalAccount.name,
          notes: debtNotes,
        });
      }

      // 3. Optionally settle or advance an existing pending business commitment (without touching business treasury)
      const linkedCommitment = data.commitmentId
        ? treasuryCommitmentsRef.current.find((c) => c.id === data.commitmentId)
        : undefined;
      let updatedCommitment: TreasuryCommitment | undefined;
      if (linkedCommitment && !linkedCommitment.isPaid) {
        if (amountUSD >= (Number(linkedCommitment.amountUSD) || 0) - 0.01) {
          updatedCommitment =
            updateTreasuryCommitment(linkedCommitment.id, {
              isPaid: true,
              paidAt: now,
              paidAccountId: personalAccount.id,
              paidAccountName: `${personalAccount.name} (Cuenta Personal)`,
              reservedUSD: linkedCommitment.amountUSD,
            }) || undefined;
          if (linkedCommitment.recurrenceGroupId && linkedCommitment.recurrenceActive !== false) {
            syncRecurringCommitments({ targetGroupId: linkedCommitment.recurrenceGroupId });
          }
        } else {
          updatedCommitment =
            adjustCommitmentForSalaryAdvance(linkedCommitment.id, amountUSD)?.commitment;
        }
      }

      // 4. Optionally mirror into Gastos del Negocio (skipTreasuryDeduction: true so business cash isn't altered)
      let createdExpense: BusinessExpense | undefined;
      if (data.syncToExpense !== false && linkedCommitment?.category !== 'PROVEEDORES') {
        const mapped = mapAccountToExpensePayment(personalAccount);
        createdExpense = addExpense({
          date: payDate,
          category: data.expenseCategory?.trim() || 'Otros Gastos',
          description: `${data.concept.trim()} (Pagado con Cuenta Personal · ${resultingDebt.debtNumber})`,
          beneficiary: data.payee?.trim() || undefined,
          amountUSD,
          amountBs,
          bcvRate: rate,
          paymentCurrencyType: mapped.currencyType,
          paymentMethod: mapped.method,
          reference: data.reference?.trim() || undefined,
          notes: `Deuda registrada a favor de ${personalAccount.name} (${resultingDebt.debtNumber})`,
          treasuryAccountId: personalAccount.id,
          treasuryAccountName: `${personalAccount.name} (Cuenta Personal)`,
          skipTreasuryDeduction: true,
          skipCommitmentDeduction: true,
        });
      }

      // 5. Record Personal Movement (PRESTAMO_A_NEGOCIO)
      const personalMovement: TreasuryMovement = {
        id: `pmov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        movementNumber: nextMovementNumber(),
        date: payDate,
        type: 'GASTO',
        accountId: personalAccount.id,
        accountName: personalAccount.name,
        accountGroup: personalAccount.group,
        category: 'Pago de Cuenta del Negocio',
        description: `${data.concept.trim()}${data.payee?.trim() ? ` · ${data.payee.trim()}` : ''}`,
        amountUSD,
        bcvRate: rate,
        amountBs,
        reference: data.reference?.trim() || undefined,
        commitmentId: linkedCommitment?.id,
        expenseId: createdExpense?.id,
        linkedDebtId: resultingDebt.id,
        debtId: resultingDebt.id,
        isPersonalMovement: true,
        personalMovementKind: 'PRESTAMO_A_NEGOCIO',
        notes: `Generó deuda ${resultingDebt.debtNumber} a favor del dueño`,
        createdAt: now,
        updatedAt: now,
      };

      pendingSyncTreasuryMovementIdsRef.current.add(personalMovement.id);
      const nextMovements = [personalMovement, ...treasuryMovementsRef.current].sort(
        (a, b) =>
          (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
          (b.createdAt || '').localeCompare(a.createdAt || '')
      );
      treasuryMovementsRef.current = nextMovements;
      setTreasuryMovements(nextMovements);
      try {
        safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
      } catch {}
      syncTreasuryMovementToFirestore(personalMovement)
        .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(personalMovement.id))
        .catch(() => {});

      return {
        personalMovement,
        personalAccount: updatedPersonal,
        debt: resultingDebt,
        expense: createdExpense,
        updatedCommitment,
      };
    };

  const recordPersonalDirectMovement: AppContextType['recordPersonalDirectMovement'] = (data) => {
    const account = treasuryAccountsRef.current.find(
      (a) => a.id === data.accountId && a.isPersonalAccount
    );
    if (!account) return null;

    const rate =
      Number(data.bcvRate) > 0 ? Number(data.bcvRate) : settingsRef.current.bcvRate || 1;
    const rawInput = Math.max(0, Number(data.amountInput) || 0);
    if (rawInput <= 0) return null;

    const effectiveCurrency = data.inputCurrency || account.currency;
    const amountUSD =
      effectiveCurrency === 'BS'
        ? Math.round((rawInput / rate) * 100) / 100
        : Math.round(rawInput * 100) / 100;
    const amountBs =
      effectiveCurrency === 'BS'
        ? Math.round(rawInput * 100) / 100
        : Math.round(amountUSD * rate * 100) / 100;
    if (amountUSD <= 0) return null;

    const sign = data.type === 'INGRESO' ? 1 : -1;
    const nativeDelta =
      account.currency === 'BS' ? sign * amountBs : sign * amountUSD;
    const updatedAccount = applyAccountDelta(account, sign * amountUSD, rate, nativeDelta);

    const now = new Date().toISOString();
    const movDate = data.date || now.split('T')[0];

    const newMovement: TreasuryMovement = {
      id: `pmov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      movementNumber: nextMovementNumber(),
      date: movDate,
      type: data.type,
      accountId: account.id,
      accountName: account.name,
      accountGroup: account.group,
      category: data.category.trim() || (data.type === 'INGRESO' ? 'Ingreso Personal' : 'Retiro / Gasto Personal'),
      description: data.description.trim(),
      amountUSD,
      bcvRate: rate,
      amountBs,
      incomeSource: data.incomeSource?.trim() || undefined,
      counterpartyAccountName: data.counterpartyName?.trim() || undefined,
      reference: data.reference?.trim() || undefined,
      isPersonalMovement: true,
      personalMovementKind: data.type === 'INGRESO' ? 'INGRESO_PERSONAL' : 'RETIRO_PERSONAL',
      notes: data.notes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    pendingSyncTreasuryMovementIdsRef.current.add(newMovement.id);
    const nextMovements = [newMovement, ...treasuryMovementsRef.current].sort(
      (a, b) =>
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}
    syncTreasuryMovementToFirestore(newMovement)
      .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(newMovement.id))
      .catch(() => {});

    return { movement: newMovement, account: updatedAccount };
  };

  const syncBusinessValeToPersonalAccount: AppContextType['syncBusinessValeToPersonalAccount'] = (
    data
  ) => {
    const personalAccount = treasuryAccountsRef.current.find(
      (a) => a.id === data.personalAccountId && a.isPersonalAccount
    );
    if (!personalAccount) return null;

    const cleanUSD = Math.round(Math.max(0, Number(data.amountUSD) || 0) * 100) / 100;
    if (cleanUSD <= 0) return null;

    // Idempotency guard: prevent double-accrediting the same vale
    const existingSync = treasuryMovementsRef.current.find(
      (mv) =>
        mv.isPersonalMovement &&
        ((data.valeExpenseId && mv.linkedValeExpenseId === data.valeExpenseId) ||
          (data.valeMovementId && mv.linkedValeMovementId === data.valeMovementId))
    );
    if (existingSync) {
      return { movement: existingSync, account: personalAccount, alreadySynced: true };
    }

    const rate =
      Number(data.bcvRate) > 0 ? Number(data.bcvRate) : settingsRef.current.bcvRate || 1;
    const cleanBs =
      Number(data.amountBs) > 0
        ? Math.round(Number(data.amountBs) * 100) / 100
        : Math.round(cleanUSD * rate * 100) / 100;

    const nativeDelta = personalAccount.currency === 'BS' ? cleanBs : cleanUSD;
    const updatedAccount = applyAccountDelta(personalAccount, cleanUSD, rate, nativeDelta);

    const now = new Date().toISOString();
    const movDate = data.date || now.split('T')[0];

    const newMovement: TreasuryMovement = {
      id: `pmov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      movementNumber: nextMovementNumber(),
      date: movDate,
      type: 'INGRESO',
      accountId: personalAccount.id,
      accountName: personalAccount.name,
      accountGroup: personalAccount.group,
      category: 'Vale / Adelanto del Negocio',
      description: data.description.trim() || 'Vale de Tesorería',
      amountUSD: cleanUSD,
      bcvRate: rate,
      amountBs: cleanBs,
      incomeSource: 'Negocio · Vale de Tesorería',
      linkedValeExpenseId: data.valeExpenseId || undefined,
      linkedValeMovementId: data.valeMovementId || undefined,
      linkedMovementId: data.valeMovementId || undefined,
      counterpartyAccountId: data.sourceAccountId || undefined,
      counterpartyAccountName: data.sourceAccountName || 'Tesorería del Negocio',
      reference: data.reference?.trim() || undefined,
      isPersonalMovement: true,
      personalMovementKind: 'VALE_RECIBIDO',
      notes: data.notes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };

    pendingSyncTreasuryMovementIdsRef.current.add(newMovement.id);
    const nextMovements = [newMovement, ...treasuryMovementsRef.current].sort(
      (a, b) =>
        (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    treasuryMovementsRef.current = nextMovements;
    setTreasuryMovements(nextMovements);
    try {
      safeSetStorageItem(STORAGE_KEYS.TREASURY_MOVEMENTS, JSON.stringify(nextMovements));
    } catch {}
    syncTreasuryMovementToFirestore(newMovement)
      .then(() => pendingSyncTreasuryMovementIdsRef.current.delete(newMovement.id))
      .catch(() => {});

    return { movement: newMovement, account: updatedAccount, alreadySynced: false };
  };

  const recordValeFromBusinessToPersonalAccount: AppContextType['recordValeFromBusinessToPersonalAccount'] =
    (data) => {
      const bizRes = recordTreasuryMovement({
        date: data.date,
        type: 'GASTO',
        accountId: data.sourceAccountId,
        category: 'Vales / Adelantos de Sueldo',
        description: data.description.trim() || `Vale / adelanto - ${data.beneficiary}`,
        amountInput: data.amountInput,
        inputCurrency: data.inputCurrency,
        bcvRate: data.bcvRate,
        reference: data.reference,
        notes: data.notes,
        syncToExpense: true,
        beneficiary: data.beneficiary,
        isSalaryAdvance: Boolean(data.commitmentId),
        linkedCommitmentId: data.commitmentId || undefined,
        creditPersonalAccountId: data.targetPersonalAccountId,
      });
      if (!bizRes) return null;

      const syncedPersonalMov = treasuryMovementsRef.current.find(
        (m) =>
          m.isPersonalMovement &&
          (m.linkedValeMovementId === bizRes.movement.id ||
            (bizRes.expense?.id && m.linkedValeExpenseId === bizRes.expense.id))
      );
      const updatedPersonalAcc = treasuryAccountsRef.current.find(
        (a) => a.id === data.targetPersonalAccountId
      );
      if (!syncedPersonalMov || !updatedPersonalAcc) return null;

      return {
        businessMovement: bizRes.movement,
        personalMovement: syncedPersonalMov,
        sourceAccount: bizRes.account,
        personalAccount: updatedPersonalAcc,
        expense: bizRes.expense,
        updatedCommitment: bizRes.updatedCommitment,
      };
    };

  const scheduleDebtInstallmentToCommitments: AppContextType['scheduleDebtInstallmentToCommitments'] = (
    debtId,
    installmentId
  ) => {
    const debt = treasuryDebtsRef.current.find((d) => d.id === debtId);
    if (!debt || !debt.paymentPlan) return null;
    const inst = debt.paymentPlan.installments.find((i) => i.id === installmentId);
    if (!inst || inst.status === 'PAGADA') return null;

    if (inst.linkedCommitmentId) {
      const existing = treasuryCommitmentsRef.current.find(
        (c) => c.id === inst.linkedCommitmentId
      );
      if (existing) return existing;
    }

    const plan = debt.paymentPlan;
    const isBs = plan.paymentCurrency === 'BS';
    const rate =
      isBs && Number(plan.appliedExchangeRate) > 0
        ? Number(plan.appliedExchangeRate)
        : settingsRef.current.bcvRate || 1;

    const createdCommitment = addTreasuryCommitment({
      title: `Deuda: ${debt.title} · Cuota #${inst.number}`,
      category: 'GASTOS_FIJOS',
      dueDate: inst.dueDate,
      amountUSD: inst.amountUSD,
      bcvRate: rate,
      paymentCurrency: isBs ? 'BS' : 'EFECTIVO_USD',
      exchangeRateType: isBs ? plan.exchangeRateType || 'BCV' : undefined,
      appliedExchangeRate: isBs ? rate : undefined,
      notes: `Plan de pago ${debt.debtNumber} · Acreedor: ${debt.creditor} · Categoría: ${debt.category}`,
    });

    const updatedPlan: DebtPaymentPlan = {
      ...plan,
      installments: plan.installments.map((item) =>
        item.id === installmentId
          ? { ...item, linkedCommitmentId: createdCommitment.id }
          : item
      ),
      updatedAt: new Date().toISOString(),
    };

    updateTreasuryDebt(debt.id, { paymentPlan: updatedPlan });
    return createdCommitment;
  };

  const totalPendingDebtsUSD = useMemo(() => {
    return (
      Math.round(
        treasuryDebts
          .filter((d) => d.status !== 'PAGADA' && d.remainingAmountUSD > 0.009)
          .reduce((sum, d) => sum + (Number(d.remainingAmountUSD) || 0), 0) * 100
      ) / 100
    );
  }, [treasuryDebts]);

  const totalPendingDebtsBs = totalPendingDebtsUSD * settings.bcvRate;

  // =========================================================================
  // POS Daily Open Accounts ("Abrir Cuenta" para clientes en talleres vecinos)
  // =========================================================================
  const adjustInventoryForOpenAccountItems = (items: SaleItem[], direction: 'DEDUCT' | 'RESTORE') => {
    if (!Array.isArray(items) || items.length === 0) return;
    const sign = direction === 'DEDUCT' ? -1 : 1;
    setProducts((prevProducts) => {
      const touched: Product[] = [];
      const prevProdIdSet = new Set(prevProducts.map((p) => p.id));
      const next = prevProducts.map((prod) => {
        if (!productTracksInventory(prod)) return prod;
        const matchingItems = items.filter((item) => {
          if (item.isService) return false;
          if (item.productId && prevProdIdSet.has(item.productId)) {
            return item.productId === prod.id;
          }
          return (
            typeof item.sku === 'string' &&
            item.sku.trim().length > 0 &&
            typeof prod.sku === 'string' &&
            prod.sku.trim().length > 0 &&
            item.sku.trim().toLowerCase() === prod.sku.trim().toLowerCase()
          );
        });
        if (matchingItems.length === 0) return prod;
        const changes = matchingItems
          .filter((it) => (Number(it.quantity) || 0) > 0)
          .map((it) => ({
            variantId: it.variantId,
            delta: sign * (Number(it.quantity) || 0),
          }));
        if (changes.length === 0) return prod;
        const { updatedProduct, changed } = applyVariantItemsStockDelta(prod, changes);
        if (!changed) return prod;
        touched.push(updatedProduct);
        return updatedProduct;
      });
      productsRef.current = next;
      if (touched.length > 0) {
        queueMicrotask(() => {
          touched.forEach((p) => syncProductToFirestore(p).catch(() => {}));
        });
      }
      return next;
    });
  };

  const openCustomerAccount = (data: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    customerDocument?: string;
    workshopName?: string;
    motorcycleInfo?: string;
    notes?: string;
    items: SaleItem[];
  }): OpenAccount => {
    const customer = ensureCustomer(
      data.customerName,
      data.customerPhone || 'N/A',
      data.customerDocument,
      undefined,
      undefined,
      data.customerId
    );

    const now = new Date().toISOString();
    const year = new Date().getFullYear();
    const maxSeq = openAccountsRef.current.reduce((maxVal, acc) => {
      const m = (acc.accountNumber || '').match(/CTA-\d+-(\d+)/);
      const seq = m ? parseInt(m[1], 10) : 0;
      return seq > maxVal ? seq : maxVal;
    }, 0);
    const accountNumber = `CTA-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
    const rate = settingsRef.current.bcvRate;

    const initialItems: OpenAccountItem[] = (data.items || []).map((item, idx) => ({
      ...item,
      total: Math.round(Number(item.unitPrice || 0) * Number(item.quantity || 0) * 100) / 100,
      entryId: `oai-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
      addedAt: now,
    }));

    if (initialItems.length > 0) {
      adjustInventoryForOpenAccountItems(initialItems, 'DEDUCT');
    }

    const subtotal =
      Math.round(initialItems.reduce((sum, it) => sum + (Number(it.total) || 0), 0) * 100) / 100;

    const newAccount: OpenAccount = {
      id: `openacc-${Date.now()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`,
      accountNumber,
      customerId: customer.id,
      customerName: customer.name || data.customerName.trim(),
      customerPhone: (data.customerPhone || customer.phone || 'N/A').trim() || 'N/A',
      customerDocument: (data.customerDocument || customer.documentId || '').trim() || undefined,
      workshopName: data.workshopName?.trim() || undefined,
      motorcycleInfo: data.motorcycleInfo?.trim() || undefined,
      notes: data.notes?.trim() || undefined,
      items: initialItems,
      subtotal,
      bcvRate: rate,
      status: 'ABIERTA',
      openedAt: now,
      updatedAt: now,
    };

    const nextList = [newAccount, ...openAccountsRef.current];
    openAccountsRef.current = nextList;
    setOpenAccounts(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.OPEN_ACCOUNTS, JSON.stringify(nextList));
    } catch {}

    pendingSyncOpenAccountIdsRef.current.add(newAccount.id);
    syncOpenAccountToFirestore(newAccount)
      .then(() => pendingSyncOpenAccountIdsRef.current.delete(newAccount.id))
      .catch(() => {});

    return newAccount;
  };

  const addItemsToOpenAccount = (
    accountId: string,
    items: SaleItem[],
    note?: string
  ): OpenAccount | null => {
    const existing = openAccountsRef.current.find((a) => a.id === accountId);
    if (!existing || existing.status !== 'ABIERTA' || !Array.isArray(items) || items.length === 0) {
      return null;
    }

    const now = new Date().toISOString();
    const newEntries: OpenAccountItem[] = items.map((item, idx) => ({
      ...item,
      total: Math.round(Number(item.unitPrice || 0) * Number(item.quantity || 0) * 100) / 100,
      entryId: `oai-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
      addedAt: now,
      note: note?.trim() || undefined,
    }));

    adjustInventoryForOpenAccountItems(newEntries, 'DEDUCT');

    const updatedItems = [...existing.items, ...newEntries];
    const subtotal =
      Math.round(updatedItems.reduce((sum, it) => sum + (Number(it.total) || 0), 0) * 100) / 100;

    const updatedAccount: OpenAccount = {
      ...existing,
      items: updatedItems,
      subtotal,
      bcvRate: settingsRef.current.bcvRate,
      updatedAt: now,
    };

    const nextList = openAccountsRef.current.map((a) => (a.id === accountId ? updatedAccount : a));
    openAccountsRef.current = nextList;
    setOpenAccounts(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.OPEN_ACCOUNTS, JSON.stringify(nextList));
    } catch {}

    pendingSyncOpenAccountIdsRef.current.add(updatedAccount.id);
    syncOpenAccountToFirestore(updatedAccount)
      .then(() => pendingSyncOpenAccountIdsRef.current.delete(updatedAccount.id))
      .catch(() => {});

    return updatedAccount;
  };

  const updateOpenAccountItem = (
    accountId: string,
    entryId: string,
    updates: { quantity?: number; unitPrice?: number }
  ): OpenAccount | null => {
    const existing = openAccountsRef.current.find((a) => a.id === accountId);
    if (!existing || existing.status !== 'ABIERTA') return null;

    const targetItem = existing.items.find((it) => it.entryId === entryId);
    if (!targetItem) return null;

    const nextQty =
      updates.quantity !== undefined ? Math.max(0, Math.floor(updates.quantity)) : targetItem.quantity;
    if (nextQty <= 0) {
      return removeOpenAccountItem(accountId, entryId);
    }

    const nextPrice =
      updates.unitPrice !== undefined && !Number.isNaN(updates.unitPrice) && updates.unitPrice >= 0
        ? Math.round(updates.unitPrice * 100) / 100
        : targetItem.unitPrice;

    const qtyDelta = nextQty - targetItem.quantity;
    if (qtyDelta > 0) {
      adjustInventoryForOpenAccountItems([{ ...targetItem, quantity: qtyDelta }], 'DEDUCT');
    } else if (qtyDelta < 0) {
      adjustInventoryForOpenAccountItems([{ ...targetItem, quantity: Math.abs(qtyDelta) }], 'RESTORE');
    }

    const updatedItems = existing.items.map((it) =>
      it.entryId === entryId
        ? {
            ...it,
            quantity: nextQty,
            unitPrice: nextPrice,
            total: Math.round(nextPrice * nextQty * 100) / 100,
          }
        : it
    );
    const subtotal =
      Math.round(updatedItems.reduce((sum, it) => sum + (Number(it.total) || 0), 0) * 100) / 100;

    const updatedAccount: OpenAccount = {
      ...existing,
      items: updatedItems,
      subtotal,
      updatedAt: new Date().toISOString(),
    };

    const nextList = openAccountsRef.current.map((a) => (a.id === accountId ? updatedAccount : a));
    openAccountsRef.current = nextList;
    setOpenAccounts(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.OPEN_ACCOUNTS, JSON.stringify(nextList));
    } catch {}

    pendingSyncOpenAccountIdsRef.current.add(updatedAccount.id);
    syncOpenAccountToFirestore(updatedAccount)
      .then(() => pendingSyncOpenAccountIdsRef.current.delete(updatedAccount.id))
      .catch(() => {});

    return updatedAccount;
  };

  const removeOpenAccountItem = (accountId: string, entryId: string): OpenAccount | null => {
    const existing = openAccountsRef.current.find((a) => a.id === accountId);
    if (!existing || existing.status !== 'ABIERTA') return null;

    const targetItem = existing.items.find((it) => it.entryId === entryId);
    if (!targetItem) return null;

    adjustInventoryForOpenAccountItems([targetItem], 'RESTORE');

    const updatedItems = existing.items.filter((it) => it.entryId !== entryId);
    const subtotal =
      Math.round(updatedItems.reduce((sum, it) => sum + (Number(it.total) || 0), 0) * 100) / 100;

    const updatedAccount: OpenAccount = {
      ...existing,
      items: updatedItems,
      subtotal,
      updatedAt: new Date().toISOString(),
    };

    const nextList = openAccountsRef.current.map((a) => (a.id === accountId ? updatedAccount : a));
    openAccountsRef.current = nextList;
    setOpenAccounts(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.OPEN_ACCOUNTS, JSON.stringify(nextList));
    } catch {}

    pendingSyncOpenAccountIdsRef.current.add(updatedAccount.id);
    syncOpenAccountToFirestore(updatedAccount)
      .then(() => pendingSyncOpenAccountIdsRef.current.delete(updatedAccount.id))
      .catch(() => {});

    return updatedAccount;
  };

  const updateOpenAccountMeta = (
    accountId: string,
    updates: {
      customerName?: string;
      customerPhone?: string;
      customerDocument?: string;
      workshopName?: string;
      motorcycleInfo?: string;
      notes?: string;
    }
  ): OpenAccount | null => {
    const existing = openAccountsRef.current.find((a) => a.id === accountId);
    if (!existing) return null;

    const updatedAccount: OpenAccount = {
      ...existing,
      customerName: updates.customerName !== undefined ? updates.customerName.trim() || existing.customerName : existing.customerName,
      customerPhone: updates.customerPhone !== undefined ? updates.customerPhone.trim() || 'N/A' : existing.customerPhone,
      customerDocument: updates.customerDocument !== undefined ? updates.customerDocument.trim() || undefined : existing.customerDocument,
      workshopName: updates.workshopName !== undefined ? updates.workshopName.trim() || undefined : existing.workshopName,
      motorcycleInfo: updates.motorcycleInfo !== undefined ? updates.motorcycleInfo.trim() || undefined : existing.motorcycleInfo,
      notes: updates.notes !== undefined ? updates.notes.trim() || undefined : existing.notes,
      updatedAt: new Date().toISOString(),
    };

    const nextList = openAccountsRef.current.map((a) => (a.id === accountId ? updatedAccount : a));
    openAccountsRef.current = nextList;
    setOpenAccounts(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.OPEN_ACCOUNTS, JSON.stringify(nextList));
    } catch {}

    pendingSyncOpenAccountIdsRef.current.add(updatedAccount.id);
    syncOpenAccountToFirestore(updatedAccount)
      .then(() => pendingSyncOpenAccountIdsRef.current.delete(updatedAccount.id))
      .catch(() => {});

    return updatedAccount;
  };

  const cancelOpenAccount = (accountId: string): boolean => {
    const existing = openAccountsRef.current.find((a) => a.id === accountId);
    if (!existing) return false;

    if (existing.status === 'ABIERTA' && existing.items.length > 0) {
      adjustInventoryForOpenAccountItems(existing.items, 'RESTORE');
    }

    recordDeleted('openAccounts', [accountId]);
    pendingSyncOpenAccountIdsRef.current.delete(accountId);

    const nextList = openAccountsRef.current.filter((a) => a.id !== accountId);
    openAccountsRef.current = nextList;
    setOpenAccounts(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.OPEN_ACCOUNTS, JSON.stringify(nextList));
    } catch {}

    removeOpenAccountFromFirestore(accountId).catch(() => {});
    return true;
  };

  const settleOpenAccount = (
    accountId: string,
    settlement: {
      paymentType: SalePaymentType;
      paymentMethod: PaymentMethod;
      pagoMovilAccount?: PagoMovilAccountOption;
      paymentSplits?: SalePaymentSplit[];
      discount?: number;
      notes?: string;
      creditDays?: number;
      creditDueDate?: string;
      creditPaidAmount?: number;
      creditPaidAmountBs?: number;
      creditInitialPaymentCurrency?: PaymentCurrencyMode;
      hasShipping?: boolean;
      shippingCostUSD?: number;
      shippingCostBs?: number;
      shippingCurrencyMode?: PaymentCurrencyMode;
      shippingState?: string;
      shippingAgency?: string;
      shippingNotes?: string;
    }
  ): Sale | null => {
    const existing = openAccountsRef.current.find((a) => a.id === accountId);
    if (!existing || existing.status !== 'ABIERTA' || existing.items.length === 0) {
      return null;
    }

    // Consolidate identical productId + variantId + unitPrice lines cleanly for the official invoice
    const consolidatedMap = new Map<string, SaleItem>();
    for (const item of existing.items) {
      const key = `${item.productId || item.sku || item.name}__${item.variantId || ''}__${item.unitPrice}__${item.isService ? 'S' : 'P'}`;
      const prev = consolidatedMap.get(key);
      if (prev) {
        const nextQty = prev.quantity + item.quantity;
        consolidatedMap.set(key, {
          ...prev,
          quantity: nextQty,
          total: Math.round(prev.unitPrice * nextQty * 100) / 100,
        });
      } else {
        consolidatedMap.set(key, {
          productId: item.productId,
          ...(item.variantId ? { variantId: item.variantId } : {}),
          ...(item.variantLabel ? { variantLabel: item.variantLabel } : {}),
          sku: item.sku,
          name: item.name,
          category: item.category,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          total: Math.round(item.unitPrice * item.quantity * 100) / 100,
          isService: item.isService,
          imageUrl: item.imageUrl,
        });
      }
    }
    const saleItems = Array.from(consolidatedMap.values());
    const subtotalUSD =
      Math.round(saleItems.reduce((sum, it) => sum + (Number(it.total) || 0), 0) * 100) / 100;
    const discountUSD = Math.max(0, Math.round((settlement.discount || 0) * 100) / 100);
    const shippingUSD =
      settlement.hasShipping && (settlement.shippingCostUSD || 0) > 0
        ? Math.round((settlement.shippingCostUSD || 0) * 100) / 100
        : 0;
    const totalUSD = Math.max(0, Math.round((subtotalUSD - discountUSD + shippingUSD) * 100) / 100);

    const metaBits: string[] = [`Cierre de Cuenta Abierta #${existing.accountNumber}`];
    if (existing.workshopName) metaBits.push(`Taller: ${existing.workshopName}`);
    if (existing.motorcycleInfo) metaBits.push(`Moto: ${existing.motorcycleInfo}`);
    if (existing.notes) metaBits.push(existing.notes);
    if (settlement.notes?.trim()) metaBits.push(settlement.notes.trim());

    const isDeferred = settlement.paymentType === 'CREDITO' || settlement.paymentType === 'APARTADO';
    const isMixtoCredit =
      settlement.paymentType === 'MIXTO' &&
      Array.isArray(settlement.paymentSplits) &&
      settlement.paymentSplits.some((sp) => sp.splitType === 'CREDITO' && (Number(sp.amountUSD) || 0) > 0);
    const hasCreditComponent = isDeferred || isMixtoCredit;
    const paidAmount = isDeferred
      ? Math.max(0, settlement.creditPaidAmount || 0)
      : isMixtoCredit
      ? Math.round(
          (settlement.paymentSplits || [])
            .filter((sp) => sp.splitType !== 'CREDITO')
            .reduce((s, sp) => s + (Number(sp.amountUSD) || 0), 0) * 100
        ) / 100
      : totalUSD;

    const newSale = createSale({
      customerId: existing.customerId,
      customerName: existing.customerName,
      customerPhone: existing.customerPhone,
      customerDocument: existing.customerDocument,
      items: saleItems,
      subtotal: subtotalUSD,
      discount: discountUSD,
      tax: 0,
      total: totalUSD,
      paymentMethod: settlement.paymentMethod,
      pagoMovilAccount: settlement.pagoMovilAccount,
      paymentSplits: settlement.paymentSplits,
      notes: metaBits.join(' · '),
      source: 'POS',
      paymentType: settlement.paymentType,
      creditDays: hasCreditComponent ? settlement.creditDays || 7 : undefined,
      creditDueDate: hasCreditComponent ? settlement.creditDueDate : undefined,
      creditPaidAmount: hasCreditComponent ? paidAmount : undefined,
      creditPaidAmountBs: isDeferred ? settlement.creditPaidAmountBs : undefined,
      creditInitialPaymentCurrency: isDeferred ? settlement.creditInitialPaymentCurrency : undefined,
      creditStatus: hasCreditComponent
        ? paidAmount >= totalUSD - 0.02
          ? 'PAGADO'
          : 'PENDIENTE'
        : undefined,
      hasShipping: shippingUSD > 0 ? true : undefined,
      shippingCostUSD: shippingUSD > 0 ? shippingUSD : undefined,
      shippingCostBs: shippingUSD > 0 ? settlement.shippingCostBs : undefined,
      shippingCurrencyMode: shippingUSD > 0 ? settlement.shippingCurrencyMode : undefined,
      shippingState: shippingUSD > 0 ? settlement.shippingState : undefined,
      shippingAgency: shippingUSD > 0 ? settlement.shippingAgency : undefined,
      shippingNotes: shippingUSD > 0 ? settlement.shippingNotes : undefined,
      skipInventoryDeduction: true, // Stock was already deducted as items were picked up!
    });

    const now = new Date().toISOString();
    const closedAccount: OpenAccount = {
      ...existing,
      status: 'CERRADA',
      settledAt: now,
      updatedAt: now,
      settledSaleId: newSale.id,
      settledInvoiceNumber: newSale.invoiceNumber,
    };

    const nextList = openAccountsRef.current.map((a) => (a.id === accountId ? closedAccount : a));
    openAccountsRef.current = nextList;
    setOpenAccounts(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.OPEN_ACCOUNTS, JSON.stringify(nextList));
    } catch {}

    pendingSyncOpenAccountIdsRef.current.add(closedAccount.id);
    syncOpenAccountToFirestore(closedAccount)
      .then(() => pendingSyncOpenAccountIdsRef.current.delete(closedAccount.id))
      .catch(() => {});

    return newSale;
  };

  // =========================================================================
  // Admin Pending Tasks & Scheduled Reminders (Tareas Pendientes)
  // =========================================================================
  const addAdminTask = (
    data: Omit<AdminTask, 'id' | 'status' | 'createdAt' | 'updatedAt'> & {
      status?: AdminTaskStatus;
    }
  ): AdminTask => {
    const now = new Date().toISOString();
    // Auto-resolve linked EMPLEADO user ID if not passed explicitly
    let resolvedAssignedUserId = data.assignedUserId;
    if (!resolvedAssignedUserId && data.assignedWorkerName) {
      const targetName = data.assignedWorkerName.trim().toLowerCase();
      const targetPhone = (data.assignedWorkerPhone || '').replace(/\D/g, '');
      const matchedStaff = staffUsersRef.current.find((u) => {
        if (u.role !== 'EMPLEADO' || u.active === false) return false;
        if (data.assignedWorkerId && u.linkedTechnicianId === data.assignedWorkerId) return true;
        if (u.name.trim().toLowerCase() === targetName) return true;
        if (targetPhone.length >= 7 && (u.phone || '').replace(/\D/g, '') === targetPhone) return true;
        return false;
      });
      if (matchedStaff) resolvedAssignedUserId = matchedStaff.id;
    }

    const newTask: AdminTask = {
      id: `tsk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: data.title.trim(),
      description: data.description?.trim() || undefined,
      category: data.category || 'OTROS',
      priority: data.priority || 'MEDIA',
      assignedWorkerId: data.assignedWorkerId || undefined,
      assignedUserId: resolvedAssignedUserId || undefined,
      assignedWorkerName: data.assignedWorkerName.trim() || 'Sin asignar',
      assignedWorkerPhone: data.assignedWorkerPhone?.trim() || undefined,
      dueDate: data.dueDate,
      dueTime: data.dueTime || '09:00',
      status: data.status || 'PENDIENTE',
      reminderMinutesBefore: Math.max(1, Number(data.reminderMinutesBefore) || 5),
      assignedNotifiedAt: data.assignedNotifiedAt,
      preReminderSentAt: data.preReminderSentAt,
      completedAt: data.completedAt,
      completedBy: data.completedBy,
      createdAt: now,
      updatedAt: now,
    };

    const nextList = [...adminTasksRef.current, newTask].sort((a, b) =>
      `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`)
    );
    adminTasksRef.current = nextList;
    setAdminTasks(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.ADMIN_TASKS, JSON.stringify(nextList));
    } catch {}

    pendingSyncAdminTaskIdsRef.current.add(newTask.id);
    syncAdminTaskToFirestore(newTask)
      .then(() => pendingSyncAdminTaskIdsRef.current.delete(newTask.id))
      .catch(() => {});

    // Automatically push an in-app notification to the assigned employee account
    if (resolvedAssignedUserId) {
      queueMicrotask(() => {
        sendStaffNotification({
          recipientUserId: resolvedAssignedUserId!,
          title: `Nueva tarea asignada: ${newTask.title}`,
          message: `Programada para ${newTask.dueDate} a las ${newTask.dueTime}.${newTask.description ? ` ${newTask.description}` : ''}`,
          type: 'TAREA_ASIGNADA',
          priority: newTask.priority === 'ALTA' ? 'URGENTE' : newTask.priority === 'MEDIA' ? 'IMPORTANTE' : 'INFO',
          relatedTaskId: newTask.id,
          relatedView: 'admin_tareas',
        });
      });
    }

    return newTask;
  };

  const updateAdminTask = (taskId: string, updates: Partial<AdminTask>): AdminTask | null => {
    const existing = adminTasksRef.current.find((t) => t.id === taskId);
    if (!existing) return null;

    const now = new Date().toISOString();
    const scheduleChanged =
      (updates.dueDate !== undefined && updates.dueDate !== existing.dueDate) ||
      (updates.dueTime !== undefined && updates.dueTime !== existing.dueTime);

    const updatedTask: AdminTask = {
      ...existing,
      ...updates,
      id: existing.id,
      title: updates.title !== undefined ? updates.title.trim() : existing.title,
      description:
        updates.description !== undefined
          ? updates.description.trim() || undefined
          : existing.description,
      assignedWorkerName:
        updates.assignedWorkerName !== undefined
          ? updates.assignedWorkerName.trim() || 'Sin asignar'
          : existing.assignedWorkerName,
      assignedWorkerPhone:
        updates.assignedWorkerPhone !== undefined
          ? updates.assignedWorkerPhone.trim() || undefined
          : existing.assignedWorkerPhone,
      reminderMinutesBefore:
        updates.reminderMinutesBefore !== undefined
          ? Math.max(1, Number(updates.reminderMinutesBefore) || 5)
          : existing.reminderMinutesBefore,
      preReminderSentAt: scheduleChanged ? undefined : updates.preReminderSentAt ?? existing.preReminderSentAt,
      updatedAt: now,
    };

    const nextList = adminTasksRef.current
      .map((t) => (t.id === taskId ? updatedTask : t))
      .sort((a, b) => `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`));
    adminTasksRef.current = nextList;
    setAdminTasks(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.ADMIN_TASKS, JSON.stringify(nextList));
    } catch {}

    pendingSyncAdminTaskIdsRef.current.add(updatedTask.id);
    syncAdminTaskToFirestore(updatedTask)
      .then(() => pendingSyncAdminTaskIdsRef.current.delete(updatedTask.id))
      .catch(() => {});

    return updatedTask;
  };

  const toggleAdminTaskStatus = (taskId: string, completedBy?: string): AdminTask | null => {
    const existing = adminTasksRef.current.find((t) => t.id === taskId);
    if (!existing) return null;

    const now = new Date().toISOString();
    const markDone = existing.status !== 'REALIZADA';
    const updatedTask: AdminTask = {
      ...existing,
      status: markDone ? 'REALIZADA' : 'PENDIENTE',
      completedAt: markDone ? now : undefined,
      completedBy: markDone ? completedBy || currentUser?.name || 'Administrador' : undefined,
      updatedAt: now,
    };

    const nextList = adminTasksRef.current.map((t) => (t.id === taskId ? updatedTask : t));
    adminTasksRef.current = nextList;
    setAdminTasks(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.ADMIN_TASKS, JSON.stringify(nextList));
    } catch {}

    pendingSyncAdminTaskIdsRef.current.add(updatedTask.id);
    syncAdminTaskToFirestore(updatedTask)
      .then(() => pendingSyncAdminTaskIdsRef.current.delete(updatedTask.id))
      .catch(() => {});

    return updatedTask;
  };

  const markAdminTaskNotified = (taskId: string, kind: 'assigned' | 'preReminder') => {
    const now = new Date().toISOString();
    if (kind === 'assigned') {
      updateAdminTask(taskId, { assignedNotifiedAt: now });
    } else {
      updateAdminTask(taskId, { preReminderSentAt: now });
    }
  };

  const deleteAdminTask = (taskId: string): boolean => {
    const existing = adminTasksRef.current.find((t) => t.id === taskId);
    if (!existing) return false;

    recordDeleted('adminTasks', [taskId]);
    const nextList = adminTasksRef.current.filter((t) => t.id !== taskId);
    adminTasksRef.current = nextList;
    setAdminTasks(nextList);
    try {
      safeSetStorageItem(STORAGE_KEYS.ADMIN_TASKS, JSON.stringify(nextList));
    } catch {}

    pendingSyncAdminTaskIdsRef.current.delete(taskId);
    removeAdminTaskFromFirestore(taskId).catch(() => {});
    return true;
  };

  // =========================================================================
  // Staff User Accounts, Attendance Tracking & Internal Notifications
  // =========================================================================

  // Keep logged-in employee's active status & permissions synced live if admin modifies them
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'EMPLEADO') return;
    const latest = staffUsers.find((u) => u.id === currentUser.id);
    if (!latest) return;
    if (latest.active === false) {
      setCurrentUser(null);
      try {
        localStorage.removeItem('servimotos_auth_user_v1');
      } catch {}
      setIsPublicClientMode(true);
      _setCurrentView('tienda');
      return;
    }
    const prevMods = (currentUser.allowedModules || []).join(',');
    const nextMods = (latest.allowedModules || []).join(',');
    if (
      prevMods !== nextMods ||
      currentUser.position !== latest.position ||
      currentUser.name !== latest.name ||
      currentUser.scheduledStartTime !== latest.scheduledStartTime
    ) {
      const refreshed: AppUser = {
        ...currentUser,
        name: latest.name,
        username: latest.username,
        position: latest.position,
        allowedModules: latest.allowedModules,
        scheduledStartTime: latest.scheduledStartTime,
        scheduledEndTime: latest.scheduledEndTime,
        lateToleranceMinutes: latest.lateToleranceMinutes,
        monthlySalesGoalUSD: latest.monthlySalesGoalUSD,
        linkedTechnicianId: latest.linkedTechnicianId,
      };
      setCurrentUser(refreshed);
      try {
        safeSetStorageItem('servimotos_auth_user_v1', JSON.stringify(refreshed));
      } catch {}
    }
  }, [staffUsers, currentUser]);

  const createStaffUser = async (data: {
    name: string;
    username: string;
    documentId: string;
    phone: string;
    email?: string;
    position: string;
    password: string;
    allowedModules: AdminModuleId[];
    scheduledStartTime: string;
    scheduledEndTime?: string;
    lateToleranceMinutes?: number;
    monthlySalaryUSD?: number;
    weeklySalaryUSD?: number;
    workHoursPerMonth?: number;
    monthlySalesGoalUSD?: number;
    linkedTechnicianId?: string;
    notes?: string;
    active?: boolean;
  }): Promise<{ success: boolean; user?: AppUser; error?: string }> => {
    if (!isAdmin) {
      return { success: false, error: 'Solo el administrador puede crear cuentas de trabajadores.' };
    }
    const cleanName = data.name.trim();
    const cleanUsername = data.username.trim().toLowerCase().replace(/\s+/g, '.');
    const cleanEmail = (data.email || '').trim().toLowerCase();
    const cleanPhone = data.phone.trim();
    const cleanDoc = data.documentId.trim().toUpperCase();

    if (!cleanName) return { success: false, error: 'El nombre del trabajador es obligatorio.' };
    if (!cleanUsername) return { success: false, error: 'Ingresa un nombre de usuario para iniciar sesión.' };
    if (!data.password || data.password.trim().length < 4) {
      return { success: false, error: 'La contraseña debe tener al menos 4 caracteres.' };
    }

    const duplicate = staffUsersRef.current.find((u) => {
      if (cleanUsername && (u.username || '').trim().toLowerCase() === cleanUsername) return true;
      if (cleanEmail && (u.email || '').trim().toLowerCase() === cleanEmail) return true;
      return false;
    });
    if (duplicate) {
      return {
        success: false,
        error: 'Ya existe un trabajador con ese usuario o correo electrónico.',
      };
    }

    const passwordHash = await hashPasswordClient(data.password);
    const now = new Date().toISOString();
    const safeModules = Array.from(
      new Set((data.allowedModules || []).filter((m) => m !== 'admin_usuarios'))
    );

    const newUser: AppUser = {
      id: `usr-emp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      username: cleanUsername,
      documentId: cleanDoc || 'V-00000000',
      phone: cleanPhone,
      email: cleanEmail || undefined,
      role: 'EMPLEADO',
      position: data.position.trim() || 'Trabajador',
      active: data.active !== false,
      allowedModules: safeModules.length > 0 ? safeModules : ['admin_tareas'],
      scheduledStartTime: data.scheduledStartTime || '08:00',
      scheduledEndTime: data.scheduledEndTime || '18:00',
      lateToleranceMinutes: Math.max(0, Number(data.lateToleranceMinutes ?? 10)),
      monthlySalaryUSD: Math.max(0, Number(data.monthlySalaryUSD || 0)) || undefined,
      weeklySalaryUSD: Math.max(0, Number(data.weeklySalaryUSD || 0)) || undefined,
      workHoursPerMonth:
        Number(data.workHoursPerMonth || 0) > 0
          ? Number(data.workHoursPerMonth)
          : DEFAULT_WORK_HOURS_PER_MONTH,
      monthlySalesGoalUSD: Math.max(0, Number(data.monthlySalesGoalUSD || 0)),
      linkedTechnicianId: data.linkedTechnicianId || undefined,
      notes: data.notes?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
      hasCustomPassword: true,
      passwordUpdatedAt: now,
      passwordHash,
    };

    const nextList = [newUser, ...staffUsersRef.current];
    staffUsersRef.current = nextList;
    setStaffUsers(nextList);

    pendingSyncStaffUserIdsRef.current.add(newUser.id);
    syncUserToFirestore(newUser)
      .then(() => pendingSyncStaffUserIdsRef.current.delete(newUser.id))
      .catch(() => {});

    return { success: true, user: newUser };
  };

  const updateStaffUser = async (
    userId: string,
    updates: Partial<Omit<AppUser, 'id' | 'role' | 'passwordHash'>>,
    newPassword?: string
  ): Promise<{ success: boolean; user?: AppUser; error?: string }> => {
    if (!isAdmin) {
      return { success: false, error: 'Solo el administrador puede editar cuentas de trabajadores.' };
    }
    const existing = staffUsersRef.current.find((u) => u.id === userId);
    if (!existing || existing.role === 'ADMIN') {
      return { success: false, error: 'Trabajador no encontrado.' };
    }

    const cleanUsername =
      updates.username !== undefined
        ? updates.username.trim().toLowerCase().replace(/\s+/g, '.')
        : existing.username;
    const cleanEmail =
      updates.email !== undefined ? updates.email.trim().toLowerCase() || undefined : existing.email;

    const duplicate = staffUsersRef.current.find((u) => {
      if (u.id === userId) return false;
      if (cleanUsername && (u.username || '').trim().toLowerCase() === cleanUsername) return true;
      if (cleanEmail && (u.email || '').trim().toLowerCase() === cleanEmail) return true;
      return false;
    });
    if (duplicate) {
      return { success: false, error: 'Otro usuario ya utiliza ese nombre de usuario o correo.' };
    }

    let nextPasswordHash = existing.passwordHash;
    let nextPasswordUpdatedAt = existing.passwordUpdatedAt;
    if (newPassword && newPassword.trim().length > 0) {
      if (newPassword.trim().length < 4) {
        return { success: false, error: 'La nueva contraseña debe tener al menos 4 caracteres.' };
      }
      nextPasswordHash = await hashPasswordClient(newPassword);
      nextPasswordUpdatedAt = new Date().toISOString();
    }

    const now = new Date().toISOString();
    const nextModules =
      updates.allowedModules !== undefined
        ? Array.from(new Set(updates.allowedModules.filter((m) => m !== 'admin_usuarios')))
        : existing.allowedModules;

    const updatedUser: AppUser = {
      ...existing,
      ...updates,
      id: existing.id,
      role: 'EMPLEADO',
      name: updates.name !== undefined ? updates.name.trim() : existing.name,
      username: cleanUsername,
      email: cleanEmail,
      documentId: updates.documentId !== undefined ? updates.documentId.trim().toUpperCase() : existing.documentId,
      phone: updates.phone !== undefined ? updates.phone.trim() : existing.phone,
      position: updates.position !== undefined ? updates.position.trim() || 'Trabajador' : existing.position,
      allowedModules: nextModules && nextModules.length > 0 ? nextModules : ['admin_tareas'],
      lateToleranceMinutes:
        updates.lateToleranceMinutes !== undefined
          ? Math.max(0, Number(updates.lateToleranceMinutes))
          : existing.lateToleranceMinutes,
      monthlySalaryUSD:
        updates.monthlySalaryUSD !== undefined
          ? Math.max(0, Number(updates.monthlySalaryUSD)) || undefined
          : existing.monthlySalaryUSD,
      weeklySalaryUSD:
        updates.weeklySalaryUSD !== undefined
          ? Math.max(0, Number(updates.weeklySalaryUSD)) || undefined
          : existing.weeklySalaryUSD,
      workHoursPerMonth:
        updates.workHoursPerMonth !== undefined
          ? Number(updates.workHoursPerMonth) > 0
            ? Number(updates.workHoursPerMonth)
            : DEFAULT_WORK_HOURS_PER_MONTH
          : existing.workHoursPerMonth,
      monthlySalesGoalUSD:
        updates.monthlySalesGoalUSD !== undefined
          ? Math.max(0, Number(updates.monthlySalesGoalUSD))
          : existing.monthlySalesGoalUSD,
      notes: updates.notes !== undefined ? updates.notes.trim() || undefined : existing.notes,
      passwordHash: nextPasswordHash,
      passwordUpdatedAt: nextPasswordUpdatedAt,
      updatedAt: now,
    };

    const nextList = staffUsersRef.current.map((u) => (u.id === userId ? updatedUser : u));
    staffUsersRef.current = nextList;
    setStaffUsers(nextList);

    pendingSyncStaffUserIdsRef.current.add(updatedUser.id);
    syncUserToFirestore(updatedUser)
      .then(() => pendingSyncStaffUserIdsRef.current.delete(updatedUser.id))
      .catch(() => {});

    return { success: true, user: updatedUser };
  };

  const deleteStaffUser = (userId: string): boolean => {
    if (!isAdmin) return false;
    const existing = staffUsersRef.current.find((u) => u.id === userId);
    if (!existing || existing.role === 'ADMIN' || existing.id === 'usr-admin-1') return false;

    recordDeleted('users', [userId]);
    const nextList = staffUsersRef.current.filter((u) => u.id !== userId);
    staffUsersRef.current = nextList;
    setStaffUsers(nextList);
    pendingSyncStaffUserIdsRef.current.delete(userId);
    removeUserFromFirestore(userId).catch(() => {});
    return true;
  };

  const recordStaffCheckIn = (
    targetUser: AppUser,
    source: 'AUTO_LOGIN' | 'MANUAL_STAFF' | 'ADMIN' = 'MANUAL_STAFF',
    customTimeHHMM?: string,
    notes?: string
  ): StaffAttendanceRecord => {
    const today = getLocalTodayISO();
    const existingToday = staffAttendanceRef.current.find(
      (r) => r.userId === targetUser.id && r.date === today
    );
    if (existingToday && source === 'AUTO_LOGIN') {
      return existingToday;
    }

    const nowISO = new Date().toISOString();
    const checkInTime = customTimeHHMM || getLocalTimeHHMM();
    const scheduledStart = targetUser.scheduledStartTime || '08:00';
    const tolerance = targetUser.lateToleranceMinutes ?? 10;
    const { status, minutesLate } = computePunctuality(checkInTime, scheduledStart, tolerance);
    const hourlyRateUSD = computeHourlyRateUSD(
      targetUser.monthlySalaryUSD,
      targetUser.workHoursPerMonth
    );
    const bcvRate = settingsRef.current.bcvRate || 1;
    const excused = Boolean(existingToday?.deductionExcused);
    const deductionCalc = computeTardinessDeduction({
      minutesLate,
      hourlyRateUSD,
      bcvRate,
      excused,
      status,
    });

    const record: StaffAttendanceRecord = existingToday
      ? {
          ...existingToday,
          checkInAt: existingToday.checkInAt || nowISO,
          checkInTime,
          scheduledStartTime: scheduledStart,
          scheduledEndTime: targetUser.scheduledEndTime || existingToday.scheduledEndTime || '18:00',
          punctualityStatus: status,
          minutesLate,
          lateHours: deductionCalc.lateHours,
          hourlyRateUSD: hourlyRateUSD > 0 ? hourlyRateUSD : existingToday.hourlyRateUSD,
          deductionUSD: deductionCalc.deductionUSD,
          deductionBs: deductionCalc.deductionBs,
          workedMinutes: calculateWorkedMinutes(checkInTime, existingToday.checkOutTime),
          checkInSource: source,
          notes: notes !== undefined ? notes.trim() || undefined : existingToday.notes,
          updatedAt: nowISO,
        }
      : {
          id: `att-${targetUser.id}-${today}`,
          userId: targetUser.id,
          userName: targetUser.name,
          userPosition: targetUser.position,
          date: today,
          scheduledStartTime: scheduledStart,
          scheduledEndTime: targetUser.scheduledEndTime || '18:00',
          checkInAt: nowISO,
          checkInTime,
          punctualityStatus: status,
          minutesLate,
          lateHours: deductionCalc.lateHours,
          hourlyRateUSD: hourlyRateUSD > 0 ? hourlyRateUSD : undefined,
          deductionUSD: deductionCalc.deductionUSD,
          deductionBs: deductionCalc.deductionBs,
          checkInSource: source,
          notes: notes?.trim() || undefined,
          createdAt: nowISO,
          updatedAt: nowISO,
        };

    const nextList = [
      record,
      ...staffAttendanceRef.current.filter((r) => r.id !== record.id),
    ].sort((a, b) => b.date.localeCompare(a.date));
    staffAttendanceRef.current = nextList;
    setStaffAttendance(nextList);

    pendingSyncStaffAttendanceIdsRef.current.add(record.id);
    syncStaffAttendanceToFirestore(record)
      .then(() => pendingSyncStaffAttendanceIdsRef.current.delete(record.id))
      .catch(() => {});

    return record;
  };

  // Wire auto check-in ref so applyAuthenticatedUser triggers first daily check-in for employees
  autoCheckInOnLoginRef.current = (user: AppUser) => {
    if (user.role === 'EMPLEADO') {
      recordStaffCheckIn(user, 'AUTO_LOGIN');
    }
  };

  const recordStaffCheckOut = (
    userIdOrAttendanceId: string,
    customTimeHHMM?: string
  ): StaffAttendanceRecord | null => {
    const today = getLocalTodayISO();
    const existing =
      staffAttendanceRef.current.find((r) => r.id === userIdOrAttendanceId) ||
      staffAttendanceRef.current.find((r) => r.userId === userIdOrAttendanceId && r.date === today);
    if (!existing) return null;

    const nowISO = new Date().toISOString();
    const checkOutTime = customTimeHHMM || getLocalTimeHHMM();
    const workedMinutes = calculateWorkedMinutes(existing.checkInTime, checkOutTime);

    const updated: StaffAttendanceRecord = {
      ...existing,
      checkOutAt: nowISO,
      checkOutTime,
      workedMinutes,
      updatedAt: nowISO,
    };

    const nextList = staffAttendanceRef.current.map((r) => (r.id === existing.id ? updated : r));
    staffAttendanceRef.current = nextList;
    setStaffAttendance(nextList);

    pendingSyncStaffAttendanceIdsRef.current.add(updated.id);
    syncStaffAttendanceToFirestore(updated)
      .then(() => pendingSyncStaffAttendanceIdsRef.current.delete(updated.id))
      .catch(() => {});

    return updated;
  };

  const upsertStaffAttendance = (data: {
    id?: string;
    userId: string;
    date: string;
    checkInTime?: string;
    checkOutTime?: string;
    punctualityStatus?: AttendancePunctualityStatus;
    deductionExcused?: boolean;
    notes?: string;
    checkInSource?: 'AUTO_LOGIN' | 'MANUAL_STAFF' | 'ADMIN';
  }): StaffAttendanceRecord | null => {
    const targetUser = staffUsersRef.current.find((u) => u.id === data.userId);
    if (!targetUser) return null;

    const nowISO = new Date().toISOString();
    const recordId = data.id || `att-${targetUser.id}-${data.date}`;
    const existing = staffAttendanceRef.current.find((r) => r.id === recordId);

    const scheduledStart = targetUser.scheduledStartTime || '08:00';
    const tolerance = targetUser.lateToleranceMinutes ?? 10;
    const isAbsentOrPerm =
      data.punctualityStatus === 'AUSENTE' || data.punctualityStatus === 'PERMISO';

    let finalStatus: AttendancePunctualityStatus = data.punctualityStatus || 'PUNTUAL';
    let minutesLate = 0;

    if (!isAbsentOrPerm && data.checkInTime) {
      const calc = computePunctuality(data.checkInTime, scheduledStart, tolerance);
      finalStatus = data.punctualityStatus || calc.status;
      minutesLate = calc.minutesLate;
    }

    const hourlyRateUSD = computeHourlyRateUSD(
      targetUser.monthlySalaryUSD,
      targetUser.workHoursPerMonth
    );
    const bcvRate = settingsRef.current.bcvRate || 1;
    const deductionExcused =
      data.deductionExcused !== undefined
        ? Boolean(data.deductionExcused)
        : Boolean(existing?.deductionExcused);
    const deductionCalc = computeTardinessDeduction({
      minutesLate,
      hourlyRateUSD,
      bcvRate,
      excused: deductionExcused,
      status: finalStatus,
    });

    const record: StaffAttendanceRecord = {
      id: recordId,
      userId: targetUser.id,
      userName: targetUser.name,
      userPosition: targetUser.position,
      date: data.date,
      scheduledStartTime: scheduledStart,
      scheduledEndTime: targetUser.scheduledEndTime || '18:00',
      checkInAt: isAbsentOrPerm ? undefined : existing?.checkInAt || nowISO,
      checkInTime: isAbsentOrPerm ? undefined : data.checkInTime || existing?.checkInTime,
      checkOutAt: isAbsentOrPerm ? undefined : data.checkOutTime ? existing?.checkOutAt || nowISO : undefined,
      checkOutTime: isAbsentOrPerm ? undefined : data.checkOutTime || undefined,
      punctualityStatus: finalStatus,
      minutesLate,
      lateHours: isAbsentOrPerm ? 0 : deductionCalc.lateHours,
      hourlyRateUSD: hourlyRateUSD > 0 ? hourlyRateUSD : existing?.hourlyRateUSD,
      deductionUSD: isAbsentOrPerm ? 0 : deductionCalc.deductionUSD,
      deductionBs: isAbsentOrPerm ? 0 : deductionCalc.deductionBs,
      deductionExcused: deductionExcused || undefined,
      payrollSettled: existing?.payrollSettled,
      payrollSettledAt: existing?.payrollSettledAt,
      payrollWeekStart: existing?.payrollWeekStart,
      workedMinutes: isAbsentOrPerm
        ? undefined
        : calculateWorkedMinutes(data.checkInTime, data.checkOutTime),
      checkInSource: data.checkInSource || 'ADMIN',
      notes: data.notes?.trim() || undefined,
      createdAt: existing?.createdAt || nowISO,
      updatedAt: nowISO,
    };

    const nextList = [
      record,
      ...staffAttendanceRef.current.filter((r) => r.id !== record.id),
    ].sort((a, b) => b.date.localeCompare(a.date));
    staffAttendanceRef.current = nextList;
    setStaffAttendance(nextList);

    pendingSyncStaffAttendanceIdsRef.current.add(record.id);
    syncStaffAttendanceToFirestore(record)
      .then(() => pendingSyncStaffAttendanceIdsRef.current.delete(record.id))
      .catch(() => {});

    return record;
  };

  const toggleAttendanceDeductionExcused = (attendanceId: string): StaffAttendanceRecord | null => {
    if (!isAdmin) return null;
    const existing = staffAttendanceRef.current.find((r) => r.id === attendanceId);
    if (!existing) return null;
    const targetUser = staffUsersRef.current.find((u) => u.id === existing.userId);
    const nextExcused = !existing.deductionExcused;
    const hourlyRateUSD =
      targetUser && computeHourlyRateUSD(targetUser.monthlySalaryUSD, targetUser.workHoursPerMonth) > 0
        ? computeHourlyRateUSD(targetUser.monthlySalaryUSD, targetUser.workHoursPerMonth)
        : Number(existing.hourlyRateUSD || 0);
    const bcvRate = settingsRef.current.bcvRate || 1;
    const calc = computeTardinessDeduction({
      minutesLate: existing.minutesLate || 0,
      hourlyRateUSD,
      bcvRate,
      excused: nextExcused,
      status: existing.punctualityStatus,
    });
    const nowISO = new Date().toISOString();
    const updated: StaffAttendanceRecord = {
      ...existing,
      deductionExcused: nextExcused || undefined,
      lateHours: calc.lateHours,
      hourlyRateUSD: hourlyRateUSD > 0 ? hourlyRateUSD : existing.hourlyRateUSD,
      deductionUSD: calc.deductionUSD,
      deductionBs: calc.deductionBs,
      updatedAt: nowISO,
    };
    const nextList = staffAttendanceRef.current.map((r) => (r.id === attendanceId ? updated : r));
    staffAttendanceRef.current = nextList;
    setStaffAttendance(nextList);
    pendingSyncStaffAttendanceIdsRef.current.add(updated.id);
    syncStaffAttendanceToFirestore(updated)
      .then(() => pendingSyncStaffAttendanceIdsRef.current.delete(updated.id))
      .catch(() => {});
    return updated;
  };

  const settleStaffAttendanceWeek = (attendanceIds: string[], weekStart: string): number => {
    if (!isAdmin || attendanceIds.length === 0) return 0;
    const idSet = new Set(attendanceIds);
    const nowISO = new Date().toISOString();
    let updatedCount = 0;
    const changed: StaffAttendanceRecord[] = [];
    const nextList = staffAttendanceRef.current.map((rec) => {
      if (!idSet.has(rec.id)) return rec;
      const targetUser = staffUsersRef.current.find((u) => u.id === rec.userId);
      const hourlyRateUSD =
        targetUser && computeHourlyRateUSD(targetUser.monthlySalaryUSD, targetUser.workHoursPerMonth) > 0
          ? computeHourlyRateUSD(targetUser.monthlySalaryUSD, targetUser.workHoursPerMonth)
          : Number(rec.hourlyRateUSD || 0);
      const calc = computeTardinessDeduction({
        minutesLate: rec.minutesLate || 0,
        hourlyRateUSD,
        bcvRate: settingsRef.current.bcvRate || 1,
        excused: Boolean(rec.deductionExcused),
        status: rec.punctualityStatus,
      });
      updatedCount += 1;
      const updatedRec: StaffAttendanceRecord = {
        ...rec,
        hourlyRateUSD: hourlyRateUSD > 0 ? hourlyRateUSD : rec.hourlyRateUSD,
        lateHours: calc.lateHours,
        deductionUSD: calc.deductionUSD,
        deductionBs: calc.deductionBs,
        payrollSettled: true,
        payrollSettledAt: nowISO,
        payrollWeekStart: weekStart,
        updatedAt: nowISO,
      };
      changed.push(updatedRec);
      return updatedRec;
    });
    if (updatedCount > 0) {
      staffAttendanceRef.current = nextList;
      setStaffAttendance(nextList);
      for (const rec of changed) {
        pendingSyncStaffAttendanceIdsRef.current.add(rec.id);
        syncStaffAttendanceToFirestore(rec)
          .then(() => pendingSyncStaffAttendanceIdsRef.current.delete(rec.id))
          .catch(() => {});
      }
    }
    return updatedCount;
  };

  const deleteStaffAttendance = (attendanceId: string): boolean => {
    if (!isAdmin) return false;
    const exists = staffAttendanceRef.current.some((r) => r.id === attendanceId);
    if (!exists) return false;

    recordDeleted('staffAttendance', [attendanceId]);
    const nextList = staffAttendanceRef.current.filter((r) => r.id !== attendanceId);
    staffAttendanceRef.current = nextList;
    setStaffAttendance(nextList);
    pendingSyncStaffAttendanceIdsRef.current.delete(attendanceId);
    removeStaffAttendanceFromFirestore(attendanceId).catch(() => {});
    return true;
  };

  const sendStaffNotification = (data: {
    recipientUserId: string;
    title: string;
    message: string;
    type?: StaffNotificationType;
    priority?: StaffNotificationPriority;
    relatedTaskId?: string;
    relatedView?: AdminModuleId;
  }): StaffNotification[] => {
    const nowISO = new Date().toISOString();
    const recipients: AppUser[] =
      data.recipientUserId === 'ALL_STAFF'
        ? staffUsersRef.current.filter((u) => u.role === 'EMPLEADO' && u.active !== false)
        : staffUsersRef.current.filter((u) => u.id === data.recipientUserId);

    if (recipients.length === 0) return [];

    const created: StaffNotification[] = recipients.map((rec, idx) => ({
      id: `notif-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      recipientUserId: rec.id,
      recipientUserName: rec.name,
      senderUserId: currentUser?.id,
      senderName: currentUser?.name || 'Administrador',
      title: data.title.trim(),
      message: data.message.trim(),
      type: data.type || 'MENSAJE_ADMIN',
      priority: data.priority || 'INFO',
      relatedTaskId: data.relatedTaskId,
      relatedView: data.relatedView,
      createdAt: nowISO,
    }));

    const nextList = [...created, ...staffNotificationsRef.current].sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    staffNotificationsRef.current = nextList;
    setStaffNotifications(nextList);

    created.forEach((n) => {
      pendingSyncStaffNotificationIdsRef.current.add(n.id);
      syncStaffNotificationToFirestore(n)
        .then(() => pendingSyncStaffNotificationIdsRef.current.delete(n.id))
        .catch(() => {});
    });

    return created;
  };

  const markStaffNotificationRead = (notificationId: string) => {
    const existing = staffNotificationsRef.current.find((n) => n.id === notificationId);
    if (!existing || existing.readAt) return;

    const updated: StaffNotification = { ...existing, readAt: new Date().toISOString() };
    const nextList = staffNotificationsRef.current.map((n) =>
      n.id === notificationId ? updated : n
    );
    staffNotificationsRef.current = nextList;
    setStaffNotifications(nextList);

    pendingSyncStaffNotificationIdsRef.current.add(updated.id);
    syncStaffNotificationToFirestore(updated)
      .then(() => pendingSyncStaffNotificationIdsRef.current.delete(updated.id))
      .catch(() => {});
  };

  const markAllStaffNotificationsRead = (userId: string = currentUser?.id || '') => {
    if (!userId) return;
    const nowISO = new Date().toISOString();
    const touched: StaffNotification[] = [];
    const nextList = staffNotificationsRef.current.map((n) => {
      if (n.recipientUserId === userId && !n.readAt) {
        const u = { ...n, readAt: nowISO };
        touched.push(u);
        return u;
      }
      return n;
    });
    if (touched.length === 0) return;

    staffNotificationsRef.current = nextList;
    setStaffNotifications(nextList);
    touched.forEach((n) => {
      pendingSyncStaffNotificationIdsRef.current.add(n.id);
      syncStaffNotificationToFirestore(n)
        .then(() => pendingSyncStaffNotificationIdsRef.current.delete(n.id))
        .catch(() => {});
    });
  };

  const deleteStaffNotification = (notificationId: string): boolean => {
    const exists = staffNotificationsRef.current.some((n) => n.id === notificationId);
    if (!exists) return false;

    recordDeleted('staffNotifications', [notificationId]);
    const nextList = staffNotificationsRef.current.filter((n) => n.id !== notificationId);
    staffNotificationsRef.current = nextList;
    setStaffNotifications(nextList);
    pendingSyncStaffNotificationIdsRef.current.delete(notificationId);
    removeStaffNotificationFromFirestore(notificationId).catch(() => {});
    return true;
  };

  const todayUserAttendance = useMemo(() => {
    if (!currentUser) return null;
    const today = getLocalTodayISO();
    return staffAttendance.find((r) => r.userId === currentUser.id && r.date === today) || null;
  }, [staffAttendance, currentUser]);

  const myStaffNotifications = useMemo(() => {
    if (!currentUser) return [];
    if (isAdmin) return staffNotifications;
    return staffNotifications.filter((n) => n.recipientUserId === currentUser.id);
  }, [staffNotifications, currentUser, isAdmin]);

  const unreadStaffNotificationCount = useMemo(() => {
    if (!currentUser) return 0;
    return staffNotifications.filter((n) => n.recipientUserId === currentUser.id && !n.readAt).length;
  }, [staffNotifications, currentUser]);

  // Online Store Orders
  const placeOnlineOrder = (
    orderData: Omit<OnlineOrder, 'id' | 'orderCode' | 'createdAt' | 'status' | 'bcvRate' | 'totalBs'>
  ): OnlineOrder => {
    const customerDoc = orderData.customerDocument || orderData.recipientDocument || undefined;
    const customer = ensureCustomer(
      orderData.customerName,
      orderData.customerPhone,
      customerDoc,
      orderData.customerState,
      orderData.customerCity
    );

    setProducts((prevProducts) => {
      const touched: Product[] = [];
      const prevProdIdSet = new Set(prevProducts.map((p) => p.id));
      const next = prevProducts.map((prod) => {
        if (!productTracksInventory(prod)) return prod;
        const orderedItems = orderData.items.filter((item) => {
          if (item.productId && prevProdIdSet.has(item.productId)) {
            return item.productId === prod.id;
          }
          return (
            Boolean(item.sku) &&
            Boolean(prod.sku) &&
            item.sku!.trim().toLowerCase() === prod.sku.trim().toLowerCase()
          );
        });
        if (orderedItems.length > 0) {
          const changes = orderedItems.map((it) => ({
            variantId: it.variantId,
            delta: -(Number(it.quantity) || 0),
          }));
          const { updatedProduct, changed } = applyVariantItemsStockDelta(prod, changes);
          if (changed) {
            touched.push(updatedProduct);
            return updatedProduct;
          }
        }
        return prod;
      });
      productsRef.current = next;
      queueMicrotask(() => {
        touched.forEach((p) => syncProductToFirestore(p).catch(() => {}));
      });
      return next;
    });

    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const orderCode = `PED-${randomSuffix}`;
    const rate = settings.bcvRate;

    const newOrder: OnlineOrder = {
      ...orderData,
      id: `onl-${Date.now()}`,
      orderCode,
      customerId: customer.id,
      bcvRate: rate,
      totalBs: orderData.total * rate,
      status: 'PENDIENTE_PAGO',
      createdAt: new Date().toISOString(),
    };

    setOnlineOrders((prev) => [newOrder, ...prev]);
    syncOnlineOrderToFirestore(newOrder).catch((err) =>
      console.warn('Firestore online order sync error:', err)
    );
    setCart([]);
    return newOrder;
  };

  const updateOrderStatus = (id: string, status: OnlineOrderStatus) => {
    const order = onlineOrders.find((o) => o.id === id);
    if (!order) return;

    if (status === 'CANCELADO' && order.status !== 'CANCELADO') {
      setProducts((prev) => {
        const touched: Product[] = [];
        const prevProdIdSet = new Set(prev.map((p) => p.id));
        const next = prev.map((prod) => {
          if (!productTracksInventory(prod)) return prod;
          const matchingItems = order.items.filter((i) => {
            if (i.productId && prevProdIdSet.has(i.productId)) {
              return i.productId === prod.id;
            }
            return Boolean(i.sku) && Boolean(prod.sku) && i.sku!.trim().toLowerCase() === prod.sku.trim().toLowerCase();
          });
          if (matchingItems.length > 0) {
            const changes = matchingItems.map((it) => ({
              variantId: it.variantId,
              delta: Number(it.quantity) || 0,
            }));
            const { updatedProduct, changed } = applyVariantItemsStockDelta(prod, changes);
            if (changed) {
              touched.push(updatedProduct);
              return updatedProduct;
            }
          }
          return prod;
        });
        productsRef.current = next;
        queueMicrotask(() => {
          touched.forEach((p) => syncProductToFirestore(p).catch(() => {}));
        });
        return next;
      });
    }

    setOnlineOrders((prev) =>
      prev.map((o) => {
        if (o.id !== id) return o;
        const updated = { ...o, status };
        syncOnlineOrderToFirestore(updated).catch(() => {});
        return updated;
      })
    );
  };

  const updateOnlineOrderShipment = (id: string, tracking: ShipmentTrackingInfo) => {
    const normalizedAgency = tracking.agency.trim().toUpperCase();
    const mappedAgency: ShippingAgency | undefined =
      normalizedAgency === 'ZOOM' || normalizedAgency === 'MRW' || normalizedAgency === 'TEALCA'
        ? (normalizedAgency as ShippingAgency)
        : undefined;

    setOnlineOrders((prev) => {
      const next = prev.map((o) => {
        if (o.id !== id) return o;
        const updated: OnlineOrder = {
          ...o,
          shippingAgency: mappedAgency || o.shippingAgency,
          shipmentTracking: {
            ...tracking,
            agency: normalizedAgency || 'ZOOM',
            guideNumber: tracking.guideNumber.trim(),
            updatedAt: tracking.updatedAt || new Date().toISOString(),
          },
        };
        syncOnlineOrderToFirestore(updated).catch((err) =>
          console.warn('Firestore online order shipment sync error:', err)
        );
        return updated;
      });
      onlineOrdersRef.current = next;
      return next;
    });
  };

  // Cart operations (composite key: productId + optional variantId)
  const addToCart = (product: Product, quantity = 1, variantId?: string) => {
    const tracksInv = productTracksInventory(product);
    let resolvedVariantId = variantId;
    if (productHasVariants(product)) {
      if (!resolvedVariantId || !getVariantById(product, resolvedVariantId)) {
        const firstAvailable = tracksInv
          ? product.variants!.find((v) => (Number(v.stock) || 0) > 0) || product.variants![0]
          : product.variants![0];
        resolvedVariantId = firstAvailable?.id;
      }
    } else {
      resolvedVariantId = undefined;
    }

    const availableStock = getVariantOrProductStock(product, resolvedVariantId);
    if (tracksInv && availableStock <= 0) return;

    const targetKey = getCartLineKey(product.id, resolvedVariantId);

    setCart((prevCart) => {
      const existing = prevCart.find(
        (item) => getCartLineKey(item.product.id, item.variantId) === targetKey
      );
      if (existing) {
        const nextQty = tracksInv
          ? Math.min(availableStock, existing.quantity + quantity)
          : Math.max(1, existing.quantity + quantity);
        return prevCart.map((item) =>
          getCartLineKey(item.product.id, item.variantId) === targetKey
            ? { ...item, product, variantId: resolvedVariantId, quantity: nextQty }
            : item
        );
      }
      const initialQty = tracksInv ? Math.min(availableStock, quantity) : Math.max(1, quantity);
      return [
        ...prevCart,
        {
          product,
          ...(resolvedVariantId ? { variantId: resolvedVariantId } : {}),
          quantity: initialQty,
        },
      ];
    });
  };

  const removeFromCart = (productId: string, variantId?: string) => {
    if (variantId !== undefined) {
      const targetKey = getCartLineKey(productId, variantId);
      setCart((prev) =>
        prev.filter((item) => getCartLineKey(item.product.id, item.variantId) !== targetKey)
      );
      return;
    }
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const updateCartQuantity = (productId: string, quantity: number, variantId?: string) => {
    if (quantity <= 0) {
      removeFromCart(productId, variantId);
      return;
    }
    const targetKey = getCartLineKey(productId, variantId);
    setCart((prev) =>
      prev.map((item) => {
        const matches =
          variantId !== undefined
            ? getCartLineKey(item.product.id, item.variantId) === targetKey
            : item.product.id === productId;
        if (matches) {
          const maxStock = getVariantOrProductStock(item.product, item.variantId);
          const validQty = productTracksInventory(item.product)
            ? Math.min(maxStock, quantity)
            : Math.max(1, quantity);
          return { ...item, quantity: validQty };
        }
        return item;
      })
    );
  };

  const clearCart = () => setCart([]);

  const cartWholesaleSummary = useMemo(
    () => calculateCartWholesaleSummary(cart, settings.bcvRate),
    [cart, settings.bcvRate]
  );
  const cartSubtotalBeforeDiscount = cartWholesaleSummary.subtotalBeforeDiscountUSD;
  const cartWholesaleDiscount = cartWholesaleSummary.totalDiscountUSD;
  const cartTotal = cartWholesaleSummary.finalTotalUSD;
  const cartTotalBs = cartWholesaleSummary.finalTotalBs;
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  // ==================== COSTEO / ESCANDALLO DE FORROS DE ASIENTO ====================
  const materialSuppliers = useMemo<string[]>(() => {
    const result: string[] = [];
    const seenLower = new Set<string>();
    const registerSupplier = (name?: string) => {
      const cleaned = (name || '').trim().replace(/\s+/g, ' ');
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seenLower.has(key)) return;
      seenLower.add(key);
      result.push(cleaned);
    };
    if (Array.isArray(settings.savedMaterialSuppliers)) {
      settings.savedMaterialSuppliers.forEach(registerSupplier);
    }
    return result.sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  }, [settings.savedMaterialSuppliers]);

  const addMaterialSupplier = (
    supplierName: string
  ): { added: boolean; supplier: string } => {
    const cleaned = supplierName.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      return { added: false, supplier: '' };
    }
    const existing = materialSuppliers.find(
      (s) => s.trim().toLowerCase() === cleaned.toLowerCase()
    );
    if (existing) {
      return { added: false, supplier: existing };
    }
    const formatted =
      cleaned === cleaned.toLowerCase()
        ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
        : cleaned;

    setSettings((prev) => {
      const prevSaved = Array.isArray(prev.savedMaterialSuppliers)
        ? prev.savedMaterialSuppliers
        : [];
      if (prevSaved.some((s) => s.trim().toLowerCase() === formatted.toLowerCase())) {
        return prev;
      }
      const updated: BusinessSettings = {
        ...prev,
        savedMaterialSuppliers: [...prevSaved, formatted],
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch((err) =>
        console.warn('Firestore saved material supplier sync error:', err)
      );
      return updated;
    });

    return { added: true, supplier: formatted };
  };

  const deleteMaterialSupplier = (supplierName: string) => {
    const targetLower = supplierName.trim().toLowerCase();
    if (!targetLower) return;
    setSettings((prev) => {
      const prevSaved = Array.isArray(prev.savedMaterialSuppliers)
        ? prev.savedMaterialSuppliers
        : [];
      const nextSaved = prevSaved.filter((s) => s.trim().toLowerCase() !== targetLower);
      const updated: BusinessSettings = {
        ...prev,
        savedMaterialSuppliers: nextSaved,
      };
      settingsRef.current = updated;
      try {
        safeSetStorageItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
      } catch {}
      syncSettingsToFirestore(updated).catch(() => {});
      return updated;
    });
  };

  const addInsumo = (data: Omit<Insumo, 'id' | 'createdAt' | 'updatedAt'>): Insumo => {
    const now = new Date().toISOString();
    const cleanStock =
      data.stockDisponible !== undefined && Number.isFinite(Number(data.stockDisponible))
        ? Math.max(0, Math.round(Number(data.stockDisponible) * 1000) / 1000)
        : 0;
    const cleanMinStock =
      data.stockMinimo !== undefined && Number.isFinite(Number(data.stockMinimo))
        ? Math.max(0, Math.round(Number(data.stockMinimo) * 1000) / 1000)
        : undefined;

    const newInsumo: Insumo = {
      id: `ins-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nombre: data.nombre.trim(),
      unidad: data.unidad,
      rendimientoPorUnidad: Math.max(0.0001, Number(data.rendimientoPorUnidad) || 1),
      costoUnitarioUSD: Math.max(0, Math.round((Number(data.costoUnitarioUSD) || 0) * 10000) / 10000),
      ...(data.categoria ? { categoria: data.categoria } : {}),
      stockDisponible: cleanStock,
      ...(cleanMinStock !== undefined ? { stockMinimo: cleanMinStock } : {}),
      ...(data.proveedor?.trim() ? { proveedor: data.proveedor.trim() } : {}),
      ...(data.imagenUrl?.trim() ? { imagenUrl: data.imagenUrl.trim().slice(0, 2048) } : {}),
      createdAt: now,
      updatedAt: now,
    };

    const next = [...insumosForrosRef.current, newInsumo].sort((a, b) =>
      a.nombre.localeCompare(b.nombre)
    );
    insumosForrosRef.current = next;
    setInsumosForros(next);

    pendingSyncInsumoIdsRef.current.add(newInsumo.id);
    syncInsumoForroToFirestore(newInsumo)
      .then(() => pendingSyncInsumoIdsRef.current.delete(newInsumo.id))
      .catch((err) => console.warn('Error sincronizando insumo a Firestore:', err));

    return newInsumo;
  };

  const updateInsumo = (
    id: string,
    updates: Partial<Omit<Insumo, 'id'>>
  ): { updatedInsumo: Insumo; recalculatedFichasCount: number } | null => {
    const existing = insumosForrosRef.current.find((i) => i.id === id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const updatedInsumo: Insumo = {
      ...existing,
      ...(updates.nombre !== undefined ? { nombre: updates.nombre.trim() } : {}),
      ...(updates.unidad !== undefined ? { unidad: updates.unidad } : {}),
      ...(updates.categoria !== undefined ? { categoria: updates.categoria } : {}),
      ...(updates.rendimientoPorUnidad !== undefined
        ? { rendimientoPorUnidad: Math.max(0.0001, Number(updates.rendimientoPorUnidad) || 1) }
        : {}),
      ...(updates.costoUnitarioUSD !== undefined
        ? {
            costoUnitarioUSD: Math.max(
              0,
              Math.round((Number(updates.costoUnitarioUSD) || 0) * 10000) / 10000
            ),
          }
        : {}),
      ...(updates.stockDisponible !== undefined
        ? {
            stockDisponible: Math.max(
              0,
              Math.round((Number(updates.stockDisponible) || 0) * 1000) / 1000
            ),
          }
        : {}),
      ...(updates.stockMinimo !== undefined
        ? {
            stockMinimo: Math.max(
              0,
              Math.round((Number(updates.stockMinimo) || 0) * 1000) / 1000
            ),
          }
        : {}),
      ...(updates.proveedor !== undefined
        ? { proveedor: updates.proveedor?.trim() || undefined }
        : {}),
      ...(updates.imagenUrl !== undefined
        ? { imagenUrl: updates.imagenUrl?.trim().slice(0, 2048) || undefined }
        : {}),
      updatedAt: now,
    };

    const nextInsumos = insumosForrosRef.current
      .map((i) => (i.id === id ? updatedInsumo : i))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
    insumosForrosRef.current = nextInsumos;
    setInsumosForros(nextInsumos);

    pendingSyncInsumoIdsRef.current.add(updatedInsumo.id);
    syncInsumoForroToFirestore(updatedInsumo)
      .then(() => pendingSyncInsumoIdsRef.current.delete(updatedInsumo.id))
      .catch((err) => console.warn('Error actualizando insumo en Firestore:', err));

    // Recalcular automáticamente todas las fichas técnicas que usan este insumo
    const changedFichas: FichaForro[] = [];
    const nextFichas = fichasForrosRef.current.map((ficha) => {
      const usesInsumo = ficha.materiales.some((m) => m.insumoId === id);
      if (!usesInsumo) return ficha;
      const recalculated = recalculateFichaForroCost(ficha, nextInsumos);
      const costChanged =
        Math.abs(recalculated.costoTotalCalculadoUSD - ficha.costoTotalCalculadoUSD) >= 0.005;
      const priceChanged =
        recalculated.precioVentaSugeridoUSD !== ficha.precioVentaSugeridoUSD;
      if (!costChanged && !priceChanged) return ficha;
      const updatedFicha: FichaForro = {
        ...recalculated,
        updatedAt: now,
      };
      changedFichas.push(updatedFicha);
      return updatedFicha;
    });

    if (changedFichas.length > 0) {
      fichasForrosRef.current = nextFichas;
      setFichasForros(nextFichas);
      changedFichas.forEach((f) => {
        pendingSyncFichaForroIdsRef.current.add(f.id);
        syncFichaForroToFirestore(f)
          .then(() => pendingSyncFichaForroIdsRef.current.delete(f.id))
          .catch((err) => console.warn('Error sincronizando ficha recalculada:', err));
      });
    }

    return {
      updatedInsumo,
      recalculatedFichasCount: changedFichas.length,
    };
  };

  const adjustInsumoStock = (id: string, deltaConsumo: number): Insumo | null => {
    const existing = insumosForrosRef.current.find((i) => i.id === id);
    if (!existing) return null;
    const currentStock = Number(existing.stockDisponible) || 0;
    const nextStock = Math.max(0, Math.round((currentStock + deltaConsumo) * 1000) / 1000);
    const res = updateInsumo(id, { stockDisponible: nextStock });
    return res?.updatedInsumo || null;
  };

  const deleteInsumo = (id: string) => {
    const nextInsumos = insumosForrosRef.current.filter((i) => i.id !== id);
    insumosForrosRef.current = nextInsumos;
    setInsumosForros(nextInsumos);

    recordDeleted('insumosForros', [id]);
    removeInsumoForroFromFirestore(id).catch((err) =>
      console.warn('Error eliminando insumo en Firestore:', err)
    );

    // Recalcular fichas que referenciaban el insumo eliminado
    const now = new Date().toISOString();
    const changedFichas: FichaForro[] = [];
    const nextFichas = fichasForrosRef.current.map((ficha) => {
      if (!ficha.materiales.some((m) => m.insumoId === id)) return ficha;
      const cleanedFicha: FichaForro = {
        ...ficha,
        materiales: ficha.materiales.filter((m) => m.insumoId !== id),
      };
      const recalculated = recalculateFichaForroCost(cleanedFicha, nextInsumos);
      const updatedFicha: FichaForro = {
        ...recalculated,
        updatedAt: now,
      };
      changedFichas.push(updatedFicha);
      return updatedFicha;
    });

    if (changedFichas.length > 0) {
      fichasForrosRef.current = nextFichas;
      setFichasForros(nextFichas);
      changedFichas.forEach((f) => {
        pendingSyncFichaForroIdsRef.current.add(f.id);
        syncFichaForroToFirestore(f)
          .then(() => pendingSyncFichaForroIdsRef.current.delete(f.id))
          .catch(() => {});
      });
    }
  };

  const addFichaForro = (
    data: Omit<FichaForro, 'id' | 'costoTotalCalculadoUSD' | 'createdAt' | 'updatedAt'>
  ): FichaForro => {
    const now = new Date().toISOString();
    const cleanMaterials = (data.materiales || [])
      .filter((m) => Boolean(m.insumoId))
      .map((m) => ({
        insumoId: m.insumoId,
        cantidadNeta: Math.max(0, Number(m.cantidadNeta) || 0),
        porcentajeMerma: Math.max(0, Number(m.porcentajeMerma) || 0),
      }));

    const cleanMargin =
      data.margenGananciaPct !== undefined && Number(data.margenGananciaPct) > 0
        ? Math.min(95, Math.round(Number(data.margenGananciaPct) * 10) / 10)
        : undefined;

    const baseFicha: FichaForro = {
      id: `fic-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      modeloMoto: data.modeloMoto.trim(),
      materiales: cleanMaterials,
      pagoCorteUSD: Math.max(0, Math.round((Number(data.pagoCorteUSD) || 0) * 100) / 100),
      pagoCosturaUSD: Math.max(0, Math.round((Number(data.pagoCosturaUSD) || 0) * 100) / 100),
      costoIndirectoUSD: Math.max(0, Math.round((Number(data.costoIndirectoUSD) || 0) * 100) / 100),
      costoTotalCalculadoUSD: 0,
      ...(cleanMargin !== undefined ? { margenGananciaPct: cleanMargin } : {}),
      ...(data.precioVentaSugeridoUSD !== undefined && Number(data.precioVentaSugeridoUSD) > 0
        ? {
            precioVentaSugeridoUSD:
              Math.round(Number(data.precioVentaSugeridoUSD) * 100) / 100,
          }
        : {}),
      ...(data.productoInventarioId ? { productoInventarioId: data.productoInventarioId } : {}),
      ...(data.notas?.trim() ? { notas: data.notas.trim() } : {}),
      createdAt: now,
      updatedAt: now,
    };

    const computedFicha = recalculateFichaForroCost(baseFicha, insumosForrosRef.current);
    const next = [...fichasForrosRef.current, computedFicha].sort((a, b) =>
      a.modeloMoto.localeCompare(b.modeloMoto)
    );
    fichasForrosRef.current = next;
    setFichasForros(next);

    pendingSyncFichaForroIdsRef.current.add(computedFicha.id);
    syncFichaForroToFirestore(computedFicha)
      .then(() => pendingSyncFichaForroIdsRef.current.delete(computedFicha.id))
      .catch((err) => console.warn('Error sincronizando ficha de forro:', err));

    return computedFicha;
  };

  const updateFichaForro = (
    id: string,
    updates: Partial<Omit<FichaForro, 'id'>>
  ): FichaForro | null => {
    const existing = fichasForrosRef.current.find((f) => f.id === id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const cleanMaterials =
      updates.materiales !== undefined
        ? updates.materiales
            .filter((m) => Boolean(m.insumoId))
            .map((m) => ({
              insumoId: m.insumoId,
              cantidadNeta: Math.max(0, Number(m.cantidadNeta) || 0),
              porcentajeMerma: Math.max(0, Number(m.porcentajeMerma) || 0),
            }))
        : existing.materiales;

    const merged: FichaForro = {
      ...existing,
      ...(updates.modeloMoto !== undefined ? { modeloMoto: updates.modeloMoto.trim() } : {}),
      materiales: cleanMaterials,
      ...(updates.pagoCorteUSD !== undefined
        ? { pagoCorteUSD: Math.max(0, Math.round((Number(updates.pagoCorteUSD) || 0) * 100) / 100) }
        : {}),
      ...(updates.pagoCosturaUSD !== undefined
        ? {
            pagoCosturaUSD: Math.max(
              0,
              Math.round((Number(updates.pagoCosturaUSD) || 0) * 100) / 100
            ),
          }
        : {}),
      ...(updates.costoIndirectoUSD !== undefined
        ? {
            costoIndirectoUSD: Math.max(
              0,
              Math.round((Number(updates.costoIndirectoUSD) || 0) * 100) / 100
            ),
          }
        : {}),
      ...(updates.margenGananciaPct !== undefined
        ? Number(updates.margenGananciaPct) > 0
          ? {
              margenGananciaPct: Math.min(
                95,
                Math.round(Number(updates.margenGananciaPct) * 10) / 10
              ),
            }
          : { margenGananciaPct: undefined }
        : {}),
      ...(updates.precioVentaSugeridoUSD !== undefined
        ? Number(updates.precioVentaSugeridoUSD) > 0
          ? {
              precioVentaSugeridoUSD:
                Math.round(Number(updates.precioVentaSugeridoUSD) * 100) / 100,
            }
          : { precioVentaSugeridoUSD: undefined }
        : {}),
      ...(updates.productoInventarioId !== undefined
        ? { productoInventarioId: updates.productoInventarioId || undefined }
        : {}),
      ...(updates.notas !== undefined ? { notas: updates.notas?.trim() || undefined } : {}),
      updatedAt: now,
    };

    const computedFicha = recalculateFichaForroCost(merged, insumosForrosRef.current);
    const next = fichasForrosRef.current
      .map((f) => (f.id === id ? computedFicha : f))
      .sort((a, b) => a.modeloMoto.localeCompare(b.modeloMoto));
    fichasForrosRef.current = next;
    setFichasForros(next);

    pendingSyncFichaForroIdsRef.current.add(computedFicha.id);
    syncFichaForroToFirestore(computedFicha)
      .then(() => pendingSyncFichaForroIdsRef.current.delete(computedFicha.id))
      .catch((err) => console.warn('Error actualizando ficha de forro:', err));

    return computedFicha;
  };

  const syncFichaToProductInventory = (
    fichaId: string,
    createIfMissing = true
  ): Product | null => {
    const ficha = fichasForrosRef.current.find((f) => f.id === fichaId);
    if (!ficha) return null;

    const breakdown = calculateFichaForroBreakdown(ficha, insumosForrosRef.current);
    const unitCost = breakdown.costoTotalCalculadoUSD;
    const marginPct = ficha.margenGananciaPct && ficha.margenGananciaPct > 0 ? ficha.margenGananciaPct : 40;
    const salePrice =
      ficha.precioVentaSugeridoUSD && ficha.precioVentaSugeridoUSD > 0
        ? ficha.precioVentaSugeridoUSD
        : calculateSuggestedSalePriceFromMargin(unitCost, marginPct);
    const bcv = settingsRef.current.bcvRate || 1;
    const salePriceBsBcv = Math.round(salePrice * bcv * 100) / 100;

    if (ficha.productoInventarioId) {
      const existingProd = productsRef.current.find((p) => p.id === ficha.productoInventarioId);
      if (existingProd) {
        updateProduct(existingProd.id, {
          costPrice: unitCost,
          costCurrencyOrigin: 'DIVISAS',
          salePrice,
          salePriceRefUSD: salePrice,
          salePriceBsBcv,
          targetProfitPct: marginPct,
        });
        return {
          ...existingProd,
          costPrice: unitCost,
          salePrice,
          salePriceRefUSD: salePrice,
          salePriceBsBcv,
        };
      }
    }

    if (!createIfMissing) return null;

    const cleanSlug = ficha.modeloMoto
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 14);
    const sku = `FOR-${cleanSlug || 'MOTO'}-${Date.now().toString().slice(-4)}`;
    const created = addProduct({
      sku,
      name: `Forro de Asiento ${ficha.modeloMoto}`,
      category: 'Tapicería',
      description: `Forro de asiento fabricado en taller para ${ficha.modeloMoto}.`,
      costPrice: unitCost,
      costCurrencyOrigin: 'DIVISAS',
      salePrice,
      salePriceRefUSD: salePrice,
      salePriceBsBcv,
      targetProfitPct: marginPct,
      unitOfMeasure: 'UNIDAD',
      tracksInventory: true,
      stock: 0,
      minStock: 3,
      brand: 'Fabricación Propia',
      compatibility: ficha.modeloMoto,
      imageUrl: PRESET_PRODUCT_IMAGES.upholsterySeat,
    });
    updateFichaForro(ficha.id, { productoInventarioId: created.id });
    return created;
  };

  const deleteFichaForro = (id: string) => {
    const next = fichasForrosRef.current.filter((f) => f.id !== id);
    fichasForrosRef.current = next;
    setFichasForros(next);

    recordDeleted('fichasForros', [id]);
    removeFichaForroFromFirestore(id).catch((err) =>
      console.warn('Error eliminando ficha de forro:', err)
    );
  };

  const addOrdenFabricacion = (
    data: Omit<OrdenFabricacion, 'id' | 'costoTotalLoteUSD' | 'createdAt' | 'updatedAt'> & {
      costoTotalLoteUSD?: number;
      descontarMateriaPrima?: boolean;
      sumarInventarioProductos?: boolean;
      crearProductoSiNoExiste?: boolean;
    }
  ): OrdenFabricacion | null => {
    const ficha = fichasForrosRef.current.find((f) => f.id === data.fichaForroId);
    if (!ficha) return null;

    const cantidad = Math.max(1, Math.round(Number(data.cantidadFabricada) || 0));
    const breakdown = calculateFichaForroBreakdown(ficha, insumosForrosRef.current);
    const unitCost = breakdown.costoTotalCalculadoUSD;
    const costoTotalLoteUSD =
      data.costoTotalLoteUSD !== undefined && Number(data.costoTotalLoteUSD) >= 0
        ? Math.round(Number(data.costoTotalLoteUSD) * 100) / 100
        : Math.round(unitCost * cantidad * 100) / 100;
    const pagoCorteTotalUSD = Math.round(breakdown.pagoCorteUSD * cantidad * 100) / 100;
    const pagoCosturaTotalUSD = Math.round(breakdown.pagoCosturaUSD * cantidad * 100) / 100;

    const now = new Date().toISOString();
    const ordenId = `lote-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // 1. Descontar automáticamente materia prima (semicuero, hilo, vivos, elásticos, empaques)
    const shouldDeductRaw = data.descontarMateriaPrima !== false;
    const insumosDescontados: OrdenFabricacionInsumoDescontado[] = [];
    if (shouldDeductRaw && breakdown.lines.length > 0) {
      const deductMap = new Map<string, number>();
      breakdown.lines.forEach((line) => {
        if (line.missingInsumo || line.cantidadBruta <= 0) return;
        const totalQty = Math.round(line.cantidadBruta * cantidad * 10000) / 10000;
        deductMap.set(line.insumoId, (deductMap.get(line.insumoId) || 0) + totalQty);
        insumosDescontados.push({
          insumoId: line.insumoId,
          nombre: line.insumoNombre,
          cantidadDescontada: totalQty,
          unidadConsumo: line.consumoUnitLabel,
        });
      });

      if (deductMap.size > 0) {
        const modifiedInsumos: Insumo[] = [];
        const nextInsumos = insumosForrosRef.current.map((ins) => {
          const toDeduct = deductMap.get(ins.id);
          if (!toDeduct) return ins;
          const prevStock = Number(ins.stockDisponible) || 0;
          const nextStock = Math.max(0, Math.round((prevStock - toDeduct) * 1000) / 1000);
          const updated: Insumo = { ...ins, stockDisponible: nextStock, updatedAt: now };
          modifiedInsumos.push(updated);
          return updated;
        });

        insumosForrosRef.current = nextInsumos;
        setInsumosForros(nextInsumos);
        modifiedInsumos.forEach((ins) => {
          pendingSyncInsumoIdsRef.current.add(ins.id);
          syncInsumoForroToFirestore(ins)
            .then(() => pendingSyncInsumoIdsRef.current.delete(ins.id))
            .catch(() => {});
        });
      }
    }

    // 2. Sumar forros terminados al inventario de productos listos para la venta
    const shouldAddToProductInv = data.sumarInventarioProductos !== false;
    let resolvedProductId = data.productoInventarioId || ficha.productoInventarioId;
    let resolvedProductName: string | undefined;
    let inventarioProductosSumado = false;

    if (shouldAddToProductInv) {
      let targetProduct = resolvedProductId
        ? productsRef.current.find((p) => p.id === resolvedProductId)
        : undefined;

      if (!targetProduct && data.crearProductoSiNoExiste) {
        const created = syncFichaToProductInventory(ficha.id, true);
        if (created) {
          targetProduct = created;
          resolvedProductId = created.id;
        }
      }

      if (targetProduct) {
        const nextStock = Math.max(0, (Number(targetProduct.stock) || 0) + cantidad);
        updateProduct(targetProduct.id, {
          stock: nextStock,
          costPrice: unitCost,
          tracksInventory: true,
        });
        resolvedProductId = targetProduct.id;
        resolvedProductName = targetProduct.name;
        inventarioProductosSumado = true;

        // Guardar vínculo en la ficha si aún no estaba enlazada
        if (!ficha.productoInventarioId) {
          updateFichaForro(ficha.id, { productoInventarioId: targetProduct.id });
        }
      }
    }

    const newOrden: OrdenFabricacion = {
      id: ordenId,
      fecha: data.fecha || getLocalTodayISO(),
      fichaForroId: ficha.id,
      cantidadFabricada: cantidad,
      cortadorNombre: (data.cortadorNombre || '').trim(),
      costureroNombre: (data.costureroNombre || '').trim(),
      costoTotalLoteUSD,
      ...(data.cortadorId ? { cortadorId: data.cortadorId } : {}),
      ...(data.costureroId ? { costureroId: data.costureroId } : {}),
      modeloMotoSnapshot: ficha.modeloMoto,
      costoUnitarioSnapshotUSD: unitCost,
      pagoCorteTotalUSD,
      pagoCosturaTotalUSD,
      syncCommissions: data.syncCommissions !== false,
      materiaPrimaDescontada: shouldDeductRaw && insumosDescontados.length > 0,
      ...(insumosDescontados.length > 0 ? { insumosDescontados } : {}),
      ...(resolvedProductId ? { productoInventarioId: resolvedProductId } : {}),
      ...(resolvedProductName ? { productoNombreSnapshot: resolvedProductName } : {}),
      inventarioProductosSumado,
      ...(data.notas?.trim() ? { notas: data.notas.trim() } : {}),
      createdAt: now,
      updatedAt: now,
    };

    const next = [newOrden, ...ordenesFabricacionForrosRef.current].sort((a, b) =>
      (b.fecha || b.createdAt || '').localeCompare(a.fecha || a.createdAt || '')
    );
    ordenesFabricacionForrosRef.current = next;
    setOrdenesFabricacionForros(next);

    pendingSyncOrdenFabricacionIdsRef.current.add(newOrden.id);
    syncOrdenFabricacionForroToFirestore(newOrden)
      .then(() => pendingSyncOrdenFabricacionIdsRef.current.delete(newOrden.id))
      .catch((err) => console.warn('Error sincronizando orden de fabricación:', err));

    // 3. Sincronizar automáticamente comisiones fijas de corte y costura del lote si se habilitó
    if (newOrden.syncCommissions) {
      const loteCode = `LOTE-${ordenId.slice(-6).toUpperCase()}`;
      if (pagoCorteTotalUSD > 0 && (newOrden.cortadorId || newOrden.cortadorNombre)) {
        upsertDeterministicCoverLaborCommission({
          commId: `comm-cut-lote-${ordenId}`,
          roleTag: 'CORTE_FORRO',
          orderNumber: loteCode,
          technicianId: newOrden.cortadorId,
          technicianName: newOrden.cortadorNombre,
          payUSD: pagoCorteTotalUSD,
          motorcycleLabel: ficha.modeloMoto,
          customerName: 'Producción en Lote',
          serviceDescription: `Corte de lote (${cantidad} und) · ${ficha.modeloMoto}`,
          workDate: newOrden.fecha,
          notes: `Lote ${loteCode} · $${breakdown.pagoCorteUSD.toFixed(2)} c/u × ${cantidad}`,
        });
      }
      if (pagoCosturaTotalUSD > 0 && (newOrden.costureroId || newOrden.costureroNombre)) {
        upsertDeterministicCoverLaborCommission({
          commId: `comm-sew-lote-${ordenId}`,
          roleTag: 'COSTURA_FORRO',
          orderNumber: loteCode,
          technicianId: newOrden.costureroId,
          technicianName: newOrden.costureroNombre,
          payUSD: pagoCosturaTotalUSD,
          motorcycleLabel: ficha.modeloMoto,
          customerName: 'Producción en Lote',
          serviceDescription: `Costura de lote (${cantidad} und) · ${ficha.modeloMoto}`,
          workDate: newOrden.fecha,
          notes: `Lote ${loteCode} · $${breakdown.pagoCosturaUSD.toFixed(2)} c/u × ${cantidad}`,
        });
      }
    }

    return newOrden;
  };

  const deleteOrdenFabricacion = (id: string) => {
    const existingOrden = ordenesFabricacionForrosRef.current.find((o) => o.id === id);
    const next = ordenesFabricacionForrosRef.current.filter((o) => o.id !== id);
    ordenesFabricacionForrosRef.current = next;
    setOrdenesFabricacionForros(next);

    recordDeleted('ordenesFabricacionForros', [id]);
    removeOrdenFabricacionForroFromFirestore(id).catch((err) =>
      console.warn('Error eliminando orden de fabricación:', err)
    );

    // 1. Revertir descuento de materia prima si fue descontada
    if (
      existingOrden?.materiaPrimaDescontada &&
      Array.isArray(existingOrden.insumosDescontados) &&
      existingOrden.insumosDescontados.length > 0
    ) {
      const restoreMap = new Map<string, number>();
      existingOrden.insumosDescontados.forEach((item) => {
        restoreMap.set(
          item.insumoId,
          (restoreMap.get(item.insumoId) || 0) + (Number(item.cantidadDescontada) || 0)
        );
      });
      const now = new Date().toISOString();
      const restoredInsumos: Insumo[] = [];
      const nextInsumos = insumosForrosRef.current.map((ins) => {
        const addBack = restoreMap.get(ins.id);
        if (!addBack) return ins;
        const nextStock = Math.round(((Number(ins.stockDisponible) || 0) + addBack) * 1000) / 1000;
        const updated: Insumo = { ...ins, stockDisponible: nextStock, updatedAt: now };
        restoredInsumos.push(updated);
        return updated;
      });
      if (restoredInsumos.length > 0) {
        insumosForrosRef.current = nextInsumos;
        setInsumosForros(nextInsumos);
        restoredInsumos.forEach((ins) => {
          pendingSyncInsumoIdsRef.current.add(ins.id);
          syncInsumoForroToFirestore(ins)
            .then(() => pendingSyncInsumoIdsRef.current.delete(ins.id))
            .catch(() => {});
        });
      }
    }

    // 2. Revertir suma de forros terminados al inventario de tienda si fue sumada
    if (
      existingOrden?.inventarioProductosSumado &&
      existingOrden.productoInventarioId &&
      existingOrden.cantidadFabricada > 0
    ) {
      adjustStock(existingOrden.productoInventarioId, -existingOrden.cantidadFabricada);
    }

    // 3. Remover comisiones asociadas no pagadas si existen
    const commIds = [`comm-cut-lote-${id}`, `comm-sew-lote-${id}`];
    const unpaidIds = commIds.filter((cid) => {
      const existing = serviceCommissionsRef.current.find((c) => c.id === cid);
      return existing && existing.paidAmountUSD <= 0.01;
    });
    if (unpaidIds.length > 0) {
      unpaidIds.forEach((cid) => removeServiceCommissionFromFirestore(cid).catch(() => {}));
      const nextComms = serviceCommissionsRef.current.filter((c) => !unpaidIds.includes(c.id));
      serviceCommissionsRef.current = nextComms;
      setServiceCommissions(nextComms);
    }
  };

  const resetAllData = () => {
    fetch('/api/data/reset', { method: 'POST' }).catch((err) => {
      console.warn('Error reiniciando datos en el servidor:', err);
    });
    clearDeletedIdsInFirestore().catch(() => {});
    deletedIdsRef.current = { ...EMPTY_DELETED_IDS };
    setDeletedIds(EMPTY_DELETED_IDS);
    setSettings(INITIAL_SETTINGS);
    setProducts(INITIAL_PRODUCTS);
    setCustomers(INITIAL_CUSTOMERS);
    setSales(INITIAL_SALES);
    setServiceOrders(INITIAL_SERVICE_ORDERS);
    setOnlineOrders(INITIAL_ONLINE_ORDERS);
    setTechnicians([]);
    setServiceCommissions([]);
    setTechnicianPayouts([]);
    setSuppliers([]);
    setPurchaseOrders([]);
    setExpenses([]);
    setTreasuryAccounts([]);
    setTreasuryCommitments([]);
    setTreasuryMovements([]);
    setTreasuryDebts([]);
    setOpenAccounts([]);
    setAdminTasks([]);
    setInsumosForros([]);
    setFichasForros([]);
    setOrdenesFabricacionForros([]);
    setCart([]);
    localStorage.clear();
    idbClear().catch(() => {});
  };

  return (
    <AppContext.Provider
      value={{
        currentView,
        setCurrentView,
        trackedPhone,
        setTrackedPhone,
        isPublicClientMode,
        setIsPublicClientMode,
        enterPublicStore,
        enterAdminMode,
        publicStoreUrl,
        onlineStoreBrand: settings.onlineStoreName || 'Mercado Moto CC',
        settings,
        updateSettings,
        updateBcvRate,
        updateUsdtRate,
        isSyncingBcv,
        bcvSyncMessage,
        syncBcvRate,
        isSyncingUsdt,
        usdtSyncMessage,
        syncUsdtRate,
        exchangeGap,
        products,
        onlineProducts,
        categories,
        addCategory,
        renameCategory,
        deleteCategory,
        assignCategoryToProducts,
        modelCategories,
        addModelCategory,
        renameModelCategory,
        deleteModelCategory,
        assignModelCategoryToProducts,
        addProduct,
        updateProduct,
        deleteProduct,
        deleteProducts,
        adjustStock,
        bulkImportProducts,
        customers,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        upsertCustomerMotorcycle,
        deleteCustomerMotorcycle,
        getCustomerByPhone,
        sales,
        createSale,
        updateSale,
        updateSaleCreditStatus,
        recordCreditPayment,
        recordCustomerGeneralPayment,
        deleteSale,
        voidSale,
        restoreVoidedSaleStock,
        reactivateSale,
        deleteCustomerCreditSales,
        voidCustomerCreditSales,
        clearAllTestCreditSales,
        pendingCreditSales,
        overdueCreditSales,
        totalAccountsReceivableUSD,
        totalAccountsReceivableBs,
        isSalesHistoryLoaded,
        ensureSalesHistoryLoaded,
        fetchRecentSalesOnDemand,
        updateMercadoLibreCommission,
        settleAllMercadoLibreCommissions,
        mercadolibreDebtUSD,
        mercadolibreDebtBs,
        pendingMercadoLibreSales,
        mlEntries,
        addMercadoLibreManualEntry,
        deleteMercadoLibreEntry,
        serviceOrders,
        isWorkshopOrdersLoaded,
        ensureWorkshopLookupLoaded,
        ensureCustomersLoaded,
        createServiceOrder,
        updateServiceOrderStatus,
        updateServiceOrder,
        recordServiceOrderPayment,
        recordTechnicianDirectCollection,
        updateTechnicianDirectCollection,
        reverseTechnicianDirectCollection,
        recordTechnicianDebtRepayment,
        sendTechnicianDebtToWeeklyPayroll,
        settleTechnicianDebtsInWeeklyPayroll,
        deleteServiceOrderPayment,
        deleteServiceOrder,
        technicians,
        addTechnician,
        updateTechnician,
        deleteTechnician,
        serviceCommissions,
        addServiceCommission,
        updateServiceCommission,
        deleteServiceCommission,
        syncServiceOrderToCommission,
        syncAllPendingServiceOrdersToCommissions,
        technicianPayouts,
        payTechnicianCommissions,
        updateTechnicianPayout,
        registerRetroactiveCommissionPayout,
        deleteTechnicianPayout,
        pendingTechniciansCommissionUSD,
        pendingTechniciansCommissionBs,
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
        totalSupplierDebtUSD,
        totalSupplierDebtBs,
        pendingReceptionOrdersCount,
        expenses,
        expenseCategories,
        addExpenseCategory,
        deleteExpenseCategory,
        incomeCategories,
        addIncomeCategory,
        deleteIncomeCategory,
        commitmentCategories,
        addCommitmentCategory,
        deleteCommitmentCategory,
        expensePosBanks,
        addExpensePosBank,
        deleteExpensePosBank,
        addExpense,
        updateExpense,
        deleteExpense,
        totalExpensesUSD,
        totalExpensesBs,
        currentMonthExpensesUSD,
        currentMonthExpensesBs,
        treasuryAccounts,
        personalAccounts,
        treasuryCommitments,
        treasuryMovements,
        personalMovements,
        initializeDefaultTreasuryAccounts,
        addTreasuryAccount,
        updateTreasuryAccount,
        deleteTreasuryAccount,
        addTreasuryCommitment,
        updateTreasuryCommitment,
        deleteTreasuryCommitment,
        findDuplicateTreasuryCommitment,
        syncRecurringCommitments,
        markCommitmentPaidFromAccount,
        recordTreasuryMovement,
        recordUsdtPurchase,
        recordCashUsdPurchase,
        recordUsdtSale,
        recordBankTransfer,
        updateTreasuryMovement,
        reconcileAutoPosMovement,
        reconcilePendingAutoPosCommitment,
        deleteTreasuryMovement,
        settlePendingTreasuryMovement,
        importUnpaidPurchaseOrdersToCommitments,
        totalLiquidityUSD,
        totalLiquidityBs,
        personalAccountsTotalUSD,
        personalAccountsTotalBs,
        pendingCommitmentsUSD,
        pendingCommitmentsBs,
        projectedFreeBalanceUSD,
        projectedFreeBalanceBs,
        treasuryDebts,
        debtCategories,
        addDebtCategory,
        renameDebtCategory,
        deleteDebtCategory,
        addTreasuryDebt,
        updateTreasuryDebt,
        deleteTreasuryDebt,
        saveDebtPaymentPlan,
        recordDebtPayment,
        scheduleDebtInstallmentToCommitments,
        totalPendingDebtsUSD,
        totalPendingDebtsBs,
        recordPersonalPayrollPayment,
        updatePersonalPayrollPayment,
        recordBusinessPaymentFromPersonalAccount,
        recordPersonalDirectMovement,
        syncBusinessValeToPersonalAccount,
        recordValeFromBusinessToPersonalAccount,
        openAccounts,
        openCustomerAccount,
        addItemsToOpenAccount,
        updateOpenAccountItem,
        removeOpenAccountItem,
        updateOpenAccountMeta,
        cancelOpenAccount,
        settleOpenAccount,
        adminTasks,
        addAdminTask,
        updateAdminTask,
        toggleAdminTaskStatus,
        markAdminTaskNotified,
        deleteAdminTask,
        onlineOrders,
        placeOnlineOrder,
        updateOrderStatus,
        updateOnlineOrderShipment,
        cart,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        clearCart,
        cartTotal,
        cartTotalBs,
        cartSubtotalBeforeDiscount,
        cartWholesaleDiscount,
        cartWholesaleSummary,
        cartItemCount,
        selectedInvoice,
        setSelectedInvoice,
        whatsappModalData,
        setWhatsappModalData,
        isAdminSidebarCollapsed,
        setIsAdminSidebarCollapsed,
        toggleAdminSidebar,
        isAdminMobileMenuOpen,
        setIsAdminMobileMenuOpen,
        currentUser,
        isAuthenticated,
        isAdmin,
        isEmployee,
        isStaff,
        canAccessView,
        getDefaultStaffView,
        isAuthModalOpen,
        authModalTab,
        openAuthModal,
        closeAuthModal,
        login,
        register,
        changeAdminPassword,
        resetAdminPassword,
        isChangePasswordModalOpen,
        setIsChangePasswordModalOpen,
        logout,
        staffUsers,
        createStaffUser,
        updateStaffUser,
        deleteStaffUser,
        staffAttendance,
        todayUserAttendance,
        recordStaffCheckIn,
        recordStaffCheckOut,
        upsertStaffAttendance,
        toggleAttendanceDeductionExcused,
        settleStaffAttendanceWeek,
        deleteStaffAttendance,
        staffNotifications,
        myStaffNotifications,
        unreadStaffNotificationCount,
        sendStaffNotification,
        markStaffNotificationRead,
        markAllStaffNotificationsRead,
        deleteStaffNotification,
        insumosForros,
        fichasForros,
        ordenesFabricacionForros,
        materialSuppliers,
        addMaterialSupplier,
        deleteMaterialSupplier,
        addInsumo,
        updateInsumo,
        adjustInsumoStock,
        deleteInsumo,
        addFichaForro,
        updateFichaForro,
        syncFichaToProductInventory,
        deleteFichaForro,
        addOrdenFabricacion,
        deleteOrdenFabricacion,
        isFirebaseConnected,
        firebaseSyncStatus,
        syncAllToFirebase,
        firebaseConfigData: firebaseConfig,
        resetAllData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
