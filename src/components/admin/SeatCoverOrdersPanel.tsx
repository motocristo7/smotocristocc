import React, { useMemo, useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import {
  ServiceOrder,
  Customer,
  SeatCoverPurchaseChannel,
  SeatCoverDeliveryMode,
  SeatCoverProductionData,
  ShippingAgencyLinkPreset,
  ShipmentTrackingInfo,
  DEFAULT_SHIPPING_AGENCY_LINKS,
  SEAT_COVER_CHANNEL_LABELS,
  isSeatCoverOrder,
  deriveSeatCoverStage,
  mapSeatCoverStageToOrderStatus,
  isLegacyZoomTrackingUrl,
  sanitizeShippingTrackingUrl,
  buildSeatCoverFabricationLabor,
  PaymentMethod,
  PagoMovilAccountOption,
  TreasuryAccount,
} from '../../types';
import {
  SeatCoverLaborSection,
  SeatCoverLaborSummaryBadge,
  SeatCoverLaborDraft,
  EMPTY_SEAT_COVER_LABOR_DRAFT,
  createSeatCoverLaborDraft,
} from './SeatCoverLaborSection';
import { formatUSD, formatBs, sanitizePhone } from '../../utils/whatsapp';
import {
  uploadImageOrPdfToGoogleDrive,
  isPdfFile,
} from '../../services/storageService';
import {
  extractShippingGuideFromFile,
  extractShippingGuideFromUrl,
} from '../../services/shippingGuideExtractor';
import { copyTextToClipboard } from '../../utils/productLinks';
import { ShipmentTrackingEditor } from '../shared/ShipmentTrackingModule';
import {
  getDisplayImageUrl,
  normalizeGuideAttachmentUrl,
  isPdfAttachmentUrl,
  getGuidePdfPreviewUrl,
  getGuideDownloadOrViewUrl,
  extractFirstHttpUrl,
  isGoogleDriveFolderUrl,
} from '../../utils/imageUrl';
import {
  Scissors,
  Plus,
  Search,
  CheckCircle2,
  Circle,
  Truck,
  Store,
  Globe,
  ShoppingBag,
  Camera,
  Upload,
  Link2,
  ExternalLink,
  Edit2,
  Trash2,
  X,
  User,
  Phone,
  IdCard,
  MessageSquare,
  Loader2,
  PackageCheck,
  Sparkles,
  Image as ImageIcon,
  FileText,
  Eye,
  Save,
  MapPin,
  Settings2,
  Copy,
  Check,
  ScanText,
} from 'lucide-react';

interface SeatCoverOrdersPanelProps {
  openCreateSignal?: number;
}

const CHANNEL_BADGE_STYLES: Record<
  SeatCoverPurchaseChannel,
  { bg: string; icon: 'ml' | 'fisica' | 'online'; label: string }
> = {
  MERCADOLIBRE: {
    bg: 'bg-[#FFE600] text-slate-950 border-amber-400',
    icon: 'ml',
    label: 'MercadoLibre',
  },
  TIENDA_FISICA: {
    bg: 'bg-slate-900 text-amber-300 border-slate-700',
    icon: 'fisica',
    label: 'Tienda Física',
  },
  TIENDA_ONLINE: {
    bg: 'bg-emerald-600 text-white border-emerald-700',
    icon: 'online',
    label: 'Tienda Online',
  },
};

function formatShortDateTime(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('es-VE', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function normalizeTrackingUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export const SeatCoverOrdersPanel: React.FC<SeatCoverOrdersPanelProps> = ({
  openCreateSignal = 0,
}) => {
  const {
    serviceOrders,
    customers,
    technicians,
    settings,
    updateSettings,
    createServiceOrder,
    updateServiceOrder,
    deleteServiceOrder,
    recordServiceOrderPayment,
    updateTreasuryMovement,
    treasuryAccounts,
    treasuryMovements,
    setWhatsappModalData,
  } = useApp();

  const rate = settings.bcvRate;

  const agencyPresets = useMemo<ShippingAgencyLinkPreset[]>(() => {
    const source =
      Array.isArray(settings.shippingAgencyLinks) && settings.shippingAgencyLinks.length > 0
        ? settings.shippingAgencyLinks
        : DEFAULT_SHIPPING_AGENCY_LINKS;
    return source.map((ag) => ({
      name: ag.name,
      trackingBaseUrl: sanitizeShippingTrackingUrl(ag.trackingBaseUrl),
    }));
  }, [settings.shippingAgencyLinks]);

  const zoomDefaultUrl = useMemo(() => {
    const zoomPreset = agencyPresets.find((a) => a.name.trim().toUpperCase() === 'ZOOM');
    return zoomPreset?.trackingBaseUrl || 'https://zoom.red/';
  }, [agencyPresets]);

  const coverOrders = useMemo(
    () => serviceOrders.filter((order) => isSeatCoverOrder(order)),
    [serviceOrders]
  );

  // One-time auto-migration: replace legacy ZOOM URL on existing saved orders with https://zoom.red/
  const migratedZoomOrdersRef = React.useRef<Set<string>>(new Set());
  useEffect(() => {
    coverOrders.forEach((order) => {
      const currentUrl = order.coverProduction?.shippingTrackingUrl;
      if (
        currentUrl &&
        isLegacyZoomTrackingUrl(currentUrl) &&
        !migratedZoomOrdersRef.current.has(order.id)
      ) {
        migratedZoomOrdersRef.current.add(order.id);
        updateServiceOrder(order.id, {
          coverProduction: {
            ...order.coverProduction!,
            shippingTrackingUrl: zoomDefaultUrl,
          },
        });
      }
    });
  }, [coverOrders, updateServiceOrder, zoomDefaultUrl]);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [channelFilter, setChannelFilter] = useState<'ALL' | SeatCoverPurchaseChannel>('ALL');
  const [stageFilter, setStageFilter] = useState<
    'ALL' | 'POR_CORTAR' | 'CORTADO' | 'COSIDO' | 'ENTREGADO'
  >('ALL');

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  // Create / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<ServiceOrder | null>(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerDocument, setCustomerDocument] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [purchaseChannel, setPurchaseChannel] =
    useState<SeatCoverPurchaseChannel>('MERCADOLIBRE');
  const [deliveryMode, setDeliveryMode] = useState<SeatCoverDeliveryMode>('ENVIO');
  const [coverModel, setCoverModel] = useState('');
  const [coverColorMaterial, setCoverColorMaterial] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [totalCostUSD, setTotalCostUSD] = useState('');
  const [assignedTechnicianId, setAssignedTechnicianId] = useState('');
  const [notes, setNotes] = useState('');
  const [coverLabor, setCoverLabor] = useState<SeatCoverLaborDraft>(EMPTY_SEAT_COVER_LABOR_DRAFT);

  // MercadoLibre split (negocio vs comisión) y cuenta destino de Tesorería
  const [mlNetUSD, setMlNetUSD] = useState('');
  const [mlCommissionUSD, setMlCommissionUSD] = useState('');
  const [mlTreasuryAccountId, setMlTreasuryAccountId] = useState('');

  const [isCut, setIsCut] = useState(false);
  const [isSewn, setIsSewn] = useState(false);
  const [isDeliveredToAgency, setIsDeliveredToAgency] = useState(false);
  const [isDeliveredToCustomer, setIsDeliveredToCustomer] = useState(false);

  const [shippingAgency, setShippingAgency] = useState('MRW');
  const [shippingCityState, setShippingCityState] = useState('');
  const [shippingGuideNumber, setShippingGuideNumber] = useState('');
  const [shippingGuidePhoto, setShippingGuidePhoto] = useState('');
  const [shippingGuidePhotoUrlInput, setShippingGuidePhotoUrlInput] = useState('');
  const [showGuidePhotoUrlInput, setShowGuidePhotoUrlInput] = useState(false);
  const [shippingTrackingUrl, setShippingTrackingUrl] = useState('');
  const [isUploadingGuidePhoto, setIsUploadingGuidePhoto] = useState(false);
  const [isExtractingGuideModal, setIsExtractingGuideModal] = useState(false);
  const [modalExtractNotice, setModalExtractNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Quick inline shipping panel for existing orders
  const [quickShippingOrderId, setQuickShippingOrderId] = useState<string | null>(null);
  const [quickAgency, setQuickAgency] = useState('MRW');
  const [quickCityState, setQuickCityState] = useState('');
  const [quickGuideNumber, setQuickGuideNumber] = useState('');
  const [quickGuidePhoto, setQuickGuidePhoto] = useState('');
  const [quickTrackingUrl, setQuickTrackingUrl] = useState('');
  const [quickUploadingOrderId, setQuickUploadingOrderId] = useState<string | null>(null);
  const [extractingOrderId, setExtractingOrderId] = useState<string | null>(null);
  const [copiedGuideOrderId, setCopiedGuideOrderId] = useState<string | null>(null);

  // Quick inline tracking-link-only editor right next to "Abrir Link de Rastreo"
  const [inlineLinkOrderId, setInlineLinkOrderId] = useState<string | null>(null);
  const [inlineLinkDraft, setInlineLinkDraft] = useState('');

  // Editable agency default tracking links modal
  const [isAgencyLinksModalOpen, setIsAgencyLinksModalOpen] = useState(false);
  const [agencyLinksDraft, setAgencyLinksDraft] = useState<ShippingAgencyLinkPreset[]>([]);
  const [savingAgencyLinks, setSavingAgencyLinks] = useState(false);

  // Photo / PDF Lightbox & Delete confirmation
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    src: string;
    rawUrl: string;
    isPdf: boolean;
    title: string;
  } | null>(null);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);

  const isKnownPresetUrl = (url: string): boolean => {
    const clean = url.trim().toLowerCase().replace(/\/+$/, '');
    if (!clean) return true;
    if (isLegacyZoomTrackingUrl(url)) return true;
    return agencyPresets.some(
      (ag) => ag.trackingBaseUrl.trim().toLowerCase().replace(/\/+$/, '') === clean
    );
  };

  const findPresetForAgency = (agencyName?: string): ShippingAgencyLinkPreset | null => {
    const clean = (agencyName || '').trim().toUpperCase();
    if (!clean) return null;
    return (
      agencyPresets.find(
        (ag) =>
          ag.name.trim().toUpperCase() === clean ||
          clean.includes(ag.name.trim().toUpperCase()) ||
          ag.name.trim().toUpperCase().includes(clean)
      ) || null
    );
  };

  const handleCopyGuideNumber = async (orderId: string, guideNumber: string) => {
    const ok = await copyTextToClipboard(guideNumber);
    if (ok) {
      setCopiedGuideOrderId(orderId);
      setTimeout(() => {
        setCopiedGuideOrderId((curr) => (curr === orderId ? null : curr));
      }, 2500);
      showToast(`✓ N° de guía ${guideNumber} copiado al portapapeles.`);
    }
  };

  const handleOpenAgencyLinksModal = () => {
    setAgencyLinksDraft(agencyPresets.map((a) => ({ ...a })));
    setIsAgencyLinksModalOpen(true);
  };

  const handleSaveAgencyLinks = async () => {
    const cleaned = agencyLinksDraft
      .map((item) => ({
        name: item.name.trim(),
        trackingBaseUrl: normalizeTrackingUrl(item.trackingBaseUrl),
      }))
      .filter((item) => item.name.length > 0 && item.trackingBaseUrl.length > 0);
    if (cleaned.length === 0) return;
    setSavingAgencyLinks(true);
    try {
      await updateSettings({ shippingAgencyLinks: cleaned });
      setIsAgencyLinksModalOpen(false);
      showToast('✓ Links predeterminados de agencias de envío actualizados.');
    } finally {
      setSavingAgencyLinks(false);
    }
  };

  const handleSaveInlineTrackingLink = (order: ServiceOrder) => {
    const trimmed = inlineLinkDraft.trim();
    const nextUrl = trimmed ? normalizeTrackingUrl(trimmed) : undefined;
    const prev: SeatCoverProductionData = order.coverProduction || {
      purchaseChannel: 'MERCADOLIBRE',
      deliveryMode: 'ENVIO',
      stage: 'RECIBIDO',
    };
    updateServiceOrder(order.id, {
      coverProduction: {
        ...prev,
        shippingTrackingUrl: nextUrl,
      },
    });
    setInlineLinkOrderId(null);
    setInlineLinkDraft('');
    showToast(
      nextUrl
        ? `✓ Link de rastreo actualizado en #${order.orderNumber}`
        : `Link de rastreo eliminado en #${order.orderNumber}`
    );
  };

  const activeTechnicians = useMemo(
    () => technicians.filter((t) => t.active !== false),
    [technicians]
  );

  const filteredCustomerOptions = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    const list = customers.filter((c) => c.name && c.name.trim().length > 0);
    if (!q) return list.slice(0, 12);
    return list
      .filter((c) => {
        const nameMatch = c.name.toLowerCase().includes(q);
        const docMatch = (c.documentId || '').toLowerCase().includes(q);
        const docDigits = (c.documentId || '').replace(/\D/g, '');
        const phoneDigits = (c.phone || '').replace(/\D/g, '');
        return (
          nameMatch ||
          docMatch ||
          (digits.length >= 2 && (docDigits.includes(digits) || phoneDigits.includes(digits)))
        );
      })
      .slice(0, 12);
  }, [customers, customerSearch]);

  const resetForm = () => {
    setEditingOrder(null);
    setCustomerSearch('');
    setShowCustomerDropdown(false);
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerDocument('');
    setCustomerPhone('');
    setPurchaseChannel('MERCADOLIBRE');
    setDeliveryMode('ENVIO');
    setCoverModel('');
    setCoverColorMaterial('');
    setQuantity('1');
    setTotalCostUSD('');
    setAssignedTechnicianId('');
    setNotes('');
    setCoverLabor(EMPTY_SEAT_COVER_LABOR_DRAFT);
    setMlNetUSD('');
    setMlCommissionUSD('');
    const defaultMlAcc =
      treasuryAccounts.find((a) => a.group === 'BANCO_NACIONAL') || treasuryAccounts[0];
    setMlTreasuryAccountId(defaultMlAcc?.id || '');
    setIsCut(false);
    setIsSewn(false);
    setIsDeliveredToAgency(false);
    setIsDeliveredToCustomer(false);
    setShippingAgency('MRW');
    setShippingCityState('');
    setShippingGuideNumber('');
    setShippingGuidePhoto('');
    setShippingGuidePhotoUrlInput('');
    setShowGuidePhotoUrlInput(false);
    setShippingTrackingUrl('');
    setFormError(null);
  };

  const openCreateModal = () => {
    resetForm();
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (openCreateSignal > 0) {
      openCreateModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateSignal]);

  const openEditModal = (order: ServiceOrder) => {
    const cp = order.coverProduction;
    setEditingOrder(order);
    setSelectedCustomerId(order.customerId || '');
    setCustomerName(order.customerName || '');
    setCustomerDocument(order.customerDocument || '');
    setCustomerPhone(order.customerPhone === 'N/A' ? '' : order.customerPhone || '');
    setCustomerSearch('');
    setShowCustomerDropdown(false);

    setPurchaseChannel(cp?.purchaseChannel || 'MERCADOLIBRE');
    setDeliveryMode(cp?.deliveryMode || 'ENVIO');
    setCoverModel(cp?.coverModel || order.motorcycle?.model || '');
    setCoverColorMaterial(cp?.coverColorMaterial || order.motorcycle?.color || '');
    setQuantity(String(cp?.quantity || 1));
    setTotalCostUSD(order.totalCost > 0 ? String(order.totalCost) : '');
    setAssignedTechnicianId(order.assignedTechnicianId || '');
    setNotes(order.notes || '');
    setCoverLabor(createSeatCoverLaborDraft(order.coverFabricationLabor));

    const existingTreasuryPayment = (order.payments || []).find((p) => p.treasuryMovementId);
    const savedNet = cp?.mercadolibreNetUSD;
    const savedComm = cp?.mercadolibreCommissionUSD;
    if (savedNet !== undefined) {
      setMlNetUSD(String(savedNet));
    } else if (savedComm !== undefined && order.totalCost > 0) {
      setMlNetUSD(String(Math.max(0, Math.round((order.totalCost - savedComm) * 100) / 100)));
    } else if (order.totalCost > 0 && (cp?.purchaseChannel || 'MERCADOLIBRE') === 'MERCADOLIBRE') {
      setMlNetUSD(String(order.totalCost));
    } else {
      setMlNetUSD('');
    }
    setMlCommissionUSD(savedComm !== undefined ? String(savedComm) : '');
    const defaultMlAcc =
      treasuryAccounts.find((a) => a.group === 'BANCO_NACIONAL') || treasuryAccounts[0];
    setMlTreasuryAccountId(
      cp?.mercadolibreTreasuryAccountId ||
        existingTreasuryPayment?.treasuryAccountId ||
        defaultMlAcc?.id ||
        ''
    );

    setIsCut(Boolean(cp?.isCut));
    setIsSewn(Boolean(cp?.isSewn));
    setIsDeliveredToAgency(Boolean(cp?.isDeliveredToAgency));
    setIsDeliveredToCustomer(Boolean(cp?.isDeliveredToCustomer));

    setShippingAgency(cp?.shippingAgency || 'MRW');
    setShippingCityState(cp?.shippingCityState || '');
    setShippingGuideNumber(cp?.shippingGuideNumber || '');
    setShippingGuidePhoto(cp?.shippingGuidePhoto || '');
    setShippingGuidePhotoUrlInput(cp?.shippingGuidePhoto || '');
    setShowGuidePhotoUrlInput(false);
    setShippingTrackingUrl(
      sanitizeShippingTrackingUrl(cp?.shippingTrackingUrl, zoomDefaultUrl)
    );
    setModalExtractNotice(null);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSelectCustomer = (c: Customer) => {
    setSelectedCustomerId(c.id);
    setCustomerName(c.name || '');
    setCustomerDocument(c.documentId || '');
    setCustomerPhone(c.phone === 'N/A' ? '' : c.phone || '');
    if (!shippingCityState && (c.city || c.state)) {
      setShippingCityState([c.city, c.state].filter(Boolean).join(', '));
    }
    setCustomerSearch('');
    setShowCustomerDropdown(false);
  };

  const applyExtractedInfoToModal = (extracted: {
    guideNumber: string;
    agency: string;
    destination: string;
  }) => {
    if (extracted.guideNumber) {
      setShippingGuideNumber(extracted.guideNumber);
      setModalExtractNotice(`✓ N° de guía extraído automáticamente: ${extracted.guideNumber}`);
    } else {
      setModalExtractNotice(
        'No se detectó un número de guía legible automáticamente. Puedes escribirlo manualmente arriba.'
      );
    }
    if (extracted.agency) {
      const matched = findPresetForAgency(extracted.agency);
      setShippingAgency(matched ? matched.name : extracted.agency);
      if (matched && isKnownPresetUrl(shippingTrackingUrl)) {
        setShippingTrackingUrl(matched.trackingBaseUrl);
      }
    }
    if (extracted.destination && !shippingCityState.trim()) {
      setShippingCityState(extracted.destination);
    }
  };

  const handleModalUploadGuidePhoto = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/') && !isPdfFile(file)) {
      setFormError('Selecciona una imagen (JPG, PNG, WebP) o un archivo PDF de la guía.');
      return;
    }
    setIsUploadingGuidePhoto(true);
    setIsExtractingGuideModal(true);
    setFormError(null);
    setModalExtractNotice('Subiendo archivo y extrayendo el número de guía...');

    const [uploadRes, extractRes] = await Promise.allSettled([
      uploadImageOrPdfToGoogleDrive(
        file,
        'service-orders',
        `forro_guia_${Date.now()}`,
        1280,
        0.84
      ),
      extractShippingGuideFromFile(file),
    ]);

    if (uploadRes.status === 'fulfilled') {
      setShippingGuidePhoto(uploadRes.value);
      setShippingGuidePhotoUrlInput(uploadRes.value);
    } else {
      setFormError(
        uploadRes.reason?.message ||
          'No se pudo subir la guía a Google Drive. Puedes pegar el enlace directo de la imagen o PDF.'
      );
    }

    if (extractRes.status === 'fulfilled') {
      applyExtractedInfoToModal(extractRes.value);
    } else {
      setModalExtractNotice(
        extractRes.reason?.message ||
          'Guía subida. No se pudo leer el número automáticamente; puedes escribirlo manualmente.'
      );
    }

    setIsUploadingGuidePhoto(false);
    setIsExtractingGuideModal(false);
  };

  const handleModalExtractFromAttachedGuide = async () => {
    if (!shippingGuidePhoto.trim()) return;
    setIsExtractingGuideModal(true);
    setModalExtractNotice('Leyendo documento para extraer el número de guía...');
    try {
      const extracted = await extractShippingGuideFromUrl(shippingGuidePhoto);
      applyExtractedInfoToModal(extracted);
    } catch (err: any) {
      setModalExtractNotice(
        err?.message || 'No se pudo extraer automáticamente. Escribe el número de guía manualmente.'
      );
    } finally {
      setIsExtractingGuideModal(false);
    }
  };

  const handleApplyGuidePhotoUrl = () => {
    const raw = extractFirstHttpUrl(shippingGuidePhotoUrlInput);
    if (!raw || !/^https?:\/\//i.test(raw)) {
      setFormError('Ingresa un enlace válido (https://...) para la foto o PDF de la guía.');
      return;
    }
    if (isGoogleDriveFolderUrl(raw)) {
      setFormError('Ese enlace es de una carpeta de Drive. Abre la foto o PDF y copia su enlace.');
      return;
    }
    setShippingGuidePhoto(normalizeGuideAttachmentUrl(raw));
    setShowGuidePhotoUrlInput(false);
    setFormError(null);
  };

  const handleSaveOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customerName.trim();
    const cleanDoc = customerDocument.trim();
    const cleanModel = coverModel.trim();

    if (!cleanName) {
      setFormError('Selecciona o ingresa el nombre del cliente.');
      return;
    }
    if (!cleanModel) {
      setFormError('Indica para qué moto o modelo es el forro (ej. Bera SBR 150, DR 650).');
      return;
    }

    const now = new Date().toISOString();
    const prevCp = editingOrder?.coverProduction;

    const resolvedCut = Boolean(isCut || isSewn || isDeliveredToAgency || isDeliveredToCustomer);
    const resolvedSewn = Boolean(isSewn || isDeliveredToAgency || isDeliveredToCustomer);
    const resolvedAgencyDelivered = deliveryMode === 'ENVIO' ? Boolean(isDeliveredToAgency) : false;
    const resolvedCustomerDelivered =
      deliveryMode === 'RETIRO_TIENDA' ? Boolean(isDeliveredToCustomer) : false;

    const draftCoverData: SeatCoverProductionData = {
      purchaseChannel,
      deliveryMode,
      stage: 'RECIBIDO',
      isCut: resolvedCut,
      cutAt: resolvedCut ? prevCp?.cutAt || now : undefined,
      isSewn: resolvedSewn,
      sewnAt: resolvedSewn ? prevCp?.sewnAt || now : undefined,
      isDeliveredToAgency: resolvedAgencyDelivered,
      deliveredToAgencyAt: resolvedAgencyDelivered
        ? prevCp?.deliveredToAgencyAt || now
        : undefined,
      isDeliveredToCustomer: resolvedCustomerDelivered,
      deliveredToCustomerAt: resolvedCustomerDelivered
        ? prevCp?.deliveredToCustomerAt || now
        : undefined,
      coverModel: cleanModel,
      coverColorMaterial: coverColorMaterial.trim() || undefined,
      quantity: Math.max(1, Math.floor(Number(quantity) || 1)),
      shippingAgency:
        deliveryMode === 'ENVIO' ? shippingAgency.trim() || 'MRW' : undefined,
      shippingCityState:
        deliveryMode === 'ENVIO' ? shippingCityState.trim() || undefined : undefined,
      shippingGuideNumber:
        deliveryMode === 'ENVIO' ? shippingGuideNumber.trim() || undefined : undefined,
      shippingGuidePhoto:
        deliveryMode === 'ENVIO' && shippingGuidePhoto.trim()
          ? normalizeGuideAttachmentUrl(shippingGuidePhoto.trim())
          : undefined,
      shippingTrackingUrl:
        deliveryMode === 'ENVIO' && shippingTrackingUrl.trim()
          ? normalizeTrackingUrl(shippingTrackingUrl)
          : undefined,
      shipmentTracking:
        deliveryMode === 'ENVIO'
          ? {
              ...(prevCp?.shipmentTracking || {
                agency: (shippingAgency.trim() || 'ZOOM').toUpperCase(),
                guideNumber: shippingGuideNumber.trim(),
                status: resolvedAgencyDelivered ? 'DESPACHADO' : 'RECIBIDO_TALLER',
              }),
              agency: (shippingAgency.trim() || prevCp?.shipmentTracking?.agency || 'ZOOM').toUpperCase(),
              guideNumber: shippingGuideNumber.trim(),
              trackingUrl: shippingTrackingUrl.trim()
                ? normalizeTrackingUrl(shippingTrackingUrl)
                : prevCp?.shipmentTracking?.trackingUrl,
              updatedAt: now,
            }
          : undefined,
    };

    const computedStage = deriveSeatCoverStage(draftCoverData);
    draftCoverData.stage = computedStage;
    const mappedStatus = mapSeatCoverStageToOrderStatus(computedStage);

    const round2 = (v: number) => Math.max(0, Math.round((Number.isFinite(v) ? v : 0) * 100) / 100);
    const isMlChannel = purchaseChannel === 'MERCADOLIBRE';
    const rawTotal = round2(parseFloat(totalCostUSD) || 0);
    const rawNetInput = mlNetUSD.trim() !== '' ? round2(parseFloat(mlNetUSD) || 0) : null;
    const rawCommInput =
      mlCommissionUSD.trim() !== '' ? round2(parseFloat(mlCommissionUSD) || 0) : null;

    let resolvedNetUSD = rawNetInput ?? 0;
    let resolvedCommUSD = rawCommInput ?? 0;
    let parsedCost = rawTotal;

    if (isMlChannel) {
      if (parsedCost <= 0 && (rawNetInput !== null || rawCommInput !== null)) {
        parsedCost = round2((rawNetInput || 0) + (rawCommInput || 0));
      }
      if (rawNetInput !== null && rawCommInput === null) {
        resolvedNetUSD = rawNetInput;
        resolvedCommUSD = round2(Math.max(0, parsedCost - resolvedNetUSD));
      } else if (rawCommInput !== null && rawNetInput === null) {
        resolvedCommUSD = rawCommInput;
        resolvedNetUSD = round2(Math.max(0, parsedCost - resolvedCommUSD));
      } else if (rawNetInput !== null && rawCommInput !== null) {
        resolvedNetUSD = rawNetInput;
        resolvedCommUSD = rawCommInput;
        if (Math.abs(resolvedNetUSD + resolvedCommUSD - parsedCost) > 0.01 && parsedCost === 0) {
          parsedCost = round2(resolvedNetUSD + resolvedCommUSD);
        }
      } else {
        resolvedNetUSD = parsedCost;
        resolvedCommUSD = 0;
      }
    }

    const selectedMlAccount: TreasuryAccount | undefined = isMlChannel
      ? treasuryAccounts.find((a) => a.id === mlTreasuryAccountId)
      : undefined;

    if (isMlChannel && resolvedNetUSD > 0 && treasuryAccounts.length > 0 && !selectedMlAccount) {
      setFormError('Selecciona a qué cuenta de Tesorería ingresó el pago de MercadoLibre.');
      return;
    }

    const deriveMethodFromAccount = (
      acc?: TreasuryAccount
    ): { paymentMethod: PaymentMethod; pagoMovilAccount?: PagoMovilAccountOption } => {
      if (!acc) return { paymentMethod: 'Transferencia Bancaria Bs' };
      if (acc.currency === 'USDT') return { paymentMethod: 'Binance Pay (USDT)' };
      if (acc.currency === 'USD') return { paymentMethod: 'Dólares Efectivo (USD)' };
      if (acc.group === 'EFECTIVO') return { paymentMethod: 'Efectivo Bs' };
      const normName = (acc.name || '').toLowerCase();
      if (/provincial/i.test(normName)) {
        return { paymentMethod: 'Pago Móvil', pagoMovilAccount: 'PROVINCIAL' };
      }
      if (/banesco\s*personal/i.test(normName)) {
        return { paymentMethod: 'Pago Móvil', pagoMovilAccount: 'BANESCO_PERSONAL' };
      }
      return { paymentMethod: 'Transferencia Bancaria Bs' };
    };

    const mlMethodMeta = deriveMethodFromAccount(selectedMlAccount);

    if (isMlChannel) {
      draftCoverData.mercadolibreNetUSD = resolvedNetUSD;
      draftCoverData.mercadolibreCommissionUSD = resolvedCommUSD;
      draftCoverData.mercadolibreTreasuryAccountId = selectedMlAccount?.id || undefined;
      draftCoverData.mercadolibreTreasuryAccountName = selectedMlAccount?.name || undefined;
    }

    const matchedTech = activeTechnicians.find((t) => t.id === assignedTechnicianId);
    const qtyNum = draftCoverData.quantity || 1;
    const reportedIssueSummary = `Fabricación de Solo Forro (${qtyNum > 1 ? `${qtyNum} uds · ` : ''}${cleanModel}${
      coverColorMaterial.trim() ? ` · ${coverColorMaterial.trim()}` : ''
    }) · Compra: ${SEAT_COVER_CHANNEL_LABELS[purchaseChannel]}`;
    const builtCoverLabor = buildSeatCoverFabricationLabor({
      ...coverLabor,
      coverSalePriceUSD: isMlChannel ? resolvedNetUSD : parsedCost,
    });

    if (editingOrder) {
      const existingTreasuryPay = (editingOrder.payments || []).find((p) => p.treasuryMovementId);
      const updatedPayments =
        isMlChannel && existingTreasuryPay
          ? (editingOrder.payments || []).map((p) =>
              p.id === existingTreasuryPay.id
                ? {
                    ...p,
                    amountUSD: resolvedNetUSD,
                    amountBs: round2(resolvedNetUSD * rate),
                    bcvRate: rate,
                    paymentMethod: mlMethodMeta.paymentMethod,
                    pagoMovilAccount: mlMethodMeta.pagoMovilAccount,
                    treasuryAccountId: selectedMlAccount?.id || p.treasuryAccountId,
                    treasuryAccountName: selectedMlAccount?.name || p.treasuryAccountName,
                  }
                : p
            )
          : editingOrder.payments;

      updateServiceOrder(editingOrder.id, {
        entryType: 'FORRO',
        customerId: selectedCustomerId || editingOrder.customerId,
        customerName: cleanName,
        customerPhone: customerPhone.trim() || 'N/A',
        customerDocument: cleanDoc || undefined,
        motorcycle: {
          ...editingOrder.motorcycle,
          plate: 'FORRO',
          brand: SEAT_COVER_CHANNEL_LABELS[purchaseChannel],
          model: cleanModel,
          color: coverColorMaterial.trim() || 'Estándar',
        },
        serviceType: 'Tapicería y Asientos',
        reportedIssue: reportedIssueSummary,
        coverProduction: draftCoverData,
        coverFabricationLabor: builtCoverLabor,
        laborCost: parsedCost,
        totalCost: parsedCost,
        totalCostBs: round2(parsedCost * rate),
        status: mappedStatus,
        assignedTechnician: matchedTech?.name || undefined,
        assignedTechnicianId: matchedTech?.id || undefined,
        assignedTechnicianPhone: matchedTech?.phone || undefined,
        notes: notes.trim() || undefined,
        ...(isMlChannel && existingTreasuryPay
          ? {
              payments: updatedPayments,
              paymentStatus: 'PAGADO' as const,
              paidAmountUSD: resolvedNetUSD,
              paidAmountBs: round2(resolvedNetUSD * rate),
            }
          : {}),
      });

      if (isMlChannel && resolvedNetUSD > 0) {
        const mlNote = `Pago neto MercadoLibre · Total venta ${formatUSD(parsedCost)} · Comisión ML ${formatUSD(resolvedCommUSD)}`;
        if (existingTreasuryPay?.treasuryMovementId) {
          const existingMov = treasuryMovements.find(
            (m) => m.id === existingTreasuryPay.treasuryMovementId
          );
          const targetAccId =
            selectedMlAccount?.id ||
            existingTreasuryPay.treasuryAccountId ||
            existingMov?.accountId;
          const prevAmt = Number(existingTreasuryPay.amountUSD) || 0;
          const prevAccId = existingTreasuryPay.treasuryAccountId || existingMov?.accountId;
          const prevNote = existingMov?.notes || '';
          if (
            targetAccId &&
            (Math.abs(prevAmt - resolvedNetUSD) > 0.009 ||
              targetAccId !== prevAccId ||
              prevNote !== mlNote)
          ) {
            const targetAcc =
              selectedMlAccount || treasuryAccounts.find((a) => a.id === targetAccId);
            const isBsAcc = targetAcc?.currency === 'BS';
            updateTreasuryMovement(existingTreasuryPay.treasuryMovementId, {
              date: existingMov?.date || new Date().toISOString().slice(0, 10),
              type: existingMov?.type || 'INGRESO',
              accountId: targetAccId,
              category: existingMov?.category || 'Venta de Taller / Forros',
              description:
                existingMov?.description ||
                `Orden Forro #${editingOrder.orderNumber} (MercadoLibre)`,
              amountInput: isBsAcc ? round2(resolvedNetUSD * rate) : resolvedNetUSD,
              inputCurrency: isBsAcc ? 'BS' : 'USD',
              bcvRate: rate,
              reference: existingMov?.reference,
              notes: mlNote,
              incomeSource: existingMov?.incomeSource,
              counterpartyAccountName: existingMov?.counterpartyAccountName,
            });
          }
          showToast(
            `✓ Orden #${editingOrder.orderNumber} actualizada (Tesorería: ${selectedMlAccount?.name || existingMov?.accountName || 'cuenta actual'}).`
          );
        } else {
          recordServiceOrderPayment(editingOrder.id, {
            amountUSD: resolvedNetUSD,
            amountBs: round2(resolvedNetUSD * rate),
            paymentMethod: mlMethodMeta.paymentMethod,
            pagoMovilAccount: mlMethodMeta.pagoMovilAccount,
            explicitTreasuryAccountId: selectedMlAccount?.id,
            markAsFullPayment: true,
            syncToTreasury: true,
            notes: mlNote,
          });
          showToast(
            `✓ Orden #${editingOrder.orderNumber} actualizada y sumada a Tesorería (${selectedMlAccount?.name || 'cuenta'}).`
          );
        }
      } else {
        showToast(`✓ Orden de Solo Forro #${editingOrder.orderNumber} actualizada.`);
      }
    } else {
      const created = createServiceOrder({
        entryType: 'FORRO',
        customerId: selectedCustomerId || '',
        customerName: cleanName,
        customerPhone: customerPhone.trim() || 'N/A',
        customerDocument: cleanDoc || undefined,
        motorcycle: {
          plate: 'FORRO',
          brand: SEAT_COVER_CHANNEL_LABELS[purchaseChannel],
          model: cleanModel,
          color: coverColorMaterial.trim() || 'Estándar',
          mileage: 0,
        },
        serviceType: 'Tapicería y Asientos',
        fuelLevel: 'Vacío',
        reportedIssue: reportedIssueSummary,
        coverProduction: draftCoverData,
        coverFabricationLabor: builtCoverLabor,
        partsUsed: [],
        laborCost: parsedCost,
        servicesList: [
          {
            id: `srv-forro-${Date.now()}`,
            name: `Fabricación Solo Forro (${cleanModel})`,
            cost: parsedCost,
            technician: matchedTech?.name,
            technicianId: matchedTech?.id,
          },
        ],
        totalCost: parsedCost,
        status: mappedStatus,
        assignedTechnician: matchedTech?.name || undefined,
        assignedTechnicianId: matchedTech?.id || undefined,
        assignedTechnicianPhone: matchedTech?.phone || undefined,
        notes: notes.trim() || undefined,
        ...(isMlChannel && resolvedNetUSD > 0
          ? {
              initialPayment: {
                mode: 'PAGADO' as const,
                amountUSD: resolvedNetUSD,
                amountBs: round2(resolvedNetUSD * rate),
                paymentMethod: mlMethodMeta.paymentMethod,
                pagoMovilAccount: mlMethodMeta.pagoMovilAccount,
                explicitTreasuryAccountId: selectedMlAccount?.id,
                syncToTreasury: true,
                notes: `Pago neto MercadoLibre · Total venta ${formatUSD(parsedCost)} · Comisión ML ${formatUSD(resolvedCommUSD)}`,
              },
            }
          : {}),
      });
      showToast(
        isMlChannel && resolvedNetUSD > 0
          ? `✓ Orden #${created.orderNumber} creada y sumada a Tesorería (${formatUSD(resolvedNetUSD)} en ${selectedMlAccount?.name || 'cuenta'}).`
          : `✓ Orden de Solo Forro #${created.orderNumber} creada.`
      );
    }

    setIsModalOpen(false);
    resetForm();
  };

  // One-click stage toggle on existing order cards
  const handleToggleStage = (
    order: ServiceOrder,
    step: 'CUT' | 'SEWN' | 'DELIVERED'
  ) => {
    const now = new Date().toISOString();
    const prev: SeatCoverProductionData = order.coverProduction || {
      purchaseChannel: 'MERCADOLIBRE',
      deliveryMode: 'ENVIO',
      stage: 'RECIBIDO',
      coverModel: order.motorcycle?.model || '',
    };

    let next: SeatCoverProductionData = { ...prev };

    if (step === 'CUT') {
      const nextVal = !prev.isCut;
      next.isCut = nextVal;
      next.cutAt = nextVal ? prev.cutAt || now : undefined;
      if (!nextVal) {
        next.isSewn = false;
        next.sewnAt = undefined;
        next.isDeliveredToAgency = false;
        next.deliveredToAgencyAt = undefined;
        next.isDeliveredToCustomer = false;
        next.deliveredToCustomerAt = undefined;
      }
    } else if (step === 'SEWN') {
      const nextVal = !prev.isSewn;
      next.isSewn = nextVal;
      next.sewnAt = nextVal ? prev.sewnAt || now : undefined;
      if (nextVal && !prev.isCut) {
        next.isCut = true;
        next.cutAt = prev.cutAt || now;
      }
      if (!nextVal) {
        next.isDeliveredToAgency = false;
        next.deliveredToAgencyAt = undefined;
        next.isDeliveredToCustomer = false;
        next.deliveredToCustomerAt = undefined;
      }
    } else if (step === 'DELIVERED') {
      if (prev.deliveryMode === 'ENVIO') {
        const nextVal = !prev.isDeliveredToAgency;
        next.isDeliveredToAgency = nextVal;
        next.deliveredToAgencyAt = nextVal ? prev.deliveredToAgencyAt || now : undefined;
        if (nextVal) {
          if (!prev.isCut) {
            next.isCut = true;
            next.cutAt = prev.cutAt || now;
          }
          if (!prev.isSewn) {
            next.isSewn = true;
            next.sewnAt = prev.sewnAt || now;
          }
          // If marking delivered to agency and no guide photo or tracking link yet, open quick shipping panel
          if (!prev.shippingGuidePhoto && !prev.shippingTrackingUrl) {
            openQuickShippingEditor(order);
          }
        }
      } else {
        const nextVal = !prev.isDeliveredToCustomer;
        next.isDeliveredToCustomer = nextVal;
        next.deliveredToCustomerAt = nextVal ? prev.deliveredToCustomerAt || now : undefined;
        if (nextVal) {
          if (!prev.isCut) {
            next.isCut = true;
            next.cutAt = prev.cutAt || now;
          }
          if (!prev.isSewn) {
            next.isSewn = true;
            next.sewnAt = prev.sewnAt || now;
          }
        }
      }
    }

    const nextStage = deriveSeatCoverStage(next);
    next.stage = nextStage;
    const mappedStatus = mapSeatCoverStageToOrderStatus(nextStage);

    updateServiceOrder(order.id, {
      coverProduction: next,
      status: mappedStatus,
    });
  };

  const openQuickShippingEditor = (order: ServiceOrder) => {
    const cp = order.coverProduction;
    setQuickShippingOrderId(order.id);
    setQuickAgency(cp?.shippingAgency || 'MRW');
    setQuickCityState(cp?.shippingCityState || '');
    setQuickGuideNumber(cp?.shippingGuideNumber || '');
    setQuickGuidePhoto(cp?.shippingGuidePhoto || '');
    setQuickTrackingUrl(
      sanitizeShippingTrackingUrl(cp?.shippingTrackingUrl, zoomDefaultUrl)
    );
  };

  const handleQuickUploadGuidePhoto = async (order: ServiceOrder, file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/') && !isPdfFile(file)) {
      showToast('Solo se aceptan imágenes (JPG, PNG, WebP) o archivos PDF.');
      return;
    }
    const uploadingPdf = isPdfFile(file);
    setQuickUploadingOrderId(order.id);
    setExtractingOrderId(order.id);
    try {
      const [uploadRes, extractRes] = await Promise.allSettled([
        uploadImageOrPdfToGoogleDrive(
          file,
          'service-orders',
          `forro_${order.orderNumber || order.id}_guia`,
          1280,
          0.84
        ),
        extractShippingGuideFromFile(file),
      ]);

      if (uploadRes.status !== 'fulfilled') {
        throw uploadRes.reason;
      }

      const url = uploadRes.value;
      const extracted = extractRes.status === 'fulfilled' ? extractRes.value : null;

      const prev: SeatCoverProductionData = order.coverProduction || {
        purchaseChannel: 'MERCADOLIBRE',
        deliveryMode: 'ENVIO',
        stage: 'RECIBIDO',
      };

      const matchedPreset = extracted?.agency ? findPresetForAgency(extracted.agency) : null;
      const resolvedAgency =
        matchedPreset?.name || extracted?.agency || prev.shippingAgency || 'MRW';
      const resolvedGuideNumber = extracted?.guideNumber || prev.shippingGuideNumber;
      const resolvedCity = prev.shippingCityState || extracted?.destination || undefined;
      const resolvedTracking =
        matchedPreset && isKnownPresetUrl(prev.shippingTrackingUrl || '')
          ? matchedPreset.trackingBaseUrl
          : prev.shippingTrackingUrl;

      if (quickShippingOrderId === order.id) {
        setQuickGuidePhoto(url);
        if (resolvedGuideNumber) setQuickGuideNumber(resolvedGuideNumber);
        if (resolvedAgency) setQuickAgency(resolvedAgency);
        if (resolvedCity) setQuickCityState(resolvedCity);
        if (resolvedTracking) setQuickTrackingUrl(resolvedTracking);
      }

      const updatedCp: SeatCoverProductionData = {
        ...prev,
        deliveryMode: 'ENVIO',
        shippingGuidePhoto: url,
        shippingAgency: resolvedAgency,
        shippingGuideNumber: resolvedGuideNumber || undefined,
        shippingCityState: resolvedCity,
        shippingTrackingUrl: resolvedTracking,
        shipmentTracking: {
          ...(prev.shipmentTracking || {
            agency: resolvedAgency,
            guideNumber: resolvedGuideNumber || '',
            status: prev.isDeliveredToAgency ? 'DESPACHADO' : 'RECIBIDO_TALLER',
          }),
          agency: resolvedAgency,
          guideNumber: resolvedGuideNumber || prev.shipmentTracking?.guideNumber || '',
          trackingUrl: resolvedTracking || prev.shipmentTracking?.trackingUrl,
          updatedAt: new Date().toISOString(),
        },
      };
      updateServiceOrder(order.id, { coverProduction: updatedCp });

      if (extracted?.guideNumber) {
        showToast(
          `✓ ${uploadingPdf ? 'Guía PDF' : 'Foto'} guardada · N° de guía extraído: ${extracted.guideNumber}`
        );
      } else {
        showToast(
          uploadingPdf
            ? `✓ Guía PDF guardada para la orden #${order.orderNumber}`
            : `✓ Foto de guía guardada para la orden #${order.orderNumber}`
        );
      }
    } catch (err: any) {
      showToast(
        err?.message ||
          'Error subiendo guía a Drive. Puedes pegar el enlace directo de la foto o PDF.'
      );
    } finally {
      setQuickUploadingOrderId(null);
      setExtractingOrderId(null);
    }
  };

  const handleExtractGuideFromExistingOrder = async (order: ServiceOrder) => {
    const guideUrl = order.coverProduction?.shippingGuidePhoto;
    if (!guideUrl) return;
    setExtractingOrderId(order.id);
    try {
      const extracted = await extractShippingGuideFromUrl(guideUrl);
      if (!extracted.guideNumber) {
        showToast(
          `No se detectó un número de guía legible en #${order.orderNumber}. Puedes escribirlo en "Guía y Link de Rastreo".`
        );
        return;
      }
      const prev: SeatCoverProductionData = order.coverProduction || {
        purchaseChannel: 'MERCADOLIBRE',
        deliveryMode: 'ENVIO',
        stage: 'RECIBIDO',
      };
      const matchedPreset = extracted.agency ? findPresetForAgency(extracted.agency) : null;
      const resolvedAgency =
        matchedPreset?.name || extracted.agency || prev.shippingAgency || 'MRW';
      const resolvedTracking =
        matchedPreset && isKnownPresetUrl(prev.shippingTrackingUrl || '')
          ? matchedPreset.trackingBaseUrl
          : prev.shippingTrackingUrl;

      const updatedCp: SeatCoverProductionData = {
        ...prev,
        shippingGuideNumber: extracted.guideNumber,
        shippingAgency: resolvedAgency,
        shippingCityState: prev.shippingCityState || extracted.destination || undefined,
        shippingTrackingUrl: resolvedTracking,
        shipmentTracking: {
          ...(prev.shipmentTracking || {
            agency: resolvedAgency,
            guideNumber: extracted.guideNumber,
            status: prev.isDeliveredToAgency ? 'DESPACHADO' : 'RECIBIDO_TALLER',
          }),
          agency: resolvedAgency,
          guideNumber: extracted.guideNumber,
          trackingUrl: resolvedTracking || prev.shipmentTracking?.trackingUrl,
          updatedAt: new Date().toISOString(),
        },
      };
      updateServiceOrder(order.id, { coverProduction: updatedCp });

      if (quickShippingOrderId === order.id) {
        setQuickGuideNumber(extracted.guideNumber);
        setQuickAgency(resolvedAgency);
        if (updatedCp.shippingCityState) setQuickCityState(updatedCp.shippingCityState);
        if (resolvedTracking) setQuickTrackingUrl(resolvedTracking);
      }
      showToast(`✓ N° de guía extraído del PDF en #${order.orderNumber}: ${extracted.guideNumber}`);
    } catch (err: any) {
      showToast(
        err?.message ||
          'No se pudo leer el PDF para extraer la guía. Puedes escribirla en "Guía y Link de Rastreo".'
      );
    } finally {
      setExtractingOrderId(null);
    }
  };

  const handleSaveQuickShipping = (order: ServiceOrder) => {
    const now = new Date().toISOString();
    const prev: SeatCoverProductionData = order.coverProduction || {
      purchaseChannel: 'MERCADOLIBRE',
      deliveryMode: 'ENVIO',
      stage: 'RECIBIDO',
    };
    const nextCp: SeatCoverProductionData = {
      ...prev,
      deliveryMode: 'ENVIO',
      shippingAgency: quickAgency.trim() || 'MRW',
      shippingCityState: quickCityState.trim() || undefined,
      shippingGuideNumber: quickGuideNumber.trim() || undefined,
      shippingGuidePhoto: quickGuidePhoto.trim()
        ? normalizeGuideAttachmentUrl(quickGuidePhoto.trim())
        : undefined,
      shippingTrackingUrl: quickTrackingUrl.trim()
        ? normalizeTrackingUrl(quickTrackingUrl)
        : undefined,
      isCut: true,
      cutAt: prev.cutAt || now,
      isSewn: true,
      sewnAt: prev.sewnAt || now,
      isDeliveredToAgency: true,
      deliveredToAgencyAt: prev.deliveredToAgencyAt || now,
      shipmentTracking: {
        agency: (quickAgency.trim() || 'MRW').toUpperCase(),
        guideNumber: quickGuideNumber.trim(),
        status:
          prev.shipmentTracking?.status && prev.shipmentTracking.status !== 'RECIBIDO_TALLER'
            ? prev.shipmentTracking.status
            : 'DESPACHADO',
        trackingUrl: quickTrackingUrl.trim()
          ? normalizeTrackingUrl(quickTrackingUrl)
          : prev.shipmentTracking?.trackingUrl,
        updatedAt: now,
        statusHistory: {
          ...(prev.shipmentTracking?.statusHistory || {}),
          DESPACHADO: prev.shipmentTracking?.statusHistory?.DESPACHADO || now,
        },
      },
    };
    nextCp.stage = deriveSeatCoverStage(nextCp);
    updateServiceOrder(order.id, {
      coverProduction: nextCp,
      status: mapSeatCoverStageToOrderStatus(nextCp.stage),
    });
    setQuickShippingOrderId(null);
    showToast(`✓ Datos de envío y rastreo guardados en #${order.orderNumber}`);
  };

  const handleSaveCoverShipmentTracking = (
    order: ServiceOrder,
    tracking: ShipmentTrackingInfo
  ) => {
    const now = new Date().toISOString();
    const prev: SeatCoverProductionData = order.coverProduction || {
      purchaseChannel: 'MERCADOLIBRE',
      deliveryMode: 'ENVIO',
      stage: 'RECIBIDO',
    };
    const isPastTaller = tracking.status !== 'RECIBIDO_TALLER';
    const nextCp: SeatCoverProductionData = {
      ...prev,
      deliveryMode: 'ENVIO',
      shippingAgency: tracking.agency || prev.shippingAgency || 'ZOOM',
      shippingGuideNumber: tracking.guideNumber || undefined,
      shippingTrackingUrl: tracking.trackingUrl || prev.shippingTrackingUrl,
      shipmentTracking: tracking,
      isCut: isPastTaller ? true : prev.isCut,
      cutAt: isPastTaller ? prev.cutAt || now : prev.cutAt,
      isSewn: isPastTaller ? true : prev.isSewn,
      sewnAt: isPastTaller ? prev.sewnAt || now : prev.sewnAt,
      isDeliveredToAgency: isPastTaller ? true : prev.isDeliveredToAgency,
      deliveredToAgencyAt: isPastTaller ? prev.deliveredToAgencyAt || now : prev.deliveredToAgencyAt,
    };
    nextCp.stage = deriveSeatCoverStage(nextCp);
    updateServiceOrder(order.id, {
      coverProduction: nextCp,
      status: mapSeatCoverStageToOrderStatus(nextCp.stage),
    });
    showToast(`✓ Seguimiento de envío actualizado en #${order.orderNumber}`);
  };

  const handleNotifyCustomerWhatsApp = (order: ServiceOrder) => {
    const cp = order.coverProduction;
    const stage = deriveSeatCoverStage(cp);
    const stageLabel =
      stage === 'ENTREGADO_AGENCIA'
        ? `Entregado en agencia de envíos (${cp?.shippingAgency || 'Agencia'})`
        : stage === 'ENTREGADO_CLIENTE'
        ? 'Entregado'
        : stage === 'COSIDO'
        ? 'Cosido y listo para despacho / retiro'
        : stage === 'CORTADO'
        ? 'Cortado (pasando a costura)'
        : 'Recibido en tapicería';

    const brandName = (settings.commercialName || settings.name || 'Servimotos Cristo Centro').trim();
    const lines = [
      `*${brandName}*`,
      `Forro de Asiento #${order.orderNumber}`,
      ``,
      `• Modelo: ${cp?.coverModel || order.motorcycle?.model || 'Forro de asiento'}${
        cp?.coverColorMaterial ? ` (${cp.coverColorMaterial})` : ''
      }`,
      `• Progreso: ${stageLabel}`,
      `• Cortado: ${cp?.isCut ? 'Sí' : 'Pendiente'}`,
      `• Cosido: ${cp?.isSewn ? 'Sí' : 'Pendiente'}`,
    ];

    if (cp?.deliveryMode === 'ENVIO') {
      lines.push(
        `• Agencia: ${cp?.isDeliveredToAgency ? `Entregado (${cp.shippingAgency || 'Agencia'})` : 'Pendiente'}`
      );
      if (cp?.shippingGuideNumber) {
        lines.push(`• Guía: ${cp.shippingGuideNumber}`);
      }
      if (cp?.shippingTrackingUrl) {
        lines.push(
          `• Rastreo: ${sanitizeShippingTrackingUrl(cp.shippingTrackingUrl, zoomDefaultUrl)}`
        );
      }
    }

    lines.push(``);
    if (order.customerDocument) {
      lines.push(`Consulta tu progreso con tu cédula: ${order.customerDocument}`);
    }
    lines.push(`Catálogo: https://www.motocristoc.com/`);

    const message = lines.join('\n');
    const url = `https://api.whatsapp.com/send?phone=${sanitizePhone(
      order.customerPhone
    )}&text=${encodeURIComponent(message)}`;

    setWhatsappModalData({
      title: `Progreso de Forro #${order.orderNumber} - ${order.customerName}`,
      message,
      url,
      phone: order.customerPhone,
      recipientName: order.customerName,
    });
  };

  // KPI metrics
  const stats = useMemo(() => {
    let porCortar = 0;
    let cortados = 0;
    let cosidos = 0;
    let entregados = 0;
    coverOrders.forEach((o) => {
      const st = deriveSeatCoverStage(o.coverProduction);
      if (st === 'RECIBIDO') porCortar++;
      else if (st === 'CORTADO') cortados++;
      else if (st === 'COSIDO') cosidos++;
      else entregados++;
    });
    return {
      total: coverOrders.length,
      porCortar,
      cortados,
      cosidos,
      entregados,
    };
  }, [coverOrders]);

  // Filtered list
  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    return coverOrders.filter((order) => {
      const cp = order.coverProduction;
      const stage = deriveSeatCoverStage(cp);

      if (channelFilter !== 'ALL' && (cp?.purchaseChannel || 'MERCADOLIBRE') !== channelFilter) {
        return false;
      }
      if (stageFilter === 'POR_CORTAR' && stage !== 'RECIBIDO') return false;
      if (stageFilter === 'CORTADO' && stage !== 'CORTADO') return false;
      if (stageFilter === 'COSIDO' && stage !== 'COSIDO') return false;
      if (
        stageFilter === 'ENTREGADO' &&
        stage !== 'ENTREGADO_AGENCIA' &&
        stage !== 'ENTREGADO_CLIENTE'
      ) {
        return false;
      }

      if (q) {
        const hay = [
          order.orderNumber,
          order.customerName,
          order.customerDocument || '',
          order.customerPhone || '',
          cp?.coverModel || '',
          cp?.coverColorMaterial || '',
          cp?.shippingAgency || '',
          cp?.shippingGuideNumber || '',
          cp?.shippingCityState || '',
        ]
          .join(' ')
          .toLowerCase();
        const docDigits = (order.customerDocument || '').replace(/\D/g, '');
        if (!hay.includes(q) && !(digits.length >= 3 && docDigits.includes(digits))) {
          return false;
        }
      }
      return true;
    });
  }, [coverOrders, searchTerm, channelFilter, stageFilter]);

  return (
    <div className="space-y-5">
      {/* Toast */}
      {toastMsg && (
        <div className="bg-emerald-500 text-slate-950 font-bold px-4 py-2.5 rounded-xl shadow-xs flex items-center justify-between text-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="p-1 hover:bg-emerald-600/20 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Banner + KPIs */}
      <div className="bg-gradient-to-r from-purple-950 via-slate-900 to-indigo-950 text-white rounded-2xl p-5 border border-purple-800/60 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-purple-300">
              <Scissors className="w-3.5 h-3.5" />
              <span>Fabricación Exclusiva de Forros</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold font-display mt-0.5">
              Control de Fabricación: Solo Forro y Envíos
            </h2>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl">
              Registra el cliente con su cédula y el canal de compra (MercadoLibre, Tienda Física o Tienda Online), marca cada avance (Cortado, Cosido, Entregado en Agencia) y sube la foto de la guía con el link de rastreo para que tu cliente lo consulte desde la tienda online.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenAgencyLinksModal}
              className="px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 font-bold text-xs rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
              title="Configurar los links de rastreo predeterminados de ZOOM, MRW, TEALCA, Domesa, etc."
            >
              <Settings2 className="w-4 h-4 text-amber-300" />
              <span>Links de Agencias</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs rounded-xl shadow-sm transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva Orden Solo Forro</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-4">
          <button
            type="button"
            onClick={() => setStageFilter('ALL')}
            className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
              stageFilter === 'ALL'
                ? 'bg-white/15 border-purple-400'
                : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
          >
            <span className="text-[10px] uppercase tracking-wider text-purple-200 font-bold block">
              Total Forros
            </span>
            <span className="text-xl font-extrabold font-mono text-white">{stats.total}</span>
          </button>
          <button
            type="button"
            onClick={() => setStageFilter('POR_CORTAR')}
            className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
              stageFilter === 'POR_CORTAR'
                ? 'bg-amber-500/25 border-amber-400'
                : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
          >
            <span className="text-[10px] uppercase tracking-wider text-amber-200 font-bold block">
              Por Cortar
            </span>
            <span className="text-xl font-extrabold font-mono text-amber-300">
              {stats.porCortar}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setStageFilter('CORTADO')}
            className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
              stageFilter === 'CORTADO'
                ? 'bg-sky-500/25 border-sky-400'
                : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
          >
            <span className="text-[10px] uppercase tracking-wider text-sky-200 font-bold block">
              Cortados
            </span>
            <span className="text-xl font-extrabold font-mono text-sky-300">
              {stats.cortados}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setStageFilter('COSIDO')}
            className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
              stageFilter === 'COSIDO'
                ? 'bg-purple-500/25 border-purple-400'
                : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
          >
            <span className="text-[10px] uppercase tracking-wider text-purple-200 font-bold block">
              Cosidos / Listos
            </span>
            <span className="text-xl font-extrabold font-mono text-purple-200">
              {stats.cosidos}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setStageFilter('ENTREGADO')}
            className={`text-left rounded-xl p-3 border transition-colors cursor-pointer col-span-2 sm:col-span-1 ${
              stageFilter === 'ENTREGADO'
                ? 'bg-emerald-500/25 border-emerald-400'
                : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
          >
            <span className="text-[10px] uppercase tracking-wider text-emerald-200 font-bold block">
              En Agencia / Entreg.
            </span>
            <span className="text-xl font-extrabold font-mono text-emerald-300">
              {stats.entregados}
            </span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por cliente, cédula, modelo de forro, nº guía o nº orden..."
            className="w-full pl-10 pr-4 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:border-purple-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: 'Todos los canales' },
              { id: 'MERCADOLIBRE', label: 'MercadoLibre' },
              { id: 'TIENDA_FISICA', label: 'Tienda Física' },
              { id: 'TIENDA_ONLINE', label: 'Tienda Online' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setChannelFilter(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                channelFilter === opt.id
                  ? 'bg-purple-700 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto mb-3">
            <Scissors className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            {coverOrders.length === 0
              ? 'Aún no hay órdenes de Solo Forro registradas'
              : 'No se encontraron forros con esos filtros'}
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Crea tu primera orden de fabricación de solo forro para llevar el control de corte, costura, guía de envío y permitir que el cliente consulte su progreso con su cédula en la tienda online.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Crear Orden Solo Forro</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredOrders.map((order) => {
            const cp = order.coverProduction || {
              purchaseChannel: 'MERCADOLIBRE' as SeatCoverPurchaseChannel,
              deliveryMode: 'ENVIO' as SeatCoverDeliveryMode,
              stage: 'RECIBIDO' as const,
            };
            const channelMeta =
              CHANNEL_BADGE_STYLES[cp.purchaseChannel || 'MERCADOLIBRE'] ||
              CHANNEL_BADGE_STYLES.MERCADOLIBRE;
            const isShipping = cp.deliveryMode !== 'RETIRO_TIENDA';
            const isDeliveredFinal = isShipping
              ? Boolean(cp.isDeliveredToAgency)
              : Boolean(cp.isDeliveredToCustomer);
            const isQuickOpen = quickShippingOrderId === order.id;

            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden hover:border-purple-300 transition-colors"
              >
                {/* Card Header */}
                <div className="px-4 py-3.5 bg-slate-50/80 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-extrabold text-xs text-purple-800 bg-purple-100 border border-purple-200 px-2 py-0.5 rounded-md">
                        {order.orderNumber}
                      </span>

                      {order.sourceInvoiceNumber && (
                        <span
                          className="font-mono font-bold text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md"
                          title="Orden enviada automáticamente desde Punto de Venta"
                        >
                          POS · {order.sourceInvoiceNumber}
                        </span>
                      )}

                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-md border ${channelMeta.bg}`}
                      >
                        {channelMeta.icon === 'ml' && <ShoppingBag className="w-3 h-3" />}
                        {channelMeta.icon === 'fisica' && <Store className="w-3 h-3" />}
                        {channelMeta.icon === 'online' && <Globe className="w-3 h-3" />}
                        <span>{channelMeta.label}</span>
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                          isShipping
                            ? 'bg-sky-50 text-sky-900 border-sky-200'
                            : 'bg-amber-50 text-amber-900 border-amber-200'
                        }`}
                      >
                        {isShipping ? (
                          <>
                            <Truck className="w-3 h-3 text-sky-600" />
                            <span>Con Envío{cp.shippingAgency ? ` · ${cp.shippingAgency}` : ''}</span>
                          </>
                        ) : (
                          <>
                            <Store className="w-3 h-3 text-amber-600" />
                            <span>Retiro en Tienda</span>
                          </>
                        )}
                      </span>

                      <span className="text-[11px] text-slate-400 font-mono">
                        {new Date(order.createdAt).toLocaleDateString('es-VE', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                      </span>

                      {cp.purchaseChannel === 'MERCADOLIBRE' &&
                        (cp.mercadolibreNetUSD !== undefined ||
                          cp.mercadolibreCommissionUSD !== undefined ||
                          cp.mercadolibreTreasuryAccountName) && (
                          <span className="inline-flex flex-wrap items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 border border-amber-300 text-amber-950">
                            <span>
                              Negocio: <span className="font-mono">{formatUSD(cp.mercadolibreNetUSD ?? order.totalCost)}</span>
                            </span>
                            {(cp.mercadolibreCommissionUSD || 0) > 0 && (
                              <span className="text-rose-700">
                                · Comisión ML: <span className="font-mono">{formatUSD(cp.mercadolibreCommissionUSD || 0)}</span>
                              </span>
                            )}
                            {cp.mercadolibreTreasuryAccountName && (
                              <span className="text-emerald-800">
                                · Tesorería: {cp.mercadolibreTreasuryAccountName}
                              </span>
                            )}
                          </span>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="font-extrabold text-slate-950 text-sm inline-flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        {order.customerName}
                      </span>
                      {order.customerDocument ? (
                        <span className="font-mono font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded text-[11px] inline-flex items-center gap-1">
                          <IdCard className="w-3 h-3 text-indigo-600" />
                          C.I.: {order.customerDocument}
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                          Sin cédula (agrégala para consulta online)
                        </span>
                      )}
                      {order.customerPhone && order.customerPhone !== 'N/A' && (
                        <span className="font-mono text-slate-600 text-[11px] inline-flex items-center gap-1">
                          <Phone className="w-3 h-3 text-slate-400" />
                          {order.customerPhone}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Actions & Amount */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {order.totalCost > 0 && (
                      <div className="text-right pr-2 border-r border-slate-200">
                        <span className="text-xs font-extrabold font-mono text-slate-950 block leading-none">
                          {formatUSD(order.totalCost)}
                        </span>
                        <span className="text-[10px] font-semibold font-mono text-emerald-700 block mt-0.5">
                          {formatBs(order.totalCost * (order.bcvRate || rate))}
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => handleNotifyCustomerWhatsApp(order)}
                      className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      title="Enviar progreso y link de rastreo por WhatsApp"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">WhatsApp</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(order)}
                      className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>

                    {confirmDeleteOrderId === order.id ? (
                      <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-300 rounded-lg px-2 py-1">
                        <span className="text-[11px] font-bold text-rose-800">¿Borrar?</span>
                        <button
                          type="button"
                          onClick={() => {
                            deleteServiceOrder(order.id, false);
                            setConfirmDeleteOrderId(null);
                            showToast(`Orden #${order.orderNumber} eliminada.`);
                          }}
                          className="px-2 py-0.5 bg-rose-600 text-white rounded text-[11px] font-bold cursor-pointer"
                        >
                          Sí
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOrderId(null)}
                          className="px-2 py-0.5 bg-white text-slate-700 border border-slate-200 rounded text-[11px] font-semibold cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOrderId(order.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        title="Eliminar orden"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Card Body: Model + Interactive Progress Steps + Shipping Guide */}
                <div className="p-4 space-y-4">
                  {/* Cover Model Details */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">
                        Forro: {cp.coverModel || order.motorcycle?.model || 'Sin modelo'}
                      </span>
                      {(cp.quantity || 1) > 1 && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono font-bold text-[11px]">
                          x{cp.quantity} uds
                        </span>
                      )}
                      {cp.coverColorMaterial && (
                        <span className="text-slate-600 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded text-[11px]">
                          {cp.coverColorMaterial}
                        </span>
                      )}
                      {order.assignedTechnician && (
                        <span className="text-[11px] text-purple-700 font-semibold">
                          Tapicero: {order.assignedTechnician}
                        </span>
                      )}
                    </div>
                    {order.notes && (
                      <span className="text-[11px] text-slate-500 italic">{order.notes}</span>
                    )}
                  </div>

                  {/* Cortador, Cosedor y Costo del Forro */}
                  {order.coverFabricationLabor ? (
                    <SeatCoverLaborSummaryBadge
                      labor={order.coverFabricationLabor}
                      bcvRate={rate}
                      coverSalePriceUSD={order.totalCost}
                      onEditClick={() => openEditModal(order)}
                    />
                  ) : (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-dashed border-amber-300 bg-amber-50/40 text-xs">
                      <span className="text-amber-900 font-semibold flex items-center gap-1.5">
                        <Scissors className="w-3.5 h-3.5 text-amber-600" />
                        Sin cortador / cosedor asignado en el costo del forro
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditModal(order)}
                        className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
                      >
                        Asignar corte y costura
                      </button>
                    </div>
                  )}

                  {/* Interactive 3-Step Production Checklist (1-click toggle) */}
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-2">
                      Progreso del Trabajo (haz clic en cada etapa para marcarla como lista)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {/* Step 1: Cortado */}
                      <button
                        type="button"
                        onClick={() => handleToggleStage(order, 'CUT')}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          cp.isCut
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-950 shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-purple-300 hover:bg-purple-50/40'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {cp.isCut ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                          ) : (
                            <Circle className="w-5 h-5 text-slate-300 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <span className="text-xs font-extrabold block">1. Cortado</span>
                            <span className="text-[10px] text-slate-500 block truncate">
                              {cp.isCut
                                ? cp.cutAt
                                  ? `Listo · ${formatShortDateTime(cp.cutAt)}`
                                  : 'Completado'
                                : 'Pendiente por cortar'}
                            </span>
                          </div>
                        </div>
                        <Scissors
                          className={`w-4 h-4 shrink-0 ${
                            cp.isCut ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                        />
                      </button>

                      {/* Step 2: Cosido */}
                      <button
                        type="button"
                        onClick={() => handleToggleStage(order, 'SEWN')}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          cp.isSewn
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-950 shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-purple-300 hover:bg-purple-50/40'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {cp.isSewn ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                          ) : (
                            <Circle className="w-5 h-5 text-slate-300 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <span className="text-xs font-extrabold block">2. Cosido</span>
                            <span className="text-[10px] text-slate-500 block truncate">
                              {cp.isSewn
                                ? cp.sewnAt
                                  ? `Listo · ${formatShortDateTime(cp.sewnAt)}`
                                  : 'Completado'
                                : 'Pendiente por coser'}
                            </span>
                          </div>
                        </div>
                        <Sparkles
                          className={`w-4 h-4 shrink-0 ${
                            cp.isSewn ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                        />
                      </button>

                      {/* Step 3: Entregado en Agencia / Entregado al Cliente */}
                      <button
                        type="button"
                        onClick={() => handleToggleStage(order, 'DELIVERED')}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          isDeliveredFinal
                            ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-sky-400 hover:bg-sky-50/50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isDeliveredFinal ? (
                            <CheckCircle2 className="w-5 h-5 text-white shrink-0" />
                          ) : (
                            <Circle className="w-5 h-5 text-slate-300 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <span className="text-xs font-extrabold block">
                              {isShipping ? '3. Entregado en Agencia' : '3. Entregado al Cliente'}
                            </span>
                            <span
                              className={`text-[10px] block truncate ${
                                isDeliveredFinal ? 'text-emerald-100' : 'text-slate-500'
                              }`}
                            >
                              {isDeliveredFinal
                                ? formatShortDateTime(
                                    isShipping ? cp.deliveredToAgencyAt : cp.deliveredToCustomerAt
                                  ) || 'Completado'
                                : isShipping
                                ? 'Pendiente llevar a agencia'
                                : 'Pendiente retiro en tienda'}
                            </span>
                          </div>
                        </div>
                        {isShipping ? (
                          <Truck
                            className={`w-4 h-4 shrink-0 ${
                              isDeliveredFinal ? 'text-white' : 'text-slate-400'
                            }`}
                          />
                        ) : (
                          <PackageCheck
                            className={`w-4 h-4 shrink-0 ${
                              isDeliveredFinal ? 'text-white' : 'text-slate-400'
                            }`}
                          />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Shipping Guide Photo & Tracking Link Section (when Con Envío) */}
                  {isShipping && (
                    <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3.5 space-y-3">
                      <ShipmentTrackingEditor
                        tracking={
                          cp.shipmentTracking || {
                            agency: cp.shippingAgency || 'ZOOM',
                            guideNumber: cp.shippingGuideNumber || '',
                            status: cp.isDeliveredToAgency ? 'DESPACHADO' : 'RECIBIDO_TALLER',
                            trackingUrl: cp.shippingTrackingUrl,
                            updatedAt: cp.deliveredToAgencyAt || order.updatedAt,
                          }
                        }
                        defaultAgency={cp.shippingAgency || 'ZOOM'}
                        defaultGuideNumber={cp.shippingGuideNumber || ''}
                        defaultTrackingUrl={cp.shippingTrackingUrl || ''}
                        agencyPresets={agencyPresets}
                        onSave={(nextTracking) =>
                          handleSaveCoverShipmentTracking(order, nextTracking)
                        }
                        title={`Seguimiento de Envío · Orden #${order.orderNumber}`}
                        compact
                      />

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-sky-200/80">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-extrabold text-sky-950 inline-flex items-center gap-1.5">
                            <Truck className="w-4 h-4 text-sky-600" />
                            <span>Comprobante / PDF de Guía · {cp.shippingAgency || 'Agencia por definir'}</span>
                          </span>
                          {cp.shippingCityState && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-600">
                              <MapPin className="w-3 h-3 text-slate-400" />
                              {cp.shippingCityState}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <label className="px-2.5 py-1.5 bg-white hover:bg-sky-100 text-sky-900 border border-sky-300 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer">
                            {quickUploadingOrderId === order.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Camera className="w-3.5 h-3.5 text-sky-600" />
                            )}
                            <span>
                              {cp.shippingGuidePhoto ? 'Cambiar Guía (Foto/PDF)' : 'Subir Guía (Foto/PDF)'}
                            </span>
                            <input
                              type="file"
                              accept="image/*,application/pdf,.pdf"
                              className="hidden"
                              disabled={quickUploadingOrderId === order.id}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = '';
                                handleQuickUploadGuidePhoto(order, f);
                              }}
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() =>
                              isQuickOpen
                                ? setQuickShippingOrderId(null)
                                : openQuickShippingEditor(order)
                            }
                            className="px-2.5 py-1.5 bg-sky-700 hover:bg-sky-800 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span>
                              {isQuickOpen ? 'Cerrar' : 'Guía y Link de Rastreo'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Prominent Copyable Guide Number Bar (or 1-click PDF Extraction Banner) */}
                      {!isQuickOpen && (cp.shippingGuideNumber || cp.shippingGuidePhoto) && (
                        <div
                          className={`rounded-xl border px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                            cp.shippingGuideNumber
                              ? 'bg-white border-emerald-300 shadow-2xs'
                              : 'bg-amber-50/90 border-amber-300'
                          }`}
                        >
                          {cp.shippingGuideNumber ? (
                            <>
                              <div className="min-w-0">
                                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 block">
                                  N° de Guía para Rastreo ({cp.shippingAgency || 'Agencia'})
                                </span>
                                <span className="font-mono font-black text-base text-slate-950 tracking-wide select-all break-all">
                                  {cp.shippingGuideNumber}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyGuideNumber(order.id, cp.shippingGuideNumber!)
                                  }
                                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                    copiedGuideOrderId === order.id
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-900 hover:bg-slate-800 text-amber-300'
                                  }`}
                                >
                                  {copiedGuideOrderId === order.id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" />
                                      <span>¡Guía Copiada!</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>Copiar Guía</span>
                                    </>
                                  )}
                                </button>
                                {cp.shippingGuidePhoto && (
                                  <button
                                    type="button"
                                    disabled={extractingOrderId === order.id}
                                    onClick={() => handleExtractGuideFromExistingOrder(order)}
                                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                    title="Volver a leer el número de guía desde el PDF o foto"
                                  >
                                    {extractingOrderId === order.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <ScanText className="w-3.5 h-3.5 text-purple-700" />
                                    )}
                                    <span className="hidden md:inline">Releer PDF</span>
                                  </button>
                                )}
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="text-xs text-amber-950">
                                <span className="font-extrabold block">
                                  Guía adjunta sin número extraído
                                </span>
                                <span className="text-[11px] text-amber-800">
                                  Extrae el número del PDF para dejarlo listo para copiar aquí y en la tienda online.
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={extractingOrderId === order.id}
                                onClick={() => handleExtractGuideFromExistingOrder(order)}
                                className="px-3 py-1.5 bg-purple-700 hover:bg-purple-800 disabled:opacity-60 text-white rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-2xs"
                              >
                                {extractingOrderId === order.id ? (
                                  <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Extrayendo guía...</span>
                                  </>
                                ) : (
                                  <>
                                    <ScanText className="w-3.5 h-3.5 text-amber-300" />
                                    <span>Extraer N° de Guía del PDF</span>
                                  </>
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      )}

                      {/* Preview of Guide Photo / PDF & Tracking Link */}
                      {(cp.shippingGuidePhoto || cp.shippingTrackingUrl) && !isQuickOpen && (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 border-t border-sky-200/80">
                          {cp.shippingGuidePhoto && (() => {
                            const guideIsPdf = isPdfAttachmentUrl(cp.shippingGuidePhoto);
                            return (
                              <button
                                type="button"
                                onClick={() =>
                                  setLightboxPhoto({
                                    src: guideIsPdf
                                      ? getGuidePdfPreviewUrl(cp.shippingGuidePhoto!)
                                      : getDisplayImageUrl(cp.shippingGuidePhoto!),
                                    rawUrl: cp.shippingGuidePhoto!,
                                    isPdf: guideIsPdf,
                                    title: `Guía de envío${guideIsPdf ? ' (PDF)' : ''} · ${order.orderNumber} (${order.customerName})`,
                                  })
                                }
                                className={`group relative w-24 h-16 rounded-lg overflow-hidden border shrink-0 cursor-pointer ${
                                  guideIsPdf
                                    ? 'border-rose-300 bg-rose-50 hover:bg-rose-100 flex flex-col items-center justify-center gap-0.5 text-rose-700'
                                    : 'border-sky-300 bg-white'
                                }`}
                                title={guideIsPdf ? 'Ver guía PDF' : 'Ver foto de guía en grande'}
                              >
                                {guideIsPdf ? (
                                  <>
                                    <FileText className="w-6 h-6 text-rose-600" />
                                    <span className="text-[10px] font-extrabold uppercase tracking-wider">
                                      Guía PDF
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <img
                                      src={getDisplayImageUrl(cp.shippingGuidePhoto)}
                                      alt={`Guía ${order.orderNumber}`}
                                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                      referrerPolicy="no-referrer"
                                    />
                                    <span className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                      <Eye className="w-4 h-4" />
                                    </span>
                                  </>
                                )}
                              </button>
                            );
                          })()}

                          <div className="flex-1 min-w-0 flex flex-wrap items-center gap-2">
                            {cp.shippingGuidePhoto && (() => {
                              const guideIsPdf = isPdfAttachmentUrl(cp.shippingGuidePhoto);
                              return (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLightboxPhoto({
                                      src: guideIsPdf
                                        ? getGuidePdfPreviewUrl(cp.shippingGuidePhoto!)
                                        : getDisplayImageUrl(cp.shippingGuidePhoto!),
                                      rawUrl: cp.shippingGuidePhoto!,
                                      isPdf: guideIsPdf,
                                      title: `Guía de envío${guideIsPdf ? ' (PDF)' : ''} · ${order.orderNumber} (${order.customerName})`,
                                    })
                                  }
                                  className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  {guideIsPdf ? (
                                    <FileText className="w-3.5 h-3.5 text-rose-600" />
                                  ) : (
                                    <ImageIcon className="w-3.5 h-3.5 text-sky-600" />
                                  )}
                                  <span>{guideIsPdf ? 'Ver Guía PDF' : 'Ver Foto de la Guía'}</span>
                                </button>
                              );
                            })()}
                            {cp.shippingTrackingUrl && (() => {
                              const resolvedTrackingUrl = sanitizeShippingTrackingUrl(
                                cp.shippingTrackingUrl,
                                zoomDefaultUrl
                              );
                              return (
                                <>
                                  <a
                                    href={resolvedTrackingUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs"
                                    title={resolvedTrackingUrl}
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>Abrir Link de Rastreo</span>
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (inlineLinkOrderId === order.id) {
                                        setInlineLinkOrderId(null);
                                      } else {
                                        setInlineLinkOrderId(order.id);
                                        setInlineLinkDraft(resolvedTrackingUrl);
                                      }
                                    }}
                                    className="px-2.5 py-1.5 bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-900 border border-slate-300 hover:border-amber-400 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                    title="Editar directamente el link de rastreo de este pedido"
                                  >
                                    <Edit2 className="w-3 h-3 text-amber-600" />
                                    <span>Editar Link</span>
                                  </button>
                                </>
                              );
                            })()}
                          </div>
                        </div>
                      )}

                      {/* Direct inline tracking link editor */}
                      {inlineLinkOrderId === order.id && !isQuickOpen && (
                        <div className="pt-2.5 border-t border-sky-200 space-y-2 bg-white rounded-xl p-3 border text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <label className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                              <Link2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Editar Link de Rastreo (#{order.orderNumber})</span>
                            </label>
                            <div className="flex flex-wrap items-center gap-1">
                              {agencyPresets.map((ag) => (
                                <button
                                  key={ag.name}
                                  type="button"
                                  onClick={() => setInlineLinkDraft(ag.trackingBaseUrl)}
                                  className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-900 cursor-pointer"
                                  title={ag.trackingBaseUrl}
                                >
                                  {ag.name}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="url"
                              value={inlineLinkDraft}
                              onChange={(e) => setInlineLinkDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveInlineTrackingLink(order);
                                } else if (e.key === 'Escape') {
                                  setInlineLinkOrderId(null);
                                }
                              }}
                              placeholder="https://zoom.red/ o enlace de rastreo de la agencia..."
                              autoFocus
                              className="flex-1 p-2 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-emerald-500 font-mono text-[11px]"
                            />
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleSaveInlineTrackingLink(order)}
                                className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>Guardar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setInlineLinkOrderId(null)}
                                className="px-2.5 py-2 text-slate-600 hover:bg-slate-100 font-semibold rounded-lg cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Inline Quick Editor for Shipping Guide + Tracking Link */}
                      {isQuickOpen && (
                        <div className="pt-3 border-t border-sky-200 space-y-3 bg-white rounded-xl p-3 border">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                Agencia de Envíos
                              </label>
                              <input
                                type="text"
                                value={quickAgency}
                                onChange={(e) => setQuickAgency(e.target.value)}
                                placeholder="MRW, ZOOM, TEALCA..."
                                className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50"
                              />
                              <div className="flex flex-wrap gap-1 mt-1">
                                {agencyPresets.map((ag) => (
                                  <button
                                    key={ag.name}
                                    type="button"
                                    onClick={() => {
                                      setQuickAgency(ag.name);
                                      if (isKnownPresetUrl(quickTrackingUrl)) {
                                        setQuickTrackingUrl(ag.trackingBaseUrl);
                                      }
                                    }}
                                    className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-100 hover:bg-sky-100 text-slate-700 cursor-pointer"
                                  >
                                    {ag.name}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                N° de Guía (Opcional)
                              </label>
                              <input
                                type="text"
                                value={quickGuideNumber}
                                onChange={(e) => setQuickGuideNumber(e.target.value)}
                                placeholder="Ej. 0294817263"
                                className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                              />
                            </div>
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                Ciudad / Estado Destino
                              </label>
                              <input
                                type="text"
                                value={quickCityState}
                                onChange={(e) => setQuickCityState(e.target.value)}
                                placeholder="Ej. Valencia, Carabobo"
                                className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                Link de Rastreo del Envío
                              </label>
                              <input
                                type="url"
                                value={quickTrackingUrl}
                                onChange={(e) => setQuickTrackingUrl(e.target.value)}
                                placeholder="https://mrwve.com/... o link de ZOOM / TEALCA"
                                className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 font-mono text-[11px]"
                              />
                            </div>
                            <div>
                              <label className="block font-bold text-slate-700 mb-1">
                                Enlace de Guía — Foto o PDF (o sube arriba)
                              </label>
                              <input
                                type="url"
                                value={quickGuidePhoto}
                                onChange={(e) => setQuickGuidePhoto(e.target.value)}
                                placeholder="https://... (se llena automático al subir foto o PDF)"
                                className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 font-mono text-[11px]"
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setQuickShippingOrderId(null)}
                              className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveQuickShipping(order)}
                              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>Guardar y Marcar Entregado en Agencia</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Crear / Editar Orden Solo Forro */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="bg-gradient-to-r from-purple-900 to-slate-900 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-purple-700/80 flex items-center justify-center">
                  <Scissors className="w-4 h-4 text-amber-300" />
                </span>
                <div>
                  <h3 className="font-bold text-sm">
                    {editingOrder
                      ? `Editar Orden Solo Forro #${editingOrder.orderNumber}`
                      : 'Nueva Orden: Fabricar Solo Forro'}
                  </h3>
                  <p className="text-[11px] text-purple-200">
                    El cliente podrá ver el avance en la tienda online con su número de cédula.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(false);
                  resetForm();
                }}
                className="p-1 text-white/80 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveOrder}
              className="p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto"
            >
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
                  {formError}
                </div>
              )}

              {/* 1. Selección de Cliente */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-purple-600" />
                    <span>1. Cliente</span>
                  </span>
                  <span className="text-[10px] text-indigo-700 font-semibold">
                    La cédula habilita la consulta online
                  </span>
                </div>

                {/* Search Registered Customers */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={customerSearch}
                    onFocus={() => setShowCustomerDropdown(true)}
                    onChange={(e) => {
                      setCustomerSearch(e.target.value);
                      setShowCustomerDropdown(true);
                    }}
                    placeholder={`Buscar cliente registrado por nombre, cédula o teléfono (${customers.length} registrados)...`}
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-hidden focus:border-purple-500 text-xs"
                  />
                  {showCustomerDropdown && filteredCustomerOptions.length > 0 && (
                    <div className="absolute z-20 mt-1 w-full bg-white rounded-xl border border-slate-200 shadow-xl max-h-48 overflow-y-auto divide-y divide-slate-100">
                      {filteredCustomerOptions.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleSelectCustomer(c)}
                          className="w-full px-3 py-2 text-left hover:bg-purple-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900 block truncate">
                              {c.name}
                            </span>
                            <span className="text-[10px] text-slate-500 font-mono">
                              {c.documentId ? `C.I.: ${c.documentId}` : 'Sin cédula'} ·{' '}
                              {c.phone || 'Sin teléfono'}
                            </span>
                          </div>
                          <span className="text-[10px] font-bold text-purple-700 shrink-0">
                            Seleccionar
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nombre del Cliente *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        setSelectedCustomerId('');
                      }}
                      placeholder="Ej. Carlos Rodríguez"
                      className="w-full p-2 rounded-lg border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-indigo-800 mb-1">
                      Cédula (para rastreo online) *
                    </label>
                    <input
                      type="text"
                      value={customerDocument}
                      onChange={(e) => setCustomerDocument(e.target.value)}
                      placeholder="Ej. V-19996141"
                      className="w-full p-2 rounded-lg border border-indigo-200 bg-white font-mono focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      WhatsApp / Teléfono
                    </label>
                    <input
                      type="text"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="Ej. 0414-1234567"
                      className="w-full p-2 rounded-lg border border-slate-200 bg-white font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Canal de Compra y Entrega */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                  <span className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px] block">
                    2. ¿Por dónde hizo la compra?
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(
                      [
                        {
                          id: 'MERCADOLIBRE',
                          label: 'MercadoLibre',
                          active: 'bg-[#FFE600] text-slate-950 border-amber-400 font-extrabold',
                        },
                        {
                          id: 'TIENDA_FISICA',
                          label: 'Tienda Física',
                          active: 'bg-slate-900 text-amber-300 border-slate-800 font-extrabold',
                        },
                        {
                          id: 'TIENDA_ONLINE',
                          label: 'Tienda Online',
                          active: 'bg-emerald-600 text-white border-emerald-700 font-extrabold',
                        },
                      ] as const
                    ).map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setPurchaseChannel(ch.id)}
                        className={`px-3 py-2 rounded-lg border text-left text-xs transition-colors flex items-center justify-between cursor-pointer ${
                          purchaseChannel === ch.id
                            ? ch.active
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span>{ch.label}</span>
                        {purchaseChannel === ch.id && <CheckCircle2 className="w-4 h-4" />}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                  <span className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px] block">
                    3. Modalidad de Entrega
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDeliveryMode('ENVIO')}
                      className={`px-3 py-2.5 rounded-lg border text-left text-xs transition-colors flex items-center justify-between cursor-pointer ${
                        deliveryMode === 'ENVIO'
                          ? 'bg-sky-600 text-white border-sky-700 font-extrabold'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Truck className="w-4 h-4" />
                        <span>Con Envío (Agencia Nacional)</span>
                      </span>
                      {deliveryMode === 'ENVIO' && <CheckCircle2 className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryMode('RETIRO_TIENDA')}
                      className={`px-3 py-2.5 rounded-lg border text-left text-xs transition-colors flex items-center justify-between cursor-pointer ${
                        deliveryMode === 'RETIRO_TIENDA'
                          ? 'bg-amber-500 text-slate-950 border-amber-600 font-extrabold'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Store className="w-4 h-4" />
                        <span>Retiro en Tienda Física</span>
                      </span>
                      {deliveryMode === 'RETIRO_TIENDA' && <CheckCircle2 className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* 4. Detalles del Forro */}
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                <span className="font-extrabold text-slate-900 uppercase tracking-wider text-[11px] block">
                  4. Detalles del Forro a Fabricar
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Modelo de Moto / Forro *
                    </label>
                    <input
                      type="text"
                      required
                      value={coverModel}
                      onChange={(e) => setCoverModel(e.target.value)}
                      placeholder="Ej. Suzuki DR 650, Bera SBR 150, KLR 650"
                      className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Color / Material / Costura
                    </label>
                    <input
                      type="text"
                      value={coverColorMaterial}
                      onChange={(e) => setCoverColorMaterial(e.target.value)}
                      placeholder="Ej. Negro antideslizante costura roja"
                      className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Cantidad</label>
                    <input
                      type="number"
                      min={1}
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Monto Total ($ USD)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={totalCostUSD}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        setTotalCostUSD(nextVal);
                        if (purchaseChannel === 'MERCADOLIBRE') {
                          const totalNum = parseFloat(nextVal);
                          if (!Number.isNaN(totalNum) && totalNum >= 0) {
                            const commNum = parseFloat(mlCommissionUSD);
                            const netNum = parseFloat(mlNetUSD);
                            if (mlCommissionUSD.trim() !== '' && !Number.isNaN(commNum)) {
                              setMlNetUSD(
                                String(Math.max(0, Math.round((totalNum - commNum) * 100) / 100))
                              );
                            } else if (mlNetUSD.trim() !== '' && !Number.isNaN(netNum)) {
                              setMlCommissionUSD(
                                String(Math.max(0, Math.round((totalNum - netNum) * 100) / 100))
                              );
                            }
                          }
                        }
                      }}
                      placeholder="0.00"
                      className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tapicero Asignado
                    </label>
                    <select
                      value={assignedTechnicianId}
                      onChange={(e) => setAssignedTechnicianId(e.target.value)}
                      className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50"
                    >
                      <option value="">Sin asignar</option>
                      {activeTechnicians.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {purchaseChannel === 'MERCADOLIBRE' && (() => {
                  const totalNum = Math.max(0, parseFloat(totalCostUSD) || 0);
                  const netNum =
                    mlNetUSD.trim() !== '' ? Math.max(0, parseFloat(mlNetUSD) || 0) : totalNum;
                  const commNum =
                    mlCommissionUSD.trim() !== ''
                      ? Math.max(0, parseFloat(mlCommissionUSD) || 0)
                      : Math.max(0, Math.round((totalNum - netNum) * 100) / 100);
                  const commPct =
                    totalNum > 0 && commNum > 0
                      ? ((commNum / totalNum) * 100).toFixed(1)
                      : null;
                  const existingTreasuryPay = (editingOrder?.payments || []).find(
                    (p) => p.treasuryMovementId
                  );
                  const selectedAcc = treasuryAccounts.find((a) => a.id === mlTreasuryAccountId);

                  return (
                    <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-extrabold text-amber-950 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                          <ShoppingBag className="w-3.5 h-3.5 text-amber-700" />
                          Pago MercadoLibre (Comisión y Cuenta de Tesorería)
                        </span>
                        {commPct && (
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold font-mono">
                            Comisión: {commPct}%
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-800 mb-1">
                            Lo que queda al negocio ($ USD)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={mlNetUSD}
                            onChange={(e) => {
                              const nextNetStr = e.target.value;
                              setMlNetUSD(nextNetStr);
                              const nextNet = parseFloat(nextNetStr);
                              if (!Number.isNaN(nextNet) && nextNet >= 0) {
                                if (totalNum > 0) {
                                  setMlCommissionUSD(
                                    String(
                                      Math.max(0, Math.round((totalNum - nextNet) * 100) / 100)
                                    )
                                  );
                                } else {
                                  const currComm = Math.max(0, parseFloat(mlCommissionUSD) || 0);
                                  setTotalCostUSD(
                                    String(Math.round((nextNet + currComm) * 100) / 100)
                                  );
                                }
                              }
                            }}
                            placeholder={totalNum > 0 ? totalNum.toFixed(2) : '0.00'}
                            className="w-full p-2 rounded-lg border border-amber-300 bg-white font-mono text-xs font-bold text-emerald-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-800 mb-1">
                            Comisión MercadoLibre ($ USD)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={mlCommissionUSD}
                            onChange={(e) => {
                              const nextCommStr = e.target.value;
                              setMlCommissionUSD(nextCommStr);
                              const nextComm = parseFloat(nextCommStr);
                              if (!Number.isNaN(nextComm) && nextComm >= 0) {
                                if (totalNum > 0) {
                                  setMlNetUSD(
                                    String(
                                      Math.max(0, Math.round((totalNum - nextComm) * 100) / 100)
                                    )
                                  );
                                } else {
                                  const currNet = Math.max(0, parseFloat(mlNetUSD) || 0);
                                  setTotalCostUSD(
                                    String(Math.round((currNet + nextComm) * 100) / 100)
                                  );
                                }
                              }
                            }}
                            placeholder="0.00"
                            className="w-full p-2 rounded-lg border border-amber-300 bg-white font-mono text-xs font-bold text-rose-700"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-800 mb-1">
                            ¿A qué cuenta cayó el pago? *
                          </label>
                          <select
                            value={mlTreasuryAccountId}
                            onChange={(e) => setMlTreasuryAccountId(e.target.value)}
                            className="w-full p-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-slate-900"
                          >
                            {treasuryAccounts.length === 0 ? (
                              <option value="">Sin cuentas en Tesorería</option>
                            ) : (
                              <>
                                <option value="">Selecciona una cuenta...</option>
                                {treasuryAccounts.map((acc) => (
                                  <option key={acc.id} value={acc.id}>
                                    {acc.name} ({acc.currency})
                                  </option>
                                ))}
                              </>
                            )}
                          </select>
                        </div>
                      </div>

                      <p className="text-[10px] font-semibold text-amber-900">
                        {existingTreasuryPay
                          ? `✓ Pago ya registrado en Tesorería (${existingTreasuryPay.treasuryAccountName || selectedAcc?.name || 'cuenta'}). Si cambias el monto o la cuenta, se actualizará sin duplicar.`
                          : netNum > 0
                            ? `Al guardar, se marcará como PAGADO y se sumarán automáticamente ${formatUSD(netNum)} (${formatBs(netNum * rate)}) a ${selectedAcc?.name || 'la cuenta seleccionada'}.`
                            : 'Ingresa el monto que le queda al negocio para sumarlo automáticamente a Tesorería.'}
                      </p>
                    </div>
                  );
                })()}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Observaciones / Especificaciones
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ej. Incluir logo, doble costura, refuerzo lateral..."
                    className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              {/* Corte y Costura del Forro (Incluido en el Costo del Forro) */}
              <SeatCoverLaborSection
                value={coverLabor}
                onChange={setCoverLabor}
                technicians={technicians}
                bcvRate={rate}
                coverSalePriceUSD={parseFloat(totalCostUSD) || 0}
                title="Corte y Costura del Forro (Incluido en el Costo del Forro)"
              />

              {/* 5. Progreso del Trabajo */}
              <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-3.5 space-y-2.5">
                <span className="font-extrabold text-purple-950 uppercase tracking-wider text-[11px] block">
                  5. Progreso del Trabajo
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isCut}
                      onChange={(e) => {
                        setIsCut(e.target.checked);
                        if (!e.target.checked) {
                          setIsSewn(false);
                          setIsDeliveredToAgency(false);
                          setIsDeliveredToCustomer(false);
                        }
                      }}
                      className="rounded text-emerald-600"
                    />
                    <span className="font-bold text-slate-800">Ya se cortó</span>
                  </label>

                  <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSewn}
                      onChange={(e) => {
                        setIsSewn(e.target.checked);
                        if (e.target.checked) setIsCut(true);
                        else {
                          setIsDeliveredToAgency(false);
                          setIsDeliveredToCustomer(false);
                        }
                      }}
                      className="rounded text-emerald-600"
                    />
                    <span className="font-bold text-slate-800">Ya se cosió</span>
                  </label>

                  {deliveryMode === 'ENVIO' ? (
                    <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isDeliveredToAgency}
                        onChange={(e) => {
                          setIsDeliveredToAgency(e.target.checked);
                          if (e.target.checked) {
                            setIsCut(true);
                            setIsSewn(true);
                          }
                        }}
                        className="rounded text-emerald-600"
                      />
                      <span className="font-bold text-slate-800">Entregado en Agencia</span>
                    </label>
                  ) : (
                    <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isDeliveredToCustomer}
                        onChange={(e) => {
                          setIsDeliveredToCustomer(e.target.checked);
                          if (e.target.checked) {
                            setIsCut(true);
                            setIsSewn(true);
                          }
                        }}
                        className="rounded text-emerald-600"
                      />
                      <span className="font-bold text-slate-800">Entregado en Tienda</span>
                    </label>
                  )}
                </div>
              </div>

              {/* 6. Datos de Envío, Foto de Guía y Link de Rastreo (cuando es Con Envío) */}
              {deliveryMode === 'ENVIO' && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5 space-y-3">
                  <span className="font-extrabold text-sky-950 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-sky-600" />
                    <span>6. Datos de Envío, Foto de Guía y Link de Rastreo</span>
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Agencia</label>
                      <input
                        type="text"
                        value={shippingAgency}
                        onChange={(e) => setShippingAgency(e.target.value)}
                        placeholder="MRW, ZOOM, TEALCA..."
                        className="w-full p-2 rounded-lg border border-slate-200 bg-white"
                      />
                      <div className="flex flex-wrap gap-1 mt-1">
                        {agencyPresets.map((ag) => (
                          <button
                            key={ag.name}
                            type="button"
                            onClick={() => {
                              setShippingAgency(ag.name);
                              if (isKnownPresetUrl(shippingTrackingUrl)) {
                                setShippingTrackingUrl(ag.trackingBaseUrl);
                              }
                            }}
                            className={`px-1.5 py-0.5 text-[10px] font-bold rounded cursor-pointer ${
                              shippingAgency.toUpperCase() === ag.name.toUpperCase()
                                ? 'bg-sky-600 text-white'
                                : 'bg-white border border-slate-200 text-slate-700 hover:bg-sky-100'
                            }`}
                          >
                            {ag.name}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Ciudad / Estado Destino
                      </label>
                      <input
                        type="text"
                        value={shippingCityState}
                        onChange={(e) => setShippingCityState(e.target.value)}
                        placeholder="Ej. Caracas, Valencia..."
                        className="w-full p-2 rounded-lg border border-slate-200 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Número de Guía
                      </label>
                      <input
                        type="text"
                        value={shippingGuideNumber}
                        onChange={(e) => setShippingGuideNumber(e.target.value)}
                        placeholder="Ej. 0293847561"
                        className="w-full p-2 rounded-lg border border-slate-200 bg-white font-mono"
                      />
                    </div>
                  </div>

                  {/* Link de Rastreo */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Link de Rastreo del Envío (visible al cliente cuando se entrega a la agencia)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={shippingTrackingUrl}
                        onChange={(e) => setShippingTrackingUrl(e.target.value)}
                        placeholder="https://mrwve.com/... o link de rastreo ZOOM / TEALCA"
                        className="flex-1 p-2 rounded-lg border border-slate-200 bg-white font-mono text-[11px]"
                      />
                      {shippingTrackingUrl.trim() && (
                        <a
                          href={normalizeTrackingUrl(shippingTrackingUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-2 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Probar</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Foto o PDF de la Guía */}
                  <div className="space-y-2">
                    <label className="block font-semibold text-slate-700">
                      Guía de Envíos (Foto o PDF)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3 py-2 bg-sky-700 hover:bg-sky-800 text-white rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer">
                        {isUploadingGuidePhoto ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isUploadingGuidePhoto ? 'Subiendo guía...' : 'Subir Guía (Foto / PDF)'}
                        </span>
                        <input
                          type="file"
                          accept="image/*,application/pdf,.pdf"
                          className="hidden"
                          disabled={isUploadingGuidePhoto}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            handleModalUploadGuidePhoto(f);
                          }}
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => setShowGuidePhotoUrlInput((v) => !v)}
                        className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Pegar enlace (Foto o PDF)</span>
                      </button>

                      {shippingGuidePhoto && (
                        <>
                          <button
                            type="button"
                            disabled={isExtractingGuideModal}
                            onClick={handleModalExtractFromAttachedGuide}
                            className="px-3 py-2 bg-purple-700 hover:bg-purple-800 disabled:opacity-60 text-white rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {isExtractingGuideModal ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ScanText className="w-3.5 h-3.5 text-amber-300" />
                            )}
                            <span>
                              {isExtractingGuideModal
                                ? 'Extrayendo guía...'
                                : 'Extraer N° de Guía del PDF'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShippingGuidePhoto('');
                              setShippingGuidePhotoUrlInput('');
                              setModalExtractNotice(null);
                            }}
                            className="px-2.5 py-2 text-rose-700 hover:bg-rose-50 rounded-lg font-semibold cursor-pointer"
                          >
                            Quitar guía
                          </button>
                        </>
                      )}
                    </div>

                    {modalExtractNotice && (
                      <div className="px-3 py-2 rounded-lg bg-purple-50 border border-purple-200 text-purple-950 text-[11px] font-semibold">
                        {modalExtractNotice}
                      </div>
                    )}

                    {showGuidePhotoUrlInput && (
                      <div className="flex gap-2">
                        <input
                          type="url"
                          value={shippingGuidePhotoUrlInput}
                          onChange={(e) => setShippingGuidePhotoUrlInput(e.target.value)}
                          placeholder="Pega el enlace de Google Drive o URL de la foto o PDF de la guía..."
                          className="flex-1 p-2 rounded-lg border border-slate-200 bg-white font-mono text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={handleApplyGuidePhotoUrl}
                          className="px-3 py-2 bg-slate-900 text-white rounded-lg font-bold cursor-pointer"
                        >
                          Aplicar
                        </button>
                      </div>
                    )}

                    {shippingGuidePhoto && (() => {
                      const guideIsPdf = isPdfAttachmentUrl(shippingGuidePhoto);
                      return (
                        <div className="flex items-center gap-3 p-2 rounded-xl bg-white border border-sky-200">
                          {guideIsPdf ? (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxPhoto({
                                  src: getGuidePdfPreviewUrl(shippingGuidePhoto),
                                  rawUrl: shippingGuidePhoto,
                                  isPdf: true,
                                  title: 'Vista previa de Guía de Envío (PDF)',
                                })
                              }
                              className="w-20 h-16 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 flex flex-col items-center justify-center gap-0.5 text-rose-700 cursor-pointer shrink-0"
                            >
                              <FileText className="w-6 h-6 text-rose-600" />
                              <span className="text-[10px] font-extrabold uppercase">PDF</span>
                            </button>
                          ) : (
                            <img
                              src={getDisplayImageUrl(shippingGuidePhoto)}
                              alt="Vista previa guía de envío"
                              className="w-20 h-16 object-cover rounded-lg border border-slate-200 cursor-pointer"
                              referrerPolicy="no-referrer"
                              onClick={() =>
                                setLightboxPhoto({
                                  src: getDisplayImageUrl(shippingGuidePhoto),
                                  rawUrl: shippingGuidePhoto,
                                  isPdf: false,
                                  title: 'Vista previa de Foto de Guía',
                                })
                              }
                            />
                          )}
                          <div className="text-[11px] text-slate-600">
                            <span className="font-bold text-emerald-700 block">
                              {guideIsPdf ? '✓ Guía PDF cargada' : '✓ Foto de guía cargada'}
                            </span>
                            <span>
                              {guideIsPdf
                                ? 'Haz clic en el recuadro PDF para visualizar el documento.'
                                : 'Haz clic en la miniatura para verla en grande.'}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Footer Buttons */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    resetForm();
                  }}
                  className="px-4 py-2 rounded-xl font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{editingOrder ? 'Guardar Cambios' : 'Crear Orden Solo Forro'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Photo / PDF Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 bg-slate-950/85 backdrop-blur-xs z-[70] flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className={`bg-white rounded-2xl w-full overflow-hidden shadow-2xl border border-slate-200 ${
              lightboxPhoto.isPdf ? 'max-w-4xl' : 'max-w-3xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <span className="text-xs font-bold truncate">{lightboxPhoto.title}</span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={getGuideDownloadOrViewUrl(lightboxPhoto.rawUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{lightboxPhoto.isPdf ? 'Abrir / Descargar PDF' : 'Abrir original'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(null)}
                  className="p-1 text-slate-300 hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-100 flex items-center justify-center max-h-[82vh] overflow-auto">
              {lightboxPhoto.isPdf ? (
                <iframe
                  src={lightboxPhoto.src}
                  title={lightboxPhoto.title}
                  className="w-full h-[74vh] rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={lightboxPhoto.src}
                  alt={lightboxPhoto.title}
                  className="max-w-full max-h-[72vh] object-contain rounded-lg shadow-sm"
                  referrerPolicy="no-referrer"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Configurar Links Predeterminados de Agencias de Envío */}
      {isAgencyLinksModalOpen && (
        <div
          className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs z-[65] flex items-center justify-center p-4"
          onClick={() => setIsAgencyLinksModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold">Links de Rastreo por Agencia</h3>
                  <p className="text-[11px] text-slate-300">
                    Edita los enlaces predeterminados que se cargan al seleccionar ZOOM, MRW, TEALCA o Domesa.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAgencyLinksModalOpen(false)}
                className="p-1 text-slate-300 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto text-xs">
              {agencyLinksDraft.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      Agencia
                    </label>
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) =>
                        setAgencyLinksDraft((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, name: e.target.value } : row
                          )
                        )
                      }
                      placeholder="Ej. ZOOM"
                      className="w-full p-2 rounded-lg border border-slate-200 bg-white font-bold"
                    />
                  </div>
                  <div className="sm:col-span-7">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                      URL de Rastreo
                    </label>
                    <input
                      type="url"
                      value={item.trackingBaseUrl}
                      onChange={(e) =>
                        setAgencyLinksDraft((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, trackingBaseUrl: e.target.value } : row
                          )
                        )
                      }
                      placeholder="https://zoom.red/"
                      className="w-full p-2 rounded-lg border border-slate-200 bg-white font-mono text-[11px]"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end sm:pt-4">
                    <button
                      type="button"
                      onClick={() =>
                        setAgencyLinksDraft((prev) => prev.filter((_, i) => i !== idx))
                      }
                      disabled={agencyLinksDraft.length <= 1}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 rounded-lg cursor-pointer"
                      title="Quitar agencia"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  setAgencyLinksDraft((prev) => [
                    ...prev,
                    { name: '', trackingBaseUrl: 'https://' },
                  ])
                }
                className="w-full py-2 border border-dashed border-slate-300 hover:border-purple-400 hover:bg-purple-50/40 text-slate-700 font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar otra agencia</span>
              </button>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAgencyLinksModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingAgencyLinks}
                onClick={handleSaveAgencyLinks}
                className="px-4 py-2 bg-purple-700 hover:bg-purple-800 disabled:opacity-60 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savingAgencyLinks ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Guardar Links</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
