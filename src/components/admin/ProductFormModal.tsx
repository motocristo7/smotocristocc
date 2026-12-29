import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Product,
  ProductCategory,
  getProductCategories,
  normalizeProductCategories,
  ProductVariant,
  WholesaleDiscountTier,
  productTracksInventory,
  DEFAULT_PRODUCTION_TIME_LABEL,
  DEFAULT_PRODUCTION_TIME_NOTE,
  DEFAULT_VARIANT_SIZE_LABEL,
  PRODUCT_UNIT_OF_MEASURE_OPTIONS,
  getProductUnitInfo,
  isPresetUnitOfMeasure,
  ProductWeightUnit,
} from '../../types';
import { formatUSD, formatBs } from '../../utils/whatsapp';
import {
  calculateExchangeGap,
  calculateProductPricing,
  suggestPriceFromTargetProfit,
  ProfitCalcMode,
  round2,
  round4,
} from '../../utils/pricing';
import {
  Boxes,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Edit2,
  Trash2,
  X,
  Image as ImageIcon,
  Barcode,
  MapPin,
  Camera,
  Upload,
  Loader2,
  Link2,
  Lock,
  Calculator,
  Bike,
  Check,
  Star,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Clock,
  Percent,
  Ruler,
  Scale,
  Layers,
  Palette,
  Copy,
  Tag,
  Sparkles,
  Truck,
  Printer,
  Calendar,
  RotateCcw,
  Save,
} from 'lucide-react';
import {
  normalizeImageUrl,
  getDisplayImageUrl,
  isGoogleDriveUrl,
  isEmbeddedImageUrl,
  isFirebaseStorageImageUrl,
  PRESET_PRODUCT_IMAGES,
  handleProductImageError,
  MAX_PRODUCT_IMAGES,
  getProductImages,
  getFallbackProductImage,
} from '../../utils/imageUrl';
import {
  uploadImageToGoogleDrive,
  uploadPreprocessedImageToGoogleDrive,
  isBase64ImageUrl,
} from '../../services/storageService';
import { GoogleDriveConnectCard } from './GoogleDriveConnectCard';
import {
  normalizeWholesaleTiers,
  SUGGESTED_WHOLESALE_TIERS,
} from '../../utils/wholesalePricing';
import {
  VARIANT_SIZE_PRESETS,
  VARIANT_COLOR_PRESETS,
  guessColorHex,
  createVariantId,
  normalizeProductVariants,
  productHasVariants,
  computeTotalVariantStock,
  getPrimaryVariantForImage,
  getVariantOrderedImages,
  formatProductVariantLabel,
} from '../../utils/productVariants';
import {
  findDuplicateSkuOwner,
  formatDuplicateSkuMessage,
  normalizeSkuKey,
  DuplicateSkuOwner,
} from '../../utils/skuValidation';
import { safeSetStorageJson } from '../../utils/safeStorage';
import {
  stripBase64FromDraft,
  removeDraftKey,
  formatDraftSavedAt,
  isDraftPayloadWithinLimit,
} from '../../utils/productDrafts';
import {
  generateShortSku,
  generateEan8Barcode,
  isValidEanBarcode,
} from '../../utils/codeGenerator';
import { BarcodePreview } from './BarcodePreview';
import {
  mapProductVariantsForLabel,
  ThermalLabelModal,
} from './ThermalLabelModal';
import { findLatestProductInvoiceDate, formatShortDateDDMMYY } from '../../utils/thermalLabel';
import { ProductPhotoStudioModal } from './ProductPhotoStudioModal';
import { detectCategoryFromText } from '../../utils/categoryAutoDetect';

export type CategoryMutationEvent =
  | { type: 'rename'; oldName: string; newName: string; seq: number }
  | { type: 'delete'; name: string; fallback: string; seq: number };

export interface ProductFormSaveMeta {
  purchaseQuantity: number;
  applyFreight?: boolean;
}

export interface ProductFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Product being edited or prefilled draft. */
  initialProduct?: Partial<Product> | null;
  /** Whether the modal is editing an existing entry (controls titles and submit label). */
  isEditing?: boolean;
  /** Product ID excluded from duplicate SKU/barcode validation. */
  excludeProductId?: string | null;
  /** Additional SKUs already used in other rows of the same purchase order. */
  extraReservedSkus?: Array<{ sku: string; name: string }>;
  /** Additional barcodes already used in other rows of the same purchase order. */
  extraReservedBarcodes?: Array<{ barcode: string; name: string }>;
  /** Controls wording and validation for inventory vs purchase order flows. */
  mode?: 'inventory' | 'purchase_order';
  /** Optional BCV rate override (e.g. from an edited purchase order). */
  bcvRateOverride?: number;
  /** Optional default stock/quantity when creating a new item (0 in inventory, 1 in purchase_order). */
  defaultStock?: number;
  /** Initial purchase quantity for made-to-order items when opened in purchase_order mode. */
  initialPurchaseQuantity?: number;
  /** Optional backdrop z-index class (default z-50). */
  zIndexClass?: string;
  /** Optional key to force re-initialization when switching items while open. */
  sessionKey?: string | number;
  /** Called with the validated product payload (and purchased quantity metadata). */
  onSave: (payload: Omit<Product, 'id'>, meta: ProductFormSaveMeta) => void;
  onToast?: (message: string) => void;
  onCopyProductLink?: (product: Product) => void | Promise<void>;
  isLinkCopied?: boolean;
  onOpenManageCategories?: () => void;
  categoryMutationEvent?: CategoryMutationEvent | null;
  /** Optional active freight % hint shown inside purchase_order mode. */
  freightPercentageHint?: number;
  /** Optional exact freight multiplier (1 + freight / baseTotal) to avoid rounding drift. */
  freightCostMultiplier?: number;
  /** Whether freight percentage applies automatically to this item (purchase_order mode only, default true). */
  initialApplyFreight?: boolean;
  /** Optional current warehouse stock hint for non-variant existing items edited inside a purchase order. */
  existingWarehouseStockHint?: number;
  /** Optional map of existing variant ID -> current warehouse stock shown inside a purchase order. */
  existingVariantStockById?: Record<string, number>;
  /** Optional localStorage key used to auto-save and recover an unfinished new product draft. */
  draftStorageKey?: string;
  /** When true, restores an existing draft automatically on open instead of asking first. */
  autoRestoreDraftOnOpen?: boolean;
  /** Optional callback fired whenever the local draft is created, updated, or cleared. */
  onDraftChange?: () => void;
}

const round3 = (value: number): number => Math.round((Number(value) || 0) * 1000) / 1000;

const buildInitialFormState = (defaultCategory: ProductCategory, defaultStock: number) => ({
  sku: '',
  barcode: '',
  name: '',
  category: defaultCategory,
  categories: [defaultCategory] as ProductCategory[],
  description: '',
  costPrice: 0,
  salePrice: 0,
  salePriceRefUSD: 0,
  targetProfitPct: 30,
  unitOfMeasure: 'UNIDAD',
  customUnitOfMeasure: '',
  stock: defaultStock,
  minStock: 2,
  tracksInventory: true,
  productionTimeLabel: DEFAULT_PRODUCTION_TIME_LABEL,
  productionTimeNote: DEFAULT_PRODUCTION_TIME_NOTE,
  brand: '',
  compatibility: '',
  modelCategories: [] as string[],
  warehouseLocation: '',
  invoiceDate: '',
  supplierId: '',
  supplierCode: '',
  weight: '',
  weightUnit: 'kg' as ProductWeightUnit,
  imageUrl: '',
  imageUrls: [] as string[],
  wholesaleTiers: [] as WholesaleDiscountTier[],
  hasVariants: false,
  variantSizeLabel: '',
  variants: [] as ProductVariant[],
});

