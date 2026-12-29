import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Product,
  ProductCategory,
  getProductCategories,
  doesProductMatchCategory,
  normalizeProductCategories,
  ProductVariant,
  WholesaleDiscountTier,
  productTracksInventory,
  DEFAULT_PRODUCTION_TIME_LABEL,
  DEFAULT_PRODUCTION_TIME_NOTE,
  PRODUCT_UNIT_OF_MEASURE_OPTIONS,
  getProductUnitInfo,
  isPresetUnitOfMeasure,
  ProductWeightUnit,
  formatProductWeight,
} from '../../types';
import { formatUSD, formatBs } from '../../utils/whatsapp';
import {
  calculateProductPricing,
  suggestPriceFromTargetProfit,
  ProfitCalcMode,
  round2,
  round4,
} from '../../utils/pricing';
import {
  Boxes,
  Plus,
  Search,
  AlertTriangle,
  CheckCircle2,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  X,
  Image as ImageIcon,
  Sparkles,
  FileSpreadsheet,
  Download,
  UploadCloud,
  Barcode,
  MapPin,
  Camera,
  Upload,
  Loader2,
  Link2,
  Lock,
  Calculator,
  TrendingUp,
  Bike,
  Check,
  Star,
  ChevronLeft,
  ChevronRight,
  Clock,
  Percent,
  Ruler,
  Scale,
  Layers,
  Palette,
  Copy,
  Tag,
  Printer,
} from 'lucide-react';
import {
  normalizeImageUrl,
  getDisplayImageUrl,
  isGoogleDriveUrl,
  isEmbeddedImageUrl,
  isFirebaseStorageImageUrl,
  isUploadedImageUrl,
  PRESET_PRODUCT_IMAGES,
  getFallbackProductImage,
  handleProductImageError,
  MAX_PRODUCT_IMAGES,
  getProductImages,
  hasAnyEmbeddedImage,
} from '../../utils/imageUrl';
import {
  uploadImageToGoogleDrive,
  isBase64ImageUrl,
} from '../../services/storageService';
import { GoogleDriveConnectCard } from './GoogleDriveConnectCard';
import { doesProductMatchModelCategory } from '../../utils/modelCategories';
import { downloadInventoryTemplate, exportInventoryToExcel, ParsedProductRow } from '../../utils/excelInventory';
import { ImportExcelModal } from './ImportExcelModal';
import { ProductFormModal, CategoryMutationEvent } from './ProductFormModal';
import {
  mapProductVariantsForLabel,
  ThermalLabelModal,
} from './ThermalLabelModal';
import { findLatestProductInvoiceDate, formatShortDateDDMMYY } from '../../utils/thermalLabel';
import {
  normalizeWholesaleTiers,
  productHasWholesaleTiers,
  SUGGESTED_WHOLESALE_TIERS,
} from '../../utils/wholesalePricing';
import { buildProductShareUrl, copyTextToClipboard } from '../../utils/productLinks';
import {
  VARIANT_SIZE_PRESETS,
  VARIANT_COLOR_PRESETS,
  guessColorHex,
  createVariantId,
  normalizeProductVariants,
  productHasVariants,
  computeTotalVariantStock,
  getProductVariantDimensions,
  doesProductVariantMatchQuery,
  getProductDisplaySkuSummary,
  getVariantEffectiveUnitPrice,
  getVariantPricingAnalysis,
  getProductVariantPriceRange,
} from '../../utils/productVariants';
import {
  getScopedDraftKey,
  readInventoryDraftSummary,
  removeDraftKey,
  formatDraftSavedAt,
  ProductDraftSummary,
} from '../../utils/productDrafts';