export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  isOpen,
  onClose,
  initialProduct = null,
  isEditing = false,
  excludeProductId = null,
  extraReservedSkus = [],
  extraReservedBarcodes = [],
  mode = 'inventory',
  bcvRateOverride,
  defaultStock,
  initialPurchaseQuantity,
  zIndexClass = 'z-50',
  sessionKey,
  onSave,
  onToast,
  onCopyProductLink,
  isLinkCopied = false,
  onOpenManageCategories,
  categoryMutationEvent = null,
  freightPercentageHint,
  freightCostMultiplier,
  initialApplyFreight = true,
  existingWarehouseStockHint,
  existingVariantStockById,
  draftStorageKey,
  autoRestoreDraftOnOpen = false,
  onDraftChange,
}) => {
  const {
    products,
    categories,
    addCategory,
    modelCategories,
    addModelCategory,
    settings,
    exchangeGap,
    purchaseOrders,
  } = useApp();

  const isPurchaseOrder = mode === 'purchase_order';
  const resolvedDefaultStock = defaultStock !== undefined ? defaultStock : isPurchaseOrder ? 1 : 0;
  const effectiveExcludeId = excludeProductId ?? (initialProduct?.id || null);
  const fullInitialProduct =
    initialProduct && initialProduct.id ? (initialProduct as Product) : null;

  const rate =
    bcvRateOverride !== undefined && Number(bcvRateOverride) > 0
      ? Number(bcvRateOverride)
      : settings.bcvRate;
  const usdtRate = exchangeGap.usdtRate;
  const activeExchangeGap = useMemo(
    () => calculateExchangeGap(rate, usdtRate),
    [rate, usdtRate]
  );

  const [formData, setFormData] = useState(() =>
    buildInitialFormState((categories[0] || 'Accesorios') as ProductCategory, resolvedDefaultStock)
  );
  const [purchaseQuantity, setPurchaseQuantity] = useState<string>('1');
  const [applyFreight, setApplyFreight] = useState<boolean>(initialApplyFreight !== false);
  const [formError, setFormError] = useState<string | null>(null);
  const [newPhotoUrlInput, setNewPhotoUrlInput] = useState('');
  const [syncBsWithGap, setSyncBsWithGap] = useState(true);
  const [targetProfitMode, setTargetProfitMode] = useState<ProfitCalcMode>('margin');
  const [targetProfitInput, setTargetProfitInput] = useState<string>('30');
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryManualOverride, setCategoryManualOverride] = useState(false);
  const [isCategoryAutoApplied, setIsCategoryAutoApplied] = useState(false);
  const [isAddingInlineModel, setIsAddingInlineModel] = useState(false);
  const [newInlineModelName, setNewInlineModelName] = useState('');

  const [imagePreviewError, setImagePreviewError] = useState(false);
  const [isCompressingUpload, setIsCompressingUpload] = useState(false);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [showUrlInputInModal, setShowUrlInputInModal] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadingVariantId, setUploadingVariantId] = useState<string | null>(null);
  const [variantUrlModalId, setVariantUrlModalId] = useState<string | null>(null);
  const [variantUrlDraft, setVariantUrlDraft] = useState('');

  const [variantDraftSizes, setVariantDraftSizes] = useState<string[]>([]);
  const [variantCustomSizeInput, setVariantCustomSizeInput] = useState('');
  const [variantDraftColors, setVariantDraftColors] = useState<Array<{ name: string; hex: string }>>([]);
  const [variantCustomColorInput, setVariantCustomColorInput] = useState('');
  const [variantCustomColorHex, setVariantCustomColorHex] = useState('#111827');
  const [variantMatrixDefaultStock, setVariantMatrixDefaultStock] = useState<number>(1);
  const [copiedCodeKey, setCopiedCodeKey] = useState<string | null>(null);
  const [expandedVariantBarcodeId, setExpandedVariantBarcodeId] = useState<string | null>(null);
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);
  const [photoStudioTarget, setPhotoStudioTarget] = useState<
    | { kind: 'gallery' }
    | { kind: 'variant'; variantId: string; variantIndex: number; label: string }
    | null
  >(null);

  const variantsSectionRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  const lastSessionKeyRef = useRef<string | number | undefined>(undefined);
  const lastCategoryEventSeqRef = useRef<number>(0);

  type ProductFormState = ReturnType<typeof buildInitialFormState>;
  interface StoredProductFormDraft {
    formData: Partial<ProductFormState>;
    purchaseQuantity: string;
    applyFreight: boolean;
    targetProfitInput: string;
    syncBsWithGap: boolean;
    savedAt: string;
    strippedImagesCount?: number;
  }

  const [restoredDraftNotice, setRestoredDraftNotice] = useState(false);
  const [restoredStrippedImagesCount, setRestoredStrippedImagesCount] = useState(0);
  const [pendingProductDraft, setPendingProductDraft] = useState<StoredProductFormDraft | null>(null);
  const [productDraftSaved, setProductDraftSaved] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string>('');
  const [showCloseConfirmModal, setShowCloseConfirmModal] = useState(false);
  const isOpenRef = useRef(isOpen);
  const draftOwnedRef = useRef(false);
  const draftSkipNextSaveRef = useRef(false);
  const initialPrefillNameRef = useRef('');
  const latestProductDraftRef = useRef<{
    enabled: boolean;
    key: string | undefined;
    formData: ProductFormState;
    purchaseQuantity: string;
    applyFreight: boolean;
    targetProfitInput: string;
    syncBsWithGap: boolean;
    onDraftChange?: () => void;
  }>({
    enabled: false,
    key: undefined,
    formData,
    purchaseQuantity,
    applyFreight,
    targetProfitInput,
    syncBsWithGap,
    onDraftChange,
  });

  const canUseProductDraft = Boolean(!isEditing && draftStorageKey);
  isOpenRef.current = isOpen;
  latestProductDraftRef.current = {
    enabled: canUseProductDraft,
    key: draftStorageKey,
    formData,
    purchaseQuantity,
    applyFreight,
    targetProfitInput,
    syncBsWithGap,
    onDraftChange,
  };

  const hasMeaningfulProductDraft = (
    data: Partial<ProductFormState>,
    qty: string,
    ignorePrefillName = ''
  ): boolean => {
    const trimmedName = (data.name || '').trim();
    if (trimmedName && trimmedName !== ignorePrefillName.trim()) return true;
    if ((data.sku || '').trim()) return true;
    if ((data.barcode || '').trim()) return true;
    if ((data.description || '').trim()) return true;
    if ((data.brand || '').trim()) return true;
    if ((data.compatibility || '').trim()) return true;
    if ((data.warehouseLocation || '').trim()) return true;
    if ((data.invoiceDate || '').trim()) return true;
    if (Number(data.costPrice) > 0 || Number(data.salePrice) > 0 || Number(data.salePriceRefUSD) > 0) {
      return true;
    }
    if (Array.isArray(data.imageUrls) && data.imageUrls.length > 0) return true;
    if ((data.imageUrl || '').trim()) return true;
    if (data.hasVariants || (Array.isArray(data.variants) && data.variants.length > 0)) return true;
    if (Number(qty) > 1) return true;
    return false;
  };

  const readStoredProductDraft = (key?: string): StoredProductFormDraft | null => {
    if (!key || typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredProductFormDraft | null;
      if (!parsed || typeof parsed !== 'object' || !parsed.formData || typeof parsed.formData !== 'object') {
        return null;
      }
      if (!hasMeaningfulProductDraft(parsed.formData, parsed.purchaseQuantity || '1')) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  };

  const removeStoredProductDraft = (key?: string) => {
    removeDraftKey(key);
  };

  const applyStoredProductDraft = (
    draft: StoredProductFormDraft,
    defaultCat: ProductCategory
  ) => {
    const base = buildInitialFormState(defaultCat, resolvedDefaultStock);
    const saved = draft.formData || {};
    const savedCats =
      Array.isArray(saved.categories) && saved.categories.length > 0
        ? (saved.categories.filter(Boolean) as ProductCategory[])
        : saved.category
        ? [saved.category]
        : [defaultCat];
    const savedImages = Array.isArray(saved.imageUrls)
      ? saved.imageUrls.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
      : saved.imageUrl
      ? [saved.imageUrl]
      : [];
    const savedVariants = Array.isArray(saved.variants)
      ? saved.variants.map((v) => ({ ...v }))
      : [];
    const merged: ProductFormState = {
      ...base,
      ...saved,
      category: savedCats[0] || defaultCat,
      categories: savedCats,
      modelCategories: Array.isArray(saved.modelCategories) ? [...saved.modelCategories] : [],
      imageUrl: savedImages[0] || '',
      imageUrls: savedImages,
      wholesaleTiers: Array.isArray(saved.wholesaleTiers)
        ? normalizeWholesaleTiers(saved.wholesaleTiers)
        : [],
      hasVariants: Boolean(saved.hasVariants || savedVariants.length > 0),
      variants: savedVariants,
      weightUnit: (saved.weightUnit === 'g' ? 'g' : 'kg') as ProductWeightUnit,
    };
    setFormData(merged);
    setPurchaseQuantity(draft.purchaseQuantity && Number(draft.purchaseQuantity) > 0 ? String(draft.purchaseQuantity) : '1');
    setApplyFreight(draft.applyFreight !== false);
    setTargetProfitInput(draft.targetProfitInput || String(merged.targetProfitPct ?? 30));
    setSyncBsWithGap(draft.syncBsWithGap !== false);
    setRestoredStrippedImagesCount(Number(draft.strippedImagesCount) || 0);
    setDraftSavedAt(draft.savedAt || '');
  };

  const flushProductDraftSync = (updateNotice = false, forceSave = false): boolean => {
    const snap = latestProductDraftRef.current;
    if (!snap.enabled || !snap.key || !isOpenRef.current) return false;
    if (!forceSave && draftSkipNextSaveRef.current) return false;
    const meaningful = hasMeaningfulProductDraft(
      snap.formData,
      snap.purchaseQuantity,
      draftOwnedRef.current ? '' : initialPrefillNameRef.current
    );
    if (meaningful) {
      draftOwnedRef.current = true;
      const { cleaned: cleanedFormData, strippedCount } = stripBase64FromDraft(snap.formData);
      const savedAt = new Date().toISOString();
      const payload: StoredProductFormDraft = {
        formData: cleanedFormData,
        purchaseQuantity: snap.purchaseQuantity,
        applyFreight: snap.applyFreight,
        targetProfitInput: snap.targetProfitInput,
        syncBsWithGap: snap.syncBsWithGap,
        savedAt,
        ...(strippedCount > 0 ? { strippedImagesCount: strippedCount } : {}),
      };
      if (!isDraftPayloadWithinLimit(payload)) {
        // Fallback: drop imageUrl lists if payload is unexpectedly large
        payload.formData = {
          ...payload.formData,
          imageUrl: '',
          imageUrls: [],
        };
      }
      const ok = safeSetStorageJson(snap.key, payload);
      if (updateNotice && ok) {
        setProductDraftSaved(true);
        setDraftSavedAt(savedAt);
        setPendingProductDraft(null);
      }
      snap.onDraftChange?.();
      return ok;
    } else if (draftOwnedRef.current && !forceSave) {
      removeStoredProductDraft(snap.key);
      if (updateNotice) {
        setProductDraftSaved(false);
        setDraftSavedAt('');
      }
      snap.onDraftChange?.();
    }
    return false;
  };

  const showToast = (msg: string) => {
    if (onToast) onToast(msg);
  };

  const resetVariantBuilderDrafts = () => {
    setVariantDraftSizes([]);
    setVariantCustomSizeInput('');
    setVariantDraftColors([]);
    setVariantCustomColorInput('');
    setVariantCustomColorHex('#111827');
    setVariantMatrixDefaultStock(1);
    setUploadingVariantId(null);
    setVariantUrlModalId(null);
    setVariantUrlDraft('');
  };

  // Initialize form state ONLY on open transition (or explicit sessionKey change) so live Firestore snapshots never wipe in-progress edits
  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    const sessionChanged = isOpen && sessionKey !== undefined && sessionKey !== lastSessionKeyRef.current;
    wasOpenRef.current = isOpen;
    lastSessionKeyRef.current = sessionKey;

    if (!justOpened && !sessionChanged) return;

    const defaultCat = (categories[0] || 'Accesorios') as ProductCategory;
    resetVariantBuilderDrafts();
    setFormError(null);
    setUploadError(null);
    setImagePreviewError(false);
    setShowUrlInputInModal(false);
    setIsAddingCategory(false);
    setNewCategoryName('');
    setIsAddingInlineModel(false);
    setNewInlineModelName('');
    setNewPhotoUrlInput('');
    setTargetProfitMode('margin');
    setApplyFreight(initialApplyFreight !== false);

    if (initialProduct) {
      const baseProd: Product = {
        id: initialProduct.id || '',
        sku: initialProduct.sku || '',
        name: initialProduct.name || '',
        category: (initialProduct.category || defaultCat) as ProductCategory,
        categories: initialProduct.categories,
        description: initialProduct.description || '',
        costPrice: Number(initialProduct.costPrice) || 0,
        costCurrencyOrigin: initialProduct.costCurrencyOrigin,
        costPriceBs: initialProduct.costPriceBs,
        referenceCostUSD: initialProduct.referenceCostUSD,
        salePrice: Number(initialProduct.salePrice) || 0,
        salePriceRefUSD: initialProduct.salePriceRefUSD,
        salePriceBsBcv: initialProduct.salePriceBsBcv,
        targetProfitPct: initialProduct.targetProfitPct,
        unitOfMeasure: initialProduct.unitOfMeasure,
        tracksInventory: initialProduct.tracksInventory,
        productionTimeLabel: initialProduct.productionTimeLabel,
        productionTimeNote: initialProduct.productionTimeNote,
        stock: Number(initialProduct.stock ?? resolvedDefaultStock) || 0,
        minStock: Number(initialProduct.minStock ?? 2) || 0,
        brand: initialProduct.brand || '',
        compatibility: initialProduct.compatibility || '',
        modelCategories: initialProduct.modelCategories,
        imageUrl: initialProduct.imageUrl || '',
        imageUrls: initialProduct.imageUrls,
        barcode: initialProduct.barcode,
        warehouseLocation: initialProduct.warehouseLocation,
        invoiceDate: initialProduct.invoiceDate,
        supplierId: initialProduct.supplierId,
        supplierCode: initialProduct.supplierCode,
        weight: initialProduct.weight,
        weightUnit: initialProduct.weightUnit,
        wholesaleTiers: initialProduct.wholesaleTiers,
        hasVariants: initialProduct.hasVariants,
        variantSizeLabel: initialProduct.variantSizeLabel,
        variants: initialProduct.variants,
      };
      const pricing = calculateProductPricing(baseProd, rate, usdtRate);
      const normalizedDivisasCost =
        pricing.referenceCostUSD > 0 ? pricing.referenceCostUSD : baseProd.costPrice;
      const existingImages = getProductImages(baseProd, false);
      const rawUnit = (baseProd.unitOfMeasure || '').trim();
      const isPresetUnit = isPresetUnitOfMeasure(rawUnit);
      const normalizedExistingVariants = productHasVariants(baseProd)
        ? normalizeProductVariants(baseProd.variants).map((v) => ({
            ...v,
            costPrice:
              typeof v.costPrice === 'number' && v.costPrice > 0
                ? v.costPrice
                : normalizedDivisasCost > 0
                ? normalizedDivisasCost
                : undefined,
            salePrice:
              typeof v.salePrice === 'number' && v.salePrice > 0
                ? v.salePrice
                : baseProd.salePrice > 0
                ? baseProd.salePrice
                : undefined,
            salePriceRefUSD:
              typeof v.salePriceRefUSD === 'number' && v.salePriceRefUSD > 0
                ? v.salePriceRefUSD
                : pricing.salePriceRefUSD > 0
                ? pricing.salePriceRefUSD
                : undefined,
          }))
        : [];
      const existingCats = getProductCategories(baseProd);
      const finalCats = existingCats.length > 0 ? existingCats : [defaultCat];
      const hadExplicitCategory = Boolean(
        (initialProduct.category || '').trim() ||
          (Array.isArray(initialProduct.categories) &&
            initialProduct.categories.some((c) => Boolean((c || '').trim())))
      );
      setCategoryManualOverride(hadExplicitCategory);
      setIsCategoryAutoApplied(false);
      const tracksInv = productTracksInventory(baseProd);
      const initialStockVal =
        normalizedExistingVariants.length > 0 && tracksInv
          ? computeTotalVariantStock(normalizedExistingVariants)
          : baseProd.stock;

      setSyncBsWithGap(!isEditing && !(baseProd.salePrice > 0));
      setTargetProfitInput(String(baseProd.targetProfitPct ?? 30));
      setPurchaseQuantity(
        String(
          initialPurchaseQuantity !== undefined && initialPurchaseQuantity > 0
            ? initialPurchaseQuantity
            : initialStockVal > 0
            ? initialStockVal
            : 1
        )
      );
      setFormData({
        sku: baseProd.sku,
        barcode: baseProd.barcode || '',
        name: baseProd.name,
        category: finalCats[0] || defaultCat,
        categories: finalCats,
        description: baseProd.description,
        costPrice: normalizedDivisasCost,
        salePrice: baseProd.salePrice,
        salePriceRefUSD: pricing.salePriceRefUSD,
        targetProfitPct: baseProd.targetProfitPct ?? 30,
        unitOfMeasure: isPresetUnit ? rawUnit.toUpperCase() || 'UNIDAD' : 'CUSTOM',
        customUnitOfMeasure: isPresetUnit ? '' : rawUnit,
        stock: initialStockVal,
        minStock: baseProd.minStock,
        tracksInventory: tracksInv,
        productionTimeLabel: baseProd.productionTimeLabel || DEFAULT_PRODUCTION_TIME_LABEL,
        productionTimeNote: baseProd.productionTimeNote || DEFAULT_PRODUCTION_TIME_NOTE,
        brand: baseProd.brand,
        compatibility: baseProd.compatibility,
        modelCategories: Array.isArray(baseProd.modelCategories)
          ? [...baseProd.modelCategories]
          : [],
        warehouseLocation: baseProd.warehouseLocation || '',
        invoiceDate: baseProd.invoiceDate || '',
        supplierId: baseProd.supplierId || '',
        supplierCode: baseProd.supplierCode || '',
        weight:
          typeof baseProd.weight === 'number' &&
          Number.isFinite(baseProd.weight) &&
          baseProd.weight > 0
            ? String(baseProd.weight)
            : '',
        weightUnit: (baseProd.weightUnit === 'g' ? 'g' : 'kg') as ProductWeightUnit,
        imageUrl: existingImages[0] || '',
        imageUrls: existingImages,
        wholesaleTiers: normalizeWholesaleTiers(baseProd.wholesaleTiers),
        hasVariants: normalizedExistingVariants.length > 0,
        variantSizeLabel: (baseProd.variantSizeLabel || '').trim(),
        variants: normalizedExistingVariants,
      });
    } else {
      setSyncBsWithGap(true);
      setTargetProfitInput('30');
      setPurchaseQuantity(String(initialPurchaseQuantity && initialPurchaseQuantity > 0 ? initialPurchaseQuantity : 1));
      setCategoryManualOverride(false);
      setIsCategoryAutoApplied(false);
      setFormData(buildInitialFormState(defaultCat, resolvedDefaultStock));
    }

    draftSkipNextSaveRef.current = true;
    draftOwnedRef.current = false;
    setRestoredDraftNotice(false);
    setRestoredStrippedImagesCount(0);
    setPendingProductDraft(null);
    setProductDraftSaved(false);
    setDraftSavedAt('');
    setShowCloseConfirmModal(false);
    initialPrefillNameRef.current = !isEditing ? (initialProduct?.name || '').trim() : '';

    if (canUseProductDraft && draftStorageKey) {
      const existingDraft = readStoredProductDraft(draftStorageKey);
      if (existingDraft) {
        const shouldAutoRestore =
          autoRestoreDraftOnOpen ||
          (isPurchaseOrder && !initialPrefillNameRef.current);
        if (shouldAutoRestore) {
          applyStoredProductDraft(existingDraft, defaultCat);
          setCategoryManualOverride(
            Boolean(
              (existingDraft.formData?.category || '').trim() ||
                (Array.isArray(existingDraft.formData?.categories) &&
                  existingDraft.formData!.categories!.some((c) => Boolean((c || '').trim())))
            )
          );
          setIsCategoryAutoApplied(false);
          draftOwnedRef.current = true;
          setRestoredDraftNotice(true);
          setProductDraftSaved(true);
        } else {
          setPendingProductDraft(existingDraft);
        }
      }
    }

    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, sessionKey]);

  // Debounced auto-save (500ms) for unfinished new product drafts
  useEffect(() => {
    if (!isOpen || !canUseProductDraft) return;
    if (draftSkipNextSaveRef.current) {
      draftSkipNextSaveRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      flushProductDraftSync(true);
    }, 500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, canUseProductDraft, draftStorageKey, formData, purchaseQuantity, applyFreight, targetProfitInput, syncBsWithGap]);

  // Flush product draft on page exit / tab hide / unmount and warn before accidental reload
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleExitFlush = () => {
      flushProductDraftSync(false);
    };
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const snap = latestProductDraftRef.current;
      flushProductDraftSync(false);
      if (
        isOpenRef.current &&
        snap.enabled &&
        hasMeaningfulProductDraft(
          snap.formData,
          snap.purchaseQuantity,
          draftOwnedRef.current ? '' : initialPrefillNameRef.current
        )
      ) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushProductDraftSync(false);
      }
    };
    window.addEventListener('pagehide', handleExitFlush);
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', handleExitFlush);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibility);
      flushProductDraftSync(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep selected form categories synchronized if user renames/deletes a category via Inventory's category manager while open
  useEffect(() => {
    if (!categoryMutationEvent || categoryMutationEvent.seq === lastCategoryEventSeqRef.current) {
      return;
    }
    lastCategoryEventSeqRef.current = categoryMutationEvent.seq;
    if (!isOpen) return;

    if (categoryMutationEvent.type === 'rename') {
      const oldLower = categoryMutationEvent.oldName.trim().toLowerCase();
      setFormData((prev) => {
        const current = Array.isArray(prev.categories) ? prev.categories : [];
        const hasOld =
          current.some((c) => c.trim().toLowerCase() === oldLower) ||
          prev.category.trim().toLowerCase() === oldLower;
        if (!hasOld) return prev;
        const nextCats = normalizeProductCategories(
          current.map((c) =>
            c.trim().toLowerCase() === oldLower ? categoryMutationEvent.newName : c
          )
        );
        return {
          ...prev,
          categories: nextCats,
          category:
            prev.category.trim().toLowerCase() === oldLower
              ? (categoryMutationEvent.newName as ProductCategory)
              : nextCats[0] || prev.category,
        };
      });
    } else if (categoryMutationEvent.type === 'delete') {
      const targetLower = categoryMutationEvent.name.trim().toLowerCase();
      setFormData((prev) => {
        const current = Array.isArray(prev.categories) ? prev.categories : [];
        const filtered = current.filter((c) => c.trim().toLowerCase() !== targetLower);
        const nextCats =
          filtered.length > 0 ? filtered : [categoryMutationEvent.fallback as ProductCategory];
        return {
          ...prev,
          categories: nextCats,
          category: nextCats[0],
        };
      });
    }
  }, [categoryMutationEvent, isOpen]);

  const categoryDetection = useMemo(
    () => detectCategoryFromText(formData.name, formData.description, categories),
    [formData.name, formData.description, categories]
  );
  const suggestedCategory = categoryDetection.category;

  useEffect(() => {
    if (!isOpen) return;
    if (!suggestedCategory) {
      if (isCategoryAutoApplied) {
        setIsCategoryAutoApplied(false);
      }
      return;
    }
    if (categoryManualOverride) return;

    const currentCats = Array.isArray(formData.categories) ? formData.categories : [];
    const isEmpty = currentCats.length === 0;
    const canAutoReplace = isEmpty || isCategoryAutoApplied || (!isEditing && currentCats.length === 1);
    if (!canAutoReplace) return;

    const targetLower = suggestedCategory.trim().toLowerCase();
    const alreadyExact =
      currentCats.length === 1 && currentCats[0].trim().toLowerCase() === targetLower;
    if (alreadyExact) {
      if (!isCategoryAutoApplied) setIsCategoryAutoApplied(true);
      return;
    }

    setFormData((prev) => ({
      ...prev,
      category: suggestedCategory,
      categories: [suggestedCategory],
    }));
    setIsCategoryAutoApplied(true);
    if (formError) setFormError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, suggestedCategory, categoryManualOverride, isEditing]);

  const handleRestoreSuggestedCategory = () => {
    if (!suggestedCategory) return;
    setFormData((prev) => ({
      ...prev,
      category: suggestedCategory,
      categories: [suggestedCategory],
    }));
    setCategoryManualOverride(false);
    setIsCategoryAutoApplied(true);
    if (formError) setFormError(null);
    showToast(`✓ Categoría sugerida aplicada: ${suggestedCategory}`);
  };

  const handleClearProductDraft = () => {
    if (draftStorageKey) {
      removeStoredProductDraft(draftStorageKey);
    }
    draftOwnedRef.current = false;
    draftSkipNextSaveRef.current = true;
    setRestoredDraftNotice(false);
    setRestoredStrippedImagesCount(0);
    setPendingProductDraft(null);
    setProductDraftSaved(false);
    setDraftSavedAt('');
    initialPrefillNameRef.current = '';
    const defaultCat = (categories[0] || 'Accesorios') as ProductCategory;
    resetVariantBuilderDrafts();
    setFormError(null);
    setSyncBsWithGap(true);
    setTargetProfitInput('30');
    setApplyFreight(initialApplyFreight !== false);
    setPurchaseQuantity(String(initialPurchaseQuantity && initialPurchaseQuantity > 0 ? initialPurchaseQuantity : 1));
    setCategoryManualOverride(false);
    setIsCategoryAutoApplied(false);
    setFormData(buildInitialFormState(defaultCat, resolvedDefaultStock));
    onDraftChange?.();
  };

  const handleManualSaveDraft = () => {
    if (!canUseProductDraft || !draftStorageKey) return;
    const meaningful = hasMeaningfulProductDraft(formData, purchaseQuantity);
    if (!meaningful) {
      showToast('Escribe al menos un campo (nombre, SKU, precio, etc.) antes de guardar borrador.');
      return;
    }
    draftSkipNextSaveRef.current = false;
    const ok = flushProductDraftSync(true, true);
    if (ok) {
      const strippedNow = stripBase64FromDraft(formData).strippedCount;
      showToast(
        strippedNow > 0
          ? `✓ Borrador guardado localmente (no se publicó en inventario). ${strippedNow} foto(s) local(es) no se guardaron.`
          : '✓ Borrador guardado localmente (no se publicó en inventario).'
      );
    } else {
      showToast('⚠️ No se pudo guardar el borrador en este navegador.');
    }
  };

  const finalizeCloseModal = () => {
    setShowCloseConfirmModal(false);
    setIsAddingCategory(false);
    setNewCategoryName('');
    setIsAddingInlineModel(false);
    setNewInlineModelName('');
    onClose();
  };

  const handleCloseModal = () => {
    const hasUnsaved =
      canUseProductDraft &&
      !pendingProductDraft &&
      hasMeaningfulProductDraft(
        formData,
        purchaseQuantity,
        draftOwnedRef.current ? '' : initialPrefillNameRef.current
      );
    if (hasUnsaved) {
      // Safeguard draft immediately before asking confirmation
      flushProductDraftSync(true, true);
      setShowCloseConfirmModal(true);
      return;
    }
    flushProductDraftSync(false);
    finalizeCloseModal();
  };

  const setValidationError = (msg: string) => {
    setFormError(msg);
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const activeFreightPct =
    isPurchaseOrder && freightPercentageHint !== undefined && freightPercentageHint > 0
      ? freightPercentageHint
      : 0;
  const activeFreightMultiplier =
    isPurchaseOrder && applyFreight && activeFreightPct > 0
      ? freightCostMultiplier !== undefined && freightCostMultiplier > 1
        ? freightCostMultiplier
        : 1 + activeFreightPct / 100
      : 1;
  const isFreightAppliedToItem = isPurchaseOrder && applyFreight && activeFreightMultiplier > 1;

  const formPricing = useMemo(() => {
    const baseCostUSD = Math.max(0, Number(formData.costPrice) || 0);
    const costWithFreightUSD =
      isFreightAppliedToItem && baseCostUSD > 0
        ? round2(baseCostUSD * activeFreightMultiplier)
        : baseCostUSD;
    const freightAddedPerUnitUSD =
      isFreightAppliedToItem && baseCostUSD > 0
        ? round2(costWithFreightUSD - baseCostUSD)
        : 0;
    const costUSD = costWithFreightUSD;
    const saleUsdBcv = Math.max(0, Number(formData.salePrice) || 0);
    const saleBsBcv = round2(saleUsdBcv * rate);
    const analysis = calculateProductPricing(
      {
        costPrice: costUSD,
        costCurrencyOrigin: 'DIVISAS',
        costPriceBs: round2(costUSD * usdtRate),
        referenceCostUSD: costUSD,
        salePrice: saleUsdBcv,
        salePriceRefUSD: formData.salePriceRefUSD,
        salePriceBsBcv: saleBsBcv,
      },
      rate,
      usdtRate
    );
    return {
      baseCostUSD,
      costWithFreightUSD,
      freightAddedPerUnitUSD,
      costUSD,
      saleBsBcv,
      analysis,
    };
  }, [
    formData.costPrice,
    formData.salePrice,
    formData.salePriceRefUSD,
    rate,
    usdtRate,
    isFreightAppliedToItem,
    activeFreightMultiplier,
  ]);

  const formVariantSummary = useMemo(() => {
    if (!formData.hasVariants || formData.variants.length === 0) {
      return null;
    }
    const analyses = formData.variants.map((v) => {
      const baseCostUSD = Math.max(0, Number(v.costPrice) || 0);
      const effectiveCostUSD =
        isFreightAppliedToItem && baseCostUSD > 0
          ? round2(baseCostUSD * activeFreightMultiplier)
          : baseCostUSD;
      const saleUsdBcv = Math.max(0, Number(v.salePrice) || 0);
      const refUSD = Math.max(0, Number(v.salePriceRefUSD) || 0);
      return {
        costUSD: baseCostUSD,
        effectiveCostUSD,
        saleUsdBcv,
        saleBsBcv: round2(saleUsdBcv * rate),
        analysis: calculateProductPricing(
          {
            costPrice: effectiveCostUSD,
            costCurrencyOrigin: 'DIVISAS',
            costPriceBs: round2(effectiveCostUSD * usdtRate),
            referenceCostUSD: effectiveCostUSD,
            salePrice: saleUsdBcv,
            salePriceRefUSD: refUSD,
            salePriceBsBcv: round2(saleUsdBcv * rate),
          },
          rate,
          usdtRate
        ),
      };
    });
    const salePrices = analyses.map((a) => a.saleUsdBcv).filter((n) => n > 0);
    const costPrices = analyses.map((a) => a.costUSD).filter((n) => n > 0);
    const effCostPrices = analyses.map((a) => a.effectiveCostUSD).filter((n) => n > 0);
    const refPrices = analyses.map((a) => a.analysis.salePriceRefUSD).filter((n) => n > 0);

    const minSale = salePrices.length > 0 ? Math.min(...salePrices) : 0;
    const maxSale = salePrices.length > 0 ? Math.max(...salePrices) : 0;
    const minCost = costPrices.length > 0 ? Math.min(...costPrices) : 0;
    const maxCost = costPrices.length > 0 ? Math.max(...costPrices) : 0;
    const minCostWithFreight = effCostPrices.length > 0 ? Math.min(...effCostPrices) : 0;
    const maxCostWithFreight = effCostPrices.length > 0 ? Math.max(...effCostPrices) : 0;
    const minRef = refPrices.length > 0 ? Math.min(...refPrices) : 0;
    const maxRef = refPrices.length > 0 ? Math.max(...refPrices) : 0;

    return {
      minSale,
      maxSale,
      minSaleBs: round2(minSale * rate),
      maxSaleBs: round2(maxSale * rate),
      minCost,
      maxCost,
      minCostWithFreight,
      maxCostWithFreight,
      minRef,
      maxRef,
      hasSaleRange: minSale !== maxSale,
      hasCostRange: minCost !== maxCost,
      hasCostWithFreightRange: minCostWithFreight !== maxCostWithFreight,
      hasRefRange: minRef !== maxRef,
      missingPriceCount: formData.variants.filter((v) => !(Number(v.salePrice) > 0)).length,
    };
  }, [
    formData.hasVariants,
    formData.variants,
    rate,
    usdtRate,
    isFreightAppliedToItem,
    activeFreightMultiplier,
  ]);

  const formPurchaseSummary = useMemo(() => {
    if (!formData.tracksInventory) {
      const qty = round3(Math.max(0, parseFloat(purchaseQuantity) || 0));
      const anchorVariant =
        formData.hasVariants && formData.variants.length > 0
          ? [...formData.variants].sort(
              (a, b) => (Number(a.salePrice) || 0) - (Number(b.salePrice) || 0)
            )[0]
          : undefined;
      const unitCost = anchorVariant
        ? Math.max(0, Number(anchorVariant.costPrice) || 0)
        : Math.max(0, Number(formData.costPrice) || 0);
      return { quantity: qty, totalUSD: round2(qty * unitCost) };
    }
    if (formData.hasVariants && formData.variants.length > 0) {
      const qty = computeTotalVariantStock(formData.variants);
      const totalUSD = round2(
        formData.variants.reduce(
          (sum, v) => sum + Math.max(0, Number(v.stock) || 0) * Math.max(0, Number(v.costPrice) || 0),
          0
        )
      );
      return { quantity: qty, totalUSD };
    }
    const qty = round3(Math.max(0, Number(formData.stock) || 0));
    const unitCost = Math.max(0, Number(formData.costPrice) || 0);
    return { quantity: qty, totalUSD: round2(qty * unitCost) };
  }, [
    formData.tracksInventory,
    formData.hasVariants,
    formData.variants,
    formData.stock,
    formData.costPrice,
    purchaseQuantity,
  ]);

  const handleSalePriceRefUsdChange = (raw: string) => {
    const val = Math.max(0, parseFloat(raw) || 0);
    setFormData((prev) => {
      if (syncBsWithGap) {
        const nextBs = round2(val * usdtRate);
        const nextUsdBcv = rate > 0 ? round2(nextBs / rate) : val;
        return {
          ...prev,
          salePriceRefUSD: val,
          salePrice: nextUsdBcv,
        };
      }
      return {
        ...prev,
        salePriceRefUSD: val,
      };
    });
  };

  const handleSalePriceUsdBcvChange = (raw: string) => {
    const usdBcv = Math.max(0, parseFloat(raw) || 0);
    const nextBs = round2(usdBcv * rate);
    const nextRefUsd = usdtRate > 0 ? round2(nextBs / usdtRate) : usdBcv;
    setFormData((prev) => ({
      ...prev,
      salePrice: usdBcv,
      ...(syncBsWithGap ? { salePriceRefUSD: nextRefUsd } : {}),
    }));
  };

  const handleApplyTargetProfitSuggestion = () => {
    const pct = parseFloat(targetProfitInput);
    if (isNaN(pct) || pct < 0) return;
    const suggested = suggestPriceFromTargetProfit({
      referenceCostUSD: formPricing.costUSD,
      targetPct: pct,
      mode: targetProfitMode,
      bcvRate: rate,
      usdtRate,
    });
    setFormData((prev) => ({
      ...prev,
      salePriceRefUSD: suggested.salePriceRefUSD,
      salePrice: suggested.salePriceUsdBcv,
      targetProfitPct: pct,
    }));
  };

  const syncFormPhotos = (nextPhotos: string[]) => {
    const cleaned = nextPhotos.filter(Boolean).slice(0, MAX_PRODUCT_IMAGES);
    setFormData((prev) => ({
      ...prev,
      imageUrls: cleaned,
      imageUrl: cleaned[0] || '',
    }));
  };

  const handleAddExternalPhotoUrl = () => {
    const converted = normalizeImageUrl(newPhotoUrlInput);
    if (!converted) return;
    setImagePreviewError(false);
    setUploadError(null);
    setFormData((prev) => {
      const current =
        Array.isArray(prev.imageUrls) && prev.imageUrls.length > 0
          ? prev.imageUrls
          : prev.imageUrl
          ? [prev.imageUrl]
          : [];
      if (current.length >= MAX_PRODUCT_IMAGES) {
        setUploadError(
          `Máximo ${MAX_PRODUCT_IMAGES} fotos por repuesto. Elimina una para agregar otra.`
        );
        return prev;
      }
      if (current.includes(converted)) {
        return prev;
      }
      const next = [...current, converted];
      return { ...prev, imageUrls: next, imageUrl: next[0] || '' };
    });
    setNewPhotoUrlInput('');

    if (isGoogleDriveUrl(converted)) {
      fetch(`/api/image-proxy?url=${encodeURIComponent(converted)}`)
        .then(async (res) => {
          if (res.status === 403) {
            const errJson = await res.json().catch(() => null);
            if (errJson?.requiresPublicAccess) {
              setUploadError(
                '⚠️ Ese enlace de Google Drive es privado y no saldrá en las facturas PDF. Compártelo como «Cualquier persona con el enlace» o sube la foto directamente con el botón de cámara.'
              );
            }
          }
        })
        .catch(() => {});
    }
  };

  const processSelectedModalFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files || []);
    if (fileArray.length === 0) return;

    const validImageFiles = fileArray.filter((f) => f.type.startsWith('image/'));
    if (validImageFiles.length === 0) {
      setUploadError('Selecciona archivos de imagen válidos (JPG, PNG o WebP).');
      return;
    }

    const currentPhotos =
      Array.isArray(formData.imageUrls) && formData.imageUrls.length > 0
        ? formData.imageUrls
        : formData.imageUrl
        ? [formData.imageUrl]
        : [];
    const remainingSlots = MAX_PRODUCT_IMAGES - currentPhotos.length;
    if (remainingSlots <= 0) {
      setUploadError(
        `Ya tienes el máximo de ${MAX_PRODUCT_IMAGES} fotos. Elimina una para agregar más.`
      );
      return;
    }

    const filesToProcess = validImageFiles.slice(0, remainingSlots);
    setUploadError(
      validImageFiles.length > remainingSlots
        ? `Solo se agregaron ${remainingSlots} foto(s) para respetar el límite de ${MAX_PRODUCT_IMAGES} por repuesto.`
        : null
    );
    setIsCompressingUpload(true);
    try {
      const uploadedUrls: string[] = [];
      const prefix =
        formData.sku.trim() || formData.name.trim() || effectiveExcludeId || 'producto';
      for (const file of filesToProcess) {
        const storageUrl = await uploadImageToGoogleDrive(file, 'products', prefix, 1080, 0.82);
        uploadedUrls.push(storageUrl);
      }
      setImagePreviewError(false);
      setFormData((prev) => {
        const base =
          Array.isArray(prev.imageUrls) && prev.imageUrls.length > 0
            ? prev.imageUrls
            : prev.imageUrl
            ? [prev.imageUrl]
            : [];
        const cleanBase = base.filter((u) => !isBase64ImageUrl(u));
        const merged = [...cleanBase, ...uploadedUrls].slice(0, MAX_PRODUCT_IMAGES);
        return {
          ...prev,
          imageUrls: merged,
          imageUrl: merged[0] || '',
        };
      });
    } catch (err: any) {
      setUploadError(err?.message || 'No se pudieron subir las fotos a Google Drive.');
    } finally {
      setIsCompressingUpload(false);
    }
  };

  const handleSetPrimaryPhoto = (index: number) => {
    const current =
      Array.isArray(formData.imageUrls) && formData.imageUrls.length > 0
        ? [...formData.imageUrls]
        : formData.imageUrl
        ? [formData.imageUrl]
        : [];
    if (index <= 0 || index >= current.length) return;
    const [picked] = current.splice(index, 1);
    syncFormPhotos([picked, ...current]);
  };

  const handleMovePhoto = (index: number, delta: -1 | 1) => {
    const current =
      Array.isArray(formData.imageUrls) && formData.imageUrls.length > 0
        ? [...formData.imageUrls]
        : formData.imageUrl
        ? [formData.imageUrl]
        : [];
    const target = index + delta;
    if (target < 0 || target >= current.length) return;
    [current[index], current[target]] = [current[target], current[index]];
    syncFormPhotos(current);
  };

  const handleRemovePhoto = (index: number) => {
    const current =
      Array.isArray(formData.imageUrls) && formData.imageUrls.length > 0
        ? [...formData.imageUrls]
        : formData.imageUrl
        ? [formData.imageUrl]
        : [];
    current.splice(index, 1);
    syncFormPhotos(current);
    setImagePreviewError(false);
    setUploadError(null);
  };

  const handleLocalImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;
    await processSelectedModalFiles(files);
  };

  const handleUploadVariantPhoto = async (
    variantId: string,
    variantIndex: number,
    files: FileList | null
  ) => {
    const file = files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Selecciona un archivo de imagen válido (JPG, PNG o WebP).');
      return;
    }
    const targetVariant = formData.variants[variantIndex];
    const prefix =
      (targetVariant?.sku || '').trim() ||
      (targetVariant?.size || '').trim() ||
      formData.name.trim() ||
      effectiveExcludeId ||
      'variante';
    setUploadError(null);
    setUploadingVariantId(variantId);
    try {
      const storageUrl = await uploadImageToGoogleDrive(file, 'products', prefix, 1080, 0.82);
      setFormData((prev) => ({
        ...prev,
        variants: prev.variants.map((it, idx) =>
          (variantId ? it.id === variantId : idx === variantIndex)
            ? { ...it, imageUrl: storageUrl }
            : it
        ),
      }));
      setVariantUrlModalId(null);
      setVariantUrlDraft('');
    } catch (err: any) {
      setUploadError(err?.message || 'No se pudo subir la foto de la variante.');
    } finally {
      setUploadingVariantId((prev) => (prev === variantId ? null : prev));
    }
  };

  const handleConfirmStudioPhoto = async (
    file: File,
    meta: { format: 'image/webp' | 'image/jpeg'; sizeBytes: number }
  ) => {
    const target = photoStudioTarget;
    if (!target) return;

    const fmtLabel = meta.format === 'image/webp' ? 'WebP' : 'JPG';
    const kbLabel = Math.max(1, Math.round(meta.sizeBytes / 1024));

    if (target.kind === 'variant') {
      const targetVariant = formData.variants[target.variantIndex];
      const prefix =
        (targetVariant?.sku || '').trim() ||
        (targetVariant?.size || '').trim() ||
        formData.name.trim() ||
        effectiveExcludeId ||
        'variante';
      setUploadError(null);
      setUploadingVariantId(target.variantId);
      try {
        const storageUrl = await uploadPreprocessedImageToGoogleDrive(
          file,
          'products',
          prefix
        );
        setFormData((prev) => ({
          ...prev,
          variants: prev.variants.map((it, idx) =>
            (target.variantId ? it.id === target.variantId : idx === target.variantIndex)
              ? { ...it, imageUrl: storageUrl }
              : it
          ),
        }));
        setVariantUrlModalId(null);
        setVariantUrlDraft('');
        showToast?.(`✓ Foto 1000×1000 (${fmtLabel}, ${kbLabel} KB) guardada en la variante.`);
      } finally {
        setUploadingVariantId((prev) => (prev === target.variantId ? null : prev));
      }
      return;
    }

    const currentPhotos =
      Array.isArray(formData.imageUrls) && formData.imageUrls.length > 0
        ? formData.imageUrls
        : formData.imageUrl
        ? [formData.imageUrl]
        : [];
    if (currentPhotos.length >= MAX_PRODUCT_IMAGES) {
      throw new Error(
        `Ya tienes el máximo de ${MAX_PRODUCT_IMAGES} fotos. Elimina una para agregar más.`
      );
    }

    const prefix =
      formData.sku.trim() || formData.name.trim() || effectiveExcludeId || 'producto';
    setUploadError(null);
    setIsCompressingUpload(true);
    try {
      const storageUrl = await uploadPreprocessedImageToGoogleDrive(
        file,
        'products',
        prefix
      );
      setImagePreviewError(false);
      setFormData((prev) => {
        const base =
          Array.isArray(prev.imageUrls) && prev.imageUrls.length > 0
            ? prev.imageUrls
            : prev.imageUrl
            ? [prev.imageUrl]
            : [];
        const cleanBase = base.filter((u) => !isBase64ImageUrl(u));
        const merged = [...cleanBase, storageUrl].slice(0, MAX_PRODUCT_IMAGES);
        return {
          ...prev,
          imageUrls: merged,
          imageUrl: merged[0] || '',
        };
      });
      showToast?.(`✓ Foto 1000×1000 (${fmtLabel}, ${kbLabel} KB) agregada con fondo blanco.`);
    } finally {
      setIsCompressingUpload(false);
    }
  };

  const findExternalSkuOwner = (cleanLower: string): DuplicateSkuOwner | null => {
    if (!cleanLower) return null;
    return findDuplicateSkuOwner(products, cleanLower, {
      excludeProductId: effectiveExcludeId,
      extraReservedSkus,
    });
  };

  const findExternalBarcodeOwner = (cleanLower: string): { name: string; inOrder?: boolean } | null => {
    if (!cleanLower) return null;
    const otherProd = products.find((p) => {
      if (effectiveExcludeId && p.id === effectiveExcludeId) return false;
      if (!productHasVariants(p) && (p.barcode || '').trim().toLowerCase() === cleanLower) {
        return true;
      }
      if (productHasVariants(p)) {
        return p.variants!.some((v) => (v.barcode || '').trim().toLowerCase() === cleanLower);
      }
      return false;
    });
    if (otherProd) return { name: otherProd.name };

    const reserved = extraReservedBarcodes.find(
      (r) => (r.barcode || '').trim().toLowerCase() === cleanLower
    );
    if (reserved) return { name: reserved.name, inOrder: true };
    return null;
  };

  const findVariantSkuConflict = (
    rawSku: string,
    currentVariantId: string,
    currentIndex: number
  ): string | null => {
    const clean = rawSku.trim().toLowerCase();
    if (!clean) return null;

    const intraDup = formData.variants.find(
      (v, idx) =>
        (currentVariantId ? v.id !== currentVariantId : idx !== currentIndex) &&
        (v.sku || '').trim().toLowerCase() === clean
    );
    if (intraDup) {
      return 'Repetido en otra variante de este artículo';
    }

    const owner = findExternalSkuOwner(clean);
    if (owner) {
      if (owner.inOrder) return `Ya usado en esta orden: ${owner.name}`;
      if (owner.isVariant) {
        return `Ya usado en variante${owner.variantLabel ? ` (${owner.variantLabel})` : ''} de: ${owner.name}`;
      }
      return `Ya usado en: ${owner.name}`;
    }
    return null;
  };

  const findVariantBarcodeConflict = (
    rawBarcode: string,
    currentVariantId: string,
    currentIndex: number
  ): string | null => {
    const clean = rawBarcode.trim().toLowerCase();
    if (!clean) return null;

    const intraDup = formData.variants.find(
      (v, idx) =>
        (currentVariantId ? v.id !== currentVariantId : idx !== currentIndex) &&
        (v.barcode || '').trim().toLowerCase() === clean
    );
    if (intraDup) {
      return 'Repetido en otra variante de este artículo';
    }

    const owner = findExternalBarcodeOwner(clean);
    if (owner) {
      return owner.inOrder ? `Ya usado en esta orden: ${owner.name}` : `Ya usado en: ${owner.name}`;
    }
    return null;
  };

  const normalizedFormSku = normalizeSkuKey(formData.sku);
  const duplicateSkuProduct = useMemo(() => {
    if (!normalizedFormSku || formData.hasVariants) return null;
    return findExternalSkuOwner(normalizedFormSku);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, extraReservedSkus, normalizedFormSku, effectiveExcludeId, formData.hasVariants]);

  const activeVariantSkuConflict = useMemo(() => {
    if (!formData.hasVariants) return null;
    for (let idx = 0; idx < formData.variants.length; idx++) {
      const variant = formData.variants[idx];
      const vSku = (variant.sku || '').trim();
      if (!vSku) continue;
      const conflict = findVariantSkuConflict(vSku, variant.id, idx);
      if (conflict) {
        return { sku: vSku, message: conflict, index: idx };
      }
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, extraReservedSkus, effectiveExcludeId, formData.hasVariants, formData.variants]);

  const hasAnySkuConflict = formData.hasVariants
    ? Boolean(activeVariantSkuConflict)
    : Boolean(duplicateSkuProduct);

  const duplicateSkuAlertText = useMemo(() => {
    if (!formData.hasVariants && duplicateSkuProduct) {
      return formatDuplicateSkuMessage(formData.sku, duplicateSkuProduct, false);
    }
    if (formData.hasVariants && activeVariantSkuConflict) {
      return `⚠️ SKU de variante "${activeVariantSkuConflict.sku}" duplicado: ${activeVariantSkuConflict.message}. No se permiten códigos repetidos.`;
    }
    return null;
  }, [formData.hasVariants, formData.sku, duplicateSkuProduct, activeVariantSkuConflict]);

  const lastAlertedSkuKeyRef = useRef<string>('');
  useEffect(() => {
    if (!isOpen) {
      lastAlertedSkuKeyRef.current = '';
      return;
    }
    if (!duplicateSkuAlertText) {
      lastAlertedSkuKeyRef.current = '';
      return;
    }
    const alertKey = formData.hasVariants
      ? `var:${activeVariantSkuConflict?.index}:${normalizeSkuKey(activeVariantSkuConflict?.sku)}`
      : `main:${normalizedFormSku}`;
    if (lastAlertedSkuKeyRef.current !== alertKey) {
      lastAlertedSkuKeyRef.current = alertKey;
      showToast?.(duplicateSkuAlertText);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, duplicateSkuAlertText, formData.hasVariants, normalizedFormSku, activeVariantSkuConflict?.sku, activeVariantSkuConflict?.index]);

  const collectUsedSkus = (excludeVariantIndex?: number): Set<string> => {
    const used = new Set<string>();
    products.forEach((p) => {
      if (effectiveExcludeId && p.id === effectiveExcludeId) return;
      if (p.sku && p.sku.trim()) used.add(p.sku.trim().toUpperCase());
      if (Array.isArray(p.variants)) {
        p.variants.forEach((v) => {
          if (v.sku && v.sku.trim()) used.add(v.sku.trim().toUpperCase());
        });
      }
    });
    extraReservedSkus.forEach((r) => {
      if (r.sku && r.sku.trim()) used.add(r.sku.trim().toUpperCase());
    });
    formData.variants.forEach((v, idx) => {
      if (excludeVariantIndex !== undefined && idx === excludeVariantIndex) return;
      if (v.sku && v.sku.trim()) used.add(v.sku.trim().toUpperCase());
    });
    return used;
  };

  const collectUsedBarcodes = (excludeVariantIndex?: number): Set<string> => {
    const used = new Set<string>();
    products.forEach((p) => {
      if (effectiveExcludeId && p.id === effectiveExcludeId) return;
      if (p.barcode && p.barcode.trim()) used.add(p.barcode.trim());
      if (Array.isArray(p.variants)) {
        p.variants.forEach((v) => {
          if (v.barcode && v.barcode.trim()) used.add(v.barcode.trim());
        });
      }
    });
    extraReservedBarcodes.forEach((r) => {
      if (r.barcode && r.barcode.trim()) used.add(r.barcode.trim());
    });
    formData.variants.forEach((v, idx) => {
      if (excludeVariantIndex !== undefined && idx === excludeVariantIndex) return;
      if (v.barcode && v.barcode.trim()) used.add(v.barcode.trim());
    });
    return used;
  };

  const copyCodeValue = async (rawValue: string, fieldKey: string, label: string) => {
    const clean = (rawValue || '').trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = clean;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        // ignore
      }
      document.body.removeChild(ta);
    }
    setCopiedCodeKey(fieldKey);
    showToast(`✓ ${label} copiado: ${clean}`);
    window.setTimeout(() => {
      setCopiedCodeKey((prev) => (prev === fieldKey ? null : prev));
    }, 1800);
  };

  const handleGenerateMainSku = () => {
    const usedSkus = collectUsedSkus();
    const generated = generateShortSku({
      name: formData.name,
      description: formData.description,
      category: formData.category,
      brand: formData.brand,
      existingSkus: usedSkus,
    });
    setFormData((prev) => ({ ...prev, sku: generated }));
    if (formError) setFormError(null);
    showToast(
      formData.name.trim() || formData.description.trim()
        ? `✓ SKU generado: ${generated}`
        : `SKU generado: ${generated} (escribe el nombre/descripción para hacerlo más específico)`
    );
  };

  const handleGenerateMainBarcode = () => {
    const usedBarcodes = collectUsedBarcodes();
    const generated = generateEan8Barcode(usedBarcodes);
    setFormData((prev) => ({ ...prev, barcode: generated }));
    if (formError) setFormError(null);
    showToast(`✓ Código de barra EAN-8 generado: ${generated}`);
  };

  const handleGenerateMainBoth = () => {
    const usedSkus = collectUsedSkus();
    const usedBarcodes = collectUsedBarcodes();
    const nextSku = generateShortSku({
      name: formData.name,
      description: formData.description,
      category: formData.category,
      brand: formData.brand,
      existingSkus: usedSkus,
    });
    const nextBarcode = generateEan8Barcode(usedBarcodes);
    setFormData((prev) => ({ ...prev, sku: nextSku, barcode: nextBarcode }));
    if (formError) setFormError(null);
    showToast(`✓ SKU (${nextSku}) y código de barra (${nextBarcode}) generados`);
  };

  const handleGenerateVariantSku = (vIdx: number) => {
    const target = formData.variants[vIdx];
    if (!target) return;
    const usedSkus = collectUsedSkus(vIdx);
    const variantLabel = formatProductVariantLabel(target, formData.variantSizeLabel) || `${vIdx + 1}`;
    const generated = generateShortSku({
      name: formData.name,
      description: formData.description,
      category: formData.category,
      brand: formData.brand,
      variantLabel,
      existingSkus: usedSkus,
    });
    setFormData((prev) => ({
      ...prev,
      variants: prev.variants.map((it, i) => (i === vIdx ? { ...it, sku: generated } : it)),
    }));
    if (formError) setFormError(null);
    showToast(`✓ SKU de variante generado: ${generated}`);
  };

  const handleGenerateVariantBarcode = (vIdx: number) => {
    const target = formData.variants[vIdx];
    if (!target) return;
    const usedBarcodes = collectUsedBarcodes(vIdx);
    const generated = generateEan8Barcode(usedBarcodes);
    setFormData((prev) => ({
      ...prev,
      variants: prev.variants.map((it, i) =>
        i === vIdx ? { ...it, barcode: generated } : it
      ),
    }));
    if (formError) setFormError(null);
    showToast(`✓ Código de barra EAN-8 generado: ${generated}`);
  };

  const handleGenerateMissingVariantCodes = () => {
    const usedSkus = collectUsedSkus();
    const usedBarcodes = collectUsedBarcodes();
    let skuCount = 0;
    let barcodeCount = 0;
    const nextVariants = formData.variants.map((v, idx) => {
      let sku = (v.sku || '').trim();
      let barcode = (v.barcode || '').trim();
      if (!sku) {
        const variantLabel = formatProductVariantLabel(v, formData.variantSizeLabel) || `${idx + 1}`;
        sku = generateShortSku({
          name: formData.name,
          description: formData.description,
          category: formData.category,
          brand: formData.brand,
          variantLabel,
          existingSkus: usedSkus,
        });
        usedSkus.add(sku.toUpperCase());
        skuCount += 1;
      }
      if (!barcode) {
        barcode = generateEan8Barcode(usedBarcodes);
        usedBarcodes.add(barcode);
        barcodeCount += 1;
      }
      return { ...v, sku, barcode };
    });
    if (skuCount === 0 && barcodeCount === 0) {
      showToast('Todas las variantes ya tienen SKU y código de barra.');
      return;
    }
    setFormData((prev) => ({ ...prev, variants: nextVariants }));
    if (formError) setFormError(null);
    showToast(`✓ Generados ${skuCount} SKU y ${barcodeCount} códigos de barra.`);
  };

  const handleCreateCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    const result = addCategory(trimmed);
    setCategoryManualOverride(true);
    setIsCategoryAutoApplied(false);
    setFormData((prev) => {
      const current = Array.isArray(prev.categories) ? prev.categories : [];
      const nextCats = normalizeProductCategories([...current, result.category]);
      return {
        ...prev,
        categories: nextCats,
        category: nextCats[0] || result.category,
      };
    });
    setIsAddingCategory(false);
    setNewCategoryName('');
    showToast(
      result.added
        ? `✓ Categoría "${result.category}" agregada y seleccionada.`
        : `✓ Categoría "${result.category}" seleccionada.`
    );
  };

  const handleToggleFormCategory = (catName: string) => {
    setCategoryManualOverride(true);
    setIsCategoryAutoApplied(false);
    setFormData((prev) => {
      const current = Array.isArray(prev.categories) ? prev.categories : [];
      const targetLower = catName.trim().toLowerCase();
      const exists = current.some((c) => c.trim().toLowerCase() === targetLower);
      const next = exists
        ? current.filter((c) => c.trim().toLowerCase() !== targetLower)
        : normalizeProductCategories([...current, catName]);
      return {
        ...prev,
        categories: next,
        category: next[0] || prev.category,
      };
    });
    if (formError) setFormError(null);
  };

  const handleToggleFormModelCategory = (modelName: string) => {
    setFormData((prev) => {
      const current = Array.isArray(prev.modelCategories) ? prev.modelCategories : [];
      const exists = current.some((m) => m.toLowerCase() === modelName.toLowerCase());
      const next = exists
        ? current.filter((m) => m.toLowerCase() !== modelName.toLowerCase())
        : [...current, modelName];
      return { ...prev, modelCategories: next };
    });
  };

  const handleCreateInlineModelCategory = () => {
    const trimmed = newInlineModelName.trim();
    if (!trimmed) return;
    const res = addModelCategory(trimmed);
    if (res.modelCategory) {
      setFormData((prev) => {
        const current = Array.isArray(prev.modelCategories) ? prev.modelCategories : [];
        if (current.some((m) => m.toLowerCase() === res.modelCategory.toLowerCase())) {
          return prev;
        }
        return { ...prev, modelCategories: [...current, res.modelCategory] };
      });
      showToast(
        res.added
          ? `✓ Modelo "${res.modelCategory}" creado y asignado al repuesto.`
          : `✓ Modelo "${res.modelCategory}" asignado al repuesto.`
      );
    }
    setNewInlineModelName('');
    setIsAddingInlineModel(false);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const trimmedSku = formData.sku.trim();
    const trimmedName = formData.name.trim();

    if (!trimmedName) {
      setValidationError('Por favor ingresa el nombre del repuesto.');
      return;
    }

    if (!formData.hasVariants) {
      if (!trimmedSku) {
        setValidationError('Por favor ingresa nombre y código SKU del repuesto.');
        return;
      }
      const existingDup = findExternalSkuOwner(normalizeSkuKey(trimmedSku));
      if (existingDup) {
        const msg = formatDuplicateSkuMessage(trimmedSku, existingDup, false);
        setValidationError(msg);
        showToast?.(msg);
        return;
      }
      if (isPurchaseOrder && !(Number(formData.salePrice) > 0)) {
        setValidationError(
          'Ingresa el Precio de Venta $ BCV (Tienda Online) mayor a $0 para registrarlo en el inventario.'
        );
        return;
      }
    }

    const normalizedVariants = formData.hasVariants
      ? normalizeProductVariants(formData.variants)
      : [];

    if (formData.hasVariants) {
      if (normalizedVariants.length === 0) {
        setValidationError(
          'Activaste "Variantes", pero no hay ninguna variante válida. Agrega al menos una medida, talla o color, o desactiva la opción.'
        );
        return;
      }

      const missingPriceVariant = normalizedVariants.find((v) => !(Number(v.salePrice) > 0));
      if (missingPriceVariant) {
        const vName =
          [missingPriceVariant.size, missingPriceVariant.color, missingPriceVariant.customLabel]
            .filter(Boolean)
            .join(' ') ||
          missingPriceVariant.sku ||
          missingPriceVariant.barcode ||
          'Sin etiqueta';
        setValidationError(
          `⚠️ Cada variante debe tener su propio Precio de Venta BCV mayor a $0. Completa el precio de "${vName}".`
        );
        return;
      }

      const seenVariantSkus = new Set<string>();
      for (const variant of normalizedVariants) {
        const vSkuLower = (variant.sku || '').trim().toLowerCase();
        if (!vSkuLower) continue;
        if (seenVariantSkus.has(vSkuLower)) {
          setValidationError(
            `⚠️ El SKU de variante "${variant.sku}" está repetido dentro de este mismo repuesto. Cada variante debe tener un SKU único.`
          );
          return;
        }
        seenVariantSkus.add(vSkuLower);

        const existingOther = findExternalSkuOwner(vSkuLower);
        if (existingOther) {
          const msg = formatDuplicateSkuMessage(variant.sku || '', existingOther, true);
          setValidationError(msg);
          showToast?.(msg);
          return;
        }
      }

      const seenVariantBarcodes = new Set<string>();
      for (const variant of normalizedVariants) {
        const vBarcodeLower = (variant.barcode || '').trim().toLowerCase();
        if (!vBarcodeLower) continue;
        if (seenVariantBarcodes.has(vBarcodeLower)) {
          setValidationError(
            `⚠️ El código de barra "${variant.barcode}" está repetido dentro de este mismo repuesto. Cada variante debe tener un código de barra único.`
          );
          return;
        }
        seenVariantBarcodes.add(vBarcodeLower);

        const existingOther = findExternalBarcodeOwner(vBarcodeLower);
        if (existingOther) {
          setValidationError(
            existingOther.inOrder
              ? `⚠️ El código de barra "${variant.barcode}" ya está en otro repuesto de esta misma orden (${existingOther.name}). No se permiten códigos de barra repetidos.`
              : `⚠️ El código de barra "${variant.barcode}" ya está registrado en el inventario (${existingOther.name}). No se permiten códigos de barra repetidos.`
          );
          return;
        }
      }
    }

    let selectedFormCats = normalizeProductCategories(formData.categories);
    if (isAddingCategory && newCategoryName.trim()) {
      const catResult = addCategory(newCategoryName);
      selectedFormCats = normalizeProductCategories([...selectedFormCats, catResult.category]);
    }
    if (selectedFormCats.length === 0) {
      setValidationError('Selecciona al menos una categoría para el artículo.');
      return;
    }

    const hasValidVariants = Boolean(formData.hasVariants && normalizedVariants.length > 0);
    const resolvedStock = !formData.tracksInventory
      ? 0
      : hasValidVariants
      ? computeTotalVariantStock(normalizedVariants)
      : Math.max(0, Number(formData.stock) || 0);

    const resolvedPurchaseQty = !formData.tracksInventory
      ? round3(Math.max(0, parseFloat(purchaseQuantity) || 0))
      : hasValidVariants
      ? computeTotalVariantStock(normalizedVariants)
      : round3(Math.max(0, Number(formData.stock) || 0));

    if (isPurchaseOrder && !(resolvedPurchaseQty > 0)) {
      setValidationError(
        hasValidVariants
          ? 'Ingresa una cantidad comprada mayor a 0 en al menos una variante.'
          : 'Ingresa una cantidad comprada mayor a 0 para agregar este repuesto a la orden.'
      );
      return;
    }

    setFormError(null);

    const categoryToSave = selectedFormCats[0];

    let finalImageUrl = '';
    let finalImageUrls: string[] = [];
    if (hasValidVariants) {
      const variantOrderedPhotos = getVariantOrderedImages(
        {
          hasVariants: true,
          variants: normalizedVariants,
          tracksInventory: formData.tracksInventory,
          name: trimmedName,
          category: categoryToSave,
          imageUrl: '',
          imageUrls: [],
        },
        false
      );
      if (variantOrderedPhotos.length > 0) {
        finalImageUrl = variantOrderedPhotos[0];
        finalImageUrls = variantOrderedPhotos;
      } else {
        finalImageUrl = trimmedName.toLowerCase().includes('maleta')
          ? PRESET_PRODUCT_IMAGES.maletaParaMoto
          : getFallbackProductImage(trimmedName, categoryToSave);
        finalImageUrls = [finalImageUrl];
      }
    } else {
      const normalizedGallery = Array.from(
        new Set(
          [
            ...(Array.isArray(formData.imageUrls) ? formData.imageUrls : []),
            ...(formData.imageUrl.trim() ? [formData.imageUrl.trim()] : []),
          ]
            .map((u) => normalizeImageUrl(u))
            .filter((u) => Boolean(u) && !isBase64ImageUrl(u))
        )
      ).slice(0, MAX_PRODUCT_IMAGES);

      finalImageUrl = normalizedGallery[0] || '';
      if (!finalImageUrl && trimmedName.toLowerCase().includes('maleta')) {
        finalImageUrl = PRESET_PRODUCT_IMAGES.maletaParaMoto;
      }
      if (!finalImageUrl) {
        finalImageUrl = PRESET_PRODUCT_IMAGES.brakeKit;
      }
      finalImageUrls = normalizedGallery.length > 0 ? normalizedGallery : [finalImageUrl];
    }

    const sanitizedBarcode = hasValidVariants ? undefined : formData.barcode.trim() || undefined;
    const sanitizedLocation = formData.warehouseLocation.trim() || undefined;
    const sanitizedInvoiceDate = (formData.invoiceDate || '').trim() || undefined;
    const parsedWeightRaw = parseFloat(String(formData.weight || '').replace(',', '.'));
    const sanitizedWeight =
      Number.isFinite(parsedWeightRaw) && parsedWeightRaw > 0
        ? Math.round(parsedWeightRaw * 1000) / 1000
        : undefined;
    const sanitizedWeightUnit: ProductWeightUnit | undefined =
      sanitizedWeight !== undefined
        ? formData.weightUnit === 'g'
          ? 'g'
          : 'kg'
        : undefined;
    const anchorVariant = hasValidVariants
      ? normalizedVariants
          .slice()
          .sort((a, b) => (Number(a.salePrice) || 0) - (Number(b.salePrice) || 0))[0]
      : undefined;

    const finalCostDivisas = hasValidVariants
      ? round2(Math.max(0, Number(anchorVariant?.costPrice) || 0))
      : round2(Math.max(0, Number(formData.costPrice) || 0));
    const finalSalePriceUsdBcv = hasValidVariants
      ? round4(Math.max(0, Number(anchorVariant?.salePrice) || 0))
      : round4(Math.max(0, Number(formData.salePrice) || 0));
    const finalSalePriceBsBcv = round2(finalSalePriceUsdBcv * rate);
    const rawRefUsd = hasValidVariants
      ? Number(anchorVariant?.salePriceRefUSD) || 0
      : Number(formData.salePriceRefUSD) || 0;
    const finalSalePriceRefUSD =
      rawRefUsd > 0
        ? round2(rawRefUsd)
        : usdtRate > 0
        ? round2(finalSalePriceBsBcv / usdtRate)
        : round2(finalSalePriceUsdBcv);

    const resolvedUnitOfMeasure =
      formData.unitOfMeasure === 'CUSTOM'
        ? formData.customUnitOfMeasure.trim() || 'UNIDAD'
        : formData.unitOfMeasure || 'UNIDAD';

    const resolvedTopSku = hasValidVariants
      ? normalizedVariants.find((v) => v.sku)?.sku ||
        `VAR-${Date.now().toString(36).toUpperCase().slice(-5)}`
      : trimmedSku;

    const payloadToSave: Omit<Product, 'id'> = {
      sku: resolvedTopSku,
      barcode: sanitizedBarcode,
      name: trimmedName,
      category: categoryToSave,
      categories: selectedFormCats,
      description: formData.description,
      costPrice: finalCostDivisas,
      costCurrencyOrigin: 'DIVISAS',
      costPriceBs: round2(finalCostDivisas * usdtRate),
      referenceCostUSD: finalCostDivisas,
      salePrice: finalSalePriceUsdBcv,
      salePriceRefUSD: finalSalePriceRefUSD,
      salePriceBsBcv: finalSalePriceBsBcv,
      targetProfitPct: parseFloat(targetProfitInput) || formData.targetProfitPct,
      unitOfMeasure: resolvedUnitOfMeasure,
      tracksInventory: formData.tracksInventory,
      productionTimeLabel: !formData.tracksInventory
        ? (formData.productionTimeLabel || '').trim() || DEFAULT_PRODUCTION_TIME_LABEL
        : undefined,
      productionTimeNote: !formData.tracksInventory
        ? (formData.productionTimeNote || '').trim() || DEFAULT_PRODUCTION_TIME_NOTE
        : undefined,
      stock: resolvedStock,
      minStock: formData.tracksInventory ? Math.max(0, Number(formData.minStock) || 0) : 0,
      brand: formData.brand,
      compatibility: formData.compatibility,
      modelCategories:
        Array.isArray(formData.modelCategories) && formData.modelCategories.length > 0
          ? formData.modelCategories
          : [],
      warehouseLocation: sanitizedLocation,
      invoiceDate: sanitizedInvoiceDate,
      supplierId: (formData.supplierId || '').trim() || undefined,
      supplierCode: (formData.supplierCode || '').trim().toUpperCase() || undefined,
      weight: sanitizedWeight,
      weightUnit: sanitizedWeightUnit,
      imageUrl: finalImageUrl,
      imageUrls: finalImageUrls,
      wholesaleTiers: normalizeWholesaleTiers(formData.wholesaleTiers),
      hasVariants: hasValidVariants,
      variantSizeLabel:
        hasValidVariants && (formData.variantSizeLabel || '').trim()
          ? formData.variantSizeLabel.trim()
          : undefined,
      variants: hasValidVariants ? normalizedVariants : [],
    };

    if (canUseProductDraft && draftStorageKey) {
      removeStoredProductDraft(draftStorageKey);
      draftOwnedRef.current = false;
      draftSkipNextSaveRef.current = true;
      setRestoredDraftNotice(false);
      setRestoredStrippedImagesCount(0);
      setPendingProductDraft(null);
      setProductDraftSaved(false);
      setDraftSavedAt('');
      onDraftChange?.();
    }

    onSave(payloadToSave, {
      purchaseQuantity: resolvedPurchaseQty > 0 ? resolvedPurchaseQty : 1,
      ...(isPurchaseOrder ? { applyFreight } : {}),
    });
  };

  if (!isOpen) return null;

  return (
        <div className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-0 sm:p-3 bg-slate-950/75 backdrop-blur-xs`}>
          <div className="bg-white sm:rounded-2xl shadow-2xl border border-slate-200 w-full h-full sm:max-w-[1400px] sm:h-[96vh] sm:max-h-[96vh] overflow-hidden flex flex-col">
            {/* Pinned Top Header */}
            <div className="px-4 sm:px-6 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0 border-b border-slate-800">
              <div className="min-w-0 flex items-center gap-3">
                <h3 className="font-bold text-sm sm:text-base font-display truncate">
                  {isPurchaseOrder
                    ? isEditing
                      ? 'Editar Ficha Completa del Repuesto (Orden)'
                      : 'Nuevo Repuesto Completo para Orden e Inventario'
                    : isEditing
                    ? 'Editar Repuesto de Motocicleta'
                    : 'Registrar Nuevo Repuesto en Inventario'}
                </h3>
                {isEditing && (initialProduct?.name || formData.name) && (
                  <span className="hidden sm:inline-block font-mono text-xs text-amber-300 bg-slate-800 border border-slate-700 px-2 py-0.5 rounded truncate max-w-[360px]">
                    {formData.hasVariants
                      ? `${formData.variants.length} ${formData.variants.length === 1 ? 'variante' : 'variantes'} · ${initialProduct?.name || formData.name}`
                      : `${(initialProduct?.sku || formData.sku) ? `${initialProduct?.sku || formData.sku} · ` : ''}${initialProduct?.name || formData.name}`}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsLabelModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 border border-amber-400 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                  title="Generar vista previa, descargar PNG 300 DPI o imprimir etiqueta térmica 50x30mm"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">Generar Etiqueta (50x30mm)</span>
                  <span className="md:hidden">Etiqueta</span>
                </button>
                {!isPurchaseOrder && isEditing && fullInitialProduct && onCopyProductLink && (
                  <button
                    type="button"
                    onClick={() => void onCopyProductLink(fullInitialProduct)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      isLinkCopied
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700'
                    }`}
                    title="Copiar link directo de este repuesto para enviarlo a un cliente"
                  >
                    {isLinkCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>¡Link copiado!</span>
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Copiar link</span>
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer text-xs font-semibold shrink-0"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">Cerrar</span>
                </button>
              </div>
            </div>

            <form
              onSubmit={handleSaveProduct}
              className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs"
            >
              <div
                ref={scrollBodyRef}
                className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 bg-slate-50/50"
              >
                {isPurchaseOrder && (
                  <div className="mb-3.5 px-3.5 py-2.5 bg-amber-50 border border-amber-200 text-amber-950 rounded-xl text-[11px] leading-snug flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Completa aquí todas las características, variantes, categorías y fotos del repuesto. Al guardar la orden se sincronizará completo en el <strong>Inventario</strong>.
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {canUseProductDraft && productDraftSaved && (
                        <span className="text-[11px] font-semibold text-emerald-800">
                          Borrador guardado automáticamente
                        </span>
                      )}
                      {activeFreightPct > 0 && (
                        <span
                          className={`font-mono font-bold px-2 py-0.5 rounded border ${
                            applyFreight
                              ? 'text-amber-900 bg-amber-100 border-amber-300'
                              : 'text-slate-600 bg-white border-slate-300'
                          }`}
                        >
                          {applyFreight
                            ? `Flete +${activeFreightPct.toFixed(2)}% activo (ingresa el costo original de factura)`
                            : 'Flete omitido en este artículo'}
                        </span>
                      )}
                    </div>
                  </div>
                )}
                {!isPurchaseOrder && canUseProductDraft && productDraftSaved && !restoredDraftNotice && !pendingProductDraft && (
                  <div className="mb-3 px-3.5 py-2 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-[11px] flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      Borrador autoguardado localmente{draftSavedAt ? ` (${formatDraftSavedAt(draftSavedAt)})` : ''} · No se publica en Inventario hasta guardar definitivo.
                    </span>
                    <button
                      type="button"
                      onClick={handleClearProductDraft}
                      className="px-2 py-0.5 rounded-md border border-emerald-300 text-emerald-800 hover:bg-emerald-100 font-semibold cursor-pointer"
                    >
                      Limpiar
                    </button>
                  </div>
                )}
                {canUseProductDraft && restoredDraftNotice && (
                  <div className="mb-3.5 px-3.5 py-2.5 bg-white border border-amber-300 text-slate-800 rounded-xl text-[11px] flex flex-wrap items-center justify-between gap-2 shadow-2xs">
                    <div className="space-y-0.5">
                      <span className="font-semibold block">
                        Se recuperó el borrador sin terminar{draftSavedAt ? ` (${formatDraftSavedAt(draftSavedAt)})` : ''}.
                      </span>
                      {restoredStrippedImagesCount > 0 && (
                        <span className="text-amber-800 font-medium block">
                          Nota: {restoredStrippedImagesCount} foto(s) local(es) no se guardaron en localStorage; vuelve a adjuntarlas si las necesitas.
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleClearProductDraft}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
                    >
                      Descartar borrador
                    </button>
                  </div>
                )}
                {canUseProductDraft && pendingProductDraft && (
                  <div className="mb-3.5 px-3.5 py-2.5 bg-amber-50 border border-amber-300 text-slate-900 rounded-xl text-[11px] flex flex-wrap items-center justify-between gap-2 shadow-2xs">
                    <div className="space-y-0.5">
                      <span className="font-bold block">
                        Tienes un borrador sin terminar
                        {pendingProductDraft.formData.name
                          ? ` ("${pendingProductDraft.formData.name}")`
                          : pendingProductDraft.formData.sku
                          ? ` (SKU: ${pendingProductDraft.formData.sku})`
                          : ''}
                        {pendingProductDraft.savedAt ? ` · ${formatDraftSavedAt(pendingProductDraft.savedAt)}` : ''}
                      </span>
                      {(pendingProductDraft.strippedImagesCount || 0) > 0 && (
                        <span className="text-amber-800 block">
                          Las fotos locales pesadas deben volver a adjuntarse al restaurar.
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const defaultCat = (categories[0] || 'Accesorios') as ProductCategory;
                          draftSkipNextSaveRef.current = true;
                          applyStoredProductDraft(pendingProductDraft, defaultCat);
                          draftOwnedRef.current = true;
                          setPendingProductDraft(null);
                          setRestoredDraftNotice(true);
                          setProductDraftSaved(true);
                          onDraftChange?.();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 text-white hover:bg-slate-800 font-semibold cursor-pointer"
                      >
                        Restaurar borrador
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (draftStorageKey) removeStoredProductDraft(draftStorageKey);
                          setPendingProductDraft(null);
                          onDraftChange?.();
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
                      >
                        Descartar
                      </button>
                    </div>
                  </div>
                )}
                {formError && (
                  <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>{formError}</span>
                  </div>
                )}
                {duplicateSkuAlertText && (
                  <div
                    role="alert"
                    className="sticky top-0 z-30 mb-4 p-3 bg-rose-600 text-white border border-rose-700 rounded-xl shadow-lg flex items-center gap-2.5 text-xs font-bold"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-200" />
                    <span>{duplicateSkuAlertText}</span>
                  </div>
                )}

                {/* Paso 1: Definir si el artículo usa variantes (condiciona SKU, precios y stock) */}
                <div
                  className={`mb-4 rounded-xl border p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                    formData.hasVariants
                      ? 'bg-amber-50/80 border-amber-300'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900 text-xs sm:text-[13px]">
                      <Layers
                        className={`w-4 h-4 shrink-0 ${
                          formData.hasVariants ? 'text-amber-600' : 'text-slate-600'
                        }`}
                      />
                      <span>¿Este artículo usa variantes? (Medidas, Tallas, Colores)</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                      {formData.hasVariants ? (
                        <>
                          Modo variantes activo: el SKU, el código de barra, la fecha, los precios, el stock y la foto principal se gestionan por variante más abajo. La primera variante disponible de arriba hacia abajo define la foto principal.{' '}
                          <button
                            type="button"
                            onClick={() =>
                              variantsSectionRef.current?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'start',
                              })
                            }
                            className="font-bold text-amber-800 hover:text-amber-950 underline cursor-pointer"
                          >
                            Ir a variantes ({formData.variants.length})
                          </button>
                        </>
                      ) : (
                        'Ideal para pistones/anillos por medida (STD, 0.25, 0.50...), cascos, guantes, chaquetas o colores. Elige primero esta opción porque de ella dependen el SKU, el código de barra, los precios y el stock.'
                      )}
                    </p>
                  </div>
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setFormData((prev) => ({
                          ...prev,
                          hasVariants: false,
                        }));
                        if (formError) setFormError(null);
                      }}
                      className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                        !formData.hasVariants
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Sin variantes
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormData((prev) => ({
                          ...prev,
                          hasVariants: true,
                          variants:
                            prev.variants.length > 0
                              ? prev.variants
                              : [
                                  {
                                    id: createVariantId('STD', undefined, undefined, 'init'),
                                    size: '',
                                    color: '',
                                    sku: '',
                                    barcode: '',
                                    costPrice: prev.costPrice > 0 ? prev.costPrice : undefined,
                                    salePrice: prev.salePrice > 0 ? prev.salePrice : undefined,
                                    salePriceRefUSD:
                                      prev.salePriceRefUSD > 0 ? prev.salePriceRefUSD : undefined,
                                    invoiceDate: (prev.invoiceDate || '').trim() || undefined,
                                    stock: prev.tracksInventory ? Math.max(0, Number(prev.stock) || 0) : 0,
                                  },
                                ],
                        }));
                        if (formError) setFormError(null);
                      }}
                      className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                        formData.hasVariants
                          ? 'bg-amber-500 text-slate-950 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Tiene variantes
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  {/* Left Column: Datos Básicos, Modelos de Moto, Precios y Stock */}
                  <div className="xl:col-span-7 space-y-4">
                    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {formData.hasVariants ? (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Código / SKU</label>
                    <div className="w-full p-2.5 rounded-lg border border-amber-200 bg-amber-50/70 text-amber-950 text-[11px] leading-snug">
                      <span className="font-bold block">Solo por variante</span>
                      <span className="text-amber-800">Cada variante define su propio SKU abajo.</span>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block font-semibold text-slate-700">Código / SKU *</label>
                      <button
                        type="button"
                        onClick={handleGenerateMainSku}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 hover:text-amber-950 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                        title="Generar SKU corto (máx. 5 letras y números)"
                      >
                        <Sparkles className="w-3 h-3 shrink-0" />
                        <span>Generar SKU</span>
                      </button>
                    </div>
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        required
                        value={formData.sku}
                        onChange={(e) => {
                          setFormData({ ...formData, sku: e.target.value });
                          if (formError) setFormError(null);
                        }}
                        placeholder="Ej. KE482"
                        aria-invalid={Boolean(duplicateSkuProduct)}
                        className={`w-full p-2.5 ${formData.sku.trim() ? 'pr-9' : ''} rounded-lg border font-mono ${
                          duplicateSkuProduct
                            ? 'border-2 border-rose-500 bg-rose-50 text-rose-950 focus:outline-hidden focus:ring-2 focus:ring-rose-300'
                            : 'border-slate-200 bg-slate-50'
                        }`}
                      />
                      {formData.sku.trim() && (
                        <button
                          type="button"
                          onClick={() => copyCodeValue(formData.sku, 'main-sku', 'SKU')}
                          className="absolute right-2 p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
                          title="Copiar SKU"
                        >
                          {copiedCodeKey === 'main-sku' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                    {duplicateSkuProduct && (
                      <div
                        role="alert"
                        className="mt-1.5 p-2 rounded-lg bg-rose-50 border border-rose-300 text-rose-800 text-[11px] font-semibold flex items-start gap-1.5 leading-snug"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-600 mt-0.5" />
                        <span>
                          {formatDuplicateSkuMessage(formData.sku, duplicateSkuProduct, false)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {formData.hasVariants ? (
                  <div>
                    <label className="font-semibold text-slate-700 mb-1 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <Barcode className="w-3.5 h-3.5 text-slate-400" />
                        <span>Código de Barra</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800">
                        <Lock className="w-3 h-3 shrink-0" />
                        Bloqueado
                      </span>
                    </label>
                    <div className="w-full p-2.5 rounded-lg border border-amber-200 bg-amber-50/70 text-amber-950 text-[11px] leading-snug">
                      <span className="font-bold block">Solo por variante</span>
                      <span className="text-amber-800">
                        Cada variante define su propio código de barra abajo.
                      </span>
                      {formData.barcode.trim() && (
                        <span className="block text-[10px] text-amber-700 font-mono mt-0.5 break-all">
                          Anterior: {formData.barcode.trim()} (no se usará en modo variantes)
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="font-semibold text-slate-700 flex items-center gap-1.5">
                        <Barcode className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Código de Barra</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleGenerateMainBarcode}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-800 hover:text-indigo-950 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                        title="Generar código de barra corto EAN-8 único"
                      >
                        <Barcode className="w-3 h-3 shrink-0" />
                        <span>Generar Barra</span>
                      </button>
                    </div>
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        value={formData.barcode}
                        onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.preventDefault();
                        }}
                        placeholder="Ej. 27483912 (o lector)"
                        className={`w-full p-2.5 ${formData.barcode.trim() ? 'pr-9' : ''} rounded-lg border border-slate-200 bg-slate-50 font-mono text-indigo-950 focus:border-indigo-500 focus:bg-white`}
                      />
                      {formData.barcode.trim() && (
                        <button
                          type="button"
                          onClick={() =>
                            copyCodeValue(formData.barcode, 'main-barcode', 'Código de barra')
                          }
                          className="absolute right-2 p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
                          title="Copiar código de barra"
                        >
                          {copiedCodeKey === 'main-barcode' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {!formData.hasVariants && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      {formData.name.trim() || formData.description.trim()
                        ? 'Puedes generar un SKU de hasta 5 letras y números y un código corto EAN-8.'
                        : 'Escribe primero el nombre o descripción del artículo para un SKU más preciso.'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleGenerateMainBoth}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[11px] font-bold cursor-pointer shrink-0 transition-colors"
                      >
                        <Sparkles className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>Generar SKU y Barra</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsLabelModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-[11px] font-bold cursor-pointer shrink-0 transition-colors"
                        title="Abrir vista previa para descargar o imprimir etiqueta térmica de 50x30mm"
                      >
                        <Printer className="w-3 h-3 text-amber-700 shrink-0" />
                        <span>Generar Etiqueta (50x30mm)</span>
                      </button>
                    </div>
                  </div>

                  {isValidEanBarcode(formData.barcode) && (
                    <BarcodePreview
                      code={formData.barcode}
                      label={formData.name}
                      sku={formData.sku}
                      onCopied={(msg) => showToast(`✓ ${msg}`)}
                    />
                  )}
                </div>
              )}

              {/* Categorías del Artículo (Selección múltiple + crear/editar) */}
              <div className="rounded-xl border border-indigo-200/90 bg-indigo-50/40 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="font-bold text-slate-800 text-xs flex flex-wrap items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Categorías del Artículo *</span>
                      <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded">
                        {(formData.categories || []).length} seleccionada{(formData.categories || []).length === 1 ? '' : 's'}
                      </span>
                      {suggestedCategory &&
                        isCategoryAutoApplied &&
                        (formData.categories || []).some(
                          (c) => c.trim().toLowerCase() === suggestedCategory.trim().toLowerCase()
                        ) && (
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-100 border border-amber-200 px-1.5 py-0.5 rounded"
                            title={
                              categoryDetection.matchedKeywords.length > 0
                                ? `Detectada automáticamente por: ${categoryDetection.matchedKeywords.join(', ')}`
                                : 'Categoría detectada automáticamente'
                            }
                          >
                            <Sparkles className="w-2.5 h-2.5 text-amber-600" />
                            <span>Sugerida</span>
                          </span>
                        )}
                      {suggestedCategory &&
                        (categoryManualOverride || !isCategoryAutoApplied) &&
                        !(formData.categories || []).some(
                          (c) => c.trim().toLowerCase() === suggestedCategory.trim().toLowerCase()
                        ) && (
                          <button
                            type="button"
                            onClick={handleRestoreSuggestedCategory}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-700 bg-white hover:bg-indigo-100 border border-indigo-200 px-1.5 py-0.5 rounded transition-colors cursor-pointer"
                            title={`Restaurar la categoría sugerida automáticamente (${suggestedCategory})`}
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            <span>Sugerida: {suggestedCategory}</span>
                          </button>
                        )}
                    </label>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Elige una o varias categorías para este artículo, o crea/edita tus categorías al instante.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onOpenManageCategories && (
                      <button
                        type="button"
                        onClick={onOpenManageCategories}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-[11px] cursor-pointer"
                        title="Editar, renombrar o eliminar categorías existentes o nuevas"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Editar categorías</span>
                      </button>
                    )}
                    {!isAddingCategory && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingCategory(true);
                          setNewCategoryName('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-900 font-bold text-[11px] cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Nueva</span>
                      </button>
                    )}
                  </div>
                </div>

                {isAddingCategory && (
                  <div className="flex items-center gap-2 bg-white border border-indigo-300 rounded-lg p-2">
                    <input
                      type="text"
                      autoFocus
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateCategory();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setIsAddingCategory(false);
                          setNewCategoryName('');
                        }
                      }}
                      placeholder="Ej. Cascos, Filtros, Iluminación LED..."
                      className="flex-1 text-xs p-1.5 rounded border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={handleCreateCategory}
                      disabled={!newCategoryName.trim()}
                      className="px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
                    >
                      Agregar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingCategory(false);
                        setNewCategoryName('');
                      }}
                      className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => {
                    const isChecked = (formData.categories || []).some(
                      (selected) => selected.trim().toLowerCase() === cat.trim().toLowerCase()
                    );
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => handleToggleFormCategory(cat)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] transition-all cursor-pointer ${
                          isChecked
                            ? 'bg-indigo-600 border-indigo-700 text-white font-bold shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-700 font-medium hover:border-indigo-300 hover:bg-indigo-50'
                        }`}
                      >
                        {isChecked ? (
                          <Check className="w-3 h-3 text-white shrink-0" />
                        ) : (
                          <Plus className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                        <span>{cat}</span>
                      </button>
                    );
                  })}
                </div>
                {(formData.categories || []).length === 0 && (
                  <p className="text-[11px] text-rose-600 font-semibold">
                    Debes seleccionar al menos una categoría para guardar este artículo.
                  </p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nombre del Repuesto *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Ej. Kit de Embrague Reforzado Bera SBR"
                  className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Marca del Fabricante</label>
                  <input
                    type="text"
                    value={formData.brand}
                    onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                    placeholder="Ej. Brembo, Empire Genuine, Bera, D.I.D"
                    className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Motos Compatibles</label>
                  <input
                    type="text"
                    value={formData.compatibility}
                    onChange={(e) => setFormData({ ...formData, compatibility: e.target.value })}
                    placeholder="Ej. Bera SBR 150, Empire Horse, Universal"
                    className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-amber-600" />
                    <span>Ubicación en Almacén</span>
                  </label>
                  <input
                    type="text"
                    value={formData.warehouseLocation}
                    onChange={(e) => setFormData({ ...formData, warehouseLocation: e.target.value })}
                    placeholder="Ej. Estante A-3, Gaveta 2, Vitrina 1"
                    className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Fecha de Factura</span>
                    <span className="text-[10px] font-normal text-slate-400">(Etiqueta 50×30mm)</span>
                  </label>
                  {formData.hasVariants ? (
                    <div className="w-full p-2.5 rounded-lg border border-amber-200 bg-amber-50/70 text-amber-950 text-[11px] leading-snug">
                      <span className="font-bold block">Solo por variante</span>
                      <span className="text-amber-800">
                        Cada variante define su propia fecha abajo.
                      </span>
                    </div>
                  ) : (
                    <input
                      type="date"
                      value={formData.invoiceDate}
                      onChange={(e) => setFormData({ ...formData, invoiceDate: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 font-mono text-slate-900"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                    <Scale className="w-3.5 h-3.5 text-sky-600" />
                    <span>Peso del Artículo</span>
                    <span className="text-[10px] font-normal text-slate-400">(Visible en tienda)</span>
                  </label>
                  <div className="flex items-stretch gap-1.5">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={formData.weight}
                      onChange={(e) => setFormData({ ...formData, weight: e.target.value })}
                      placeholder={formData.weightUnit === 'g' ? 'Ej. 350' : 'Ej. 1.25'}
                      className="flex-1 min-w-0 p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 font-mono"
                    />
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, weightUnit: 'kg' })}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                          formData.weightUnit === 'kg'
                            ? 'bg-sky-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        kg
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, weightUnit: 'g' })}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                          formData.weightUnit === 'g'
                            ? 'bg-sky-600 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        g
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Descripción y Detalles Técnicos</label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Materiales, especificaciones, garantía..."
                  className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500"
                />
              </div>
                    </div>

              {/* Categorías de Modelos de Motos Especializados (Filtro Tienda Online) */}
              <div className="rounded-xl border border-amber-200/90 bg-amber-50/40 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                      <Bike className="w-3.5 h-3.5 text-amber-600" />
                      <span>Modelos de Moto Especializados (Filtro Tienda Online)</span>
                    </label>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Selecciona uno o varios modelos específicos para que este repuesto aparezca al filtrar por moto en tu tienda online.
                    </p>
                  </div>
                  {!isAddingInlineModel && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingInlineModel(true);
                        setNewInlineModelName('');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-amber-900 font-bold text-[11px] cursor-pointer shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Nuevo modelo</span>
                    </button>
                  )}
                </div>

                {isAddingInlineModel && (
                  <div className="flex items-center gap-2 bg-white border border-amber-300 rounded-lg p-2">
                    <input
                      type="text"
                      value={newInlineModelName}
                      onChange={(e) => setNewInlineModelName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateInlineModelCategory();
                        } else if (e.key === 'Escape') {
                          setIsAddingInlineModel(false);
                          setNewInlineModelName('');
                        }
                      }}
                      placeholder="Ej. Suzuki GN 125, Yamaha XT 250..."
                      autoFocus
                      className="flex-1 text-xs p-1.5 rounded border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={handleCreateInlineModelCategory}
                      disabled={!newInlineModelName.trim()}
                      className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Agregar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingInlineModel(false);
                        setNewInlineModelName('');
                      }}
                      className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {modelCategories.map((mc) => {
                    const isChecked = (formData.modelCategories || []).some(
                      (selected) => selected.toLowerCase() === mc.toLowerCase()
                    );
                    return (
                      <button
                        key={mc}
                        type="button"
                        onClick={() => handleToggleFormModelCategory(mc)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] transition-all cursor-pointer ${
                          isChecked
                            ? 'bg-amber-500 border-amber-600 text-slate-950 font-bold shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-700 font-medium hover:border-amber-300 hover:bg-amber-50'
                        }`}
                      >
                        {isChecked ? (
                          <Check className="w-3 h-3 text-slate-950 shrink-0" />
                        ) : (
                          <Plus className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                        <span>{mc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* UNIDAD DE MEDIDA DE VENTA */}
              {(() => {
                const activeUnitInfo = getProductUnitInfo(
                  formData.unitOfMeasure === 'CUSTOM'
                    ? formData.customUnitOfMeasure || 'UNIDAD'
                    : formData.unitOfMeasure
                );
                return (
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Ruler className="w-4 h-4 text-amber-600 shrink-0" />
                        <div>
                          <label className="block font-bold text-slate-900 text-xs">
                            Unidad de Medida de Venta *
                          </label>
                          <p className="text-[11px] text-slate-500">
                            Indica cómo se vende este artículo (por unidad, metros, centímetros, gramos, litros, etc.) para mostrarlo claramente junto al precio en la tienda.
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono font-semibold text-slate-700">
                        Vista tienda:{' '}
                        {formData.hasVariants && formVariantSummary
                          ? formVariantSummary.minSale > 0
                            ? formVariantSummary.hasSaleRange
                              ? `Desde ${formatUSD(formVariantSummary.minSale)} – ${formatUSD(formVariantSummary.maxSale)}`
                              : formatUSD(formVariantSummary.minSale)
                            : 'Por variante'
                          : formatUSD(formPricing.analysis.salePriceUsdBcv)}{' '}
                        {activeUnitInfo.priceSuffix}
                      </span>
                    </div>

                    {/* Accesos rápidos de unidades más usadas */}
                    <div className="flex flex-wrap gap-1.5">
                      {PRODUCT_UNIT_OF_MEASURE_OPTIONS.filter((opt) => opt.quickPreset).map((opt) => {
                        const isSelectedUnit = formData.unitOfMeasure === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                unitOfMeasure: opt.id,
                                customUnitOfMeasure: '',
                              }))
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                              isSelectedUnit
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Selector completo + opción personalizada */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Todas las unidades disponibles
                        </label>
                        <select
                          value={formData.unitOfMeasure}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormData((prev) => ({
                              ...prev,
                              unitOfMeasure: val,
                              ...(val !== 'CUSTOM' ? { customUnitOfMeasure: '' } : {}),
                            }));
                          }}
                          className="w-full p-2.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white text-xs font-semibold text-slate-900 cursor-pointer"
                        >
                          {PRODUCT_UNIT_OF_MEASURE_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label} ({opt.priceSuffix})
                            </option>
                          ))}
                          <option value="CUSTOM">Otra unidad personalizada...</option>
                        </select>
                      </div>

                      {formData.unitOfMeasure === 'CUSTOM' ? (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Escribe la unidad personalizada *
                          </label>
                          <input
                            type="text"
                            maxLength={32}
                            required
                            value={formData.customUnitOfMeasure}
                            onChange={(e) =>
                              setFormData((prev) => ({
                                ...prev,
                                customUnitOfMeasure: e.target.value,
                              }))
                            }
                            placeholder="Ej: 50 cm, 100 g, Docena, Cuarto de galón"
                            className="w-full p-2.5 rounded-lg border border-amber-400 bg-white text-xs font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-amber-400"
                          />
                        </div>
                      ) : (
                        <div className="flex items-end">
                          <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 w-full">
                            El cliente verá en la tienda:{' '}
                            <strong className="text-slate-900">{activeUnitInfo.customerLabel}</strong>{' '}
                            <span className="font-mono text-emerald-700 font-bold">
                              (
                              {formData.hasVariants && formVariantSummary
                                ? formVariantSummary.minSale > 0
                                  ? formVariantSummary.hasSaleRange
                                    ? `Desde ${formatUSD(formVariantSummary.minSale)} – ${formatUSD(formVariantSummary.maxSale)}`
                                    : formatUSD(formVariantSummary.minSale)
                                  : 'Precio por variante'
                                : formatUSD(formPricing.analysis.salePriceUsdBcv)}{' '}
                              {activeUnitInfo.priceSuffix})
                            </span>
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* BLOQUE FINANCIERO: DESHABILITADO SI USA VARIANTES; 1 COSTO + 2 PRECIOS SI ES ÚNICO */}
              <div
                className={`rounded-xl border p-4 space-y-4 ${
                  formData.hasVariants
                    ? 'border-slate-200 bg-slate-100/80'
                    : 'border-slate-200 bg-slate-50/80'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-amber-600" />
                    <span className="font-bold text-slate-900 text-xs">
                      Costo en Divisas y Precios de Venta (
                      {
                        getProductUnitInfo(
                          formData.unitOfMeasure === 'CUSTOM'
                            ? formData.customUnitOfMeasure || 'UNIDAD'
                            : formData.unitOfMeasure
                        ).customerLabel
                      }
                      )
                    </span>
                  </div>
                  <span className="font-mono text-[10px] font-bold bg-slate-900 text-amber-300 px-2.5 py-1 rounded">
                    BCV {formatBs(rate)} · Binance {formatBs(usdtRate)} · Brecha{' '}
                    {activeExchangeGap.gapPct >= 0 ? '+' : ''}
                    {activeExchangeGap.gapPct.toFixed(2)}%
                  </span>
                </div>

                {isPurchaseOrder && (
                  <div
                    className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      isFreightAppliedToItem
                        ? 'bg-amber-50/90 border-amber-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={applyFreight}
                        onChange={(e) => setApplyFreight(e.target.checked)}
                        className="mt-0.5 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                      />
                      <span className="min-w-0">
                        <span className="font-bold text-slate-900 text-xs inline-flex flex-wrap items-center gap-1.5">
                          <Truck
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isFreightAppliedToItem ? 'text-amber-600' : 'text-slate-400'
                            }`}
                          />
                          <span>Agregar automáticamente el % de flete a este artículo</span>
                          <span
                            className={`font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded border ${
                              isFreightAppliedToItem
                                ? 'bg-amber-200/80 text-amber-950 border-amber-400'
                                : activeFreightPct > 0
                                ? 'bg-slate-100 text-slate-600 border-slate-300 line-through'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            +{activeFreightPct.toFixed(2)}%
                          </span>
                        </span>
                        <span className="block text-[11px] text-slate-600 mt-0.5 leading-snug">
                          {activeFreightPct > 0
                            ? applyFreight
                              ? 'Se suma al costo en inventario y al cálculo de precio de venta/utilidad. La factura mantiene el costo original.'
                              : 'Desmarcado: este artículo se guardará en inventario con su costo original sin flete.'
                            : 'Agrega el monto total de la factura y activa el flete en la orden de compra para calcular este porcentaje automáticamente.'}
                        </span>
                      </span>
                    </label>

                    {!formData.hasVariants ? (
                      <div className="sm:w-52 shrink-0 bg-white border border-amber-300/90 rounded-lg px-3 py-2">
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-amber-900">
                          Costo con flete (Inventario)
                        </span>
                        <div className="flex items-baseline justify-between gap-2 mt-0.5">
                          <span
                            className={`font-mono font-black text-sm tabular-nums ${
                              isFreightAppliedToItem ? 'text-amber-950' : 'text-slate-500'
                            }`}
                          >
                            {formatUSD(formPricing.costWithFreightUSD)}
                          </span>
                          <span className="text-[10px] font-mono text-amber-800 font-semibold tabular-nums">
                            {isFreightAppliedToItem && formPricing.baseCostUSD > 0
                              ? `+${formatUSD(formPricing.freightAddedPerUnitUSD)}/u`
                              : activeFreightPct > 0 && !applyFreight
                              ? 'Sin flete'
                              : '+$0.00/u'}
                          </span>
                        </div>
                      </div>
                    ) : (
                      activeFreightPct > 0 && (
                        <div className="sm:w-52 shrink-0 bg-white border border-amber-300/90 rounded-lg px-3 py-2">
                          <span className="block text-[10px] font-bold uppercase tracking-wide text-amber-900">
                            Costo c/flete (Variantes)
                          </span>
                          <span
                            className={`font-mono font-bold text-xs block mt-0.5 tabular-nums ${
                              applyFreight ? 'text-amber-950' : 'text-slate-500'
                            }`}
                          >
                            {applyFreight
                              ? formVariantSummary && formVariantSummary.minCostWithFreight > 0
                                ? formVariantSummary.hasCostWithFreightRange
                                  ? `${formatUSD(formVariantSummary.minCostWithFreight)} – ${formatUSD(formVariantSummary.maxCostWithFreight)}`
                                  : formatUSD(formVariantSummary.minCostWithFreight)
                                : `+${activeFreightPct.toFixed(2)}% por variante`
                              : 'Sin flete'}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                )}

                {formData.hasVariants ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
                      <div className="flex items-start gap-2">
                        <Layers className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold">
                            Precio y costo general deshabilitados (modo Variantes activo)
                          </p>
                          <p className="text-[11px] text-amber-900/90 mt-0.5">
                            Cada variante gestiona su propio Costo Divisas ($), Venta BCV ($) y Ref. Divisas ($) en el listado de variantes más abajo.
                          </p>
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-amber-950 font-semibold cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={syncBsWithGap}
                          onChange={(e) => setSyncBsWithGap(e.target.checked)}
                          className="rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                        />
                        <span>
                          Sincronizar BCV ↔ Ref. ({activeExchangeGap.gapPct >= 0 ? '+' : ''}
                          {activeExchangeGap.gapPct.toFixed(1)}%)
                        </span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 opacity-75 select-none">
                      <div className="bg-slate-100 border border-slate-300 rounded-xl p-3">
                        <div className="flex items-center justify-between font-bold text-slate-600 mb-1.5">
                          <span>Costo Divisas ($)</span>
                          <span className="text-[9px] uppercase bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-bold">
                            Por variante
                          </span>
                        </div>
                        <input
                          type="text"
                          disabled
                          readOnly
                          value={
                            formVariantSummary && formVariantSummary.minCost > 0
                              ? formVariantSummary.hasCostRange
                                ? `${formatUSD(formVariantSummary.minCost)} – ${formatUSD(formVariantSummary.maxCost)}`
                                : formatUSD(formVariantSummary.minCost)
                              : 'Definido por variante'
                          }
                          className="w-full p-2.5 rounded-lg border border-slate-300 bg-slate-200/70 font-mono font-bold text-slate-600 text-xs cursor-not-allowed"
                        />
                      </div>

                      <div className="bg-slate-100 border border-slate-300 rounded-xl p-3">
                        <div className="flex items-center justify-between font-bold text-slate-600 mb-1.5">
                          <span>Venta BCV ($)</span>
                          <span className="text-[9px] uppercase bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-bold">
                            Deshabilitado
                          </span>
                        </div>
                        <input
                          type="text"
                          disabled
                          readOnly
                          value={
                            formVariantSummary && formVariantSummary.minSale > 0
                              ? formVariantSummary.hasSaleRange
                                ? `Desde ${formatUSD(formVariantSummary.minSale)} – ${formatUSD(formVariantSummary.maxSale)}`
                                : formatUSD(formVariantSummary.minSale)
                              : 'Definido por variante'
                          }
                          className="w-full p-2.5 rounded-lg border border-slate-300 bg-slate-200/70 font-mono font-bold text-slate-600 text-xs cursor-not-allowed"
                        />
                      </div>

                      <div className="bg-slate-100 border border-slate-300 rounded-xl p-3">
                        <div className="flex items-center justify-between font-bold text-slate-600 mb-1.5">
                          <span>Ref. Divisas ($)</span>
                          <span className="text-[9px] uppercase bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded font-bold">
                            Por variante
                          </span>
                        </div>
                        <input
                          type="text"
                          disabled
                          readOnly
                          value={
                            formVariantSummary && formVariantSummary.minRef > 0
                              ? formVariantSummary.hasRefRange
                                ? `${formatUSD(formVariantSummary.minRef)} – ${formatUSD(formVariantSummary.maxRef)}`
                                : formatUSD(formVariantSummary.minRef)
                              : 'Definido por variante'
                          }
                          className="w-full p-2.5 rounded-lg border border-slate-300 bg-slate-200/70 font-mono font-bold text-slate-600 text-xs cursor-not-allowed"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* 1 Costo (Divisas) + 2 Precios de Venta ($ BCV Principal Tienda + $ Ref. Divisas Solo Admin) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* Costo Único en Divisas */}
                      <div className="bg-white border border-slate-300 rounded-xl p-3 flex flex-col justify-between">
                        <label className="flex items-center justify-between font-bold text-slate-700 mb-1.5">
                          <span>
                            Costo Divisas ($ {
                              getProductUnitInfo(
                                formData.unitOfMeasure === 'CUSTOM'
                                  ? formData.customUnitOfMeasure || 'UNIDAD'
                                  : formData.unitOfMeasure
                              ).priceSuffix
                            }) *
                          </span>
                          <span className="text-[9px] uppercase bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-bold">
                            Único
                          </span>
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={formData.costPrice}
                          onChange={(e) => {
                            const usdVal = Math.max(0, Number(e.target.value) || 0);
                            setFormData({
                              ...formData,
                              costPrice: usdVal,
                            });
                          }}
                          className="w-full p-2.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white font-mono font-bold text-slate-900 text-sm"
                        />
                        <span className="text-[10px] text-slate-500 block mt-1.5">
                          {isPurchaseOrder
                            ? isFreightAppliedToItem && formPricing.baseCostUSD > 0
                              ? `Factura original · Inv. c/flete: ${formatUSD(formPricing.costWithFreightUSD)}`
                              : 'Costo unitario original en factura del proveedor'
                            : 'Costo base en dólares / divisas'}
                        </span>
                      </div>

                      {/* Precio de Venta 1 (PRINCIPAL): Dólar a Tasa BCV (Tienda Online) */}
                      <div className="bg-emerald-50 border-2 border-emerald-400 rounded-xl p-3 shadow-2xs flex flex-col justify-between">
                        <label className="flex items-center justify-between font-extrabold text-emerald-950 mb-1.5">
                          <span>
                            Venta BCV ($ {
                              getProductUnitInfo(
                                formData.unitOfMeasure === 'CUSTOM'
                                  ? formData.customUnitOfMeasure || 'UNIDAD'
                                  : formData.unitOfMeasure
                              ).priceSuffix
                            }) *
                          </span>
                          <span className="text-[9px] uppercase bg-emerald-600 text-white px-1.5 py-0.5 rounded font-extrabold">
                            Tienda Online
                          </span>
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          required
                          value={formData.salePrice}
                          onChange={(e) => handleSalePriceUsdBcvChange(e.target.value)}
                          className="w-full p-2.5 rounded-lg border border-emerald-400 bg-white font-mono font-black text-emerald-900 text-base"
                        />
                        <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-emerald-800 font-semibold mt-1.5">
                          <span>= {formatBs(formPricing.saleBsBcv)}</span>
                          <span className="text-emerald-700/80">
                            Binance: {formatUSD(formPricing.analysis.realRevenueDivisasUSD)}
                          </span>
                        </div>
                      </div>

                      {/* Precio de Venta 2 (SOLO ADMIN): Referencia en Divisas */}
                      <div className="bg-amber-50/70 border border-amber-300 rounded-xl p-3 flex flex-col justify-between">
                        <label className="flex items-center justify-between font-bold text-amber-950 mb-1.5">
                          <span className="inline-flex items-center gap-1">
                            <Lock className="w-3 h-3 text-amber-700" />
                            <span>Ref. Divisas ($)</span>
                          </span>
                          <span className="text-[9px] uppercase bg-amber-200 text-amber-950 px-1.5 py-0.5 rounded font-extrabold">
                            Solo Admin
                          </span>
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={formData.salePriceRefUSD}
                          onChange={(e) => handleSalePriceRefUsdChange(e.target.value)}
                          className="w-full p-2.5 rounded-lg border border-amber-400 bg-white font-mono font-bold text-amber-950 text-sm"
                        />
                        <span className="text-[10px] text-amber-800 block mt-1.5">
                          Solo visible en panel administrativo
                        </span>
                      </div>
                    </div>

                    {/* Calculadora rápida por % de Utilidad Objetivo + Sincronización con brecha */}
                    <div className="bg-white rounded-lg border border-slate-200 p-3 flex flex-wrap items-end justify-between gap-2.5">
                      <div className="flex flex-wrap items-end gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-1">
                            Sugerir Precios por % Utilidad
                            {isFreightAppliedToItem && formPricing.baseCostUSD > 0 && (
                              <span className="ml-1 font-mono text-amber-800">
                                (sobre {formatUSD(formPricing.costWithFreightUSD)} c/flete)
                              </span>
                            )}
                          </label>
                          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                            <button
                              type="button"
                              onClick={() => setTargetProfitMode('margin')}
                              className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                                targetProfitMode === 'margin'
                                  ? 'bg-slate-900 text-white'
                                  : 'text-slate-600'
                              }`}
                            >
                              Margen % (s/Venta)
                            </button>
                            <button
                              type="button"
                              onClick={() => setTargetProfitMode('markup')}
                              className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                                targetProfitMode === 'markup'
                                  ? 'bg-slate-900 text-white'
                                  : 'text-slate-600'
                              }`}
                            >
                              Markup % (s/Costo)
                            </button>
                          </div>
                        </div>
                        <div className="w-20">
                          <label className="block text-[10px] font-bold text-slate-600 mb-1">% Objetivo</label>
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max={targetProfitMode === 'margin' ? 95 : 1000}
                            value={targetProfitInput}
                            onChange={(e) => setTargetProfitInput(e.target.value)}
                            className="w-full p-1.5 rounded-lg border border-slate-300 font-mono font-bold text-xs text-center"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleApplyTargetProfitSuggestion}
                          disabled={formPricing.costUSD <= 0}
                          className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-[11px] rounded-lg cursor-pointer transition-colors"
                        >
                          Calcular y Aplicar
                        </button>
                      </div>

                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 font-medium cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={syncBsWithGap}
                          onChange={(e) => setSyncBsWithGap(e.target.checked)}
                          className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                        />
                        <span>
                          Sincronizar $ BCV ↔ Ref. Divisas con brecha ({activeExchangeGap.gapPct >= 0 ? '+' : ''}
                          {activeExchangeGap.gapPct.toFixed(1)}%)
                        </span>
                      </label>
                    </div>

                    {/* Indicador en Tiempo Real de % de Utilidad (Solo Admin) */}
                    <div
                      className={`rounded-xl p-3 border flex flex-wrap items-center justify-between gap-3 ${
                        formPricing.analysis.status === 'healthy'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                          : formPricing.analysis.status === 'low'
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : formPricing.analysis.status === 'negative'
                          ? 'bg-rose-50 border-rose-300 text-rose-950'
                          : 'bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      <div>
                        <span className="text-[10px] uppercase tracking-wider font-extrabold flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          <span>
                            % Utilidad Real en Divisas (Solo Admin)
                            {isFreightAppliedToItem && ` · c/flete +${activeFreightPct.toFixed(2)}%`}
                          </span>
                        </span>
                        <div className="flex flex-wrap items-baseline gap-3 mt-0.5 font-mono">
                          <span className="text-base font-black">
                            Margen:{' '}
                            {formPricing.analysis.realProfitMarginPct !== null
                              ? `${formPricing.analysis.realProfitMarginPct.toFixed(2)}%`
                              : '—'}
                          </span>
                          <span className="text-xs font-bold opacity-85">
                            s/Costo:{' '}
                            {formPricing.analysis.realProfitMarkupPct !== null
                              ? `${formPricing.analysis.realProfitMarkupPct >= 0 ? '+' : ''}${formPricing.analysis.realProfitMarkupPct.toFixed(2)}%`
                              : '—'}
                          </span>
                          <span className="text-xs font-bold">
                            Ganancia: {formPricing.analysis.realProfitAmountUSD >= 0 ? '+' : ''}
                            {formatUSD(formPricing.analysis.realProfitAmountUSD)}/u
                          </span>
                        </div>
                      </div>
                      <div className="text-right text-[10px] leading-tight">
                        <span className="font-bold block">
                          {formPricing.analysis.status === 'healthy' && '✓ Margen saludable (≥20%)'}
                          {formPricing.analysis.status === 'low' && '⚠ Margen bajo (<20%)'}
                          {formPricing.analysis.status === 'negative' && '⛔ Pérdida / Utilidad negativa'}
                          {formPricing.analysis.status === 'unknown' && 'Ingresa costo y precio de venta'}
                        </span>
                        <span className="opacity-75 block">
                          Margen = (Venta − Costo) ÷ Venta · s/Costo = (Venta − Costo) ÷ Costo
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Control de Inventario vs Fabricación bajo pedido */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="block font-bold text-slate-800 text-xs">
                      Control de Inventario
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Elige si este artículo descuenta stock físico o se fabrica bajo pedido (como forros de asiento).
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        tracksInventory: true,
                      }))
                    }
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      formData.tracksInventory
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs">Usa inventario (Stock físico)</span>
                      <Boxes className={`w-4 h-4 shrink-0 ${formData.tracksInventory ? 'text-amber-400' : 'text-slate-400'}`} />
                    </div>
                    <p className={`text-[10px] mt-1 leading-snug ${formData.tracksInventory ? 'text-slate-300' : 'text-slate-500'}`}>
                      Controla existencias reales, alerta stock mínimo y oculta el producto en tienda al llegar a 0.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        tracksInventory: false,
                        productionTimeLabel:
                          (prev.productionTimeLabel || '').trim() || DEFAULT_PRODUCTION_TIME_LABEL,
                        productionTimeNote:
                          (prev.productionTimeNote || '').trim() || DEFAULT_PRODUCTION_TIME_NOTE,
                      }))
                    }
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      !formData.tracksInventory
                        ? 'border-indigo-700 bg-indigo-950 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs">Sin inventario (Bajo pedido)</span>
                      <Clock className={`w-4 h-4 shrink-0 ${!formData.tracksInventory ? 'text-amber-400' : 'text-slate-400'}`} />
                    </div>
                    <p className={`text-[10px] mt-1 leading-snug ${!formData.tracksInventory ? 'text-indigo-200' : 'text-slate-500'}`}>
                      Ideal para forros de asiento fabricados por nosotros. Siempre visible en tienda y POS, con aviso de fabricación.
                    </p>
                  </button>
                </div>

                {formData.tracksInventory ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {isPurchaseOrder ? 'Cantidad Comprada' : 'Stock Actual'} ({
                          getProductUnitInfo(
                            formData.unitOfMeasure === 'CUSTOM'
                              ? formData.customUnitOfMeasure || 'UNIDAD'
                              : formData.unitOfMeasure
                          ).pluralShort
                        }) *
                      </label>
                      {formData.hasVariants && formData.variants.length > 0 ? (
                        <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50/70 flex items-center justify-between gap-2">
                          <span className="font-mono font-extrabold text-sm text-slate-900 tabular-nums">
                            {computeTotalVariantStock(formData.variants)}
                          </span>
                          <span className="text-[10px] font-semibold text-amber-900">
                            {isPurchaseOrder
                              ? `Total comprado (${formData.variants.length} variantes)`
                              : `Suma automática de ${formData.variants.length} variantes`}
                          </span>
                        </div>
                      ) : (
                        <input
                          type="number"
                          min={isPurchaseOrder ? 0.001 : 0}
                          step="any"
                          required={isPurchaseOrder}
                          placeholder="0"
                          value={!isPurchaseOrder && formData.stock === 0 ? '' : formData.stock}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              stock: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white font-mono"
                        />
                      )}
                      {isPurchaseOrder && existingWarehouseStockHint !== undefined && (
                        <p className="text-[10px] text-amber-800 font-semibold mt-1">
                          Stock actual en almacén: {existingWarehouseStockHint}{' '}
                          {getProductUnitInfo(
                            formData.unitOfMeasure === 'CUSTOM'
                              ? formData.customUnitOfMeasure || 'UNIDAD'
                              : formData.unitOfMeasure
                          ).pluralShort}{' '}
                          (esta cantidad se sumará al inventario)
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Stock Mínimo ({
                          getProductUnitInfo(
                            formData.unitOfMeasure === 'CUSTOM'
                              ? formData.customUnitOfMeasure || 'UNIDAD'
                              : formData.unitOfMeasure
                          ).pluralShort
                        })
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={formData.minStock}
                        onChange={(e) => setFormData({ ...formData, minStock: Number(e.target.value) })}
                        className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white font-mono"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3.5 space-y-3">
                    <div className="flex items-start gap-2">
                      <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-bold text-amber-950">
                          Tiempo de fabricación visible para clientes y vendedores
                        </p>
                        <p className="text-[11px] text-amber-900/80">
                          Este artículo no descuenta inventario al venderse ni se oculta en la tienda online.
                        </p>
                      </div>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                        <label className="block font-semibold text-slate-800 text-[11px]">
                          Tiempo estimado de fabricación *
                        </label>
                        <div className="flex items-center gap-1">
                          {['12 a 24 horas', '24 a 48 horas', '2 a 3 días'].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() =>
                                setFormData((prev) => ({
                                  ...prev,
                                  productionTimeLabel: preset,
                                  productionTimeNote: `Fabricación bajo pedido: tiempo estimado de ${preset} (sujeto a posibles retrasos por cortes de energía eléctrica).`,
                                }))
                              }
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                                formData.productionTimeLabel === preset
                                  ? 'bg-slate-900 text-amber-400'
                                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="text"
                        required
                        value={formData.productionTimeLabel}
                        onChange={(e) =>
                          setFormData({ ...formData, productionTimeLabel: e.target.value })
                        }
                        placeholder="Ej. 12 a 24 horas"
                        className="w-full p-2.5 rounded-lg border border-amber-300 bg-white focus:outline-hidden focus:border-amber-500 text-xs font-semibold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-800 text-[11px] mb-1">
                        Aviso completo al cliente (incluye cortes de luz)
                      </label>
                      <textarea
                        rows={2}
                        value={formData.productionTimeNote}
                        onChange={(e) =>
                          setFormData({ ...formData, productionTimeNote: e.target.value })
                        }
                        placeholder={DEFAULT_PRODUCTION_TIME_NOTE}
                        className="w-full p-2.5 rounded-lg border border-amber-300 bg-white focus:outline-hidden focus:border-amber-500 text-xs text-slate-800"
                      />
                    </div>

                    {isPurchaseOrder && (
                      <div className="pt-2 border-t border-amber-200">
                        <label className="block font-semibold text-slate-800 text-[11px] mb-1">
                          Cantidad en esta orden de compra ({
                            getProductUnitInfo(
                              formData.unitOfMeasure === 'CUSTOM'
                                ? formData.customUnitOfMeasure || 'UNIDAD'
                                : formData.unitOfMeasure
                            ).pluralShort
                          }) *
                        </label>
                        <input
                          type="number"
                          min={0.001}
                          step="any"
                          required
                          value={purchaseQuantity}
                          onChange={(e) => setPurchaseQuantity(e.target.value)}
                          className="w-full sm:w-44 p-2 rounded-lg border border-amber-300 bg-white font-mono text-xs font-bold text-slate-900"
                        />
                        <p className="text-[10px] text-amber-900/80 mt-1">
                          Se usa solo para el total de esta compra; en inventario quedará marcado como bajo pedido (sin stock físico).
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Configuración de Variantes del Artículo (visible cuando está activo arriba) */}
              {formData.hasVariants && (
                <div
                  ref={variantsSectionRef}
                  className="bg-white rounded-xl border border-amber-300 p-4 space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>Configuración de Variantes (Medidas, Tallas, Colores)</span>
                        <span className="text-[10px] font-semibold text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded">
                          {formData.variants.length}{' '}
                          {formData.variants.length === 1 ? 'variante' : 'variantes'}
                        </span>
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        La primera variante de arriba hacia abajo queda como <strong>principal</strong> y se usa su foto. Si se agota, se muestra automáticamente la siguiente variante disponible con foto.
                      </p>
                    </div>
                  </div>
                  <div className="space-y-3 pt-1">
                    {/* Generador rápido por Medidas / Tallas y Colores */}
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>Agregar medidas, tallas o combinaciones</span>
                        </span>
                        {(variantDraftSizes.length > 0 ||
                          variantDraftColors.length > 0 ||
                          variantCustomSizeInput.trim() ||
                          variantCustomColorInput.trim()) && (
                          <button
                            type="button"
                            onClick={resetVariantBuilderDrafts}
                            className="text-[10px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            Limpiar selección
                          </button>
                        )}
                      </div>

                      {/* Medidas / Tallas rápidas */}
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            1. Selecciona {(formData.variantSizeLabel || '').trim() || DEFAULT_VARIANT_SIZE_LABEL} (puedes elegir varias o escribir una nueva)
                          </span>
                          <div className="flex items-center gap-1.5 bg-white border border-slate-200 focus-within:border-amber-500 rounded-lg px-2 py-0.5">
                            <Edit2 className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                              Título del campo:
                            </span>
                            <input
                              type="text"
                              value={formData.variantSizeLabel}
                              onChange={(e) =>
                                setFormData((prev) => ({
                                  ...prev,
                                  variantSizeLabel: e.target.value,
                                }))
                              }
                              placeholder={DEFAULT_VARIANT_SIZE_LABEL}
                              title="Cambia 'Medida / Talla' por lo que desees (ej. Dientes, Voltaje, Largo, Modelo, Rosca)"
                              className="w-32 sm:w-36 text-[11px] font-bold text-slate-800 bg-transparent focus:outline-hidden"
                            />
                            {(formData.variantSizeLabel || '').trim() && (
                              <button
                                type="button"
                                onClick={() =>
                                  setFormData((prev) => ({ ...prev, variantSizeLabel: '' }))
                                }
                                className="text-[10px] text-slate-400 hover:text-slate-700 cursor-pointer"
                                title="Restaurar 'Medida / Talla'"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="space-y-1">
                          {VARIANT_SIZE_PRESETS.map((grp) => (
                            <div key={grp.group} className="flex flex-wrap items-center gap-1">
                              <span className="text-[10px] text-slate-500 mr-1">{grp.group}:</span>
                              {grp.sizes.map((sz) => {
                                const isSel = variantDraftSizes.some(
                                  (s) => s.toLowerCase() === sz.toLowerCase()
                                );
                                return (
                                  <button
                                    key={sz}
                                    type="button"
                                    onClick={() =>
                                      setVariantDraftSizes((prev) =>
                                        isSel
                                          ? prev.filter((s) => s.toLowerCase() !== sz.toLowerCase())
                                          : [...prev, sz]
                                      )
                                    }
                                    className={`px-2 py-0.5 rounded border text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                                      isSel
                                        ? 'bg-slate-900 text-amber-400 border-slate-900'
                                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                    }`}
                                  >
                                    {sz}
                                  </button>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <input
                            type="text"
                            value={variantCustomSizeInput}
                            onChange={(e) => setVariantCustomSizeInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const clean = variantCustomSizeInput.trim();
                                if (
                                  clean &&
                                  !variantDraftSizes.some(
                                    (s) => s.toLowerCase() === clean.toLowerCase()
                                  )
                                ) {
                                  setVariantDraftSizes((prev) => [...prev, clean]);
                                }
                                setVariantCustomSizeInput('');
                              }
                            }}
                            placeholder="Otra medida o talla (ej. 0.30, 58-60cm, Estándar)..."
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const clean = variantCustomSizeInput.trim();
                              if (
                                clean &&
                                !variantDraftSizes.some(
                                  (s) => s.toLowerCase() === clean.toLowerCase()
                                )
                              ) {
                                setVariantDraftSizes((prev) => [...prev, clean]);
                              }
                              setVariantCustomSizeInput('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                          >
                            + {(formData.variantSizeLabel || '').trim() || DEFAULT_VARIANT_SIZE_LABEL}
                          </button>
                        </div>
                        {variantDraftSizes.filter(
                          (s) =>
                            !VARIANT_SIZE_PRESETS.some((g) =>
                              g.sizes.some((ps) => ps.toLowerCase() === s.toLowerCase())
                            )
                        ).length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {variantDraftSizes
                              .filter(
                                (s) =>
                                  !VARIANT_SIZE_PRESETS.some((g) =>
                                    g.sizes.some((ps) => ps.toLowerCase() === s.toLowerCase())
                                  )
                              )
                              .map((sz) => (
                                <button
                                  key={sz}
                                  type="button"
                                  onClick={() =>
                                    setVariantDraftSizes((prev) => prev.filter((x) => x !== sz))
                                  }
                                  className="px-2 py-0.5 rounded bg-slate-900 text-amber-400 text-[11px] font-mono font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <span>{sz}</span>
                                  <X className="w-3 h-3" />
                                </button>
                              ))}
                          </div>
                        )}
                      </div>

                      {/* Colores rápidos */}
                      <div className="space-y-1.5">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          2. Selecciona Colores (opcional)
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {VARIANT_COLOR_PRESETS.map((preset) => {
                            const isSel = variantDraftColors.some(
                              (c) => c.name.toLowerCase() === preset.name.toLowerCase()
                            );
                            return (
                              <button
                                key={preset.name}
                                type="button"
                                onClick={() =>
                                  setVariantDraftColors((prev) =>
                                    isSel
                                      ? prev.filter(
                                          (c) => c.name.toLowerCase() !== preset.name.toLowerCase()
                                        )
                                      : [...prev, { name: preset.name, hex: preset.hex }]
                                  )
                                }
                                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                                  isSel
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                <span
                                  className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                                  style={{ backgroundColor: preset.hex }}
                                />
                                <span>{preset.name}</span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <input
                            type="color"
                            value={variantCustomColorHex}
                            onChange={(e) => setVariantCustomColorHex(e.target.value)}
                            className="w-8 h-8 rounded border border-slate-200 bg-white p-0.5 cursor-pointer shrink-0"
                            title="Elegir tono de color"
                          />
                          <input
                            type="text"
                            value={variantCustomColorInput}
                            onChange={(e) => {
                              const val = e.target.value;
                              setVariantCustomColorInput(val);
                              const guessed = guessColorHex(val);
                              if (guessed) setVariantCustomColorHex(guessed);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const clean = variantCustomColorInput.trim();
                                if (
                                  clean &&
                                  !variantDraftColors.some(
                                    (c) => c.name.toLowerCase() === clean.toLowerCase()
                                  )
                                ) {
                                  setVariantDraftColors((prev) => [
                                    ...prev,
                                    { name: clean, hex: variantCustomColorHex },
                                  ]);
                                }
                                setVariantCustomColorInput('');
                              }
                            }}
                            placeholder="Otro color (ej. Negro Mate, Fucsia)..."
                            className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const clean = variantCustomColorInput.trim();
                              if (
                                clean &&
                                !variantDraftColors.some(
                                  (c) => c.name.toLowerCase() === clean.toLowerCase()
                                )
                              ) {
                                setVariantDraftColors((prev) => [
                                  ...prev,
                                  { name: clean, hex: variantCustomColorHex },
                                ]);
                              }
                              setVariantCustomColorInput('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                          >
                            + Color
                          </button>
                        </div>
                        {variantDraftColors.filter(
                          (c) =>
                            !VARIANT_COLOR_PRESETS.some(
                              (p) => p.name.toLowerCase() === c.name.toLowerCase()
                            )
                        ).length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {variantDraftColors
                              .filter(
                                (c) =>
                                  !VARIANT_COLOR_PRESETS.some(
                                    (p) => p.name.toLowerCase() === c.name.toLowerCase()
                                  )
                              )
                              .map((c) => (
                                <button
                                  key={c.name}
                                  type="button"
                                  onClick={() =>
                                    setVariantDraftColors((prev) =>
                                      prev.filter((x) => x.name !== c.name)
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-white/50"
                                    style={{ backgroundColor: c.hex }}
                                  />
                                  <span>{c.name}</span>
                                  <X className="w-3 h-3" />
                                </button>
                              ))}
                          </div>
                        )}
                      </div>

                      {/* Acción de generar combinaciones */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                        <div className="flex items-center gap-2">
                          {formData.tracksInventory && (
                            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                              <span>{isPurchaseOrder ? 'Cant. comprada c/u:' : 'Stock inicial c/u:'}</span>
                              <input
                                type="number"
                                min={0}
                                step="any"
                                value={variantMatrixDefaultStock}
                                onChange={(e) =>
                                  setVariantMatrixDefaultStock(
                                    Math.max(0, Number(e.target.value) || 0)
                                  )
                                }
                                className="w-16 px-2 py-1 rounded border border-slate-300 bg-white font-mono text-xs font-bold text-center"
                              />
                            </label>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setFormData((prev) => ({
                                ...prev,
                                variants: [
                                  ...prev.variants,
                                  {
                                    id: createVariantId(
                                      undefined,
                                      undefined,
                                      undefined,
                                      String(prev.variants.length + 1)
                                    ),
                                    size: '',
                                    color: '',
                                    sku: '',
                                    customLabel: '',
                                    invoiceDate: (prev.invoiceDate || '').trim() || undefined,
                                    stock: prev.tracksInventory ? variantMatrixDefaultStock : 0,
                                  },
                                ],
                              }));
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Agregar otra variante manual</span>
                          </button>

                          {(() => {
                            const pendingSize = variantCustomSizeInput.trim();
                            const pendingColor = variantCustomColorInput.trim();
                            const mergedSizes = pendingSize &&
                              !variantDraftSizes.some((s) => s.toLowerCase() === pendingSize.toLowerCase())
                              ? [...variantDraftSizes, pendingSize]
                              : variantDraftSizes;
                            const mergedColors = pendingColor &&
                              !variantDraftColors.some((c) => c.name.toLowerCase() === pendingColor.toLowerCase())
                              ? [
                                  ...variantDraftColors,
                                  {
                                    name: pendingColor,
                                    hex: variantCustomColorHex || guessColorHex(pendingColor) || '#64748B',
                                  },
                                ]
                              : variantDraftColors;
                            const hasPendingSelections = mergedSizes.length > 0 || mergedColors.length > 0;
                            const pendingComboCount = hasPendingSelections
                              ? Math.max(1, mergedSizes.length) * Math.max(1, mergedColors.length)
                              : 0;

                            return (
                              <button
                                type="button"
                                disabled={!hasPendingSelections}
                                onClick={() => {
                                  const sizesList = mergedSizes.length > 0 ? mergedSizes : [''];
                                  const colorsList =
                                    mergedColors.length > 0 ? mergedColors : [{ name: '', hex: '' }];
                                  setFormData((prev) => {
                                    const cleanedPrev = prev.variants.filter(
                                      (v) =>
                                        (v.size || '').trim() ||
                                        (v.color || '').trim() ||
                                        (v.customLabel || '').trim() ||
                                        (v.sku || '').trim() ||
                                        (v.barcode || '').trim()
                                    );
                                    const existingKeys = new Set(
                                      cleanedPrev.map(
                                        (v) =>
                                          `${(v.size || '').trim().toLowerCase()}__${(v.color || '').trim().toLowerCase()}__${(v.customLabel || '').trim().toLowerCase()}`
                                      )
                                    );
                                    const additions: ProductVariant[] = [];
                                    sizesList.forEach((sz) => {
                                      colorsList.forEach((col) => {
                                        const comboKey = `${sz.trim().toLowerCase()}__${col.name.trim().toLowerCase()}__`;
                                        if (existingKeys.has(comboKey)) return;
                                        existingKeys.add(comboKey);
                                        additions.push({
                                          id: createVariantId(sz, col.name),
                                          ...(sz ? { size: sz } : {}),
                                          ...(col.name
                                            ? {
                                                color: col.name,
                                                colorHex: col.hex || guessColorHex(col.name) || '#64748B',
                                              }
                                            : {}),
                                          sku: '',
                                          barcode: '',
                                          costPrice:
                                            prev.costPrice > 0 ? prev.costPrice : undefined,
                                          salePrice:
                                            prev.salePrice > 0 ? prev.salePrice : undefined,
                                          salePriceRefUSD:
                                            prev.salePriceRefUSD > 0
                                              ? prev.salePriceRefUSD
                                              : undefined,
                                          invoiceDate: (prev.invoiceDate || '').trim() || undefined,
                                          stock: prev.tracksInventory ? variantMatrixDefaultStock : 0,
                                        });
                                      });
                                    });
                                    const nextVariants = [...cleanedPrev, ...additions];
                                    return {
                                      ...prev,
                                      variants: nextVariants,
                                      stock: prev.tracksInventory
                                        ? computeTotalVariantStock(nextVariants)
                                        : 0,
                                    };
                                  });
                                  setVariantDraftSizes([]);
                                  setVariantCustomSizeInput('');
                                  setVariantDraftColors([]);
                                  setVariantCustomColorInput('');
                                }}
                                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                                <span>
                                  Agregar seleccionadas ({pendingComboCount})
                                </span>
                              </button>
                            );
                          })()}
                        </div>
                      </div>
                    </div>

                    {/* Lista editable de Variantes (sin límite de altura oculto) */}
                    {formData.variants.length === 0 ? (
                      <div className="p-4 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                        Selecciona medidas/tallas arriba o haz clic en{' '}
                        <strong>+ Agregar otra variante manual</strong> para crearlas una por una.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 px-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-800">
                              Variantes configuradas ({formData.variants.length})
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setFormData((prev) => ({
                                  ...prev,
                                  variants: [
                                    ...prev.variants,
                                    {
                                      id: createVariantId(
                                        undefined,
                                        undefined,
                                        undefined,
                                        String(prev.variants.length + 1)
                                      ),
                                      size: '',
                                      color: '',
                                      sku: '',
                                      barcode: '',
                                      customLabel: '',
                                      invoiceDate: (prev.invoiceDate || '').trim() || undefined,
                                      stock: prev.tracksInventory ? variantMatrixDefaultStock : 0,
                                    },
                                  ],
                                }));
                              }}
                              className="px-2 py-0.5 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Agregar otra medida / variante</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleGenerateMissingVariantCodes}
                              className="px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 font-bold inline-flex items-center gap-1 cursor-pointer"
                              title="Generar SKU corto y código de barra corto EAN-8 para las variantes vacías"
                            >
                              <Sparkles className="w-3 h-3 shrink-0" />
                              <span>Generar códigos faltantes</span>
                            </button>
                          </div>
                          {formData.tracksInventory && (
                            <span className="font-mono font-bold text-emerald-700 tabular-nums">
                              {isPurchaseOrder ? 'Total comprado:' : 'Stock total:'} {computeTotalVariantStock(formData.variants)}{' '}
                              {getProductUnitInfo(
                                formData.unitOfMeasure === 'CUSTOM'
                                  ? formData.customUnitOfMeasure || 'UNIDAD'
                                  : formData.unitOfMeasure
                              ).pluralShort}
                            </span>
                          )}
                        </div>

                        <div className="space-y-2.5">
                          {(() => {
                            const activePrimaryPhotoInfo = getPrimaryVariantForImage({
                              hasVariants: true,
                              variants: formData.variants,
                              tracksInventory: formData.tracksInventory,
                            });
                            return formData.variants.map((variant, vIdx) => {
                            const skuConflict = findVariantSkuConflict(
                              variant.sku || '',
                              variant.id,
                              vIdx
                            );
                            const barcodeConflict = findVariantBarcodeConflict(
                              variant.barcode || '',
                              variant.id,
                              vIdx
                            );
                            const hasOwnPhoto = Boolean((variant.imageUrl || '').trim());
                            const isVariantOutOfStock =
                              formData.tracksInventory && (Number(variant.stock) || 0) <= 0;
                            const isTopVariant = vIdx === 0;
                            const isActiveCoverPhoto =
                              activePrimaryPhotoInfo?.index === vIdx && hasOwnPhoto;
                            const isUploadingThisVariant = uploadingVariantId === variant.id;
                            const isEditingUrlForThis = variantUrlModalId === variant.id;

                            const vCostUSD = Math.max(0, Number(variant.costPrice) || 0);
                            const vEffectiveCostUSD =
                              isFreightAppliedToItem && vCostUSD > 0
                                ? round2(vCostUSD * activeFreightMultiplier)
                                : vCostUSD;
                            const vSaleUsdBcv = Math.max(0, Number(variant.salePrice) || 0);
                            const vSaleBsBcv = round2(vSaleUsdBcv * rate);
                            const vPricingAnalysis = calculateProductPricing(
                              {
                                costPrice: vEffectiveCostUSD,
                                costCurrencyOrigin: 'DIVISAS',
                                costPriceBs: round2(vEffectiveCostUSD * usdtRate),
                                referenceCostUSD: vEffectiveCostUSD,
                                salePrice: vSaleUsdBcv,
                                salePriceRefUSD: Number(variant.salePriceRefUSD) || 0,
                                salePriceBsBcv: vSaleBsBcv,
                              },
                              rate,
                              usdtRate
                            );

                            return (
                              <div
                                key={variant.id || vIdx}
                                className={`rounded-xl border p-3 space-y-2.5 ${
                                  isActiveCoverPhoto
                                    ? 'border-amber-400 bg-amber-50/40 ring-1 ring-amber-200'
                                    : isTopVariant
                                    ? 'border-amber-300 bg-slate-50/80'
                                    : 'border-slate-200 bg-slate-50/70'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono text-[10px] font-bold text-slate-600">
                                      #{vIdx + 1}
                                    </span>
                                    {isTopVariant && (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 text-amber-300 text-[10px] font-bold">
                                        <Star className="w-2.5 h-2.5 fill-amber-300" />
                                        Variante principal
                                      </span>
                                    )}
                                    {isActiveCoverPhoto && !isTopVariant && (
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-bold">
                                        <Star className="w-2.5 h-2.5 fill-slate-950" />
                                        Foto principal activa
                                      </span>
                                    )}
                                    {isActiveCoverPhoto && isTopVariant && !activePrimaryPhotoInfo?.isFallbackOutOfStock && (
                                      <span className="text-[10px] font-semibold text-amber-900">
                                        Foto activa en portada
                                      </span>
                                    )}
                                    {isVariantOutOfStock && (
                                      <span className="text-[10px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                                        Agotada{isTopVariant && activePrimaryPhotoInfo && activePrimaryPhotoInfo.index !== 0 ? ' · usa la siguiente' : ''}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={vIdx === 0}
                                      onClick={() => {
                                        setFormData((prev) => {
                                          if (vIdx <= 0 || vIdx >= prev.variants.length) return prev;
                                          const next = [...prev.variants];
                                          const [moved] = next.splice(vIdx, 1);
                                          next.splice(vIdx - 1, 0, moved);
                                          return { ...prev, variants: next };
                                        });
                                      }}
                                      className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                                      title="Subir variante (la #1 es la principal)"
                                    >
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={vIdx === formData.variants.length - 1}
                                      onClick={() => {
                                        setFormData((prev) => {
                                          if (vIdx < 0 || vIdx >= prev.variants.length - 1) return prev;
                                          const next = [...prev.variants];
                                          const [moved] = next.splice(vIdx, 1);
                                          next.splice(vIdx + 1, 0, moved);
                                          return { ...prev, variants: next };
                                        });
                                      }}
                                      className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                                      title="Bajar variante"
                                    >
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                                <div className="grid grid-cols-12 gap-2 items-start">
                                  <div className={formData.tracksInventory ? 'col-span-6 sm:col-span-4' : 'col-span-6 sm:col-span-5'}>
                                    <div className="flex items-center gap-1 mb-0.5 group">
                                      <input
                                        type="text"
                                        value={formData.variantSizeLabel}
                                        onChange={(e) =>
                                          setFormData((prev) => ({
                                            ...prev,
                                            variantSizeLabel: e.target.value,
                                          }))
                                        }
                                        placeholder={DEFAULT_VARIANT_SIZE_LABEL}
                                        aria-label="Editar título de Medida / Talla"
                                        title="Haz clic para cambiar 'Medida / Talla' por el texto que desees (ej. Dientes, Voltaje, Largo, Modelo)"
                                        className="w-full text-[9px] font-bold uppercase text-slate-500 placeholder:text-slate-500 bg-transparent border border-transparent hover:border-slate-300 focus:border-amber-500 focus:bg-white focus:text-slate-800 rounded px-1 -ml-1 focus:outline-hidden transition-colors"
                                      />
                                      <Edit2 className="w-2.5 h-2.5 text-slate-300 group-hover:text-slate-500 shrink-0 pointer-events-none" />
                                    </div>
                                    <input
                                      type="text"
                                      value={variant.size || ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setFormData((prev) => ({
                                          ...prev,
                                          variants: prev.variants.map((it, i) =>
                                            i === vIdx ? { ...it, size: val } : it
                                          ),
                                        }));
                                      }}
                                      placeholder="Ej. STD, 0.25, M"
                                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono font-semibold text-slate-900"
                                    />
                                  </div>

                                  <div className={formData.tracksInventory ? 'col-span-6 sm:col-span-4' : 'col-span-6 sm:col-span-5'}>
                                    <label className="block text-[9px] font-bold uppercase text-slate-500 mb-0.5">
                                      Color (opc.)
                                    </label>
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="color"
                                        value={
                                          variant.colorHex ||
                                          guessColorHex(variant.color) ||
                                          '#64748B'
                                        }
                                        onChange={(e) => {
                                          const hex = e.target.value;
                                          setFormData((prev) => ({
                                            ...prev,
                                            variants: prev.variants.map((it, i) =>
                                              i === vIdx ? { ...it, colorHex: hex } : it
                                            ),
                                          }));
                                        }}
                                        className="w-7 h-7 rounded border border-slate-200 bg-white p-0.5 cursor-pointer shrink-0"
                                        title="Color visual"
                                      />
                                      <input
                                        type="text"
                                        value={variant.color || ''}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          const guessed = guessColorHex(val);
                                          setFormData((prev) => ({
                                            ...prev,
                                            variants: prev.variants.map((it, i) =>
                                              i === vIdx
                                                ? {
                                                    ...it,
                                                    color: val,
                                                    ...(guessed ? { colorHex: guessed } : {}),
                                                  }
                                                : it
                                            ),
                                          }));
                                        }}
                                        placeholder="Ej. Negro, Rojo"
                                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                                      />
                                    </div>
                                  </div>

                                  {formData.tracksInventory && (
                                    <div className="col-span-8 sm:col-span-2">
                                      <label className="block text-[9px] font-bold uppercase text-slate-500 mb-0.5">
                                        {isPurchaseOrder ? 'Cant.' : 'Stock'}
                                      </label>
                                      <input
                                        type="number"
                                        min={0}
                                        step="any"
                                        value={variant.stock}
                                        onChange={(e) => {
                                          const nextQty = Math.max(0, Number(e.target.value) || 0);
                                          setFormData((prev) => {
                                            const nextVariants = prev.variants.map((it, i) =>
                                              i === vIdx ? { ...it, stock: nextQty } : it
                                            );
                                            return {
                                              ...prev,
                                              variants: nextVariants,
                                              stock: computeTotalVariantStock(nextVariants),
                                            };
                                          });
                                        }}
                                        className="w-full px-1.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono font-bold text-slate-900 text-center tabular-nums"
                                      />
                                      {isPurchaseOrder && existingVariantStockById && variant.id && existingVariantStockById[variant.id] !== undefined && (
                                        <span className="block text-[9px] text-amber-800 font-mono text-center mt-0.5">
                                          Actual: {existingVariantStockById[variant.id]}
                                        </span>
                                      )}
                                    </div>
                                  )}

                                  <div
                                    className={`${
                                      formData.tracksInventory ? 'col-span-4 pt-4' : 'col-span-12 sm:pt-4'
                                    } sm:col-span-2 flex items-center justify-end gap-1`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setFormData((prev) => {
                                          const clone: ProductVariant = {
                                            ...variant,
                                            id: createVariantId(
                                              variant.size,
                                              variant.color,
                                              variant.customLabel,
                                              String(prev.variants.length + 1)
                                            ),
                                            sku: '',
                                            barcode: '',
                                          };
                                          const nextVariants = [
                                            ...prev.variants.slice(0, vIdx + 1),
                                            clone,
                                            ...prev.variants.slice(vIdx + 1),
                                          ];
                                          return {
                                            ...prev,
                                            variants: nextVariants,
                                            stock: prev.tracksInventory
                                              ? computeTotalVariantStock(nextVariants)
                                              : 0,
                                          };
                                        });
                                      }}
                                      className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-lg cursor-pointer"
                                      title="Duplicar esta variante para agregar otra medida/talla rápido"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setFormData((prev) => {
                                          const nextVariants = prev.variants.filter(
                                            (_, i) => i !== vIdx
                                          );
                                          return {
                                            ...prev,
                                            variants: nextVariants,
                                            stock: prev.tracksInventory
                                              ? computeTotalVariantStock(nextVariants)
                                              : 0,
                                          };
                                        });
                                      }}
                                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                      title="Eliminar esta variante"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {/* SKU, Código de barra y Fecha individuales de esta variante */}
                                <div className="grid grid-cols-12 gap-2 items-start">
                                  <div className="col-span-12 sm:col-span-4">
                                    <div className="flex items-center justify-between gap-1 mb-0.5">
                                      <label className="block text-[9px] font-bold uppercase text-slate-500">
                                        SKU de esta variante
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() => handleGenerateVariantSku(vIdx)}
                                        className="text-[9px] font-bold text-amber-800 hover:text-amber-950 inline-flex items-center gap-0.5 cursor-pointer"
                                        title="Generar SKU corto para esta variante"
                                      >
                                        <Sparkles className="w-2.5 h-2.5 shrink-0" />
                                        <span>Generar</span>
                                      </button>
                                    </div>
                                    <div className="relative flex items-center">
                                      <input
                                        type="text"
                                        value={variant.sku || ''}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setFormData((prev) => ({
                                            ...prev,
                                            variants: prev.variants.map((it, i) =>
                                              i === vIdx ? { ...it, sku: val } : it
                                            ),
                                          }));
                                          if (formError) setFormError(null);
                                        }}
                                        placeholder="Ej. PIS-B15-025"
                                        className={`w-full px-2 py-1.5 ${(variant.sku || '').trim() ? 'pr-7' : ''} rounded-lg border text-xs font-mono font-semibold ${
                                          skuConflict
                                            ? 'border-rose-400 bg-rose-50 text-rose-900'
                                            : 'border-slate-200 bg-white text-slate-900'
                                        }`}
                                      />
                                      {(variant.sku || '').trim() && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            copyCodeValue(
                                              variant.sku || '',
                                              `var-sku-${variant.id || vIdx}`,
                                              'SKU'
                                            )
                                          }
                                          className="absolute right-1.5 p-0.5 rounded text-slate-400 hover:text-slate-900 cursor-pointer"
                                          title="Copiar SKU"
                                        >
                                          {copiedCodeKey === `var-sku-${variant.id || vIdx}` ? (
                                            <Check className="w-3 h-3 text-emerald-600" />
                                          ) : (
                                            <Copy className="w-3 h-3" />
                                          )}
                                        </button>
                                      )}
                                    </div>
                                    {skuConflict && (
                                      <div
                                        role="alert"
                                        className="mt-1 px-2 py-1 rounded-md bg-rose-50 border border-rose-300 text-[10px] text-rose-800 font-semibold leading-tight flex items-start gap-1"
                                      >
                                        <AlertTriangle className="w-3 h-3 shrink-0 text-rose-600 mt-0.5" />
                                        <span>SKU repetido: {skuConflict}. No se puede guardar.</span>
                                      </div>
                                    )}
                                  </div>

                                  <div className="col-span-12 sm:col-span-4">
                                    <div className="flex items-center justify-between gap-1 mb-0.5">
                                      <label className="text-[9px] font-bold uppercase text-slate-500 flex items-center gap-1">
                                        <Barcode className="w-3 h-3 text-indigo-500 shrink-0" />
                                        <span>Código de barra (opc.)</span>
                                      </label>
                                      <div className="flex items-center gap-1.5">
                                        {isValidEanBarcode(variant.barcode) && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setExpandedVariantBarcodeId((prev) =>
                                                prev === (variant.id || String(vIdx))
                                                  ? null
                                                  : variant.id || String(vIdx)
                                              )
                                            }
                                            className="text-[9px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                                          >
                                            {expandedVariantBarcodeId === (variant.id || String(vIdx))
                                              ? 'Ocultar'
                                              : 'Ver'}
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => handleGenerateVariantBarcode(vIdx)}
                                          className="text-[9px] font-bold text-indigo-700 hover:text-indigo-950 inline-flex items-center gap-0.5 cursor-pointer"
                                          title="Generar código corto EAN-8 único"
                                        >
                                          <Barcode className="w-2.5 h-2.5 shrink-0" />
                                          <span>Generar</span>
                                        </button>
                                      </div>
                                    </div>
                                    <div className="relative flex items-center">
                                      <input
                                        type="text"
                                        value={variant.barcode || ''}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setFormData((prev) => ({
                                            ...prev,
                                            variants: prev.variants.map((it, i) =>
                                              i === vIdx ? { ...it, barcode: val } : it
                                            ),
                                          }));
                                          if (formError) setFormError(null);
                                        }}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') e.preventDefault();
                                        }}
                                        placeholder="Ej. 27483912 (o lector)"
                                        className={`w-full px-2 py-1.5 ${(variant.barcode || '').trim() ? 'pr-7' : ''} rounded-lg border text-xs font-mono font-semibold ${
                                          barcodeConflict
                                            ? 'border-rose-400 bg-rose-50 text-rose-900'
                                            : 'border-slate-200 bg-white text-indigo-950 focus:border-indigo-500'
                                        }`}
                                      />
                                      {(variant.barcode || '').trim() && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            copyCodeValue(
                                              variant.barcode || '',
                                              `var-bar-${variant.id || vIdx}`,
                                              'Código de barra'
                                            )
                                          }
                                          className="absolute right-1.5 p-0.5 rounded text-slate-400 hover:text-slate-900 cursor-pointer"
                                          title="Copiar código de barra"
                                        >
                                          {copiedCodeKey === `var-bar-${variant.id || vIdx}` ? (
                                            <Check className="w-3 h-3 text-emerald-600" />
                                          ) : (
                                            <Copy className="w-3 h-3" />
                                          )}
                                        </button>
                                      )}
                                    </div>
                                    {barcodeConflict && (
                                      <p className="text-[10px] text-rose-600 font-semibold mt-0.5 leading-tight">
                                        {barcodeConflict}
                                      </p>
                                    )}
                                  </div>

                                  <div className="col-span-12 sm:col-span-4">
                                    <div className="flex items-center justify-between gap-1 mb-0.5">
                                      <label className="text-[9px] font-bold uppercase text-slate-500 flex items-center gap-1">
                                        <Calendar className="w-3 h-3 text-indigo-500 shrink-0" />
                                        <span>Fecha (Etiqueta)</span>
                                      </label>
                                      {variant.invoiceDate ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setFormData((prev) => ({
                                              ...prev,
                                              variants: prev.variants.map((it, i) =>
                                                i === vIdx ? { ...it, invoiceDate: undefined } : it
                                              ),
                                            }))
                                          }
                                          className="text-[9px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                                          title="Limpiar fecha propia de esta variante"
                                        >
                                          Quitar
                                        </button>
                                      ) : formData.invoiceDate ? (
                                        <span className="text-[9px] text-slate-400 font-mono">
                                          Base: {formatShortDateDDMMYY(formData.invoiceDate)}
                                        </span>
                                      ) : null}
                                    </div>
                                    <input
                                      type="date"
                                      value={variant.invoiceDate || ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setFormData((prev) => ({
                                          ...prev,
                                          variants: prev.variants.map((it, i) =>
                                            i === vIdx
                                              ? { ...it, invoiceDate: val || undefined }
                                              : it
                                          ),
                                        }));
                                      }}
                                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono font-semibold text-slate-900 focus:border-indigo-500"
                                      title="Fecha de factura o ingreso propia de esta variante (se imprime en su etiqueta térmica)"
                                    />
                                  </div>

                                  {isValidEanBarcode(variant.barcode) &&
                                    expandedVariantBarcodeId === (variant.id || String(vIdx)) && (
                                      <div className="col-span-12">
                                        <BarcodePreview
                                          code={variant.barcode || ''}
                                          label={`${formData.name}${formatProductVariantLabel(variant, formData.variantSizeLabel) ? ` · ${formatProductVariantLabel(variant, formData.variantSizeLabel)}` : ''}`}
                                          sku={variant.sku}
                                          compact
                                          onCopied={(msg) => showToast(`✓ ${msg}`)}
                                        />
                                      </div>
                                    )}
                                </div>

                                {/* Costo y Precios individuales de esta variante */}
                                <div className="grid grid-cols-12 gap-2 items-start pt-1.5 border-t border-slate-200/80">
                                  <div className="col-span-6 sm:col-span-3">
                                    <label className="block text-[9px] font-bold uppercase text-slate-500 mb-0.5">
                                      {isPurchaseOrder ? 'Costo Factura ($)' : 'Costo Divisas ($)'}
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      value={variant.costPrice ?? ''}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        const parsed =
                                          raw === '' ? undefined : Math.max(0, Number(raw) || 0);
                                        setFormData((prev) => ({
                                          ...prev,
                                          variants: prev.variants.map((it, i) =>
                                            i === vIdx ? { ...it, costPrice: parsed } : it
                                          ),
                                        }));
                                      }}
                                      placeholder="0.00"
                                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-semibold text-slate-900 tabular-nums"
                                    />
                                    {isFreightAppliedToItem && vCostUSD > 0 && (
                                      <span className="text-[10px] font-mono text-amber-800 font-bold block mt-0.5 tabular-nums">
                                        Inv. c/flete: {formatUSD(vEffectiveCostUSD)}
                                      </span>
                                    )}
                                  </div>

                                  <div className="col-span-6 sm:col-span-3">
                                    <label className="block text-[9px] font-extrabold uppercase text-emerald-800 mb-0.5">
                                      Venta BCV ($) *
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      required
                                      value={variant.salePrice ?? ''}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        const parsed =
                                          raw === '' ? undefined : Math.max(0, Number(raw) || 0);
                                        const nextBs = parsed !== undefined ? round2(parsed * rate) : 0;
                                        const nextRef =
                                          parsed !== undefined
                                            ? usdtRate > 0
                                              ? round2(nextBs / usdtRate)
                                              : parsed
                                            : undefined;
                                        setFormData((prev) => ({
                                          ...prev,
                                          variants: prev.variants.map((it, i) =>
                                            i === vIdx
                                              ? {
                                                  ...it,
                                                  salePrice: parsed,
                                                  ...(syncBsWithGap ? { salePriceRefUSD: nextRef } : {}),
                                                }
                                              : it
                                          ),
                                        }));
                                        if (formError) setFormError(null);
                                      }}
                                      placeholder="0.00"
                                      className="w-full px-2 py-1.5 rounded-lg border border-emerald-400 bg-emerald-50/40 text-xs font-mono font-black text-emerald-950 tabular-nums"
                                    />
                                    <span className="text-[10px] font-mono text-emerald-700 font-semibold block mt-0.5 tabular-nums">
                                      = {formatBs(vSaleBsBcv)}
                                    </span>
                                  </div>

                                  <div className="col-span-6 sm:col-span-3">
                                    <label className="flex items-center gap-1 text-[9px] font-bold uppercase text-amber-900 mb-0.5">
                                      <Lock className="w-2.5 h-2.5 text-amber-700" />
                                      <span>Ref. Divisas ($)</span>
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      value={variant.salePriceRefUSD ?? ''}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        const parsed =
                                          raw === '' ? undefined : Math.max(0, Number(raw) || 0);
                                        const nextBs =
                                          parsed !== undefined ? round2(parsed * usdtRate) : 0;
                                        const nextUsdBcv =
                                          parsed !== undefined
                                            ? rate > 0
                                              ? round2(nextBs / rate)
                                              : parsed
                                            : undefined;
                                        setFormData((prev) => ({
                                          ...prev,
                                          variants: prev.variants.map((it, i) =>
                                            i === vIdx
                                              ? {
                                                  ...it,
                                                  salePriceRefUSD: parsed,
                                                  ...(syncBsWithGap ? { salePrice: nextUsdBcv } : {}),
                                                }
                                              : it
                                          ),
                                        }));
                                      }}
                                      placeholder={
                                        vSaleUsdBcv > 0
                                          ? vPricingAnalysis.salePriceRefUSD.toFixed(2)
                                          : 'Auto'
                                      }
                                      className="w-full px-2 py-1.5 rounded-lg border border-amber-300 bg-amber-50/50 text-xs font-mono font-semibold text-amber-950 tabular-nums"
                                    />
                                  </div>

                                  <div className="col-span-6 sm:col-span-3 flex flex-col justify-center sm:pt-3.5">
                                    {vPricingAnalysis.realProfitMarginPct !== null ? (
                                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono tabular-nums">
                                        <span
                                          className={`px-1.5 py-0.5 rounded font-bold border ${
                                            vPricingAnalysis.status === 'healthy'
                                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                              : vPricingAnalysis.status === 'low'
                                              ? 'bg-amber-50 text-amber-900 border-amber-300'
                                              : 'bg-rose-50 text-rose-700 border-rose-300'
                                          }`}
                                        >
                                          {vPricingAnalysis.realProfitMarginPct.toFixed(1)}%
                                        </span>
                                        <span
                                          className={`font-semibold ${
                                            vPricingAnalysis.realProfitAmountUSD >= 0
                                              ? 'text-emerald-700'
                                              : 'text-rose-600'
                                          }`}
                                        >
                                          {vPricingAnalysis.realProfitAmountUSD >= 0 ? '+' : ''}
                                          {formatUSD(vPricingAnalysis.realProfitAmountUSD)}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="text-[10px] text-slate-400 italic">
                                        Sin costo asignado
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center pt-1 border-t border-slate-200/70">
                                  <div className="sm:col-span-5">
                                    <input
                                      type="text"
                                      value={variant.customLabel || ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setFormData((prev) => ({
                                          ...prev,
                                          variants: prev.variants.map((it, i) =>
                                            i === vIdx ? { ...it, customLabel: val } : it
                                          ),
                                        }));
                                      }}
                                      placeholder="Detalle opcional (ej. Mate, Doble Visor, Perno 15mm)"
                                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-700"
                                    />
                                  </div>

                                  <div className="sm:col-span-7 flex flex-wrap items-center gap-2">
                                    <div className="w-10 h-10 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
                                      {hasOwnPhoto ? (
                                          <img
                                            src={getDisplayImageUrl(variant.imageUrl!)}
                                            alt={`Foto variante ${vIdx + 1}`}
                                            className="w-full h-full object-contain bg-white"
                                            referrerPolicy="no-referrer"
                                          />
                                        ) : (
                                          <ImageIcon className="w-4 h-4 text-slate-300" />
                                        )}
                                      </div>

                                      <div className="flex-1 min-w-[180px] space-y-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <button
                                            type="button"
                                            disabled={isUploadingThisVariant}
                                            onClick={() =>
                                              setPhotoStudioTarget({
                                                kind: 'variant',
                                                variantId: variant.id,
                                                variantIndex: vIdx,
                                                label:
                                                  formatProductVariantLabel(variant, formData.variantSizeLabel) ||
                                                  `Variante #${vIdx + 1}`,
                                              })
                                            }
                                            className="px-2 py-1 rounded-md text-[10px] font-bold border inline-flex items-center gap-1 cursor-pointer transition-colors bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-500 disabled:opacity-50"
                                            title="Tomar foto con cámara y fondo blanco (1000×1000 px)"
                                          >
                                            <Camera className="w-3 h-3" />
                                            <span>Tomar foto</span>
                                          </button>

                                          <label
                                            className={`px-2 py-1 rounded-md text-[10px] font-bold border inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                              hasOwnPhoto
                                                ? 'bg-slate-900 text-white border-slate-900'
                                                : 'bg-white text-amber-800 border-amber-300 hover:bg-amber-50'
                                            }`}
                                            title="Subir foto específica de esta variante"
                                          >
                                            {isUploadingThisVariant ? (
                                              <Loader2 className="w-3 h-3 animate-spin" />
                                            ) : (
                                              <Upload className="w-3 h-3" />
                                            )}
                                            <span>
                                              {isUploadingThisVariant
                                                ? 'Subiendo...'
                                                : hasOwnPhoto
                                                ? 'Cambiar foto'
                                                : 'Subir foto'}
                                            </span>
                                            <input
                                              type="file"
                                              accept="image/*"
                                              disabled={isUploadingThisVariant}
                                              onChange={(e) => {
                                                const files = e.target.files;
                                                void handleUploadVariantPhoto(variant.id, vIdx, files);
                                                e.target.value = '';
                                              }}
                                              className="hidden"
                                            />
                                          </label>

                                        {hasOwnPhoto && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setFormData((prev) => ({
                                                ...prev,
                                                variants: prev.variants.map((it, i) =>
                                                  i === vIdx ? { ...it, imageUrl: undefined } : it
                                                ),
                                              }))
                                            }
                                            className="px-2 py-1 rounded-md text-[10px] font-semibold border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 cursor-pointer"
                                            title="Quitar foto de esta variante"
                                          >
                                            Quitar
                                          </button>
                                        )}

                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (isEditingUrlForThis) {
                                              setVariantUrlModalId(null);
                                              setVariantUrlDraft('');
                                            } else {
                                              setVariantUrlModalId(variant.id);
                                              setVariantUrlDraft(variant.imageUrl || '');
                                            }
                                          }}
                                          className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-[10px] font-semibold text-slate-600 cursor-pointer"
                                          title="Pegar enlace de imagen para esta variante"
                                        >
                                          URL
                                        </button>
                                      </div>

                                      {isEditingUrlForThis && (
                                        <div className="flex items-center gap-1 pt-0.5">
                                          <input
                                            type="url"
                                            value={variantUrlDraft}
                                            onChange={(e) => setVariantUrlDraft(e.target.value)}
                                            placeholder="Pega URL de la foto de esta variante..."
                                            className="flex-1 px-2 py-1 rounded border border-slate-300 bg-white text-[10px]"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const norm = normalizeImageUrl(variantUrlDraft.trim());
                                              setFormData((prev) => ({
                                                ...prev,
                                                variants: prev.variants.map((it, i) =>
                                                  i === vIdx
                                                    ? { ...it, imageUrl: norm || undefined }
                                                    : it
                                                ),
                                              }));
                                              setVariantUrlModalId(null);
                                              setVariantUrlDraft('');
                                            }}
                                            className="px-2 py-1 rounded bg-slate-900 text-white text-[10px] font-bold cursor-pointer"
                                          >
                                            Aplicar
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                            });
                          })()}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setFormData((prev) => ({
                              ...prev,
                              variants: [
                                ...prev.variants,
                                {
                                  id: createVariantId(
                                    undefined,
                                    undefined,
                                    undefined,
                                    String(prev.variants.length + 1)
                                  ),
                                  size: '',
                                  color: '',
                                  sku: '',
                                  barcode: '',
                                  customLabel: '',
                                  stock: prev.tracksInventory ? variantMatrixDefaultStock : 0,
                                },
                              ],
                            }));
                          }}
                          className="w-full py-2 rounded-xl border border-dashed border-amber-400 bg-amber-50/50 hover:bg-amber-100/70 text-amber-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Agregar otra variante / medida</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Precios al Mayor Individuales de este Repuesto (Opcional) */}
              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-emerald-950 text-xs flex items-center gap-1.5">
                      <Percent className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>Precios al Mayor de este Repuesto (Opcional)</span>
                    </p>
                    <p className="text-[11px] text-emerald-800 mt-0.5">
                      Define descuentos por cantidad exclusivos para este repuesto en la tienda online.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          wholesaleTiers: SUGGESTED_WHOLESALE_TIERS.map((t, idx) => ({
                            id: `wt-${Date.now()}-${idx}`,
                            minQty: t.minQty,
                            discountPct: t.discountPct,
                          })),
                        }))
                      }
                      className="px-2 py-1 rounded-md bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-[10px] font-bold cursor-pointer"
                    >
                      3+:5% · 6+:10% · 12+:15%
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => {
                          const last = prev.wholesaleTiers[prev.wholesaleTiers.length - 1];
                          const nextQty = last ? last.minQty + 3 : 3;
                          const nextPct = last ? Math.min(80, last.discountPct + 5) : 5;
                          return {
                            ...prev,
                            wholesaleTiers: [
                              ...prev.wholesaleTiers,
                              {
                                id: `wt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                minQty: nextQty,
                                discountPct: nextPct,
                              },
                            ],
                          };
                        })
                      }
                      className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Escala</span>
                    </button>
                  </div>
                </div>

                {formData.wholesaleTiers.length === 0 ? (
                  <p className="text-[11px] text-slate-500 bg-white border border-dashed border-emerald-200 rounded-lg px-3 py-2">
                    Sin descuento al mayor asignado (solo precio al detal). Haz clic en <strong>+ Escala</strong> para configurar cantidades y porcentajes.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {formData.wholesaleTiers.map((tier, idx) => {
                      const baseSale = Math.max(0, Number(formData.salePrice) || 0);
                      const discUnitUSD = round2(baseSale * (1 - Math.min(90, Math.max(0, tier.discountPct)) / 100));
                      return (
                        <div
                          key={tier.id || idx}
                          className="grid grid-cols-12 gap-2 items-center bg-white border border-emerald-200/80 rounded-lg p-2"
                        >
                          <div className="col-span-4">
                            <label className="block text-[9px] font-bold uppercase text-slate-500 mb-0.5">
                              Desde (uds)
                            </label>
                            <input
                              type="number"
                              min={2}
                              step={1}
                              value={tier.minQty}
                              onChange={(e) => {
                                const val = Math.max(2, parseInt(e.target.value, 10) || 2);
                                setFormData((prev) => ({
                                  ...prev,
                                  wholesaleTiers: prev.wholesaleTiers.map((t, i) =>
                                    i === idx ? { ...t, minQty: val } : t
                                  ),
                                }));
                              }}
                              className="w-full px-2 py-1 rounded border border-slate-200 text-xs font-mono font-bold text-slate-900 focus:outline-hidden focus:border-emerald-500"
                            />
                          </div>
                          <div className="col-span-3">
                            <label className="block text-[9px] font-bold uppercase text-slate-500 mb-0.5">
                              Desc. %
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={90}
                              step={0.5}
                              value={tier.discountPct}
                              onChange={(e) => {
                                const val = Math.min(90, Math.max(0, parseFloat(e.target.value) || 0));
                                setFormData((prev) => ({
                                  ...prev,
                                  wholesaleTiers: prev.wholesaleTiers.map((t, i) =>
                                    i === idx ? { ...t, discountPct: val } : t
                                  ),
                                }));
                              }}
                              className="w-full px-2 py-1 rounded border border-slate-200 text-xs font-mono font-bold text-emerald-700 focus:outline-hidden focus:border-emerald-500"
                            />
                          </div>
                          <div className="col-span-4 text-right">
                            <span className="block text-[9px] font-bold uppercase text-slate-400">
                              Precio c/u
                            </span>
                            <span className="text-xs font-mono font-extrabold text-slate-900 tabular-nums">
                              {formatUSD(discUnitUSD)}
                            </span>
                            <span className="block text-[10px] font-mono text-emerald-700 tabular-nums leading-tight">
                              {formatBs(discUnitUSD * rate)}
                            </span>
                          </div>
                          <div className="col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                setFormData((prev) => ({
                                  ...prev,
                                  wholesaleTiers: prev.wholesaleTiers.filter((_, i) => i !== idx),
                                }))
                              }
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                              title="Eliminar escala"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
                  </div>

                  {/* Right Column: Galería de Fotos del Repuesto (desactivada cuando hay variantes) */}
                  <div className="xl:col-span-5 xl:sticky xl:top-0">
              {formData.hasVariants ? (() => {
                const activePrimaryInfo = getPrimaryVariantForImage({
                  hasVariants: true,
                  variants: formData.variants,
                  tracksInventory: formData.tracksInventory,
                });
                const variantsWithPhotosCount = formData.variants.filter((v) =>
                  Boolean((v.imageUrl || '').trim())
                ).length;
                const activeLabel = activePrimaryInfo
                  ? formatProductVariantLabel(activePrimaryInfo.variant, formData.variantSizeLabel) ||
                    `Variante #${activePrimaryInfo.index + 1}`
                  : '';
                return (
                  <div className="space-y-3 p-4 rounded-xl border-2 border-amber-200 bg-amber-50/50">
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                        <Lock className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-slate-900 text-xs">
                          Foto general desactivada
                        </h4>
                        <p className="text-[11px] text-amber-950/85 mt-0.5 leading-snug">
                          Con variantes activas, cada variante usa su propia foto. La primera variante de arriba hacia abajo se muestra como principal; si se agota, pasa automáticamente a la siguiente variante con foto.
                        </p>
                      </div>
                    </div>

                    <GoogleDriveConnectCard compact />

                    {activePrimaryInfo?.variant.imageUrl ? (
                      <div className="rounded-xl bg-white border border-amber-300 overflow-hidden shadow-2xs">
                        <div className="relative aspect-4/3 bg-slate-100 overflow-hidden">
                          <img
                            src={getDisplayImageUrl(activePrimaryInfo.variant.imageUrl)}
                            alt={activeLabel}
                            className="w-full h-full object-contain p-2"
                            referrerPolicy="no-referrer"
                            onError={(e) =>
                              handleProductImageError(e, {
                                imageUrl: activePrimaryInfo.variant.imageUrl,
                                name: formData.name,
                                category: formData.category,
                              })
                            }
                          />
                        </div>
                        <div className="px-3 py-2 bg-white border-t border-amber-200 flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-slate-900 truncate">
                            Portada actual: #{activePrimaryInfo.index + 1} · {activeLabel}
                          </span>
                          <span className="text-[10px] font-semibold text-amber-900 shrink-0">
                            {activePrimaryInfo.isFallbackOutOfStock
                              ? 'Todas agotadas'
                              : activePrimaryInfo.index === 0
                              ? 'Principal'
                              : 'Relevo por stock'}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-white border border-dashed border-amber-300 p-5 text-center text-slate-500 space-y-1.5">
                        <ImageIcon className="w-7 h-7 mx-auto text-amber-400" />
                        <p className="text-xs font-semibold text-slate-700">
                          Aún no hay fotos cargadas en las variantes
                        </p>
                        <p className="text-[11px] leading-snug">
                          Sube la foto dentro de cada variante usando el botón <strong>Subir foto</strong> en la sección de variantes.
                        </p>
                      </div>
                    )}

                    {formData.variants.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-500 tracking-wide">
                          <span>Orden de prioridad de fotos</span>
                          <span className="font-mono tabular-nums">
                            {variantsWithPhotosCount}/{formData.variants.length} con foto
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {formData.variants.map((v, idx) => {
                            const hasPhoto = Boolean((v.imageUrl || '').trim());
                            const isOut = formData.tracksInventory && (Number(v.stock) || 0) <= 0;
                            const isActive = activePrimaryInfo?.index === idx && hasPhoto;
                            const vLabel = formatProductVariantLabel(v, formData.variantSizeLabel) || `Variante #${idx + 1}`;
                            return (
                              <div
                                key={v.id || idx}
                                className={`rounded-lg border bg-white p-1.5 flex items-center gap-1.5 ${
                                  isActive
                                    ? 'border-amber-400 ring-1 ring-amber-200'
                                    : 'border-slate-200'
                                } ${isOut ? 'opacity-65' : ''}`}
                              >
                                <div className="w-9 h-9 rounded bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                                  {hasPhoto ? (
                                    <img
                                      src={getDisplayImageUrl(v.imageUrl!)}
                                      alt={vLabel}
                                      className="w-full h-full object-cover"
                                      referrerPolicy="no-referrer"
                                    />
                                  ) : (
                                    <ImageIcon className="w-3.5 h-3.5 text-slate-300" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1 leading-tight">
                                  <span className="block text-[10px] font-bold text-slate-800 truncate">
                                    #{idx + 1} {vLabel}
                                  </span>
                                  <span className={`block text-[9px] font-semibold ${
                                    isActive
                                      ? 'text-amber-800'
                                      : isOut
                                      ? 'text-rose-600'
                                      : hasPhoto
                                      ? 'text-emerald-700'
                                      : 'text-slate-400'
                                  }`}>
                                    {isActive
                                      ? 'En portada'
                                      : isOut
                                      ? 'Agotada'
                                      : hasPhoto
                                      ? 'Respaldo'
                                      : 'Sin foto'}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {uploadError && (
                      <p className="text-[11px] text-rose-600 font-semibold">{uploadError}</p>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        variantsSectionRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        })
                      }
                      className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition-colors"
                    >
                      Ir a gestionar fotos en variantes
                    </button>
                  </div>
                );
              })() : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingPhoto(true);
                }}
                onDragLeave={() => setIsDraggingPhoto(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingPhoto(false);
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    void processSelectedModalFiles(e.dataTransfer.files);
                  }
                }}
                onPaste={(e) => {
                  const items = e.clipboardData?.items;
                  if (!items) return;
                  const pastedFiles: File[] = [];
                  for (let i = 0; i < items.length; i++) {
                    if (items[i].type.startsWith('image/')) {
                      const pastedFile = items[i].getAsFile();
                      if (pastedFile) pastedFiles.push(pastedFile);
                    }
                  }
                  if (pastedFiles.length > 0) {
                    e.preventDefault();
                    void processSelectedModalFiles(pastedFiles);
                  }
                }}
                className={`space-y-3 p-4 rounded-xl border-2 transition-colors ${
                  isDraggingPhoto
                    ? 'bg-amber-50 border-amber-400 border-dashed'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                {(() => {
                  const modalPhotos =
                    Array.isArray(formData.imageUrls) && formData.imageUrls.length > 0
                      ? formData.imageUrls
                      : formData.imageUrl
                      ? [formData.imageUrl]
                      : [];
                  const cloudCount = modalPhotos.filter((url) => isFirebaseStorageImageUrl(url)).length;
                  const hasLegacyBase64 = modalPhotos.some((url) => isEmbeddedImageUrl(url));
                  const canAddMore = modalPhotos.length < MAX_PRODUCT_IMAGES;

                  return (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="block font-semibold text-slate-800">
                          Galería de Fotos del Repuesto (Hasta {MAX_PRODUCT_IMAGES} fotos)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[10px] bg-slate-900 text-amber-300 px-2 py-0.5 rounded-full font-bold tabular-nums">
                            {modalPhotos.length} / {MAX_PRODUCT_IMAGES} fotos
                          </span>
                          {cloudCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-semibold">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              Google Drive / Nube ({cloudCount})
                            </span>
                          )}
                          {hasLegacyBase64 && (
                            <span className="inline-flex items-center gap-1 text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-semibold">
                              Sube foto nueva (reemplaza base64)
                            </span>
                          )}
                        </div>
                      </div>

                      <GoogleDriveConnectCard compact />

                      {/* Multi-Photo Grid */}
                      {modalPhotos.length > 0 ? (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {modalPhotos.map((photoUrl, idx) => (
                            <div
                              key={`${idx}-${photoUrl.slice(0, 40)}`}
                              className={`relative rounded-xl bg-white border overflow-hidden shadow-2xs flex flex-col ${
                                idx === 0
                                  ? 'border-amber-400 ring-2 ring-amber-200'
                                  : 'border-slate-200'
                              }`}
                            >
                              <div className="relative aspect-square bg-white overflow-hidden">
                                <img
                                  src={getDisplayImageUrl(photoUrl)}
                                  alt={`Foto ${idx + 1} del repuesto`}
                                  className="w-full h-full object-contain bg-white"
                                  referrerPolicy="no-referrer"
                                  onLoad={() => setImagePreviewError(false)}
                                  onError={(e) => {
                                    handleProductImageError(e, { imageUrl: photoUrl });
                                    setImagePreviewError(true);
                                  }}
                                />
                                {idx === 0 && (
                                  <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-extrabold shadow-xs">
                                    <Star className="w-2.5 h-2.5 fill-slate-950" />
                                    Principal
                                  </span>
                                )}
                                <span className="absolute bottom-1 right-1 bg-slate-950/75 text-white text-[9px] font-mono font-bold px-1.5 py-0.5 rounded">
                                  #{idx + 1}
                                </span>
                              </div>

                              <div className="p-1.5 bg-white border-t border-slate-100 flex items-center justify-between gap-1">
                                <div className="flex items-center gap-0.5">
                                  {idx > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => handleSetPrimaryPhoto(idx)}
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[10px] font-bold cursor-pointer"
                                      title="Usar como foto principal de portada"
                                    >
                                      <Star className="w-2.5 h-2.5 text-amber-600" />
                                      <span>Portada</span>
                                    </button>
                                  )}
                                  {idx > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => handleMovePhoto(idx, -1)}
                                      className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                      title="Mover a la izquierda"
                                    >
                                      <ChevronLeft className="w-3 h-3" />
                                    </button>
                                  )}
                                  {idx < modalPhotos.length - 1 && (
                                    <button
                                      type="button"
                                      onClick={() => handleMovePhoto(idx, 1)}
                                      className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                                      title="Mover a la derecha"
                                    >
                                      <ChevronRight className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemovePhoto(idx)}
                                  className="p-1 rounded text-rose-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                  title="Quitar esta foto"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ))}

                          {canAddMore && (
                            <label className="aspect-square rounded-xl border-2 border-dashed border-slate-300 hover:border-amber-400 bg-white/80 hover:bg-amber-50/50 transition-colors cursor-pointer flex flex-col items-center justify-center p-3 text-center text-slate-500 hover:text-amber-800">
                              {isCompressingUpload ? (
                                <Loader2 className="w-5 h-5 animate-spin text-amber-500 mb-1" />
                              ) : (
                                <Plus className="w-5 h-5 mb-1" />
                              )}
                              <span className="text-[11px] font-bold">
                                {isCompressingUpload ? 'Subiendo a Google Drive...' : 'Agregar más fotos'}
                              </span>
                              <span className="text-[10px] opacity-75">
                                Quedan {MAX_PRODUCT_IMAGES - modalPhotos.length}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                onChange={handleLocalImageUpload}
                                disabled={isCompressingUpload}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
                          <div className="w-24 h-24 rounded-xl bg-white border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center shadow-2xs">
                            <div className="text-center p-2 text-slate-400">
                              <ImageIcon className="w-6 h-6 mx-auto mb-1 opacity-60" />
                              <span className="text-[10px] block">Sin fotos</span>
                            </div>
                          </div>
                          <div className="flex-1 text-xs text-slate-500">
                            Sube hasta <strong>{MAX_PRODUCT_IMAGES} fotos</strong> del repuesto directamente a tu <strong>Google Drive</strong> (distintos ángulos, empaque, medidas o detalle).
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setPhotoStudioTarget({ kind: 'gallery' })}
                          disabled={isCompressingUpload || !canAddMore}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 font-extrabold text-xs rounded-lg transition-colors shadow-xs ${
                            canAddMore && !isCompressingUpload
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                              : 'bg-slate-300 text-slate-500 cursor-not-allowed'
                          }`}
                          title="Abrir cámara o subir imagen para procesarla a 1000×1000 px con fondo blanco puro"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Tomar Foto</span>
                        </button>

                        <label
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 font-bold text-xs rounded-lg transition-colors shadow-xs ${
                            canAddMore && !isCompressingUpload
                              ? 'bg-slate-900 hover:bg-slate-800 text-white cursor-pointer'
                              : 'bg-slate-300 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {isCompressingUpload ? (
                            <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                          ) : (
                            <Upload className="w-4 h-4 text-amber-400" />
                          )}
                          <span>
                            {isCompressingUpload
                              ? 'Subiendo a Google Drive...'
                              : modalPhotos.length > 0
                              ? 'Subir más fotos'
                              : 'Subir fotos (varias a la vez)'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={handleLocalImageUpload}
                            disabled={isCompressingUpload || !canAddMore}
                            className="hidden"
                          />
                        </label>

                        {modalPhotos.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              syncFormPhotos([]);
                              setImagePreviewError(false);
                              setUploadError(null);
                            }}
                            className="px-2.5 py-2 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors cursor-pointer"
                          >
                            Quitar todas
                          </button>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-500 leading-snug">
                        Puedes seleccionar <strong>varias fotos a la vez</strong>, arrastrarlas y soltarlas aquí o pegarlas con{' '}
                        <kbd className="px-1 py-0.5 bg-white border border-slate-300 rounded text-[10px]">Ctrl+V</kbd>. La foto #1 será la portada en el catálogo.
                      </p>

                      {uploadError && (
                        <p className="text-[11px] text-rose-600 font-semibold">{uploadError}</p>
                      )}
                      {imagePreviewError && (
                        <p className="text-[11px] text-rose-600 font-semibold flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Una imagen no cargó; sube una foto directa con el botón de arriba.</span>
                        </p>
                      )}

                      {/* Optional External URL toggle */}
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setShowUrlInputInModal((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          <Link2 className="w-3 h-3" />
                          <span>
                            {showUrlInputInModal
                              ? 'Ocultar campo de enlace web'
                              : 'Opcional: agregar foto mediante enlace web (URL)'}
                          </span>
                        </button>

                        {showUrlInputInModal && (
                          <div className="mt-2 flex items-center gap-1.5">
                            <input
                              type="text"
                              value={newPhotoUrlInput}
                              onChange={(e) => setNewPhotoUrlInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddExternalPhotoUrl();
                                }
                              }}
                              placeholder="Pega aquí una URL directa (https://...)"
                              className="flex-1 p-2 rounded-lg border border-slate-300 bg-white font-mono text-[11px] focus:border-amber-500 focus:outline-hidden"
                            />
                            <button
                              type="button"
                              onClick={handleAddExternalPhotoUrl}
                              disabled={!newPhotoUrlInput.trim() || !canAddMore}
                              className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold text-[11px] cursor-pointer shrink-0"
                            >
                              + Agregar
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Quick Presets */}
                      <div className="pt-2 border-t border-slate-200">
                        <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block mb-1.5">
                          ¿Quieres usar una imagen oficial del catálogo?
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const nextPhotos = Array.from(
                                new Set([PRESET_PRODUCT_IMAGES.maletaParaMoto, ...modalPhotos])
                              ).slice(0, MAX_PRODUCT_IMAGES);
                              setFormData((prev) => ({
                                ...prev,
                                imageUrl: nextPhotos[0],
                                imageUrls: nextPhotos,
                                name: prev.name || 'Maleta para Moto Trasera Baúl 45L con Cerradura',
                                category: 'Accesorios',
                                brand: prev.brand || 'GIVI Style Pro',
                                compatibility: prev.compatibility || 'Universal con parrilla trasera',
                              }));
                              setImagePreviewError(false);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-md transition-colors cursor-pointer shadow-2xs"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>📦 Usar foto de Maleta para Moto</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextPhotos = Array.from(
                                new Set([PRESET_PRODUCT_IMAGES.helmet, ...modalPhotos])
                              ).slice(0, MAX_PRODUCT_IMAGES);
                              setFormData((prev) => ({
                                ...prev,
                                imageUrl: nextPhotos[0],
                                imageUrls: nextPhotos,
                                category: 'Accesorios',
                              }));
                              setImagePreviewError(false);
                            }}
                            className="px-2 py-1 text-[10px] font-medium bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-md transition-colors cursor-pointer"
                          >
                            Casco
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextPhotos = Array.from(
                                new Set([PRESET_PRODUCT_IMAGES.brakeKit, ...modalPhotos])
                              ).slice(0, MAX_PRODUCT_IMAGES);
                              setFormData((prev) => ({
                                ...prev,
                                imageUrl: nextPhotos[0],
                                imageUrls: nextPhotos,
                                category: 'Frenos',
                              }));
                              setImagePreviewError(false);
                            }}
                            className="px-2 py-1 text-[10px] font-medium bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-md transition-colors cursor-pointer"
                          >
                            Kit de Frenos
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextPhotos = Array.from(
                                new Set([PRESET_PRODUCT_IMAGES.exhaust, ...modalPhotos])
                              ).slice(0, MAX_PRODUCT_IMAGES);
                              setFormData((prev) => ({
                                ...prev,
                                imageUrl: nextPhotos[0],
                                imageUrls: nextPhotos,
                                category: 'Motor',
                              }));
                              setImagePreviewError(false);
                            }}
                            className="px-2 py-1 text-[10px] font-medium bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-md transition-colors cursor-pointer"
                          >
                            Escape
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextPhotos = Array.from(
                                new Set([PRESET_PRODUCT_IMAGES.upholsterySeat, ...modalPhotos])
                              ).slice(0, MAX_PRODUCT_IMAGES);
                              setFormData((prev) => ({
                                ...prev,
                                imageUrl: nextPhotos[0],
                                imageUrls: nextPhotos,
                                category: 'Tapicería',
                              }));
                              setImagePreviewError(false);
                            }}
                            className="px-2 py-1 text-[10px] font-medium bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-md transition-colors cursor-pointer"
                          >
                            Asiento
                          </button>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
              )}
                  </div>
                </div>
              </div>

              {/* Pinned Bottom Action Bar (siempre visible sin necesidad de bajar) */}
              <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
                  {(() => {
                    const summaryUnit = getProductUnitInfo(
                      formData.unitOfMeasure === 'CUSTOM'
                        ? formData.customUnitOfMeasure || 'UNIDAD'
                        : formData.unitOfMeasure
                    );
                    return (
                      <>
                        <span className="font-semibold text-slate-900">
                          Venta BCV:{' '}
                          {formData.hasVariants && formVariantSummary
                            ? formVariantSummary.minSale > 0
                              ? formVariantSummary.hasSaleRange
                                ? `Desde ${formatUSD(formVariantSummary.minSale)} – ${formatUSD(formVariantSummary.maxSale)}`
                                : formatUSD(formVariantSummary.minSale)
                              : 'Por variante'
                            : formatUSD(formPricing.analysis.salePriceUsdBcv)}{' '}
                          {summaryUnit.priceSuffix}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="font-mono text-emerald-700 font-semibold">
                          {formData.hasVariants && formVariantSummary
                            ? formVariantSummary.minSale > 0
                              ? formVariantSummary.hasSaleRange
                                ? `${formatBs(formVariantSummary.minSaleBs)} – ${formatBs(formVariantSummary.maxSaleBs)}`
                                : formatBs(formVariantSummary.minSaleBs)
                              : '—'
                            : formatBs(formPricing.saleBsBcv)}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        {isPurchaseOrder ? (
                          <span className="font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded font-mono">
                            Total compra: {formatUSD(formPurchaseSummary.totalUSD)} ({formPurchaseSummary.quantity} {summaryUnit.pluralShort})
                            {isFreightAppliedToItem && formPurchaseSummary.totalUSD > 0 && (
                              <span className="text-amber-700 font-normal">
                                {' '}· Inv. c/flete: {formatUSD(round2(formPurchaseSummary.totalUSD * activeFreightMultiplier))}
                              </span>
                            )}
                          </span>
                        ) : formData.tracksInventory ? (
                          <span>
                            Stock:{' '}
                            <strong>
                              {formData.hasVariants
                                ? computeTotalVariantStock(formData.variants)
                                : formData.stock}{' '}
                              {summaryUnit.pluralShort}
                            </strong>
                          </span>
                        ) : (
                          <span className="text-indigo-800 font-semibold">
                            Sin inventario · Fabricación: {formData.productionTimeLabel || DEFAULT_PRODUCTION_TIME_LABEL}
                          </span>
                        )}
                      </>
                    );
                  })()}
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span>
                    {formData.hasVariants ? (
                      <>
                        Fotos en variantes:{' '}
                        <strong>
                          {formData.variants.filter((v) => Boolean((v.imageUrl || '').trim())).length}
                        </strong>
                        /{formData.variants.length}
                      </>
                    ) : (
                      <>
                        Fotos:{' '}
                        <strong>
                          {Array.isArray(formData.imageUrls) && formData.imageUrls.length > 0
                            ? formData.imageUrls.length
                            : formData.imageUrl
                            ? 1
                            : 0}
                        </strong>
                        /{MAX_PRODUCT_IMAGES}
                      </>
                    )}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                  {hasAnySkuConflict && (
                    <span
                      role="alert"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-300 px-2.5 py-1.5 rounded-lg"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-600" />
                      <span>Código SKU duplicado — corrígelo para guardar</span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="px-4 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  {canUseProductDraft && (
                    <button
                      type="button"
                      onClick={handleManualSaveDraft}
                      className="px-3.5 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      title="Guarda el avance localmente sin publicar el repuesto en inventario ni en la tienda"
                    >
                      <Save className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>Guardar borrador</span>
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={hasAnySkuConflict}
                    title={
                      hasAnySkuConflict
                        ? 'No puedes guardar mientras exista un código SKU repetido.'
                        : undefined
                    }
                    className={`px-5 py-2.5 font-bold rounded-lg shadow-xs transition-colors ${
                      hasAnySkuConflict
                        ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                        : 'bg-slate-900 hover:bg-slate-800 text-white cursor-pointer'
                    }`}
                  >
                    {isPurchaseOrder
                      ? isEditing
                        ? 'Guardar Ficha en Orden'
                        : 'Agregar a la Orden'
                      : isEditing
                      ? 'Guardar Cambios'
                      : 'Registrar en Inventario'}
                  </button>
                </div>
              </div>
            </form>
          </div>

          <ThermalLabelModal
            isOpen={isLabelModalOpen}
            onClose={() => setIsLabelModalOpen(false)}
            productId={fullInitialProduct?.id || undefined}
            sku={formData.sku}
            description={formData.name || formData.description || 'Repuesto'}
            barcode={formData.barcode}
            costUSD={formPricing.costUSD}
            salePriceRefUSD={formPricing.analysis.salePriceRefUSD}
            warehouseLocation={formData.warehouseLocation}
            supplierId={(formData.supplierId || '').trim() || undefined}
            supplierCode={(formData.supplierCode || '').trim().toUpperCase() || undefined}
            defaultInvoiceDateYmd={
              (formData.invoiceDate || '').trim() ||
              findLatestProductInvoiceDate(
                {
                  id: fullInitialProduct?.id || '',
                  sku: formData.sku,
                  variants: formData.hasVariants ? formData.variants : undefined,
                },
                purchaseOrders
              )
            }
            variants={
              formData.hasVariants
                ? mapProductVariantsForLabel(
                    formData.variants,
                    formPricing.costUSD,
                    formPricing.analysis.salePriceRefUSD,
                    (v) => {
                      const vCost =
                        typeof v.costPrice === 'number' && v.costPrice > 0
                          ? v.costPrice
                          : formPricing.costUSD;
                      const vSaleBcv =
                        typeof v.salePrice === 'number' && v.salePrice > 0
                          ? v.salePrice
                          : Math.max(0, Number(formData.salePrice) || 0);
                      const vRef =
                        typeof v.salePriceRefUSD === 'number' && v.salePriceRefUSD > 0
                          ? v.salePriceRefUSD
                          : formPricing.analysis.salePriceRefUSD;
                      return calculateProductPricing(
                        {
                          costPrice: vCost,
                          costCurrencyOrigin: 'DIVISAS',
                          costPriceBs: round2(vCost * usdtRate),
                          referenceCostUSD: vCost,
                          salePrice: vSaleBcv,
                          salePriceRefUSD: vRef,
                          salePriceBsBcv: round2(vSaleBcv * rate),
                        },
                        rate,
                        usdtRate
                      ).salePriceRefUSD;
                    },
                    formData.variantSizeLabel
                  )
                : []
            }
            onAssignSupplier={(assignment) => {
              setFormData((prev) => {
                if (assignment.variantId && Array.isArray(prev.variants)) {
                  return {
                    ...prev,
                    variants: prev.variants.map((v) =>
                      v.id === assignment.variantId
                        ? {
                            ...v,
                            supplierId: assignment.supplierId,
                            supplierCode: assignment.supplierCode,
                          }
                        : v
                    ),
                  };
                }
                return {
                  ...prev,
                  supplierId: assignment.supplierId,
                  supplierCode: assignment.supplierCode,
                };
              });
            }}
            zIndexClass="z-[80]"
            onToast={(msg) => showToast(`✓ ${msg}`)}
          />

          <ProductPhotoStudioModal
            isOpen={photoStudioTarget !== null}
            onClose={() => setPhotoStudioTarget(null)}
            onConfirm={handleConfirmStudioPhoto}
            filenamePrefix={
              photoStudioTarget?.kind === 'variant'
                ? (formData.variants[photoStudioTarget.variantIndex]?.sku || '').trim() ||
                  formData.sku.trim() ||
                  formData.name.trim() ||
                  'variante'
                : formData.sku.trim() || formData.name.trim() || 'repuesto'
            }
            targetLabel={
              photoStudioTarget?.kind === 'variant'
                ? `Variante: ${photoStudioTarget.label}`
                : 'Galería principal del repuesto'
            }
            zIndexClass="z-[90]"
          />

          {showCloseConfirmModal && (
            <div className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div
                role="dialog"
                aria-modal="true"
                className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden"
              >
                <div className="px-5 py-4 bg-slate-900 text-white flex items-center gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                  <h4 className="font-bold text-sm">Tienes cambios sin guardar</h4>
                </div>
                <div className="p-5 space-y-3 text-xs text-slate-700 leading-relaxed">
                  <p>
                    Este repuesto aún no se ha registrado en el inventario activo. Tu avance se guardó automáticamente como <strong>borrador local</strong> para que no lo pierdas.
                  </p>
                  <div className="flex flex-col gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowCloseConfirmModal(false)}
                      className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                    >
                      Seguir editando
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        flushProductDraftSync(true, true);
                        showToast('✓ Borrador conservado localmente.');
                        finalizeCloseModal();
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 font-bold cursor-pointer"
                    >
                      Guardar borrador y cerrar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleClearProductDraft();
                        finalizeCloseModal();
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
  );
};