export const InventoryView: React.FC = () => {
  const {
    products,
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
    settings,
    exchangeGap,
    setCurrentView,
    publicStoreUrl,
    purchaseOrders,
    currentUser,
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedModelCategory, setSelectedModelCategory] = useState<string>('all');
  const [filterStockStatus, setFilterStockStatus] = useState<'all' | 'low' | 'out' | 'made_to_order'>('all');
  const [filterPhotoStatus, setFilterPhotoStatus] = useState<'all' | 'missing' | 'uploaded'>('all');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [autoRestoreDraftOnOpen, setAutoRestoreDraftOnOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [labelProduct, setLabelProduct] = useState<Product | null>(null);

  const inventoryDraftKey = useMemo(
    () => getScopedDraftKey('draft_inventory_new_v1', currentUser?.id),
    [currentUser?.id]
  );
  const [draftSummary, setDraftSummary] = useState<ProductDraftSummary | null>(() =>
    readInventoryDraftSummary(getScopedDraftKey('draft_inventory_new_v1', currentUser?.id))
  );
  const refreshDraftSummary = () => {
    setDraftSummary(readInventoryDraftSummary(inventoryDraftKey));
  };
  useEffect(() => {
    setDraftSummary(readInventoryDraftSummary(inventoryDraftKey));
  }, [inventoryDraftKey, isAddModalOpen]);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [isBatchDeleteModalOpen, setIsBatchDeleteModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedLinkProductId, setCopiedLinkProductId] = useState<string | null>(null);
  const [categoryMutationEvent, setCategoryMutationEvent] = useState<CategoryMutationEvent | null>(null);

  const [isManageCategoriesModalOpen, setIsManageCategoriesModalOpen] = useState(false);
  const [newCategoryManagerInput, setNewCategoryManagerInput] = useState('');
  const [editingCategoryName, setEditingCategoryName] = useState<string | null>(null);
  const [editingCategoryDraft, setEditingCategoryDraft] = useState('');
  const [batchCategoryTarget, setBatchCategoryTarget] = useState<string>('');

  const [isManageModelsModalOpen, setIsManageModelsModalOpen] = useState(false);
  const [newModelCategoryInput, setNewModelCategoryInput] = useState('');
  const [editingModelName, setEditingModelName] = useState<string | null>(null);
  const [editingModelDraft, setEditingModelDraft] = useState('');
  const [batchModelTarget, setBatchModelTarget] = useState<string>('');

  const rate = settings.bcvRate;
  const usdtRate = exchangeGap.usdtRate;

  const handleBulkImportConfirmed = (parsedRows: ParsedProductRow[]) => {
    const result = bulkImportProducts(parsedRows);
    showToast(`✓ Carga completada: ${result.added} repuestos nuevos creados, ${result.updated} actualizados.`);
  };

  const handleCopyProductLink = async (product: Product) => {
    const url = buildProductShareUrl(product, publicStoreUrl);
    await copyTextToClipboard(url);
    setCopiedLinkProductId(product.id);
    showToast(`✓ Link copiado para "${product.name}"`);
    setTimeout(() => {
      setCopiedLinkProductId((prev) => (prev === product.id ? null : prev));
    }, 2200);
  };

  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const filteredProducts = useMemo(() => {
    const filtered = products.filter((p) => {
      if (selectedCategory !== 'all' && !doesProductMatchCategory(p, selectedCategory)) return false;
      if (
        selectedModelCategory !== 'all' &&
        !doesProductMatchModelCategory(p, selectedModelCategory)
      ) {
        return false;
      }
      const tracksInv = productTracksInventory(p);
      if (filterStockStatus === 'low' && (!tracksInv || p.stock > p.minStock)) return false;
      if (filterStockStatus === 'out' && (!tracksInv || p.stock > 0)) return false;
      if (filterStockStatus === 'made_to_order' && tracksInv) return false;
      if (filterPhotoStatus === 'uploaded' && !hasAnyEmbeddedImage(p)) return false;
      if (filterPhotoStatus === 'missing' && hasAnyEmbeddedImage(p)) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const catMatch = getProductCategories(p).some((c) => c.toLowerCase().includes(q));
        const modelMatch = Array.isArray(p.modelCategories)
          ? p.modelCategories.some((m) => m.toLowerCase().includes(q))
          : false;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.description && p.description.toLowerCase().includes(q)) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q)) ||
          (p.warehouseLocation && p.warehouseLocation.toLowerCase().includes(q)) ||
          p.brand.toLowerCase().includes(q) ||
          p.compatibility.toLowerCase().includes(q) ||
          catMatch ||
          modelMatch ||
          doesProductVariantMatchQuery(p, q)
        );
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      const cmp = a.name
        .trim()
        .localeCompare(b.name.trim(), 'es', { sensitivity: 'base', numeric: true });
      if (cmp !== 0) {
        return sortOrder === 'asc' ? cmp : -cmp;
      }
      return a.sku.trim().localeCompare(b.sku.trim(), 'es', { sensitivity: 'base', numeric: true });
    });
  }, [
    products,
    selectedCategory,
    selectedModelCategory,
    filterStockStatus,
    filterPhotoStatus,
    searchTerm,
    sortOrder,
  ]);

  // Paginación del inventario (25, 50, 75 o 100 artículos por página)
  const PAGE_SIZE_OPTIONS = [25, 50, 75, 100] as const;
  const [pageSize, setPageSize] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('servimotos_inventory_page_size'));
      return PAGE_SIZE_OPTIONS.includes(saved as (typeof PAGE_SIZE_OPTIONS)[number]) ? saved : 25;
    } catch {
      return 25;
    }
  });
  const [currentPage, setCurrentPage] = useState<number>(1);
  const inventoryListTopRef = useRef<HTMLDivElement | null>(null);

  const handleChangePageSize = (nextSize: number) => {
    setPageSize(nextSize);
    setCurrentPage(1);
    try {
      localStorage.setItem('servimotos_inventory_page_size', String(nextSize));
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchTerm,
    selectedCategory,
    selectedModelCategory,
    filterStockStatus,
    filterPhotoStatus,
    sortOrder,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedProducts = useMemo(() => {
    const startIdx = (safeCurrentPage - 1) * pageSize;
    return filteredProducts.slice(startIdx, startIdx + pageSize);
  }, [filteredProducts, safeCurrentPage, pageSize]);

  const pageRangeStart =
    filteredProducts.length === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
  const pageRangeEnd = Math.min(safeCurrentPage * pageSize, filteredProducts.length);

  const visiblePageNumbers = useMemo<(number | 'ellipsis')[]>(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | 'ellipsis')[] = [1];
    const start = Math.max(2, safeCurrentPage - 1);
    const end = Math.min(totalPages - 1, safeCurrentPage + 1);
    if (start > 2) pages.push('ellipsis');
    for (let i = start; i <= end; i++) pages.push(i);
    if (end < totalPages - 1) pages.push('ellipsis');
    pages.push(totalPages);
    return pages;
  }, [totalPages, safeCurrentPage]);

  const handleGoToPage = (page: number, shouldScrollTop = true) => {
    const clamped = Math.max(1, Math.min(page, totalPages));
    setCurrentPage(clamped);
    if (shouldScrollTop && inventoryListTopRef.current) {
      inventoryListTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const [quickUploadingId, setQuickUploadingId] = useState<string | null>(null);

  const pendingOwnPhotoCount = useMemo(
    () => products.filter((p) => !hasAnyEmbeddedImage(p)).length,
    [products]
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleConfirmSingleDelete = () => {
    if (!productToDelete) return;
    const deletedName = productToDelete.name;
    const deletedId = productToDelete.id;
    deleteProduct(deletedId);
    setSelectedProductIds((prev) => prev.filter((id) => id !== deletedId));
    setProductToDelete(null);
    showToast(`✓ Repuesto "${deletedName}" eliminado correctamente.`);
  };

  const handleConfirmBatchDelete = () => {
    if (selectedProductIds.length === 0) return;
    const count = selectedProductIds.length;
    deleteProducts(selectedProductIds);
    setSelectedProductIds([]);
    setIsBatchDeleteModalOpen(false);
    showToast(`✓ ${count} repuestos eliminados del inventario.`);
  };

  const allPageSelected =
    paginatedProducts.length > 0 &&
    paginatedProducts.every((p) => selectedProductIds.includes(p.id));

  const allFilteredSelected =
    filteredProducts.length > 0 &&
    filteredProducts.every((p) => selectedProductIds.includes(p.id));

  const handleToggleSelectAllPage = () => {
    if (allPageSelected) {
      const pageIdSet = new Set(paginatedProducts.map((p) => p.id));
      setSelectedProductIds((prev) => prev.filter((id) => !pageIdSet.has(id)));
    } else {
      const newIds = new Set([...selectedProductIds, ...paginatedProducts.map((p) => p.id)]);
      setSelectedProductIds(Array.from(newIds));
    }
  };

  const handleSelectAllFiltered = () => {
    setSelectedProductIds(filteredProducts.map((p) => p.id));
  };

  const handleToggleSelectOne = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleStartEdit = (product: Product) => {
    setEditingProduct(product);
  };

  const handleSaveProductFromModal = (payloadToSave: Omit<Product, 'id'>) => {
    if (editingProduct) {
      updateProduct(editingProduct.id, payloadToSave);
      showToast(`✓ Repuesto "${payloadToSave.name}" actualizado.`);
      setEditingProduct(null);
    } else {
      addProduct(payloadToSave);
      showToast(`✓ Nuevo repuesto "${payloadToSave.name}" registrado.`);
      setIsAddModalOpen(false);
    }
  };

  const handleQuickRowImageUpload = async (
    product: Product,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (productHasVariants(product)) {
      showToast('Este repuesto usa variantes: edítalo para gestionar la foto de cada variante.');
      return;
    }
    if (files.length === 0) return;
    const validFiles = files.filter((f) => f.type.startsWith('image/'));
    if (validFiles.length === 0) {
      showToast('⚠️ Selecciona archivos de imagen válidos (JPG, PNG o WebP).');
      return;
    }

    const existingPhotos = getProductImages(product, false);
    const keepExisting = existingPhotos.filter(
      (u) => isFirebaseStorageImageUrl(u) && !isBase64ImageUrl(u)
    );
    const remainingSlots = MAX_PRODUCT_IMAGES - keepExisting.length;
    if (remainingSlots <= 0) {
      showToast(`⚠️ "${product.name}" ya tiene el máximo de ${MAX_PRODUCT_IMAGES} fotos. Edítalo para reemplazar o quitar alguna.`);
      return;
    }

    setQuickUploadingId(product.id);
    try {
      const uploaded: string[] = [];
      const prefix = product.sku || product.id || product.name;
      for (const file of validFiles.slice(0, remainingSlots)) {
        const storageUrl = await uploadImageToGoogleDrive(file, 'products', prefix, 1080, 0.82);
        uploaded.push(storageUrl);
      }
      const nextImages = [...keepExisting, ...uploaded].slice(0, MAX_PRODUCT_IMAGES);
      updateProduct(product.id, {
        imageUrl: nextImages[0],
        imageUrls: nextImages,
      });
      showToast(
        uploaded.length === 1
          ? `✓ Foto subida correctamente para "${product.name}" (${nextImages.length} foto${nextImages.length > 1 ? 's' : ''}).`
          : `✓ ${uploaded.length} fotos subidas correctamente para "${product.name}" (${nextImages.length} en total).`
      );
    } catch (err: any) {
      showToast(`⚠️ ${err?.message || 'No se pudo subir la imagen.'}`);
    } finally {
      setQuickUploadingId((prev) => (prev === product.id ? null : prev));
    }
  };

  const handleAddCategoryFromManager = () => {
    const trimmed = newCategoryManagerInput.trim();
    if (!trimmed) return;
    const res = addCategory(trimmed);
    setNewCategoryManagerInput('');
    showToast(
      res.added
        ? `✓ Categoría "${res.category}" agregada al inventario.`
        : `La categoría "${res.category}" ya existe.`
    );
  };

  const handleSaveRenameCategory = (oldName: string) => {
    const trimmed = editingCategoryDraft.trim();
    if (!trimmed) return;
    const res = renameCategory(oldName, trimmed);
    if (res.updated) {
      if (selectedCategory.trim().toLowerCase() === oldName.trim().toLowerCase()) {
        setSelectedCategory(res.category);
      }
      setCategoryMutationEvent((prev) => ({
        type: 'rename',
        oldName,
        newName: res.category,
        seq: (prev?.seq || 0) + 1,
      }));
      showToast(`✓ Categoría renombrada a "${res.category}".`);
    }
    setEditingCategoryName(null);
    setEditingCategoryDraft('');
  };

  const handleDeleteCategoryFromManager = (catName: string) => {
    if (categories.length <= 1) {
      showToast('Debe quedar al menos una categoría activa en el inventario.');
      return;
    }
    deleteCategory(catName);
    const targetLower = catName.trim().toLowerCase();
    if (selectedCategory.trim().toLowerCase() === targetLower) {
      setSelectedCategory('all');
    }
    const remainingFallback =
      categories.find((c) => c.trim().toLowerCase() !== targetLower) || 'General';
    setCategoryMutationEvent((prev) => ({
      type: 'delete',
      name: catName,
      fallback: remainingFallback,
      seq: (prev?.seq || 0) + 1,
    }));
    showToast(`Categoría "${catName}" eliminada.`);
  };

  const handleBatchAssignCategory = () => {
    if (!batchCategoryTarget || selectedProductIds.length === 0) return;
    assignCategoryToProducts(selectedProductIds, batchCategoryTarget, 'add');
    showToast(
      `✓ Categoría "${batchCategoryTarget}" asignada a ${selectedProductIds.length} repuesto(s).`
    );
    setBatchCategoryTarget('');
  };

  const handleAddModelFromManager = () => {
    const trimmed = newModelCategoryInput.trim();
    if (!trimmed) return;
    const res = addModelCategory(trimmed);
    setNewModelCategoryInput('');
    showToast(
      res.added
        ? `✓ Modelo "${res.modelCategory}" agregado al filtro de la tienda online.`
        : `El modelo "${res.modelCategory}" ya existe.`
    );
  };

  const handleSaveRenameModel = (oldName: string) => {
    const trimmed = editingModelDraft.trim();
    if (!trimmed) return;
    const res = renameModelCategory(oldName, trimmed);
    if (res.updated) {
      if (selectedModelCategory === oldName) {
        setSelectedModelCategory(res.modelCategory);
      }
      showToast(`✓ Modelo renombrado a "${res.modelCategory}".`);
    }
    setEditingModelName(null);
    setEditingModelDraft('');
  };

  const handleDeleteModelFromManager = (modelName: string) => {
    deleteModelCategory(modelName);
    if (selectedModelCategory === modelName) {
      setSelectedModelCategory('all');
    }
    showToast(`Modelo "${modelName}" eliminado del filtro.`);
  };

  const handleBatchAssignModel = () => {
    if (!batchModelTarget || selectedProductIds.length === 0) return;
    assignModelCategoryToProducts(selectedProductIds, batchModelTarget, 'add');
    showToast(
      `✓ Modelo "${batchModelTarget}" asignado a ${selectedProductIds.length} repuesto(s).`
    );
    setBatchModelTarget('');
  };

  const inventoryMetrics = useMemo(() => {
    let totalSaleBcvUSD = 0;
    let totalRefCostUSD = 0;
    let totalSaleRefUSD = 0;
    let lowOrNegMarginCount = 0;

    products.forEach((p) => {
      if (productHasVariants(p)) {
        let hasLowOrNeg = false;
        p.variants!.forEach((v) => {
          const vPricing = getVariantPricingAnalysis(p, v, rate, usdtRate);
          if (productTracksInventory(p)) {
            const qty = Math.max(0, Number(v.stock) || 0);
            totalSaleBcvUSD += vPricing.salePriceUsdBcv * qty;
            totalRefCostUSD += vPricing.referenceCostUSD * qty;
            totalSaleRefUSD += vPricing.salePriceRefUSD * qty;
          }
          if (vPricing.status === 'negative' || vPricing.status === 'low') {
            hasLowOrNeg = true;
          }
        });
        if (hasLowOrNeg) {
          lowOrNegMarginCount += 1;
        }
        return;
      }

      const pricing = calculateProductPricing(p, rate, usdtRate);
      if (productTracksInventory(p)) {
        totalSaleBcvUSD += p.salePrice * p.stock;
        totalRefCostUSD += pricing.referenceCostUSD * p.stock;
        totalSaleRefUSD += pricing.salePriceRefUSD * p.stock;
      }
      if (pricing.status === 'negative' || pricing.status === 'low') {
        lowOrNegMarginCount += 1;
      }
    });

    return {
      totalSaleBcvUSD,
      totalRefCostUSD,
      totalSaleRefUSD,
      lowOrNegMarginCount,
    };
  }, [products, rate, usdtRate]);

  const outOfStockCount = products.filter((p) => productTracksInventory(p) && p.stock === 0).length;
  const madeToOrderCount = products.filter((p) => !productTracksInventory(p)).length;

  return (
    <div className="space-y-6">
      {/* Header & Inventory Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold text-amber-600 uppercase tracking-wider">
            Control de Almacén y Sincronización
          </span>
          <h1 className="text-2xl font-bold font-display text-slate-900 mt-0.5">
            Inventario de Repuestos ($ USD y Bs BCV)
          </h1>
          <p className="text-xs text-slate-500">
            Valores en dólares calculados a tasa oficial BCV (Bs. {rate.toFixed(2)}). Los ítems con stock &gt; 0 y los artículos bajo pedido (sin inventario) se muestran en la tienda online; los agotados con inventario se ocultan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {/* Exportar Plantilla Excel */}
          <button
            type="button"
            onClick={downloadInventoryTemplate}
            className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl border border-slate-200 shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Descargar plantilla de Excel preformateada para ingresar inventario"
          >
            <Download className="w-3.5 h-3.5 text-amber-600" />
            <span>Plantilla Excel</span>
          </button>

          {/* Exportar Inventario Actual */}
          <button
            type="button"
            onClick={() => exportInventoryToExcel(products, rate)}
            className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl border border-slate-200 shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Exportar inventario actual a hoja de cálculo Excel (.xlsx)"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Exportar Excel</span>
          </button>

          {/* Carga Masiva desde Excel */}
          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Cargar repuestos masivamente con un archivo Excel (.xlsx o .csv)"
          >
            <UploadCloud className="w-3.5 h-3.5 text-emerald-200" />
            <span>Importar Excel</span>
          </button>

          {/* Gestionar Categorías de Inventario */}
          <button
            type="button"
            onClick={() => {
              setEditingCategoryName(null);
              setEditingCategoryDraft('');
              setNewCategoryManagerInput('');
              setIsManageCategoriesModalOpen(true);
            }}
            className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold text-xs rounded-xl border border-indigo-300 shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Crear, editar o eliminar categorías del inventario (existentes o nuevas)"
          >
            <Tag className="w-3.5 h-3.5 text-indigo-600" />
            <span>Categorías ({categories.length})</span>
          </button>

          {/* Gestionar Modelos de Motos Especializados */}
          <button
            type="button"
            onClick={() => {
              setEditingModelName(null);
              setNewModelCategoryInput('');
              setIsManageModelsModalOpen(true);
            }}
            className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs rounded-xl border border-amber-300 shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Gestionar los modelos de motos especializados para el filtro de la tienda online"
          >
            <Bike className="w-3.5 h-3.5 text-amber-600" />
            <span>Modelos de Motos ({modelCategories.length})</span>
          </button>

          {/* Configurar Precios al Mayor por Repuesto (Tienda Online) */}
          <button
            type="button"
            onClick={() => setCurrentView('admin_mayorista')}
            className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-bold text-xs rounded-xl border border-emerald-300 shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Configurar descuentos por volumen (venta al mayor) por repuesto específico"
          >
            <Percent className="w-3.5 h-3.5 text-emerald-700" />
            <span>
              Precios al Mayor ({products.filter((p) => productHasWholesaleTiers(p)).length})
            </span>
          </button>

          {/* Nuevo Repuesto Individual */}
          <button
            onClick={() => {
              setEditingProduct(null);
              setAutoRestoreDraftOnOpen(false);
              setIsAddModalOpen(true);
            }}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            <span>Nuevo Repuesto ($)</span>
          </button>
        </div>
      </div>

      {/* Recovery banner for unfinished new-product draft */}
      {!isAddModalOpen && !editingProduct && draftSummary && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border border-amber-300 bg-amber-50/90 text-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
        >
          <div className="space-y-0.5 text-xs">
            <div className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Tienes un borrador de repuesto sin terminar
                {draftSummary.name ? `: "${draftSummary.name}"` : ''}
                {draftSummary.sku ? ` (SKU: ${draftSummary.sku})` : ''}
                {draftSummary.variantCount > 0 ? ` · ${draftSummary.variantCount} variante(s)` : ''}
              </span>
            </div>
            <p className="text-[11px] text-amber-900">
              Guardado localmente{draftSummary.savedAt ? ` el ${formatDraftSavedAt(draftSummary.savedAt)}` : ''}. No está en el inventario ni visible en la tienda.
              {draftSummary.strippedImagesCount > 0
                ? ` Nota: ${draftSummary.strippedImagesCount} foto(s) local(es) deben volver a adjuntarse.`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setAutoRestoreDraftOnOpen(true);
                setIsAddModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              Restaurar borrador
            </button>
            <button
              type="button"
              onClick={() => {
                removeDraftKey(inventoryDraftKey);
                setDraftSummary(null);
                showToast('✓ Borrador descartado.');
              }}
              className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      {/* KPI Stats & Brecha Cambiaria BCV vs Binance (Admin Only) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 text-white p-4 rounded-xl border border-amber-500/40 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold text-amber-300 tracking-wider">
              Brecha BCV vs Binance
            </span>
            <TrendingUp className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl font-black font-mono text-amber-400">
              {exchangeGap.gapPct >= 0 ? '+' : ''}
              {exchangeGap.gapPct.toFixed(2)}%
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              (×{exchangeGap.gapFactor.toFixed(3)})
            </span>
          </div>
          <p className="text-[11px] font-mono text-slate-300 mt-1">
            BCV {formatBs(rate)} · Binance {formatBs(usdtRate)}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
            Catálogo Activo en Tienda
          </span>
          <p className="text-xl font-bold font-mono text-emerald-600 mt-1">
            {products.length - outOfStockCount}{' '}
            <span className="text-xs font-normal text-slate-500">visibles</span>
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {outOfStockCount} agotado(s) ocultos
            {madeToOrderCount > 0 ? ` · ${madeToOrderCount} bajo pedido` : ' automáticamente'}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-emerald-700 tracking-wider">
            Valorización Venta (BCV · Tienda)
          </span>
          <p className="text-xl font-black font-mono text-emerald-800 mt-1">
            {formatUSD(inventoryMetrics.totalSaleBcvUSD)}{' '}
            <span className="text-[11px] font-bold text-emerald-600">BCV</span>
          </p>
          <p className="text-[11px] font-mono text-slate-500 mt-0.5">
            {formatBs(inventoryMetrics.totalSaleBcvUSD * rate)} ·{' '}
            <span className="text-amber-700 font-semibold">
              Ref. Admin: {formatUSD(inventoryMetrics.totalSaleRefUSD)}
            </span>
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
            Costo Total (Divisas) &amp; Margen
          </span>
          <p className="text-xl font-bold font-mono text-slate-900 mt-1">
            {formatUSD(inventoryMetrics.totalRefCostUSD)}
          </p>
          <p className="text-[11px] mt-0.5 font-medium">
            {inventoryMetrics.lowOrNegMarginCount > 0 ? (
              <span className="text-amber-700 font-semibold">
                {inventoryMetrics.lowOrNegMarginCount} ítem(s) con margen bajo/negativo
              </span>
            ) : (
              <span className="text-emerald-700 font-semibold">
                Todos los ítems en rango saludable
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Direct Photo Upload Quick Tip */}
      {pendingOwnPhotoCount > 0 && (
        <div className="bg-slate-900 text-white rounded-xl p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3 border border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="text-xs">
              <p className="font-bold text-white">
                Sube las fotos directo a cada repuesto (sin depender de Google Drive)
              </p>
              <p className="text-[11px] text-slate-300">
                Haz clic en la miniatura o en el botón <strong className="text-amber-400">Subir foto</strong> de cualquier repuesto en la tabla. Se optimizan y guardan al instante para todos tus clientes.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setFilterPhotoStatus((prev) => (prev === 'missing' ? 'all' : 'missing'))
            }
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
              filterPhotoStatus === 'missing'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-white/10 hover:bg-white/20 text-amber-300 border border-white/15'
            }`}
          >
            {filterPhotoStatus === 'missing'
              ? `Mostrando pendientes (${pendingOwnPhotoCount}) • Ver todos`
              : `Filtrar pendientes de foto (${pendingOwnPhotoCount})`}
          </button>
        </div>
      )}

      {/* Filters & Search Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por SKU, código de barra, nombre, marca, moto o ubicación en almacén..."
              className="w-full pl-10 pr-4 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-amber-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="text-xs p-2 rounded-lg border border-slate-200 bg-slate-50 font-medium"
            >
              <option value="all">Todas las categorías</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={selectedModelCategory}
              onChange={(e) => setSelectedModelCategory(e.target.value)}
              className={`text-xs p-2 rounded-lg border font-medium ${
                selectedModelCategory !== 'all'
                  ? 'border-amber-400 bg-amber-50 text-amber-950 font-bold'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <option value="all">Todos los modelos de moto</option>
              {modelCategories.map((mc) => (
                <option key={mc} value={mc}>
                  🏍️ {mc}
                </option>
              ))}
            </select>

            <select
              value={filterStockStatus}
              onChange={(e) => setFilterStockStatus(e.target.value as any)}
              className="text-xs p-2 rounded-lg border border-slate-200 bg-slate-50 font-medium"
            >
              <option value="all">Todo el stock</option>
              <option value="low">Stock bajo / crítico</option>
              <option value="out">Agotados (Stock 0)</option>
              <option value="made_to_order">Bajo pedido / Sin inventario ({madeToOrderCount})</option>
            </select>

            <select
              value={filterPhotoStatus}
              onChange={(e) => setFilterPhotoStatus(e.target.value as any)}
              className="text-xs p-2 rounded-lg border border-slate-200 bg-slate-50 font-medium"
            >
              <option value="all">Todas las fotos</option>
              <option value="missing">Sin foto subida ({pendingOwnPhotoCount})</option>
              <option value="uploaded">Con foto directa ({products.length - pendingOwnPhotoCount})</option>
            </select>
          </div>
        </div>
      </div>

      {/* Batch Selection Action Bar */}
      {selectedProductIds.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 font-bold text-xs flex items-center justify-center">
              {selectedProductIds.length}
            </span>
            <span className="text-xs font-bold text-slate-900">
              {selectedProductIds.length === 1
                ? '1 repuesto seleccionado'
                : `${selectedProductIds.length} repuestos seleccionados`}
            </span>
            {allPageSelected && !allFilteredSelected && filteredProducts.length > paginatedProducts.length && (
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className="text-xs font-bold text-amber-800 hover:text-amber-950 underline cursor-pointer"
              >
                Seleccionar todos los {filteredProducts.length} filtrados
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Asignación masiva a Categoría */}
            <div className="flex items-center gap-1.5 bg-white border border-indigo-300 rounded-lg p-1">
              <Tag className="w-3.5 h-3.5 text-indigo-600 ml-1 shrink-0" />
              <select
                value={batchCategoryTarget}
                onChange={(e) => setBatchCategoryTarget(e.target.value)}
                className="text-xs bg-transparent font-medium text-slate-800 focus:outline-hidden pr-1"
              >
                <option value="">Agregar categoría...</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleBatchAssignCategory}
                disabled={!batchCategoryTarget}
                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-bold text-[11px] rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                Agregar
              </button>
            </div>

            {/* Asignación masiva a Modelo de Moto */}
            <div className="flex items-center gap-1.5 bg-white border border-amber-300 rounded-lg p-1">
              <Bike className="w-3.5 h-3.5 text-amber-600 ml-1 shrink-0" />
              <select
                value={batchModelTarget}
                onChange={(e) => setBatchModelTarget(e.target.value)}
                className="text-xs bg-transparent font-medium text-slate-800 focus:outline-hidden pr-1"
              >
                <option value="">Asignar modelo de moto...</option>
                {modelCategories.map((mc) => (
                  <option key={mc} value={mc}>
                    {mc}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleBatchAssignModel}
                disabled={!batchModelTarget}
                className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-[11px] rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                Asignar
              </button>
            </div>

            <button
              onClick={() => setSelectedProductIds([])}
              className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer font-medium"
            >
              Deseleccionar
            </button>
            <button
              onClick={() => setIsBatchDeleteModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Eliminar seleccionados ({selectedProductIds.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* Paginated Full-Visibility Inventory List (Zero Horizontal Scroll) */}
      <div
        ref={inventoryListTopRef}
        className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden"
      >
        {/* Top List Toolbar: Select Page, Sort, Range Counter & Page Size (25 / 50 / 75 / 100) */}
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={allPageSelected}
                onChange={handleToggleSelectAllPage}
                className="rounded border-slate-300 text-amber-500 focus:ring-amber-500 cursor-pointer w-4 h-4"
                title={allPageSelected ? 'Deseleccionar esta página' : 'Seleccionar todos los artículos de esta página'}
              />
              <span>Página ({paginatedProducts.length})</span>
            </label>

            <span className="text-slate-300" aria-hidden="true">|</span>

            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
              className="inline-flex items-center gap-1.5 text-slate-700 hover:text-slate-950 transition-colors cursor-pointer font-semibold"
              title="Cambiar orden alfabético (A-Z / Z-A)"
            >
              <span>Orden:</span>
              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[11px]">
                {sortOrder === 'asc' ? 'A-Z' : 'Z-A'}
              </span>
            </button>

            <span className="text-slate-300 hidden sm:inline" aria-hidden="true">|</span>

            <span className="text-slate-600 tabular-nums">
              Mostrando{' '}
              <strong className="text-slate-900">
                {pageRangeStart}–{pageRangeEnd}
              </strong>{' '}
              de <strong className="text-slate-900">{filteredProducts.length}</strong> artículos
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Selector de artículos por página: 25, 50, 75, 100 */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                Por página:
              </span>
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => handleChangePageSize(size)}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold transition-colors cursor-pointer tabular-nums ${
                      pageSize === size
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                    title={`Mostrar ${size} artículos por página`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>

            {/* Navegación rápida superior de páginas */}
            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleGoToPage(safeCurrentPage - 1, false)}
                  disabled={safeCurrentPage <= 1}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Página anterior"
                  title="Página anterior"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 text-xs font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                  Pág. {safeCurrentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => handleGoToPage(safeCurrentPage + 1, false)}
                  disabled={safeCurrentPage >= totalPages}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Página siguiente"
                  title="Página siguiente"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Column Header Guide (Desktop, zero horizontal overflow) */}
        <div className="hidden lg:grid lg:grid-cols-12 gap-3 px-4 py-2 bg-slate-50/70 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          <div className="lg:col-span-5">Artículo, Descripción, Categoría, Peso, Ubicación y Modelos</div>
          <div className="lg:col-span-4 grid grid-cols-3 gap-2 text-right">
            <span>Costo Divisas</span>
            <span className="text-emerald-800">Venta BCV (Tienda)</span>
            <span>Utilidad Admin</span>
          </div>
          <div className="lg:col-span-3 text-right">Stock · Tienda · Acciones</div>
        </div>

        {/* Product Rows — Every single field visible without any horizontal scrollbar */}
        {paginatedProducts.length === 0 ? (
          <div className="py-12 px-4 text-center text-slate-400 text-xs">
            No se encontraron repuestos con los filtros seleccionados.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {paginatedProducts.map((product) => {
              const tracksInv = productTracksInventory(product);
              const unitInfo = getProductUnitInfo(product);
              const isOutOfStock = tracksInv && product.stock === 0;
              const isLowStock = tracksInv && product.stock > 0 && product.stock <= product.minStock;
              const pricing = calculateProductPricing(product, rate, usdtRate);
              const isSelected = selectedProductIds.includes(product.id);
              const embeddedCount = getProductImages(product, false).length;

              return (
                <div
                  key={product.id}
                  className={`px-3 sm:px-4 py-3.5 transition-colors hover:bg-slate-50/80 ${
                    isSelected ? 'bg-amber-50/50' : 'bg-white'
                  }`}
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                    {/* ZONE 1 (5 cols): Checkbox + Photo + Name + FULL Description + Metadata + Location + Models */}
                    <div className="lg:col-span-5 flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelectOne(product.id)}
                        className="mt-1 rounded border-slate-300 text-amber-500 focus:ring-amber-500 cursor-pointer w-4 h-4 shrink-0"
                        aria-label={`Seleccionar ${product.name}`}
                      />

                      {/* Photo thumbnail + quick multi-photo upload (disabled when variants are active) */}
                      {(() => {
                        const activeThumbUrl = getProductImages(product, false)[0] || product.imageUrl;
                        const usesVars = productHasVariants(product);
                        if (usesVars) {
                          return (
                            <button
                              type="button"
                              onClick={() => handleStartEdit(product)}
                              className="relative w-12 h-12 rounded-lg bg-slate-100 shrink-0 border border-slate-200 overflow-hidden cursor-pointer flex items-center justify-center mt-0.5"
                              title="Las fotos se gestionan dentro de cada variante"
                            >
                              {activeThumbUrl ? (
                                <img
                                  src={
                                    getDisplayImageUrl(activeThumbUrl) ||
                                    getFallbackProductImage(product.name, product.category)
                                  }
                                  alt={product.name}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                  onError={(e) => handleProductImageError(e, { ...product, imageUrl: activeThumbUrl })}
                                />
                              ) : (
                                <Boxes className="w-4 h-4 text-slate-400" />
                              )}
                              {embeddedCount > 1 && (
                                <span className="absolute bottom-0.5 right-0.5 bg-slate-950/85 text-amber-300 text-[9px] font-bold px-1 rounded leading-tight tabular-nums">
                                  {embeddedCount}
                                </span>
                              )}
                            </button>
                          );
                        }
                        return (
                          <label
                            className="relative group w-12 h-12 rounded-lg bg-slate-100 shrink-0 border border-slate-200 overflow-hidden cursor-pointer flex items-center justify-center mt-0.5"
                            title="Haz clic para subir o agregar fotos de este repuesto (puedes seleccionar varias)"
                          >
                            {quickUploadingId === product.id ? (
                              <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
                            ) : (
                              <>
                                {activeThumbUrl ? (
                                  <img
                                    src={
                                      getDisplayImageUrl(activeThumbUrl) ||
                                      getFallbackProductImage(product.name, product.category)
                                    }
                                    alt={product.name}
                                    className="w-full h-full object-cover"
                                    referrerPolicy="no-referrer"
                                    onError={(e) => handleProductImageError(e, { ...product, imageUrl: activeThumbUrl })}
                                  />
                                ) : (
                                  <Boxes className="w-4 h-4 text-slate-400" />
                                )}
                                {embeddedCount > 1 && (
                                  <span className="absolute bottom-0.5 right-0.5 bg-slate-950/85 text-amber-300 text-[9px] font-bold px-1 rounded leading-tight tabular-nums">
                                    {embeddedCount}
                                  </span>
                                )}
                                <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                  <Camera className="w-4 h-4 text-white" />
                                </div>
                              </>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              onChange={(e) => handleQuickRowImageUpload(product, e)}
                              disabled={quickUploadingId === product.id}
                              className="hidden"
                            />
                          </label>
                        );
                      })()}

                      {/* Complete Text Info: Name, Full Description, SKU, Category, Brand, Location, Compatibility, Models */}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(product)}
                            className="text-left font-bold text-slate-900 hover:text-amber-700 text-[13px] leading-snug whitespace-normal break-words cursor-pointer transition-colors"
                            title="Haz clic para editar este repuesto"
                          >
                            {product.name}
                          </button>
                        </div>

                        {product.description && (
                          <p className="text-xs text-slate-600 whitespace-normal break-words leading-snug">
                            {product.description}
                          </p>
                        )}

                        {/* Clean unboxed metadata row: SKU · Categoría · Marca · Código de barra · Ubicación */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                          <span className="font-mono font-semibold text-slate-700">
                            SKU: {getProductDisplaySkuSummary(product)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="font-semibold text-slate-700">
                            {getProductCategories(product).join(' · ')}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="font-semibold text-slate-700 inline-flex items-center gap-0.5">
                            <Ruler className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{unitInfo.label}</span>
                          </span>
                          {product.brand && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span>{product.brand}</span>
                            </>
                          )}
                          {!productHasVariants(product) && product.barcode && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="font-mono text-indigo-700 inline-flex items-center gap-0.5">
                                <Barcode className="w-3 h-3 text-indigo-500 shrink-0" />
                                {product.barcode}
                              </span>
                            </>
                          )}
                          {product.warehouseLocation && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="inline-flex items-center gap-0.5 font-mono font-semibold text-amber-800">
                                <MapPin className="w-3 h-3 text-amber-600 shrink-0" />
                                {product.warehouseLocation}
                              </span>
                            </>
                          )}
                          {formatProductWeight(product) && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span
                                className="inline-flex items-center gap-0.5 font-mono font-semibold text-sky-800"
                                title="Peso del artículo (visible en tienda online)"
                              >
                                <Scale className="w-3 h-3 text-sky-600 shrink-0" />
                                <span>{formatProductWeight(product)}</span>
                              </span>
                            </>
                          )}
                        </div>

                        {product.compatibility && (
                          <p className="text-[11px] text-slate-500 whitespace-normal break-words leading-snug">
                            <span className="font-semibold text-slate-600">Compatibilidad:</span>{' '}
                            {product.compatibility}
                          </p>
                        )}

                        {productHasVariants(product) && (() => {
                          const vDims = getProductVariantDimensions(product);
                          const previewVariants = product.variants!.slice(0, 6);
                          const hiddenVariantsCount = Math.max(0, product.variants!.length - previewVariants.length);
                          return (
                            <div className="space-y-1">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(product)}
                                className="text-left text-[11px] text-slate-600 hover:text-amber-800 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-snug cursor-pointer"
                                title="Editar variantes (medidas, tallas, colores, SKU, código de barra y fotos)"
                              >
                                <Layers className="w-3 h-3 text-amber-600 shrink-0" />
                                <span className="font-semibold text-slate-800">
                                  {vDims.totalCount} {vDims.totalCount === 1 ? 'variante' : 'variantes'}:
                                </span>
                                {vDims.summaryText && <span>{vDims.summaryText}</span>}
                                {vDims.colors.length > 0 && (
                                  <span className="inline-flex items-center gap-1">
                                    {vDims.colors.slice(0, 6).map((c) => (
                                      <span
                                        key={c.name}
                                        className="w-2.5 h-2.5 rounded-full border border-slate-300 inline-block"
                                        style={{ backgroundColor: c.hex || '#64748B' }}
                                        title={c.name}
                                      />
                                    ))}
                                  </span>
                                )}
                              </button>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-slate-500">
                                {previewVariants.map((v) => {
                                  const vLabel = [v.size, v.color, v.customLabel].filter(Boolean).join(' ') || 'Variante';
                                  const vUnitPrice = getVariantEffectiveUnitPrice(product, v);
                                  return (
                                    <span key={v.id} className="inline-flex items-center gap-1 font-mono tabular-nums">
                                      {v.colorHex && (
                                        <span
                                          className="w-2 h-2 rounded-full border border-slate-300 shrink-0"
                                          style={{ backgroundColor: v.colorHex }}
                                        />
                                      )}
                                      <span className="font-sans font-semibold text-slate-700">{vLabel}</span>
                                      {v.sku && <span className="text-slate-500">({v.sku})</span>}
                                      {v.barcode && (
                                        <span
                                          className="text-indigo-700 inline-flex items-center gap-0.5"
                                          title="Código de barra de esta variante"
                                        >
                                          <Barcode className="w-2.5 h-2.5 text-indigo-500 shrink-0" />
                                          {v.barcode}
                                        </span>
                                      )}
                                      {vUnitPrice > 0 && (
                                        <span className="text-emerald-700 font-semibold">· {formatUSD(vUnitPrice)}</span>
                                      )}
                                      {tracksInv && (
                                        <span className={Number(v.stock) > 0 ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-semibold'}>
                                          · {v.stock}
                                        </span>
                                      )}
                                      {v.invoiceDate && (
                                        <span
                                          className="text-indigo-600 font-medium"
                                          title="Fecha propia de esta variante"
                                        >
                                          · {formatShortDateDDMMYY(v.invoiceDate)}
                                        </span>
                                      )}
                                    </span>
                                  );
                                })}
                                {hiddenVariantsCount > 0 && (
                                  <span className="text-slate-400 font-semibold">+{hiddenVariantsCount} más</span>
                                )}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Photo Quick Upload + Specialized Bike Models */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {productHasVariants(product) ? (
                            <button
                              type="button"
                              onClick={() => handleStartEdit(product)}
                              className="text-[10px] px-2 py-0.5 rounded inline-flex items-center gap-1 font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors"
                              title="Las fotos se gestionan desde cada variante (la primera disponible se muestra como portada)"
                            >
                              <Camera className="w-2.5 h-2.5 shrink-0" />
                              <span>Fotos por variante</span>
                            </button>
                          ) : (
                            <label
                              className={`text-[10px] px-2 py-0.5 rounded inline-flex items-center gap-1 font-semibold cursor-pointer transition-colors ${
                                hasAnyEmbeddedImage(product)
                                  ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
                                  : 'text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300'
                              }`}
                              title="Subir una o varias imágenes directamente desde tu dispositivo"
                            >
                              <Camera className="w-2.5 h-2.5 shrink-0" />
                              <span>
                                {quickUploadingId === product.id
                                  ? 'Subiendo...'
                                  : hasAnyEmbeddedImage(product)
                                  ? embeddedCount > 1
                                    ? `${embeddedCount} fotos · + Agregar`
                                    : '1 foto · + Agregar'
                                  : isGoogleDriveUrl(product.imageUrl)
                                  ? 'Subir fotos (reemplazar Drive)'
                                  : 'Subir fotos'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                onChange={(e) => handleQuickRowImageUpload(product, e)}
                                disabled={quickUploadingId === product.id}
                                className="hidden"
                              />
                            </label>
                          )}

                          {Array.isArray(product.modelCategories) &&
                            product.modelCategories.map((mc) => (
                              <span
                                key={mc}
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-900 leading-none"
                              >
                                <Bike className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                                <span>{mc}</span>
                              </span>
                            ))}
                        </div>
                      </div>
                    </div>

                    {/* ZONE 2 (4 cols): Costo Divisas + Precio Venta BCV (Tienda) + % Utilidad Admin */}
                    {(() => {
                      const hasVars = productHasVariants(product);
                      const vRange = hasVars ? getProductVariantPriceRange(product) : null;
                      const vAnalyses = hasVars
                        ? product.variants!.map((v) =>
                            getVariantPricingAnalysis(product, v, rate, usdtRate)
                          )
                        : [];
                      const validMargins = vAnalyses
                        .map((a) => a.realProfitMarginPct)
                        .filter((m): m is number => m !== null);
                      const minMargin = validMargins.length > 0 ? Math.min(...validMargins) : null;
                      const maxMargin = validMargins.length > 0 ? Math.max(...validMargins) : null;
                      const worstVariantStatus = hasVars
                        ? vAnalyses.some((a) => a.status === 'negative')
                          ? 'negative'
                          : vAnalyses.some((a) => a.status === 'low')
                          ? 'low'
                          : validMargins.length > 0
                          ? 'healthy'
                          : 'unknown'
                        : pricing.status;

                      return (
                        <div className="lg:col-span-4 grid grid-cols-3 gap-2 items-start pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                          {/* Costo Divisas */}
                          <div className="text-left lg:text-right min-w-0">
                            <span className="lg:hidden block text-[10px] font-bold uppercase text-slate-400 mb-0.5">
                              Costo
                            </span>
                            {hasVars && vRange ? (
                              <>
                                <span
                                  className="font-mono font-bold text-slate-800 text-xs tabular-nums block"
                                  title="Costo por variante en divisas ($ USD)"
                                >
                                  {vRange.hasCostPriceRange
                                    ? `${formatUSD(vRange.minCostUSD)} – ${formatUSD(vRange.maxCostUSD)}`
                                    : formatUSD(vRange.minCostUSD)}
                                </span>
                                <span className="text-[10px] text-amber-700 font-semibold block">
                                  Por variante
                                </span>
                              </>
                            ) : (
                              <>
                                <span
                                  className="font-mono font-bold text-slate-800 text-xs tabular-nums block"
                                  title="Costo único del repuesto en divisas ($ USD)"
                                >
                                  {formatUSD(pricing.referenceCostUSD)}
                                </span>
                                <span className="text-[10px] text-slate-400 font-medium block">
                                  Divisas
                                </span>
                              </>
                            )}
                          </div>

                          {/* Precio Venta BCV (Tienda) + Ref. Divisas Solo Admin */}
                          <div className="text-left lg:text-right min-w-0 bg-emerald-50/50 border border-emerald-200/80 rounded-lg px-2 py-1.5">
                            {hasVars && vRange ? (
                              <>
                                <div className="flex items-baseline lg:justify-end gap-1 flex-wrap">
                                  <span className="font-mono font-black text-emerald-800 text-xs sm:text-sm leading-none tabular-nums">
                                    {vRange.hasSalePriceRange
                                      ? `${formatUSD(vRange.minSaleUSD)} – ${formatUSD(vRange.maxSaleUSD)}`
                                      : formatUSD(vRange.minSaleUSD)}
                                  </span>
                                  <span className="text-[10px] font-bold text-slate-600">
                                    {unitInfo.priceSuffix}
                                  </span>
                                  <span className="text-[9px] font-extrabold uppercase text-emerald-800">
                                    BCV
                                  </span>
                                </div>
                                <span className="font-mono text-[10px] font-semibold text-slate-600 block mt-0.5 tabular-nums truncate">
                                  {vRange.hasSalePriceRange
                                    ? `${formatBs(vRange.minSaleUSD * rate)} – ${formatBs(vRange.maxSaleUSD * rate)}`
                                    : formatBs(vRange.minSaleUSD * rate)}
                                </span>
                                <span
                                  className="inline-flex items-center lg:justify-end gap-0.5 text-[10px] text-amber-800 font-mono font-semibold tabular-nums mt-0.5"
                                  title="Precio de Referencia en Divisas (Solo Admin)"
                                >
                                  <Lock className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                                  <span>
                                    {vRange.minRefUSD !== vRange.maxRefUSD
                                      ? `${formatUSD(vRange.minRefUSD)} – ${formatUSD(vRange.maxRefUSD)}`
                                      : formatUSD(vRange.minRefUSD)}
                                  </span>
                                </span>
                              </>
                            ) : (
                              <>
                                <div className="flex items-baseline lg:justify-end gap-1 flex-wrap">
                                  <span className="font-mono font-black text-emerald-800 text-sm leading-none tabular-nums">
                                    {formatUSD(pricing.salePriceUsdBcv)}
                                  </span>
                                  <span className="text-[10px] font-bold text-slate-600">
                                    {unitInfo.priceSuffix}
                                  </span>
                                  <span className="text-[9px] font-extrabold uppercase text-emerald-800">
                                    BCV
                                  </span>
                                </div>
                                <span className="font-mono text-[10px] font-semibold text-slate-600 block mt-0.5 tabular-nums truncate">
                                  {formatBs(pricing.salePriceBsBcv)}
                                </span>
                                <span
                                  className="inline-flex items-center lg:justify-end gap-0.5 text-[10px] text-amber-800 font-mono font-semibold tabular-nums mt-0.5"
                                  title="Precio de Referencia en Divisas (Solo Admin)"
                                >
                                  <Lock className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                                  <span>{formatUSD(pricing.salePriceRefUSD)}</span>
                                </span>
                                {pricing.isBsLaggingRef && (
                                  <span
                                    className="block text-[9px] font-bold text-amber-800 mt-0.5 tabular-nums"
                                    title={`A tasa Binance actual (${formatBs(usdtRate)}), tu precio BCV equivale a ${formatUSD(pricing.realRevenueDivisasUSD)} en divisas`}
                                  >
                                    Bin: {formatUSD(pricing.realRevenueDivisasUSD)}
                                  </span>
                                )}
                              </>
                            )}
                          </div>

                          {/* % Utilidad (Solo Admin) */}
                          <div className="text-left lg:text-right min-w-0">
                            <span className="lg:hidden block text-[10px] font-bold uppercase text-slate-400 mb-0.5">
                              Utilidad
                            </span>
                            {hasVars ? (
                              minMargin !== null && maxMargin !== null ? (
                                <div className="flex flex-col items-start lg:items-end gap-0.5">
                                  <span
                                    className={`inline-block px-1.5 py-0.5 rounded font-mono font-bold text-[11px] border tabular-nums ${
                                      worstVariantStatus === 'healthy'
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        : worstVariantStatus === 'low'
                                        ? 'bg-amber-50 text-amber-900 border-amber-300'
                                        : 'bg-rose-50 text-rose-700 border-rose-300'
                                    }`}
                                    title="Rango de margen % por variante"
                                  >
                                    {Math.abs(maxMargin - minMargin) > 0.1
                                      ? `${minMargin.toFixed(0)}–${maxMargin.toFixed(0)}%`
                                      : `${minMargin.toFixed(1)}%`}
                                  </span>
                                  <span className="text-[10px] text-slate-500 font-medium">
                                    Por variante
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[10px] text-slate-400 italic">Sin costo</span>
                              )
                            ) : pricing.realProfitMarginPct !== null ? (
                              <div className="flex flex-col items-start lg:items-end gap-0.5">
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded font-mono font-bold text-[11px] border tabular-nums ${
                                    pricing.status === 'healthy'
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : pricing.status === 'low'
                                      ? 'bg-amber-50 text-amber-900 border-amber-300'
                                      : 'bg-rose-50 text-rose-700 border-rose-300'
                                  }`}
                                  title="Margen % sobre venta"
                                >
                                  {pricing.realProfitMarginPct.toFixed(1)}%
                                </span>
                                {pricing.realProfitMarkupPct !== null && (
                                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                    s/C: {pricing.realProfitMarkupPct >= 0 ? '+' : ''}
                                    {pricing.realProfitMarkupPct.toFixed(0)}%
                                  </span>
                                )}
                                <span
                                  className={`font-mono text-[10px] font-semibold tabular-nums ${
                                    pricing.realProfitAmountUSD >= 0
                                      ? 'text-emerald-700'
                                      : 'text-rose-600'
                                  }`}
                                >
                                  {pricing.realProfitAmountUSD >= 0 ? '+' : ''}
                                  {formatUSD(pricing.realProfitAmountUSD)}/{unitInfo.shortLabel}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-400 italic">Sin costo</span>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* ZONE 3 (3 cols): Stock Stepper + Visibilidad Tienda + Editar & Eliminar */}
                    <div className="lg:col-span-3 flex flex-wrap items-center justify-between lg:justify-end gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                      {/* Stock Stepper OR Made-to-Order Status + Visibility */}
                      <div className="flex items-center lg:flex-col lg:items-end gap-1.5">
                        {tracksInv ? (
                          productHasVariants(product) ? (
                            <button
                              type="button"
                              onClick={() => handleStartEdit(product)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-mono font-bold transition-colors cursor-pointer tabular-nums ${
                                isOutOfStock
                                  ? 'text-rose-700 bg-rose-50 border-rose-200 hover:bg-rose-100'
                                  : isLowStock
                                  ? 'text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100'
                                  : 'text-slate-900 bg-slate-50 border-slate-200 hover:bg-amber-50 hover:border-amber-300'
                              }`}
                              title="Gestionar existencias por talla o color"
                            >
                              <Layers className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>
                                {product.stock} {unitInfo.isDefaultUnit ? 'uds' : unitInfo.pluralShort}
                              </span>
                              <span className="font-sans text-[10px] font-semibold text-slate-500">
                                ({product.variants!.length} var.)
                              </span>
                            </button>
                          ) : (
                            <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50 overflow-hidden">
                              <button
                                type="button"
                                onClick={() => adjustStock(product.id, -1)}
                                className="px-2 py-1 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                                title="Restar 1"
                              >
                                -
                              </button>
                              <span
                                className={`px-2 py-1 font-mono font-bold text-xs tabular-nums ${
                                  isOutOfStock
                                    ? 'text-rose-600 bg-rose-50'
                                    : isLowStock
                                    ? 'text-amber-700 bg-amber-50'
                                    : 'text-slate-900'
                                }`}
                                title={`Existencia en ${unitInfo.label.toLowerCase()}`}
                              >
                                {product.stock}
                                {!unitInfo.isDefaultUnit && (
                                  <span className="text-[10px] font-semibold text-slate-500 ml-0.5">
                                    {unitInfo.pluralShort}
                                  </span>
                                )}
                              </span>
                              <button
                                type="button"
                                onClick={() => adjustStock(product.id, 1)}
                                className="px-2 py-1 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                                title="Sumar 1"
                              >
                                +
                              </button>
                            </div>
                          )
                        ) : (
                          <div
                            className="text-left lg:text-right"
                            title={product.productionTimeNote || DEFAULT_PRODUCTION_TIME_NOTE}
                          >
                            <span className="block text-[11px] font-bold text-indigo-800">
                              Sin inventario · Bajo pedido
                              {productHasVariants(product) ? ` (${product.variants!.length} var.)` : ''}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-800">
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>{product.productionTimeLabel || DEFAULT_PRODUCTION_TIME_LABEL}</span>
                            </span>
                          </div>
                        )}

                        {!isOutOfStock ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                            <Eye className="w-3 h-3 shrink-0" />
                            <span>Visible en tienda</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700">
                            <EyeOff className="w-3 h-3 shrink-0" />
                            <span>Oculto (Stock 0)</span>
                          </span>
                        )}
                      </div>

                      {/* Etiqueta térmica, Copiar Link, Editar y Eliminar siempre visibles a simple vista */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setLabelProduct(product)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 hover:border-amber-400 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          title="Generar Etiqueta (50x30mm)"
                        >
                          <Printer className="w-3.5 h-3.5 shrink-0" />
                          <span className="hidden sm:inline lg:hidden xl:inline">Etiqueta</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyProductLink(product)}
                          className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold border rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                            copiedLinkProductId === product.id
                              ? 'text-emerald-800 bg-emerald-50 border-emerald-300'
                              : 'text-slate-700 bg-white hover:bg-amber-50 hover:text-amber-900 border-slate-200 hover:border-amber-300'
                          }`}
                          title="Copiar link directo de este repuesto en la tienda online"
                        >
                          {copiedLinkProductId === product.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span className="hidden sm:inline lg:hidden xl:inline">Copiado</span>
                            </>
                          ) : (
                            <>
                              <Link2 className="w-3.5 h-3.5 shrink-0" />
                              <span className="hidden sm:inline lg:hidden xl:inline">Link</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEdit(product)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-amber-500 hover:text-slate-950 border border-slate-200 hover:border-amber-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          title="Editar este artículo"
                        >
                          <Edit2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setProductToDelete(product)}
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-rose-600 bg-rose-50/70 hover:bg-rose-600 hover:text-white border border-rose-200 hover:border-rose-600 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          title="Eliminar este artículo"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="hidden sm:inline lg:hidden xl:inline">Eliminar</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Bottom Pagination Footer Bar */}
        {filteredProducts.length > 0 && (
          <div className="px-4 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-slate-600 tabular-nums">
                Mostrando{' '}
                <strong className="text-slate-900">
                  {pageRangeStart}–{pageRangeEnd}
                </strong>{' '}
                de <strong className="text-slate-900">{filteredProducts.length}</strong> artículos
              </span>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500">Ver:</span>
                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => handleChangePageSize(size)}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold transition-colors cursor-pointer tabular-nums ${
                        pageSize === size
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleGoToPage(1)}
                  disabled={safeCurrentPage <= 1}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-semibold cursor-pointer"
                >
                  Primera
                </button>
                <button
                  type="button"
                  onClick={() => handleGoToPage(safeCurrentPage - 1)}
                  disabled={safeCurrentPage <= 1}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-semibold cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Anterior</span>
                </button>

                {visiblePageNumbers.map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span key={`el-${idx}`} className="px-1.5 text-slate-400 font-mono">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => handleGoToPage(item)}
                      className={`min-w-[32px] px-2.5 py-1.5 rounded-lg border font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                        item === safeCurrentPage
                          ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}

                <button
                  type="button"
                  onClick={() => handleGoToPage(safeCurrentPage + 1)}
                  disabled={safeCurrentPage >= totalPages}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-semibold cursor-pointer"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleGoToPage(totalPages)}
                  disabled={safeCurrentPage >= totalPages}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed font-semibold cursor-pointer"
                >
                  Última
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Product Full-Viewport Workspace Modal */}
      <ProductFormModal
        isOpen={isAddModalOpen || Boolean(editingProduct)}
        onClose={() => {
          setIsAddModalOpen(false);
          setAutoRestoreDraftOnOpen(false);
          setEditingProduct(null);
          refreshDraftSummary();
        }}
        initialProduct={editingProduct}
        isEditing={Boolean(editingProduct)}
        excludeProductId={editingProduct?.id || null}
        sessionKey={editingProduct ? `edit-${editingProduct.id}` : 'new'}
        mode="inventory"
        draftStorageKey={!editingProduct ? inventoryDraftKey : undefined}
        autoRestoreDraftOnOpen={!editingProduct && autoRestoreDraftOnOpen}
        onDraftChange={refreshDraftSummary}
        onSave={handleSaveProductFromModal}
        onToast={showToast}
        onCopyProductLink={handleCopyProductLink}
        isLinkCopied={Boolean(editingProduct && copiedLinkProductId === editingProduct.id)}
        onOpenManageCategories={() => {
          setEditingCategoryName(null);
          setEditingCategoryDraft('');
          setNewCategoryManagerInput('');
          setIsManageCategoriesModalOpen(true);
        }}
        categoryMutationEvent={categoryMutationEvent}
      />

      {/* Quick Thermal Label 50x30mm Reprint Modal */}
      {labelProduct && (() => {
        const lPricing = calculateProductPricing(labelProduct, rate, usdtRate);
        const lHasVars = productHasVariants(labelProduct);
        return (
          <ThermalLabelModal
            isOpen={true}
            onClose={() => setLabelProduct(null)}
            productId={labelProduct.id}
            sku={labelProduct.sku}
            description={labelProduct.name || labelProduct.description || 'Repuesto'}
            barcode={labelProduct.barcode}
            costUSD={lPricing.referenceCostUSD > 0 ? lPricing.referenceCostUSD : labelProduct.costPrice}
            salePriceRefUSD={lPricing.salePriceRefUSD}
            warehouseLocation={labelProduct.warehouseLocation}
            supplierId={labelProduct.supplierId}
            supplierCode={labelProduct.supplierCode}
            defaultInvoiceDateYmd={
              (labelProduct.invoiceDate || '').trim() ||
              findLatestProductInvoiceDate(labelProduct, purchaseOrders)
            }
            variants={
              lHasVars
                ? mapProductVariantsForLabel(
                    labelProduct.variants,
                    lPricing.referenceCostUSD > 0 ? lPricing.referenceCostUSD : labelProduct.costPrice,
                    lPricing.salePriceRefUSD,
                    (v) => getVariantPricingAnalysis(labelProduct, v, rate, usdtRate).salePriceRefUSD,
                    labelProduct.variantSizeLabel
                  )
                : []
            }
            onAssignSupplier={(assignment) => {
              setLabelProduct((prev) => {
                if (!prev) return prev;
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
            zIndexClass="z-[75]"
            onToast={(msg) => showToast(`✓ ${msg}`)}
          />
        );
      })()}

      {/* Single Product Delete Modal */}
      {productToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-4 sm:p-5 bg-rose-50 border-b border-rose-100 flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0 text-rose-600">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-base font-display text-slate-900">
                  ¿Eliminar este repuesto del inventario?
                </h3>
                <p className="text-xs text-rose-700 mt-0.5">
                  Esta acción no se puede deshacer.
                </p>
              </div>
              <button
                onClick={() => setProductToDelete(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                {(() => {
                  const delThumb = getProductImages(productToDelete, false)[0] || productToDelete.imageUrl;
                  return delThumb ? (
                    <img
                      src={
                        getDisplayImageUrl(delThumb) ||
                        getFallbackProductImage(productToDelete.name, productToDelete.category)
                      }
                      alt={productToDelete.name}
                      className="w-12 h-12 rounded-lg object-cover bg-white shrink-0 border border-slate-200"
                      referrerPolicy="no-referrer"
                      onError={(e) => handleProductImageError(e, { ...productToDelete, imageUrl: delThumb })}
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                      <Boxes className="w-5 h-5" />
                    </div>
                  );
                })()}
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-900 whitespace-normal break-words text-sm">
                    {productToDelete.name}
                  </p>
                  <p className="font-mono text-slate-500 text-[11px]">
                    SKU: {getProductDisplaySkuSummary(productToDelete)} • Stock: {productToDelete.stock} unds
                  </p>
                  <p className="text-slate-700 text-[11px] font-semibold mt-0.5">
                    {(() => {
                      if (productHasVariants(productToDelete)) {
                        const r = getProductVariantPriceRange(productToDelete);
                        return r.hasSalePriceRange
                          ? `${formatUSD(r.minSaleUSD)} – ${formatUSD(r.maxSaleUSD)} USD (equiv. ${formatBs(r.minSaleUSD * rate)} – ${formatBs(r.maxSaleUSD * rate)})`
                          : `${formatUSD(r.minSaleUSD)} USD (equiv. ${formatBs(r.minSaleUSD * rate)})`;
                      }
                      return `${formatUSD(productToDelete.salePrice)} USD (equiv. ${formatBs(productToDelete.salePrice * rate)})`;
                    })()}
                  </p>
                </div>
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
                <p className="font-semibold mb-0.5">⚠️ ¿Qué pasará al eliminarlo?</p>
                <ul className="list-disc list-inside space-y-0.5 text-amber-800">
                  <li>Se eliminará permanentemente de tu inventario.</li>
                  <li>Dejará de aparecer en la tienda online para tus clientes.</li>
                  <li>Se retirará de cualquier carrito de compra activo.</li>
                </ul>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setProductToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmSingleDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow-2xs transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Sí, eliminar repuesto</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Delete Confirmation Modal */}
      {isBatchDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="p-4 sm:p-5 bg-rose-50 border-b border-rose-100 flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0 text-rose-600">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-base font-display text-slate-900">
                  ¿Eliminar {selectedProductIds.length} repuestos seleccionados?
                </h3>
                <p className="text-xs text-rose-700 mt-0.5">
                  Esta acción eliminará todos los repuestos marcados simultáneamente.
                </p>
              </div>
              <button
                onClick={() => setIsBatchDeleteModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-600 font-medium">
                Se eliminarán permanentemente los siguientes {selectedProductIds.length} artículos del inventario:
              </p>

              <div className="max-h-48 overflow-y-auto space-y-1.5 border border-slate-200 rounded-xl p-2 bg-slate-50">
                {products
                  .filter((p) => selectedProductIds.includes(p.id))
                  .map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-100 text-xs"
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <p className="font-semibold text-slate-900 whitespace-normal break-words">{p.name}</p>
                        <span className="font-mono text-[10px] text-slate-400">
                          SKU: {getProductDisplaySkuSummary(p)}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-slate-700 shrink-0">
                        Stock: {p.stock}
                      </span>
                    </div>
                  ))}
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-[11px]">
                ⚠️ Todos estos artículos se retirarán del inventario y no se mostrarán más en la tienda online.
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsBatchDeleteModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmBatchDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow-2xs transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Sí, eliminar {selectedProductIds.length} repuestos</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manage Specialized Motorcycle Model Categories Modal */}
      {isManageModelsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-400 flex items-center justify-center shrink-0">
                  <Bike className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm font-display">
                    Modelos de Motos Especializados
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Aparecen como segundo filtro en tu Tienda Online. Agrega o edita modelos en cualquier momento.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsManageModelsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-200 bg-amber-50/50">
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Agregar nuevo modelo de moto al catálogo online
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newModelCategoryInput}
                  onChange={(e) => setNewModelCategoryInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddModelFromManager();
                    }
                  }}
                  placeholder="Ej. Suzuki GN 125 / Yamaha FZ16 / Empire TX 200..."
                  className="flex-1 px-3 py-2 rounded-lg border border-amber-300 bg-white text-xs text-slate-900 focus:outline-hidden focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={handleAddModelFromManager}
                  disabled={!newModelCategoryInput.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agregar</span>
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-2">
              {modelCategories.length === 0 ? (
                <p className="text-center text-xs text-slate-500 py-8">
                  No hay modelos configurados aún. Agrega el primero arriba.
                </p>
              ) : (
                modelCategories.map((mc) => {
                  const matchCount = products.filter((p) =>
                    doesProductMatchModelCategory(p, mc)
                  ).length;
                  const isEditingThis = editingModelName === mc;
                  return (
                    <div
                      key={mc}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white transition-colors"
                    >
                      {isEditingThis ? (
                        <div className="flex items-center gap-1.5 flex-1">
                          <input
                            type="text"
                            value={editingModelDraft}
                            onChange={(e) => setEditingModelDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveRenameModel(mc);
                              } else if (e.key === 'Escape') {
                                setEditingModelName(null);
                                setEditingModelDraft('');
                              }
                            }}
                            autoFocus
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-amber-400 bg-white text-xs font-semibold text-slate-900 focus:outline-hidden"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveRenameModel(mc)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Guardar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingModelName(null);
                              setEditingModelDraft('');
                            }}
                            className="px-2 py-1.5 rounded-lg text-slate-500 hover:text-slate-800 text-[11px] font-semibold cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 min-w-0">
                            <Bike className="w-4 h-4 text-amber-600 shrink-0" />
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {mc}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedModelCategory(mc);
                                setIsManageModelsModalOpen(false);
                              }}
                              className="px-2 py-0.5 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-900 font-mono text-[10px] font-bold shrink-0 cursor-pointer"
                              title="Filtrar inventario por este modelo"
                            >
                              {matchCount} rep.
                            </button>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingModelName(mc);
                                setEditingModelDraft(mc);
                              }}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
                              title="Renombrar modelo"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteModelFromManager(mc)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Eliminar modelo del filtro"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                Tip: También puedes seleccionar varios repuestos en la tabla y asignarles un modelo en bloque.
              </span>
              <button
                type="button"
                onClick={() => setIsManageModelsModalOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer shrink-0"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gestionar Categorías de Inventario Modal */}
      {isManageCategoriesModalOpen && (
        <div
          onClick={() => setIsManageCategoriesModalOpen(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[85vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm sm:text-base">
                    Categorías del Inventario
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Crea, edita o elimina categorías existentes o nuevas. Los cambios se reflejan en tus artículos y en la tienda online.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsManageCategoriesModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-200 bg-indigo-50/50">
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Agregar nueva categoría al inventario
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newCategoryManagerInput}
                  onChange={(e) => setNewCategoryManagerInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCategoryFromManager();
                    }
                  }}
                  placeholder="Ej. Cascos, Filtros, Iluminación, Repuestos Racing..."
                  className="flex-1 px-3 py-2 rounded-lg border border-indigo-300 bg-white text-xs text-slate-900 focus:outline-hidden focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleAddCategoryFromManager}
                  disabled={!newCategoryManagerInput.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agregar</span>
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-2">
              {categories.length === 0 ? (
                <p className="text-center text-xs text-slate-500 py-8">
                  No hay categorías configuradas aún. Agrega la primera arriba.
                </p>
              ) : (
                categories.map((cat) => {
                  const matchCount = products.filter((p) =>
                    doesProductMatchCategory(p, cat)
                  ).length;
                  const isEditingThis = editingCategoryName === cat;
                  return (
                    <div
                      key={cat}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white transition-colors"
                    >
                      {isEditingThis ? (
                        <div className="flex items-center gap-1.5 flex-1">
                          <input
                            type="text"
                            value={editingCategoryDraft}
                            onChange={(e) => setEditingCategoryDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveRenameCategory(cat);
                              } else if (e.key === 'Escape') {
                                setEditingCategoryName(null);
                                setEditingCategoryDraft('');
                              }
                            }}
                            autoFocus
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-indigo-400 bg-white text-xs font-semibold text-slate-900 focus:outline-hidden"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveRenameCategory(cat)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Guardar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCategoryName(null);
                              setEditingCategoryDraft('');
                            }}
                            className="px-2 py-1.5 rounded-lg text-slate-500 hover:text-slate-800 text-[11px] font-semibold cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 min-w-0">
                            <Tag className="w-4 h-4 text-indigo-600 shrink-0" />
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {cat}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCategory(cat);
                                setIsManageCategoriesModalOpen(false);
                              }}
                              className="px-2 py-0.5 rounded-md bg-indigo-100 hover:bg-indigo-200 text-indigo-900 font-mono text-[10px] font-bold shrink-0 cursor-pointer"
                              title="Filtrar inventario por esta categoría"
                            >
                              {matchCount} rep.
                            </button>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCategoryName(cat);
                                setEditingCategoryDraft(cat);
                              }}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
                              title="Editar / renombrar categoría"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCategoryFromManager(cat)}
                              disabled={categories.length <= 1}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 transition-colors cursor-pointer"
                              title="Eliminar categoría"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                Tip: Al renombrar una categoría, todos los artículos asociados se actualizan automáticamente.
              </span>
              <button
                type="button"
                onClick={() => setIsManageCategoriesModalOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer shrink-0"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Excel Modal */}
      <ImportExcelModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        existingProducts={products}
        onImportConfirmed={handleBulkImportConfirmed}
      />

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 border border-slate-700 text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-medium">{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="ml-2 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
